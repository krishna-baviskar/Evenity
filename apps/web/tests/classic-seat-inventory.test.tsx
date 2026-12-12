// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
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

test('Classic assigned seating waits for real inventory and recovers after a failed seat-map request', async () => {
  const event = {
    ...concert,
    category: 'cinema',
    bookingMode: 'ASSIGNED_SEATING',
  };
  const first = deferred<Response>();
  let restored = false;
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ user: customer, token: 'test-token' });
    if (url.endsWith('/seats')) {
      if (!restored) return first.promise.then((failure) => failure.clone());
      return Response.json({
        eventId: event.id,
        bookingMode: event.bookingMode,
        venueLayout: {
          venueType: 'cinema',
          blocks: [
            {
              id: 'rear',
              label: 'Rear',
              rowLabels: ['Z'],
              seatsPerRow: 1,
              seatClass: 'prime',
            },
          ],
        },
        seats: [
          {
            seatId: 'Z1',
            rowLabel: 'Z',
            blockId: 'rear',
            seatNumber: 1,
            seatClass: 'prime',
            available: true,
          },
        ],
      });
    }
    return Response.json({ events: [event] });
  });
  const { user } = renderApp('/events/' + event.id);
  await fillLogin(user);
  await screen.findByRole('heading', { name: event.name });
  const seats = () =>
    screen.queryByRole('region', { name: 'Accessible venue positions' });
  expect(Boolean(seats())).toBe(false);
  expect(
    screen
      .getByRole('button', { name: 'Review booking' })
      .hasAttribute('disabled'),
  ).toBe(true);
  await act(async () => first.resolve(apiError(503, 'UNAVAILABLE')));
  await screen.findByText('We could not load the seat map.');
  expect(Boolean(seats())).toBe(false);
  expect(
    screen
      .getByRole('button', { name: 'Review booking' })
      .hasAttribute('disabled'),
  ).toBe(true);
  restored = true;
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  await user.click(await screen.findByRole('button', { name: /^Seat Z1,/ }));
  await user.click(screen.getByRole('button', { name: 'Review booking' }));
  expect(
    await screen.findByRole('heading', { name: 'Review your booking' }),
  ).toBeTruthy();
  expect(screen.getByText(/1 ticket · Seats Z1/)).toBeTruthy();
});
