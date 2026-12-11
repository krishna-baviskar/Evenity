// @vitest-environment jsdom
import type { EventSeatMapResponse } from '@evenity/contracts';
import { screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { VenueStageSurface } from '../src/spatial/VenueStageSurface.tsx';
import { historyEntry } from './booking-fixtures.ts';
import {
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

vi.mock('../src/spatial/VenueStageSurface.tsx', () => ({
  VenueStageSurface: vi.fn(() => null),
}));

test('reopens a booked seat with the published layout and current availability, then closes the view on cancellation', async () => {
  const ticket = {
    ...historyEntry,
    tickets: 1,
    totalPriceMinor: String(historyEntry.unitPriceMinor),
    seatIds: ['BAL-X1'],
  };
  const block = {
    id: 'balcony',
    label: 'Upper balcony',
    idPrefix: 'BAL-',
    rowLabels: ['X'],
    seatsPerRow: 3,
    seatClass: 'prime',
  };
  const map: EventSeatMapResponse = {
    eventId: ticket.eventId,
    bookingMode: 'ASSIGNED_SEATING',
    venueLayout: { venueType: 'theatre', blocks: [block] },
    seats: [1, 2, 3].map((number) => ({
      seatId: 'BAL-X' + number,
      blockId: block.id,
      rowLabel: 'X',
      seatNumber: number,
      seatClass: block.seatClass,
      available: number === 3,
    })),
  };
  const pending = deferred<Response>();
  let current = ticket;
  mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ user: customer, token: 'customer-token' });
    if (url.endsWith('/events/' + ticket.eventId + '/seats'))
      return pending.promise;
    if (url.endsWith('/cancel')) {
      current = {
        ...ticket,
        status: 'CANCELLED',
        cancelledAt: new Date().toISOString(),
      };
      const { event, ...booking } = current;
      return Response.json({ booking, event });
    }
    return Response.json({ bookings: [current] });
  });
  const { user } = renderApp('/bookings');
  await fillLogin(user);
  await user.click(
    await screen.findByRole('button', { name: 'Experience in 3D' }),
  );
  const surface = vi.mocked(VenueStageSurface);
  expect(surface.mock.calls.length).toBe(0);
  pending.resolve(Response.json(map));
  await waitFor(() => expect(surface).toHaveBeenCalled());
  const scene = surface.mock.lastCall![0];
  expect(scene.layout.seats.map((seat) => seat.id)).toEqual([
    'BAL-X1',
    'BAL-X2',
    'BAL-X3',
  ]);
  expect(scene.confirmedSeatIds).toEqual(['BAL-X1']);
  expect(scene.unavailableSeatIds).toEqual(new Set(['BAL-X1', 'BAL-X2']));
  await user.click(screen.getByRole('button', { name: 'Cancel booking' }));
  await user.click(
    screen.getByRole('button', { name: 'Confirm cancellation' }),
  );
  await screen.findByText('Cancelled', { exact: true });
  expect(screen.queryByRole('button', { name: 'Close 3D view' })).toBeNull();
});
