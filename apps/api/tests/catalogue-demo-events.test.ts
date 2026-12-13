import { describe, expect, test } from 'vitest';

import {
  buildDemoLiveEventPlans,
  DEMO_EVENT_QUOTAS,
} from '../src/catalogue/generate-demo-events.ts';
import {
  buildCatalogueVenuePlans,
  ensureCatalogueVenues,
  SUPPORTED_CITIES,
} from '../src/catalogue/generate-venues.ts';
import { HallScheduleTracker } from '../src/catalogue/generate-showtimes.ts';
import {
  assertDemonstrationPaymentAllowed,
  isSimulatedEventCode,
} from '../src/commerce/checkout-payments.ts';
import { DemonstrationPaymentBlocked } from '../src/commerce/errors.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';

function fakeDryRunDb() {
  return {
    venue: {
      findMany: async () => [],
    },
  } as unknown as PrismaClient;
}

describe('Demonstration live-event generator', () => {
  test('generates 160 original live events matching category quotas and balanced across all 10 cities', async () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const venueSummary = await ensureCatalogueVenues(
      fakeDryRunDb(),
      buildCatalogueVenuePlans([...SUPPORTED_CITIES]),
      true,
    );
    const tracker = new HallScheduleTracker();
    const events = buildDemoLiveEventPlans({
      halls: venueSummary.halls,
      tracker,
      now,
      targetCount: 160,
    });

    expect(events).toHaveLength(160);
    const byCategory = new Map<string, number>();
    const byCity = new Map<string, number>();
    const codes = new Set<string>();

    for (const ev of events) {
      codes.add(ev.eventCode);
      byCategory.set(ev.category, (byCategory.get(ev.category) ?? 0) + 1);
      byCity.set(ev.city, (byCity.get(ev.city) ?? 0) + 1);
      expect(ev.dateTime.getTime()).toBeGreaterThan(now.getTime());
      expect(ev.posterUrl).toMatch(/^\/programme\//);
      expect(ev.bannerUrl).toMatch(/^\/programme\//);
      expect(ev.synopsis.toLowerCase()).toContain('demonstration');
      expect(ev.organizer.toLowerCase()).toContain('demo');
      expect(ev.cancellationPolicy.toLowerCase()).toContain('simulated');
    }

    expect(codes.size).toBe(160);
    expect(Object.fromEntries(byCategory)).toEqual({
      concert: DEMO_EVENT_QUOTAS.concert,
      comedy: DEMO_EVENT_QUOTAS.comedy,
      theatre: DEMO_EVENT_QUOTAS.theatre,
      musical: DEMO_EVENT_QUOTAS.musical,
      conference: DEMO_EVENT_QUOTAS.conference,
      'performing arts': DEMO_EVENT_QUOTAS['performing arts'],
    });

    for (const city of SUPPORTED_CITIES) {
      expect(byCity.get(city)).toBe(16);
    }
  });

  test('supports smaller configurable target counts while keeping category and city diversity', async () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const venueSummary = await ensureCatalogueVenues(
      fakeDryRunDb(),
      buildCatalogueVenuePlans(['Mumbai', 'Pune']),
      true,
    );
    const events = buildDemoLiveEventPlans({
      halls: venueSummary.halls,
      tracker: new HallScheduleTracker(),
      now,
      targetCount: 12,
    });
    expect(events).toHaveLength(12);
    expect(new Set(events.map((e) => e.city))).toEqual(
      new Set(['Mumbai', 'Pune']),
    );
    expect(new Set(events.map((e) => e.category)).size).toBeGreaterThanOrEqual(4);
  });
});

describe('Demonstration payment safety guard', () => {
  test('allows sandbox and reservation-only modes on DEMO- events and blocks live commercial providers', () => {
    expect(isSimulatedEventCode('DEMO-TMDB-12345-MUM-01')).toBe(true);
    expect(isSimulatedEventCode('DEMO-CONCERT-001')).toBe(true);
    expect(isSimulatedEventCode('REAL-LIVE-001')).toBe(false);

    expect(() =>
      assertDemonstrationPaymentAllowed(
        'DEMO-TMDB-12345-MUM-01',
        'SANDBOX_PAYMENT',
        'RAZORPAY_SANDBOX',
      ),
    ).not.toThrow();

    expect(() =>
      assertDemonstrationPaymentAllowed(
        'DEMO-CONCERT-001',
        'RESERVATION_ONLY',
      ),
    ).not.toThrow();

    expect(() =>
      assertDemonstrationPaymentAllowed(
        'DEMO-TMDB-12345-MUM-01',
        'LIVE_PAYMENT',
        'RAZORPAY_LIVE',
      ),
    ).toThrow(DemonstrationPaymentBlocked);

    expect(() =>
      assertDemonstrationPaymentAllowed(
        'DEMO-CONCERT-001',
        'SANDBOX_PAYMENT',
        'STRIPE_LIVE',
      ),
    ).toThrow(DemonstrationPaymentBlocked);
  });
});
