// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { resetGoogleIdentityLoaderForTest } from '../src/auth/google-gsi.ts';
import { customer, mockApi, renderApp } from './render-app.tsx';

const CLIENT_ID = '1234567890-web.apps.googleusercontent.com';

interface MockGsiHarness {
  initialize: ReturnType<typeof vi.fn>;
  renderButton: ReturnType<typeof vi.fn>;
  latestNonce(): string | undefined;
}

function installMockGsi(): MockGsiHarness {
  let latestCallback:
    ((response: { credential?: string }) => void | Promise<void>) | undefined;
  let lastNonce: string | undefined;

  const initialize = vi.fn(
    (config: {
      client_id: string;
      nonce?: string;
      ux_mode?: string;
      callback?: (response: { credential?: string }) => void | Promise<void>;
    }) => {
      latestCallback = config.callback;
      lastNonce = config.nonce;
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
    latestNonce: () => lastNonce,
  };
}

beforeEach(() => {
  resetGoogleIdentityLoaderForTest();
  if (typeof window.localStorage?.clear === 'function') {
    window.localStorage.clear();
  }
  if (typeof window.sessionStorage?.clear === 'function') {
    window.sessionStorage.clear();
  }
});

afterEach(() => {
  cleanup();
  resetGoogleIdentityLoaderForTest();
  vi.restoreAllMocks();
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

test('renders GIS button without eager API calls on mount, authenticates on click, keeps JWT in memory, and signs out', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  const gsi = installMockGsi();

  const fetch = mockApi(async (url, init) => {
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
      const parsed = JSON.parse(String(init.body ?? '{}')) as {
        credential: string;
        challengeId: string;
        expectedNonce: string;
      };
      expect(parsed.credential).toBe('mock-google-id-token-jwt');
      expect(parsed.challengeId).toBe('11111111-1111-4111-8111-111111111111');
      expect(parsed.expectedNonce).toBe(gsi.latestNonce());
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
  expect(fetch).not.toHaveBeenCalled();
  expect(gsi.initialize).toHaveBeenCalledWith(
    expect.objectContaining({
      client_id: CLIENT_ID,
      ux_mode: 'popup',
    }),
  );
  expect(gsi.latestNonce()).toMatch(/^[a-f0-9]{48}$/);
  expect(googleBtn.dataset.text).toBe('continue_with');
  expect(googleBtn.dataset.theme).toBe('filled_black');

  const originalNonce = gsi.latestNonce();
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
  expect(gsi.latestNonce()).toBe(originalNonce);

  await user.click(
    screen.getByRole('button', { name: 'Continue with Google' }),
  );
  await screen.findByRole('heading', { name: 'Upcoming events' });
  expect(router.state.location.pathname).toBe('/events');

  if (typeof window.localStorage?.getItem === 'function') {
    expect(window.localStorage.getItem('token')).toBeNull();
  }
  if (typeof window.sessionStorage?.length === 'number') {
    expect(window.sessionStorage.length).toBe(0);
  }

  expect(fetch.mock.calls.some(([url]) => url === '/api/events')).toBe(true);

  await user.click(screen.getByRole('button', { name: 'Profile' }));
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('heading', { name: 'Welcome back.' });
});

test('avoids duplicate Google Identity script tags when loaded cleanly', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  const { loadGoogleIdentityScript } =
    await import('../src/auth/google-gsi.ts');

  const appendOriginal = document.head.appendChild.bind(document.head);
  const appendedSrcs: string[] = [];
  vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
    const res = appendOriginal(node);
    if (
      node instanceof HTMLScriptElement &&
      node.src.includes('accounts.google.com')
    ) {
      appendedSrcs.push(node.src);
      queueMicrotask(() => {
        Object.defineProperty(window, 'google', {
          configurable: true,
          writable: true,
          value: {
            accounts: {
              id: { initialize: vi.fn(), renderButton: vi.fn() },
            },
          },
        });
        node.dispatchEvent(new Event('load'));
      });
    }
    return res;
  });

  await Promise.all([loadGoogleIdentityScript(), loadGoogleIdentityScript()]);
  expect(appendedSrcs).toHaveLength(1);
});

test('first-time Google user on /register redirects straight to /events and handles conflict errors with nonce rotation', async () => {
  let interrupted = false;
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  const gsi = installMockGsi();
  let attempt = 0;

  mockApi(async (url) => {
    if (url.endsWith('/auth/google/challenge')) {
      if (!interrupted) {
        interrupted = true;
        throw new TypeError('Connection interrupted');
      }
      return Response.json(
        {
          challengeId: `22222222-2222-4222-8222-22222222222${attempt + 1}`,
          nonce: 'server-nonce-reg',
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
  const firstNonce = gsi.latestNonce();
  await user.click(firstBtn);

  expect((await screen.findByRole('alert')).textContent).toMatch(
    /already exists/i,
  );
  await waitFor(() => expect(gsi.latestNonce()).not.toBe(firstNonce));

  await user.click(
    screen.getByRole('button', { name: 'Continue with Google' }),
  );
  await screen.findByRole('heading', { name: 'Upcoming events' });
  expect(router.state.location.pathname).toBe('/events');
});

test('shows graceful fallback notice when Google Identity script fails to load', async () => {
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', CLIENT_ID);
  mockApi(() => Response.json({ events: [] }));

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
  expect(screen.getByLabelText('Your email address')).toBeTruthy();
});
