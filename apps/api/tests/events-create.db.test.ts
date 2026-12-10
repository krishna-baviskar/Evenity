import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { provisionAdministrator } from '../src/auth/provision-admin.ts';
import { createUser } from '../src/auth/user-repository.ts';
import { createAuthTestApp, testClock } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

let postgres: Awaited<ReturnType<typeof createMigratedTestDatabase>>;
let api: ReturnType<typeof request>;
let adminToken: string;

const event = {
  eventCode: 'BLUE-01',
  name: 'Blue Hour',
  venue: 'River Hall',
  category: 'concert',
  dateTime: new Date(testClock().getTime() + 60_000).toISOString(),
  ticketPriceMinor: 350_00,
  seatsAvailable: 45,
};

beforeAll(async () => {
  postgres = await createMigratedTestDatabase();
  api = request(createAuthTestApp(postgres.database));
  const credentials = {
    email: 'events.admin@example.test',
    password: 'event-admin-test-passphrase',
  };
  await provisionAdministrator(
    { name: 'Event Admin', ...credentials },
    (user) => createUser(postgres.database, user),
  );
  const login = await api.post('/api/auth/login').send(credentials).expect(200);
  adminToken = login.body.token;
});

afterAll(async () => {
  await postgres?.close();
});

test('an administrator creates a persistent event with initialized capacity', async () => {
  const created = await api
    .post('/api/events')
    .auth(adminToken, { type: 'bearer' })
    .send(event)
    .expect(201);

  const connection = new Client({
    connectionString: postgres.connectionString,
  });
  const schema = new URL(postgres.connectionString).searchParams.get('schema');
  await connection.connect();
  try {
    await connection.query("SELECT set_config('search_path', $1, false)", [
      schema,
    ]);
    const { rows } = await connection.query(
      `SELECT id, code AS "eventCode", name, venue, category,
              starts_at AS "dateTime", ticket_price_minor AS "ticketPriceMinor",
              available_seats AS "seatsAvailable", total_capacity AS "totalCapacity",
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM events WHERE id = $1 AND deleted_at IS NULL`,
      [created.body.event.id],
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
    expect(created.body).toEqual({
      event: JSON.parse(JSON.stringify(rows[0])),
    });
  } finally {
    await connection.end();
  }
});
