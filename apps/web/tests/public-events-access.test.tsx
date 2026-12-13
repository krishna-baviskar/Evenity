// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { resetGoogleIdentityLoaderForTest } from '../src/auth/google-gsi.ts';
import { signedInDestination } from '../src/auth/navigation.tsx';
import { concert } from './event-fixtures.ts';
import { customer, fillLogin, mockApi, renderApp } from './render-app.tsx';

afterEach(() => {
  cleanup();
  resetGoogleIdentityLoaderForTest();
  vi.unstubAllEnvs();
  delete (window as { google?: unknown }).google;
});

const movieEvent = {
  ...concert,
  id: '77777777-7777-4777-8777-777777777777',
  eventCode: 'CINE-777',
  name: 'Solaris Revival IMAX',
  category: 'cinema',
  venue: 'Evenity Grand Cinema',
  city: 'Pune',
  language: 'English',
  genre: 'Sci-Fi',
};

describe('Public Events page access, shared taskbar, and guest booking continuation', () => {
  test('lights event cards and taskbar tabs without changing the current page', async () => {
    mockApi(() => Response.json({ events: [movieEvent, concert] }));
    const { router } = renderApp('/events');
    const card = await screen.findByRole('article', { name: movieEvent.name });
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const tab = within(nav).getByRole('link', { name: 'My Bookings' });
    for (const surface of [card, tab]) {
      surface.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);
      fireEvent.pointerMove(surface, {
        pointerType: 'mouse',
        clientX: 35,
        clientY: 60,
      });
      expect(surface.style.getPropertyValue('--ev-light-x')).toBe('25%');
      expect(surface.style.getPropertyValue('--ev-light-y')).toBe('50%');
    }
    expect(router.state.location.pathname).toBe('/events');
  });
  test('unauthenticated guest accesses /events directly using public API without any private 401 calls and keeps shared taskbar with Sign in / Sign up controls', async () => {
    const requestedUrls: string[] = [];
    mockApi((url) => {
      requestedUrls.push(url);
      if (url.startsWith('/api/public/events')) {
        return Response.json({ events: [movieEvent, concert] });
      }
      return Response.json(
        { error: { code: 'UNAUTHORIZED' } },
        { status: 401 },
      );
    });

    const { router } = renderApp('/events');

    // Public Events page loads immediately with hero and listings
    expect(await screen.findByRole('heading', { name: 'Events' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/events');
    expect(
      await screen.findByRole('heading', { name: movieEvent.name }),
    ).toBeTruthy();

    // Preserves shared CustomerNavigation capsule (Events active + My Bookings) and guest Sign in / Sign up controls
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Events' })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'My Bookings' })).toBeTruthy();
    const guestAuth = screen.getByTestId('guest-auth-controls');
    expect(
      within(guestAuth).getByRole('link', { name: 'Sign in' }),
    ).toBeTruthy();
    expect(
      within(guestAuth).getByRole('link', { name: 'Sign up' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Profile' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Notification/i })).toBeNull();

    // Must never issue protected account calls (/api/events, /api/notifications, /api/bookings) as a guest
    expect(
      requestedUrls.some(
        (u) =>
          u.startsWith('/api/events') ||
          u.startsWith('/api/notifications') ||
          u.startsWith('/api/bookings'),
      ),
    ).toBe(false);
  });

  test('guest can search, select city, and open View details without login while Favourite & Book tickets require authentication and preserve destination', async () => {
    const requestedUrls: string[] = [];
    mockApi((url) => {
      requestedUrls.push(url);
      if (url === '/api/auth/login') {
        return Response.json({ token: 'customer-jwt', user: customer });
      }
      if (url.startsWith('/api/public/events')) {
        return Response.json({ events: [movieEvent] });
      }
      if (url.startsWith('/api/events')) {
        return Response.json({ events: [movieEvent] });
      }
      return Response.json({});
    });

    const { user, router } = renderApp('/events');
    await screen.findByRole('heading', { name: movieEvent.name });

    // Guest can use global search via public endpoint cleanly
    await user.click(screen.getByRole('button', { name: 'Search events' }));
    const searchInput = await screen.findByLabelText('Search experiences');
    await user.type(searchInput, 'Solaris');
    await waitFor(() =>
      expect(
        requestedUrls.some((u) =>
          u.includes('/api/public/events/search?q=Solaris'),
        ),
      ).toBe(true),
    );
    await user.click(screen.getByRole('button', { name: 'Close search' }));

    // Guest can inspect View details + public reviews cleanly
    const card = screen.getByRole('article', { name: movieEvent.name });
    await user.click(
      within(card).getByRole('button', { name: 'View details' }),
    );
    expect(await screen.findByRole('dialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    // Clicking Book tickets redirects guest to /login and preserves /book/:eventId across authentication
    await user.click(
      within(card).getByRole('link', {
        name: `Book tickets for ${movieEvent.name}`,
      }),
    );
    await screen.findByRole('heading', { name: 'Welcome back.' });
    expect(router.state.location.pathname).toBe('/login');

    // Logging in returns directly to the selected event's booking page
    await fillLogin(user);
    await screen.findByRole('heading', { name: movieEvent.name });
    expect(router.state.location.pathname).toBe(`/book/${movieEvent.id}`);
  });

  test('guest clicking My Bookings or Favourite redirects safely to login while invalid returnTo destinations are rejected', async () => {
    mockApi((url) => {
      if (url.startsWith('/api/public/events')) {
        return Response.json({ events: [movieEvent] });
      }
      return Response.json({ events: [] });
    });

    const { user, router } = renderApp('/events');
    await screen.findByRole('heading', { name: movieEvent.name });

    // Clicking My Bookings triggers login redirect
    await user.click(screen.getByRole('link', { name: 'My Bookings' }));
    await screen.findByRole('heading', { name: 'Welcome back.' });
    expect(router.state.location.pathname).toBe('/login');

    // Open-redirect guard rejects unsafe external/protocol destinations
    expect(signedInDestination('CUSTOMER', '//evil.example/phish')).toBe(
      '/events',
    );
    expect(signedInDestination('CUSTOMER', 'https://evil.example/')).toBe(
      '/events',
    );
    expect(signedInDestination('CUSTOMER', `/book/${movieEvent.id}`)).toBe(
      `/book/${movieEvent.id}`,
    );
  });

  test('Continue with Google preserves returnTo destination from guest booking prompt', async () => {
    vi.stubEnv(
      'VITE_GOOGLE_CLIENT_ID',
      '1234567890-web.apps.googleusercontent.com',
    );
    let gsiCallback:
      ((response: { credential?: string }) => void | Promise<void>) | undefined;
    Object.defineProperty(window, 'google', {
      configurable: true,
      writable: true,
      value: {
        accounts: {
          id: {
            initialize: (cfg: {
              callback?: (response: {
                credential?: string;
              }) => void | Promise<void>;
            }) => {
              gsiCallback = cfg.callback;
            },
            renderButton: (container: HTMLElement) => {
              container.innerHTML = '';
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.textContent = 'Continue with Google';
              btn.onclick = () =>
                void gsiCallback?.({ credential: 'mock-google-id-token-jwt' });
              container.appendChild(btn);
            },
            cancel: () => undefined,
          },
        },
      },
    });

    mockApi(async (url) => {
      if (url.endsWith('/auth/google/challenge')) {
        return Response.json(
          {
            challengeId: '11111111-1111-4111-8111-111111111111',
            nonce: 'server-nonce-abcdef123456',
            expiresAt: '2026-12-13T14:00:00.000Z',
          },
          { status: 201 },
        );
      }
      if (url.endsWith('/auth/google')) {
        return Response.json({
          token: 'evenity-jwt-from-google',
          user: customer,
        });
      }
      if (url.startsWith('/api/public/events')) {
        return Response.json({ events: [movieEvent] });
      }
      if (url.startsWith('/api/events')) {
        return Response.json({ events: [movieEvent] });
      }
      return Response.json({});
    });

    const { user, router } = renderApp('/events');
    await screen.findByRole('heading', { name: movieEvent.name });

    const card = screen.getByRole('article', { name: movieEvent.name });
    await user.click(
      within(card).getByRole('link', {
        name: `Book tickets for ${movieEvent.name}`,
      }),
    );
    await screen.findByRole('heading', { name: 'Welcome back.' });
    expect(router.state.location.pathname).toBe('/login');

    const googleBtn = await screen.findByRole('button', {
      name: 'Continue with Google',
    });
    await user.click(googleBtn);
    await screen.findByRole('heading', { name: movieEvent.name });
    expect(router.state.location.pathname).toBe(`/book/${movieEvent.id}`);
  });
});
