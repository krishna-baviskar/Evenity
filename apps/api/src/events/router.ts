import type { EventListResponse, EventResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import { createAuthentication, requireRoles } from '../auth/access.ts';
import type { Clock, createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { createEventSchema, eventSearchSchema } from './event-input.ts';
import { createEvent, findUpcomingEvents } from './event-repository.ts';

export function createEventRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );
  router.post(
    '/',
    requireRoles('ADMIN'),
    json({ limit: '8kb' }),
    async (request, response) => {
      const input = createEventSchema.safeParse(request.body);
      if (!input.success)
        throw new InvalidRequest('Provide valid event details.');

      const body: EventResponse = {
        event: await createEvent(database, input.data),
      };
      response.status(201).json(body);
    },
  );
  router.get('/', async (_request, response) => {
    const body: EventListResponse = {
      events: await findUpcomingEvents(database, clock()),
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
    const query = eventSearchSchema.safeParse(request.query);
    if (!query.success) throw new InvalidRequest(invalidQueryMessage);

    const body: EventListResponse = {
      events: await findUpcomingEvents(database, clock(), query.data),
    };
    response.json(body);
  });
  return router;
}
