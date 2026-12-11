import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { eventAvailability } from '../events/EventCard.tsx';
import { useEventDetails } from '../events/queries.ts';
import { formatInr, multiplyPaise } from '../lib/money.ts';
import { parseWholeNumber } from '../lib/numbers.ts';
import { refreshQueries } from '../lib/server-state.ts';
import { Time, useStartClock } from '../lib/time.tsx';
import {
  EmptyState,
  ErrorMessage,
  LoadError,
  Notice,
  Skeleton,
} from '../ui/feedback.tsx';
import { Button, focusField, QuantitySelector } from '../ui/forms.tsx';
import { bookEvent } from './api.ts';
import {
  bookingMessage,
  bookingRejection,
  type BookingState,
} from './booking-state.ts';
import { readFreshHistory } from './queries.ts';
import { TicketCard } from './TicketCard.tsx';

export default function BookPage() {
  const { eventId } = useParams();
  return <BookingWorkflow key={eventId} id={eventId ?? ''} />;
}

function BookingWorkflow({ id }: { id: string }) {
  const api = useAccountApi();
  const client = useQueryClient();
  const details = useEventDetails(api, id);
  const event = details.data;
  const now = useStartClock(event ? [event.dateTime] : []);
  const [quantity, setQuantity] = useState('1');
  const [quantityError, setQuantityError] = useState<string>();
  const [state, setState] = useState<BookingState>({ stage: 'IDLE' });
  const locked = useRef(false);
  const outcomeHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    outcomeHeading.current?.focus();
  }, [state.stage]);

  async function submit() {
    if (
      locked.current ||
      state.stage !== 'REVIEWING' ||
      !event ||
      details.isError
    )
      return;
    if (
      eventAvailability(event, Date.now()) ||
      state.review.tickets > event.seatsAvailable
    ) {
      setState({
        stage:
          Date.parse(event.dateTime) <= Date.now()
            ? 'EVENT_ALREADY_STARTED'
            : 'INSUFFICIENT_SEATS',
      });
      void refreshQueries(client, api, 'events');
      return;
    }

    locked.current = true;
    const review = state.review;
    setState({ stage: 'SUBMITTING', review });
    try {
      const receipt = await api.call((token) =>
        bookEvent(token, event.id, { tickets: review.tickets }),
      );
      if (!api.isCurrent()) return;
      setState({ stage: 'CONFIRMED', receipt, review });
      void refreshQueries(client, api, 'bookings');
    } catch (error) {
      if (!api.isCurrent()) return;
      const rejection = bookingRejection(error);
      setState(rejection);
      void refreshQueries(client, api, 'events');
      if (rejection.stage !== 'OUTCOME_UNCERTAIN') {
        locked.current = false;
        return;
      }

      try {
        await readFreshHistory(client, api);
        if (api.isCurrent()) setState({ ...rejection, history: 'REFRESHED' });
      } catch {
        if (api.isCurrent()) setState({ ...rejection, history: 'UNAVAILABLE' });
      }
    }
  }

  if (state.stage === 'CONFIRMED') {
    const { receipt, review } = state;
    return (
      <section className="page-stack receipt" data-scene="ticket-reveal">
        <h1 ref={outcomeHeading} tabIndex={-1}>
          Booking confirmed
        </h1>
        <Notice>Your tickets are reserved.</Notice>
        {BigInt(receipt.booking.totalPriceMinor) !== review.estimateMinor && (
          <p className="message">
            The price changed from the estimate of{' '}
            {formatInr(review.estimateMinor)}. Your ticket shows the
            booking-time amount.
          </p>
        )}
        <TicketCard booking={receipt.booking} event={receipt.event} />
        <div className="actions">
          <Link className="button" to="/bookings">
            View My Bookings
          </Link>
          <Link className="button button-secondary" to="/events">
            Discover more events
          </Link>
        </div>
      </section>
    );
  }

  if (state.stage === 'OUTCOME_UNCERTAIN') {
    return (
      <section className="page-stack receipt">
        <h1 ref={outcomeHeading} tabIndex={-1}>
          Booking outcome uncertain
        </h1>
        <ErrorMessage>
          The server may have confirmed your tickets. Check My Bookings before
          making another reservation.
        </ErrorMessage>
        <p role="status">
          {state.history === 'CHECKING' && 'Checking booking history…'}
          {state.history === 'REFRESHED' &&
            'Booking history was refreshed. Review your recent tickets. A result can take time to appear.'}
          {state.history === 'UNAVAILABLE' &&
            'Booking history could not be refreshed. Open My Bookings to check again.'}
        </p>
        {state.requestId && <p>Request reference {state.requestId}</p>}
        <Link className="button" to="/bookings">
          View My Bookings
        </Link>
      </section>
    );
  }

  const message = bookingMessage(state.stage);
  if (details.isFetching && !details.isFetchedAfterMount)
    return <Skeleton message="Loading event…" />;
  if (details.isError && !event)
    return (
      <LoadError
        message="We could not load this event."
        retry={() => void details.refetch()}
      />
    );
  if (!event) {
    return (
      <EmptyState title="Event unavailable">
        {message ?? 'This event may have started or been removed.'}{' '}
        <Link to="/events">Browse events</Link>
      </EmptyState>
    );
  }

  const unavailable = eventAvailability(event, now);
  const review = 'review' in state ? state.review : null;
  const pending = state.stage === 'SUBMITTING';
  const selected = parseWholeNumber(quantity, 1, event.seatsAvailable);

  return (
    <section className="page-stack checkout" data-scene="ticket-counter">
      <Link className="back-link" to="/events">
        ← Back to events
      </Link>
      <header className="page-heading">
        <p className="eyebrow">
          {event.category} · {event.eventCode}
        </p>
        <h1>{event.name}</h1>
        <p>
          {event.venue} · <Time value={event.dateTime} />
        </p>
      </header>
      <div className="checkout-panel">
        <dl className="details-grid">
          <div>
            <dt>Price per ticket</dt>
            <dd>{formatInr(event.ticketPriceMinor)}</dd>
          </div>
          <div>
            <dt>Availability</dt>
            <dd>
              {unavailable ??
                (event.seatsAvailable === 1
                  ? '1 seat available'
                  : event.seatsAvailable + ' seats available')}
            </dd>
          </div>
        </dl>
        {message && <ErrorMessage>{message}</ErrorMessage>}
        {details.isError && (
          <LoadError
            message="We could not refresh this event."
            retry={() => void details.refetch()}
          />
        )}
        {review ? (
          <form
            className="form-stack"
            onSubmit={(formEvent) => {
              formEvent.preventDefault();
              void submit();
            }}
          >
            <h2 ref={pending ? undefined : outcomeHeading} tabIndex={-1}>
              Review your booking
            </h2>
            <p>
              {review.tickets} {review.tickets === 1 ? 'ticket' : 'tickets'}
            </p>
            <p className="estimate">
              Estimated total <strong>{formatInr(review.estimateMinor)}</strong>
            </p>
            <p>
              Evenity checks availability and price when you confirm your
              reservation.
            </p>
            <div className="actions">
              <Button
                type="submit"
                disabled={pending || Boolean(unavailable) || details.isError}
              >
                {pending ? 'Confirming booking…' : 'Confirm booking'}
              </Button>
              <Button
                className="button-secondary"
                disabled={pending}
                onClick={() => setState({ stage: 'SELECTING_QUANTITY' })}
              >
                Change quantity
              </Button>
            </div>
            {pending && <p role="status">Waiting for the booking server.</p>}
          </form>
        ) : unavailable ? (
          <p role="status">Booking is unavailable for this event.</p>
        ) : (
          <form
            className="form-stack"
            noValidate
            onSubmit={(formEvent) => {
              formEvent.preventDefault();
              const count = parseWholeNumber(quantity, 1, event.seatsAvailable);
              if (count === undefined) {
                setQuantityError(
                  'Enter a whole number from 1 to ' +
                    event.seatsAvailable +
                    '.',
                );
                focusField(formEvent.currentTarget, 'quantity');
                return;
              }
              setQuantityError(undefined);
              setState({
                stage: 'REVIEWING',
                review: {
                  tickets: count,
                  estimateMinor: multiplyPaise(event.ticketPriceMinor, count),
                },
              });
            }}
          >
            <QuantitySelector
              label="Ticket quantity"
              value={quantity}
              max={event.seatsAvailable}
              error={quantityError}
              onChange={(value) => {
                setQuantity(value);
                setQuantityError(undefined);
                setState({ stage: 'SELECTING_QUANTITY' });
              }}
            />
            <p className="estimate">
              Estimated total{' '}
              <strong>
                {selected === undefined
                  ? '—'
                  : formatInr(multiplyPaise(event.ticketPriceMinor, selected))}
              </strong>
            </p>
            <p>Final availability is checked when you confirm.</p>
            <Button type="submit" disabled={details.isError}>
              Review booking
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}
