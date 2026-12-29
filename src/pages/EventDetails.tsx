import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addresses, addressUrl, contractsConfigured } from "@/config/network";
import { EventCover } from "@/components/EventCover";
import { TxBanner } from "@/components/TxBanner";
import { CheckoutPanel } from "@/components/CheckoutPanel";
import { Button, PageTitle, Panel } from "@/components/ui";
import { readGuestClaim } from "@/services/guestPass";
import { useChainTick } from "@/hooks/useChainTick";
import { useTx } from "@/hooks/TxContext";
import { useWallet } from "@/hooks/WalletContext";
import { decodeTicketId, loadEvent } from "@/services/contracts";
import { getSignedContracts } from "@/services/contracts";
import { parseTxError } from "@/services/errors";
import { loadProfiles, recordView } from "@/services/metadata";
import type { ChainEvent } from "@/types";
import { formatAvax, formatDate, formatTime, shortAddress } from "@/utils/format";

export default function EventDetails() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const tick = useChainTick();
  const wallet = useWallet();
  const { openTx } = useTx();
  const [event, setEvent] = useState<ChainEvent | null>(null);
  const [organizerName, setOrganizerName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!/^\d+$/.test(id)) {
      setLoading(false);
      setError("Event not found.");
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadEvent(BigInt(id))
      .then(async (value) => {
        if (cancelled) return;
        setEvent(value);
        const names = await loadProfiles([value.organizer]);
        setOrganizerName(names[value.organizer.toLowerCase()] || shortAddress(value.organizer));
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(parseTxError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    recordView(id);
    return () => {
      cancelled = true;
    };
  }, [id, tick]);

  async function buy() {
    if (!event) return;
    setError("");
    try {
      if (!contractsConfigured) throw new Error("Deploy the contracts before buying a ticket.");
      const session = await wallet.ensureFuji();
      const { tickets } = await getSignedContracts(session.provider);
      const value = event.priceWei;
      openTx({
        title: "Buy ticket",
        type: "Ticket purchase",
        amountAvax: formatAvax(value),
        to: addresses.tickets,
        summary: [
          { label: "Event", value: event.name },
          { label: "Your wallet", value: shortAddress(session.address) },
        ],
        estimateGas: () => tickets.buyTicket.estimateGas(event.id, { value }),
        send: async () => {
          const gas = await tickets.buyTicket.estimateGas(event.id, { value });
          return tickets.buyTicket(event.id, { value, gasLimit: (gas * 12n) / 10n });
        },
        onSuccess: (receipt) => {
          const ticketId = decodeTicketId(receipt);
          navigate(ticketId ? `/tickets/${ticketId.toString()}?tx=${receipt.hash}` : `/tickets?tx=${receipt.hash}`);
        },
      });
    } catch (err) {
      setError(parseTxError(err));
    }
  }

  if (loading) return <p className="text-sm text-muted">Loading event from Avalanche…</p>;
  if (!event) return <Panel><p>{error || "Event not found."}</p></Panel>;

  const remaining = event.maxSupply - event.sold;
  const soldOut = remaining === 0n || !event.active;

  return (
    <div>
      <PageTitle title={event.name} />
      <TxBanner />
      <div className="overflow-hidden rounded-[2rem] border border-line bg-surface">
        <EventCover src={event.imageURI} category={event.category} name={event.name} className="h-64 sm:h-80" />
        <div className="grid gap-6 p-4 sm:gap-8 sm:p-8 lg:grid-cols-[1.4fr_0.8fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{event.category}</p>
            <h1 className="mt-2 break-words font-display text-3xl font-bold leading-tight sm:text-4xl">{event.name}</h1>
            <p className="mt-4 whitespace-pre-wrap text-muted">{event.description}</p>
            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              <Detail label="Organizer" value={organizerName} />
              <Detail label="Date" value={formatDate(event.startTime)} />
              <Detail label="Time" value={`${formatTime(event.startTime)} – ${formatTime(event.endTime)}`} />
              <Detail label="Venue" value={event.venue} />
              <Detail label="Location" value={event.location} />
              <Detail label="Blockchain network" value="Avalanche Testnet · C-Chain" />
            </dl>
            <p className="mt-6 text-sm font-semibold">Powered by Avalanche C-Chain</p>
            {event.demo ? <p className="mt-2 text-sm text-warn">This is a demo event published on testnet.</p> : null}
          </div>
          <div>
            {event.priceWei === 0n && !soldOut ? (
              <Panel className="mb-4">
                <p className="text-sm text-muted">No wallet or AVAX</p>
                <h2 className="mt-1 font-display text-2xl font-bold">Get a free ticket</h2>
                <p className="mt-2 text-sm text-muted">
                  Register on this phone. CheckIn creates a ticket key here and never asks for a seed phrase. The organizer checks you in at the door.
                </p>
                <Button
                  className="mt-4 w-full"
                  onClick={() => navigate(`/guest/${event.id.toString()}`)}
                >
                  {readGuestClaim(event.id.toString()) ? "Open my guest ticket" : "Get ticket without a wallet"}
                </Button>
              </Panel>
            ) : null}
            <CheckoutPanel
              draft={{
                eventKey: `chain:${event.id.toString()}`,
                eventName: event.name,
                venue: event.venue,
                location: event.location,
                startsAt: Number(event.startTime),
                priceAvax: formatAvax(event.priceWei),
                maxSupply: Number(event.maxSupply),
              }}
              cryptoEnabled={contractsConfigured && !soldOut}
              cryptoReason={
                contractsConfigured
                  ? soldOut
                    ? event.active
                      ? "Ticket sales are closed."
                      : "The organizer paused sales."
                    : undefined
                  : "Deploy the contracts before paying with AVAX. Card and mobile money still issue a ticket."
              }
              onCrypto={buy}
            />
            {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
            <a className="mt-3 flex min-h-11 items-center text-sm text-accent" href={addressUrl(event.organizer)} target="_blank" rel="noreferrer">
              Organizer on explorer
            </a>
            {wallet.address?.toLowerCase() === event.organizer.toLowerCase() ? (
              <Link className="mt-3 flex min-h-11 items-center justify-center text-sm font-semibold" to={`/events/${event.id.toString()}/edit`}>
                Edit event
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
