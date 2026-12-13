// @vitest-environment jsdom
import fs from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  CinematicSplashScreen,
  clampSplashPointerOffset,
} from '../src/components/loading/CinematicSplashScreen.tsx';
import { InitialBrandFallback } from '../src/components/loading/InitialBrandFallback.tsx';
import { LoadingProgress } from '../src/components/loading/LoadingProgress.tsx';
import {
  LOADING_LAYER_PRIORITY,
  LOADING_MESSAGES,
  LoadingProvider,
  resolveBlockingOperation,
  shouldShowStartupSplash,
  useLoading,
} from '../src/lib/loading/index.ts';
import { ExperienceModeProvider } from '../src/spatial/experience-mode.tsx';
import { AppearanceProvider } from '../src/ui/Appearance.tsx';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      return store.get(key) ?? null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(key);
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Pre-React boot HTML and initial fallback', () => {
  test('index.html sets persisted theme synchronously and renders Evenity branded boot fallback without raw landing copy', async () => {
    const html = await fs.readFile(
      path.resolve(process.cwd(), 'apps/web/index.html'),
      'utf8',
    );
    expect(html).toContain('evenity.internal.appearance');
    expect(html).toContain('dataset.evenityTheme');
    expect(html).toContain('id="ev-boot-splash"');
    expect(html).toContain('Go Beyond. Go Live.');
    expect(html).toContain('Preparing your experience');
    expect(html).not.toContain('Don’t just book it. Experience it.');
    expect(html).not.toContain("Don't just book it. Experience it.");
  });

  test('InitialBrandFallback adapts to persisted dark and light themes without rendering placeholder headlines', () => {
    localStorage.setItem('evenity.internal.appearance', 'light');
    render(
      <AppearanceProvider>
        <InitialBrandFallback message={LOADING_MESSAGES.bootstrap.initial} />
      </AppearanceProvider>,
    );

    const root = screen.getByRole('status');
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(screen.getByText(/Evenity/i)).toBeTruthy();
    expect(screen.getByText(/Go Beyond\. Go Live\./i)).toBeTruthy();
    expect(screen.getByText(LOADING_MESSAGES.bootstrap.initial)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /just book it/i })).toBeNull();
  });
});

