import { afterAll, beforeAll, expect, test } from 'vitest';

import { testClock } from './test-auth.ts';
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
