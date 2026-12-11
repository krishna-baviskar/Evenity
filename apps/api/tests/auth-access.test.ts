import express from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { expect, test, vi } from 'vitest';

import * as access from '../src/auth/access.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { createBookingRouter } from '../src/bookings/router.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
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
    access.createAuthentication(tokens.verify, async () => customer),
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

test('the booking router requires a server-verified identity before starting a transaction', async () => {
  const transaction = vi.fn();
  const database = { $transaction: transaction } as unknown as PrismaClient;
  const app = express();
  app.use('/api/events', createBookingRouter(database, testClock));
  app.use(handleApiError);
  const token = await createJwtService(testJwt, testClock).issue(customer);

  const response = await request(app)
    .post('/api/events/7599404f-11f5-478a-96aa-1abd956841cd/book')
    .auth(token, { type: 'bearer' })
    .send({ tickets: 1 })
    .expect(401)
    .expect('WWW-Authenticate', 'Bearer');

  expect(response.body.error.code).toBe('AUTHENTICATION_REQUIRED');
  expect(transaction).not.toHaveBeenCalled();
});

function protectedApi(
  tokens = createJwtService(testJwt, testClock),
  find: (
    id: string,
  ) => Promise<access.AuthenticatedIdentity | null> = async () => customer,
) {
  const app = express();
  app.get(
    '/protected',
    access.createAuthentication(tokens.verify, find),
    (req, res) => res.json(req.auth),
  );
  app.use(handleApiError);
  return request(app);
}

test.each([
  'Bearer',
  'Basic fixture',
  'Bearer malformed',
  'Bearer two entries',
  'Bearer token, second',
])(
  'rejects malformed or unsupported bearer header %s',
  async (authorization) => {
    const response = await protectedApi()
      .get('/protected')
      .set('Authorization', authorization)
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer');
    expect(response.body.error.code).toBe('AUTHENTICATION_REQUIRED');
  },
);

test('rejects expired and invalidly signed tokens without looking up an account', async () => {
  let now = testClock();
  const tokens = createJwtService(testJwt, () => now);
  const expired = await tokens.issue(customer);
  now = new Date(now.getTime() + testJwt.lifetimeSeconds * 1000);
  const wrongKey = await createJwtService(
    { ...testJwt, key: new Uint8Array(32).fill(8) },
    () => now,
  ).issue(customer);
  const [header, payload, signature] = (await tokens.issue(customer)).split(
    '.',
  );
  const changedClaims = {
    ...JSON.parse(Buffer.from(payload ?? '', 'base64url').toString('utf8')),
    role: 'ADMIN',
  };
  const changedToken = [
    header,
    Buffer.from(JSON.stringify(changedClaims)).toString('base64url'),
    signature,
  ].join('.');
  const invalidClaim = await new SignJWT({
    sub: customer.id,
    iat: now.getTime() / 1000,
    exp: now.getTime() / 1000 + 60,
    aud: testJwt.audience,
    iss: testJwt.issuer,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .sign(testJwt.key);
  const find = vi.fn(async () => customer);
  const api = protectedApi(tokens, find);
  for (const token of [expired, wrongKey, changedToken, invalidClaim]) {
    await api
      .get('/protected')
      .set('Authorization', 'Bearer ' + token)
      .expect(401);
  }
  expect(find).not.toHaveBeenCalled();
});

test('uses the current account and rejects JWTs after identity or role changes', async () => {
  const tokens = createJwtService(testJwt, testClock);
  const header = 'bearer   ' + (await tokens.issue(customer));
  let identity: access.AuthenticatedIdentity | null = customer;
  const find = vi.fn(async () => identity);
  const api = protectedApi(tokens, find);
  const response = await api
    .get('/protected')
    .query({ role: 'ADMIN', id: 'spoofed' })
    .set('Authorization', header)
    .expect(200);
  expect(response.body).toEqual(customer);
  expect(find).toHaveBeenLastCalledWith(customer.id);
  identity = { ...customer, role: 'ADMIN' };
  await api.get('/protected').set('Authorization', header).expect(401);
  identity = { ...customer, id: 'a649d124-7f0a-47b6-8ed1-192a23ec9eeb' };
  await api.get('/protected').set('Authorization', header).expect(401);
  identity = null;
  await api.get('/protected').set('Authorization', header).expect(401);
});

test('an admin-only operation rejects customers and accepts administrators', async () => {
  const app = express();
  const tokens = createJwtService(testJwt, testClock);
  const admin = {
    id: '7599404f-11f5-478a-96aa-1abd956841cd',
    role: 'ADMIN',
  } as const;
  const users = new Map<string, access.AuthenticatedIdentity>([
    [customer.id, customer],
    [admin.id, admin],
  ]);
  const authenticate = access.createAuthentication(
    tokens.verify,
    async (id) => users.get(id) ?? null,
  );
  app.use(express.json());
  app.post(
    '/admin-only',
    authenticate,
    access.requireRoles('ADMIN'),
    (_request, response) => response.sendStatus(204),
  );
  app.use(handleApiError);

  const api = request(app);
  await api
    .post('/admin-only')
    .set('Authorization', 'Bearer ' + (await tokens.issue(customer)))
    .send({ role: 'ADMIN' })
    .expect(403);
  await api
    .post('/admin-only')
    .set('Authorization', 'Bearer ' + (await tokens.issue(admin)))
    .expect(204);
});

test('role authorization rejects a missing identity and an unrecognized role', async () => {
  const app = express();
  app.get('/missing', access.requireRoles('ADMIN'), (_request, response) =>
    response.sendStatus(204),
  );
  app.get(
    '/invalid',
    (req, _res, next) => {
      req.auth = {
        ...customer,
        role: 'UNKNOWN',
      } as unknown as access.AuthenticatedIdentity;
      next();
    },
    access.requireRoles('ADMIN'),
    (_request, response) => response.sendStatus(204),
  );
  app.use(handleApiError);

  await request(app)
    .get('/missing')
    .expect(401)
    .expect('WWW-Authenticate', 'Bearer');
  const response = await request(app).get('/invalid').expect(403);
  expect(response.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
});
