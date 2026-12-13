import type { EventListResponse, EventResponse } from '@evenity/contracts';
import { json, Router, type RequestHandler, type Response } from 'express';

import {
  createAuthentication,
  requireIdentity,
  requireRoles,
} from '../auth/access.ts';
import type { Clock, createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import { createBookingRouter } from '../bookings/router.ts';
import { createEventHoldsRouter } from '../bookings/holds.ts';
import { createEventReviewsRouter } from '../commerce/tickets-engagement.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { withActiveEvent } from './event-lock.ts';
import { InvalidRequest } from '../http/errors.ts';
import {
  classPricingSchema,
  listEventShowtimes,
  publicationStatusSchema,
  scheduleEventShowtimes,
  scheduleShowtimesSchema,
  updateEventClassPricing,
  updateEventPublicationStatus,
} from './showtimes.ts';
import {
  addSeatsSchema,
  createEventSchema,
  customerSearchSchema,
  parseEventId,
  updateEventSchema,
} from './event-input.ts';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  findManagedEvents,
  findUpcomingEvents,
  updateEvent,
} from './event-repository.ts';
import {
  configureEventVenue,
  getEventSeatMap,
  venueConfigurationSchema,
} from './venue-seating.ts';

const publicationSchema = createEventSchema.extend({
  venueConfiguration: venueConfigurationSchema.optional(),
});

// Configured venues share the venue endpoint's allowance. Ordinary event fields retain the original limit.
const parseEventJson = json({
  limit: '64kb',
  verify: (_request, response, buffer) => {
    (response as Response).locals.eventBodyBytes = buffer.length;
  },
});
const limitEventDetails: RequestHandler = (request, response, next) => {
  if (response.locals.eventBodyBytes > 8192) {
    const { venueConfiguration, ...metadata } = request.body ?? {};
    if (
      !venueConfiguration ||
      Buffer.byteLength(JSON.stringify(metadata)) > 8192
    ) {
      response.status(413).json({
        error: {
          code: 'BODY_TOO_LARGE',
          message: 'Event details exceed 8 KiB.',
        },
      });
      return;
    }
  }
  next();
};

