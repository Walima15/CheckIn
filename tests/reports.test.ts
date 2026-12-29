import { describe, expect, it } from "vitest";
import {
  ATTENDEE_CSV_HEADERS,
  assertCompleteAttendance,
  attendeeCsvFilename,
  buildAttendeeCsv,
  buildEventAttendanceReport,
  escapeCsvValue,
  summarizeEventAttendance,
  summarizeOrganizerUsage,
} from "@/services/reports";
import type { AttendeeRow, ChainEvent } from "@/types";

const organizer = "0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76";
const walletA = "0x00000000000000000000000000000000000000aa";
const walletB = "0x00000000000000000000000000000000000000bb";

function event(overrides: Partial<ChainEvent> = {}): ChainEvent {
  return {
    id: 1n,
    organizer,
    name: "Fuji Smoke Test",
    description: "Demo",
    imageURI: "",
    startTime: 1_798_527_455n,
    endTime: 1_798_534_655n,
    venue: "Hall",
    location: "Fuji",
    category: "Web3",
    priceWei: 0n,
    maxSupply: 10n,
    sold: 0n,
    checkedIn: 0n,
    revenueWei: 0n,
    bonusPoints: 5n,
    active: true,
    transfersAllowed: false,
    demo: true,
    ...overrides,
  };
}

function row(overrides: Partial<AttendeeRow> = {}): AttendeeRow {
  return {
    ticketId: 1n,
    owner: walletA,
    purchasedAt: 1_798_527_455n,
    checkedIn: false,
    checkedInAt: 0n,
    bonusClaimed: false,
    ...overrides,
  };
}

describe("CSV export", () => {
  it("escapes commas, quotes, newlines, and formula prefixes", () => {
    expect(escapeCsvValue("plain")).toBe("plain");
    expect(escapeCsvValue('CHK-1, "vip"')).toBe('"CHK-1, ""vip"""');
    expect(escapeCsvValue("line\nbreak")).toBe('"line\nbreak"');
    expect(escapeCsvValue("=1+1")).toBe('"\'=1+1"');
    expect(escapeCsvValue("+cmd")).toBe('"\'+cmd"');
    expect(escapeCsvValue("@wallet")).toBe('"\'@wallet"');
  });

  it("builds a CSV with ticket IDs, wallets, purchase times, and check-in fields", () => {
    const attendees = [
      row({ ticketId: 1n, owner: walletA, checkedIn: true, checkedInAt: 1_798_527_461n }),
      row({ ticketId: 2n, owner: walletB, purchasedAt: 1_798_527_500n }),
    ];
    const csv = buildAttendeeCsv(event({ sold: 2n, checkedIn: 1n }), attendees);
    const lines = csv.trimEnd().split("\n");

    expect(lines[0]).toBe(ATTENDEE_CSV_HEADERS.join(","));
    expect(lines[1]).toContain("1,CHK-000001," + walletA);
    expect(lines[1]).toContain("Checked In");
    expect(lines[1]).toContain("2026-12-29T");
    expect(lines[2]).toContain("2,CHK-000002," + walletB);
    expect(lines[2]).toContain("Valid");
    expect(lines[2].endsWith(",")).toBe(true);
    expect(attendeeCsvFilename(event({ name: "Fuji Smoke Test" }))).toBe(
      "checkin-event-1-fuji-smoke-test-attendees.csv",
    );
  });

  it("exports headers only for an empty event and refuses mismatched chain totals", () => {
    const empty = event({ sold: 0n, checkedIn: 0n });
    expect(buildAttendeeCsv(empty, [])).toBe(`${ATTENDEE_CSV_HEADERS.join(",")}\n`);
    expect(() => assertCompleteAttendance(event({ sold: 2n, checkedIn: 0n }), [row()])).toThrow(
      /does not match tickets sold/,
    );
    expect(() => buildAttendeeCsv(event({ sold: 1n, checkedIn: 1n }), [row({ checkedIn: false })])).toThrow(
      /Check-in data does not match/,
    );
  });
});

describe("attendance report data", () => {
  it("summarizes sold tickets, check-ins, unique wallets, and repeat attendees", () => {
    const first = event({ id: 1n, sold: 2n, checkedIn: 2n });
    const second = event({ id: 2n, name: "Second Event", sold: 1n, checkedIn: 1n });
    const firstRows = [
      row({ ticketId: 1n, owner: walletA, checkedIn: true, checkedInAt: 10n }),
      row({ ticketId: 2n, owner: walletB, checkedIn: true, checkedInAt: 11n }),
    ];
    const secondRows = [row({ ticketId: 3n, owner: walletA, checkedIn: true, checkedInAt: 12n })];
    const attendance = new Map<string, AttendeeRow[]>([
      ["1", firstRows],
      ["2", secondRows],
    ]);

    expect(summarizeEventAttendance(first, firstRows, attendance)).toEqual({
      ticketsSold: 2,
      checkedInAttendees: 2,
      attendanceRate: "100.0%",
      uniqueAttendingWallets: 2,
      uniqueTicketHolders: 2,
      repeatAttendees: 1,
    });
    expect(summarizeOrganizerUsage([first, second], attendance)).toEqual({
      events: 2,
      checkIns: 3,
      uniqueAttendees: 2,
      repeatAttendees: 1,
    });
  });

  it("keeps empty events at zero and omits wallets from the sponsor report", () => {
    const empty = event({ sold: 0n, checkedIn: 0n });
    const attendance = new Map<string, AttendeeRow[]>([["1", []]]);
    const sponsor = buildEventAttendanceReport({
      event: empty,
      rows: [],
      attendanceByEvent: attendance,
      privacy: true,
      generatedAt: new Date("2026-12-29T12:00:00.000Z"),
    });
    const full = buildEventAttendanceReport({
      event: event({ sold: 1n, checkedIn: 1n }),
      rows: [row({ checkedIn: true, checkedInAt: 1_798_527_461n })],
      attendanceByEvent: new Map([["1", [row({ checkedIn: true, checkedInAt: 1_798_527_461n })]]]),
      privacy: false,
      generatedAt: new Date("2026-12-29T12:00:00.000Z"),
    });

    expect(sponsor.empty).toBe(true);
    expect(sponsor.summary.ticketsSold).toBe(0);
    expect(sponsor.summary.attendanceRate).toBe("0%");
    expect(sponsor.attendees).toEqual([]);
    expect(full.attendees).toHaveLength(1);
    expect(full.attendees[0]?.wallet).toBe(walletA);
    expect(full.ticketsContractUrl).toContain("testnet.snowtrace.io/address/");
    expect(() =>
      buildEventAttendanceReport({
        event: event({ sold: 1n, checkedIn: 0n }),
        rows: [row()],
        attendanceByEvent: new Map(),
        privacy: false,
      }),
    ).toThrow(/incomplete/);
  });
});
