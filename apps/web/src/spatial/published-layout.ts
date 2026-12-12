import type { EventSeatMapResponse } from '@evenity/contracts';
import { createCinemaLayout } from './cinema/cinema-layout.ts';
import { withInventoryRows } from './inventory-layout.ts';
import { generateVenueLayout } from './venue-engine.ts';
import {
  usesAuditorium,
  resolveVenueConfigForEvent,
} from './venue-resolver.ts';

export function publishedLayout(
  event: { category: string; venue: string },
  map: EventSeatMapResponse,
) {
  const config = resolveVenueConfigForEvent({
    category: event.category,
    venue: event.venue,
    venueLayout: map.venueLayout,
  });
  const layout = usesAuditorium(config.venueType)
    ? createCinemaLayout(config, map.venueLayout, map.seats)
    : generateVenueLayout(withInventoryRows(config, map.seats));
  const unavailableSeatIds = new Set(
    map.seats.filter((s) => !s.available).map((s) => s.seatId),
  );
  return { layout, unavailableSeatIds };
}
