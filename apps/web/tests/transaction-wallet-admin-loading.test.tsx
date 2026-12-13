// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { confirmation, historyEntry } from './booking-fixtures.ts';
import { concert } from './event-fixtures.ts';
import {
  admin,
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

afterEach(() => {
  cleanup();
});

describe('Transactional, Ticket Wallet, and Command Centre loading states', () => {
  test('WalletPage renders notched TicketWalletSkeleton during initial fetch and suppresses QR until pass data resolves', async () => {
    const historyDeferred = deferred<Response>();
    const ticketsDeferred = deferred<Response>();

    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'jwt-token', user: customer });
      }
      if (url.endsWith('/bookings/me')) return historyDeferred.promise;
      if (url.endsWith('/tickets/me')) return ticketsDeferred.promise;
      if (url.startsWith('/api/events')) {
        return Response.json({ events: [concert] });
      }
      if (url === '/api/favourites') return Response.json({ events: [] });
      return Response.json({});
    });

    const { user } = renderApp('/bookings');
    await fillLogin(user);

    // Wallet initial skeleton (perforated ticket layout without fake QR codes)
    expect(await screen.findByTestId('route-fallback-wallet')).toBeTruthy();

    await act(async () => {
      historyDeferred.resolve(Response.json({ bookings: [historyEntry] }));
    });

    const passBtn = await screen.findByRole('button', {
      name: 'Digital pass & QR',
    });
    await user.click(passBtn);

    // While issued tickets load, must NOT render unverified fake QR SVG
    expect(screen.getByText('Preparing your ticket…')).toBeTruthy();
    expect(
      screen.queryByRole('img', { name: 'Signed admission QR code' }),
    ).toBeNull();

    await act(async () => {
      ticketsDeferred.resolve(
        Response.json({
          tickets: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              bookingId: historyEntry.id,
              eventId: concert.id,
              ticketCode: 'EV-PASS-01',
              seatId: null,
              seatClass: 'GENERAL',
              priceMinor: concert.ticketPriceMinor,
              status: 'ISSUED',
              qrToken: 'VERIFIED-QR-PAYLOAD',
              checkedInAt: null,
            },
          ],
        }),
      );
    });

    expect(
      await screen.findByRole('img', { name: 'Signed admission QR code' }),
    ).toBeTruthy();
  });

  test('BookPage renders structured transaction progress during confirmation', async () => {
    const bookDeferred = deferred<Response>();

    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'jwt-token', user: customer });
      }
      if (url === `/api/events/${concert.id}`) {
        return Response.json({ event: concert });
      }
      if (url.endsWith('/book')) {
        return bookDeferred.promise;
      }
      return Response.json({ events: [concert] });
    });

    const { user } = renderApp(`/book/${concert.id}`);
    await fillLogin(user);
    await screen.findByRole('heading', { name: concert.name });

    await user.click(screen.getByRole('button', { name: 'Review booking' }));
    await screen.findByRole('heading', { name: 'Review your booking' });
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(
      await screen.findByTestId('transaction-progress-panel'),
    ).toBeTruthy();
    expect(screen.getByText('Waiting for the booking server.')).toBeTruthy();

    await act(async () => {
      bookDeferred.resolve(Response.json(confirmation));
    });
  });

  test('AdminEventsPage renders CommandCentreLoader during initial inventory fetch', async () => {
    const adminInventoryDeferred = deferred<Response>();

    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'admin-jwt', user: admin });
      }
      if (url === '/api/admin/events') {
        return adminInventoryDeferred.promise;
      }
      return Response.json({ events: [] });
    });

    const { user } = renderApp('/admin');
    await fillLogin(user, admin.email);

    expect(await screen.findByTestId('route-fallback-admin')).toBeTruthy();
    expect(screen.getByText('Initializing Command Centre…')).toBeTruthy();
    expect(screen.getByText('Loading operational inventory…')).toBeTruthy();

    await act(async () => {
      adminInventoryDeferred.resolve(Response.json({ events: [concert] }));
    });

    expect(
      await screen.findByRole('heading', { name: /Command centre/i }),
    ).toBeTruthy();
  });
});
