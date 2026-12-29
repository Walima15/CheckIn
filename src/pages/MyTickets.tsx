import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { nftUrl } from "@/config/network";
import { TxBanner } from "@/components/TxBanner";
import { Button, EmptyState, PageHeader, PageTitle, Panel, StatusPill } from "@/components/ui";
import { useAuth } from "@/hooks/AuthContext";
import { useChainTick } from "@/hooks/useChainTick";
import { useWallet } from "@/hooks/WalletContext";
import { loadOwnedTickets } from "@/services/contracts";
import { readGuestClaims, type GuestClaimRecord } from "@/services/guestPass";
import { loadMyPasses, type PassTicket } from "@/services/payments";
import { parseTxError } from "@/services/errors";
import type { TicketRecord } from "@/types";
import { formatDate, formatTicketCode, shortAddress, ticketStatus } from "@/utils/format";

export default function MyTickets() {
  const wallet = useWallet();
  const auth = useAuth();
  const tick = useChainTick();
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [passes, setPasses] = useState<PassTicket[]>([]);
  const [guestClaims, setGuestClaims] = useState<GuestClaimRecord[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!wallet.address) return;
    let cancelled = false;
    setLoading(true);
    loadOwnedTickets(wallet.address)
      .then((list) => {
        if (!cancelled) setTickets(list);
      })
      .catch((err) => {
        if (!cancelled) setError(parseTxError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wallet.address, tick]);

  useEffect(() => {
    if (!auth.account) {
      setPasses([]);
      return;
    }
    loadMyPasses().then(setPasses).catch(() => setPasses([]));
  }, [auth.account]);

  useEffect(() => {
    setGuestClaims(readGuestClaims());
  }, [tick]);

  return (
    <div>
      <PageTitle title="My Tickets" />
      <TxBanner />
      <PageHeader title="My Tickets">AVAX tickets stay with your wallet. Guest tickets stay on this phone. Card and mobile-money tickets stay with your CheckIn account.</PageHeader>
      {guestClaims.length > 0 ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {guestClaims.map((claim) => (
            <Panel key={claim.eventId}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">Guest ticket</p>
                  <h2 className="mt-1 font-display text-2xl font-bold">{claim.eventName}</h2>
                </div>
                <StatusPill status="VALID" />
              </div>
              <dl className="mt-4 grid gap-2 text-sm">
                <Row label="Held on this phone" value={shortAddress(claim.attendee)} />
                <Row label="Venue" value={claim.venue || "—"} />
              </dl>
              <Link className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold" to={`/guest/${claim.eventId}`}>Open ticket</Link>
            </Panel>
          ))}
        </div>
      ) : null}
      {passes.length > 0 ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {passes.map((pass) => (
            <Panel key={pass.code}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">{pass.code}</p>
                  <h2 className="mt-1 font-display text-2xl font-bold">{pass.eventName}</h2>
                </div>
                <StatusPill status={pass.status === "checked-in" ? "CHECKED IN" : "VALID"} />
              </div>
              <dl className="mt-4 grid gap-2 text-sm">
                <Row label="Paid with" value={pass.methodLabel} />
                <Row label="Amount" value={`$${pass.amountUsd} USD`} />
                <Row label="Venue" value={pass.venue || "—"} />
              </dl>
              <Link className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold" to={`/passes/${pass.code}`}>Open ticket</Link>
            </Panel>
          ))}
        </div>
      ) : null}
      {!wallet.address && passes.length === 0 && guestClaims.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No tickets yet"
            body="Get a free guest ticket on this phone, connect Core Wallet for AVAX tickets, or log in to see tickets bought with a card or mobile money."
            action={<Button onClick={() => wallet.connect().catch((err) => setError(err.message))}>Connect Wallet</Button>}
          />
        </div>
      ) : null}
      {error ? <p className="mt-4 text-sm text-accent">{error}</p> : null}
      {loading ? <p className="mt-4 text-sm text-muted">Loading tickets…</p> : null}
      {wallet.address && !loading && tickets.length === 0 && passes.length === 0 && guestClaims.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No tickets yet" body="Buy a ticket from the events marketplace. It will show up here after the transaction confirms." action={<Link to="/events" className="font-semibold text-accent">Explore Events</Link>} />
        </div>
      ) : null}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {tickets.map((ticket) => {
          const status = ticketStatus(ticket.checkedIn, ticket.event.endTime);
          return (
            <Panel key={ticket.ticketId.toString()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">{formatTicketCode(ticket.ticketId)}</p>
                  <h2 className="mt-1 font-display text-2xl font-bold">{ticket.event.name}</h2>
                </div>
                <StatusPill status={status} />
              </div>
              <dl className="mt-4 grid gap-2 text-sm">
                <Row label="Event date" value={formatDate(ticket.event.startTime)} />
                <Row label="Venue" value={ticket.event.venue} />
                <Row label="Owner wallet" value={shortAddress(ticket.owner)} />
                <Row label="Ticket status" value={status} />
                <Row label="Check-in status" value={ticket.checkedIn ? "Checked in" : "Not checked in"} />
              </dl>
              <div className="mt-5 flex flex-wrap gap-3 text-sm font-semibold">
                <Link className="inline-flex min-h-11 items-center" to={`/tickets/${ticket.ticketId.toString()}`}>Open ticket</Link>
                <a className="inline-flex min-h-11 items-center" href={nftUrl(ticket.ticketId)} target="_blank" rel="noreferrer">View on Explorer</a>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words sm:text-right">{value}</dd>
    </div>
  );
}
