import express from 'express';
import request from 'supertest';
import { test } from 'vitest';

import { createAuthentication } from '../src/auth/access.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { handleApiError } from '../src/http/errors.ts';
import { testClock, testJwt } from './test-auth.ts';

const customer = {
  id: '96aa7071-607b-48d8-b68b-6866a6e4cd92',
  role: 'CUSTOMER',
} as const;

test('a protected operation requires a bearer token and accepts a valid one', async () => {
  const app = express();
  const tokens = createJwtService(testJwt, testClock);
  app.use(
    '/protected',
    createAuthentication(tokens.verify, async () => customer),
  );
  app.get('/protected', (_request, response) => response.sendStatus(204));
  app.use(handleApiError);

  await request(app).get('/protected').expect(401);
  const token = await tokens.issue(customer);
  await request(app)
    .get('/protected')
    .set('Authorization', 'Bearer ' + token)
    .expect(204);
});
