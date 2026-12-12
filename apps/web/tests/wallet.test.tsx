// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { historyEntry } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import {
  apiError,
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

const signedIn = () =>
  Response.json({ user: customer, token: 'customer-token' });
const cancelled = {
  ...historyEntry,
  status: 'CANCELLED' as const,
  cancelledAt: '2026-12-11T13:10:00.000Z',
};

test('lists historical and cancelled tickets, then refreshes after an eligible cancellation', async () => {
  const pending = deferred<Response>();
  let personal = historyEntry;
  let availability = 10;
  const fetch = mockApi((url) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.endsWith('/cancel')) return pending.promise;
    if (url.endsWith('/me'))
      return Response.json({
        bookings: [
          personal,
          {
            ...historyEntry,
            id: 'd04a2c08-370c-4cf5-a90f-dd0dae6323ed',
            event: {
              ...historyEntry.event,
              name: 'Earlier Concert',
              dateTime: '2000-01-01T00:00:00.000Z',
            },
          },
          {
            ...cancelled,
            id: '98a08ef3-06e9-4f96-a809-38207ea4621d',
            event: { ...historyEntry.event, name: 'Cancelled show' },
          },
        ],
      });
    return Response.json({
      events: [{ ...concert, seatsAvailable: availability }],
    });
  });
  const { user } = renderApp('/bookings');
  await fillLogin(user);
  const ticket = await screen.findByRole('article', { name: concert.name });
  expect(within(ticket).getByText('Confirmed')).toBeTruthy();
  expect(within(ticket).getByText('₹2,000.02')).toBeTruthy();
  expect(
    within(
      screen.getByRole('article', { name: 'Earlier Concert' }),
    ).queryByRole('button'),
  ).toBeNull();
  expect(
    within(screen.getByRole('article', { name: 'Cancelled show' })).getByText(
      'Cancelled',
    ),
  ).toBeTruthy();

  const cancel = within(ticket).getByRole('button', { name: 'Cancel booking' });
  await user.click(cancel);
  const dialog = screen.getByRole('dialog', { name: 'Cancel booking?' });
  expect(within(dialog).getByText(historyEntry.id)).toBeTruthy();
  expect(
    within(dialog).getByText(/seats will return to availability/),
  ).toBeTruthy();
  const keep = within(dialog).getByRole('button', { name: 'Keep booking' });
  expect(document.activeElement).toBe(keep);
  await user.click(keep);
  expect(document.activeElement).toBe(cancel);
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith('/cancel')),
  ).toHaveLength(0);

  await user.click(cancel);
  const confirm = screen.getByRole('button', { name: 'Confirm cancellation' });
  await user.dblClick(confirm);
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith('/cancel')),
  ).toHaveLength(1);
  personal = cancelled;
  availability = 12;
  const { event, ...booking } = cancelled;
  pending.resolve(Response.json({ booking, event }));
  expect(
    await screen.findByText(
      'Booking cancelled. The seats are available again.',
    ),
  ).toBeTruthy();
  expect(within(ticket).getByText('Cancelled')).toBeTruthy();
  expect(within(ticket).getByText('₹2,000.02')).toBeTruthy();
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([url]) => url.endsWith('/me')).length,
    ).toBeGreaterThan(1),
  );
  await user.click(screen.getByRole('link', { name: 'Events' }));
  expect(await screen.findByText('12 seats available')).toBeTruthy();
});

test('reconciles a cancellation conflict and a lost cancellation response from fresh history', async () => {
  for (const lost of [false, true]) {
    let current = historyEntry;
    mockApi((url) => {
      if (url.endsWith('/login')) return signedIn();
      if (url.endsWith('/cancel')) {
        current = cancelled;
        if (lost) throw new TypeError('connection closed');
        return apiError(409, 'BOOKING_ALREADY_CANCELLED');
      }
      return Response.json({ bookings: [current] });
    });

    const { user, unmount } = renderApp('/bookings');
    await fillLogin(user);
    await user.click(
      await screen.findByRole('button', { name: 'Cancel booking' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Confirm cancellation' }),
    );
    expect(
      await screen.findByText(
        lost
          ? 'The refreshed wallet shows this booking is cancelled.'
          : 'This booking was already cancelled.',
      ),
    ).toBeTruthy();
    expect(await screen.findByText('Cancelled', { exact: true })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull();
    unmount();
  }
});

test('discards one account’s wallet when a different account signs in', async () => {
  const other = {
    ...customer,
    id: 'cfed609f-4f1a-4429-83c8-e120f0a805b4',
    email: 'second@example.test',
    name: 'Second Customer',
  };
  mockApi((url, options) => {
    if (url.endsWith('/login')) {
      const { email } = JSON.parse(String(options.body));
      return Response.json(
        email === other.email
          ? { user: other, token: 'other-token' }
          : { user: customer, token: 'customer-token' },
      );
    }
    if (url.endsWith('/me')) {
      const firstAccount =
        new Headers(options.headers).get('Authorization') ===
        'Bearer customer-token';
      return Response.json({ bookings: firstAccount ? [historyEntry] : [] });
    }
    return Response.json({ events: [] });
  });

  const { user, navigate } = renderApp('/bookings');
  await fillLogin(user);
  await screen.findByText(historyEntry.id);
  await user.click(screen.getByRole('button', { name: 'Profile' }));
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(screen.queryByText(historyEntry.id)).toBeNull();
  await navigate('/bookings');
  await fillLogin(user, other.email);
  expect(await screen.findByText('No bookings yet')).toBeTruthy();
  expect(screen.queryByText(historyEntry.id)).toBeNull();
});
