import type {
  BookingDetails,
  BookingEventDetails,
  BookingResponse,
} from '@evenity/contracts';
import { Ticket } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { formatInr } from '../lib/money.ts';
import { Time } from '../lib/time.tsx';
import { Status } from '../ui/feedback.tsx';

interface TicketProps {
  booking: BookingDetails;
  event: BookingResponse['event'] | BookingEventDetails;
  cancelledAt?: string | null;
  children?: ReactNode;
}

export function TicketCard({
  booking,
  event,
  cancelledAt,
  children,
}: TicketProps) {
  const title = useId();
  return (
    <article className="ticket" aria-labelledby={title}>
      <header className="ticket-header">
        <Ticket aria-hidden="true" />
        <Status tone={booking.status === 'CONFIRMED' ? 'success' : 'neutral'}>
          {booking.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled'}
        </Status>
      </header>
      <div className="ticket-body">
        {'eventCode' in event && (
          <p className="ticket-meta">
            {event.category} · {event.eventCode}
          </p>
        )}
        <h2 id={title}>{event.name}</h2>
        <p>
          {event.venue} <span aria-hidden="true">·</span>{' '}
          <Time value={event.dateTime} />
        </p>
        <dl className="details-grid">
          <div>
            <dt>Ticket quantity</dt>
            <dd>{booking.tickets}</dd>
          </div>
          {booking.seatIds && booking.seatIds.length > 0 && (
            <div>
              <dt>Assigned seats</dt>
              <dd>{booking.seatIds.join(', ')}</dd>
            </div>
          )}
          <div>
            <dt>Booked unit price</dt>
            <dd>{formatInr(booking.unitPriceMinor)}</dd>
          </div>
          <div>
            <dt>Booking amount ({booking.currency})</dt>
            <dd className="ticket-total">
              {formatInr(booking.totalPriceMinor)}
            </dd>
          </div>
          <div>
            <dt>Booked at</dt>
            <dd>
              <Time value={booking.bookedAt} />
            </dd>
          </div>
          {cancelledAt && (
            <div>
              <dt>Cancelled at</dt>
              <dd>
                <Time value={cancelledAt} />
              </dd>
            </div>
          )}
        </dl>
      </div>
      <footer className="ticket-stub">
        <div>
          <p>Booking reference</p>
          <strong>{booking.id}</strong>
        </div>
        {children}
      </footer>
    </article>
  );
}
