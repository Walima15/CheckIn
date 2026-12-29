import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Organizer from "@/pages/Organizer";
import OrganizerEvent from "@/pages/OrganizerEvent";
import OrganizerReport from "@/pages/OrganizerReport";
import { loadAttendees, loadEvent, loadEvents, loadOrganizerAttendance, loadOrganizerFeed } from "@/services/contracts";
import { loadViews } from "@/services/metadata";
import { downloadAttendeeCsv } from "@/services/reports";
import type { AttendeeRow, ChainEvent } from "@/types";

const organizer = "0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76";
const otherWallet = "0x00000000000000000000000000000000000000aa";

let walletAddress: string | null = organizer;

vi.mock("@/hooks/WalletContext", () => ({
  useWallet: () => ({
    address: walletAddress,
    connect: vi.fn(),
  }),
}));

vi.mock("@/hooks/TxContext", () => ({
  useTx: () => ({ openTx: vi.fn() }),
}));

vi.mock("@/hooks/useChainTick", () => ({
  useChainTick: () => 0,
}));

vi.mock("@/services/contracts", () => ({
  loadEvents: vi.fn(),
  loadEvent: vi.fn(),
  loadAttendees: vi.fn(),
  loadOrganizerAttendance: vi.fn(),
  loadOrganizerFeed: vi.fn(),
  getSignedContracts: vi.fn(),
}));

vi.mock("@/services/metadata", () => ({
  loadViews: vi.fn(),
  profileMessage: vi.fn(),
  saveProfile: vi.fn(),
}));

vi.mock("@/services/reports", async () => {
  const actual = await vi.importActual<typeof import("@/services/reports")>("@/services/reports");
  return {
    ...actual,
    downloadAttendeeCsv: vi.fn(),
  };
});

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
    sold: 1n,
    checkedIn: 1n,
    revenueWei: 0n,
    bonusPoints: 5n,
    active: true,
    transfersAllowed: false,
    demo: true,
    ...overrides,
  };
}

function attendee(overrides: Partial<AttendeeRow> = {}): AttendeeRow {
  return {
    ticketId: 1n,
    owner: organizer,
    purchasedAt: 1_798_527_455n,
    checkedIn: true,
    checkedInAt: 1_798_527_461n,
    bonusClaimed: false,
    ...overrides,
  };
}

function renderEvent() {
  return render(
    <MemoryRouter initialEntries={["/organizer/events/1"]}>
      <Routes>
        <Route path="/organizer/events/:id" element={<OrganizerEvent />} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderReport(path = "/organizer/events/1/report") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/organizer/events/:id/report" element={<OrganizerReport />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  walletAddress = organizer;
  vi.mocked(loadEvents).mockReset();
  vi.mocked(loadEvent).mockReset();
  vi.mocked(loadAttendees).mockReset();
  vi.mocked(loadOrganizerAttendance).mockReset();
  vi.mocked(loadOrganizerFeed).mockReset();
  vi.mocked(loadViews).mockReset();
  vi.mocked(downloadAttendeeCsv).mockReset();
  vi.mocked(loadOrganizerFeed).mockResolvedValue([]);
  vi.mocked(loadViews).mockResolvedValue({});
});

