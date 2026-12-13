// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import {
  admin,
  customer,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

afterEach(() => {
  cleanup();
});

test('tracks light across a category card without navigating or following touch scrolls', async () => {
  mockApi(() => Response.json({ events: [] }));
  const { router } = renderApp('/');
  const card = await screen.findByRole('link', { name: /^Cinema\b/i });
  card.getBoundingClientRect = () => new DOMRect(10, 20, 200, 100);
  const image = card.querySelector('img')!;
  fireEvent.pointerMove(image, {
    pointerType: 'mouse',
    clientX: 60,
    clientY: 95,
  });
  expect(card.style.getPropertyValue('--ev-light-x')).toBe('25%');
  expect(card.style.getPropertyValue('--ev-light-y')).toBe('75%');
  fireEvent.pointerOut(image, { relatedTarget: document.body });
  fireEvent.pointerMove(image, {
    pointerType: 'touch',
    clientX: 120,
    clientY: 40,
  });
  expect(card.style.getPropertyValue('--ev-light-x')).toBe('');
  expect(router.state.location.pathname).toBe('/');
});

test('supports light/dark theme switching, pill taskbar section links, FAQ accordion and clean account menu dismissal', async () => {
  mockApi(() => Response.json({ events: [] }));
  const { user } = renderApp('/');

  const themeBtn = await screen.findByRole(
    'button',
    { name: 'Switch to light theme' },
    { timeout: 5000 },
  );
  const root = document.querySelector('.ev-landing-root');
  expect(root?.getAttribute('data-landing-theme')).toBe('dark');

  // Verify exact 4 landing links inside Main navigation pill capsule
  const mainNav = within(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  );
  expect(mainNav.getByRole('link', { name: 'Experience' })).toBeTruthy();
  expect(mainNav.getByRole('link', { name: 'Live Events' })).toBeTruthy();
  expect(mainNav.getByRole('link', { name: 'Features' })).toBeTruthy();
  expect(mainNav.getByRole('link', { name: 'How It Works' })).toBeTruthy();
  expect(mainNav.queryByRole('link', { name: 'Booking' })).toBeNull();
  expect(mainNav.queryByRole('link', { name: 'My Bookings' })).toBeNull();

  // Switch theme without resetting story stage
  await user.click(themeBtn);
  expect(root?.getAttribute('data-landing-theme')).toBe('light');

  const darkBtn = screen.getByRole('button', { name: 'Switch to dark theme' });
  await user.click(darkBtn);
  expect(root?.getAttribute('data-landing-theme')).toBe('dark');

  // FAQ accessible accordion toggles aria-expanded cleanly
  const firstFaq = screen.getByRole('button', { name: 'What is Evenity?' });
  expect(firstFaq.getAttribute('aria-expanded')).toBe('true');

  const secondFaq = screen.getByRole('button', {
    name: 'How does the 3D seat experience work?',
  });
  expect(secondFaq.getAttribute('aria-expanded')).toBe('false');
  await user.click(secondFaq);
  expect(secondFaq.getAttribute('aria-expanded')).toBe('true');
  expect(firstFaq.getAttribute('aria-expanded')).toBe('false');

  expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
});

