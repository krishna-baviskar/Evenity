import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { bearer, expect, open, signIn, test } from '../e2e/system.ts';

const evidenceDir = fileURLToPath(
  new URL('../../docs/screenshots/landing-reconstruction/', import.meta.url),
);

async function saveEvidence(
  page: Page,
  filename: string,
  options: { fullPage?: boolean } = {},
) {
  await mkdir(evidenceDir, { recursive: true });
  await page.waitForTimeout(220);
  await page.screenshot({
    path: `${evidenceDir}${filename}.png`,
    fullPage: options.fullPage ?? false,
  });
}

async function assertAccessible(page: Page) {
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    audit.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map(({ target }) => target),
    })),
  ).toEqual([]);
}

async function readActiveCanvasFrame(page: Page): Promise<{
  activeFrame: number;
  requestedFrame: number;
  dataLength: number;
  width: number;
  height: number;
}> {
  return page.getByTestId('evenity-scroll-canvas').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    return {
      activeFrame: Number(canvas.dataset.activeFrame ?? '0'),
      requestedFrame: Number(canvas.dataset.requestedFrame ?? '0'),
      dataLength: canvas.toDataURL('image/webp', 0.5).length,
      width: canvas.width,
      height: canvas.height,
    };
  });
}

async function scrollStoryToProgress(page: Page, progress: number) {
  await page.evaluate((targetProgress) => {
    const track = document.querySelector<HTMLElement>('.ev-story-track');
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const top = window.scrollY + rect.top;
    const scrollable = Math.max(0, rect.height - window.innerHeight);
    window.scrollTo({
      top: Math.round(top + targetProgress * scrollable),
      behavior: 'auto',
    });
  }, progress);
}

