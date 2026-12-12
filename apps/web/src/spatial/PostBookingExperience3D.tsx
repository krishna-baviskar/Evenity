import type { BookingResponse } from '@evenity/contracts';
import { ArrowRight } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';

import { useExperienceMode } from './experience-mode.tsx';

const TicketRevealWebglCanvas = lazy(
  () => import('./TicketRevealWebglCanvas.tsx'),
);

export function PostBookingExperience3D({ booking, event }: BookingResponse) {
  const { mode, reducedMotion } = useExperienceMode();
  return (
    <section
      className="post-booking-showcase"
      aria-label="Ticket viewer"
      data-testid="post-booking-3d-showcase"
    >
      {mode !== 'classic' && (
        <figure className="ticket-3d-stage">
          <Suspense fallback={<p role="status">Opening your ticket…</p>}>
            <TicketRevealWebglCanvas
              booking={booking}
              event={event}
              reducedMotion={reducedMotion}
            />
          </Suspense>
          <figcaption className="post-booking-caption">
            <strong>
              {booking.seatIds?.length
                ? (booking.seatIds.length === 1 ? 'Seat ' : 'Seats ') +
                  booking.seatIds.join(', ')
                : 'General admission'}
            </strong>
            <span>Drag to rotate your ticket.</span>
          </figcaption>
        </figure>
      )}
      <Link
        className="button"
        data-initial-focus
        to={'/bookings/' + booking.id + '/experience'}
      >
        {booking.seatIds?.length
          ? 'Experience from your booked seat'
          : 'Explore the venue'}
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}
