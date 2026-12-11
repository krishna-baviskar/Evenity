// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { historyEntry } from './booking-fixtures.ts';
import {
  apiError,
  customer,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

vi.mock('../src/events/EventsPage.tsx', () => ({
  default: function BrokenDiscovery() {
    throw new Error('Private diagnostic from a failed route.');
  },
}));

afterEach(() => vi.restoreAllMocks());

test('keeps navigation available and offers safe recovery when a route fails to render', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockApi(() => Response.json({ user: customer, token: 'customer-token' }));
  const { user } = renderApp('/events');
  await fillLogin(user);
  await screen.findByRole('heading', { name: 'We could not open this page' });
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeTruthy();
  expect(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  ).toBeTruthy();
  expect(screen.queryByText(/Private diagnostic/)).toBeNull();
});

test('shows safe error feedback for an unexpected cancellation code', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ user: customer, token: 'customer-token' });
    if (url.endsWith('/cancel')) return apiError(409, '__proto__');
    return Response.json({ bookings: [historyEntry] });
  });
  const { user } = renderApp('/bookings');
  await fillLogin(user);
  await user.click(
    await screen.findByRole('button', { name: 'Cancel booking' }),
  );
  await user.click(
    screen.getByRole('button', { name: 'Confirm cancellation' }),
  );
  expect(
    await screen.findByText(
      'Cancellation was rejected. Refresh your wallet and try again.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('Untrusted service detail.')).toBeNull();
});
