// @vitest-environment jsdom
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { expect, test } from 'vitest';

import { confirmation, historyEntry } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import {
  apiError,
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

const bookPath = '/book/' + concert.id;
const signedIn = () =>
  Response.json({ user: customer, token: 'customer-token' });

test('validates quantity, submits once while pending, and reveals the committed price', async () => {
  const pending = deferred<Response>();
  let availability = 12;
  const fetch = mockApi((url) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.endsWith('/book')) return pending.promise;
    if (url.endsWith('/me')) return Response.json({ bookings: [historyEntry] });
    return Response.json({
      events: [{ ...concert, seatsAvailable: availability }],
    });
  });
  const { user } = renderApp(bookPath);
  await fillLogin(user);
  const quantity = await screen.findByLabelText('Ticket quantity');
  expect((quantity as HTMLInputElement).value).toBe('1');
  for (const value of ['0', '1.5', '13']) {
    await user.clear(quantity);
    await user.type(quantity, value);
    await user.click(screen.getByRole('button', { name: 'Review booking' }));
    expect(screen.getByText('Enter a whole number from 1 to 12.')).toBeTruthy();
  }
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith('/book')),
  ).toHaveLength(0);
  await user.clear(quantity);
  await user.type(quantity, '2');
  await user.click(screen.getByRole('button', { name: 'Review booking' }));
  expect(screen.getByText('₹2,500.50')).toBeTruthy();
  const confirm = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Confirm booking',
  });
  const form = confirm.form!;
  act(() => {
    fireEvent.submit(form);
    fireEvent.submit(form);
  });

  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Confirming booking…',
    }).disabled,
  ).toBe(true);
  expect(
    screen.queryByRole('heading', { name: 'Booking confirmed' }),
  ).toBeNull();
  const submissions = fetch.mock.calls.filter(([url]) => url.endsWith('/book'));
  expect(submissions).toHaveLength(1);
  expect(submissions[0]?.[0]).toBe('/api/events/' + concert.id + '/book');
  expect(JSON.parse(String(submissions[0]?.[1].body))).toEqual({ tickets: 2 });
  availability = 10;
  pending.resolve(Response.json(confirmation, { status: 201 }));

  await screen.findByRole('heading', { name: 'Booking confirmed' });
  const ticket = screen.getByRole('article', { name: concert.name });
  expect(within(ticket).getByText('₹2,000.02')).toBeTruthy();
  expect(within(ticket).getByText(confirmation.booking.id)).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: /Explore the venue/i })
      .getAttribute('href'),
  ).toBe('/bookings/' + confirmation.booking.id + '/experience');
  expect(screen.getByText(/price changed/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Confirm booking' })).toBeNull();
  await waitFor(() =>
    expect(
      fetch.mock.calls.filter(([url]) => url === '/api/events').length,
    ).toBeGreaterThan(1),
  );
  await user.click(screen.getByRole('link', { name: 'Discover more events' }));
  expect(await screen.findByText('10 seats available')).toBeTruthy();
});

test('refreshes availability when a competing booking leaves fewer seats', async () => {
  let available = 12;
  mockApi((url) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.endsWith('/book')) {
      available = 1;
      return apiError(409, 'INSUFFICIENT_SEATS');
    }
    return Response.json({
      events: [{ ...concert, seatsAvailable: available }],
    });
  });
  const { user } = renderApp(bookPath);
  await fillLogin(user);
  const quantity = await screen.findByLabelText('Ticket quantity');
  await user.clear(quantity);
  await user.type(quantity, '2');
  await user.click(screen.getByRole('button', { name: 'Review booking' }));
  await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
  expect(
    await screen.findByText(
      'There are fewer seats available. Choose a new quantity.',
    ),
  ).toBeTruthy();
  expect(await screen.findByText('1 seat available')).toBeTruthy();
});

test('checks fresh history without treating a lost confirmation as a failed booking', async () => {
  const fetch = mockApi((url) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.endsWith('/book')) throw new TypeError('response lost');
    if (url.endsWith('/me')) return Response.json({ bookings: [historyEntry] });
    return Response.json({ events: [concert] });
  });
  const { user } = renderApp(bookPath);
  await fillLogin(user);
  await user.clear(await screen.findByLabelText('Ticket quantity'));
  await user.type(screen.getByLabelText('Ticket quantity'), '2');
  await user.click(screen.getByRole('button', { name: 'Review booking' }));
  await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
  await screen.findByRole('heading', { name: 'Booking outcome uncertain' });
  expect(await screen.findByText(/Booking history was refreshed/)).toBeTruthy();
  expect(
    screen.getByRole('link', { name: 'View My Bookings' }).getAttribute('href'),
  ).toBe('/bookings');
  expect(
    screen.queryByRole('heading', { name: 'Booking confirmed' }),
  ).toBeNull();
  expect(screen.queryByRole('button', { name: 'Confirm booking' })).toBeNull();
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith('/book')),
  ).toHaveLength(1);
  expect(fetch.mock.calls.filter(([url]) => url.endsWith('/me'))).toHaveLength(
    1,
  );
});
