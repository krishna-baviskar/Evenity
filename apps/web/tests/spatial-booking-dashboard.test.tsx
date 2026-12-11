// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';

import { App } from '../src/App.tsx';
import { confirmation } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import { customer, fillLogin, mockApi } from './render-app.tsx';

// Mock Canvas in jsdom when testing WebGL-enabled mode UI wiring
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

const cinemaEvent = {
  ...concert,
  id: '9e9445b7-0991-445e-969f-6b19a2127700',
  eventCode: 'IMAX-701',
  name: 'Horizon Storm Premiere',
  venue: 'Obsidian IMAX Hall, Mumbai',
  category: 'cinema',
  ticketPriceMinor: 45000,
  seatsAvailable: 40,
  totalCapacity: 192,
};

test('renders the 3D immersive landing headline and preview portals when WebGL is available, and switches cleanly to Classic mode', async () => {
  mockApi(() => Response.json({ events: [] }));
  const router = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride={true} /> }],
    { initialEntries: ['/'] },
  );
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);

  expect(
    await screen.findByRole('heading', {
      level: 1,
      name: /Some moments can't be watched.*They have to be lived/i,
    }),
  ).toBeTruthy();
  expect(
    await screen.findByTestId('r3f-webgl-canvas', undefined, { timeout: 4000 }),
  ).toBeTruthy();
  expect(screen.getByRole('link', { name: /Explore Events/i })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign In' })).toBeTruthy();
  expect(screen.getByText(/Preview layout/i)).toBeTruthy();

  await user.click(screen.getByRole('radio', { name: /Classic/i }));
  expect(screen.queryByTestId('r3f-webgl-canvas')).toBeNull();
  expect(
    screen.getByRole('heading', {
      level: 1,
      name: /just book it.*experience it/i,
    }),
  ).toBeTruthy();
});

test('connects the interactive venue dashboard, view quality engine and Smart Seat Finder to authoritative general-admission booking', async () => {
  const fetch = mockApi((url) => {
    if (url.endsWith('/login')) {
      return Response.json({ user: customer, token: 'customer-token' });
    }
    if (url.endsWith('/book')) {
      return Response.json(
        {
          ...confirmation,
          booking: {
            ...confirmation.booking,
            eventId: cinemaEvent.id,
            tickets: 2,
            unitPriceMinor: 45000,
            totalPriceMinor: '90000',
          },
          event: {
            name: cinemaEvent.name,
            venue: cinemaEvent.venue,
            dateTime: cinemaEvent.dateTime,
          },
        },
        { status: 201 },
      );
    }
    return Response.json({ events: [cinemaEvent] });
  });

  const router = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride={false} /> }],
    { initialEntries: ['/book/' + cinemaEvent.id] },
  );
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);

  await fillLogin(user);
  expect(
    await screen.findByRole('heading', { name: cinemaEvent.name }),
  ).toBeTruthy();

  // Honest general-admission preview notice
  expect(
    screen.getByText(/does not guarantee a specific assigned seat/i),
  ).toBeTruthy();

  // Update ticket quantity to 2 and use Smart Seat Finder
  const qtyInput = screen.getByLabelText('Ticket quantity');
  await user.clear(qtyInput);
  await user.type(qtyInput, '2');

  await user.click(screen.getByRole('button', { name: /Recommend 2 seats/i }));
  expect(screen.getByText(/adjacent available seats/i)).toBeTruthy();

  // Toggle View quality heatmap
  await user.click(screen.getByRole('radio', { name: /View quality/i }));
  expect(screen.getByText(/Excellent \(82–100\)/i)).toBeTruthy();

  // Complete real authoritative booking
  await user.click(screen.getByRole('button', { name: 'Review booking' }));
  expect(screen.getByText('₹900.00')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Confirm booking' }));

  await screen.findByRole('heading', { name: 'Booking confirmed' });
  const bookCalls = fetch.mock.calls.filter(([url]) => url.endsWith('/book'));
  expect(bookCalls).toHaveLength(1);
  expect(JSON.parse(String(bookCalls[0]?.[1].body))).toEqual({ tickets: 2 });
});
