import type {
  BookingCancellationResponse,
  BookingDetails,
  BookingHistoryResponse,
  BookingInput,
  BookingResponse,
} from '@evenity/contracts';
import { z } from 'zod';

import { eventInteger } from '../events/api.ts';
import { ApiError, request } from '../lib/http.ts';
import { maxEventInteger } from '../lib/numbers.ts';

const schedule = z.object({
  name: z.string(),
  venue: z.string(),
  dateTime: z.iso.datetime(),
});

const booking = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  tickets: z.int().min(1).max(maxEventInteger),
  unitPriceMinor: eventInteger,
  totalPriceMinor: z.string().regex(/^(0|[1-9]\d{0,18})$/),
  currency: z.literal('INR'),
  bookedAt: z.iso.datetime(),
  status: z.enum(['CONFIRMED', 'CANCELLED']),
  seatIds: z.array(z.string()).optional(),
}) satisfies z.ZodType<BookingDetails>;

const committed = z.object({
  booking: booking.extend({ status: z.literal('CONFIRMED') }),
  event: schedule,
});

const bookingEvent = schedule.extend({
  eventCode: z.string(),
  category: z.string(),
});
const historyRecord = booking.extend({
  cancelledAt: z.iso.datetime().nullable(),
  event: bookingEvent,
});
const history = z.object({
  bookings: z.array(historyRecord),
}) satisfies z.ZodType<BookingHistoryResponse>;

const cancellation = z.object({
  booking: booking.extend({
    status: z.literal('CANCELLED'),
    cancelledAt: z.iso.datetime(),
  }),
  event: bookingEvent,
}) satisfies z.ZodType<BookingCancellationResponse>;

export async function bookEvent(
  token: string,
  eventId: string,
  body: BookingInput,
): Promise<BookingResponse> {
  const result = await request(
    '/events/' + encodeURIComponent(eventId) + '/book',
    201,
    committed,
    {
      method: 'POST',
      token,
      body,
    },
  );
  if (
    result.booking.eventId !== eventId ||
    result.booking.tickets !== body.tickets
  ) {
    throw new ApiError('INVALID_RESPONSE', 201);
  }
  return result;
}

export function listBookings(
  token: string,
  signal: AbortSignal,
): Promise<BookingHistoryResponse> {
  return request('/bookings/me', 200, history, { token, signal });
}

export async function cancelBooking(
  token: string,
  id: string,
): Promise<BookingCancellationResponse> {
  const response = await request(
    '/bookings/' + encodeURIComponent(id) + '/cancel',
    200,
    cancellation,
    { method: 'POST', token },
  );
  if (response.booking.id !== id) throw new ApiError('INVALID_RESPONSE', 200);
  return response;
}
