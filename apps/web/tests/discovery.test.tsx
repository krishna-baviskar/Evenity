// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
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

test('the featured carousel links each administrator-created event to its own booking route', async () => {
  const second = {
    ...concert,
    id: 'c8daed80-340f-4ae3-ae41-d48a86815d6e',
    category: 'new genre',
    name: 'Second performance',
    posterUrl: '/programme/second.jpg',
  };
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : Response.json({ events: [concert, second] }),
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  const feature = await screen.findByRole('region', {
    name: 'Featured events',
  });
  expect(
    within(feature)
      .getByRole('link', { name: 'Book tickets' })
      .getAttribute('href'),
  ).toBe('/book/' + concert.id);
  await user.click(
    within(feature).getByRole('button', { name: 'Next featured event' }),
  );
  expect(feature.querySelector('.hero-art')?.getAttribute('src')).toBe(
    second.posterUrl,
  );
  expect(
    within(feature).getByText(second.name, { selector: '.feature-title' }),
  ).toBeTruthy();
  expect(
    within(feature)
      .getByRole('link', { name: 'Book tickets' })
      .getAttribute('href'),
  ).toBe('/book/' + second.id);
  expect(
    within(screen.getByRole('group', { name: 'Browse by category' })).getByRole(
      'button',
      { name: 'new genre' },
    ),
  ).toBeTruthy();
  const card = screen.getByRole('article', { name: concert.name });
  await user.click(within(card).getByRole('button', { name: 'View details' }));
  expect(
    await screen.findByRole('dialog', { name: concert.name }),
  ).toBeTruthy();
});

test('loads authenticated events and disables booking for sold-out or started events', async () => {
  const listing = deferred<Response>();
  const fetch = mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : listing.promise,
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  expect(await screen.findByText('Loading events…')).toBeTruthy();
  listing.resolve(
    Response.json({
      events: [
        concert,
        {
          ...concert,
          id: 'a2ca6b0f-5112-4967-aa0c-6b426b1ad908',
          name: 'No seats left',
          seatsAvailable: 0,
        },
        {
          ...concert,
          id: '37bab517-d6c5-4005-a2f9-7e9760600595',
          name: '<img> Earlier show',
          dateTime: '2000-02-01T19:30:00.000Z',
        },
      ],
    }),
  );

  expect(
    await screen.findByRole('heading', { name: 'Midnight Circuit' }),
  ).toBeTruthy();
  expect(
    within(screen.getByRole('article', { name: concert.name })).getByText(
      '₹1,250.25',
    ),
  ).toBeTruthy();
  expect(screen.getByText('12 seats available', { exact: true })).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'Book tickets for Midnight Circuit' })
      .getAttribute('href'),
  ).toBe('/book/' + concert.id);
  for (const eventName of ['No seats left', '<img> Earlier show']) {
    const card = screen.getByRole('article', { name: eventName });
    const control = within(card).getByRole<HTMLButtonElement>('button', {
      name: 'Book tickets',
    });
    expect(control.disabled).toBe(true);
  }
  const [url, options] = fetch.mock.calls[1]!;
  expect(url).toBe('/api/events');
  expect(new Headers(options.headers).get('Authorization')).toBe(
    'Bearer customer-token',
  );
});

test('leaves a retry control on read errors and shows the empty list after recovery', async () => {
  let available = false;
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ token: 'customer-token', user: customer });
    if (!available) throw new TypeError('offline');
    return Response.json({ events: [] });
  });
  const { user } = renderApp('/events');
  await fillLogin(user);
  const retry = await screen.findByRole(
    'button',
    { name: 'Retry' },
    { timeout: 3000 },
  );
  available = true;
  await user.click(retry);
  expect(await screen.findByText('No upcoming events')).toBeTruthy();
});

test('customers can refresh the empty programme and book the newly published event', async () => {
  let published = false;
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : Response.json({ events: published ? [concert] : [] }),
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  const programme = await screen.findByRole('region', {
    name: 'No upcoming events',
  });
  expect(screen.queryByRole('link', { name: /Book tickets/i })).toBeNull();

  published = true;
  await user.click(
    within(programme).getByRole('button', { name: 'Refresh events' }),
  );
  const featured = await screen.findByRole('region', {
    name: 'Featured events',
  });
  expect(
    within(featured)
      .getByRole('link', { name: 'Book tickets' })
      .getAttribute('href'),
  ).toBe('/book/' + concert.id);
});

test('customers can browse the published programme directly from an empty search', async () => {
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ token: 'customer-token', user: customer });
    return Response.json({ events: url.includes('/search?') ? [] : [concert] });
  });
  const { user, router } = renderApp('/events?name=missing&category=cinema');
  await fillLogin(user);
  const results = await screen.findByRole('region', {
    name: 'No matching events',
  });
  expect(screen.queryByRole('link', { name: /Book tickets/i })).toBeNull();
  await user.click(
    within(results).getByRole('link', { name: 'Browse all events' }),
  );
  expect(router.state.location.search).toBe('');
  expect(
    await screen.findByRole('link', {
      name: 'Book tickets for ' + concert.name,
    }),
  ).toBeTruthy();
});

test('ends the current session when the server rejects its bearer token', async () => {
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : apiError(401, 'AUTHENTICATION_REQUIRED'),
  );
  const { user, router } = renderApp('/events');
  await fillLogin(user);
  expect(
    await screen.findByText('Your session expired. Sign in again to continue.'),
  ).toBeTruthy();
  expect(router.state.location.pathname).toBe('/login');
  expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
});

test('restores the selected city for the same customer on returning to discovery', async () => {
  const fetch = mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : Response.json({ events: [{ ...concert, city: 'Pune' }] }),
  );
  const { user, router } = renderApp('/events');
  await fillLogin(user);
  const city = await screen.findByRole('combobox', { name: 'Preferred city' });
  await user.selectOptions(city, 'Pune');
  expect(
    fetch.mock.calls.some(([url]) => url === '/api/events/search?city=Pune'),
  ).toBe(true);
  await router.navigate('/bookings');
  await router.navigate('/events');
  expect(
    (
      (await screen.findByRole('combobox', {
        name: 'Preferred city',
      })) as HTMLSelectElement
    ).value,
  ).toBe('Pune');
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Preferred city' }),
    '',
  );
  expect(
    (
      screen.getByRole('combobox', {
        name: 'Preferred city',
      }) as HTMLSelectElement
    ).value,
  ).toBe('');
});

test('offers a recently viewed collection and lets the customer clear it', async () => {
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : Response.json({ events: [concert] }),
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  const card = await screen.findByRole('article', { name: concert.name });
  await user.click(within(card).getByRole('button', { name: 'View details' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }),
  );
  await user.click(screen.getByRole('button', { name: 'Recently viewed' }));
  expect(screen.getByRole('article', { name: concert.name })).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: 'Clear viewing history' }),
  );
  expect(screen.queryByRole('button', { name: 'Recently viewed' })).toBeNull();
});
