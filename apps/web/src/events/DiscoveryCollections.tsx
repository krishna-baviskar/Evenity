import type { EventDetails } from '@evenity/contracts';
import { ChevronLeft, ChevronRight, Box } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { eventAvailability } from './availability.ts';
import { eventArtwork } from './event-artwork.ts';
import './discovery.css';

// Browser history entries retain rail positions when a customer returns from booking.
const positions = new Map<string, number>();

export function Collection({
  title,
  description,
  children,
  controls,
  landscape = false,
}: {
  title: string;
  description: string;
  children: ReactNode;
  controls?: ReactNode;
  landscape?: boolean;
}) {
  const id = useId();
  const entry = useLocation().key + '/' + title;
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const el = track.current!;
    el.scrollLeft = positions.get(entry) ?? 0;
    return () => {
      positions.set(entry, el.scrollLeft);
      if (positions.size > 120)
        positions.delete(positions.keys().next().value!);
    };
  }, [entry]);
  useEffect(() => {
    const el = track.current!;
    function measure() {
      setEdges({
        start: el.scrollLeft <= 1,
        end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
      });
    }
    measure();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);
    observer?.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer?.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [children]);
  function move(direction: number) {
    const el = track.current!;
    el.scrollBy({ left: direction * el.clientWidth * 0.85 });
  }
  return (
    <section className="discovery-collection" aria-labelledby={id}>
      <header>
        <div>
          <h2 id={id}>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="collection-controls">
          {controls}
          <button
            className="round-control"
            disabled={edges.start}
            aria-label={'Previous in ' + title}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="round-control"
            disabled={edges.end}
            aria-label={'Next in ' + title}
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </header>
      <div
        className={'discovery-track' + (landscape ? ' landscape' : '')}
        tabIndex={0}
        aria-label={title + ' carousel'}
        role="group"
        ref={track}
      >
        {children}
      </div>
    </section>
  );
}

export function DiscoveryCollections({
  events,
  now,
  onView,
}: {
  events: EventDetails[];
  now: number;
  onView(id: string): void;
}) {
  const [category, setCategory] = useState('');
  const eligible = events.filter((e) => Date.parse(e.dateTime) > now);
  const sold = (e: EventDetails) => e.totalCapacity - e.seatsAvailable;
  const ranked = eligible
    .filter((e) => sold(e) > 0)
    .sort((a, b) => sold(b) - sold(a) || a.dateTime.localeCompare(b.dateTime));
  const categories = [...new Set(ranked.map((e) => e.category))];
  const selected = categories.includes(category) ? category : '';
  function poster(event: EventDetails, rank?: number, spotlight = false) {
    const unavailable = eventAvailability(event, now);
    const content = (
      <>
        <img
          loading="lazy"
          src={
            (spotlight && event.bannerUrl) ||
            event.posterUrl ||
            eventArtwork(event.category)
          }
          alt=""
          onError={(e) => {
            const fallback = eventArtwork(event.category);
            if (!e.currentTarget.src.endsWith(fallback))
              e.currentTarget.src = fallback;
          }}
        />
        {rank && (
          <b className="poster-rank" aria-hidden="true">
            {rank}
          </b>
        )}
        {spotlight && (
          <span className="preview-symbol" aria-hidden="true">
            <Box aria-hidden="true" />
          </span>
        )}
        <span className="poster-caption">
          <small aria-hidden="true">{event.category}</small>
          {!unavailable && (
            <span className="poster-sr-only">
              {spotlight ? 'Explore venue for' : 'Open booking for'}
            </span>
          )}{' '}
          <strong>{event.name}</strong>
        </span>
      </>
    );
    return (
      <div className="discovery-poster" key={event.id}>
        {unavailable ? (
          <div className="poster-image">{content}</div>
        ) : (
          <Link
            className="poster-image"
            to={'/book/' + event.id}
            onClick={() => onView(event.id)}
          >
            {content}
          </Link>
        )}
        <small>
          {event.venue} · <Time value={event.dateTime} />
        </small>
        <strong>{unavailable ?? formatInr(event.ticketPriceMinor)}</strong>
      </div>
    );
  }
  const spotlight = eligible.filter(
    (e) => e.bookingMode === 'ASSIGNED_SEATING',
  );
  return (
    <>
      {spotlight.length > 0 && (
        <Collection
          title="3D Spotlight"
          description="Explore assigned seating before choosing your tickets."
          landscape
        >
          {spotlight.map((e) => poster(e, undefined, true))}
        </Collection>
      )}
      {ranked.length > 0 && (
        <>
          <Collection
            title="Top 10 Events"
            description="Upcoming performances with the most tickets currently reserved."
          >
            {ranked.slice(0, 10).map((e, i) => poster(e, i + 1))}
          </Collection>
          <Collection
            title="Trending Entertainment"
            description="Explore popular performances by category."
            controls={
              <div
                className="trending-categories"
                role="group"
                aria-label="Trending category"
              >
                {['', ...categories].map((c) => (
                  <button
                    key={c}
                    aria-pressed={c === selected}
                    onClick={() => setCategory(c)}
                  >
                    {c || 'All'}
                  </button>
                ))}
              </div>
            }
          >
            {ranked
              .filter((e) => !selected || e.category === selected)
              .map((e) => poster(e))}
          </Collection>
        </>
      )}
      <Collection
        title="Recently Added Events"
        description="The latest additions to the programme."
        controls={<Link to="/events?sort=recent">View all</Link>}
      >
        {[...eligible]
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
          .map((e) => poster(e))}
      </Collection>
    </>
  );
}
