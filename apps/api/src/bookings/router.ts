import type { BookingHistoryResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import { requireIdentity } from '../auth/access.ts';
import type { Clock } from '../auth/tokens.ts';
import { parseEventId } from '../events/event-input.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { bookEvent } from './book-event.ts';
import {
  bookingInput,
  cancellationInput,
  parseBookingId,
} from './booking-input.ts';
import { findPersonalBookings } from './booking-repository.ts';
import {
  toBookingEventDetails,
  toBookingLifecycleDetails,
} from './booking-view.ts';
import { cancelBooking } from './cancel-booking.ts';

export function createBookingRouter(
  database: PrismaClient,
  clock: Clock,
  ticketSigningKey?: Uint8Array,
) {
  const router = Router();
  router.post(
    '/:id/book',
    json({ limit: '8kb' }),
    async (request, response) => {
      const { id: userId } = requireIdentity(request);
      const id = parseEventId(request.params.id);
      const input = bookingInput.safeParse(request.body);
      if (!input.success)
        throw new InvalidRequest('Provide a valid ticket count.');

      const booking = await bookEvent(
        database,
        id,
        userId,
        input.data.tickets,
        clock,
        input.data.seatIds,
        ticketSigningKey,
      );
      response.status(201).json(booking);
    },
  );
  return router;
}

export function createPersonalBookingRouter(
  database: PrismaClient,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  router.get('/me', async (request, response) => {
    const { id: userId } = requireIdentity(request);
    const bookings = await findPersonalBookings(database, userId);
    const body: BookingHistoryResponse = {
      bookings: bookings.map(({ event, bookingSeats, ...booking }) => ({
        ...toBookingLifecycleDetails(
          booking,
          bookingSeats.map((row) => row.seatId),
        ),
        event: toBookingEventDetails(event),
      })),
    };
    response.json(body);
  });
  router.post(
    '/:id/cancel',
    json({ limit: '8kb' }),
    async (request, response) => {
      const { id: userId } = requireIdentity(request);
      const id = parseBookingId(request.params.id);
      const unparsedBody =
        request.body === undefined &&
        (request.get('transfer-encoding') !== undefined ||
          Number(request.get('content-length')) > 0);
      if (unparsedBody || !cancellationInput.safeParse(request.body).success) {
        throw new InvalidRequest('Send no body or an empty JSON object.');
      }
      response.json(await cancelBooking(database, id, userId, clock));
    },
  );
  return router;
}
