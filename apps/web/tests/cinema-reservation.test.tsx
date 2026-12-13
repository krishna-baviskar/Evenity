// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, test, vi } from 'vitest';

import { App } from '../src/App.tsx';
import { confirmation } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import { customer, fillLogin, mockApi } from './render-app.tsx';

vi.mock('@react-three/fiber', async (original) => ({
  ...(await original<typeof import('@react-three/fiber')>()),
  Canvas: () => <canvas aria-label="Rendered auditorium" />,
}));

test.each([true, false])(
  'keeps the cinema mounted through assigned-seat review and the server-confirmed receipt (mode included %s)',
  async (includeMode) => {
    const event = {
      ...concert,
      category: 'cinema',
      venue: 'Arc Cinema',
      bookingMode: 'ASSIGNED_SEATING',
    };
    const fetch = mockApi((url) => {
      if (url.endsWith('/login'))
        return Response.json({ user: customer, token: 'customer-token' });
      if (url.endsWith('/seats'))
        return Response.json({
          eventId: event.id,
          bookingMode: event.bookingMode,
          venueLayout: {
            venueType: 'cinema',
            blocks: [
              {
                id: 'centre',
                label: 'Centre',
                rowLabels: ['Q'],
                seatsPerRow: 2,
                seatClass: 'prime',
              },
            ],
          },
          seats: [1, 2].map((number) => ({
            seatId: 'Q' + number,
            rowLabel: 'Q',
            blockId: 'centre',
            seatClass: 'prime',
            seatNumber: number,
            available: number === 2,
          })),
        });
      if (url.endsWith('/book'))
        return Response.json(
          {
            event,
            booking: {
              ...confirmation.booking,
              tickets: 1,
              seatIds: ['Q2'],
              totalPriceMinor: String(event.ticketPriceMinor),
            },
          },
          { status: 201 },
        );
      return Response.json({
        events: [includeMode ? event : { ...event, bookingMode: undefined }],
      });
    });
    const router = createMemoryRouter(
      [{ path: '*', element: <App webglSupportedOverride /> }],
      { initialEntries: ['/book/' + event.id] },
    );
    const user = userEvent.setup();
    render(<RouterProvider router={router} />);
    await fillLogin(user);
    const hall = await screen.findByRole('region', {
      name: 'Cinema auditorium',
    });
    await user.click(screen.getByRole('button', { name: /^Profile/ }));
    const profile = within(screen.getByRole('region', { name: 'Profile' }));
    expect(profile.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(
      profile.queryByRole('radiogroup', { name: 'Experience mode' }),
    ).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('radio', { name: 'Availability' }));
    const picker = within(
      await screen.findByRole('group', { name: 'Seat availability' }),
    );
    expect(
      picker
        .getByRole('button', { name: /Q1.*unavailable/i })
        .hasAttribute('disabled'),
    ).toBe(true);
    const seat = picker.getByRole('button', { name: /Q2.*available/i });
    await user.click(seat);
    expect(seat.getAttribute('aria-pressed')).toBe('true');
    await user.click(seat);
    expect(seat.getAttribute('aria-pressed')).toBe('false');
    await user.click(screen.getByRole('button', { name: 'Seat list' }));
    const list = await screen.findByRole('dialog', { name: 'Seat list' });
    expect(
      within(list)
        .getByRole('button', { name: /Q1.*unavailable/i })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    await user.click(
      within(list).getByRole('button', { name: /Q2.*available/i }),
    );
    await user.click(within(list).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Book 1 seat' }));
    const review = await screen.findByRole('dialog', {
      name: 'Review your booking',
    });
    expect(review.textContent).toContain('Q2');
    await user.click(
      within(review).getByRole('button', { name: 'Confirm booking' }),
    );
    const receipt = await screen.findByRole('dialog', {
      name: 'Booking confirmed',
    });
    expect(receipt.textContent).toContain(confirmation.booking.id);
    expect(
      screen.getByRole('region', { name: 'Cinema auditorium', hidden: true }),
    ).toBe(hall);
    const writes = fetch.mock.calls.filter(([url]) => url.endsWith('/book'));
    expect(writes).toHaveLength(1);
    expect(JSON.parse(String(writes[0]?.[1].body))).toEqual({
      tickets: 1,
      seatIds: ['Q2'],
    });
  },
);

test('shows ticket availability for general admission without promising numbered seats', async () => {
  const event = { ...concert, category: 'cinema', venue: 'Arc Cinema' };
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ user: customer, token: 'customer-token' });
    if (url.endsWith('/seats'))
      return Response.json({
        eventId: event.id,
        bookingMode: 'GENERAL_ADMISSION',
        seats: [],
      });
    return Response.json({ events: [event] });
  });
  const router = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride /> }],
    { initialEntries: ['/book/' + event.id] },
  );
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  await fillLogin(user);
  await user.click(await screen.findByRole('radio', { name: 'Availability' }));
  expect(
    screen.getByText(event.seatsAvailable + ' tickets available'),
  ).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: 'Increase ticket quantity' }),
  );
  expect(screen.getByRole('button', { name: 'Book 2 tickets' })).toBeTruthy();
});
