import { afterAll, beforeAll, expect, test } from 'vitest';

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

test('an administrator creates a persistent event with initialized capacity', async () => {
  const event = eventInput('BLUE-01');
  const created = await context.createEvent(event);

  const connection = await context.connect();
  try {
    const { rows } = await connection.query(
      'SELECT id, code AS "eventCode", name, venue, category, ' +
        'starts_at AS "dateTime", ticket_price_minor AS "ticketPriceMinor", ' +
        'available_seats AS "seatsAvailable", total_capacity AS "totalCapacity", ' +
        'created_at AS "createdAt", updated_at AS "updatedAt" ' +
        'FROM events WHERE id = $1 AND deleted_at IS NULL',
      [created.id],
    );
    expect(rows).toEqual([
      {
        ...event,
        id: expect.stringMatching(/^[\da-f-]{36}$/),
        dateTime: new Date(event.dateTime),
        totalCapacity: event.seatsAvailable,
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      },
    ]);
    expect({ event: created }).toEqual({
      event: JSON.parse(JSON.stringify(rows[0])),
    });
  } finally {
    await connection.end();
  }
});

test('accepts historical, free and zero-capacity events and stores a normalized representation', async () => {
  const event = eventInput('  Past_01  ', {
    name: '  Past Event  ',
    venue: '   Past Venue ',
    category: '  Community Meetup ',
    dateTime: eventTime(-60 + 330).replace(/Z$/, '+05:30'),
    ticketPriceMinor: 0,
    seatsAvailable: 0,
  });
  const created = await context.createEvent(event);
  expect(created).toMatchObject({
    eventCode: 'PAST_01',
    name: 'Past Event',
    venue: 'Past Venue',
    category: 'community meetup',
    dateTime: eventTime(-60),
    ticketPriceMinor: 0,
    seatsAvailable: 0,
    totalCapacity: 0,
  });
});

test.each([
  ['no token', 401, 'AUTHENTICATION_REQUIRED'],
  ['customer token', 403, 'INSUFFICIENT_PERMISSIONS'],
] as const)(
  'denies creation with %s during authorization',
  async (credential, status, code) => {
    const input = eventInput('DENIED-CREATE');
    const call = context.api.post('/api/events').send(input);
    if (credential === 'customer token')
      call.auth(context.customerToken, { type: 'bearer' });
    const response = await call.expect(status);
    expect(response.body.error.code).toBe(code);
    await expect(
      context.database.event.findUnique({
        where: { eventCode: input.eventCode },
      }),
    ).resolves.toBeNull();
  },
);

test.each([
  ['missing data', '{}', 400, 'INVALID_INPUT'],
  [
    'an invalid field',
    JSON.stringify(eventInput('INVALID', { venue: ' ' })),
    400,
    'INVALID_INPUT',
  ],
  [
    'an unknown field',
    JSON.stringify({ ...eventInput('INVALID'), totalCapacity: 80 }),
    400,
    'INVALID_INPUT',
  ],
  ['malformed JSON', '{"eventCode":', 400, 'INVALID_JSON'],
  [
    'an oversized body',
    JSON.stringify({ name: 'x'.repeat(8192) }),
    413,
    'BODY_TOO_LARGE',
  ],
] as const)(
  'rejects %s during creation without persisting an event',
  async (_label, body, status, code) => {
    const count = await context.database.event.count();
    const response = await context.api
      .post('/api/events')
      .auth(context.adminToken, { type: 'bearer' })
      .type('json')
      .send(body)
      .expect(status);
    expect(response.body.error.code).toBe(code);
    await expect(context.database.event.count()).resolves.toBe(count);
  },
);

test.each([
  [
    'code format',
    ['bad-code', 'Name', 'Venue', 'concert', 0, 0, 1],
    'events_code_format',
  ],
  [
    'required name',
    ['DB-CHECK', ' \t\n', 'Venue', 'concert', 0, 0, 1],
    'events_name_required',
  ],
  [
    'required venue',
    ['DB-CHECK', 'Name', ' ', 'concert', 0, 0, 1],
    'events_venue_required',
  ],
  [
    'required category',
    ['DB-CHECK', 'Name', 'Venue', '', 0, 0, 1],
    'events_category_required',
  ],
  [
    'nonnegative price',
    ['DB-CHECK', 'Name', 'Venue', 'concert', -1, 0, 1],
    'events_price_nonnegative',
  ],
  [
    'nonnegative capacity',
    ['DB-CHECK', 'Name', 'Venue', 'concert', 0, 0, -1],
    'events_capacity_nonnegative',
  ],
  [
    'nonnegative seats',
    ['DB-CHECK', 'Name', 'Venue', 'concert', 0, -1, 1],
    'events_seats_within_capacity',
  ],
  [
    'seats within capacity',
    ['DB-CHECK', 'Name', 'Venue', 'concert', 0, 2, 1],
    'events_seats_within_capacity',
  ],
] as const)(
  'PostgreSQL enforces %s independently of HTTP validation',
  async (_label, fields, constraint) => {
    const connection = await context.connect();
    try {
      await expect(
        connection.query(
          'INSERT INTO events (code, name, venue, category, ticket_price_minor, available_seats, total_capacity, starts_at) ' +
            'VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [...fields, eventTime(60)],
        ),
      ).rejects.toMatchObject({ code: '23514', constraint });
    } finally {
      await connection.end();
    }
  },
);
