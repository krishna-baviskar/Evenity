import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import type { EventCreationInput, EventResponse } from '@evenity/contracts';
import {
  test as base,
  expect,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import express from 'express';

import { createMigratedTestDatabase } from '../../apps/api/tests/test-postgres.ts';

const web = fileURLToPath(new URL('../../apps/web/dist/', import.meta.url));
const shots = fileURLToPath(
  new URL('../../docs/screenshots/', import.meta.url),
);
const initialTime = '2026-12-11T10:00:00.000Z';

export const sampleConcert: EventCreationInput = {
  eventCode: 'NEON-101',
  name: 'Neon Skyline',
  venue: 'Orbit Arena, Mumbai',
  category: 'concert',
  dateTime: '2027-01-16T13:30:00.000Z',
  ticketPriceMinor: 125025,
  seatsAvailable: 12,
};

const sampleEvents: EventCreationInput[] = [
  sampleConcert,
  {
    eventCode: 'ARENA-201',
    name: 'Arena Cup Finals',
    venue: 'Northline Stadium, Pune',
    category: 'sports',
    dateTime: '2027-01-23T10:00:00.000Z',
    ticketPriceMinor: 87500,
    seatsAvailable: 0,
  },
  {
    eventCode: 'STAGE-310',
    name: 'The Last Interval',
    venue: 'West Stage, Mumbai',
    category: 'theatre',
    dateTime: '2027-02-05T14:30:00.000Z',
    ticketPriceMinor: 160000,
    seatsAvailable: 24,
  },
];

function testAccount(name: string, email: string) {
  return { name, email, password: randomBytes(24).toString('base64url') };
}

type Account = ReturnType<typeof testAccount>;
type Database = Awaited<
  ReturnType<typeof createMigratedTestDatabase>
>['database'];

interface System {
  base: string;
  api: APIRequestContext;
  database: Database;
  operator: Account;
  customer: Account;
  secondCustomer: Account;
  ageSession(): void;
  createEvent(input: EventCreationInput): Promise<EventResponse['event']>;
  token(account: Account): Promise<string>;
  register(account: Account): Promise<void>;
}

async function listen(app: express.Express) {
  return new Promise<Server>((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
    server.once('error', reject);
  });
}

function stop(server: Server) {
  return new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
}

export const test = base.extend<{ system: System }>({
  system: async ({ playwright }, use) => {
    const { database, close } = await createMigratedTestDatabase();
    let server: Server | undefined;
    let api: APIRequestContext | undefined;

    try {
      const appModule = new URL('../../apps/api/dist/app.js', import.meta.url);
      const adminModule = new URL(
        '../../apps/api/dist/auth/provision-admin.js',
        import.meta.url,
      );
      const usersModule = new URL(
        '../../apps/api/dist/auth/user-repository.js',
        import.meta.url,
      );
      const { createApp } = (await import(
        appModule.href
      )) as typeof import('../../apps/api/src/app.ts');
      const { provisionAdministrator } = (await import(
        adminModule.href
      )) as typeof import('../../apps/api/src/auth/provision-admin.ts');
      const { createUser } = (await import(
        usersModule.href
      )) as typeof import('../../apps/api/src/auth/user-repository.ts');
      const operator = testAccount('Event Operations', 'operator@example.test');
      const customer = testAccount('Nisha Rao', 'nisha@example.test');
      const secondCustomer = testAccount('Dev Mehta', 'dev@example.test');
      await provisionAdministrator(operator, (account) =>
        createUser(database, account),
      );

      let clock = Date.parse(initialTime);
      const app = createApp({
        database,
        clock: () => new Date(clock),
        jwt: {
          key: randomBytes(32),
          issuer: 'evenity-e2e',
          audience: 'evenity-e2e',
          lifetimeSeconds: 60,
        },
      });
      app.use('/api', (_request, response) => {
        response.sendStatus(404);
      });
      app.use(express.static(web));
      app.get('/{*path}', (_request, response) => {
        response.sendFile('index.html', { root: web });
      });
      server = await listen(app);
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('The browser fixture needs a loopback port.');
      const baseURL = 'http://127.0.0.1:' + address.port;
      const request = await playwright.request.newContext({ baseURL });
      api = request;
      const token = async ({ email, password }: Account) => {
        const response = await request.post('/api/auth/login', {
          data: { email, password },
        });
        expect(response.status()).toBe(200);
        const body = (await response.json()) as { token: string };
        return body.token;
      };
      const operatorToken = await token(operator);
      const createEvent: System['createEvent'] = async (input) => {
        const result = await request.post('/api/events', {
          data: input,
          headers: bearer(operatorToken),
        });
        expect(result.status()).toBe(201);
        return ((await result.json()) as EventResponse).event;
      };
      for (const event of sampleEvents) await createEvent(event);

      await use({
        base: baseURL,
        api: request,
        database,
        operator,
        customer,
        secondCustomer,
        createEvent,
        token,
        ageSession: () => {
          clock += 61_000;
        },
        register: async (account) => {
          const response = await request.post('/api/auth/register', {
            data: account,
          });
          expect(response.status()).toBe(201);
        },
      });
    } finally {
      try {
        await api?.dispose();
        if (server) await stop(server);
      } finally {
        await close();
      }
    }
  },
});

export { expect } from '@playwright/test';

export function bearer(token: string) {
  return { Authorization: 'Bearer ' + token };
}

export async function open(page: Page, system: System, path = '/') {
  await page.clock.setFixedTime(new Date(initialTime));
  await page.goto(system.base + path);
}

export async function signIn(page: Page, account: Account) {
  await page.getByLabel('Your email address').fill(account.email);
  await page
    .getByLabel('Your password', { exact: true })
    .fill(account.password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}

export async function capture(page: Page, name: string) {
  if (process.env.EVENITY_CAPTURE_SCREENSHOTS !== '1') return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({
    path: shots + name + '.png',
    fullPage: true,
    animations: 'disabled',
  });
}