export function createEventRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
  ticketSigningKey?: Uint8Array,
) {
  const router = Router();
  const adminOnly = requireRoles('ADMIN');
  const parseJson = json({ limit: '8kb' });
  const parseVenueJson = json({ limit: '64kb' });
  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );
  router.use(createBookingRouter(database, clock, ticketSigningKey));
  router.use(createEventHoldsRouter(database, clock));
  router.use(createEventReviewsRouter(database, clock));
  router.get('/:id/seats', async (request, response) => {
    const id = parseEventId(request.params.id);
    response.json(
      await getEventSeatMap(database, id, clock(), requireIdentity(request).id),
    );
  });
  router.get('/:id/showtimes', async (request, response) => {
    const id = parseEventId(request.params.id);
    response.json({ showtimes: await listEventShowtimes(database, id) });
  });
  router.post(
    '/:id/showtimes',
    adminOnly,
    parseVenueJson,
    async (request, response) => {
      const id = parseEventId(request.params.id);
      const parsed = scheduleShowtimesSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new InvalidRequest('Provide valid showtime occurrences.');
      }
      const showtimes = await scheduleEventShowtimes(database, id, parsed.data);
      response.status(201).json({ showtimes });
    },
  );
  router.put(
    '/:id/pricing',
    adminOnly,
    parseJson,
    async (request, response) => {
      const id = parseEventId(request.params.id);
      const parsed = classPricingSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new InvalidRequest('Provide valid seat-class prices in paise.');
      }
      response.json(
        await updateEventClassPricing(database, id, parsed.data.classPrices),
      );
    },
  );
  router.put(
    '/:id/publication',
    adminOnly,
    parseJson,
    async (request, response) => {
      const id = parseEventId(request.params.id);
      const parsed = publicationStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new InvalidRequest('Provide a valid publication status.');
      }
      response.json(
        await updateEventPublicationStatus(
          database,
          id,
          parsed.data.publicationStatus,
        ),
      );
    },
  );
  router.put(
    '/:id/venue',
    adminOnly,
    parseVenueJson,
    async (request, response) => {
      const id = parseEventId(request.params.id);
      const input = venueConfigurationSchema.safeParse(request.body);
      if (!input.success) {
        throw new InvalidRequest('Provide a valid venue configuration.');
      }
      response.json(await configureEventVenue(database, id, input.data));
    },
  );
  router.post(
    '/:id/add-seats',
    adminOnly,
    parseJson,
    async (request, response) => {
      const id = parseEventId(request.params.id);
      const input = addSeatsSchema.safeParse(request.body);
      if (!input.success)
        throw new InvalidRequest('Provide a valid seat count.');

      const body: EventResponse = {
        event: await addEventSeats(database, id, input.data.seats),
      };
      response.json(body);
    },
  );
  router.post(
    '/',
    adminOnly,
    parseEventJson,
    limitEventDetails,
    async (request, response) => {
      const input = publicationSchema.safeParse(request.body);
      if (!input.success)
        throw new InvalidRequest('Provide valid event details.');

      const { venueConfiguration, ...details } = input.data;
      const body: EventResponse = {
        event: await createEvent(database, details, venueConfiguration),
      };
      response.status(201).json(body);
    },
  );
  router.get('/favourites', async (request, response) => {
    response.json({
      events: await findUpcomingEvents(
        database,
        clock(),
        {},
        requireIdentity(request).id,
        true,
      ),
    });
  });
  router.put('/:id/favourite', async (request, response) => {
    const eventId = parseEventId(request.params.id);
    const userId = requireIdentity(request).id;
    await withActiveEvent(database, eventId, async (tx) => {
      await tx.favourite.createMany({
        data: [{ userId, eventId }],
        skipDuplicates: true,
      });
    });
    response.sendStatus(204);
  });
  router.delete('/:id/favourite', async (request, response) => {
    const eventId = parseEventId(request.params.id);
    await database.favourite.deleteMany({
      where: { eventId, userId: requireIdentity(request).id },
    });
    response.sendStatus(204);
  });
  router.get('/', async (request, response) => {
    const body: EventListResponse = {
      events: await findUpcomingEvents(
        database,
        clock(),
        {},
        requireIdentity(request).id,
      ),
    };
    response.json(body);
  });
  router.get('/managed', adminOnly, async (_request, response) => {
    const body: EventListResponse = {
      events: await findManagedEvents(database),
    };
    response.json(body);
  });
  router.get('/search', async (request, response) => {
    const invalidQueryMessage = 'Provide a valid event search query.';
    const queryStart = request.url.indexOf('?');
    try {
      if (queryStart !== -1)
        decodeURIComponent(request.url.slice(queryStart + 1));
    } catch {
      throw new InvalidRequest(invalidQueryMessage);
    }
    const query = customerSearchSchema.safeParse(request.query);
    if (!query.success) throw new InvalidRequest(invalidQueryMessage);

    const body: EventListResponse = {
      events: await findUpcomingEvents(
        database,
        clock(),
        query.data,
        requireIdentity(request).id,
      ),
    };
    response.json(body);
  });
  router.put(
    '/:id',
    adminOnly,
    parseEventJson,
    limitEventDetails,
    async (request, response) => {
      const id = parseEventId(request.params.id);
      const input = updateEventSchema.safeParse(request.body);
      if (!input.success)
        throw new InvalidRequest(
          'Provide at least one valid editable event field.',
        );

      const body: EventResponse = {
        event: await updateEvent(database, id, input.data),
      };
      response.json(body);
    },
  );
  router.delete('/:id', adminOnly, async (request, response) => {
    const id = parseEventId(request.params.id);
    await deleteEvent(database, id, clock());
    response.status(204).end();
  });
  return router;
}
