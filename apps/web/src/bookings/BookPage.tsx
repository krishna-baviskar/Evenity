import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { LoadingProgress } from '../components/loading/LoadingProgress.tsx';
import { VenueLoadingScreen } from '../components/loading/VenueLoadingScreen.tsx';
import { eventAvailability } from '../events/availability.ts';
import { eventArtwork } from '../events/event-artwork.ts';
import {
  useEventDetails,
  useEventSeatMap,
  useEventShowtimes,
} from '../events/queries.ts';
import { LOADING_MESSAGES } from '../lib/loading/index.ts';
import { formatInr, multiplyPaise } from '../lib/money.ts';
import { parseWholeNumber } from '../lib/numbers.ts';
import { Time, useStartClock } from '../lib/time.tsx';
import { PostBookingExperience3D } from '../spatial/PostBookingExperience3D.tsx';
import { useExperienceMode } from '../spatial/experience-mode.tsx';
import { CinemaBooking } from '../spatial/cinema/CinemaBooking.tsx';
import { resolveVenueConfigForEvent } from '../spatial/venue-resolver.ts';
import { VenueBookingExplorer } from '../spatial/VenueBookingExplorer.tsx';
import {
  EmptyState,
  ErrorMessage,
  LoadError,
  Notice,
} from '../ui/feedback.tsx';
import { Button, focusField, QuantitySelector } from '../ui/forms.tsx';
import { bookingMessage } from './booking-state.ts';
import { TicketCard } from './TicketCard.tsx';
import { useBookingWorkflow } from './useBookingWorkflow.ts';

export default function BookPage() {
  const { eventId } = useParams();
  const id = eventId?.toLowerCase() ?? '';
  return <BookingWorkflow key={id} id={id} />;
}

