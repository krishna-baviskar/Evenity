import { expect, test } from 'vitest';

import { bookingInput } from '../src/bookings/booking-input.ts';
import { addSeatsSchema } from '../src/events/event-input.ts';

test.each([1, 2_147_483_647])('accepts %i at the count boundary', (count) => {
  expect(bookingInput.parse({ tickets: count })).toEqual({ tickets: count });
  expect(addSeatsSchema.parse({ seats: count })).toEqual({ seats: count });
});

test('accepts only the assessment field for each operation', () => {
  expect(bookingInput.safeParse({ seats: 1 }).success).toBe(false);
  expect(addSeatsSchema.safeParse({ tickets: 1 }).success).toBe(false);
});

test('rejects nonfinite and unsafe counts at the schema boundary', () => {
  for (const value of [NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(bookingInput.safeParse({ tickets: value }).success).toBe(false);
    expect(addSeatsSchema.safeParse({ seats: value }).success).toBe(false);
  }
});
