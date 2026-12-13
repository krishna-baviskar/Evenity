import type { EventDetails } from '@evenity/contracts';
import { CalendarDays, Heart, MapPin } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useOptionalAccountApi } from '../auth/session.tsx';
import { refreshQueries } from '../lib/server-state.ts';
import { saveFavourite } from './api.ts';
import { useId } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { Button } from '../ui/forms.tsx';
import { eventAvailability } from './availability.ts';
import { EventDetailsButton } from './EventDetailsButton.tsx';
import { eventArtwork } from './event-artwork.ts';

export function EventCard({
  event,
  now,
  onView,
}: {
  event: EventDetails;
  now: number;
  onView(id: string): void;
}) {
  const titleId = useId();
  const api = useOptionalAccountApi();
  const location = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () => {
      if (!api) {
        return Promise.reject(new Error('AUTH_REQUIRED'));
      }
      return api.call((token) =>
        saveFavourite(token, event.id, !event.favourite),
      );
    },
    onSuccess: () => {
      if (api) void refreshQueries(client, api, 'events');
    },
  });
  const unavailable = eventAvailability(event, now);
  return (
    <article className="event-card" aria-labelledby={titleId}>
      <div className="event-card-band" data-category={event.category}>
        <img
          src={event.posterUrl || eventArtwork(event.category)}
          loading="lazy"
          alt=""
        />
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
          <button
            type="button"
            className="round-control"
            aria-pressed={Boolean(event.favourite)}
            aria-label={'Favourite ' + event.name}
            disabled={save.isPending}
            onClick={() => {
              if (!api) {
                navigate('/login', {
                  state: {
                    returnTo:
                      location.pathname + location.search + location.hash,
                  },
                });
                return;
              }
              save.mutate();
            }}
          >
            <Heart size={16} fill={event.favourite ? 'currentColor' : 'none'} />
          </button>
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
        <EventDetailsButton event={event} now={now} onView={onView} />
        {save.isError && (
          <p role="alert">Could not update favourites. Try again.</p>
        )}
      </div>
    </article>
  );
}
