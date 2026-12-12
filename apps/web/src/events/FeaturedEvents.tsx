import type { EventDetails } from '@evenity/contracts';
import {
  ArrowRight,
  Box,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Ticket,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { InlineVenueStage3D } from '../spatial/InlineVenueStage3D.tsx';
import { eventAvailability } from './availability.ts';
import { eventArtwork } from './event-artwork.ts';

import { EventDetailsButton } from './EventDetailsButton.tsx';

export function FeaturedEvents({
  events,
  now,
  onView,
}: {
  events: EventDetails[];
  now: number;
  onView(id: string): void;
}) {
  const [chosen, setChosen] = useState<string>();
  const [liveStage, setLiveStage] = useState(false);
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
    <section
      className={
        'featured-event' + (liveStage ? ' featured-event-stage-open' : '')
      }
      aria-label="Featured events"
    >
      <img className="featured-art" alt="" src={eventArtwork(event.category)} />
      <div className="featured-content">
        <span className="display-category">
          <Ticket size={13} />
          {event.category}
          {event.city ? ' · ' + event.city : ''}
          {event.language ? ' · ' + event.language : ''}
        </span>
        <p className="feature-title">{event.name}</p>
        {event.synopsis && <p className="feature-synopsis">{event.synopsis}</p>}
        <div className="feature-meta">
          <span>
            <CalendarDays size={14} />
            <Time value={event.dateTime} />
          </span>
          <span>
            <MapPin size={14} />
            {event.venue}
          </span>
          <span className="feature-price-tag">
            From {formatInr(event.ticketPriceMinor)}
          </span>
        </div>
        <div className="actions">
          {unavailable ? (
            <button className="button" disabled>
              {unavailable}
            </button>
          ) : (
            <Link className="button" to={'/book/' + event.id}>
              Book tickets <ArrowRight size={14} />
            </Link>
          )}
          <EventDetailsButton event={event} now={now} onView={onView} />
          <button
            type="button"
            className="button button-secondary"
            aria-pressed={liveStage}
            onClick={() => setLiveStage((v) => !v)}
          >
            <Box size={14} />
            {liveStage ? 'Hide 3D stage' : 'Interactive 3D stage'}
          </button>
        </div>
      </div>
      {liveStage && (
        <div className="featured-stage-dock">
          <InlineVenueStage3D key={event.id} event={event} compact />
        </div>
      )}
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
    </section>
  );
}
