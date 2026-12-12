// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, test, vi } from 'vitest';

import { App } from '../src/App.tsx';
import { confirmation } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import { admin, customer, fillLogin, mockApi } from './render-app.tsx';

vi.mock('@react-three/fiber', async (original) => ({
  ...(await original<typeof import('@react-three/fiber')>()),
  Canvas: () => <canvas aria-label="Rendered 3D scene" />,
}));

const cinemaEvent = {
  ...concert,
  category: 'cinema' as const,
  venue: 'Evenity Obsidian Cinema',
  city: 'Mumbai',
  bookingMode: 'ASSIGNED_SEATING' as const,
  seatsAvailable: 4,
  totalCapacity: 4,
};

const seatMapPayload = {
  eventId: cinemaEvent.id,
  bookingMode: 'ASSIGNED_SEATING' as const,
  venueLayout: {
    venueType: 'cinema',
    blocks: [
      {
        id: 'centre',
        label: 'Centre',
        rowLabels: ['A', 'D'],
        seatsPerRow: 2,
        seatClass: 'prime',
      },
    ],
  },
  seats: [
    {
      seatId: 'A1',
      rowLabel: 'A',
      blockId: 'centre',
      seatClass: 'prime',
      seatNumber: 1,
      available: true,
    },
    {
      seatId: 'A2',
      rowLabel: 'A',
      blockId: 'centre',
      seatClass: 'prime',
      seatNumber: 2,
      available: true,
    },
    {
      seatId: 'D1',
      rowLabel: 'D',
      blockId: 'centre',
      seatClass: 'prime',
      seatNumber: 1,
      available: true,
    },
    {
      seatId: 'D2',
      rowLabel: 'D',
      blockId: 'centre',
      seatClass: 'prime',
      seatNumber: 2,
      available: true,
    },
  ],
};

test('exposes interactive 3D stages across discovery, wallet and Command Centre plus rendering mode controls', async () => {
  mockApi((url) => {
    if (url.endsWith('/login')) {
      return Response.json({ user: customer, token: 'customer-token' });
    }
    if (url.endsWith('/seats')) {
      return Response.json(seatMapPayload);
    }
    if (url.endsWith('/bookings/me')) {
      return Response.json({
        bookings: [
          {
            ...confirmation.booking,
            eventId: cinemaEvent.id,
            tickets: 1,
            seatIds: ['D1'],
            cancelledAt: null,
            event: {
              eventCode: cinemaEvent.eventCode,
              name: cinemaEvent.name,
              venue: cinemaEvent.venue,
              category: cinemaEvent.category,
              dateTime: cinemaEvent.dateTime,
            },
          },
        ],
      });
    }
    return Response.json({ events: [cinemaEvent] });
  });

  const router = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride /> }],
    { initialEntries: ['/events'] },
  );
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  await fillLogin(user);

  // Featured hero on /events exposes an inline interactive 3D stage toggle
  const featured = await screen.findByRole('region', {
    name: 'Featured events',
  });
  await user.click(
    within(featured).getByRole('button', { name: /Interactive 3D stage/i }),
  );
  expect(
    await within(featured).findByLabelText(
      'Rendered 3D scene',
      {},
      { timeout: 4000 },
    ),
  ).toBeTruthy();

  // Appearance menu lets users switch between Cinematic, Performance and Classic modes
  await user.click(screen.getByRole('button', { name: 'Appearance' }));
  const appearance = screen.getByRole('region', { name: 'Appearance' });
  expect(
    within(appearance).getByRole('button', { name: /Performance/i }),
  ).toBeTruthy();
  expect(
    within(appearance).getByRole('button', { name: /Classic/i }),
  ).toBeTruthy();
  await user.keyboard('{Escape}');

  // Wallet page (/bookings) renders an inline 3D ticket pass showcase for the selected ticket
  const nav = screen.getByRole('navigation', { name: 'Main navigation' });
  await user.click(within(nav).getByRole('link', { name: 'My Bookings' }));
  const walletStage = await screen.findByRole('region', {
    name: 'Interactive 3D ticket pass',
  });
  expect(
    await within(walletStage).findByLabelText(
      'Rendered 3D scene',
      {},
      { timeout: 4000 },
    ),
  ).toBeTruthy();
});

test('compares two actual seat viewpoints with geometric estimates and enables live 3D stage inside Command Centre', async () => {
  let currentUser: typeof customer | typeof admin = customer;
  mockApi((url) => {
    if (url.endsWith('/login')) {
      return Response.json({
        user: currentUser,
        token: currentUser.role === 'ADMIN' ? 'admin-token' : 'customer-token',
      });
    }
    if (url.endsWith('/seats')) {
      return Response.json(seatMapPayload);
    }
    return Response.json({ events: [cinemaEvent] });
  });

  const router = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride /> }],
    { initialEntries: ['/book/' + cinemaEvent.id] },
  );
  const user = userEvent.setup();
  const { unmount } = render(<RouterProvider router={router} />);
  await fillLogin(user);

  await screen.findByRole('region', { name: 'Cinema auditorium' });
  await user.click(screen.getByRole('button', { name: 'Compare seats' }));
  const compareDialog = await screen.findByRole('dialog', {
    name: 'Compare seat viewpoints',
  });
  await user.selectOptions(
    within(compareDialog).getByLabelText('First seat'),
    'A1',
  );
  await user.selectOptions(
    within(compareDialog).getByLabelText('Second seat'),
    'D2',
  );
  expect(compareDialog.textContent).toContain('A1');
  expect(compareDialog.textContent).toContain('D2');
  expect(compareDialog.textContent).toMatch(/Overall view score/i);
  expect(compareDialog.textContent).toMatch(/Distance/i);
  expect(compareDialog.textContent).toMatch(/Horizontal alignment/i);
  expect(compareDialog.textContent).toMatch(/Sightline/i);
  await user.click(
    within(compareDialog).getByRole('button', { name: 'Close' }),
  );
  unmount();

  // Administrator Command Centre also offers an inline live 3D stage toggle
  currentUser = admin;
  const adminRouter = createMemoryRouter(
    [{ path: '*', element: <App webglSupportedOverride /> }],
    { initialEntries: ['/admin'] },
  );
  render(<RouterProvider router={adminRouter} />);
  await fillLogin(user, admin.email);
  const toggle3d = await screen.findByRole('button', {
    name: /Live 3D hall/i,
  });
  await user.click(toggle3d);
  expect(await screen.findByLabelText('Rendered 3D scene')).toBeTruthy();
});
