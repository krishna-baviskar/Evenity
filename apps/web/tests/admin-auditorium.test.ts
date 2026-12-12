import { expect, test } from 'vitest';
import { editorVenueBase, makeVenueDraft } from '../src/admin/venue-draft.ts';
import { createCinemaLayout } from '../src/spatial/cinema/cinema-layout.ts';
import { resolveVenueConfigForEvent } from '../src/spatial/venue-resolver.ts';
import { concert } from './event-fixtures.ts';

test('enlarging cinema rows and seats leaves room for the aisles and reproduces the draft at checkout', () => {
  const base = editorVenueBase(undefined, undefined, 'cinema');
  const rows = 'ABCDEFGHIJKLMNOPQR'.split('');
  const draft = makeVenueDraft(base, {
    mode: 'ASSIGNED_SEATING',
    blocks: { centre: { rows: rows.join(','), seats: '16' } },
    seatWidths: { prime: '0.95' },
  });
  expect(draft.error).toBe('');
  expect(draft.seatCount).toBe(576);
  const { config, seats } = draft.layout;
  const centre = seats.filter((s) => s.blockId === 'centre');
  const lastLeft = Math.max(
    ...seats
      .filter((s) => s.blockId === 'left')
      .map((s) => s.position[0] + s.seatWidth / 2),
  );
  const firstCentre = Math.min(
    ...centre.map((s) => s.position[0] - s.seatWidth / 2),
  );
  expect(firstCentre - lastLeft).toBeGreaterThan(1);
  expect(centre[0]?.seatWidth).toBe(0.95);
  expect(config.aisles[0]!.start[0]).toBeGreaterThan(lastLeft);
  expect(config.aisles[0]!.start[0]).toBeLessThan(firstCentre);
  expect(config.dimensions.width / 2).toBeGreaterThan(
    Math.max(...seats.map((s) => Math.abs(s.position[0]) + s.seatWidth / 2)),
  );
  const back = Math.max(...seats.map((s) => s.position[2]));
  expect(config.dimensions.depth / 2).toBeGreaterThan(back + 1);
  expect(config.cameras.overview.position[2]).toBeGreaterThan(back);
  const stored = { ...draft.payload };
  const saved = resolveVenueConfigForEvent({
    category: 'cinema',
    venue: 'Main hall',
    venueLayout: stored,
  });
  const checkout = createCinemaLayout(saved, stored);
  expect(checkout.seats.map((s) => [s.id, s.position, s.seatWidth])).toEqual(
    seats.map((s) => [s.id, s.position, s.seatWidth]),
  );
});

test('the editor and customer hall include extra inventory seats after a section edit', () => {
  const block = {
    id: 'circle',
    label: 'Circle',
    rowLabels: ['A'],
    seatsPerRow: 2,
    seatClass: 'prime',
  };
  const event = { ...concert, category: 'cinema' };
  const map = {
    eventId: event.id,
    bookingMode: 'ASSIGNED_SEATING' as const,
    venueLayout: { venueType: 'cinema', blocks: [block] },
    seats: [1, 2, 3].map((n) => ({
      seatId: n === 3 ? 'EXT-3' : 'A' + n,
      blockId: n === 3 ? 'overflow' : 'circle',
      rowLabel: n === 3 ? 'EXT' : 'A',
      seatNumber: n,
      seatClass: n === 3 ? 'classic' : 'prime',
      available: true,
    })),
  };
  const base = editorVenueBase(event, map, 'cinema');
  const draft = makeVenueDraft(base, { blocks: { circle: { seats: '3' } } });
  expect(draft.seatCount).toBe(4);
  const added = draft.layout.seatsById.get('EXT-3');
  expect(added).toBeDefined();
  const stored = { ...draft.payload };
  const saved = resolveVenueConfigForEvent({
    category: 'cinema',
    venue: event.venue,
    venueLayout: stored,
  });
  const checkout = createCinemaLayout(saved, stored, [
    ...map.seats,
    { ...map.seats[0]!, seatId: 'A3', seatNumber: 3 },
  ]);
  expect(checkout.seatsById.get('EXT-3')?.position).toEqual(added?.position);
});

test.each(['concert', 'conference'])(
  '%s uses the editable cinema banks and keeps its event type',
  (category) => {
    const base = editorVenueBase(undefined, undefined, category);
    const draft = makeVenueDraft(base, {
      mode: 'ASSIGNED_SEATING',
      blocks: { centre: { rows: 'A,B', seats: '8' } },
    });
    expect(base.linkedBanks).toBe(true);
    expect(draft.payload.venueType).toBe(category);
    expect(draft.error).toBe('');
    expect(draft.seatCount).toBe(32);
  },
);
