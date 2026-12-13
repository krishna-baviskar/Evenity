// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

import { concert } from './event-fixtures.ts';
import {
  apiError,
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

const allEvents = () => Response.json({ events: [concert] });
const signedIn = () =>
  Response.json({ token: 'customer-token', user: customer });

test('combines filters using exact paise and inclusive/exclusive local date boundaries', async () => {
  const fetch = mockApi((url) =>
    url.endsWith('/login') ? signedIn() : allEvents(),
  );
  const { user, router } = renderApp('/events');
  await fillLogin(user);
  await screen.findByRole('heading', { name: concert.name });
  await user.click(screen.getByRole('button', { name: 'Advanced filters' }));
  await user.type(screen.getByLabelText('Event name'), 'Midnight');
  await user.type(screen.getByLabelText('Venue'), 'Orbit');
  await user.type(screen.getByLabelText('Category'), 'concert');
  fireEvent.change(screen.getByLabelText('From date'), {
    target: { value: '2099-02-01' },
  });
  fireEvent.change(screen.getByLabelText('Before date'), {
    target: { value: '2099-02-03' },
  });
  await user.type(screen.getByLabelText('Minimum price (₹)'), '0.29');
  await user.type(screen.getByLabelText('Maximum price (₹)'), '1250.25');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));

  const search = fetch.mock.calls.find(([url]) =>
    url.includes('/events/search?'),
  );
  expect(search).toBeDefined();
  const url = new URL(search![0], 'http://evenity.test');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    name: 'Midnight',
    venue: 'Orbit',
    category: 'concert',
    startDate: new Date('2099-02-01T00:00:00').toISOString(),
    endDate: new Date('2099-02-03T00:00:00').toISOString(),
    minPrice: '29',
    maxPrice: '125025',
  });
  expect(router.state.location.search).toContain('minPrice=0.29');
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(router.state.location.search).toBe('');
  await user.click(screen.getByRole('button', { name: 'Advanced filters' }));
  expect((screen.getByLabelText('Event name') as HTMLInputElement).value).toBe(
    '',
  );
});

test('cancels the old query and renders only the response for the active search', async () => {
  const older = deferred<Response>();
  let previousSignal: AbortSignal | null | undefined;
  mockApi((url, options) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.includes('name=first')) {
      previousSignal = options.signal;
      return older.promise;
    }
    if (url.includes('name=second')) return Response.json({ events: [] });
    return allEvents();
  });
  const { user } = renderApp('/events');
  await fillLogin(user);
  await user.click(
    await screen.findByRole('button', { name: 'Advanced filters' }),
  );
  await user.type(await screen.findByLabelText('Event name'), 'first');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await screen.findByText('Searching events…');
  await user.click(screen.getByRole('button', { name: 'Advanced filters' }));
  const query = screen.getByLabelText('Event name');
  await user.clear(query);
  await user.type(query, 'second');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await screen.findByText('No matching events');
  expect(previousSignal?.aborted).toBe(true);
  await act(async () => older.resolve(allEvents()));
  expect(screen.queryByRole('heading', { name: concert.name })).toBeNull();
});

test('surfaces search failures and rejects inverted price ranges before sending a request', async () => {
  const fetch = mockApi((url) =>
    url.endsWith('/login')
      ? signedIn()
      : url.includes('/search')
        ? apiError(400, 'INVALID_INPUT')
        : allEvents(),
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  await user.click(
    await screen.findByRole('button', { name: 'Advanced filters' }),
  );
  const name = await screen.findByLabelText('Event name');
  await user.type(name, 'Orbit');
  await user.type(screen.getByLabelText('Minimum price (₹)'), '99');
  const max = screen.getByLabelText('Maximum price (₹)');
  await user.type(max, '18');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  expect(
    await screen.findByText('Maximum price must be at least the minimum.'),
  ).toBeTruthy();
  expect(fetch.mock.calls.some(([url]) => url.includes('/search'))).toBe(false);
  await user.clear(max);
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  expect(await screen.findByText('We could not search events.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([url]) => url.includes('/search')),
    ).toHaveLength(1),
  );
});
