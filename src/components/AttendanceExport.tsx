import { Link } from "react-router-dom";
import { Button, Panel, buttonClass } from "@/components/ui";
import type { AttendeeRow, ChainEvent } from "@/types";
import { downloadAttendeeCsv } from "@/services/reports";

export function AttendanceExport({
  event,
  rows,
  ready,
  error,
  onError,
}: {
  event: ChainEvent;
  rows: AttendeeRow[];
  ready: boolean;
  error: string;
  onError: (message: string) => void;
}) {
  const empty = ready && rows.length === 0;

  function downloadCsv() {
    onError("");
    if (!ready || error) {
      onError("Attendance data is not ready. Reload before exporting.");
      return;
    }
    try {
      downloadAttendeeCsv(event, rows);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not build the attendance CSV.");
    }
  }

  return (
    <Panel className="mt-6">
      <h2 className="font-display text-xl font-bold">Attendance report</h2>
      <p className="mt-1 text-sm leading-6 text-muted">
        Download this event&apos;s attendees, or open a printable report you can save as a PDF for a sponsor.
      </p>
      {empty ? (
        <p className="mt-3 text-sm text-muted">
          No tickets have been sold yet. The CSV will contain column headers only, and the printable report will show zero attendance.
        </p>
      ) : null}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button className="w-full sm:w-auto" onClick={downloadCsv} disabled={!ready || Boolean(error)}>
          Download CSV
        </Button>
        {ready && !error ? (
          <>
            <Link className={buttonClass("secondary", "w-full sm:w-auto")} to={`/organizer/events/${event.id.toString()}/report`}>
              Printable report
            </Link>
            <Link
              className={buttonClass("secondary", "w-full sm:w-auto")}
              to={`/organizer/events/${event.id.toString()}/report?privacy=1`}
            >
              Sponsor report
            </Link>
          </>
        ) : (
          <>
            <Button className="w-full sm:w-auto" variant="secondary" disabled>
              Printable report
            </Button>
            <Button className="w-full sm:w-auto" variant="secondary" disabled>
              Sponsor report
            </Button>
          </>
        )}
      </div>
    </Panel>
  );
}
