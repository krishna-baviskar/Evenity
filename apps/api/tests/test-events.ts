import { randomBytes, randomUUID } from 'node:crypto';

import type {
  EventCreationInput,
  EventDetails,
  LoginResponse,
} from '@evenity/contracts';
import { Client } from 'pg';
import request from 'supertest';

import { provisionAdministrator } from '../src/auth/provision-admin.ts';
import { createUser } from '../src/auth/user-repository.ts';
import { createAuthTestApp, testClock } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

export function eventTime(minutesAfterNow: number): string {
  return new Date(
    testClock().getTime() + minutesAfterNow * 60_000,
  ).toISOString();
}

export function eventInput(
  eventCode: string,
  overrides: Partial<EventCreationInput> = {},
): EventCreationInput {
  return {
    eventCode,
    name: 'Blue Hour',
    venue: 'River Hall',
    category: 'concert',
    dateTime: eventTime(60),
    ticketPriceMinor: 35_000,
    seatsAvailable: 45,
    ...overrides,
  };
}

export async function createEventTestContext() {
  const postgres = await createMigratedTestDatabase();
  try {
    const api = request(createAuthTestApp(postgres.database));
    const adminCredentials = {
      email: 'events.admin@example.test',
      password: 'event-admin-test-passphrase',
    };
    const customerCredentials = {
      email: 'events.customer@example.test',
      password: 'event-customer-test-passphrase',
    };
    const admin = await provisionAdministrator(
      { name: 'Event Admin', ...adminCredentials },
      (user) => createUser(postgres.database, user),
    );
    await api
      .post('/api/auth/register')
      .send({ name: 'Event Customer', ...customerCredentials })
      .expect(201);
    const adminLogin = await api
      .post('/api/auth/login')
      .send(adminCredentials)
      .expect(200);
    const customerLogin = await api
      .post('/api/auth/login')
      .send(customerCredentials)
      .expect(200);
    const adminToken: string = adminLogin.body.token;
    const customerToken: string = customerLogin.body.token;

    return {
      ...postgres,
      api,
      admin,
      adminToken,
      customerId: customerLogin.body.user.id as string,
      customerToken,
      async registerCustomer() {
        // Give each fixture its own rate-limit window while sharing the suite's schema.
        const customerApi = request(createAuthTestApp(postgres.database));
        const credentials = {
          email: `events.${randomUUID()}@example.test`,
          password: randomBytes(24).toString('base64url'),
        };
        await customerApi
          .post('/api/auth/register')
          .send({ name: 'Event Customer', ...credentials })
          .expect(201);
        const login = await customerApi
          .post('/api/auth/login')
          .send(credentials)
          .expect(200);
        return login.body as LoginResponse;
      },
      async createEvent(input: EventCreationInput): Promise<EventDetails> {
        const response = await api
          .post('/api/events')
          .auth(adminToken, { type: 'bearer' })
          .send(input)
          .expect(201);
        return response.body.event;
      },
      async connect() {
        const connection = new Client({
          connectionString: postgres.connectionString,
          connectionTimeoutMillis: 5_000,
          query_timeout: 8_000,
        });
        const schema = new URL(postgres.connectionString).searchParams.get(
          'schema',
        );
        await connection.connect();
        try {
          await connection.query(
            "SELECT set_config('search_path', $1, false)",
            [schema],
          );
          return connection;
        } catch (error) {
          await connection.end();
          throw error;
        }
      },
    };
  } catch (error) {
    await postgres.close();
    throw error;
  }
}

export type EventTestContext = Awaited<
  ReturnType<typeof createEventTestContext>
>;
