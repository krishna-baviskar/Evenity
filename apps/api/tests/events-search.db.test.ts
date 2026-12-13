import type { EventListResponse } from '@evenity/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { testClock } from './test-auth.ts';
import {
  createEventTestContext,
  eventInput,
  eventTime,
  type EventTestContext,
} from './test-events.ts';

let context: EventTestContext;
const path = '/api/events/search';
const fixtures = [
  eventInput('GLOW-RIVER', { name: 'Night Glow', ticketPriceMinor: 0 }),
  eventInput('GLOW-CITY', {
    name: 'Night Glow Live',
    venue: 'City Arena',
    dateTime: eventTime(120),
    ticketPriceMinor: 1_500,
  }),
  eventInput('TECH-RIVER', {
    name: 'Tech Summit',
    venue: 'River Hall Annex',
    category: 'Conference',
    dateTime: eventTime(180),
    ticketPriceMinor: 3_000,
  }),
  eventInput('PLAY-CITY', {
    name: 'Final Play',
    venue: 'City Arena',
    category: 'Sports',
    dateTime: eventTime(240),
    ticketPriceMinor: 4_500,
  }),
  eventInput('STAGE-RIVER', {
    name: 'Stage Matinee',
    category: 'Theatre',
    dateTime: eventTime(300),
    ticketPriceMinor: 6_000,
  }),
  eventInput('LITERAL', {
    name: '100%_Live\\Mix',
    venue: 'Studio_%\\Room',
    category: 'Community Meetup',
    dateTime: eventTime(360),
    ticketPriceMinor: 7_500,
  }),
  eventInput('DECOY', {
    name: '100ABLiveMix',
    venue: 'StudioXAARoom',
    category: 'Workshop',
    dateTime: eventTime(420),
    ticketPriceMinor: 9_000,
  }),
];

beforeAll(async () => {
  context = await createEventTestContext();
  await Promise.all(fixtures.map((input) => context.createEvent(input)));
  await context.createEvent(
    eventInput('SEARCH-PAST', { name: 'Night Glow', dateTime: eventTime(-1) }),
  );
  await context.createEvent(
    eventInput('SEARCH-AT-START', {
      name: 'Night Glow',
      dateTime: eventTime(0),
    }),
  );
  const deleted = await context.createEvent(
    eventInput('SEARCH-DELETED', { name: 'Night Glow' }),
  );
  await context.database.event.update({
    where: { id: deleted.id },
    data: { deletedAt: testClock() },
  });
});

afterAll(async () => {
  await context?.close();
});

function search() {
  return context.api.get(path).auth(context.customerToken, { type: 'bearer' });
}

async function expectCodes(query: object, expected: readonly string[]) {
  const response = await search().query(query).expect(200);
  const body: EventListResponse = response.body;
  expect(body.events.map(({ eventCode }) => eventCode)).toEqual(expected);
}

test.each([
  ['an event code', { eventCode: ' glow-city ' }, ['GLOW-CITY']],
  ['a full name', { name: 'Night Glow Live' }, ['GLOW-CITY']],
  [
    'partial and mixed-case names',
    { name: '  nIgHt GlO  ' },
    ['GLOW-RIVER', 'GLOW-CITY'],
  ],
  ['a name that matches nothing', { name: 'No event with this name' }, []],
  ['a full venue', { venue: 'City Arena' }, ['GLOW-CITY', 'PLAY-CITY']],
  [
    'partial and mixed-case venues',
    { venue: 'rIvEr hAl' },
    ['GLOW-RIVER', 'TECH-RIVER', 'STAGE-RIVER'],
  ],
  ['a literal percent in a name', { name: '100%' }, ['LITERAL']],
  ['a literal underscore in a venue', { venue: 'Studio_' }, ['LITERAL']],
  ['a literal backslash in a name', { name: '\\Mix' }, ['LITERAL']],
  [
    'name and venue together',
    { name: 'Night Glow', venue: 'City' },
    ['GLOW-CITY'],
  ],
  ['incompatible name and venue', { name: 'Tech Summit', venue: 'City' }, []],
  ['no filters', {}, fixtures.map(({ eventCode }) => eventCode)],
] as const)(
  'searches active upcoming events with %s',
  async (_description, query, expected) => {
    await expectCodes(query, expected);
  },
);

