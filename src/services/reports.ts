import { addressUrl, addresses, nftUrl } from "@/config/network";
import type { AttendeeRow, ChainEvent } from "@/types";
import { formatTicketCode, percent } from "@/utils/format";

export const ATTENDEE_CSV_HEADERS = [
  "ticket_id",
  "ticket_code",
  "wallet_address",
  "purchased_at",
  "check_in_status",
  "checked_in_at",
] as const;

export type EventAttendanceSummary = {
  ticketsSold: number;
  checkedInAttendees: number;
  attendanceRate: string;
  uniqueAttendingWallets: number;
  uniqueTicketHolders: number;
  repeatAttendees: number;
};

export type OrganizerUsage = {
  events: number;
  checkIns: number;
  uniqueAttendees: number;
  repeatAttendees: number;
};

export type ReportAttendee = {
  ticketId: string;
  ticketCode: string;
  wallet: string;
  walletUrl: string;
  ticketUrl: string;
  purchasedAt: string;
  purchasedAtIso: string;
  checkInStatus: "Checked In" | "Valid";
  checkedInAt: string;
  checkedInAtIso: string;
};

export type EventAttendanceReport = {
  eventId: string;
  eventName: string;
  venue: string;
  location: string;
  organizer: string;
  organizerUrl: string;
  eventsContractUrl: string;
  ticketsContractUrl: string;
  rewardsContractUrl: string;
  generatedAtIso: string;
  empty: boolean;
  privacy: boolean;
  summary: EventAttendanceSummary;
  attendees: ReportAttendee[];
};

function normalizeAddress(value: string) {
  return value.trim().toLowerCase();
}

export function sameAddress(left: string | null | undefined, right: string | null | undefined) {
  if (!left || !right) return false;
  return normalizeAddress(left) === normalizeAddress(right);
}

export function isoFromUnix(unix: bigint | number) {
  const value = typeof unix === "bigint" ? unix : BigInt(unix);
  if (value <= 0n) return "";
  return new Date(Number(value) * 1000).toISOString();
}

export function escapeCsvValue(value: string) {
  let next = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/^[=+\-@\t]/.test(next)) {
    next = `'${next}`;
  }
  if (/[",\n]/.test(next) || next !== value) {
    return `"${next.replace(/"/g, '""')}"`;
  }
  return next;
}

export function csvRow(values: string[]) {
  return values.map(escapeCsvValue).join(",");
}

export function slugifyFilename(value: string) {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "event";
}

export function attendeeCsvFilename(event: Pick<ChainEvent, "id" | "name">) {
  return `checkin-event-${event.id.toString()}-${slugifyFilename(event.name)}-attendees.csv`;
}

export function reportPdfTitle(event: Pick<ChainEvent, "id" | "name">, privacy: boolean) {
  const kind = privacy ? "sponsor-report" : "attendance-report";
  return `CheckIn ${event.name} ${kind} ${event.id.toString()}`;
}

function walletsByCheckIn(rows: AttendeeRow[]) {
  return rows.filter((row) => row.checkedIn).map((row) => normalizeAddress(row.owner));
}

function uniqueCount(values: string[]) {
  return new Set(values).size;
}

export function checkedInEventsByWallet(attendanceByEvent: Map<string, AttendeeRow[]>) {
  const eventsByWallet = new Map<string, Set<string>>();
  for (const [eventId, rows] of attendanceByEvent) {
    for (const wallet of walletsByCheckIn(rows)) {
      const current = eventsByWallet.get(wallet) ?? new Set<string>();
      current.add(eventId);
      eventsByWallet.set(wallet, current);
    }
  }
  return eventsByWallet;
}

export function summarizeEventAttendance(
  event: ChainEvent,
  rows: AttendeeRow[],
  attendanceByEvent: Map<string, AttendeeRow[]>,
): EventAttendanceSummary {
  const ticketsSold = rows.length;
  const checkedInRows = rows.filter((row) => row.checkedIn);
  const checkedInAttendees = checkedInRows.length;
  const attendingWallets = walletsByCheckIn(rows);
  const eventsByWallet = checkedInEventsByWallet(attendanceByEvent);
  const eventId = event.id.toString();
  const repeatAttendees = [...new Set(attendingWallets)].filter((wallet) => {
    const events = eventsByWallet.get(wallet);
    return Boolean(events && events.size > 1 && events.has(eventId));
  }).length;

  return {
    ticketsSold,
    checkedInAttendees,
    attendanceRate: percent(BigInt(checkedInAttendees), BigInt(ticketsSold)),
    uniqueAttendingWallets: uniqueCount(attendingWallets),
    uniqueTicketHolders: uniqueCount(rows.map((row) => normalizeAddress(row.owner))),
    repeatAttendees,
  };
}

