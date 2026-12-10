import { expect, test } from 'vitest';

import { createEventSchema } from '../src/events/event-input.ts';

const event = {
  eventCode: 'CODE-01',
  name: 'Blue Hour',
  venue: 'River Hall',
  category: 'concert',
  dateTime: '2030-03-04T05:06:07.008+05:30',
  ticketPriceMinor: 35_000,
  seatsAvailable: 45,
};

test.each(Object.keys(event))('requires %s in the create body', (field) => {
  const incomplete = Object.fromEntries(
    Object.entries(event).filter(([key]) => key !== field),
  );
  expect(createEventSchema.safeParse(incomplete).success).toBe(false);
});

test.each([
  [
    'wrong types',
    { name: 5, venue: [], category: {}, dateTime: 42, eventCode: 35 },
  ],
  ['blank name', { name: '  \t ' }],
  ['blank venue', { venue: '' }],
  ['blank category', { category: '  ' }],
  ['NUL text', { venue: 'River\0Hall' }],
  ['empty code', { eventCode: ' ' }],
  ['invalid code characters', { eventCode: 'BLUE/01' }],
  ['code over 64 characters', { eventCode: 'A'.repeat(65) }],
  ['missing offset', { dateTime: '2030-03-04T05:06:07' }],
  ['invalid calendar date', { dateTime: '2030-02-30T05:06:07Z' }],
  ['missing seconds', { dateTime: '2030-03-04T05:06Z' }],
  ['sub-millisecond time', { dateTime: '2030-03-04T05:06:07.1234Z' }],
  [
    'UTC year outside the four-digit common era',
    { dateTime: '0001-01-01T00:00:00+01:00' },
  ],
  ['negative price', { ticketPriceMinor: -5 }],
  ['fractional price', { ticketPriceMinor: 1.25 }],
  [
    'price outside PostgreSQL integer range',
    { ticketPriceMinor: 2_147_483_648 },
  ],
  ['string price', { ticketPriceMinor: '100' }],
  ['negative seats', { seatsAvailable: -1 }],
  ['fractional seats', { seatsAvailable: 2.5 }],
  ['seats outside PostgreSQL integer range', { seatsAvailable: 2_147_483_648 }],
  ['string seats', { seatsAvailable: '5' }],
  ['unknown field', { deletedAt: null }],
] as const)('rejects %s in the create body', (_description, fields) => {
  expect(createEventSchema.safeParse({ ...event, ...fields }).success).toBe(
    false,
  );
});

test('normalizes a timezone offset to its UTC instant and accepts the int4 upper bound', () => {
  const result = createEventSchema.parse({
    ...event,
    ticketPriceMinor: 2_147_483_647,
    seatsAvailable: 2_147_483_647,
  });
  expect(result.dateTime.toISOString()).toBe('2030-03-03T23:36:07.008Z');
  expect(result.ticketPriceMinor).toBe(2_147_483_647);
  expect(result.seatsAvailable).toBe(2_147_483_647);
});
