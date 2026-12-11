import { randomBytes, randomUUID } from 'node:crypto';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { provisionAdministrator } from '../src/auth/provision-admin.ts';
import { createUser } from '../src/auth/user-repository.ts';
import { contendForEvent } from './test-event-lock.ts';
import {
  createEventTestContext,
  eventInput,
  eventTime,
  type EventTestContext,
} from './test-events.ts';
import { expectInventory } from './test-inventory.ts';

let context: EventTestContext;
type Customer = { id: string; token: string };
let customers: [Customer, Customer, Customer];
let secondAdminToken: string;
const lockTest = { timeout: 15_000 };

beforeAll(async () => {
  context = await createEventTestContext();
  const [second, third] = await Promise.all([
    context.registerCustomer(),
    context.registerCustomer(),
  ]);
  customers = [
    { id: context.customerId, token: context.customerToken },
    { id: second.user.id, token: second.token },
    { id: third.user.id, token: third.token },
  ];
  const credentials = {
    email: 'inventory.second-admin@example.test',
    password: randomBytes(24).toString('base64url'),
  };
  await provisionAdministrator(
    { name: 'Inventory Admin', ...credentials },
    (user) => createUser(context.database, user),
  );
  const login = await context.api
    .post('/api/auth/login')
    .send(credentials)
    .expect(200);
  secondAdminToken = login.body.token;
});

afterAll(async () => {
  await context?.close();
});

function book(id: string, tickets: number, token = context.customerToken) {
  return context.api
    .post(`/api/events/${id}/book`)
    .auth(token, { type: 'bearer' })
    .send({ tickets });
}

function add(id: string, seats: number, token = context.adminToken) {
  return context.api
    .post(`/api/events/${id}/add-seats`)
    .auth(token, { type: 'bearer' })
    .send({ seats });
}

function remove(id: string) {
  return context.api
    .delete(`/api/events/${id}`)
    .auth(context.adminToken, { type: 'bearer' });
}

function update(
  id: string,
  changes: { dateTime?: string; ticketPriceMinor?: number },
) {
  return context.api
    .put(`/api/events/${id}`)
    .auth(context.adminToken, { type: 'bearer' })
    .send(changes);
}

test.each([
  {
    label: 'last ticket',
    capacity: 1,
    requests: [1, 1, 1],
    available: 0,
    total: 1,
    bookings: 1,
  },
  {
    label: 'overlapping quantities',
    capacity: 10,
    requests: [6, 6, 4],
    available: 0,
    total: 10,
    bookings: 2,
  },
  {
    label: 'enough capacity',
    capacity: 12,
    requests: [2, 3, 4],
    available: 3,
    total: 9,
    bookings: 3,
  },
])(
  'serializes concurrent bookings with $label',
  lockTest,
  async ({ capacity, requests, available, total, bookings }) => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: capacity }),
    );
    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        const [first, second, third] = customers;
        const [firstQuantity, secondQuantity, thirdQuantity] = requests;
        if (
          firstQuantity === undefined ||
          secondQuantity === undefined ||
          thirdQuantity === undefined
        )
          throw new Error(
            'This scenario requires one quantity per booking user.',
          );
        await queue(book(event.id, firstQuantity, first.token));
        await queue(book(event.id, secondQuantity, second.token));
        await queue(book(event.id, thirdQuantity, third.token));
      },
    );

    const confirmed = responses.filter((response) => response.status === 201);
    const rejected = responses.filter((response) => response.status !== 201);
    expect(confirmed).toHaveLength(bookings);
    expect(rejected).toHaveLength(requests.length - bookings);
    for (const response of rejected) {
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('INSUFFICIENT_SEATS');
    }

    const stored = await expectInventory(context, event.id, {
      capacity,
      available,
      confirmed: total,
      bookings,
    });
    for (const [index, response] of responses.entries()) {
      if (response.status === 201) {
        expect(stored.bookings).toContainEqual(
          expect.objectContaining({
            id: response.body.booking.id,
            userId: customers[index]?.id,
            ticketQuantity: requests[index],
          }),
        );
      }
    }
  },
);

