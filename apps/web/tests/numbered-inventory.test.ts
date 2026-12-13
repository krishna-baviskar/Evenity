import { expect, test } from 'vitest';
import { numberedLayout } from '../../api/src/events/numbered-layout.ts';
import { materializeSeats } from '../../api/src/events/venue-seating.ts';
import { createCinemaLayout } from '../src/spatial/cinema/cinema-layout.ts';
import { resolveVenueConfigForEvent } from '../src/spatial/venue-resolver.ts';

test.each([
  ['cinema', 180],
  ['conference', 200],
  ['theatre', 96],
  ['theatre', 172],
  ['concert', 500],
] as const)(
  'renders every numbered %s seat for capacity %i',
  (category, capacity) => {
    const venueLayout = numberedLayout(capacity, category);
    const seats = materializeSeats(venueLayout.blocks ?? []).map((s) => ({
      ...s,
      available: true,
    }));
    const config = resolveVenueConfigForEvent({
      category,
      venue: 'Hall',
      venueLayout,
    });
    const hall = createCinemaLayout(config, venueLayout, seats);
    expect(hall.seatsById.size).toBe(capacity);
    expect(seats.every((s) => hall.seatsById.has(s.seatId))).toBe(true);
    if (category === 'cinema') expect(hall.seatsById.has('L11')).toBe(true);
  },
);
