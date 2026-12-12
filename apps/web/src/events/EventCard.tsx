import type { EventDetails } from '@evenity/contracts';
import { CalendarDays, MapPin } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router-dom';

import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { Button } from '../ui/forms.tsx';
import { eventAvailability } from './availability.ts';
import { eventArtwork } from './event-artwork.ts';

export function EventCard({
  event,
  now,
}: {
  event: EventDetails;
  now: number;
}) {
  const titleId = useId();
  const unavailable = eventAvailability(event, now);
  return (
    <article className="event-card" aria-labelledby={titleId}>
      <div className="event-card-band" data-category={event.category}>
        <img src={eventArtwork(event.category)} loading="lazy" alt="" />
        <span className="category">{event.category}</span>
        <span className="event-code">{event.eventCode}</span>
      </div>
      <div className="event-card-body">
        <h2 id={titleId}>{event.name}</h2>
        <p className="event-line">
          <MapPin size={15} aria-hidden="true" />
          {event.venue}
        </p>
        <p className="event-line">
          <CalendarDays size={15} aria-hidden="true" />
          <Time value={event.dateTime} />
        </p>
        <p className="event-availability">
          {unavailable ?? event.seatsAvailable + ' seats available'}
        </p>
        <div className="event-card-actions">
          <strong>{formatInr(event.ticketPriceMinor)}</strong>
          {unavailable ? (
            <Button disabled>Book tickets</Button>
          ) : (
            <Link
              className="button"
              to={'/book/' + event.id}
              aria-label={'Book tickets for ' + event.name}
            >
              Book tickets
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
