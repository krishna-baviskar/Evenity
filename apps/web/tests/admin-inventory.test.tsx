// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { concert } from './event-fixtures.ts';
import {
  admin,
  apiError,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

const signedIn = () => Response.json({ user: admin, token: 'admin-token' });

test('selects persisted events and calculates occupancy across upcoming capacity, excluding past performances', async () => {
  const next = {
    ...concert,
    id: '3d4596e1-6a09-4c7b-97d7-4c61b3fd611a',
    name: 'Matinee',
    totalCapacity: 80,
    seatsAvailable: 80,
  };
  const past = {
    ...concert,
    id: '2ecc2eae-7187-49ad-8296-fb221d4a132a',
    name: 'Past performance',
    dateTime: '2000-03-01T00:00:00.000Z',
  };
  mockApi((url) =>
    url.endsWith('/login')
      ? signedIn()
      : Response.json({
          events: url.endsWith('/managed')
            ? [concert, next, past]
            : [concert, next],
        }),
  );
  const { user } = renderApp('/admin');
  await fillLogin(user, admin.email);
  const summary = await screen.findByRole('region', {
    name: 'Upcoming inventory',
  });
  expect(within(summary).getByText('8%')).toBeTruthy();
  await user.click(
    within(screen.getByRole('group', { name: 'Event selection' })).getByRole(
      'button',
      { name: /Matinee/ },
    ),
  );
  const panel = screen.getByRole('complementary', { name: 'Selected event' });
  expect(within(panel).getByRole('heading', { name: 'Matinee' })).toBeTruthy();
  expect(
    within(panel)
      .getByRole('link', { name: 'Edit event' })
      .getAttribute('href'),
  ).toBe('/admin/events/' + next.id + '/edit');
  expect(screen.getByRole('row', { name: /Past performance/ })).toBeTruthy();
  await user.click(
    within(panel).getByRole('button', { name: 'Preview venue' }),
  );
  const preview = await screen.findByRole('dialog', { name: 'Matinee' });
  expect(
    within(preview).queryByRole('link', { name: 'Book tickets' }),
  ).toBeNull();
  await user.click(within(preview).getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('previews a seat delta, handles a concurrent capacity conflict, and refreshes committed inventory', async () => {
  let event = concert;
  let calls = 0;
  const fetch = mockApi((url, options) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.endsWith('/add-seats')) {
      if (calls++ === 0) return apiError(409, 'INVENTORY_LIMIT_EXCEEDED');
      expect(JSON.parse(String(options.body))).toEqual({ seats: 5 });
      event = { ...event, seatsAvailable: 17, totalCapacity: 25 };
      return Response.json({ event });
    }
    return Response.json({ events: [event] });
  });
  const { user } = renderApp('/admin/events');
  await fillLogin(user, admin.email);
  const row = await screen.findByRole('row', { name: /Midnight Circuit/ });
  async function enterAmount() {
    await user.click(within(row).getByRole('button', { name: 'Add seats' }));
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    const input = within(dialog).getByLabelText('Seats to add');
    await user.clear(input);
    await user.type(input, '5');
    expect(within(dialog).getByText('25 total · 17 available')).toBeTruthy();
    return within(dialog).getByRole('button', {
      name: 'Confirm seat addition',
    });
  }

  await user.click(await enterAmount());
  expect(
    await screen.findByText(
      'Adding those seats would exceed the event capacity limit.',
    ),
  ).toBeTruthy();
  await user.click(await enterAmount());
  expect(
    await screen.findByText('Seats added. 17 seats are available.'),
  ).toBeTruthy();
  expect(within(row).getByRole('cell', { name: '25' })).toBeTruthy();
  expect(within(row).getByRole('cell', { name: '17' })).toBeTruthy();
  expect(within(row).getByRole('cell', { name: '8' })).toBeTruthy();
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith('/add-seats')),
  ).toHaveLength(2);
});

test('keeps an event visible when deletion is blocked and removes it after server confirmation', async () => {
  const pending = deferred<Response>();
  let deletionAttempts = 0;
  let events = [concert];
  const fetch = mockApi((url, options) => {
    if (url.endsWith('/login')) return signedIn();
    if (options.method === 'DELETE') {
      if (deletionAttempts++ === 0)
        return apiError(409, 'EVENT_HAS_ACTIVE_BOOKINGS');
      return pending.promise;
    }
    return Response.json({ events });
  });
  const { user } = renderApp('/admin/events');
  await fillLogin(user, admin.email);
  const row = await screen.findByRole('row', { name: /Midnight Circuit/ });
  const remove = within(row).getByRole('button', { name: 'Delete' });
  await user.click(remove);
  const dialog = screen.getByRole('dialog', { name: 'Delete event?' });
  expect(
    within(dialog).getByText(/Confirmed bookings can prevent deletion/),
  ).toBeTruthy();
  await user.click(within(dialog).getByRole('button', { name: 'Keep event' }));
  expect(deletionAttempts).toBe(0);

  await user.click(remove);
  await user.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  expect(
    await screen.findByText(
      'Confirmed bookings must be cancelled by their owners before this event can be deleted.',
    ),
  ).toBeTruthy();
  expect(within(row).getByText(concert.name)).toBeTruthy();

  await user.click(remove);
  await user.click(screen.getByRole('button', { name: 'Confirm deletion' }));
  expect(within(row).getByText(concert.name)).toBeTruthy();
  events = [];
  pending.resolve(new Response(null, { status: 204 }));
  expect(await screen.findByText('Midnight Circuit was deleted.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.queryByRole('row', { name: /Midnight Circuit/ })).toBeNull(),
  );
  expect(
    fetch.mock.calls
      .filter(([, options]) => options.method === 'DELETE')
      .map(([url]) => url),
  ).toEqual(['/api/events/' + concert.id, '/api/events/' + concert.id]);
});
