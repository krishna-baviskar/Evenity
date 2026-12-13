import type { BookingHistoryEntry } from '@evenity/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { BrandLoadingIndicator } from '../components/loading/BrandLoadingIndicator.tsx';
import { TicketWalletSkeleton } from '../components/loading/LoadingSkeletons.tsx';
import { ApiError, outcomeUncertain } from '../lib/http.ts';
import { refreshQueries } from '../lib/server-state.ts';
import { useStartClock } from '../lib/time.tsx';
import { useExperienceMode } from '../spatial/experience-mode.tsx';
import { ConfirmationDialog } from '../ui/Dialog.tsx';
import {
  EmptyState,
  ErrorMessage,
  LoadError,
  Notice,
} from '../ui/feedback.tsx';
import { Button, Select } from '../ui/forms.tsx';
import { cancelBooking } from './api.ts';
import { isUpcomingBooking } from './booking-state.ts';
import { DigitalPassDialog } from './DigitalPassDialog.tsx';
import { bookingHistory, readFreshHistory } from './queries.ts';
import { TicketCard } from './TicketCard.tsx';

const rejectionMessages: Record<string, string> = {
  BOOKING_ALREADY_CANCELLED: 'This booking was already cancelled.',
  EVENT_ALREADY_STARTED:
    'This event has already started. Cancellation is closed.',
  BOOKING_NOT_FOUND: 'This booking is no longer available in your wallet.',
  BOOKING_CANCELLATION_NOT_ALLOWED: 'This booking cannot be cancelled.',
};

type Feedback = { tone: 'success' | 'error'; text: string };

const TicketRevealWebglCanvas = lazy(
  () => import('../spatial/TicketRevealWebglCanvas.tsx'),
);

