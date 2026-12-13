import type { EventListResponse } from '@evenity/contracts';
import { Router } from 'express';

import type { Clock } from '../auth/tokens.ts';
import { readPublishedEventReviews } from '../commerce/tickets-engagement.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { EventNotFound } from './errors.ts';
import { customerSearchSchema, parseEventId } from './event-input.ts';
import { findPublicUpcomingEvents } from './event-repository.ts';
import { getEventSeatMap } from './venue-seating.ts';

export function createPublicEventRouter(
  database: PrismaClient,
  clock: Clock = () => new Date(),
) {
  const router = Router();

  router.get('/', async (_request, response) => {
    const body: EventListResponse = {
      events: await findPublicUpcomingEvents(database, clock(), {}),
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
      events: await findPublicUpcomingEvents(database, clock(), query.data),
    };
    response.json(body);
  });

  router.get('/:id/seats', async (request, response) => {
    const id = parseEventId(request.params.id);
    const now = clock();
    const published = await database.event.findFirst({
      where: {
        id,
        deletedAt: null,
        publicationStatus: 'PUBLISHED',
        dateTime: { gt: now },
      },
      select: { id: true },
    });
    if (!published) throw new EventNotFound();

    response.json(await getEventSeatMap(database, id, now, undefined));
  });

  router.get('/:id/reviews', async (request, response) => {
    const id = parseEventId(request.params.id);
    response.json(
      await readPublishedEventReviews(database, id, { publishedOnly: true }),
    );
  });

  return router;
}
