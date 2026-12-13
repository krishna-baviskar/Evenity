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
  expect(
    (
      await screen.findAllByRole(
        'link',
        { name: 'Explore Events' },
        { timeout: 5000 },
      )
    ).length,
  ).toBeGreaterThan(0);
  expect(
    screen.getByRole('heading', { name: /Everything you need to go live/i }),
  ).toBeTruthy();
  expect(
    screen.getByRole('heading', {
      name: /Beautiful experiences.*Reliable foundations/i,
    }),
  ).toBeTruthy();
  expect(
    within(screen.getByRole('contentinfo')).getByText('Go Beyond. Go Live.'),
  ).toBeTruthy();
  const landingFooter = within(screen.getByRole('contentinfo'));
  expect(
    landingFooter.getByText(
      /This product uses the TMDB API but is not endorsed or certified by TMDB\./i,
    ),
  ).toBeTruthy();
  expect(landingFooter.getByText(/simulated/i)).toBeTruthy();
  expect(
    landingFooter.getByRole('img', { name: 'TMDB' }).getAttribute('src'),
  ).toBe('/attribution/tmdb-logo.svg');
  await user.click(screen.getByRole('link', { name: /^Concerts\b/i }));
  expect(router.state.location.pathname).toBe('/events');
  expect(router.state.location.search).toBe('?category=concert');
  await waitFor(() =>
    expect(fetch.mock.calls.map(([url]) => url)).toContain(
      '/api/public/events/search?category=concert',
    ),
  );
  await user.click(
    within(screen.getByTestId('guest-auth-controls')).getByRole('link', {
      name: 'Sign in',
    }),
  );
  await screen.findByRole('heading', { name: 'Welcome back.' });
  await fillLogin(user);
  expect(router.state.location.search).toBe('?category=concert');
  await waitFor(() =>
    expect(fetch.mock.calls.map(([url]) => url)).toContain(
      '/api/events/search?category=concert',
    ),
  );
  const appFooter = within(screen.getByRole('contentinfo'));
  expect(
    appFooter.getByText(
      /This product uses the TMDB API but is not endorsed or certified by TMDB\./i,
    ),
  ).toBeTruthy();
  expect(appFooter.getByRole('img', { name: 'TMDB' }).getAttribute('src')).toBe(
    '/attribution/tmdb-logo.svg',
  );
  const navigation = within(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  );
  expect(navigation.getByRole('link', { name: 'My Bookings' })).toBeTruthy();
  expect(navigation.queryByLabelText('Experience settings')).toBeNull();
  expect(navigation.queryByLabelText('Experience mode')).toBeNull();
});
