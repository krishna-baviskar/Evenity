import { z } from 'zod';

import { seatCountSchema } from '../events/event-input.ts';
import { InvalidRequest } from '../http/errors.ts';

export const bookingInput = z.strictObject({
  tickets: seatCountSchema,
});

export const cancellationInput = z.strictObject({}).optional();

export function parseBookingId(id: unknown) {
  const result = z.uuid().safeParse(id);
  if (!result.success) throw new InvalidRequest('Provide a valid booking ID.');
  return result.data;
}
