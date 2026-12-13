// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { concert } from './event-fixtures.ts';
import { customer, fillLogin, mockApi, renderApp } from './render-app.tsx';

test('keeps the same three destinations across discovery, checkout and the wallet', async () => {
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ user: customer, token: 'customer-token' });
    if (url.endsWith('/bookings/me')) return Response.json({ bookings: [] });
    return Response.json({ events: [concert] });
  });
  const { user, router } = renderApp('/events');
  await fillLogin(user);
  await screen.findByRole('heading', { name: 'Upcoming events' });
  const bar = screen.getByRole('navigation', { name: 'Main navigation' });
  const tab = (name: string) => within(bar).getByRole('link', { name });
  function active(name: string) {
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBe(
      bar,
    );
    expect(bar.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(tab(name).getAttribute('aria-current')).toBe('page');
  }
  active('Events');
  await user.click(tab('Booking'));
  await screen.findByRole('heading', { name: 'Choose an event' });
  active('Booking');
  await user.click(
    await screen.findByRole('link', {
      name: 'Book tickets for ' + concert.name,
    }),
  );
  await screen.findByRole('heading', { name: concert.name });
  active('Booking');
  const checkout = router.state.location.pathname;
  await user.click(tab('My Bookings'));
  await screen.findByRole('heading', { name: 'My Bookings' });
  active('My Bookings');
  expect(tab('Booking').getAttribute('href')).toBe(checkout);
  await user.click(tab('Booking'));
  await screen.findByRole('heading', { name: concert.name });
  active('Booking');
  await user.click(screen.getByRole('button', { name: 'Search events' }));
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Search experiences' }),
    ),
  );
  active('Booking');
  await user.click(screen.getByRole('button', { name: 'Close search' }));
  expect(screen.getByRole('button', { name: 'Appearance' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Profile' }));
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Profile' }),
  );
});

test('opens the city chooser from the navbar and finds Mumbai by its alias', async () => {
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ user: customer, token: 'customer-token' })
      : Response.json({ events: [concert] }),
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  const header = (
    await screen.findByRole('navigation', { name: 'Main navigation' })
  ).closest('header')!;
  await user.click(
    within(header).getByRole('button', { name: /select city/i }),
  );
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByRole('searchbox'), 'Bombay');
  await user.click(within(dialog).getByRole('button', { name: 'Mumbai' }));
  expect(within(header).getByRole('button', { name: /Mumbai/ })).toBeTruthy();
});
