import type { EventListResponse, EventResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import { createAuthentication, requireRoles } from '../auth/access.ts';
import type { Clock, createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import {
  createEventSchema,
  eventIdSchema,
  eventSearchSchema,
  updateEventSchema,
} from './event-input.ts';
import {
  createEvent,
  deleteEvent,
  findUpcomingEvents,
  updateEvent,
} from './event-repository.ts';

function parseEventId(value: string): string {
  const id = eventIdSchema.safeParse(value);
  if (!id.success) throw new InvalidRequest('Provide a valid event ID.');
  return id.data;
}

export function createEventRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const adminOnly = requireRoles('ADMIN');
  const parseJson = json({ limit: '8kb' });
  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );
  router.post('/', adminOnly, parseJson, async (request, response) => {
    const input = createEventSchema.safeParse(request.body);
    if (!input.success)
      throw new InvalidRequest('Provide valid event details.');

    const body: EventResponse = {
      event: await createEvent(database, input.data),
    };
    response.status(201).json(body);
  });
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
  router.put('/:id', adminOnly, parseJson, async (request, response) => {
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
  });
  router.delete('/:id', adminOnly, async (request, response) => {
    const id = parseEventId(request.params.id);
    await deleteEvent(database, id, clock());
    response.status(204).end();
  });
  return router;
}
