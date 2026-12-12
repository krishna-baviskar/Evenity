import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import { useAccountApi } from '../auth/session.tsx';
import { useStartClock } from '../lib/time.tsx';
import { BookedVenue } from '../spatial/BookedVenue.tsx';
import { BookedAuditorium } from '../spatial/cinema/BookedAuditorium.tsx';
import { EmptyState, LoadError, Skeleton } from '../ui/feedback.tsx';
import { isUpcomingBooking } from './booking-state.ts';
import { bookingHistory } from './queries.ts';

export default function BookingExperiencePage() {
  const { bookingId } = useParams();
  const api = useAccountApi();
  const history = useQuery(bookingHistory(api));
  const ticket = history.data?.bookings.find(
    (item) => item.id === bookingId?.toLowerCase(),
  );
  const now = useStartClock(ticket ? [ticket.event.dateTime] : []);

  if (history.isPending || (history.isFetching && !history.isFetchedAfterMount))
    return <Skeleton message="Opening your booking…" />;
  if (history.isError)
    return (
      <LoadError
        message="We could not load your bookings."
        retry={() => void history.refetch()}
      />
    );
  if (!ticket || !isUpcomingBooking(ticket, now))
    return (
      <EmptyState title="Booking unavailable">
        Open an upcoming confirmed ticket in{' '}
        <Link to="/bookings">My Bookings</Link> to explore the venue.
      </EmptyState>
    );
  return (
    <BookedVenue
      key={ticket.id}
      booking={ticket}
      venue={ticket.event.venue}
      category={ticket.event.category}
    >
      {(venue) => (
        <BookedAuditorium
          {...venue}
          event={ticket.event}
          bookedSeats={ticket.seatIds ?? []}
        />
      )}
    </BookedVenue>
  );
}
