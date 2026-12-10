import type { HealthResponse } from '@evenity/contracts';
import express from 'express';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    const body: HealthResponse = { status: 'ok' };
    response.json(body);
  });

  return app;
}
