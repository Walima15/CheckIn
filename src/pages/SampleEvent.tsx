import { Link, useParams } from "react-router-dom";
import { CheckoutPanel } from "@/components/CheckoutPanel";
import { EventCover } from "@/components/EventCover";
import { PageTitle, Panel } from "@/components/ui";
import { demoEvents, demoWindow } from "@/data/demoEvents";
import { formatDate, formatTime } from "@/utils/format";

export default function SampleEvent() {
  const { index = "" } = useParams();
  const event = /^\d+$/.test(index) ? demoEvents[Number(index)] : undefined;
  if (!event) {
    return (
      <Panel>
        <p>Event not found.</p>
        <Link className="mt-3 inline-block font-semibold text-accent" to="/events">Back to events</Link>
      </Panel>
    );
  }
  const window = demoWindow(event);
  const start = Math.floor(window.start.getTime() / 1000);

  return (
    <div>
      <PageTitle title={event.name} />
      <div className="overflow-hidden rounded-[2rem] border border-line bg-surface">
        <EventCover src={event.imageURI} category={event.category} name={event.name} className="h-64 sm:h-80" />
        <div className="grid gap-8 p-6 lg:grid-cols-[1.4fr_0.8fr] sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">{event.category}</p>
            <h1 className="mt-2 font-display text-4xl font-bold">{event.name}</h1>
            <p className="mt-4 whitespace-pre-wrap text-muted">{event.description}</p>
            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Date</dt>
                <dd className="font-medium">{formatDate(start)}</dd>
              </div>
              <div>
                <dt className="text-muted">Time</dt>
                <dd className="font-medium">{formatTime(start)} – {formatTime(Math.floor(window.end.getTime() / 1000))}</dd>
              </div>
              <div>
                <dt className="text-muted">Venue</dt>
                <dd className="font-medium">{event.venue}</dd>
              </div>
              <div>
                <dt className="text-muted">Location</dt>
                <dd className="font-medium">{event.location}</dd>
              </div>
            </dl>
            <p className="mt-6 text-sm text-muted">Card, PayPal, and mobile money work without a wallet. AVAX uses Core after this event is published on Avalanche Testnet.</p>
          </div>
          <CheckoutPanel
            draft={{
              eventKey: `sample:${index}`,
              eventName: event.name,
              venue: event.venue,
              location: event.location,
              startsAt: start,
              priceAvax: event.priceAvax,
              maxSupply: event.maxSupply,
            }}
            cryptoEnabled={false}
            cryptoReason="AVAX checkout opens when an organizer publishes this event on Avalanche Testnet. Card and mobile money can be used now."
          />
        </div>
      </div>
    </div>
  );
}
