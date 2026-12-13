import type { EventDetails } from '@evenity/contracts';
import { ArrowRight, Check, Copy, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import type { BookingState } from '../../bookings/booking-state.ts';
import { CommercialCheckoutDialog } from '../../bookings/CommercialCheckoutDialog.tsx';
import { formatInr } from '../../lib/money.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { PostBookingExperience3D } from '../PostBookingExperience3D.tsx';
import { Schedule } from './CinemaEventInfo.tsx';

export function ReservationDialogs({
  state,
  event,
  blocked,
  edit,
  confirm,
  refreshSeats,
}: {
  state: BookingState;
  event: EventDetails;
  blocked: boolean;
  edit(): void;
  confirm(): void;
  refreshSeats?: (() => void) | undefined;
}) {
  const [ticket, setTicket] = useState(false);
  const [copied, setCopied] = useState(false);
  const [commercialOpen, setCommercialOpen] = useState(false);
  const navigate = useNavigate();
  const wallet = () => navigate('/bookings');
  if (state.stage === 'OUTCOME_UNCERTAIN')
    return (
      <Dialog
        title="Booking outcome uncertain"
        description="The server may have confirmed your tickets. Check your booking history before trying again."
        busy={false}
        dismiss={wallet}
      >
        <p role="status">
          {state.history === 'CHECKING'
            ? 'Checking booking history…'
            : state.history === 'REFRESHED'
              ? 'Booking history refreshed.'
              : 'Open My Tickets to refresh your history.'}
        </p>
        <Link className="cin-primary" to="/bookings">
          View My Bookings
        </Link>
      </Dialog>
    );
  if (state.stage === 'CONFIRMED') {
    const { booking, event: bookedEvent } = state.receipt;
    if (ticket)
      return (
        <Dialog
          title="Your ticket"
          description={bookedEvent.name}
          busy={false}
          dismiss={() => setTicket(false)}
        >
          <PostBookingExperience3D booking={booking} event={bookedEvent} />
          <Link className="cin-secondary" to="/bookings">
            View My Bookings
          </Link>
          <button className="cin-secondary" onClick={() => setTicket(false)}>
            Back to confirmation
          </button>
        </Dialog>
      );
    return (
      <Dialog
        key="confirmed"
        title="Booking confirmed"
        description={
          <>
            <span className="cin-seal">
              <Check />
            </span>
            <strong>{bookedEvent.name}</strong>
            <span>{bookedEvent.venue}</span>
            <Schedule value={bookedEvent.dateTime} />
          </>
        }
        busy={false}
        dismiss={wallet}
      >
        <dl className="cin-facts">
          <div>
            <dt>
              {booking.seatIds?.length
                ? booking.tickets +
                  (booking.tickets === 1 ? ' reserved seat' : ' reserved seats')
                : 'Tickets'}
            </dt>
            <dd>{booking.seatIds?.join(', ') ?? booking.tickets}</dd>
          </div>
          <div>
            <dt>Booked total</dt>
            <dd>{formatInr(booking.totalPriceMinor)}</dd>
          </div>
        </dl>
        {BigInt(booking.totalPriceMinor) !== state.review.estimateMinor && (
          <p>
            The booking-time price changed from the estimate of{' '}
            {formatInr(state.review.estimateMinor)}.
          </p>
        )}
        <div className="cin-reference">
          <small>Booking reference</small>
          <code>{booking.id}</code>
          <button
            aria-label="Copy booking reference"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(booking.id)
                .then(() => setCopied(true))
                .catch(() => setCopied(false));
            }}
          >
            <Copy size={15} />
          </button>
          {copied && <span role="status">Copied</span>}
        </div>
        <button
          className="cin-primary"
          data-initial-focus
          onClick={() => setTicket(true)}
        >
          <Ticket size={17} />
          View ticket
        </button>
        <Link className="cin-secondary" to="/bookings">
          View My Bookings
        </Link>
      </Dialog>
    );
  }
  if (state.stage !== 'REVIEWING' && state.stage !== 'SUBMITTING') return null;
  const { review } = state;
  const pending = state.stage === 'SUBMITTING';
  if (commercialOpen) {
    return (
      <CommercialCheckoutDialog
        event={event}
        tickets={review.tickets}
        seatIds={review.seatIds}
        onCompleted={() => refreshSeats?.()}
        dismiss={() => {
          setCommercialOpen(false);
          refreshSeats?.();
        }}
      />
    );
  }
  return (
    <Dialog
      key="review"
      title="Review your booking"
      description={
        <>
          <strong>{event.name}</strong>
          <span>{event.venue}</span>
          <Schedule value={event.dateTime} />
        </>
      }
      busy={pending}
      dismiss={edit}
    >
      <dl className="cin-facts">
        <div>
          <dt>{review.seatIds ? 'Assigned seats' : 'Admission'}</dt>
          <dd>{review.seatIds?.join(', ') ?? 'General admission'}</dd>
        </div>
        <div>
          <dt>
            {review.tickets} ×{' '}
            {formatInr(review.estimateMinor / BigInt(review.tickets))}
          </dt>
          <dd>
            {review.tickets === 1 ? '1 ticket' : review.tickets + ' tickets'}
          </dd>
        </div>
        <div className="cin-total">
          <dt>Total</dt>
          <dd>{formatInr(review.estimateMinor)}</dd>
        </div>
      </dl>
      <small>Availability and price are checked when you confirm.</small>
      <button
        className="cin-primary"
        disabled={pending || blocked}
        onClick={confirm}
      >
        {pending ? 'Reserving…' : 'Confirm booking'}
        <ArrowRight size={17} />
      </button>
      <button
        type="button"
        className="cin-secondary"
        disabled={pending || blocked}
        onClick={() => setCommercialOpen(true)}
      >
        Add food, promo & sandbox pay
      </button>
      <button
        className="cin-secondary"
        data-initial-focus
        disabled={pending}
        onClick={edit}
      >
        Back to seats
      </button>
      {pending && <p role="status">Waiting for the booking server.</p>}
      {blocked && !pending && (
        <p role="alert">
          Availability changed. Return to the hall to review your selection.
        </p>
      )}
    </Dialog>
  );
}
