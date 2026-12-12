import { z } from 'zod';

import { seatCountSchema } from '../events/event-input.ts';
import { InvalidRequest } from '../http/errors.ts';

const seatIdentifierSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/);

export const bookingInput = z.strictObject({
  tickets: seatCountSchema,
  seatIds: z.array(seatIdentifierSchema).min(1).max(64).optional(),
});

export const cancellationInput = z.strictObject({}).optional();

export function parseBookingId(id: unknown) {
  const result = z.uuid().safeParse(id);
  if (!result.success) throw new InvalidRequest('Provide a valid booking ID.');
  return result.data;
}
