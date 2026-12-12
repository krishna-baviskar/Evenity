import { afterAll, beforeAll, expect, test } from 'vitest';

import { createJwtService } from '../src/auth/tokens.ts';
import { testClock, testJwt } from './test-auth.ts';
import {
  createEventTestContext,
  eventInput,
  eventTime,
  type EventTestContext,
} from './test-events.ts';

let context: EventTestContext;

beforeAll(async () => {
  context = await createEventTestContext();
});

afterAll(async () => {
  await context?.close();
});

test('lists an empty collection for an authenticated administrator', async () => {
  const result = await context.api
    .get('/api/events')
    .auth(context.adminToken, { type: 'bearer' })
    .expect(200);
  expect(result.body).toEqual({ events: [] });
});

test('lists only upcoming active events for a customer, ordered by start and ID', async () => {
  const later = await context.createEvent(
    eventInput('LIST-LATER', { dateTime: eventTime(120) }),
  );
  const tiedOne = await context.createEvent(eventInput('LIST-TIED-1'));
  const tiedTwo = await context.createEvent(eventInput('LIST-TIED-2'));
  const soonest = await context.createEvent(
    eventInput('LIST-SOONEST', {
      dateTime: new Date(testClock().getTime() + 1).toISOString(),
    }),
  );
  await context.createEvent(
    eventInput('LIST-PAST', { dateTime: eventTime(-1) }),
  );
  await context.createEvent(
    eventInput('LIST-AT-START', { dateTime: eventTime(0) }),
  );
  const deleted = await context.createEvent(eventInput('LIST-DELETED'));
  await context.database.event.update({
    where: { id: deleted.id },
    data: { deletedAt: testClock() },
  });

  const expected = [
    soonest,
    ...[tiedOne, tiedTwo].sort((a, b) => a.id.localeCompare(b.id)),
    later,
  ];
  const path = '/api/events';
  const first = await context.api
    .get(path)
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  const repeated = await context.api
    .get(path)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(200);
  expect(first.body).toEqual({ events: expected });
  expect(repeated.body).toEqual(first.body);
});

const authenticationError = {
  error: {
    code: 'AUTHENTICATION_REQUIRED',
    message: 'A valid bearer token is required.',
  },
};

test('the managed catalogue includes past and future events and is restricted to administrators', async () => {
  const past = await context.createEvent(
    eventInput('MANAGED-PAST', { dateTime: eventTime(-1) }),
  );
  const future = await context.createEvent(eventInput('MANAGED-FUTURE'));
  const deleted = await context.createEvent(eventInput('MANAGED-DELETED'));
  await context.database.event.update({
    where: { id: deleted.id },
    data: { deletedAt: testClock() },
  });
  const path = '/api/events/managed';
  const result = await context.api
    .get(path)
    .auth(context.adminToken, { type: 'bearer' })
    .expect(200);
  expect(result.body.events).toEqual(expect.arrayContaining([past, future]));
  expect(result.body.events).not.toContainEqual(deleted);
  await context.api
    .get(path)
    .auth(context.customerToken, { type: 'bearer' })
    .expect(403);
  await context.api.get(path).expect(401);
  const discovery = await context.api
    .get('/api/events')
    .auth(context.customerToken, { type: 'bearer' })
    .expect(200);
  expect(discovery.body.events).toContainEqual(future);
  expect(discovery.body.events).not.toContainEqual(past);
});

test.each(['/api/events', '/api/events/search'])(
  'requires a bearer token on %s',
  async (path) => {
    const response = await context.api
      .get(path)
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer');
    expect(response.body).toEqual(authenticationError);
  },
);

test.each([
  ['malformed', (): string => 'not-a-jwt'],
  [
    'expired',
    () =>
      createJwtService(
        testJwt,
        () => new Date(testClock().getTime() - testJwt.lifetimeSeconds * 1_000),
      ).issue(context.admin),
  ],
  [
    'incorrectly signed',
    () =>
      createJwtService(
        { ...testJwt, key: new Uint8Array(32).fill(8) },
        testClock,
      ).issue(context.admin),
  ],
] as const)(
  'rejects a %s JWT on event discovery',
  async (_description, issueToken) => {
    const response = await context.api
      .get('/api/events')
      .auth(await issueToken(), { type: 'bearer' })
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer');
    expect(response.body).toEqual(authenticationError);
  },
);

test('search rejects a correctly signed token after the account is removed', async () => {
  const credentials = {
    email: 'removed.events@example.test',
    password: 'deleted-account-fixture-password',
  };
  const registration = await context.api
    .post('/api/auth/register')
    .send({ name: 'Removed Account', ...credentials })
    .expect(201);
  const login = await context.api
    .post('/api/auth/login')
    .send(credentials)
    .expect(200);
  await context.database.user.delete({
    where: { id: registration.body.user.id },
  });

  const response = await context.api
    .get('/api/events/search')
    .auth(login.body.token, { type: 'bearer' })
    .expect(401)
    .expect('WWW-Authenticate', 'Bearer');
  expect(response.body).toEqual(authenticationError);
});

test('rejects a stale administrator token after the role changes in PostgreSQL', async () => {
  const where = { id: context.admin.id };
  await context.database.user.update({ where, data: { role: 'CUSTOMER' } });
  try {
    const response = await context.api
      .post('/api/events')
      .auth(context.adminToken, { type: 'bearer' })
      .send(eventInput('STALE-ROLE'))
      .expect(401);
    expect(response.body).toEqual(authenticationError);
    await expect(
      context.database.event.findUnique({ where: { eventCode: 'STALE-ROLE' } }),
    ).resolves.toBeNull();
  } finally {
    await context.database.user.update({ where, data: { role: 'ADMIN' } });
  }
});
