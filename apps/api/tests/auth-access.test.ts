import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { test } from 'vitest';

import * as access from '../src/auth/access.ts';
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
  const factory = Object.getOwnPropertyDescriptor(
    access,
    'createAuthentication',
  )?.value as
    | ((
        verify: typeof tokens.verify,
        find: () => Promise<typeof customer>,
      ) => RequestHandler)
    | undefined;
  const authenticate = factory?.(tokens.verify, async () => customer);
  if (authenticate) app.use('/protected', authenticate);
  app.get('/protected', (_request, response) => response.sendStatus(204));
  app.use(handleApiError);

  await request(app).get('/protected').expect(401);
  const token = await tokens.issue(customer);
  await request(app)
    .get('/protected')
    .set('Authorization', 'Bearer ' + token)
    .expect(204);
});