test(
  'serializes concurrent booking and seat replenishment without losing inventory',
  lockTest,
  async () => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 5 }),
    );
    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(book(event.id, 3));
        await queue(add(event.id, 4));
      },
    );

    expect(responses.map(({ status }) => status)).toEqual([201, 200]);
    await expectInventory(context, event.id, {
      capacity: 9,
      available: 6,
      confirmed: 3,
      bookings: 1,
    });
  },
);

test(
  'keeps both increments from concurrent administrator requests',
  lockTest,
  async () => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 3 }),
    );
    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(add(event.id, 2));
        await queue(add(event.id, 5, secondAdminToken));
      },
    );

    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    await expectInventory(context, event.id, {
      capacity: 10,
      available: 10,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test(
  'checks concurrent additions against the capacity remaining after the first write',
  lockTest,
  async () => {
    const capacity = 2_147_483_647 - 3;
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: capacity }),
    );
    const responses = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(add(event.id, 2));
        await queue(add(event.id, 2, secondAdminToken));
      },
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(
      responses.find(({ status }) => status === 409)?.body.error.code,
    ).toBe('INVENTORY_LIMIT_EXCEEDED');
    await expectInventory(context, event.id, {
      capacity: capacity + 2,
      available: capacity + 2,
      confirmed: 0,
      bookings: 0,
    });
  },
);

test(
  'rejects a concurrent booking after deletion takes the event lock first',
  lockTest,
  async () => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 4 }),
    );
    const [deleted, booking] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(remove(event.id));
        await queue(book(event.id, 2));
      },
    );

    expect(deleted?.status).toBe(204);
    expect(booking?.status).toBe(404);
    expect(booking?.body.error.code).toBe('EVENT_NOT_FOUND');
    const stored = await expectInventory(context, event.id, {
      capacity: 4,
      available: 4,
      confirmed: 0,
      bookings: 0,
    });
    expect(stored.deletedAt).toBeInstanceOf(Date);
  },
);

test(
  'rejects concurrent deletion after a booking takes the event lock first',
  lockTest,
  async () => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 4 }),
    );
    const [booking, deleted] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(book(event.id, 2));
        await queue(remove(event.id));
      },
    );

    expect(booking?.status).toBe(201);
    expect(deleted?.status).toBe(409);
    expect(deleted?.body.error.code).toBe('EVENT_HAS_ACTIVE_BOOKINGS');
    const stored = await expectInventory(context, event.id, {
      capacity: 4,
      available: 2,
      confirmed: 2,
      bookings: 1,
    });
    expect(stored.deletedAt).toBeNull();
    expect(stored.bookings[0]?.id).toBe(booking?.body.booking.id);
  },
);

test(
  'uses the updated authoritative price under concurrent booking',
  lockTest,
  async () => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 4 }),
    );
    const [updated, booking] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(update(event.id, { ticketPriceMinor: 38_000 }));
        await queue(book(event.id, 2));
      },
    );

    expect(updated?.status).toBe(200);
    expect(booking?.status).toBe(201);
    expect(booking?.body.booking).toMatchObject({
      unitPriceMinor: 38_000,
      totalPriceMinor: '76000',
    });
    const stored = await expectInventory(context, event.id, {
      capacity: 4,
      available: 2,
      confirmed: 2,
      bookings: 1,
    });
    expect(stored.ticketPriceMinor).toBe(38_000);
    expect(stored.bookings[0]).toMatchObject({
      unitPriceMinor: 38_000,
      totalPriceMinor: 76_000n,
    });
  },
);

test(
  'uses the updated schedule under concurrent booking',
  lockTest,
  async () => {
    const event = await context.createEvent(
      eventInput(randomUUID(), { seatsAvailable: 4 }),
    );
    const dateTime = eventTime(0);
    const [updated, booking] = await contendForEvent(
      context,
      event.id,
      async (queue) => {
        await queue(update(event.id, { dateTime }));
        await queue(book(event.id, 2));
      },
    );

    expect(updated?.status).toBe(200);
    expect(booking?.status).toBe(409);
    expect(booking?.body.error.code).toBe('EVENT_ALREADY_STARTED');
    const stored = await expectInventory(context, event.id, {
      capacity: 4,
      available: 4,
      confirmed: 0,
      bookings: 0,
    });
    expect(stored.dateTime.toISOString()).toBe(dateTime);
  },
);