function BookingWorkflow({ id }: { id: string }) {
  const api = useAccountApi();
  const { mode } = useExperienceMode();
  const details = useEventDetails(api, id);
  const listed = details.data;

  const seatMap = useEventSeatMap(
    api,
    id,
    Boolean(listed && (listed.bookingMode || mode !== 'classic')),
  );
  const event = useMemo(
    () =>
      listed &&
      !listed.bookingMode &&
      seatMap.data?.eventId === listed.id &&
      seatMap.data.bookingMode === 'ASSIGNED_SEATING'
        ? { ...listed, bookingMode: seatMap.data.bookingMode }
        : listed,
    [listed, seatMap.data],
  );
  const isAssignedSeating = event?.bookingMode === 'ASSIGNED_SEATING';
  const showtimes = useEventShowtimes(api, id, Boolean(event?.seriesId));

  const now = useStartClock(event ? [event.dateTime] : []);
  const [quantity, setQuantity] = useState('1');
  const [quantityError, setQuantityError] = useState<string>();
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [mobileSheetCollapsed, setMobileSheetCollapsed] = useState(false);
  const { state, selectQuantity, reviewQuantity, confirm } =
    useBookingWorkflow(api);
  const outcomeHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    outcomeHeading.current?.focus();
  }, [state.stage]);

  const availableSeatIds = useMemo(() => {
    if (
      !isAssignedSeating ||
      seatMap.data?.eventId !== id ||
      seatMap.data.bookingMode !== 'ASSIGNED_SEATING'
    )
      return undefined;
    return new Set(
      seatMap.data.seats
        .filter((seat) => seat.available)
        .map((seat) => seat.seatId),
    );
  }, [id, isAssignedSeating, seatMap.data]);
  const inventoryReady =
    !isAssignedSeating || Boolean(availableSeatIds && !seatMap.isError);

  // Drop any selected seat that became unavailable after a refresh
  useEffect(() => {
    if (!availableSeatIds) return;
    setSelectedSeats((prev) =>
      prev.filter((seatId) => availableSeatIds.has(seatId)),
    );
  }, [availableSeatIds]);

  const venueConfig = useMemo(
    () =>
      event
        ? resolveVenueConfigForEvent({
            category: event.category,
            venue: event.venue,
            venueLayout: seatMap.data?.venueLayout,
          })
        : undefined,
    [event, seatMap.data?.venueLayout],
  );

  const cinema =
    seatMap.data?.venueLayout?.venueType === 'cinema' ||
    /cinema|imax|screening|movie|film/i.test(
      (event?.category ?? '') + ' ' + (event?.venue ?? ''),
    );
  if (
    event &&
    venueConfig &&
    ((cinema && venueConfig.venueType === 'cinema') ||
      ['theatre', 'concert', 'conference'].includes(venueConfig.venueType)) &&
    mode !== 'classic'
  ) {
    return (
      <CinemaBooking
        event={event}
        config={venueConfig}
        seatMap={seatMap.data}
        showtimes={showtimes.data?.showtimes}
        layoutLoading={seatMap.isLoading}
        mapFailed={isAssignedSeating && seatMap.isError}
        eventFailed={details.isError}
        retry={() => {
          void details.refetch();
          if (isAssignedSeating) void seatMap.refetch();
        }}
        unavailable={eventAvailability(event, now)}
        state={state}
        quantity={quantity}
        changeQuantity={setQuantity}
        selectedSeats={selectedSeats}
        changeSeats={setSelectedSeats}
        review={reviewQuantity}
        edit={selectQuantity}
        confirm={() =>
          void confirm(event, () => {
            if (isAssignedSeating) void seatMap.refetch();
          })
        }
      />
    );
  }

  if (state.stage === 'CONFIRMED') {
    const { receipt, review } = state;
    return (
      <section
        className="page-stack receipt receipt-spatial"
        data-scene="ticket-reveal"
      >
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
        <PostBookingExperience3D {...receipt} />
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
    return (
      <VenueLoadingScreen
        message={LOADING_MESSAGES.venue.architecture}
        stage="Loading event details…"
        progress={25}
      />
    );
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
  const canConfirm =
    inventoryReady &&
    !details.isError &&
    !unavailable &&
    (!review?.seatIds ||
      review.seatIds.every((seatId) => availableSeatIds?.has(seatId)));

  return (
    <section
      className="page-stack checkout checkout-spatial"
      data-scene="ticket-counter"
    >
      <div className="checkout-top-bar">
        <div>
          <Link className="back-link" to="/events">
            ← Back to events
          </Link>
          <header className="page-heading">
            <img
              className="booking-poster"
              src={event.posterUrl || eventArtwork(event.category)}
              alt=""
            />
            <p className="eyebrow">
              {event.category} · {event.eventCode}
              {isAssignedSeating ? ' · Assigned seating' : ''}
            </p>
            <h1>{event.name}</h1>
            <p>
              {event.venue} · <Time value={event.dateTime} />
            </p>
          </header>
        </div>

        <button
          type="button"
          className="button button-secondary button-small mobile-sheet-toggle"
          aria-expanded={!mobileSheetCollapsed}
          onClick={() => setMobileSheetCollapsed((v) => !v)}
        >
          {mobileSheetCollapsed ? 'Open booking panel' : 'Full-screen venue'}
        </button>
      </div>

      <div className="checkout-spatial-grid">
        {inventoryReady ? (
          <VenueBookingExplorer
            config={venueConfig}
            eventTitle={event.name}
            bookingMode={
              isAssignedSeating ? 'ASSIGNED_SEATING' : 'GENERAL_ADMISSION'
            }
            ticketQuantity={selected ?? 1}
            unitPriceMinor={event.ticketPriceMinor}
            availableSeatIds={availableSeatIds}
            inventory={seatMap.data?.seats}
            selectedSeatIds={selectedSeats}
            onChangeSelectedSeats={(nextSeats) => {
              setSelectedSeats(nextSeats);
              if (
                nextSeats.length > 0 &&
                nextSeats.length <= event.seatsAvailable
              ) {
                setQuantity(String(nextSeats.length));
                setQuantityError(undefined);
                selectQuantity();
              }
            }}
          />
        ) : seatMap.isError || seatMap.data ? (
          <LoadError
            message="We could not load the seat map."
            retry={() => void seatMap.refetch()}
          />
        ) : (
          <VenueLoadingScreen
            eventTitle={event.name}
            category={event.category}
            message={LOADING_MESSAGES.venue.inventory}
            stage="Syncing live availability…"
            progress={65}
          />
        )}

        <aside
          className={
            mobileSheetCollapsed
              ? 'checkout-panel checkout-floating-panel checkout-panel-collapsed'
              : 'checkout-panel checkout-floating-panel'
          }
          aria-label="Ticket reservation panel"
        >
          {seatMap.isFetching && seatMap.data ? (
            <div className="ev-background-hud" role="status" aria-live="polite">
              <BrandLoadingIndicator message={LOADING_MESSAGES.venue.refresh} />
            </div>
          ) : null}
          <ol className="reservation-steps" aria-label="Reservation progress">
            <li aria-current={!review ? 'step' : undefined}>
              {isAssignedSeating ? 'Seats' : 'Tickets'}
            </li>
            <li aria-current={review ? 'step' : undefined}>Review</li>
            <li>Confirmation</li>
          </ol>
          <h2 className="reservation-title">
            {isAssignedSeating ? 'Choose your seats' : 'Your reservation'}
          </h2>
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

          {selectedSeats.length > 0 && (
            <p className="selected-positions-pill">
              {isAssignedSeating
                ? 'Selected seats: '
                : 'Previewing sightline: '}
              <strong>{selectedSeats.join(', ')}</strong>
              {isAssignedSeating ? '' : ' (General admission)'}
            </p>
          )}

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
                if (canConfirm) {
                  void confirm(event, () => {
                    if (isAssignedSeating) void seatMap.refetch();
                  });
                }
              }}
            >
              <h2 ref={pending ? undefined : outcomeHeading} tabIndex={-1}>
                Review your booking
              </h2>
              <p>
                {review.tickets} {review.tickets === 1 ? 'ticket' : 'tickets'}
                {review.seatIds && review.seatIds.length > 0
                  ? ` · Seats ${review.seatIds.join(', ')}`
                  : ''}
              </p>
              <p className="estimate">
                Estimated total{' '}
                <strong>{formatInr(review.estimateMinor)}</strong>
              </p>
              <p>
                Evenity checks availability and price when you confirm your
                reservation.
              </p>
              <div className="actions">
                <Button type="submit" disabled={pending || !canConfirm}>
                  {pending ? 'Confirming booking…' : 'Confirm booking'}
                </Button>
                <Button
                  className="button-secondary"
                  disabled={pending}
                  onClick={selectQuantity}
                >
                  Change quantity
                </Button>
              </div>
              {pending && (
                <div
                  className="ev-transaction-overlay"
                  data-testid="transaction-progress-panel"
                  role="status"
                  aria-live="polite"
                >
                  <BrandLoadingIndicator message="Waiting for the booking server." />
                  <LoadingProgress
                    message="Checking availability & issuing reservation…"
                    progress={null}
                    compact
                    announce={false}
                  />
                </div>
              )}
            </form>
          ) : unavailable ? (
            <p role="status">Booking is unavailable for this event.</p>
          ) : (
            <form
              className="form-stack"
              noValidate
              onSubmit={(formEvent) => {
                formEvent.preventDefault();
                if (!inventoryReady || details.isError) return;
                const count = parseWholeNumber(
                  quantity,
                  1,
                  event.seatsAvailable,
                );
                if (count === undefined) {
                  setQuantityError(
                    'Enter a whole number from 1 to ' +
                      event.seatsAvailable +
                      '.',
                  );
                  focusField(formEvent.currentTarget, 'quantity');
                  return;
                }
                if (
                  isAssignedSeating &&
                  (selectedSeats.length !== count ||
                    !selectedSeats.every((seatId) =>
                      availableSeatIds?.has(seatId),
                    ))
                ) {
                  setQuantityError(
                    `Select ${count} available ${count === 1 ? 'seat' : 'seats'} in the venue to continue.`,
                  );
                  return;
                }
                setQuantityError(undefined);
                reviewQuantity(
                  count,
                  event.ticketPriceMinor,
                  isAssignedSeating ? selectedSeats : undefined,
                );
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
                  selectQuantity();
                  const parsedCount = parseWholeNumber(
                    value,
                    1,
                    event.seatsAvailable,
                  );
                  if (
                    parsedCount !== undefined &&
                    selectedSeats.length > parsedCount
                  ) {
                    setSelectedSeats(selectedSeats.slice(0, parsedCount));
                  }
                }}
              />
              <p className="estimate">
                Estimated total{' '}
                <strong>
                  {selected === undefined
                    ? '—'
                    : formatInr(
                        multiplyPaise(event.ticketPriceMinor, selected),
                      )}
                </strong>
              </p>
              <p>Final availability is checked when you confirm.</p>
              <Button
                type="submit"
                disabled={details.isError || !inventoryReady}
              >
                Review booking
              </Button>
            </form>
          )}
        </aside>
      </div>
    </section>
  );
}
