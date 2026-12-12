// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { customer, fillLogin, mockApi, renderApp } from './render-app.tsx';

test('lets visitors understand the booking journey and enter a chosen category after sign-in', async () => {
  const fetch = mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ user: customer, token: 'customer-token' })
      : Response.json({ events: [] }),
  );
  const { user, router } = renderApp();
  expect(
    screen.getByRole('heading', {
      level: 1,
      name: /just book it.*experience it/i,
    }),
  ).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Discover events' })).toBeTruthy();
  expect(
    screen.getByRole('heading', { name: 'How booking works' }),
  ).toBeTruthy();
  expect(screen.getByText('Availability checked at confirmation')).toBeTruthy();
  expect(
    within(screen.getByRole('contentinfo')).getByText('Go Beyond. Go Live.'),
  ).toBeTruthy();
  await user.click(screen.getByRole('link', { name: 'Concerts' }));
  await screen.findByRole('heading', { name: 'Welcome back.' });
  expect(fetch).not.toHaveBeenCalled();
  await fillLogin(user);
  expect(router.state.location.search).toBe('?category=concert');
  await waitFor(() =>
    expect(fetch.mock.calls.map(([url]) => url)).toContain(
      '/api/events/search?category=concert',
    ),
  );
  const navigation = within(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  );
  expect(navigation.getByRole('link', { name: 'My Bookings' })).toBeTruthy();
  expect(navigation.queryByLabelText('Experience settings')).toBeNull();
  expect(navigation.queryByLabelText('Experience mode')).toBeNull();
});