describe('Centralized global loading architecture', () => {
  test('enforces strict priority order and independent request-ID ownership across concurrent operations', () => {
    expect(LOADING_LAYER_PRIORITY.bootstrap).toBeGreaterThan(
      LOADING_LAYER_PRIORITY.auth,
    );
    expect(LOADING_LAYER_PRIORITY.auth).toBeGreaterThan(
      LOADING_LAYER_PRIORITY.route,
    );
    expect(LOADING_LAYER_PRIORITY.route).toBeGreaterThan(
      LOADING_LAYER_PRIORITY.venue,
    );
    expect(LOADING_LAYER_PRIORITY.venue).toBeGreaterThan(
      LOADING_LAYER_PRIORITY.transaction,
    );
    expect(LOADING_LAYER_PRIORITY.transaction).toBeGreaterThan(
      LOADING_LAYER_PRIORITY.local,
    );
    expect(LOADING_LAYER_PRIORITY.local).toBeGreaterThan(
      LOADING_LAYER_PRIORITY.background,
    );

    function Harness() {
      const { operations, blockingOperation, startOperation, endOperation } =
        useLoading();
      return (
        <div>
          <span data-testid="count">{operations.length}</span>
          <span data-testid="blocking">{blockingOperation?.id ?? 'none'}</span>
          <button
            type="button"
            onClick={() => {
              startOperation({
                id: 'bg-sync',
                layer: 'background',
                message: 'Refreshing events…',
              });
              startOperation({
                id: 'venue-load',
                layer: 'venue',
                message: 'Preparing venue architecture…',
                progress: 40,
              });
              startOperation({
                id: 'route-nav',
                layer: 'route',
                message: 'Loading destination…',
              });
            }}
          >
            start-all
          </button>
          <button type="button" onClick={() => endOperation('route-nav')}>
            end-route
          </button>
          <button type="button" onClick={() => endOperation('venue-load')}>
            end-venue
          </button>
        </div>
      );
    }

    render(
      <LoadingProvider>
        <Harness />
      </LoadingProvider>,
    );

    expect(screen.getByTestId('blocking').textContent).toBe('none');

    act(() => {
      screen.getByRole('button', { name: 'start-all' }).click();
    });
    expect(screen.getByTestId('count').textContent).toBe('3');
    expect(screen.getByTestId('blocking').textContent).toBe('route-nav');

    // Finishing route-nav must NOT dismiss concurrent venue-load
    act(() => {
      screen.getByRole('button', { name: 'end-route' }).click();
    });
    expect(screen.getByTestId('count').textContent).toBe('2');
    expect(screen.getByTestId('blocking').textContent).toBe('venue-load');

    // Finishing venue-load leaves background sync without blocking the UI
    act(() => {
      screen.getByRole('button', { name: 'end-venue' }).click();
    });
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('blocking').textContent).toBe('none');

    // Background-only operations are excluded from resolveBlockingOperation
    expect(
      resolveBlockingOperation([
        {
          id: 'bg-only',
          layer: 'background',
          message: 'Polling…',
          startedAt: 1,
        },
      ]),
    ).toBeNull();
  });

  test('renders real determinate percentages only when measured and indeterminate sweep when unknown', () => {
    const { rerender } = render(
      <LoadingProgress
        message="Loading venue assets"
        progress={68}
        stage="68%"
      />,
    );

    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('68');
    expect(screen.getByText(/Loading venue assets — 68%/i)).toBeTruthy();

    rerender(
      <LoadingProgress
        message="Retrieving available events…"
        progress={null}
      />,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(
      'Retrieving available events…',
    );
    expect(screen.getByRole('status').textContent).not.toMatch(/\d+%/);
  });

  test('enforces splash frequency policy across initial entry vs internal workspace navigation', () => {
    expect(
      shouldShowStartupSplash({
        hasCompletedInitialSplash: false,
        initialReady: false,
        pathname: '/',
        reducedMotion: false,
        isTestEnv: false,
      }),
    ).toBe(true);

    expect(
      shouldShowStartupSplash({
        hasCompletedInitialSplash: true,
        initialReady: false,
        pathname: '/events',
        reducedMotion: false,
        isTestEnv: false,
      }),
    ).toBe(false);

    expect(
      shouldShowStartupSplash({
        hasCompletedInitialSplash: false,
        initialReady: true,
        pathname: '/',
        reducedMotion: false,
        isTestEnv: false,
      }),
    ).toBe(false);

    expect(
      shouldShowStartupSplash({
        hasCompletedInitialSplash: false,
        initialReady: false,
        pathname: '/',
        reducedMotion: true,
        isTestEnv: false,
      }),
    ).toBe(false);
  });

  test('clamps desktop pointer parallax strictly within safe optical bounds and zeroes on touch or reduced motion', () => {
    const clampedMax = clampSplashPointerOffset(
      { normalizedX: 1.5, normalizedY: -1.5 },
      { reducedMotion: false, isTouch: false },
    );
    expect(Math.abs(clampedMax.rotateXDeg)).toBeLessThanOrEqual(4);
    expect(Math.abs(clampedMax.rotateYDeg)).toBeLessThanOrEqual(6);

    const neutralLeave = clampSplashPointerOffset(null, {
      reducedMotion: false,
      isTouch: false,
    });
    expect(neutralLeave).toEqual({ rotateXDeg: 0, rotateYDeg: 0 });

    const touchDisabled = clampSplashPointerOffset(
      { normalizedX: 0.9, normalizedY: 0.9 },
      { reducedMotion: false, isTouch: true },
    );
    expect(touchDisabled).toEqual({ rotateXDeg: 0, rotateYDeg: 0 });

    const reducedDisabled = clampSplashPointerOffset(
      { normalizedX: 0.9, normalizedY: 0.9 },
      { reducedMotion: true, isTouch: false },
    );
    expect(reducedDisabled).toEqual({ rotateXDeg: 0, rotateYDeg: 0 });
  });

  test('CinematicSplashScreen gracefully uses lightweight HTML fallback without WebGL and exits when ready', () => {
    const onExited = vi.fn();
    const { rerender } = render(
      <AppearanceProvider>
        <ExperienceModeProvider webglSupported={false}>
          <LoadingProvider>
            <CinematicSplashScreen
              ready={false}
              message="Preparing your experience…"
              progress={35}
              onExited={onExited}
            />
          </LoadingProvider>
        </ExperienceModeProvider>
      </AppearanceProvider>,
    );

    expect(screen.getByTestId('evenity-splash-screen')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '35',
    );
    expect(screen.queryByTestId('splash-webgl-canvas')).toBeNull();

    rerender(
      <AppearanceProvider>
        <ExperienceModeProvider webglSupported={false}>
          <LoadingProvider>
            <CinematicSplashScreen
              ready={true}
              message="Preparing your experience…"
              progress={100}
              onExited={onExited}
            />
          </LoadingProvider>
        </ExperienceModeProvider>
      </AppearanceProvider>,
    );

    expect(onExited).toHaveBeenCalled();
  });
});
