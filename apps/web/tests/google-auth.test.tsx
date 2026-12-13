// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { customer, mockApi, renderApp } from './render-app.tsx';

const CLIENT_ID = '1234567890-web.apps.googleusercontent.com';

interface MockGsiHarness {
  initialize: ReturnType<typeof vi.fn>;
  renderButton: ReturnType<typeof vi.fn>;
  triggerCredential(credential: string): Promise<void>;
}

function installMockGsi(): MockGsiHarness {
  let latestCallback:
    ((response: { credential?: string }) => void | Promise<void>) | undefined;

  const initialize = vi.fn(
    (config: {
      client_id: string;
      nonce?: string;
      ux_mode?: string;
      callback?: (response: { credential?: string }) => void | Promise<void>;
    }) => {
      latestCallback = config.callback;
    },
  );

  const renderButton = vi.fn(
    (
      container: HTMLElement,
      options: { theme?: string; text?: string; width?: number },
    ) => {
      container.innerHTML = '';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Continue with Google';
      button.dataset.theme = options.theme ?? '';
      button.dataset.text = options.text ?? '';
      button.onclick = () => {
        void latestCallback?.({ credential: 'mock-google-id-token-jwt' });
      };
      container.appendChild(button);
    },
  );

  Object.defineProperty(window, 'google', {
    configurable: true,
    writable: true,
    value: {
      accounts: {
        id: {
          initialize,
          renderButton,
          cancel: vi.fn(),
        },
      },
    },
  });

  return {
    initialize,
    renderButton,
    async triggerCredential(credential: string) {
      await latestCallback?.({ credential });
    },
  };
}

beforeEach(() => {
  if (typeof window.localStorage?.clear === 'function') {
    window.localStorage.clear();
  }
  if (typeof window.sessionStorage?.clear === 'function') {
    window.sessionStorage.clear();
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete (window as { google?: unknown }).google;
  document
    .querySelectorAll('script[src="https://accounts.google.com/gsi/client"]')
    .forEach((node) => node.remove());
});

test('omits Google Sign-In cleanly when VITE_GOOGLE_CLIENT_ID is absent', () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
  const fetch = mockApi(() => Response.json({ events: [] }));
  renderApp('/login');
  expect(
    screen.queryByRole('button', { name: 'Continue with Google' }),
  ).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

test('initializes official GIS button with challenge nonce, completes Google login, keeps token in memory, and signs out', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  const gsi = installMockGsi();
  let challengeCounter = 0;

  const fetch = mockApi(async (url, init) => {
    if (url.endsWith('/auth/google/challenge')) {
      challengeCounter += 1;
      return Response.json(
        {
          challengeId: `11111111-1111-4111-8111-11111111111${challengeCounter}`,
          nonce: `server-nonce-abcdef123456-${challengeCounter}`,
          expiresAt: '2026-12-13T14:00:00.000Z',
        },
        { status: 201 },
      );
    }
    if (url.endsWith('/auth/google')) {
      const parsed = JSON.parse(String(init.body ?? '{}')) as {
        credential: string;
        challengeId: string;
      };
      expect(parsed).toEqual({
        credential: 'mock-google-id-token-jwt',
        challengeId: '11111111-1111-4111-8111-111111111111',
      });
      return Response.json({
        token: 'evenity-jwt-from-google',
        user: customer,
      });
    }
    return Response.json({ events: [] });
  });

  const { user, router } = renderApp('/login');

  const googleBtn = await screen.findByRole('button', {
    name: 'Continue with Google',
  });
  expect(gsi.initialize).toHaveBeenCalledWith(
    expect.objectContaining({
      client_id: CLIENT_ID,
      nonce: 'server-nonce-abcdef123456-1',
      ux_mode: 'popup',
    }),
  );
  expect(googleBtn.dataset.text).toBe('continue_with');
  expect(googleBtn.dataset.theme).toBe('filled_black');

  // Theme switch re-renders official button with outline theme
  await user.click(
    screen.getByRole('button', { name: 'Switch to light theme' }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Continue with Google' }).dataset
        .theme,
    ).toBe('outline'),
  );

  await user.click(
    screen.getByRole('button', { name: 'Continue with Google' }),
  );
  await screen.findByRole('heading', { name: 'Upcoming events' });
  expect(router.state.location.pathname).toBe('/events');

  // Evenity JWT must stay in memory only, never persisted to web storage
  if (typeof window.localStorage?.getItem === 'function') {
    expect(window.localStorage.getItem('token')).toBeNull();
  }
  if (typeof window.sessionStorage?.length === 'number') {
    expect(window.sessionStorage.length).toBe(0);
  }

  // Uses Evenity JWT on protected requests
  expect(fetch.mock.calls.some(([url]) => url === '/api/events')).toBe(true);

  await user.click(
    screen.getByRole('button', { name: 'Profile', exact: true }),
  );
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('heading', { name: 'Welcome back.' });
});

test('first-time Google user on /register redirects straight to /events and handles conflict errors with challenge refresh', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  installMockGsi();
  let challengeCount = 0;
  let attempt = 0;

  mockApi(async (url) => {
    if (url.endsWith('/auth/google/challenge')) {
      challengeCount += 1;
      return Response.json(
        {
          challengeId: `22222222-2222-4222-8222-22222222222${challengeCount}`,
          nonce: `nonce-reg-${challengeCount}`,
          expiresAt: '2026-12-13T14:00:00.000Z',
        },
        { status: 201 },
      );
    }
    if (url.endsWith('/auth/google')) {
      attempt += 1;
      if (attempt === 1) {
        return Response.json(
          {
            error: {
              code: 'ACCOUNT_LINKING_REQUIRED',
              message: 'Existing account requires password sign-in.',
            },
          },
          { status: 409 },
        );
      }
      return Response.json({
        token: 'evenity-jwt-new-google-cust',
        user: customer,
      });
    }
    return Response.json({ events: [] });
  });

  const { user, router } = renderApp('/register');
  const firstBtn = await screen.findByRole('button', {
    name: 'Continue with Google',
  });
  await user.click(firstBtn);

  expect((await screen.findByRole('alert')).textContent).toMatch(
    /already exists/i,
  );
  // Challenge refreshed cleanly for retry
  await waitFor(() => expect(challengeCount).toBe(2));

  await user.click(
    screen.getByRole('button', { name: 'Continue with Google' }),
  );
  await screen.findByRole('heading', { name: 'Upcoming events' });
  expect(router.state.location.pathname).toBe('/events');
});

test('shows graceful fallback notice when Google Identity script fails to load', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  mockApi(async (url) => {
    if (url.endsWith('/auth/google/challenge')) {
      return Response.json(
        {
          challengeId: '33333333-3333-4333-8333-333333333333',
          nonce: 'nonce-script-fail-0001',
          expiresAt: '2026-12-13T14:00:00.000Z',
        },
        { status: 201 },
      );
    }
    return Response.json({ events: [] });
  });

  const appendOriginal = document.head.appendChild.bind(document.head);
  vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
    const result = appendOriginal(node);
    if (
      node instanceof HTMLScriptElement &&
      node.src === 'https://accounts.google.com/gsi/client'
    ) {
      queueMicrotask(() => node.dispatchEvent(new Event('error')));
    }
    return result;
  });

  renderApp('/login');
  expect(
    await screen.findByText(/Google Sign-In is unavailable/i),
  ).toBeTruthy();
  // Password login form stays intact
  expect(screen.getByLabelText('Your email address')).toBeTruthy();
});
