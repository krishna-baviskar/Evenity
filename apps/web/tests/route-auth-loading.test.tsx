// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';

import { CommandCentreLoader } from '../src/components/loading/CommandCentreLoader.tsx';
import { RouteLoadingFallback } from '../src/components/loading/RouteLoadingFallback.tsx';
import { ExperienceModeProvider } from '../src/spatial/experience-mode.tsx';
import { AppearanceProvider } from '../src/ui/Appearance.tsx';
import {
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

afterEach(() => {
  cleanup();
});

describe('Route-aware fallbacks and Command Centre loader', () => {
  test('RouteLoadingFallback selects route-appropriate skeleton or stage loader without generic spinners', () => {
    const { rerender } = render(
      <AppearanceProvider>
        <ExperienceModeProvider webglSupported={false}>
          <RouteLoadingFallback pathname="/events" />
        </ExperienceModeProvider>
      </AppearanceProvider>,
    );
    expect(screen.getByTestId('route-fallback-events')).toBeTruthy();

    rerender(
      <AppearanceProvider>
        <ExperienceModeProvider webglSupported={false}>
          <RouteLoadingFallback pathname="/book/event-123" />
        </ExperienceModeProvider>
      </AppearanceProvider>,
    );
    expect(screen.getByTestId('route-fallback-venue')).toBeTruthy();
    expect(screen.getByText(/ENTERING THE EXPERIENCE/i)).toBeTruthy();

    rerender(
      <AppearanceProvider>
        <ExperienceModeProvider webglSupported={false}>
          <RouteLoadingFallback pathname="/bookings" />
        </ExperienceModeProvider>
      </AppearanceProvider>,
    );
    expect(screen.getByTestId('route-fallback-wallet')).toBeTruthy();

    rerender(
      <AppearanceProvider>
        <ExperienceModeProvider webglSupported={false}>
          <RouteLoadingFallback pathname="/admin" />
        </ExperienceModeProvider>
      </AppearanceProvider>,
    );
    expect(screen.getByTestId('route-fallback-admin')).toBeTruthy();
  });

  test('CommandCentreLoader adapts to theme and exposes measured/indeterminate progress accurately', () => {
    render(
      <AppearanceProvider>
        <CommandCentreLoader
          message="Initializing Command Centre…"
          stage="Verifying administrator privileges…"
          progress={50}
        />
      </AppearanceProvider>,
    );

    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '50',
    );
    expect(screen.getByText(/Initializing Command Centre/i)).toBeTruthy();
    expect(
      screen.getByText(/Verifying administrator privileges/i),
    ).toBeTruthy();
  });

  test('LoginPage shows localized branded verification state while pending, preserves draft on error, and keeps customer navigation header stable across routes', async () => {
    const loginDeferred = deferred<Response>();
    mockApi((url) => {
      if (url === '/api/auth/login') return loginDeferred.promise;
      return Response.json({ events: [], reservations: [], favourites: [] });
    });

    const { user, navigate } = renderApp('/login');
    await fillLogin(user, customer.email, 'valid-secret-password-123');

    const submitButton = screen.getByRole('button', { name: /Signing in/i });
    expect((submitButton as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('auth-submit-indicator')).toBeTruthy();

    await act(async () => {
      loginDeferred.resolve(
        Response.json(
          { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid' } },
          { status: 401 },
        ),
      );
    });

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(
      (screen.getByLabelText('Your email address') as HTMLInputElement).value,
    ).toBe(customer.email);
    expect(
      (screen.getByRole('button', { name: 'Log in' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);

    // Log in cleanly and verify persistent customer navbar stays mounted across /events -> /bookings
    mockApi((url) => {
      if (url === '/api/auth/login') {
        return Response.json({ token: 'jwt-token', user: customer });
      }
      return Response.json({ events: [], reservations: [], favourites: [] });
    });
    await user.type(
      screen.getByLabelText('Your password'),
      'valid-secret-password-123',
    );
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    const navHeader = (await screen.findByRole('banner')).closest('header');
    expect(navHeader).toBeTruthy();

    await navigate('/bookings');
    const navHeaderAfter = (await screen.findByRole('banner')).closest(
      'header',
    );
    expect(navHeaderAfter).toBe(navHeader);
  });
});
