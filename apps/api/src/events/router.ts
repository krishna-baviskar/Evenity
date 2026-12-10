import type { EventResponse } from '@evenity/contracts';
import { json, Router } from 'express';

import { createAuthentication, requireRoles } from '../auth/access.ts';
import type { createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { createEventSchema } from './event-input.ts';
import { createEvent } from './event-repository.ts';

export function createEventRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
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
  return router;
}
