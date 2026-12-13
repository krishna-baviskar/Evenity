// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import {
  admin,
  apiError,
  customer,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

test('remembers an internal discovery destination and blocks customer admin navigation', async () => {
  const fetch = mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : Response.json({ events: [] }),
  );
  const { navigate, router, user } = renderApp(
    '/login?returnTo=%2Fevents%3Fcategory%3Dsports',
  );
  await fillLogin(user);
  await screen.findByRole('heading', { name: 'Upcoming events' });
  expect(router.state.location.search).toBe('?category=sports');
  expect(fetch.mock.calls[0]?.[0]).toBe('/api/auth/login');

  await navigate('/admin');
  await screen.findByRole('heading', { name: 'Administrator access required' });
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('heading', { name: 'Welcome back.' });
  await navigate('/admin');
  await screen.findByRole('heading', { name: 'Welcome back.' });
});

test('uses the server administrator role and ignores an external return location', async () => {
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'administrator-token', user: admin })
      : Response.json({ events: [] }),
  );
  const { user, router } = renderApp({
    pathname: '/login',
    state: { returnTo: '//untrusted.example.test/admin' },
  });
  await fillLogin(user, admin.email);
  await screen.findByRole('heading', { name: 'Command centre' });
  expect(router.state.location.pathname).toBe('/admin');
});

test('shows safe login errors for bad credentials and rate limits', async () => {
  let attempt = 0;
  mockApi(() =>
    attempt++ === 0
      ? apiError(401, 'INVALID_CREDENTIALS')
      : Response.json(
          { error: { code: 'RATE_LIMIT_EXCEEDED' } },
          {
            status: 429,
            headers: { 'Retry-After': '20' },
          },
        ),
  );
  const { user } = renderApp('/login');
  const password = screen.getByLabelText('Your password', { exact: true });
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password.getAttribute('type')).toBe('text');
  await fillLogin(user);
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Invalid email or password.',
  );
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  expect(
    await screen.findByText(
      'Too many sign-in attempts. Try again in 20 seconds.',
    ),
  ).toBeTruthy();
});
