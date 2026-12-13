import type { BookingEventDetails, ShowtimeSummary } from '@evenity/contracts';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  MapPin,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { eventArtwork } from '../../events/event-artwork.ts';

const day = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const time = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

export function Schedule({ value }: { value: string }) {
  const date = new Date(value);
  return (
    <time dateTime={value}>
      {day.format(date)} · {time.format(date)}
    </time>
  );
}

export function CinemaEventInfo({
  event,
  activeEventId,
  showtimes,
}: {
  event: BookingEventDetails;
  activeEventId?: string | undefined;
  showtimes?: readonly ShowtimeSummary[] | undefined;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className="cin-event cin-glass" aria-label="Event information">
      <button
        className="cin-event-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span className="cin-kicker">
          <Clapperboard size={15} /> {event.category}
        </span>
        {open ? <ChevronUp /> : <ChevronDown />}
      </button>
      <div className="cin-event-main">
        {open && (
          <img
            className="cin-artwork"
            src={eventArtwork(event.category)}
            alt=""
            width={46}
            height={64}
          />
        )}
        <div>
          <h1>{event.name}</h1>
          {open && (
            <p>
              <MapPin size={14} />
              {event.venue}
            </p>
          )}
        </div>
      </div>
      {open && (
        <div className="cin-date">
          <CalendarDays size={15} />
          <Schedule value={event.dateTime} />
        </div>
      )}
      {open && showtimes && showtimes.length > 1 && (
        <div
          className="cin-showtimes"
          role="group"
          aria-label="Available showtimes"
        >
          {showtimes.map((item) => {
            const isCurrent = item.id === activeEventId;
            const soldOut = item.seatsAvailable === 0;
            return (
              <Link
                key={item.id}
                to={'/book/' + item.id}
                className={
                  'cin-showtime-chip' +
                  (isCurrent ? ' cin-showtime-active' : '') +
                  (soldOut ? ' cin-showtime-soldout' : '')
                }
                aria-current={isCurrent ? 'page' : undefined}
              >
                <span>{time.format(new Date(item.dateTime))}</span>
                <small>
                  {soldOut ? 'Sold out' : item.seatsAvailable + ' left'}
                </small>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