export default function WalletPage() {
  const api = useAccountApi();
  const client = useQueryClient();
  const { mode, webglAvailable, reducedMotion } = useExperienceMode();
  const options = bookingHistory(api);
  const history = useQuery(options);
  const [view, setView] = useState('all');
  const [selected, setSelected] = useState<BookingHistoryEntry>();
  const [passDialogTicket, setPassDialogTicket] =
    useState<BookingHistoryEntry>();
  const [inspectedPassId, setInspectedPassId] = useState<string>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const tickets = history.data?.bookings ?? [];
  const now = useStartClock(tickets.map((ticket) => ticket.event.dateTime));
  const visible = tickets.filter((ticket) => {
    if (view === 'upcoming') return isUpcomingBooking(ticket, now);
    if (view === 'past') return Date.parse(ticket.event.dateTime) <= now;
    if (view === 'cancelled') return ticket.status === 'CANCELLED';
    return true;
  });
  const confirmedTickets = tickets.filter(
    (ticket) => ticket.status === 'CONFIRMED',
  );
  const activePass =
    confirmedTickets.find((ticket) => ticket.id === inspectedPassId) ??
    confirmedTickets[0];

  async function cancel() {
    if (!selected || locked.current) return;
    const current = history.data?.bookings.find(
      (booking) => booking.id === selected.id,
    );
    if (!current || !isUpcomingBooking(current, Date.now())) {
      setSelected(undefined);
      setFeedback({
        tone: 'error',
        text: 'This ticket is no longer eligible for cancellation.',
      });
      void refreshQueries(client, api, 'bookings');
      return;
    }

    locked.current = true;
    setPending(true);
    setFeedback(undefined);
    try {
      const result = await api.call((token) =>
        cancelBooking(token, current.id),
      );
      if (!api.isCurrent()) return;
      await client.cancelQueries({ queryKey: options.queryKey });
      if (!api.isCurrent()) return;
      client.setQueryData(
        options.queryKey,
        (previous) =>
          previous && {
            bookings: previous.bookings.map((ticket) =>
              ticket.id === current.id
                ? { ...result.booking, event: result.event }
                : ticket,
            ),
          },
      );
      setFeedback({
        tone: 'success',
        text: 'Booking cancelled. The seats are available again.',
      });
      void refreshQueries(client, api, 'bookings');
    } catch (error) {
      if (!api.isCurrent()) return;
      if (outcomeUncertain(error)) {
        void refreshQueries(client, api, 'events');
        let latest;
        try {
          latest = await readFreshHistory(client, api);
        } catch {
          // The user can refresh the wallet after a read failure.
        }
        if (!api.isCurrent()) return;
        const ticket = latest?.bookings.find(
          (booking) => booking.id === current.id,
        );
        setFeedback(
          ticket?.status === 'CANCELLED'
            ? {
                tone: 'success',
                text: 'The refreshed wallet shows this booking is cancelled.',
              }
            : {
                tone: 'error',
                text: 'We could not confirm cancellation. Refresh your wallet and check this ticket before retrying.',
              },
        );
      } else {
        const text =
          error instanceof ApiError ? rejectionMessages[error.code] : undefined;
        setFeedback({
          tone: 'error',
          text:
            text ??
            'Cancellation was rejected. Refresh your wallet and try again.',
        });
        void refreshQueries(client, api, 'bookings');
      }
    } finally {
      locked.current = false;
      setPending(false);
      setSelected(undefined);
    }
  }

  return (
    <section className="page-stack" data-scene="ticket-wallet">
      <header className="page-heading">
        <h1 ref={heading} tabIndex={-1}>
          My Bookings
        </h1>
        <p>
          Your wallet shows the current event details and the price recorded
          when you booked.
        </p>
      </header>
      {feedback?.tone === 'success' && <Notice>{feedback.text}</Notice>}
      {feedback?.tone === 'error' && (
        <ErrorMessage>{feedback.text}</ErrorMessage>
      )}
      {history.isPending ? (
        <TicketWalletSkeleton count={3} />
      ) : history.isError ? (
        <LoadError
          message="We could not load your bookings."
          retry={() => void history.refetch()}
        />
      ) : tickets.length ? (
        <>
          {activePass && mode !== 'classic' && webglAvailable && (
            <section
              className="wallet-pass-showcase"
              aria-label="Interactive 3D ticket pass"
            >
              <div className="wallet-pass-copy">
                <span className="display-category">Digital Pass Showcase</span>
                <h2>{activePass.event.name}</h2>
                <p>
                  {activePass.event.venue} ·{' '}
                  {activePass.seatIds?.length
                    ? 'Seats ' + activePass.seatIds.join(', ')
                    : activePass.tickets +
                      (activePass.tickets === 1 ? ' ticket' : ' tickets')}
                </p>
                {confirmedTickets.length > 1 && (
                  <div
                    className="wallet-pass-pills"
                    role="group"
                    aria-label="Select 3D pass"
                  >
                    {confirmedTickets.slice(0, 6).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="inline-stage-btn"
                        aria-pressed={item.id === activePass.id}
                        onClick={() => setInspectedPassId(item.id)}
                      >
                        {item.event.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="wallet-pass-canvas">
                <Suspense
                  fallback={
                    <div
                      className="ev-background-hud"
                      role="status"
                      aria-live="polite"
                    >
                      <BrandLoadingIndicator message="Preparing 3D pass…" />
                    </div>
                  }
                >
                  <TicketRevealWebglCanvas
                    booking={activePass}
                    event={activePass.event}
                    reducedMotion={reducedMotion}
                  />
                </Suspense>
              </div>
            </section>
          )}
          <div className="wallet-controls">
            <Select
              label="Show tickets"
              value={view}
              onChange={(event) => setView(event.currentTarget.value)}
            >
              <option value="all">All bookings</option>
              <option value="upcoming">Upcoming confirmed</option>
              <option value="past">Past events</option>
              <option value="cancelled">Cancelled tickets</option>
            </Select>
            <Button
              className="button-secondary"
              disabled={history.isFetching}
              onClick={() => void history.refetch()}
            >
              {history.isFetching ? (
                <BrandLoadingIndicator message="Refreshing…" />
              ) : (
                'Refresh bookings'
              )}
            </Button>
          </div>
          {visible.length ? (
            <div className="wallet-grid">
              {visible.map((ticket) => (
                <TicketCard
                  key={ticket.id}
                  booking={ticket}
                  event={ticket.event}
                  cancelledAt={ticket.cancelledAt}
                >
                  {isUpcomingBooking(ticket, now) && (
                    <div className="actions">
                      <Button
                        className="button-secondary"
                        onClick={() => setPassDialogTicket(ticket)}
                      >
                        Digital pass & QR
                      </Button>
                      <Link
                        className="button button-secondary"
                        to={'/bookings/' + ticket.id + '/experience'}
                      >
                        Experience in 3D
                      </Link>
                      <Button
                        className="button-secondary"
                        onClick={() => setSelected(ticket)}
                      >
                        Cancel booking
                      </Button>
                    </div>
                  )}
                </TicketCard>
              ))}
            </div>
          ) : (
            <EmptyState title="No tickets in this view">
              Choose a different ticket status.
            </EmptyState>
          )}
        </>
      ) : (
        <EmptyState title="No bookings yet">
          <Link to="/events">Browse upcoming events</Link> to reserve your first
          ticket.
        </EmptyState>
      )}
      {passDialogTicket && (
        <DigitalPassDialog
          booking={passDialogTicket}
          event={passDialogTicket.event}
          dismiss={() => setPassDialogTicket(undefined)}
        />
      )}
      {selected && (
        <ConfirmationDialog
          title="Cancel booking?"
          description={
            <>
              <p>
                <strong>{selected.event.name}</strong> · {selected.tickets}{' '}
                {selected.tickets === 1 ? 'ticket' : 'tickets'}
              </p>
              <p>
                Reference <span className="breakable">{selected.id}</span>
              </p>
              <p>
                The reservation will be cancelled and the seats will return to
                availability.
              </p>
            </>
          }
          dismissLabel="Keep booking"
          confirmLabel="Confirm cancellation"
          busyLabel="Cancelling booking…"
          busy={pending}
          dismiss={() => setSelected(undefined)}
          confirm={() => void cancel()}
          fallbackFocus={heading}
        />
      )}
    </section>
  );
}
