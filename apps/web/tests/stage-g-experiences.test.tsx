// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';

import { App } from '../src/App.tsx';
import { confirmation, historyEntry } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import {
  admin,
  apiError,
  customer,
  fillLogin,
  mockApi,
} from './render-app.tsx';

vi.mock('@react-three/fiber', async () => {
  const actual =
    await vi.importActual<typeof import('@react-three/fiber')>(
      '@react-three/fiber',
    );
  return {
    ...actual,
    Canvas: () => (
      <div data-testid="r3f-webgl-canvas">Real-time Three.js Canvas</div>
    ),
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const assignedCinemaEvent = {
  ...concert,
  id: '4e6a77e1-3b7e-4b3b-8e2b-74082390b111',
  eventCode: 'PRIME-3D',
  name: 'Solstice Horizon IMAX',
  venue: 'Obsidian IMAX Hall',
  category: 'cinema',
  ticketPriceMinor: 50000,
  seatsAvailable: 8,
  totalCapacity: 8,
  bookingMode: 'ASSIGNED_SEATING' as const,
};

test(
  'opens the same booked-seat auditorium from the confirmed 3D ticket and My Bookings',
  { timeout: 15_000 },
  async () => {
    const bookedSeatIds = ['G4', 'G5'];
    let confirmed = false;
    mockApi((url) => {
      if (url.endsWith('/login')) {
        return Response.json({ user: customer, token: 'customer-token' });
      }
      if (url.endsWith('/seats')) {
        return Response.json({
          eventId: assignedCinemaEvent.id,
          bookingMode: 'ASSIGNED_SEATING',
          venueLayout: {
            bookingMode: 'ASSIGNED_SEATING',
            venueType: 'cinema',
            blocks: [
              {
                id: 'centre',
                label: 'Centre Orchestra',
                rowLabels: ['G'],
                seatsPerRow: 8,
                seatClass: 'prime',
              },
            ],
          },
          seats: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'].map(
            (seatId, index) => ({
              seatId,
              blockId: 'centre',
              rowLabel: 'G',
              seatNumber: index + 1,
              seatClass: 'prime',
              available: !confirmed || !bookedSeatIds.includes(seatId),
            }),
          ),
        });
      }
      if (url.endsWith('/book')) {
        confirmed = true;
        return Response.json(
          {
            booking: {
              ...confirmation.booking,
              eventId: assignedCinemaEvent.id,
              tickets: 2,
              unitPriceMinor: 50000,
              totalPriceMinor: '100000',
              seatIds: bookedSeatIds,
            },
            event: {
              name: assignedCinemaEvent.name,
              venue: assignedCinemaEvent.venue,
              dateTime: assignedCinemaEvent.dateTime,
            },
          },
          { status: 201 },
        );
      }
      if (url.endsWith('/me')) {
        return Response.json({
          bookings: [
            {
              ...historyEntry,
              eventId: assignedCinemaEvent.id,
              tickets: 2,
              seatIds: bookedSeatIds,
              event: {
                eventCode: assignedCinemaEvent.eventCode,
                name: assignedCinemaEvent.name,
                venue: assignedCinemaEvent.venue,
                category: 'cinema',
                dateTime: assignedCinemaEvent.dateTime,
              },
            },
          ],
        });
      }
      return Response.json({ events: [assignedCinemaEvent] });
    });

    const router = createMemoryRouter(
      [{ path: '*', element: <App webglSupportedOverride={true} /> }],
      { initialEntries: ['/book/' + assignedCinemaEvent.id] },
    );
    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    // 3D architectural portal entrance appears on Sign in
    expect(
      await screen.findByTestId('auth-entrance-portal', undefined, {
        timeout: 4000,
      }),
    ).toBeTruthy();
    await fillLogin(user);

    await screen.findByRole('heading', { name: assignedCinemaEvent.name });
    const qty = screen.getByLabelText('Ticket quantity');
    await waitFor(() => expect(qty.hasAttribute('disabled')).toBe(false));
    await user.clear(qty);
    await user.type(qty, '2');

    // Use Smart Seat Finder to pick 2 contiguous assigned seats
    await user.click(screen.getByRole('button', { name: 'Best seats for me' }));
    await user.click(
      screen.getByRole('button', { name: /Recommend 2 seats/i }),
    );
    await user.click(screen.getByRole('button', { name: 'Book 2 seats' }));
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));

    // Confirmed screen displays 3D ticket pass AND post-booking 3D live seat experience
    await screen.findByRole('heading', { name: 'Booking confirmed' });
    expect(screen.getByText('G4, G5')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'View ticket' }));
    expect(screen.getByTestId('post-booking-3d-showcase')).toBeTruthy();

    const path = '/bookings/' + confirmation.booking.id + '/experience';
    const experience = screen.getByRole('link', {
      name: /Experience from your booked seat/i,
    });
    expect(experience.getAttribute('href')).toBe(path);
    await user.click(experience);
    expect(router.state.location.pathname).toBe(path);
    await screen.findByRole('region', { name: 'Cinema auditorium' });
    const seats = screen.getByRole<HTMLSelectElement>('combobox', {
      name: 'Booked seat',
    });
    expect(Array.from(seats.options, (option) => option.value)).toEqual(
      bookedSeatIds,
    );
    expect(seats.value).toBe('G4');
    await user.selectOptions(seats, 'G5');
    expect(screen.getByRole('meter', { name: 'Sightline' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Your ticket' })).toBeNull();
    await user.click(screen.getByRole('link', { name: 'My Bookings' }));
    await screen.findByRole('heading', { name: 'My Bookings' });
    expect(
      (
        await screen.findByRole('link', { name: 'Experience in 3D' })
      ).getAttribute('href'),
    ).toBe(path);
  },
);

test('allows administrators to configure 3D venue layouts and blocks layout mutations when confirmed bookings exist', async () => {
  let blockMutation = true;
  const fetch = mockApi((url, options) => {
    if (url.endsWith('/login')) {
      return Response.json({ user: admin, token: 'admin-token' });
    }
    if (url.endsWith('/venue') && options.method === 'PUT') {
      if (blockMutation) {
        return apiError(409, 'EVENT_HAS_ACTIVE_BOOKINGS');
      }
      return Response.json({
        venue: {
          eventId: concert.id,
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'theatre',
          totalSeats: 24,
          availableSeats: 24,
        },
      });
    }
    if (options.method === 'PUT') {
      return Response.json({ event: concert });
    }
    return Response.json({ events: [concert] });
  });

  const router = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride={false} /> }],
    { initialEntries: ['/admin/events/' + concert.id + '/edit'] },
  );
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);

  await fillLogin(user, admin.email);
  await screen.findByRole('heading', { name: 'Edit event' });

  await user.click(
    screen.getByRole('button', { name: /Open 3D Venue Builder/i }),
  );
  await user.selectOptions(
    screen.getByLabelText('Venue architecture type'),
    'theatre',
  );
  await user.selectOptions(
    screen.getByLabelText('Seating reservation mode'),
    'ASSIGNED_SEATING',
  );

  await user.click(
    screen.getByRole('button', { name: /Save venue configuration/i }),
  );
  expect(
    await screen.findByText(
      /Confirmed bookings exist for this event\. Cancel active bookings before changing the assigned-seat layout/i,
    ),
  ).toBeTruthy();

  blockMutation = false;
  await user.click(
    screen.getByRole('button', { name: /Save venue configuration/i }),
  );
  expect(await screen.findByText(/Venue configuration saved/i)).toBeTruthy();

  const venueWrites = fetch.mock.calls.filter(([url]) =>
    url.endsWith('/venue'),
  );
  expect(venueWrites).toHaveLength(2);
});
