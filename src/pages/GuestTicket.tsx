import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { addresses, requireContracts, txUrl } from "@/config/network";
import { TxBanner } from "@/components/TxBanner";
import { Button, PageTitle, Panel, StatusPill } from "@/components/ui";
import { useChainTick } from "@/hooks/useChainTick";
import { useTx } from "@/hooks/TxContext";
import { useWallet } from "@/hooks/WalletContext";
import { getSignedContracts, loadEvent, loadTicket } from "@/services/contracts";
import { parseTxError } from "@/services/errors";
import {
  claimDeadline,
  guestCheckInAvailable,
  guestQrValue,
  loadGuestTicketId,
  readGuestClaim,
  readGuestDevice,
  registerGuestClaim,
  signClaimToWallet,
  type GuestClaimRecord,
} from "@/services/guestPass";
import type { ChainEvent, TicketRecord } from "@/types";
import { formatDateTime, formatTicketCode, shortAddress } from "@/utils/format";

export default function GuestTicket() {
  const { eventId = "" } = useParams();
  const wallet = useWallet();
  const { openTx } = useTx();
  const tick = useChainTick();
  const [event, setEvent] = useState<ChainEvent | null>(null);
  const [claim, setClaim] = useState<GuestClaimRecord | null>(null);
  const [ticket, setTicket] = useState<TicketRecord | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [claimTx, setClaimTx] = useState("");

  useEffect(() => {
    if (!/^\d+$/.test(eventId)) {
      setError("Event not found.");
      return;
    }
    let cancelled = false;
    Promise.all([loadEvent(BigInt(eventId)), guestCheckInAvailable()])
      .then(async ([nextEvent, nextSupported]) => {
        if (cancelled) return;
        setEvent(nextEvent);
        setSupported(nextSupported);
        const device = readGuestDevice();
        let nextClaim = readGuestClaim(eventId);
        if (!nextClaim && nextEvent.priceWei === 0n) {
          nextClaim = await registerGuestClaim({
            eventId: nextEvent.id,
            eventName: nextEvent.name,
            venue: nextEvent.venue,
            location: nextEvent.location,
            startTime: nextEvent.startTime,
            endTime: nextEvent.endTime,
            priceWei: nextEvent.priceWei,
          });
        }
        if (cancelled) return;
        setClaim(nextClaim);
        if (device && nextSupported) {
          const ticketId = await loadGuestTicketId(nextEvent.id, device.address);
          if (ticketId) setTicket(await loadTicket(ticketId));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(parseTxError(err));
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, tick]);

  async function moveToWallet() {
    if (!claim || !ticket) return;
    setError("");
    try {
      requireContracts();
      const device = readGuestDevice();
      if (!device) throw new Error("This phone does not have the ticket key.");
      const session = await wallet.ensureFuji();
      if (session.address.toLowerCase() === device.address.toLowerCase()) {
        throw new Error("Connect a different wallet to move this ticket.");
      }
      const deadline = claimDeadline(Math.floor(Date.now() / 1000) + 3600);
      const signature = await signClaimToWallet({
        ticketId: ticket.ticketId,
        from: device.address,
        to: session.address,
        deadline,
        privateKey: device.privateKey,
      });
      const { tickets } = await getSignedContracts(session.provider);
      openTx({
        title: "Move ticket to wallet",
        type: "Claim ticket and points",
        amountAvax: "0",
        to: addresses.tickets,
        summary: [
          { label: "Ticket", value: formatTicketCode(ticket.ticketId) },
          { label: "From this phone", value: shortAddress(device.address) },
          { label: "To your wallet", value: shortAddress(session.address) },
        ],
        estimateGas: () => tickets.claimToWallet.estimateGas(ticket.ticketId, session.address, deadline, signature),
        send: async () => {
          const gas = await tickets.claimToWallet.estimateGas(ticket.ticketId, session.address, deadline, signature);
          return tickets.claimToWallet(ticket.ticketId, session.address, deadline, signature, {
            gasLimit: (gas * 12n) / 10n,
          });
        },
        onSuccess: (receipt) => {
          setClaimTx(receipt.hash);
        },
      });
    } catch (err) {
      setError(parseTxError(err));
    }
  }

  if (error && !claim) return <Panel><p>{error}</p></Panel>;
  if (!event || !claim) return <p className="text-sm text-muted">Preparing your ticket…</p>;

  const checkedIn = Boolean(ticket?.checkedIn);
  const qr = ticket ? undefined : guestQrValue(claim);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[0.9fr_1.1fr]">
      <PageTitle title={event.name} />
      <div className="lg:col-span-2">
        <TxBanner />
      </div>
      <Panel className="text-center">
        <div className="mx-auto w-full max-w-[252px] rounded-2xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full">
          {ticket ? (
            <QRCodeSVG
              value={JSON.stringify({
                v: 1,
                network: "avalanche-testnet",
                chainId: 43113,
                tickets: addresses.tickets,
                ticketId: ticket.ticketId.toString(),
              })}
              size={220}
              includeMargin
            />
          ) : (
            <QRCodeSVG value={qr || ""} size={220} includeMargin />
          )}
        </div>
        <p className="mt-4 font-display text-2xl font-bold">
          {ticket ? formatTicketCode(ticket.ticketId) : "Guest ticket"}
        </p>
        <p className="text-sm text-muted">Show this QR code to the organizer.</p>
      </Panel>
      <div className="space-y-4">
        <Panel>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">No wallet needed</p>
              <h1 className="break-words font-display text-3xl font-bold leading-tight">{event.name}</h1>
            </div>
            <StatusPill status={checkedIn ? "CHECKED IN" : "VALID"} />
          </div>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <Info label="Event date" value={formatDateTime(event.startTime)} />
            <Info label="Venue" value={event.venue} />
            <Info label="Location" value={event.location} />
            <Info label="Held on this phone" value={shortAddress(claim.attendee)} />
            <Info label="Check-in status" value={checkedIn ? "Checked in" : "Not checked in"} />
          </dl>
          <p className="mt-4 text-sm text-muted">
            This ticket stays on this phone. CheckIn never asks for a seed phrase. The organizer records attendance on Avalanche when they scan the QR.
          </p>
          {supported === false ? (
            <p className="mt-3 text-sm text-warn">
              The live Fuji contracts cannot mint wallet-free tickets yet. Keep this QR. After the updated contracts are deployed, the organizer can check you in on-chain.
            </p>
          ) : null}
          <Link className="mt-4 inline-block text-sm font-semibold text-accent" to={`/events/${event.id.toString()}`}>
            View event
          </Link>
        </Panel>

        {ticket ? (
          <Panel>
            <h2 className="font-display text-xl font-bold">Move to a wallet</h2>
            <p className="mt-1 text-sm text-muted">
              Connect Core later if you want this ticket and its points on a wallet you control. Your wallet pays the small testnet fee.
            </p>
            {wallet.address ? (
              <Button className="mt-4 w-full sm:w-auto" onClick={moveToWallet}>
                Move ticket to {shortAddress(wallet.address)}
              </Button>
            ) : (
              <Button className="mt-4 w-full sm:w-auto" onClick={() => wallet.connect().catch((err) => setError(err.message))}>
                Connect Wallet
              </Button>
            )}
            {claimTx ? (
              <a className="mt-3 inline-block text-sm font-semibold text-accent" href={txUrl(claimTx)} target="_blank" rel="noreferrer">
                View claim on Avalanche Explorer
              </a>
            ) : null}
          </Panel>
        ) : (
          <Panel>
            <h2 className="font-display text-xl font-bold">Keep this phone handy</h2>
            <p className="mt-1 text-sm text-muted">
              Clearing browser data on this phone removes the ticket key. After check-in you can move the ticket to Core Wallet.
            </p>
          </Panel>
        )}
        {error ? <p className="text-sm text-accent">{error}</p> : null}
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium break-all">{value}</dd>
    </div>
  );
}
