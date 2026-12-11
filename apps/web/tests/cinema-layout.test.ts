import { expect, test } from 'vitest';

import { createCinemaLayout } from '../src/spatial/cinema/cinema-layout.ts';
import { CINEMA_VENUE_CONFIG } from '../src/spatial/venue-engine.ts';
import { resolveVenueConfigForEvent } from '../src/spatial/venue-resolver.ts';

test('stages a twelve-row demonstration and fits actual unpositioned blocks around physical aisles without changing their seat IDs', () => {
  const demo = createCinemaLayout(CINEMA_VENUE_CONFIG, null);
  expect(demo.seats).toHaveLength(216);
  expect(demo.seatsById.has('L18')).toBe(true);
  const blocks = [3, 11, 2, 6].map((seatsPerRow, i) => ({
    id: 'bank' + i,
    label: 'Bank ' + i,
    idPrefix: 'B' + i + '-',
    rowLabels: ['M', 'N'],
    seatsPerRow,
    seatClass: 'prime',
  }));
  const raw = { venueType: 'cinema', blocks };
  const config = resolveVenueConfigForEvent({
    category: 'cinema',
    venue: 'Arc',
    venueLayout: raw,
  });
  const actual = createCinemaLayout(config, raw);
  expect(actual.seats).toHaveLength(44);
  expect(actual.seatsById.has('B1-N11')).toBe(true);
  for (let i = 1; i < blocks.length; i++) {
    const before = actual.seats.filter((s) => s.blockId === blocks[i - 1]!.id);
    const after = actual.seats.filter((s) => s.blockId === blocks[i]!.id);
    const aisle =
      Math.min(...after.map((s) => s.position[0] - s.seatWidth / 2)) -
      Math.max(...before.map((s) => s.position[0] + s.seatWidth / 2));
    expect(aisle).toBeGreaterThan(1);
  }
  const stored = {
    ...actual.config,
    blocks: actual.config.blocks.map((block) => ({
      ...block,
      origin: [block.origin[0], 1.3, -2] as [number, number, number],
    })),
  };
  const configured = createCinemaLayout(stored, {
    ...raw,
    venueConfig: stored,
  });
  expect(configured.seatsById.get('B1-M1')?.position[1]).toBe(1.3);
});
