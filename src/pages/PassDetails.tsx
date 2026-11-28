import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { PageTitle, Panel, StatusPill } from "@/components/ui";
import { loadPass, passQrValue, type PassTicket } from "@/services/payments";
import { formatDate } from "@/utils/format";

export default function PassDetails() {
  const { code = "" } = useParams();
  const [pass, setPass] = useState<PassTicket | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadPass(code)
      .then(setPass)
      .catch((err) => setError(err instanceof Error ? err.message : "Ticket not found."));
  }, [code]);

  if (error) return <Panel><p>{error}</p></Panel>;
  if (!pass) return <p className="text-sm text-muted">Loading ticket…</p>;

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title={pass.eventName} />
      <Panel>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">{pass.code}</p>
            <h1 className="mt-1 font-display text-3xl font-bold">{pass.eventName}</h1>
          </div>
          <StatusPill status={pass.status === "checked-in" ? "CHECKED IN" : "VALID"} />
        </div>
        <div className="mt-6 flex justify-center rounded-3xl bg-white p-4">
          <QRCodeSVG value={passQrValue(pass.code)} size={220} includeMargin />
        </div>
        <dl className="mt-6 grid gap-3 text-sm">
          <Row label="Paid with" value={pass.methodLabel} />
          <Row label="Amount" value={`$${pass.amountUsd} USD · ${pass.amountAvax} AVAX`} />
          <Row label="Holder" value={pass.holderName} />
          <Row label="Date" value={pass.startsAt ? formatDate(pass.startsAt) : "—"} />
          <Row label="Venue" value={pass.venue || "—"} />
          {pass.phoneHint ? <Row label="Mobile number" value={pass.phoneHint} /> : null}
        </dl>
        <p className="mt-4 text-xs text-muted">Show this QR at the door. It was issued by test checkout and is not an on-chain AVAX ticket.</p>
        <Link className="mt-4 inline-block text-sm font-semibold text-accent" to="/tickets">Back to my tickets</Link>
      </Panel>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