describe("organizer attendance export", () => {
  it("lets the organizer download a CSV and open printable reports", async () => {
    vi.mocked(loadEvent).mockResolvedValue(event());
    vi.mocked(loadAttendees).mockResolvedValue([attendee()]);

    renderEvent();

    expect(await screen.findByRole("button", { name: "Download CSV" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Printable report" }).getAttribute("href")).toBe("/organizer/events/1/report");
    expect(screen.getByRole("link", { name: "Sponsor report" }).getAttribute("href")).toBe(
      "/organizer/events/1/report?privacy=1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(downloadAttendeeCsv).toHaveBeenCalledOnce();
  });

  it("hides export controls from a wallet that is not the organizer", async () => {
    walletAddress = otherWallet;
    vi.mocked(loadEvent).mockResolvedValue(event());
    vi.mocked(loadAttendees).mockResolvedValue([attendee()]);

    renderEvent();

    expect(await screen.findByText("Fuji Smoke Test")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Printable report" })).toBeNull();
  });

  it("does not offer an export when attendee data fails to load", async () => {
    vi.mocked(loadEvent).mockRejectedValue(new Error("RPC unavailable"));
    vi.mocked(loadAttendees).mockRejectedValue(new Error("RPC unavailable"));

    renderEvent();

    expect(await screen.findByText("RPC unavailable")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
  });

  it("labels an empty event instead of implying attendance", async () => {
    vi.mocked(loadEvent).mockResolvedValue(event({ sold: 0n, checkedIn: 0n }));
    vi.mocked(loadAttendees).mockResolvedValue([]);

    renderEvent();

    expect(await screen.findByText(/No tickets have been sold yet/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeTruthy();
  });
});

describe("printable attendance report", () => {
  it("shows verifiable totals and attendee wallets on the full report", async () => {
    vi.mocked(loadEvent).mockResolvedValue(event());
    vi.mocked(loadEvents).mockResolvedValue([event()]);
    vi.mocked(loadOrganizerAttendance).mockResolvedValue(new Map([["1", [attendee()]]]));

    renderReport();

    expect(await screen.findByRole("heading", { name: "Fuji Smoke Test" })).toBeTruthy();
    expect(screen.getByText("Tickets sold")).toBeTruthy();
    expect(screen.getByText("Checked-in attendees")).toBeTruthy();
    expect(screen.getByText("Unique attending wallets")).toBeTruthy();
    expect(screen.getAllByText(organizer).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Print or save PDF" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "CheckInTickets" }).getAttribute("href")).toContain(
      "testnet.snowtrace.io/address/",
    );
  });

  it("omits attendee wallets from the sponsor report", async () => {
    vi.mocked(loadEvent).mockResolvedValue(event());
    vi.mocked(loadEvents).mockResolvedValue([event()]);
    vi.mocked(loadOrganizerAttendance).mockResolvedValue(new Map([["1", [attendee()]]]));

    renderReport("/organizer/events/1/report?privacy=1");

    expect(await screen.findByText(/Privacy-preserving sponsor copy/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Attendees" })).toBeNull();
    expect(screen.queryByText("CHK-000001")).toBeNull();
    expect(screen.getByText("Tickets sold")).toBeTruthy();
  });

  it("refuses to print a partial report after a load error", async () => {
    vi.mocked(loadEvent).mockResolvedValue(event());
    vi.mocked(loadEvents).mockRejectedValue(new Error("History query failed"));

    renderReport();

    expect(await screen.findByText("Report unavailable")).toBeTruthy();
    expect(screen.getByText(/No partial report was generated/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Print or save PDF" })).toBeNull();
  });
});

describe("organizer usage totals", () => {
  it("shows events, check-ins, unique attendees, and repeat attendees", async () => {
    const first = event({ id: 1n, sold: 1n, checkedIn: 1n });
    const second = event({ id: 2n, name: "Second Event", sold: 1n, checkedIn: 1n });
    vi.mocked(loadEvents).mockResolvedValue([first, second]);
    vi.mocked(loadOrganizerAttendance).mockResolvedValue(
      new Map([
        ["1", [attendee({ ticketId: 1n, owner: organizer })]],
        ["2", [attendee({ ticketId: 2n, owner: organizer })]],
      ]),
    );

    render(
      <MemoryRouter>
        <Organizer />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Attendance usage")).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText("Unique attendees").parentElement?.textContent).toContain("1");
    });
    expect(screen.getByText("Repeat attendees").parentElement?.textContent).toContain("1");
    expect(screen.getByText("Check-ins").parentElement?.textContent).toContain("2");
  });

  it("does not show zero usage when attendance data fails", async () => {
    vi.mocked(loadEvents).mockResolvedValue([event()]);
    vi.mocked(loadOrganizerAttendance).mockRejectedValue(new Error("Could not read attendees"));

    render(
      <MemoryRouter>
        <Organizer />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Unique and repeat attendee counts are unavailable/)).toBeTruthy();
    expect(screen.getByText("Unique attendees").parentElement?.textContent).toContain("—");
    expect(screen.getByText("Repeat attendees").parentElement?.textContent).toContain("—");
  });
});
