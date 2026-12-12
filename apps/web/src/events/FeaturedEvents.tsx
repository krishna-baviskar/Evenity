import type { EventDetails } from '@evenity/contracts';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Ticket,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { eventAvailability } from './availability.ts';
import { eventArtwork } from './event-artwork.ts';

const EventVenuePreview = lazy(() => import('./EventVenuePreview.tsx'));

export function FeaturedEvents({
  events,
  now,
}: {
  events: EventDetails[];
  now: number;
}) {
  const [chosen, setChosen] = useState<string>();
  const [previewId, setPreviewId] = useState<string>();
  const [details, setDetails] = useState(false);
  const index = Math.max(
    0,
    events.findIndex((event) => event.id === chosen),
  );
  const event = events[index];
  if (!event) return null;
  const unavailable = eventAvailability(event, now);
  function move(direction: number) {
    setChosen(events[(index + direction + events.length) % events.length]!.id);
  }
  return (
    <section className="featured-event" aria-label="Featured events">
      <img className="featured-art" alt="" src={eventArtwork(event.category)} />
      <div className="featured-content">
        <span className="display-category">
          <Ticket size={15} />
          {event.category}
        </span>
        <p className="feature-title">{event.name}</p>
        <div className="feature-meta">
          <span>
            <CalendarDays size={16} />
            <Time value={event.dateTime} />
          </span>
          <span>
            <MapPin size={16} />
            {event.venue}
          </span>
        </div>
        <div className="actions">
          {unavailable ? (
            <button className="button" disabled>
              {unavailable}
            </button>
          ) : (
            <Link className="button" to={'/book/' + event.id}>
              Book tickets <ArrowRight size={16} />
            </Link>
          )}
          <button
            className="button button-secondary"
            onClick={() => {
              setPreviewId(undefined);
              setDetails(true);
            }}
          >
            View details
          </button>
        </div>
      </div>
      {events.length > 1 && (
        <div className="feature-controls">
          <button
            className="round-control"
            aria-label="Previous featured event"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {index + 1} / {events.length}
          </span>
          <button
            className="round-control"
            aria-label="Next featured event"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {details && (
        <Dialog
          title={event.name}
          busy={false}
          dismiss={() => setDetails(false)}
          description={
            <>
              {event.synopsis && <p>{event.synopsis}</p>}
              <dl className="programme-metadata">
                {event.city && (
                  <div>
                    <dt>City</dt>
                    <dd>{event.city}</dd>
                  </div>
                )}
                {event.language && (
                  <div>
                    <dt>Language</dt>
                    <dd>{event.language}</dd>
                  </div>
                )}
                {event.genre && (
                  <div>
                    <dt>Genre</dt>
                    <dd>{event.genre}</dd>
                  </div>
                )}
                {event.performer && (
                  <div>
                    <dt>Performer</dt>
                    <dd>{event.performer}</dd>
                  </div>
                )}
              </dl>
              <p>
                {event.category} · {event.eventCode}
              </p>
              <p>
                {event.venue} · <Time value={event.dateTime} />
              </p>
              <p>
                {formatInr(event.ticketPriceMinor)} per ticket ·{' '}
                {unavailable ?? event.seatsAvailable + ' seats available'}
              </p>
              <p>
                {event.bookingMode === 'ASSIGNED_SEATING'
                  ? 'Assigned seating'
                  : 'General admission'}
              </p>
            </>
          }
        >
          {previewId === event.id && (
            <Suspense fallback={<p role="status">Opening venue…</p>}>
              <EventVenuePreview event={event} />
            </Suspense>
          )}
          <div className="actions">
            <button
              className="button button-secondary"
              aria-expanded={previewId === event.id}
              onClick={() =>
                setPreviewId(previewId === event.id ? undefined : event.id)
              }
            >
              Experience venue
            </button>
            <button
              className="button button-secondary"
              data-initial-focus
              onClick={() => setDetails(false)}
            >
              Close
            </button>
            {!unavailable && (
              <Link className="button" to={'/book/' + event.id}>
                Book tickets
              </Link>
            )}
          </div>
        </Dialog>
      )}
    </section>
  );
}
