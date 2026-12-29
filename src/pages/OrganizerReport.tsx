import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button, EmptyState, PageTitle, Panel, buttonClass } from "@/components/ui";
import { useWallet } from "@/hooks/WalletContext";
import { loadEvent, loadEvents, loadOrganizerAttendance } from "@/services/contracts";
import { parseTxError } from "@/services/errors";
import {
  buildEventAttendanceReport,
  reportPdfTitle,
  sameAddress,
  type EventAttendanceReport,
} from "@/services/reports";
import type { ChainEvent } from "@/types";
import { formatDateTime, shortAddress } from "@/utils/format";

export default function OrganizerReport() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const wallet = useWallet();
  const privacy = params.get("privacy") === "1";
  const [event, setEvent] = useState<ChainEvent | null>(null);
  const [report, setReport] = useState<EventAttendanceReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!/^\d+$/.test(id)) {
      setLoading(false);
      setError("That event id is not valid.");
      setReport(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    setReport(null);
    setEvent(null);

    loadEvent(BigInt(id))
      .then(async (nextEvent) => {
        if (cancelled) return;
        setEvent(nextEvent);
        if (!sameAddress(wallet.address, nextEvent.organizer)) {
          setLoading(false);
          return;
        }
        const events = await loadEvents();
        const mine = events.filter((item) => sameAddress(item.organizer, nextEvent.organizer));
        const attendanceByEvent = await loadOrganizerAttendance(mine.map((item) => item.id));
        const rows = attendanceByEvent.get(nextEvent.id.toString());
        if (!rows) {
          throw new Error("Attendance data is incomplete for this event.");
        }
        const nextReport = buildEventAttendanceReport({
          event: nextEvent,
          rows,
          attendanceByEvent,
          privacy,
        });
        if (cancelled) return;
        setReport(nextReport);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setReport(null);
        setError(parseTxError(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, privacy, wallet.address]);

  useEffect(() => {
    if (!report) return;
    const previous = document.title;
    document.title = reportPdfTitle({ id: BigInt(report.eventId), name: report.eventName }, report.privacy);
    return () => {
      document.title = previous;
    };
  }, [report]);

  const denied = Boolean(event && !sameAddress(wallet.address, event.organizer));

  function setPrivacy(next: boolean) {
    const nextParams = new URLSearchParams(params);
    if (next) nextParams.set("privacy", "1");
    else nextParams.delete("privacy");
    setParams(nextParams, { replace: true });
  }

  function printReport() {
    if (!report) return;
    window.print();
  }

  const heading = useMemo(() => {
    if (!report) return "Attendance report";
    return report.privacy ? "Sponsor attendance report" : "Attendance report";
  }, [report]);

  if (loading) return <p className="text-sm text-muted">Loading attendance report…</p>;

  if (!wallet.address) {
    return (
      <EmptyState
        title="Connect the organizer wallet"
        body="Attendance reports are available only to the wallet that created this event."
        action={<Button onClick={() => wallet.connect().catch((err) => setError(err.message))}>Connect Wallet</Button>}
      />
    );
  }

  if (denied) {
    return (
      <EmptyState
        title="Organizer wallet required"
        body="Connect the wallet that created this event to open its attendance report."
        action={<Link to="/organizer" className={buttonClass("secondary")}>Back to dashboard</Link>}
      />
    );
  }

  if (error || !report || !event) {
    return (
      <div>
        <PageTitle title="Attendance report" />
        <Link to={`/organizer/events/${id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent no-print">
          Back to attendees
        </Link>
        <Panel className="mt-4">
          <h1 className="font-display text-2xl font-bold">Report unavailable</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            {error || "Attendance data could not be loaded."} No partial report was generated.
          </p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="print-report">
      <PageTitle title={heading} />
      <div className="no-print">
        <Link to={`/organizer/events/${event.id.toString()}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">
          Back to attendees
        </Link>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button className="w-full sm:w-auto" variant={privacy ? "secondary" : "primary"} onClick={() => setPrivacy(false)}>
            Full report
          </Button>
          <Button className="w-full sm:w-auto" variant={privacy ? "primary" : "secondary"} onClick={() => setPrivacy(true)}>
            Sponsor report
          </Button>
          <Button className="w-full sm:w-auto" onClick={printReport}>
            Print or save PDF
          </Button>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted">
          Use the browser print dialog and choose Save as PDF. The sponsor report keeps attendance totals and explorer links, and leaves out individual attendee wallets.
        </p>
      </div>

      <article className="mt-6 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-8 print:mt-0 print:border-0 print:p-0 print:shadow-none">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">CheckIn · Avalanche Fuji</p>
        <h1 className="mt-2 break-words font-display text-3xl font-bold leading-tight sm:text-4xl">{report.eventName}</h1>
        <p className="mt-2 text-sm text-muted">
          {report.venue} · {report.location}
        </p>
        <p className="mt-1 text-sm text-muted">Generated {report.generatedAtIso}</p>
        {report.privacy ? (
          <p className="mt-3 text-sm leading-6">Privacy-preserving sponsor copy. Individual attendee wallets are omitted.</p>
        ) : (
          <p className="mt-3 text-sm leading-6">Organizer copy. Includes attendee wallets so a reviewer can verify each ticket on the Fuji explorer.</p>
        )}

        {report.empty ? (
          <p className="mt-4 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm leading-6">
            No tickets have been sold for this event. The totals below are zero and are not an attendance claim.
          </p>
        ) : null}

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SummaryStat label="Tickets sold" value={String(report.summary.ticketsSold)} />
          <SummaryStat label="Checked-in attendees" value={String(report.summary.checkedInAttendees)} />
          <SummaryStat label="Attendance rate" value={report.summary.attendanceRate} />
          <SummaryStat label="Unique attending wallets" value={String(report.summary.uniqueAttendingWallets)} />
          <SummaryStat label="Repeat attendees" value={String(report.summary.repeatAttendees)} />
          <SummaryStat label="Unique ticket holders" value={String(report.summary.uniqueTicketHolders)} />
        </dl>
        <p className="mt-3 text-xs leading-5 text-muted">
          Repeat attendees are wallets that checked in to this event and at least one other event from the same organizer.
        </p>

        <section className="mt-8">
          <h2 className="font-display text-xl font-bold">Verify on Avalanche Fuji</h2>
          <ul className="mt-3 grid gap-2 text-sm">
            <ExplorerItem label="Organizer wallet" href={report.organizerUrl} value={report.organizer} />
            <ExplorerItem label="Events contract" href={report.eventsContractUrl} value="CheckInEvents" />
            <ExplorerItem label="Tickets contract" href={report.ticketsContractUrl} value="CheckInTickets" />
            <ExplorerItem label="Rewards contract" href={report.rewardsContractUrl} value="CheckInRewards" />
          </ul>
        </section>

        {report.privacy ? null : (
          <section className="mt-8">
            <h2 className="font-display text-xl font-bold">Attendees</h2>
            {report.attendees.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No attendee rows.</p>
            ) : (
              <>
                <div className="mt-4 grid gap-3 md:hidden print:hidden">
                  {report.attendees.map((row) => (
                    <Panel key={row.ticketId} className="p-4">
                      <p className="font-semibold">{row.ticketCode}</p>
                      <p className="mt-1 break-all text-sm">
                        <a className="text-accent" href={row.walletUrl} target="_blank" rel="noreferrer">
                          {row.wallet}
                        </a>
                      </p>
                      <p className="mt-2 text-sm text-muted">Purchased {row.purchasedAt || "—"}</p>
                      <p className="text-sm">{row.checkInStatus}</p>
                      <p className="text-sm text-muted">Checked in {row.checkedInAt || "—"}</p>
                      <a className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent" href={row.ticketUrl} target="_blank" rel="noreferrer">
                        View ticket on explorer
                      </a>
                    </Panel>
                  ))}
                </div>
                <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-line md:block print:block">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-surface-2 text-muted">
                      <tr>
                        <th className="px-3 py-2 font-medium">Ticket</th>
                        <th className="px-3 py-2 font-medium">Wallet</th>
                        <th className="px-3 py-2 font-medium">Purchased</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Checked in</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.attendees.map((row) => (
                        <tr key={row.ticketId} className="border-t border-line">
                          <td className="px-3 py-2 font-semibold">
                            <a className="text-accent" href={row.ticketUrl} target="_blank" rel="noreferrer">
                              {row.ticketCode}
                            </a>
                          </td>
                          <td className="px-3 py-2">
                            <a className="break-all text-accent" href={row.walletUrl} target="_blank" rel="noreferrer">
                              {row.wallet}
                            </a>
                          </td>
                          <td className="px-3 py-2">{row.purchasedAt ? formatDateTime(BigInt(Math.floor(Date.parse(row.purchasedAt) / 1000))) : "—"}</td>
                          <td className="px-3 py-2">{row.checkInStatus}</td>
                          <td className="px-3 py-2">{row.checkedInAt ? formatDateTime(BigInt(Math.floor(Date.parse(row.checkedInAt) / 1000))) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        <p className="mt-8 text-xs leading-5 text-muted">
          Figures are read from the CheckIn contracts on Avalanche Fuji. {shortAddress(report.organizer)} is the organizer wallet recorded on-chain.
        </p>
      </article>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-bg px-3 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-bold">{value}</dd>
    </div>
  );
}

function ExplorerItem({ label, href, value }: { label: string; href: string; value: string }) {
  return (
    <li className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <span className="text-muted">{label}</span>
      <a className="break-all font-semibold text-accent" href={href} target="_blank" rel="noreferrer">
        {value}
      </a>
    </li>
  );
}