test('adapts landing account menu destinations for authenticated customers and administrators', async () => {
  mockApi((url) => {
    if (url.endsWith('/login')) {
      return Response.json({ user: admin, token: 'admin-token' });
    }
    return Response.json({ events: [] });
  });

  const { user } = renderApp('/login');
  await fillLogin(user);

  // Navigate back to public landing page while authenticated as ADMIN
  await user.click(screen.getByRole('link', { name: /Evenity/i }));
  const nav = within(
    await screen.findByRole('navigation', { name: 'Main navigation' }),
  );
  expect(nav.getByRole('link', { name: 'Experience' })).toBeTruthy();
  expect(nav.getByRole('link', { name: 'Live Events' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Account menu' }));
  const adminAccountMenu = within(
    screen.getByRole('dialog', { name: 'Account menu' }),
  );
  expect(
    adminAccountMenu.getByRole('link', { name: 'Command Centre' }),
  ).toBeTruthy();

  cleanup();

  // Verify CUSTOMER landing account menu shows Events and My Bookings, never Command Centre
  mockApi((url) => {
    if (url.endsWith('/login')) {
      return Response.json({ user: customer, token: 'customer-token' });
    }
    return Response.json({ events: [] });
  });
  const customerSession = renderApp('/login');
  await fillLogin(customerSession.user);
  await customerSession.user.click(
    screen.getByRole('link', { name: /Evenity/i }),
  );
  await screen.findByRole('navigation', { name: 'Main navigation' });
  await customerSession.user.click(
    screen.getByRole('button', { name: 'Account menu' }),
  );
  const customerMenu = within(
    screen.getByRole('dialog', { name: 'Account menu' }),
  );
  expect(customerMenu.getByRole('link', { name: 'Events' })).toBeTruthy();
  expect(customerMenu.getByRole('link', { name: 'My Bookings' })).toBeTruthy();
  expect(
    customerMenu.queryByRole('link', { name: 'Command Centre' }),
  ).toBeNull();
});

test('displays admin-published events on landing page, asks guests to login/register on book, and skips login when already authenticated', async () => {
  const publishedEvent = {
    id: '9e9445b7-0991-445e-969f-6b19a2127700',
    eventCode: 'IMAX-401',
    name: 'Interstellar 70mm Revival',
    venue: 'Obsidian Cinema Hall',
    city: 'Mumbai',
    category: 'cinema',
    dateTime: '2027-04-12T19:00:00.000Z',
    ticketPriceMinor: 65000,
    seatsAvailable: 46,
    totalCapacity: 48,
    bookingMode: 'ASSIGNED_SEATING' as const,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  mockApi((url) => {
    if (url.includes('/public/events')) {
      return Response.json({ events: [publishedEvent] });
    }
    if (url.endsWith('/register')) {
      return Response.json({ user: customer }, { status: 201 });
    }
    if (url.endsWith('/login')) {
      return Response.json({ user: customer, token: 'customer-token' });
    }
    if (url.includes('/seats')) {
      return Response.json({
        eventId: publishedEvent.id,
        bookingMode: 'ASSIGNED_SEATING',
        venueLayout: { venueType: 'cinema', bookingMode: 'ASSIGNED_SEATING' },
        seats: [
          {
            seatId: 'A1',
            blockId: 'centre',
            rowLabel: 'A',
            seatNumber: 1,
            seatClass: 'prime',
            available: false,
          },
          {
            seatId: 'A2',
            blockId: 'centre',
            rowLabel: 'A',
            seatNumber: 2,
            seatClass: 'prime',
            available: true,
          },
        ],
      });
    }
    return Response.json({ events: [publishedEvent] });
  });

  const { user, router, navigate } = renderApp('/');
  const refreshBtn = await screen.findByRole(
    'button',
    { name: /Refresh events/i },
    { timeout: 5000 },
  );
  await user.click(refreshBtn);

  expect(
    (await screen.findAllByRole('heading', { name: publishedEvent.name }))
      .length,
  ).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('2 booked')).toBeTruthy();

  // Guest clicks Book tickets -> redirected to /login -> clicks Sign up -> registers -> signs in -> lands on /book/:id
  await user.click(
    screen.getByRole('link', {
      name: 'Book tickets for ' + publishedEvent.name,
    }),
  );
  await screen.findByRole('heading', { name: 'Welcome back.' });
  await user.click(screen.getByRole('link', { name: 'Sign up' }));
  await screen.findByRole('heading', { name: 'Create your account.' });

  await user.type(screen.getByLabelText('Name'), 'Asha Shah');
  await user.type(screen.getByLabelText('Email'), customer.email);
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'very-secure-passphrase-123',
  );
  await user.type(
    screen.getByLabelText('Confirm password'),
    'very-secure-passphrase-123',
  );
  await user.click(screen.getByRole('button', { name: 'Create account' }));

  await screen.findByText('Account created. Sign in to continue.');
  await user.type(
    screen.getByLabelText('Your password', { exact: true }),
    'very-secure-passphrase-123',
  );
  await user.click(screen.getByRole('button', { name: 'Log in' }));

  await screen.findByRole('heading', { name: publishedEvent.name });
  expect(router.state.location.pathname).toBe('/book/' + publishedEvent.id);

  // Already logged in -> return to '/' -> click Book tickets -> goes directly to /book/:id without login prompt
  await navigate('/');
  const refreshAgain = await screen.findByRole('button', {
    name: /Refresh events/i,
  });
  await user.click(refreshAgain);
  await user.click(
    await screen.findByRole('link', {
      name: 'Book tickets for ' + publishedEvent.name,
    }),
  );
  expect(router.state.location.pathname).toBe('/book/' + publishedEvent.id);
  expect(screen.queryByRole('heading', { name: 'Welcome back.' })).toBeNull();
});
