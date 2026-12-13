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
import './poster-wall.css';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { InlineVenueStage3D } from '../spatial/InlineVenueStage3D.tsx';
import { eventAvailability } from './availability.ts';
import { eventArtwork } from './event-artwork.ts';

import { EventDetailsButton } from './EventDetailsButton.tsx';

export function FeaturedEvents({
  events: performances,
  now,
  onView,
  onPublicDetails,
  cinematic = false,
}: {
  cinematic?: boolean;
  events: EventDetails[];
  now: number;
  onView(id: string): void;
  onPublicDetails?(event: EventDetails): void;
}) {
  const seen = new Set<string>();
  const events = performances.filter((item) => {
    const key = item.seriesId ?? item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const [chosen, setChosen] = useState<string>();
  const [liveStage, setLiveStage] = useState(false);
  const index = Math.max(
    0,
    events.findIndex((event) => event.id === chosen),
  );
  const event = events[index];
  if (!event) return null;
  const screenings = event.seriesId
    ? performances
        .filter((item) => item.seriesId === event.seriesId)
        .sort((a, b) => a.dateTime.localeCompare(b.dateTime))
    : [];
  const unavailable = eventAvailability(event, now);
  function move(direction: number) {
    setChosen(events[(index + direction + events.length) % events.length]!.id);
  }
  return (
    <section
      className={
        'featured-event poster-feature' +
        (cinematic ? ' discovery-hero' : '') +
        (liveStage ? ' featured-event-stage-open' : '')
      }
      aria-label="Featured events"
    >
      {cinematic ? (
        <img
          className="hero-art"
          onError={({ currentTarget }) => {
            const fallback = eventArtwork(event.category);
            if (!currentTarget.src.endsWith(fallback))
              currentTarget.src = fallback;
          }}
          src={
            event.bannerUrl || event.posterUrl || eventArtwork(event.category)
          }
          alt=""
        />
      ) : (
        <div className="poster-rail">
          {events.map((item, i) => {
            let offset = (i - index + events.length) % events.length;
            if (offset > events.length / 2) offset -= events.length;
            if (Math.abs(offset) > 2) return null;
            return (
              <button
                type="button"
                key={item.id}
                data-position={offset}
                className="rail-poster"
                aria-label={'Feature ' + item.name}
                aria-pressed={offset === 0}
                onClick={() => setChosen(item.id)}
              >
                <img
                  src={item.posterUrl || eventArtwork(item.category)}
                  alt=""
                />
                {(!item.posterUrl || item.category !== 'cinema') && (
                  <span aria-hidden="true">{item.name}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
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
        {screenings.length > 1 && (
          <nav
            className="screening-times"
            aria-label={'Screenings of ' + event.name}
          >
            {screenings.map((show) =>
              eventAvailability(show, now) ? (
                <span key={show.id}>
                  <Time value={show.dateTime} /> ? Unavailable
                </span>
              ) : (
                <Link key={show.id} to={'/book/' + show.id}>
                  <Time value={show.dateTime} />
                </Link>
              ),
            )}
          </nav>
        )}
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
          {onPublicDetails ? (
            <button
              className="button button-secondary"
              onClick={() => onPublicDetails(event)}
            >
              View details
            </button>
          ) : (
            <EventDetailsButton event={event} now={now} onView={onView} />
          )}
          {!onPublicDetails && (
            <button
              type="button"
              className="button button-secondary"
              aria-pressed={liveStage}
              onClick={() => setLiveStage((v) => !v)}
            >
              <Box size={14} />
              {liveStage ? 'Hide 3D stage' : 'Interactive 3D stage'}
            </button>
          )}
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