test.each([
  ['unknown parameter', 'organizer=Sam'],
  ['blank name', 'name=%20'],
  ['duplicate venue', 'venue=River&venue=City'],
  ['bracket notation', 'name%5B%5D=Glow'],
  ['malformed percent encoding', 'name=%ZZ'],
])('rejects %s in the search query', async (_description, query) => {
  const response = await context.api
    .get(path + '?' + query)
    .auth(context.customerToken, { type: 'bearer' })
    .expect(400);
  expect(response.body.error.code).toBe('INVALID_INPUT');
});

test.each([
  ['concert category', { category: ' Concert ' }, ['GLOW-RIVER', 'GLOW-CITY']],
  ['conference category', { category: 'CONFERENCE' }, ['TECH-RIVER']],
  ['sports category', { category: 'Sports' }, ['PLAY-CITY']],
  ['theatre category', { category: 'theatre' }, ['STAGE-RIVER']],
  ['custom category', { category: 'Community Meetup' }, ['LITERAL']],
  ['a category prefix', { category: 'con' }, []],
  ['a nonmatching category', { category: 'Exhibition' }, []],
  [
    'start date only',
    { startDate: eventTime(300) },
    ['STAGE-RIVER', 'LITERAL', 'DECOY'],
  ],
  ['end date only', { endDate: eventTime(180) }, ['GLOW-RIVER', 'GLOW-CITY']],
  [
    'both dates with inclusive start and exclusive end',
    { startDate: eventTime(120), endDate: eventTime(240) },
    ['GLOW-CITY', 'TECH-RIVER'],
  ],
  [
    'matching timezone offsets for both bounds',
    {
      startDate: eventTime(180 + 330).replace(/Z$/, '+05:30'),
      endDate: eventTime(240 - 240).replace(/Z$/, '-04:00'),
    },
    ['TECH-RIVER'],
  ],
  [
    'an empty half-open date interval',
    { startDate: eventTime(180), endDate: eventTime(180) },
    [],
  ],
  [
    'a date range partly in the past',
    { startDate: eventTime(-120), endDate: eventTime(120) },
    ['GLOW-RIVER'],
  ],
  [
    'minimum price only',
    { minPrice: '6000' },
    ['STAGE-RIVER', 'LITERAL', 'DECOY'],
  ],
  ['maximum price only', { maxPrice: '1500' }, ['GLOW-RIVER', 'GLOW-CITY']],
  [
    'both prices with inclusive bounds',
    { minPrice: '1500', maxPrice: '4500' },
    ['GLOW-CITY', 'TECH-RIVER', 'PLAY-CITY'],
  ],
  ['zero maximum price', { maxPrice: '0' }, ['GLOW-RIVER']],
  ['an exact price', { minPrice: '4500', maxPrice: '4500' }, ['PLAY-CITY']],
  [
    'category and date together',
    { category: 'concert', startDate: eventTime(120) },
    ['GLOW-CITY'],
  ],
  [
    'category and price together',
    { category: 'concert', minPrice: '0', maxPrice: '0' },
    ['GLOW-RIVER'],
  ],
  [
    'all filters together',
    {
      name: 'Night Glow',
      venue: 'Arena',
      category: 'Concert',
      startDate: eventTime(60),
      endDate: eventTime(180),
      minPrice: '1500',
      maxPrice: '1500',
    },
    ['GLOW-CITY'],
  ],
  [
    'incompatible category and price',
    { category: 'theatre', maxPrice: '1000' },
    [],
  ],
] as const)(
  'filters upcoming events by %s',
  async (_description, query, expected) => {
    await expectCodes(query, expected);
  },
);

