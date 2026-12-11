import type { BookingHistoryResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import { AuthenticationRequired } from '../auth/errors.ts';
import type { Clock } from '../auth/tokens.ts';
import { parseEventId } from '../events/event-input.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { bookEvent } from './book-event.ts';
import { bookingInput } from './booking-input.ts';
import { findPersonalBookings } from './booking-repository.ts';
import {
  toBookingEventDetails,
  toBookingLifecycleDetails,
} from './booking-view.ts';

export function createBookingRouter(database: PrismaClient, clock: Clock) {
  const router = Router();
  router.post(
    '/:id/book',
    json({ limit: '8kb' }),
    async (request, response) => {
      if (!request.auth) throw new AuthenticationRequired();
      const id = parseEventId(request.params.id);
      const input = bookingInput.safeParse(request.body);
      if (!input.success)
        throw new InvalidRequest('Provide a valid ticket count.');

      const booking = await bookEvent(
        database,
        id,
        request.auth.id,
        input.data.tickets,
        clock,
      );
      response.status(201).json(booking);
    },
  );
  return router;
}

export function createPersonalBookingRouter(database: PrismaClient) {
  const router = Router();
  router.get('/me', async (request, response) => {
    if (!request.auth) throw new AuthenticationRequired();
    const bookings = await findPersonalBookings(database, request.auth.id);
    const body: BookingHistoryResponse = {
      bookings: bookings.map(({ event, ...booking }) => ({
        ...toBookingLifecycleDetails(booking),
        event: toBookingEventDetails(event),
      })),
    };
    response.json(body);
  });
  return router;
}