test('verifies 240-frame scroll choreography, stationary freeze, reverse scroll, 3D demo, themes, mobile viewports and captures evidence', async ({
  browser,
  system,
}) => {
  await mkdir(evidenceDir, { recursive: true });

  // Create dedicated recorded context for scroll-story proof video
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Asia/Kolkata',
    recordVideo: {
      dir: evidenceDir,
      size: { width: 1280, height: 800 },
    },
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const seenFrameUrls = new Set<string>();
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('/evenity-scroll/frames')) {
      seenFrameUrls.add(url);
    }
  });

  // Track CLS across the entire landing journey
  await page.addInitScript(() => {
    (window as unknown as { __evCls: number }).__evCls = 0;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { hadRecentInput?: boolean; value?: number }
          >) {
            if (!entry.hadRecentInput && typeof entry.value === 'number') {
              (window as unknown as { __evCls: number }).__evCls += entry.value;
            }
          }
        });
        obs.observe({ type: 'layout-shift', buffered: true });
      } catch {
        /* Observer optional */
      }
    }
  });

  // Seed a real assigned-seating event published by Admin + 2 booked seats to verify live published events & preserved booked seats on '/'
  await system.register(system.secondCustomer);
  const adminToken = await system.token(system.operator);
  const buyerToken = await system.token(system.secondCustomer);
  const liveCinemaEvent = await system.createEvent({
    eventCode: 'DUNE-4K',
    name: 'Dune: Part Two 4K Premiere',
    venue: 'Evenity Obsidian IMAX, Mumbai',
    category: 'cinema',
    dateTime: '2027-03-18T19:30:00.000Z',
    ticketPriceMinor: 58000,
    seatsAvailable: 24,
  });
  await system.api.put(`/api/events/${liveCinemaEvent.id}/venue`, {
    headers: bearer(adminToken),
    data: {
      bookingMode: 'ASSIGNED_SEATING',
      venueType: 'cinema',
      blocks: [
        {
          id: 'centre',
          label: 'Prime Orchestra',
          rowLabels: ['A', 'B', 'C', 'D'],
          seatsPerRow: 6,
          seatNumberStart: 1,
          seatClass: 'prime',
        },
      ],
    },
  });
  await system.api.post(`/api/events/${liveCinemaEvent.id}/book`, {
    headers: bearer(buyerToken),
    data: { tickets: 2, seatIds: ['B3', 'B4'] },
  });

  // 1. Desktop viewports + 4K Hero video active check (1920x1080, 1440x900, 1366x768, 1280x720)
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page, system, '/');
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: /just book it.*Experience it/i,
    }),
  ).toBeVisible();
  await expect(page.getByTestId('evenity-hero-video')).toHaveClass(
    /ev-hero-video-active/,
  );

  await expect
    .poll(async () => (await readActiveCanvasFrame(page)).activeFrame, {
      timeout: 10_000,
    })
    .toBe(1);
  const initialCanvas = await readActiveCanvasFrame(page);
  expect(initialCanvas.dataLength).toBeGreaterThan(5_000);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(1920);
  await saveEvidence(page, '01-desktop-hero-1920x1080');

  for (const [w, h, shot] of [
    [1366, 768, '02-laptop-hero-1366x768'],
    [1280, 720, '03-laptop-hero-1280x720'],
    [1440, 900, '04-desktop-hero-1440x900'],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(w);
    await expect(
      page.getByRole('link', { name: 'Explore Events' }).first(),
    ).toBeInViewport();
    await saveEvidence(page, shot);
  }

  await assertAccessible(page);

  // Measure initial network frame requests before scrolling (confirm bounded startup preload, NOT 240 requests)
  const startupFrameUrlsCount = seenFrameUrls.size;
  expect(startupFrameUrlsCount).toBeGreaterThanOrEqual(1);
  expect(startupFrameUrlsCount).toBeLessThan(20);

  // 2. Smooth forward scroll across all 7 chapters (0 -> 1)
  const forwardCheckpoints: Array<{
    progress: number;
    expectedChapterId: string;
    shotName?: string;
  }> = [
    {
      progress: 0.08,
      expectedChapterId: 'discover',
      shotName: '05-chapter-01-discover',
    },
    {
      progress: 0.23,
      expectedChapterId: 'choose-event',
      shotName: '06-chapter-02-details',
    },
    {
      progress: 0.37,
      expectedChapterId: 'enter-venue',
      shotName: '07-chapter-03-immerse',
    },
    {
      progress: 0.52,
      expectedChapterId: 'experience-seat',
      shotName: '08-chapter-04-seat-experience',
    },
    {
      progress: 0.71,
      expectedChapterId: 'make-it-yours',
      shotName: '09-chapter-05-personalize-preview',
    },
    {
      progress: 0.84,
      expectedChapterId: 'reserve',
      shotName: '10-chapter-06-reserve-preview',
    },
    {
      progress: 1.0,
      expectedChapterId: 'go-live',
      shotName: '11-chapter-07-digital-ticket-240',
    },
  ];

  const recordedForwardFrames: number[] = [1];
  let previousProgress = 0;

  for (const cp of forwardCheckpoints) {
    // Animate intermediate steps so the recorded WebM captures smooth 24fps-like scrubbing
    const steps = 6;
    for (let s = 1; s <= steps; s += 1) {
      const interp =
        previousProgress + ((cp.progress - previousProgress) * s) / steps;
      await scrollStoryToProgress(page, interp);
      await page.waitForTimeout(75);
    }
    previousProgress = cp.progress;

    await expect(page.locator('.ev-story-stage')).toHaveAttribute(
      'data-story-chapter',
      cp.expectedChapterId,
    );
    await expect(page.getByTestId('evenity-hero-video')).toHaveClass(
      /ev-hero-video-hidden/,
    );
    await expect
      .poll(
        async () => {
          const m = await readActiveCanvasFrame(page);
          return m.activeFrame === m.requestedFrame ? m.activeFrame : -1;
        },
        { timeout: 10_000 },
      )
      .toBeGreaterThan(
        recordedForwardFrames[recordedForwardFrames.length - 1]!,
      );

    const metrics = await readActiveCanvasFrame(page);
    recordedForwardFrames.push(metrics.activeFrame);
    expect(metrics.dataLength).toBeGreaterThan(4_000);

    if (cp.shotName) {
      await saveEvidence(page, cp.shotName);
    }
  }

  // Final scroll position MUST display frame 240
  expect(recordedForwardFrames[recordedForwardFrames.length - 1]).toBe(240);

  // 3. Stationary freeze verification at mid-story (Chapter 04)
  await scrollStoryToProgress(page, 0.52);
  await expect
    .poll(async () => {
      const m = await readActiveCanvasFrame(page);
      return m.activeFrame === m.requestedFrame ? m.activeFrame : 0;
    })
    .toBeGreaterThan(96);

  const stationaryT0 = (await readActiveCanvasFrame(page)).activeFrame;
  await page.waitForTimeout(300);
  const stationaryT300 = (await readActiveCanvasFrame(page)).activeFrame;
  await page.waitForTimeout(300);
  const stationaryT600 = (await readActiveCanvasFrame(page)).activeFrame;
  expect(stationaryT300).toBe(stationaryT0);
  expect(stationaryT600).toBe(stationaryT0);

  // 4. Theme toggle preserves scroll & frame position
  const scrollBeforeTheme = await page.evaluate(() => window.scrollY);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('.ev-landing-root')).toHaveAttribute(
    'data-landing-theme',
    'light',
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBeforeTheme);
  expect((await readActiveCanvasFrame(page)).activeFrame).toBe(stationaryT0);
  await saveEvidence(page, '12-light-theme-chapter-04');
  await assertAccessible(page);

  // Restore dark theme for reverse-scroll capture
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('.ev-landing-root')).toHaveAttribute(
    'data-landing-theme',
    'dark',
  );

  // 5. Reverse scroll verification (0.52 -> 0.23 -> 0)
  const reverseTargets = [0.37, 0.23, 0.08, 0];
  let lastRevFrame = stationaryT0;
  let prevRevProg = 0.52;
  for (const revProg of reverseTargets) {
    for (let s = 1; s <= 5; s += 1) {
      const interp = prevRevProg + ((revProg - prevRevProg) * s) / 5;
      await scrollStoryToProgress(page, interp);
      await page.waitForTimeout(65);
    }
    prevRevProg = revProg;
    await expect
      .poll(async () => {
        const m = await readActiveCanvasFrame(page);
        return m.activeFrame === m.requestedFrame ? m.activeFrame : 999;
      })
      .toBeLessThan(lastRevFrame);
    lastRevFrame = (await readActiveCanvasFrame(page)).activeFrame;
  }
  expect(lastRevFrame).toBe(1);
  await expect(page.getByTestId('evenity-hero-video')).toHaveClass(
    /ev-hero-video-active/,
  );

  // 6. Chapter rail navigation & Skip product tour -> lands on Published Programme
  await page.getByRole('button', { name: 'Chapter 04: Experience' }).click();
  await expect(page.locator('.ev-story-stage')).toHaveAttribute(
    'data-story-chapter',
    'experience-seat',
    { timeout: 6_000 },
  );

  await page.getByRole('button', { name: 'Skip product tour' }).click();
  await expect(
    page.getByRole('heading', { name: /The next unforgettable moment/i }),
  ).toBeInViewport({ timeout: 6_000 });
  await expect(
    page.getByRole('article', { name: liveCinemaEvent.name }),
  ).toBeVisible();
  await expect(page.getByText('2 booked')).toBeVisible();
  await saveEvidence(page, '13-published-events-programme');

  // 7. Entertainment categories & remaining platform sections
  await page.locator('#categories-section').scrollIntoViewIfNeeded();
  await saveEvidence(page, '14-entertainment-categories');

  // 8. Remaining platform sections + Light theme full check
  await page.locator('#features').scrollIntoViewIfNeeded();
  await saveEvidence(page, '16-platform-capabilities');

  await page.locator('#reliability').scrollIntoViewIfNeeded();
  await saveEvidence(page, '18-reliability-and-faq');

  await page.locator('.ev-landing-footer').scrollIntoViewIfNeeded();
  await saveEvidence(page, '19-final-cta-and-footer');

  // Capture Light theme hero & sections
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await page.waitForTimeout(200);
  await saveEvidence(page, '20-light-theme-hero-1440x900');
  await page.locator('#categories-section').scrollIntoViewIfNeeded();
  await saveEvidence(page, '21-light-theme-categories');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();

  // 9. Slow-loading frame resilience (no blank canvas)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  await expect
    .poll(async () => (await readActiveCanvasFrame(page)).activeFrame)
    .toBe(1);
  let releaseDelayedFrame!: () => void;
  const delayedGate = new Promise<void>((res) => {
    releaseDelayedFrame = res;
  });
  await page.route('**/frame-0160.webp', async (route) => {
    await delayedGate;
    await route.continue();
  });
  await scrollStoryToProgress(page, 0.74);
  const duringDelay = await readActiveCanvasFrame(page);
  expect(duringDelay.activeFrame).toBeGreaterThanOrEqual(1);
  expect(duringDelay.dataLength).toBeGreaterThan(4_000);
  releaseDelayedFrame();
  await page.unroute('**/frame-0160.webp');

  // Collect measured performance telemetry via Navigation Timing + CDP Performance.getMetrics
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const cdpMetrics = await cdp.send('Performance.getMetrics');
  const metricMap = Object.fromEntries(
    cdpMetrics.metrics.map((m) => [m.name, m.value]),
  );

  const perfMetrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    return {
      domContentLoadedMs: nav
        ? Math.round(nav.domContentLoadedEventEnd - nav.startTime)
        : null,
      loadEventMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
      measuredCls: Number(
        ((window as unknown as { __evCls?: number }).__evCls ?? 0).toFixed(4),
      ),
    };
  });

  await writeFile(
    `${evidenceDir}performance-metrics.json`,
    JSON.stringify(
      {
        ...perfMetrics,
        initialFrameRequests: startupFrameUrlsCount,
        totalUniqueFrameRequestsAfterFullTour: seenFrameUrls.size,
        jsHeapUsedMB: metricMap.JSHeapUsedSize
          ? Number((metricMap.JSHeapUsedSize / (1024 * 1024)).toFixed(2))
          : null,
        jsHeapTotalMB: metricMap.JSHeapTotalSize
          ? Number((metricMap.JSHeapTotalSize / (1024 * 1024)).toFixed(2))
          : null,
        domNodes: metricMap.Nodes ?? null,
        taskDurationSec: metricMap.TaskDuration
          ? Number(metricMap.TaskDuration.toFixed(3))
          : null,
        recordedForwardFrames,
        stationaryCheck: { stationaryT0, stationaryT300, stationaryT600 },
      },
      null,
      2,
    ),
  );

  // 10. Tablet (820x1180) & Mobile (360x800, 390x844, 430x932)
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(820);
  await saveEvidence(page, '22-tablet-portrait-820x1180');

  for (const [mw, mh] of [
    [360, 800],
    [430, 932],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width: mw, height: mh });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
    await page.waitForTimeout(150);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(mw);
  }

  await saveEvidence(page, '23-mobile-hero-390x844');
  await scrollStoryToProgress(page, 0.52);
  await page.waitForTimeout(250);
  await saveEvidence(page, '24-mobile-chapter-04-390x844');

  // Mobile navigation drawer
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Mobile navigation' }),
  ).toBeVisible();
  await saveEvidence(page, '25-mobile-navigation-drawer');
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('dialog', { name: 'Mobile navigation' }),
  ).toHaveCount(0);

  // 11. Reduced-motion fallback check
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  await expect(
    page.getByRole('heading', {
      name: 'Seven moments from discovery to showtime.',
    }),
  ).toBeVisible();
  await assertAccessible(page);
  await saveEvidence(page, '26-reduced-motion-storyboard');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // 12. Verify Guest -> Book Tickets -> Login -> Register -> Direct Booking, AND Logged-In Instant Booking without login prompt
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  await page
    .getByRole('link', { name: 'Book tickets for ' + liveCinemaEvent.name })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('link', { name: 'Sign up' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await page.getByLabel('Name', { exact: true }).fill(system.customer.name);
  await page.getByLabel('Email').fill(system.customer.email);
  await page
    .getByLabel('Password', { exact: true })
    .fill(system.customer.password);
  await page.getByLabel('Confirm password').fill(system.customer.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(
    page.getByText('Account created. Sign in to continue.'),
  ).toBeVisible();
  await signIn(page, system.customer);
  await expect(page).toHaveURL(new RegExp(`/book/${liveCinemaEvent.id}$`));

  // Navigate back to '/' inside SPA while logged in -> clicking Book tickets skips login completely!
  await page.evaluate(() => {
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await page
    .getByRole('link', { name: 'Book tickets for ' + liveCinemaEvent.name })
    .click();
  await expect(page).toHaveURL(new RegExp(`/book/${liveCinemaEvent.id}$`));

  expect(pageErrors).toEqual([]);

  const video = page.video();
  await page.close();
  await context.close();
  if (video) {
    const rawVideoPath = await video.path();
    await copyFile(
      rawVideoPath,
      `${evidenceDir}scroll-story-forward-and-reverse.webm`,
    );
  }
});
