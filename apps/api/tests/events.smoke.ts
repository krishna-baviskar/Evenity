import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import type {
  BookingCancellationResponse,
  BookingHistoryResponse,
  BookingResponse,
  EventCreationInput,
  EventListResponse,
  EventResponse,
  LoginResponse,
} from '@evenity/contracts';

import { createMigratedTestDatabase } from './test-postgres.ts';

const run = promisify(execFile);
const compiledOperator = fileURLToPath(
  new URL('../dist/commands/provision-admin.js', import.meta.url),
);
const compiledServer = fileURLToPath(
  new URL('../dist/server.js', import.meta.url),
);

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function availablePort(): Promise<number> {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  server.close();
  await once(server, 'close');
  assert(address && typeof address === 'object');
  return address.port;
}

async function main() {
  const postgres = await createMigratedTestDatabase();
  try {
    const port = await availablePort();
    const env = {
      ...process.env,
      DATABASE_URL: postgres.connectionString,
      JWT_SECRET: randomBytes(32).toString('base64url'),
      JWT_ISSUER: 'evenity-smoke',
      JWT_AUDIENCE: 'evenity-smoke-api',
      JWT_LIFETIME_SECONDS: '900',
      CORS_ALLOWED_ORIGIN: 'https://tickets.example.test',
      API_PORT: String(port),
    };
    const admin = {
      email: 'admin.smoke@example.test',
      password: randomBytes(24).toString('base64url'),
    };
    const customer = {
      email: 'customer.smoke@example.test',
      password: randomBytes(24).toString('base64url'),
    };
    const secondCustomer = {
      email: 'second-customer.smoke@example.test',
      password: randomBytes(24).toString('base64url'),
    };
    const operator = await run(
      process.execPath,
      [compiledOperator, 'Smoke Admin', admin.email],
      {
        env: { ...env, EVENITY_ADMIN_PASSWORD: admin.password },
        windowsHide: true,
        timeout: 15_000,
      },
    );
    assert.equal(operator.stdout.trim(), 'Administrator account created.');

    const server = spawn(process.execPath, [compiledServer], {
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const lines = createInterface({ input: server.stdout });
    const exit = once(server, 'close');
    try {
      const [ready] = await Promise.race([
        once(lines, 'line', { signal: AbortSignal.timeout(15_000) }),
        exit.then(() => {
          throw new Error('Compiled API stopped before listening.');
        }),
      ]);
      assert.equal(ready, 'Evenity API listening on http://127.0.0.1:' + port);

      async function request(
        method: string,
        path: string,
        expectedStatus: number,
        options: { body?: object; token?: string } = {},
      ): Promise<Response> {
        const headers = new Headers();
        const init: RequestInit = {
          method,
          headers,
          signal: AbortSignal.timeout(5_000),
        };
        if (options.token)
          headers.set('Authorization', 'Bearer ' + options.token);
        if (options.body) {
          headers.set('Content-Type', 'application/json');
          init.body = JSON.stringify(options.body);
        }
        const response = await fetch('http://127.0.0.1:' + port + path, init);
        assert.equal(response.status, expectedStatus, method + ' ' + path);
        return response;
      }

      await request('GET', '/api/health', 200);
      await request('POST', '/api/auth/register', 201, {
        body: { name: 'Smoke Customer', ...customer },
      });
      await request('POST', '/api/auth/register', 201, {
        body: { name: 'Second Smoke Customer', ...secondCustomer },
      });
      const [adminLogin, customerLogin, secondLogin] = await Promise.all([
        request('POST', '/api/auth/login', 200, { body: admin }),
        request('POST', '/api/auth/login', 200, { body: customer }),
        request('POST', '/api/auth/login', 200, { body: secondCustomer }),
      ]);
      const { token: adminToken, user: adminUser } =
        await readJson<LoginResponse>(adminLogin);
      const { token: customerToken, user: customerUser } =
        await readJson<LoginResponse>(customerLogin);
      const { token: secondToken, user: secondUser } =
        await readJson<LoginResponse>(secondLogin);
      assert.equal(adminUser.role, 'ADMIN');
      assert.equal(customerUser.role, 'CUSTOMER');
      assert.equal(secondUser.role, 'CUSTOMER');

      const events = '/api/events';
      const now = Date.now();
      const input: EventCreationInput = {
        eventCode: 'SMOKE-BLUE',
        name: 'Blue Hour',
        venue: 'River Hall',
        category: 'Concert',
        dateTime: new Date(now + 3_600_000).toISOString(),
        ticketPriceMinor: 35_000,
        seatsAvailable: 45,
      };
      const created = await request('POST', events, 201, {
        body: input,
        token: adminToken,
      });
      const { event } = await readJson<EventResponse>(created);
      assert.equal(event.eventCode, input.eventCode);
      assert.equal(event.totalCapacity, input.seatsAvailable);
      const duplicate = await request('POST', events, 409, {
        body: { ...input, eventCode: ' smoke-blue ' },
        token: adminToken,
      });
      const conflict = {
        error: {
          code: 'EVENT_CODE_CONFLICT',
          message: 'An event with this code already exists.',
        },
      };
      assert.deepEqual(await duplicate.json(), conflict);
      await request('POST', events, 403, {
        body: { ...input, eventCode: 'SMOKE-DENIED' },
        token: customerToken,
      });
      const peerResponse = await request('POST', events, 201, {
        body: {
          ...input,
          eventCode: 'SMOKE-PEER',
          name: 'Tech Showcase',
          category: 'Conference',
        },
        token: adminToken,
      });
      const { event: peer } = await readJson<EventResponse>(peerResponse);

      const listed = await request('GET', events, 200, {
        token: customerToken,
      });
      const listing = await readJson<EventListResponse>(listed);
      assert.deepEqual(
        new Set(listing.events.map(({ id }) => id)),
        new Set([event.id, peer.id]),
      );
      const filters = new URLSearchParams({
        name: 'blue',
        venue: 'river',
        category: 'concert',
        startDate: new Date(now + 1_800_000).toISOString(),
        endDate: new Date(now + 7_200_000).toISOString(),
        minPrice: '30000',
        maxPrice: '40000',
      });
      const searchPath = events + '/search?' + filters.toString();
      const searched = await request('GET', searchPath, 200, {
        token: customerToken,
      });
      assert.deepEqual(await searched.json(), { events: [event] });

      const eventPath = events + '/' + event.id;
      const updated = await request('PUT', eventPath, 200, {
        body: { name: 'Blue Hour Encore', ticketPriceMinor: 36_000 },
        token: adminToken,
      });
      const { event: modified } = await readJson<EventResponse>(updated);
      assert.equal(modified.name, 'Blue Hour Encore');
      assert.equal(modified.ticketPriceMinor, 36_000);
      assert.equal(modified.seatsAvailable, event.seatsAvailable);
      assert.equal(modified.totalCapacity, event.totalCapacity);
      assert.equal(modified.createdAt, event.createdAt);
      const updateConflict = await request('PUT', eventPath, 409, {
        body: { eventCode: peer.eventCode, name: 'Rejected update' },
        token: adminToken,
      });
      assert.deepEqual(await updateConflict.json(), conflict);
      const checked = await request('GET', searchPath, 200, {
        token: customerToken,
      });
      assert.deepEqual(await checked.json(), { events: [modified] });

      const deleted = await request('DELETE', eventPath, 204, {
        token: adminToken,
      });
      assert.equal(await deleted.text(), '');
      const afterList = await request('GET', events, 200, {
        token: customerToken,
      });
      const afterSearch = await request('GET', searchPath, 200, {
        token: customerToken,
      });
      assert.deepEqual(await afterList.json(), { events: [peer] });
      assert.deepEqual(await afterSearch.json(), { events: [] });
      const retained = await postgres.database.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      assert.equal(retained.eventCode, event.eventCode);
      assert(retained.deletedAt instanceof Date);

      const { event: limited } = await readJson<EventResponse>(
        await request('POST', events, 201, {
          body: { ...input, eventCode: 'SMOKE-LIMITED', seatsAvailable: 3 },
          token: adminToken,
        }),
      );
      const limitedPath = `${events}/${limited.id}`;
      const bookingPath = `${limitedPath}/book`;
      const addSeatsPath = `${limitedPath}/add-seats`;
      const historyPath = '/api/bookings/me';
      const cancellationPath = (id: string) => `/api/bookings/${id}/cancel`;
      const limitedWhere = { id: limited.id };

      async function verifyInventory(
        available: number,
        capacity: number,
        confirmed: number,
      ) {
        const current = await readJson<EventListResponse>(
          await request('GET', events, 200, { token: customerToken }),
        );
        const listed = current.events.find(({ id }) => id === limited.id);
        assert(listed);
        assert.equal(listed.seatsAvailable, available);
        assert.equal(listed.totalCapacity, capacity);
        const stored = await postgres.database.event.findUniqueOrThrow({
          where: limitedWhere,
          include: { bookings: { where: { status: 'CONFIRMED' } } },
        });
        const reserved = stored.bookings.reduce(
          (total, entry) => total + entry.ticketQuantity,
          0,
        );
        assert.equal(stored.seatsAvailable, available);
        assert.equal(stored.totalCapacity, capacity);
        assert.equal(reserved, confirmed);
        assert.equal(stored.totalCapacity, stored.seatsAvailable + reserved);
      }

      const { booking } = await readJson<BookingResponse>(
        await request('POST', bookingPath, 201, {
          body: { tickets: 2 },
          token: customerToken,
        }),
      );
      assert.equal(booking.tickets, 2);
      assert.equal(booking.unitPriceMinor, 35_000);
      assert.equal(booking.totalPriceMinor, '70000');
      assert.equal(booking.status, 'CONFIRMED');
      const bookingWhere = { id: booking.id };
      const snapshot = await postgres.database.booking.findUniqueOrThrow({
        where: bookingWhere,
      });
      assert.equal(snapshot.userId, customerUser.id);
      assert.equal(snapshot.eventId, limited.id);
      assert.equal(snapshot.totalPriceMinor, 70_000n);
      await verifyInventory(1, 3, 2);

      const excessive = await request('POST', bookingPath, 409, {
        body: { tickets: 2 },
        token: secondToken,
      });
      assert.deepEqual(await excessive.json(), {
        error: {
          code: 'INSUFFICIENT_SEATS',
          message: 'The requested tickets exceed the available seats.',
        },
      });
      const { booking: secondBooking } = await readJson<BookingResponse>(
        await request('POST', bookingPath, 201, {
          body: { tickets: 1 },
          token: secondToken,
        }),
      );
      const secondBookingWhere = { id: secondBooking.id };
      const secondSnapshot = await postgres.database.booking.findUniqueOrThrow({
        where: secondBookingWhere,
      });
      assert.equal(secondSnapshot.userId, secondUser.id);
      assert.equal(secondSnapshot.eventId, limited.id);
      assert.equal(secondSnapshot.totalPriceMinor, 35_000n);
      await verifyInventory(0, 3, 3);

      const { event: repriced } = await readJson<EventResponse>(
        await request('PUT', limitedPath, 200, {
          body: { name: 'Blue Hour After Dark', ticketPriceMinor: 38_000 },
          token: adminToken,
        }),
      );
      assert.equal(repriced.ticketPriceMinor, 38_000);
      const eventMetadata = {
        eventCode: repriced.eventCode,
        name: repriced.name,
        venue: repriced.venue,
        category: repriced.category,
        dateTime: repriced.dateTime,
      };
      const firstHistory = await readJson<BookingHistoryResponse>(
        await request('GET', historyPath, 200, { token: customerToken }),
      );
      assert.deepEqual(firstHistory, {
        bookings: [{ ...booking, cancelledAt: null, event: eventMetadata }],
      });

      const denied = await request('POST', cancellationPath(booking.id), 404, {
        token: secondToken,
      });
      assert.deepEqual(await denied.json(), {
        error: { code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' },
      });
      await verifyInventory(0, 3, 3);
      const cancelled = await readJson<BookingCancellationResponse>(
        await request('POST', cancellationPath(booking.id), 200, {
          token: customerToken,
        }),
      );
      const cancelledAt = cancelled.booking.cancelledAt;
      assert(cancelledAt);
      assert.equal(new Date(cancelledAt).toISOString(), cancelledAt);
      assert.deepEqual(cancelled, {
        booking: { ...booking, status: 'CANCELLED', cancelledAt },
        event: eventMetadata,
      });
      await verifyInventory(2, 3, 1);
      const repeated = await request(
        'POST',
        cancellationPath(booking.id),
        409,
        { token: customerToken },
      );
      assert.deepEqual(await repeated.json(), {
        error: {
          code: 'BOOKING_ALREADY_CANCELLED',
          message: 'The booking has already been cancelled.',
        },
      });
      await verifyInventory(2, 3, 1);

      await request('POST', addSeatsPath, 403, {
        body: { seats: 2 },
        token: customerToken,
      });
      const { event: replenished } = await readJson<EventResponse>(
        await request('POST', addSeatsPath, 200, {
          body: { seats: 2 },
          token: adminToken,
        }),
      );
      assert.equal(replenished.seatsAvailable, 4);
      assert.equal(replenished.totalCapacity, 5);
      await verifyInventory(4, 5, 1);
      const blockedDeletion = await request('DELETE', limitedPath, 409, {
        token: adminToken,
      });
      assert.deepEqual(await blockedDeletion.json(), {
        error: {
          code: 'EVENT_HAS_ACTIVE_BOOKINGS',
          message: 'The event has confirmed bookings.',
        },
      });

      const secondCancellation = await readJson<BookingCancellationResponse>(
        await request('POST', cancellationPath(secondBooking.id), 200, {
          token: secondToken,
          body: {},
        }),
      );
      const secondCancelledAt = secondCancellation.booking.cancelledAt;
      assert(secondCancelledAt);
      assert.deepEqual(secondCancellation, {
        booking: {
          ...secondBooking,
          status: 'CANCELLED',
          cancelledAt: secondCancelledAt,
        },
        event: eventMetadata,
      });
      await verifyInventory(5, 5, 0);
      await request('DELETE', limitedPath, 204, { token: adminToken });
      const finalListing = await request('GET', events, 200, {
        token: customerToken,
      });
      assert.deepEqual(await finalListing.json(), { events: [peer] });
      const finalSearch = await request('GET', searchPath, 200, {
        token: customerToken,
      });
      assert.deepEqual(await finalSearch.json(), { events: [] });

      for (const [token, result] of [
        [customerToken, cancelled],
        [secondToken, secondCancellation],
      ] as const) {
        const history = await readJson<BookingHistoryResponse>(
          await request('GET', historyPath, 200, { token }),
        );
        assert.deepEqual(history, {
          bookings: [{ ...result.booking, event: eventMetadata }],
        });
      }
      const storedEvent = await postgres.database.event.findUniqueOrThrow({
        where: limitedWhere,
      });
      assert(storedEvent.deletedAt instanceof Date);
      assert.equal(storedEvent.eventCode, limited.eventCode);
      assert.equal(storedEvent.ticketPriceMinor, 38_000);
      assert.equal(storedEvent.seatsAvailable, 5);
      assert.equal(storedEvent.totalCapacity, 5);
      assert.deepEqual(
        await postgres.database.booking.findUniqueOrThrow({
          where: bookingWhere,
        }),
        {
          ...snapshot,
          status: 'CANCELLED',
          cancelledAt: new Date(cancelledAt),
        },
      );
      assert.deepEqual(
        await postgres.database.booking.findUniqueOrThrow({
          where: secondBookingWhere,
        }),
        {
          ...secondSnapshot,
          status: 'CANCELLED',
          cancelledAt: new Date(secondCancelledAt),
        },
      );
      assert.equal(
        await postgres.database.booking.count({
          where: { eventId: limited.id },
        }),
        2,
      );
      console.log(
        'All eleven assessment routes passed in the compiled API against isolated PostgreSQL.',
      );
    } finally {
      lines.close();
      server.kill();
      await exit;
    }
  } finally {
    await postgres.close();
  }
}

await main();
