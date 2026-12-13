import { canonicalCity } from '@evenity/contracts/cities';
import { describe, expect, test } from 'vitest';

import {
  materializeSeats,
  venueConfigurationSchema,
} from '../src/events/venue-seating.ts';
import {
  buildCatalogueVenuePlans,
  SUPPORTED_CITIES,
} from '../src/catalogue/generate-venues.ts';
import {
  computeCategoryPriceMinor,
  computeClassPrices,
} from '../src/catalogue/pricing.ts';
import {
  formatEventCode,
  HallScheduleTracker,
  istSlotToUtcDate,
  scheduleFutureSlot,
} from '../src/catalogue/generate-showtimes.ts';

describe('Canonical cities, demonstration venues, and 3D hall layouts', () => {
  test('generates 30 unique demonstration venues across all 10 supported cities with valid hall layouts', () => {
    const venues = buildCatalogueVenuePlans([...SUPPORTED_CITIES]);
    expect(venues).toHaveLength(30);

    const citiesCovered = new Set(venues.map((v) => v.city));
    expect(citiesCovered.size).toBe(10);
    for (const city of SUPPORTED_CITIES) {
      expect(canonicalCity(city)).toBe(city);
      expect(citiesCovered.has(city)).toBe(true);
    }

    const uniqueKeys = new Set(venues.map((v) => `${v.city}::${v.name}`));
    expect(uniqueKeys.size).toBe(30);

    for (const venue of venues) {
      expect(venue.halls.length).toBeGreaterThanOrEqual(2);
      const hallNames = new Set(venue.halls.map((h) => h.name));
      expect(hallNames.size).toBe(venue.halls.length);

      for (const hall of venue.halls) {
        const parsed = venueConfigurationSchema.safeParse(hall.layout);
        expect(parsed.success).toBe(true);
        if (hall.layout.bookingMode === 'ASSIGNED_SEATING') {
          const seats = materializeSeats(hall.layout.blocks ?? []);
          expect(seats.length).toBe(hall.capacity);
          expect(seats.length).toBeGreaterThanOrEqual(80);
          expect(seats.length).toBeLessThanOrEqual(240);
        } else {
          expect(hall.capacity).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('Deterministic ticket pricing and class prices', () => {
  test('produces deterministic minor-unit INR paise within each category band', () => {
    const p1 = computeCategoryPriceMinor('cinema', 'seed-1');
    const p2 = computeCategoryPriceMinor('cinema', 'seed-1');
    expect(p1).toBe(p2);
    expect(Number.isInteger(p1)).toBe(true);
    expect(p1).toBeGreaterThanOrEqual(14_900);
    expect(p1).toBeLessThanOrEqual(89_900);

    const concert = computeCategoryPriceMinor('concert', 'seed-2');
    expect(concert).toBeGreaterThanOrEqual(79_900);
    expect(concert).toBeLessThanOrEqual(499_900);

    const comedy = computeCategoryPriceMinor('comedy', 'seed-3');
    expect(comedy).toBeGreaterThanOrEqual(29_900);
    expect(comedy).toBeLessThanOrEqual(149_900);

    const theatre = computeCategoryPriceMinor('theatre', 'seed-4');
    expect(theatre).toBeGreaterThanOrEqual(39_900);
    expect(theatre).toBeLessThanOrEqual(249_900);

    const musical = computeCategoryPriceMinor('musical', 'seed-5');
    expect(musical).toBeGreaterThanOrEqual(49_900);
    expect(musical).toBeLessThanOrEqual(299_900);

    const conference = computeCategoryPriceMinor('conference', 'seed-6');
    expect(conference).toBeGreaterThanOrEqual(49_900);
    expect(conference).toBeLessThanOrEqual(399_900);

    const arts = computeCategoryPriceMinor('performing arts', 'seed-7');
    expect(arts).toBeGreaterThanOrEqual(39_900);
    expect(arts).toBeLessThanOrEqual(249_900);

    const classPrices = computeClassPrices(p1, [
      'classic',
      'prime',
      'recliner',
    ]);
    expect(classPrices.classic).toBe(p1);
    expect(classPrices.prime).toBeGreaterThan(classPrices.classic!);
    expect(classPrices.recliner).toBeGreaterThan(classPrices.prime!);
  });
});

describe('IST showtime scheduling, release-date guard, overlap avoidance, and event codes', () => {
  test('converts Asia/Kolkata slots accurately to UTC and avoids hall overlaps', () => {
    // 2026-12-14 19:30 IST = 2026-12-14 14:00:00.000Z
    const utc = istSlotToUtcDate('2026-12-14', '19:30');
    expect(utc.toISOString()).toBe('2026-12-14T14:00:00.000Z');

    const now = new Date('2026-12-13T12:00:00.000Z'); // 17:30 IST
    const tracker = new HallScheduleTracker();

    const first = scheduleFutureSlot({
      tracker,
      hallId: 'hall-1',
      durationMinutes: 140,
      turnaroundMinutes: 30,
      now,
      preferredDayOffset: 1,
      preferredSlotIndex: 1, // 13:30 IST
    });
    expect(first).not.toBeNull();
    expect(first!.getTime()).toBeGreaterThan(now.getTime());

    // Scheduling same hall, same day, same time automatically shifts to a non-overlapping slot
    const second = scheduleFutureSlot({
      tracker,
      hallId: 'hall-1',
      durationMinutes: 140,
      turnaroundMinutes: 30,
      now,
      preferredDayOffset: 1,
      preferredSlotIndex: 1,
    });
    expect(second).not.toBeNull();
    expect(
      Math.abs(second!.getTime() - first!.getTime()),
    ).toBeGreaterThanOrEqual((140 + 30) * 60_000);
  });

  test('never schedules an unreleased movie before its release date and formats compliant uppercase event codes', () => {
    const now = new Date('2026-12-13T12:00:00.000Z');
    const tracker = new HallScheduleTracker();

    const slot = scheduleFutureSlot({
      tracker,
      hallId: 'hall-2',
      durationMinutes: 120,
      turnaroundMinutes: 30,
      now,
      preferredDayOffset: 1,
      preferredSlotIndex: 2,
      minReleaseDate: '2026-12-25',
    });
    expect(slot).not.toBeNull();
    expect(slot!.getTime()).toBeGreaterThanOrEqual(
      Date.parse('2026-12-24T18:30:00.000Z'), // 2026-12-25 00:00 IST
    );

    const tooFar = scheduleFutureSlot({
      tracker,
      hallId: 'hall-2',
      durationMinutes: 120,
      turnaroundMinutes: 30,
      now,
      preferredDayOffset: 1,
      preferredSlotIndex: 2,
      minReleaseDate: '2027-08-01',
    });
    expect(tooFar).toBeNull();

    const code = formatEventCode('demo-tmdb-27205-mum-01');
    expect(code).toBe('DEMO-TMDB-27205-MUM-01');
    expect(code).toMatch(/^[A-Z0-9][A-Z0-9._-]{0,63}$/);
  });
});