test.each([
  ['blank category', { category: ' ' }],
  ['date without a time', { startDate: '2030-01-01' }],
  ['invalid calendar date', { endDate: '2030-02-30T06:00:00Z' }],
  ['reversed dates', { startDate: eventTime(120), endDate: eventTime(60) }],
  ['negative price', { minPrice: '-1' }],
  ['fractional price', { maxPrice: '10.25' }],
  ['exponential price', { minPrice: '1e2' }],
  ['nonnumeric price', { maxPrice: 'free' }],
  ['oversized price', { maxPrice: '2147483648' }],
  ['reversed prices', { minPrice: '10', maxPrice: '0' }],
] as const)(
  'rejects an invalid filter with %s',
  async (_description, query) => {
    const response = await search().query(query).expect(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
  },
);

test('publishes programme metadata and discovers it by city, language, genre and performer', async () => {
  const metadata = {
    city: 'Pune',
    language: 'Marathi',
    genre: 'Drama',
    performer: 'River Ensemble',
    synopsis: 'A chamber production.',
  };
  const event = await context.createEvent({
    ...eventInput('CITY-DRAMA'),
    ...metadata,
  });
  expect(event).toMatchObject(metadata);
  const result = await search()
    .query({
      city: 'pune',
      language: 'marathi',
      genre: 'drama',
      performer: 'ensemble',
    })
    .expect(200);
  expect(result.body.events.map((item: { id: string }) => item.id)).toEqual([
    event.id,
  ]);
  await context.api
    .put('/api/events/' + event.id)
    .auth(context.adminToken, { type: 'bearer' })
    .send({ city: null })
    .expect(200);
  await expectCodes({ city: 'Pune' }, []);
});

test('customers can save and remove favourites repeatedly without sharing their collection', async () => {
  const [event] = (await search().query({ eventCode: 'GLOW-CITY' }).expect(200))
    .body.events;
  const target = '/api/events/' + event.id + '/favourite';
  for (let i = 0; i < 2; i++)
    await context.api
      .put(target)
      .auth(context.customerToken, { type: 'bearer' })
      .expect(204);
  const collection = '/api/events/favourites';
  const list = (token: string) =>
    context.api.get(collection).auth(token, { type: 'bearer' }).expect(200);
  expect((await list(context.customerToken)).body.events).toMatchObject([
    { id: event.id, favourite: true },
  ]);
  const other = await context.registerCustomer();
  expect((await list(other.token)).body.events).toEqual([]);
  await context.api
    .delete(target)
    .auth(other.token, { type: 'bearer' })
    .expect(204);
  expect((await list(context.customerToken)).body.events).toHaveLength(1);
  for (let i = 0; i < 2; i++)
    await context.api
      .delete(target)
      .auth(context.customerToken, { type: 'bearer' })
      .expect(204);
  expect((await list(context.customerToken)).body.events).toEqual([]);
});

test('sorts matching events by ticket price, using schedule and event ID to break ties', async () => {
  await expectCodes({ name: 'Night Glow', sort: 'price-desc' }, [
    'GLOW-CITY',
    'GLOW-RIVER',
  ]);
  await expectCodes({ name: 'Night Glow', sort: 'price-asc' }, [
    'GLOW-RIVER',
    'GLOW-CITY',
  ]);
  await search().query({ sort: 'random' }).expect(400);
});

test('prioritizes an exact title before limiting autocomplete and resolves a legacy city alias', async () => {
  await context.createEvent(
    eventInput('FOCUS-EARLY', { name: 'Aurora Jazz preview', city: 'Bombay' }),
  );
  await context.createEvent(
    eventInput('FOCUS-EXACT', {
      name: 'Aurora Jazz',
      city: 'Bombay',
      dateTime: eventTime(480),
    }),
  );
  await expectCodes({ q: 'Aurora Jazz', city: 'Mumbai', limit: '1' }, [
    'FOCUS-EXACT',
  ]);
});
