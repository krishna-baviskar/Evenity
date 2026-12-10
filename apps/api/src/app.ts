import type { HealthResponse } from '@evenity/contracts';
import express from 'express';

import { createAuthRouter } from './auth/router.ts';
import type { PrismaClient } from './generated/prisma/client.ts';
import { handleApiError } from './http/errors.ts';

export function createApp(database?: PrismaClient) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    const body: HealthResponse = { status: 'ok' };
    response.json(body);
  });

  if (database) {
    app.use('/api/auth', createAuthRouter(database));
  }
  app.use(handleApiError);

  return app;
}
