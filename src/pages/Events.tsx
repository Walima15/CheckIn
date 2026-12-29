import { useEffect, useMemo, useState } from "react";
import { ChainEventCard, EventCard } from "@/components/EventCard";
import { CardSkeleton, inputClass, Notice, PageHeader, PageTitle } from "@/components/ui";
import { demoEvents, demoWindow } from "@/data/demoEvents";
import { useChainTick } from "@/hooks/useChainTick";
import { loadEvents } from "@/services/contracts";
import { parseTxError } from "@/services/errors";
import { loadProfiles } from "@/services/metadata";
import type { ChainEvent } from "@/types";
import { CATEGORIES, formatDate, formatTime, shortAddress } from "@/utils/format";

export default function Events() {
  const tick = useChainTick();
  const [events, setEvents] = useState<ChainEvent[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  useEffect(() => {
    let cancelled = false;
    loadEvents()
      .then(async (list) => {
        if (cancelled) return;
        setEvents(list);
        setNames(await loadProfiles(list.map((event) => event.organizer)));
      })
      .catch((err) => {
        if (!cancelled) {
          setEvents([]);
          setError(parseTxError(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (events || []).filter((event) => {
      const haystack = `${event.name} ${event.location} ${event.venue} ${event.category} ${event.organizer}`.toLowerCase();
      const matchesQuery = !q || haystack.includes(q);
      const matchesCategory = category === "All" || event.category === category;
      return matchesQuery && matchesCategory;
    });
  }, [events, query, category]);

  const samples = demoEvents
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => !(events || []).some((item) => item.name === event.name));

  return (
    <div>
      <PageTitle title="Events" />
      <PageHeader title="Events">
        Discover events and pay with AVAX, card, Apple Pay, Google Pay, PayPal, or mobile money.
      </PageHeader>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <input className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search events, cities, venues" />
        <select className={`${inputClass} sm:max-w-[220px]`} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option>All</option>
          {CATEGORIES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {events === null ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((event) => (
          <ChainEventCard
            key={event.id.toString()}
            event={event}
            organizer={names[event.organizer.toLowerCase()] || shortAddress(event.organizer)}
          />
        ))}
      </div>
      {events && filtered.length === 0 ? (
        <p className="mt-6 text-sm text-muted">
          {query.trim() || category !== "All"
            ? "No on-chain events match that search."
            : "No events have been published on Avalanche Testnet yet."}
        </p>
      ) : null}

      {samples.length > 0 ? (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-bold">Sample events</h2>
          <p className="mt-2 text-sm text-muted">Buy these with a card, PayPal, or mobile money now. AVAX checkout is available after an organizer publishes the event on Avalanche Testnet.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {samples.map(({ event, index }) => {
              const window = demoWindow(event);
              return (
                <EventCard
                  key={event.name}
                  name={event.name}
                  image={event.imageURI}
                  organizer="Sample organizer"
                  date={formatDate(Math.floor(window.start.getTime() / 1000))}
                  time={`${formatTime(Math.floor(window.start.getTime() / 1000))} – ${formatTime(Math.floor(window.end.getTime() / 1000))}`}
                  location={event.location}
                  price={event.priceAvax}
                  remaining={String(event.maxSupply)}
                  category={event.category}
                  href={`/events/sample/${index}`}
                  badge="Sample"
                  action="Buy Ticket"
                />
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
