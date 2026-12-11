import { expect, test } from 'vitest';

import {
  generateVenueLayout,
  validateVenueConfig,
  type VenueType,
} from '../src/spatial/venue-engine.ts';
import {
  resolveVenueConfigForEvent,
  resolveVenueTemplate,
} from '../src/spatial/venue-resolver.ts';
import { evaluateVenueViewQuality } from '../src/spatial/view-quality.ts';

const ALL_VENUES: readonly VenueType[] = [
  'cinema',
  'concert',
  'theatre',
  'sports',
  'conference',
  'festival',
];

test('validates all six procedural venue templates with unique stable seat and zone identifiers', () => {
  for (const type of ALL_VENUES) {
    const config = resolveVenueTemplate(type);
    expect(config.venueType).toBe(type);
    expect(validateVenueConfig(config).success).toBe(true);

    const layout = generateVenueLayout(config);
    const uniqueSeatIds = new Set(layout.seats.map((seat) => seat.id));
    expect(uniqueSeatIds.size).toBe(layout.seats.length);

    const uniqueZoneIds = new Set(layout.zones.map((zone) => zone.id));
    expect(uniqueZoneIds.size).toBe(layout.zones.length);
  }
});

test('builds authentic concert, theatre, sports, conference and standing-only festival architectures', () => {
  // Concert: monumental stage, standing GA floor + stage-side zones, reserved bowls, VIP platforms, and balconies
  const concert = generateVenueLayout(resolveVenueTemplate('concert'));
  expect(concert.config.focalGeometry.kind).toBe('arena-stage');
  expect(concert.zones.length).toBeGreaterThanOrEqual(2);
  expect(concert.seats.length).toBeGreaterThan(40);
  expect(concert.config.balconies.length).toBeGreaterThanOrEqual(1);

  // Theatre: proscenium stage, orchestra + mezzanine + balcony + boxes, realistic overhang sightline variance
  const theatre = generateVenueLayout(resolveVenueTemplate('theatre'));
  expect(theatre.config.focalGeometry.kind).toBe('proscenium-stage');
  const theatreLevels = new Set(theatre.seats.map((seat) => seat.level));
  expect(theatreLevels.has('orchestra')).toBe(true);
  expect(theatreLevels.has('mezzanine')).toBe(true);
  expect(theatreLevels.has('balcony')).toBe(true);
  expect(theatreLevels.has('box')).toBe(true);
  const theatreQuality = evaluateVenueViewQuality(theatre);
  const scores = [...theatreQuality.scoresBySeatId.values()];
  expect(Math.max(...scores) - Math.min(...scores)).toBeGreaterThanOrEqual(12);

  // Sports: central playing field, running track, multiple surrounding grandstands + VIP boxes
  const sports = generateVenueLayout(resolveVenueTemplate('sports'));
  expect(sports.config.focalGeometry.kind).toBe('stadium-field');
  expect(sports.config.focalGeometry.hasRunningTrack).toBe(true);
  expect(sports.config.blocks.length).toBeGreaterThanOrEqual(4);

  // Conference: keynote stage + presentation display, central and side aisles, front premium delegate rows
  const conference = generateVenueLayout(resolveVenueTemplate('conference'));
  expect(conference.config.focalGeometry.kind).toBe('keynote-stage');
  expect(conference.config.aisles.length).toBeGreaterThanOrEqual(3);
  expect(
    conference.seats.some(
      (seat) => seat.classId === 'prime' || seat.classId === 'vip',
    ),
  ).toBe(true);

  // Festival: multiple stages, GA + VIP viewing zones, illuminated pathways, zero fabricated numbered seats
  const festival = generateVenueLayout(resolveVenueTemplate('festival'));
  expect(festival.config.focalGeometry.kind).toBe('festival-grounds');
  expect(
    festival.config.focalGeometry.secondaryStages?.length ?? 0,
  ).toBeGreaterThanOrEqual(2);
  expect(festival.seats).toHaveLength(0);
  expect(festival.zones.length).toBeGreaterThanOrEqual(3);
  expect(festival.zones.some((zone) => zone.classId === 'vip')).toBe(true);

  // Category resolver maps real event records to the appropriate venue template
  expect(
    resolveVenueConfigForEvent({
      category: 'theatre',
      venue: 'West Stage, Mumbai',
    }).venueType,
  ).toBe('theatre');
  expect(
    resolveVenueConfigForEvent({
      category: 'sports',
      venue: 'Northline Stadium, Pune',
    }).venueType,
  ).toBe('sports');
});
