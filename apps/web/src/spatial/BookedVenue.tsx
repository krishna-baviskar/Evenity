import type { BookingDetails } from '@evenity/contracts';
import { useMemo, type ReactNode } from 'react';

import { useAccountApi } from '../auth/session.tsx';
import { useEventSeatMap } from '../events/queries.ts';
import { LoadError, Skeleton } from '../ui/feedback.tsx';
import { createCinemaLayout } from './cinema/cinema-layout.ts';
import { withInventoryRows } from './inventory-layout.ts';
import {
  generateVenueLayout,
  type GeneratedVenueLayout,
} from './venue-engine.ts';
import { resolveVenueConfigForEvent } from './venue-resolver.ts';

interface SavedVenue {
  layout: GeneratedVenueLayout;
  unavailableSeatIds: ReadonlySet<string>;
}

export function BookedVenue({
  booking,
  category,
  venue,
  children,
}: {
  booking: BookingDetails;
  category: string;
  venue: string;
  children(venue: SavedVenue): ReactNode;
}) {
  const api = useAccountApi();
  const query = useEventSeatMap(api, booking.eventId, true);
  const map = query.data;
  const saved = useMemo(() => {
    if (!map || map.eventId !== booking.eventId) return;
    const config = resolveVenueConfigForEvent({
      category,
      venue,
      venueLayout: map.venueLayout,
    });
    const layout =
      config.venueType === 'cinema' || config.venueType === 'theatre'
        ? createCinemaLayout(config, map.venueLayout, map.seats)
        : generateVenueLayout(withInventoryRows(config, map.seats));
    const unavailableSeatIds = new Set(
      map.seats.filter((s) => !s.available).map((s) => s.seatId),
    );
    const booked = booking.seatIds ?? [];
    if (map.bookingMode === 'ASSIGNED_SEATING') {
      if (
        booked.length !== booking.tickets ||
        !booked.length ||
        new Set(booked).size !== booked.length ||
        map.seats.length !== layout.seats.length ||
        !map.seats.every((s) => layout.seatsById.has(s.seatId)) ||
        !booked.every((id) => unavailableSeatIds.has(id))
      )
        return;
    } else if (booked.length) return;
    return { layout, unavailableSeatIds };
  }, [booking.eventId, booking.seatIds, booking.tickets, category, venue, map]);

  if (query.isPending || (query.isFetching && !query.isFetchedAfterMount))
    return (
      <Skeleton message="Loading the saved venue and seat availability…" />
    );
  if (query.isError || !saved)
    return (
      <LoadError
        message={
          query.isError || map?.eventId !== booking.eventId
            ? 'Could not load the seat map for this ticket.'
            : 'The saved seat map does not match this reservation.'
        }
        retry={() => void query.refetch()}
      />
    );
  return children(saved);
}
