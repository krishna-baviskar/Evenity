import type { EventDetails } from '@evenity/contracts';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dialog } from '../ui/Dialog.tsx';
import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { eventAvailability } from './availability.ts';
import { EventReviewsSection } from './EventReviewsSection.tsx';

const EventVenuePreview = lazy(() => import('./EventVenuePreview.tsx'));

export function EventDetailsButton({
  event,
  now,
  onView,
}: {
  event: EventDetails;
  now: number;
  onView(id: string): void;
}) {
  const [previewId, setPreviewId] = useState<string>();
  const [details, setDetails] = useState(false);
  const unavailable = eventAvailability(event, now);
  return (
    <>
      <button
        className="button button-secondary"
        onClick={() => {
          setPreviewId(undefined);
          setDetails(true);
          onView(event.id);
        }}
      >
        View details
      </button>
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
          <EventReviewsSection eventId={event.id} />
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
    </>
  );
}