export function summarizeOrganizerUsage(
  events: ChainEvent[],
  attendanceByEvent: Map<string, AttendeeRow[]>,
): OrganizerUsage {
  const eventsByWallet = checkedInEventsByWallet(attendanceByEvent);
  let checkIns = 0;
  for (const event of events) {
    const rows = attendanceByEvent.get(event.id.toString());
    if (!rows) {
      throw new Error("Attendance data is incomplete for one or more events.");
    }
    checkIns += rows.filter((row) => row.checkedIn).length;
  }

  return {
    events: events.length,
    checkIns,
    uniqueAttendees: eventsByWallet.size,
    repeatAttendees: [...eventsByWallet.values()].filter((eventIds) => eventIds.size > 1).length,
  };
}

export function assertCompleteAttendance(event: ChainEvent, rows: AttendeeRow[]) {
  if (BigInt(rows.length) !== event.sold) {
    throw new Error("Attendee data does not match tickets sold on Avalanche. Reload before exporting.");
  }
  const checkedIn = rows.filter((row) => row.checkedIn).length;
  if (BigInt(checkedIn) !== event.checkedIn) {
    throw new Error("Check-in data does not match Avalanche. Reload before exporting.");
  }
}

export function buildAttendeeCsv(event: ChainEvent, rows: AttendeeRow[]) {
  assertCompleteAttendance(event, rows);
  const lines = [
    csvRow([...ATTENDEE_CSV_HEADERS]),
    ...rows.map((row) =>
      csvRow([
        row.ticketId.toString(),
        formatTicketCode(row.ticketId),
        row.owner,
        isoFromUnix(row.purchasedAt),
        row.checkedIn ? "Checked In" : "Valid",
        row.checkedIn ? isoFromUnix(row.checkedInAt) : "",
      ]),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

export function toReportAttendee(row: AttendeeRow): ReportAttendee {
  return {
    ticketId: row.ticketId.toString(),
    ticketCode: formatTicketCode(row.ticketId),
    wallet: row.owner,
    walletUrl: addressUrl(row.owner),
    ticketUrl: nftUrl(row.ticketId),
    purchasedAt: isoFromUnix(row.purchasedAt),
    purchasedAtIso: isoFromUnix(row.purchasedAt),
    checkInStatus: row.checkedIn ? "Checked In" : "Valid",
    checkedInAt: row.checkedIn ? isoFromUnix(row.checkedInAt) : "",
    checkedInAtIso: row.checkedIn ? isoFromUnix(row.checkedInAt) : "",
  };
}

export function buildEventAttendanceReport(options: {
  event: ChainEvent;
  rows: AttendeeRow[];
  attendanceByEvent: Map<string, AttendeeRow[]>;
  privacy: boolean;
  generatedAt?: Date;
}): EventAttendanceReport {
  const { event, rows, attendanceByEvent, privacy } = options;
  assertCompleteAttendance(event, rows);
  if (!attendanceByEvent.has(event.id.toString())) {
    throw new Error("Attendance data is incomplete for this event.");
  }

  return {
    eventId: event.id.toString(),
    eventName: event.name,
    venue: event.venue,
    location: event.location,
    organizer: event.organizer,
    organizerUrl: addressUrl(event.organizer),
    eventsContractUrl: addressUrl(addresses.events),
    ticketsContractUrl: addressUrl(addresses.tickets),
    rewardsContractUrl: addressUrl(addresses.rewards),
    generatedAtIso: (options.generatedAt ?? new Date()).toISOString(),
    empty: rows.length === 0,
    privacy,
    summary: summarizeEventAttendance(event, rows, attendanceByEvent),
    attendees: privacy ? [] : rows.map(toReportAttendee),
  };
}

export function downloadTextFile(filename: string, contents: string, mime: string) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadAttendeeCsv(event: ChainEvent, rows: AttendeeRow[]) {
  const csv = `\uFEFF${buildAttendeeCsv(event, rows)}`;
  downloadTextFile(attendeeCsvFilename(event), csv, "text/csv;charset=utf-8");
}
