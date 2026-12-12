import type { BookingEventDetails } from '@evenity/contracts';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  MapPin,
} from 'lucide-react';
import { useState } from 'react';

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

export function CinemaEventInfo({ event }: { event: BookingEventDetails }) {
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
    </section>
  );
}
