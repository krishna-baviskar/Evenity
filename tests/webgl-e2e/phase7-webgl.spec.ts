import { copyFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { bearer, expect, open, signIn, test } from '../e2e/system.ts';

const phase7MediaDir = fileURLToPath(
  new URL('../../docs/screenshots/phase7/', import.meta.url),
);

async function saveShot(
  page: Page,
  name: string,
  options: { fullPage?: boolean } = {},
) {
  if (process.env.EVENITY_CAPTURE_PHASE7 !== '1') return;
  await mkdir(phase7MediaDir, { recursive: true });
  await page.waitForTimeout(450);
  await page.screenshot({
    path: phase7MediaDir + name + '.png',
    fullPage: options.fullPage ?? false,
  });
}

async function verifyNonBlankWebglCanvas(
  page: Page,
  containerSelector: string,
) {
  const canvas = page.locator(`${containerSelector} canvas`).first();
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(350);

  const metrics = await canvas.evaluate((el) => {
    const htmlCanvas = el as HTMLCanvasElement;
    const dataUrl = htmlCanvas.toDataURL('image/png');
    return {
      width: htmlCanvas.width,
      height: htmlCanvas.height,
      dataLength: dataUrl.length,
    };
  });

  expect(metrics.width).toBeGreaterThan(200);
  expect(metrics.height).toBeGreaterThan(120);
  expect(metrics.dataLength).toBeGreaterThan(2_500);
}

async function checkAccessibility(page: Page) {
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

test('previews all six 3D venue worlds on the public landing page and adapts cleanly on mobile', async ({
  page,
  system,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await open(page, system, '/');
  await expect(
    page.getByRole('heading', {
      name: /Some moments can't be watched/i,
    }),
  ).toBeVisible();
  const stage = page.locator('.venue-stage-container');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(stage).toHaveAttribute('data-experience-mode', 'performance');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(stage).toHaveAttribute('data-experience-mode', 'cinematic');

  await verifyNonBlankWebglCanvas(page, '.venue-canvas-frame');
  await checkAccessibility(page);
  await saveShot(page, 'public-immersive-landing');

  const venueTabs: ReadonlyArray<[string, string]> = [
    ['Concerts', 'concert-arena'],
    ['Theatre', 'theatre'],
    ['Sports', 'sports-stadium'],
    ['Conferences', 'conference'],
    ['Festivals', 'festival'],
  ];

  for (const [tabLabel, shotName] of venueTabs) {
    await page.getByRole('tab', { name: tabLabel }).click();
    await verifyNonBlankWebglCanvas(page, '.venue-canvas-frame');
    await saveShot(page, shotName);
  }

  // Mobile 390x844 responsive 3D viewport check
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Cinema' }).click();
  await verifyNonBlankWebglCanvas(page, '.venue-canvas-frame');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await saveShot(page, 'mobile-3d-experience');

  expect(pageErrors).toEqual([]);

  if (process.env.EVENITY_CAPTURE_PHASE7 === '1') {
    const video = page.video();
    if (video) {
      await page.close();
      const recordedPath = await video.path();
      await mkdir(phase7MediaDir, { recursive: true });
      await copyFile(
        recordedPath,
        phase7MediaDir + 'landing-six-venues-3d.webm',
      );
    }
  }
});

test('configures an assigned-seating 3D cinema, inspects first-person sightlines, books exact seats and experiences post-booking live 3D showtime', async ({
  page,
  system,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await system.register(system.customer);
  const adminToken = await system.token(system.operator);

  // Create a real Cinema Premiere event and configure persistent assigned seating
  const cinemaEvent = await system.createEvent({
    eventCode: 'IMAX-900',
    name: 'Horizon Storm IMAX Premiere',
    venue: 'Evenity Obsidian IMAX Hall, Mumbai',
    category: 'cinema',
    dateTime: '2027-02-14T14:30:00.000Z',
    ticketPriceMinor: 55000,
    seatsAvailable: 48,
  });

  const venueResp = await system.api.put(
    `/api/events/${cinemaEvent.id}/venue`,
    {
      headers: bearer(adminToken),
      data: {
        bookingMode: 'ASSIGNED_SEATING',
        venueType: 'cinema',
        blocks: [
          {
            id: 'left',
            label: 'Left Wing',
            rowLabels: ['A', 'B', 'C', 'D'],
            seatsPerRow: 3,
            seatNumberStart: 1,
            seatClass: 'classic',
          },
          {
            id: 'centre',
            label: 'Centre Orchestra',
            rowLabels: ['A', 'B', 'C', 'D'],
            seatsPerRow: 6,
            seatNumberStart: 4,
            seatClass: 'prime',
          },
          {
            id: 'right',
            label: 'Right Wing',
            rowLabels: ['A', 'B', 'C', 'D'],
            seatsPerRow: 3,
            seatNumberStart: 10,
            seatClass: 'recliner',
          },
        ],
      },
    },
  );
  expect(venueResp.status()).toBe(200);

  // Administrator previews the 3D Venue Builder first
  await open(page, system, `/admin/events/${cinemaEvent.id}/edit`);
  await verifyNonBlankWebglCanvas(page, '.auth-portal-canvas');
  await signIn(page, system.operator);
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeVisible();
  const studio = page.getByRole('region', { name: 'Auditorium preview' });
  await expect(studio.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Seating layout' }).click();
  await verifyNonBlankWebglCanvas(page, '.venue-canvas-frame');
  await expect(
    page.getByRole('status', { name: 'Layout seat count' }),
  ).toContainText('48 seats');
  const panel = page.getByRole('complementary', { name: 'Event editor' });
  const stage = await studio.boundingBox();
  expect(stage!.x + stage!.width).toBeLessThanOrEqual(
    (await panel.boundingBox())!.x + 1,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(studio.locator('canvas')).toBeInViewport({ ratio: 1 });
  expect(
    (await studio.boundingBox())!.y + (await studio.boundingBox())!.height,
  ).toBeLessThanOrEqual((await panel.boundingBox())!.y + 1);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await checkAccessibility(page);
  await saveShot(page, 'admin-venue-builder', { fullPage: true });
  await page.getByRole('button', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();

  // Customer signs in and enters the 3D Cinema booking workspace via SPA navigation
  await signIn(page, system.customer);
  await expect(
    page.getByRole('heading', { name: 'Upcoming events' }),
  ).toBeVisible();
  await page
    .getByRole('link', {
      name: 'Book tickets for ' + cinemaEvent.name,
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('heading', { name: cinemaEvent.name }),
  ).toBeVisible();
  await verifyNonBlankWebglCanvas(page, '.venue-canvas-frame');
  await checkAccessibility(page);
  await saveShot(page, 'cinema-overview');

  // Switch to View Quality Heatmap
  await page.getByRole('radio', { name: 'View quality' }).click();
  await expect(page.getByText('Geometric view estimate')).toBeVisible();
  await saveShot(page, 'seat-quality-heatmap');

  // Request 2 contiguous seats via Smart Seat Finder
  const qty = page.getByRole('textbox', {
    name: 'Ticket quantity',
    exact: true,
  });
  await qty.fill('2');
  await page.getByRole('button', { name: 'Best seats for me' }).click();
  await page.getByRole('button', { name: 'Recommend 2 seats' }).click();
  await expect(page.getByText(/adjacent available seats/i)).toBeVisible();
  await saveShot(page, 'smart-seat-recommendations');

  // Enter First-Person Cinema Seat View before booking
  await page.getByRole('button', { name: 'View from seat' }).click();
  await page.waitForTimeout(850);
  await saveShot(page, 'cinema-first-person-seat');

  // Measure live browser frame interval across 20 animation frames
  const avgFrameMs = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let frames = 0;
        const start = performance.now();
        function step() {
          frames += 1;
          if (frames >= 20) {
            resolve((performance.now() - start) / frames);
            return;
          }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      }),
  );
  expect(avgFrameMs).toBeLessThan(120);

  await page.getByRole('button', { name: 'Back to hall' }).click();
  await expect(page.locator('.cin-seat-marker')).toBeVisible();
  // Review and confirm authoritative assigned-seat booking
  await page.getByRole('button', { name: 'Book 2 seats' }).click();
  await expect(
    page.getByRole('heading', { name: 'Review your booking' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Confirm booking' }).click();

  await expect(
    page.getByRole('heading', { name: 'Booking confirmed' }),
  ).toBeVisible();
  await saveShot(page, 'confirmed-booking', { fullPage: true });
  const receipt = page.getByRole('dialog', { name: 'Booking confirmed' });
  const bookingId = await receipt.locator('code').innerText();
  const panelColor = await receipt
    .locator('.cin-reference')
    .evaluate((reference) => getComputedStyle(reference).backgroundColor);
  await page.getByRole('button', { name: 'View ticket' }).click();
  await verifyNonBlankWebglCanvas(page, '.ticket-3d-canvas-frame');
  const viewer = page.getByRole('dialog', { name: 'Your ticket' });
  await expect(viewer.locator('.post-booking-showcase')).toHaveCSS(
    'background-color',
    panelColor,
  );
  await checkAccessibility(page);
  await saveShot(page, 'ticket-3d-reveal');

  const experience = viewer.getByRole('link', {
    name: /Experience from your booked seat/i,
  });
  const path = '/bookings/' + bookingId + '/experience';
  await expect(experience).toHaveAttribute('href', path);
  await experience.click();
  await expect(page).toHaveURL(system.base + path);
  await verifyNonBlankWebglCanvas(page, '.cin-booked-room .cin-hall');
  const quality = page.getByRole('complementary', {
    name: 'Booked seat view quality',
  });
  const reserved = await system.database.bookingSeat.findMany({
    where: { bookingId },
    select: { seatId: true },
  });
  const options = quality
    .getByRole('combobox', { name: 'Booked seat' })
    .locator('option');
  expect((await options.allTextContents()).sort()).toEqual(
    reserved.map((seat) => seat.seatId).sort(),
  );
  await expect(page.locator('.cin-hall canvas')).toHaveAttribute(
    'aria-label',
    /from your seat/i,
  );
  await page.waitForTimeout(850);
  await saveShot(page, 'post-booking-live-seat-3d');

  await page.getByRole('button', { name: 'Back to hall' }).click();
  const bookedSeat = await quality.getByRole('combobox').inputValue();
  await expect(page.locator('.cin-seat-marker')).toHaveText('✓ ' + bookedSeat);
  await page.getByRole('button', { name: 'View from booked seat' }).click();
  await expect(page.locator('.cin-seat-marker')).toHaveCount(0);
  expect(pageErrors).toEqual([]);

  if (process.env.EVENITY_CAPTURE_PHASE7 === '1') {
    const video = page.video();
    if (video) {
      await page.close();
      const recordedPath = await video.path();
      await mkdir(phase7MediaDir, { recursive: true });
      await copyFile(
        recordedPath,
        phase7MediaDir + 'booking-and-post-booking-live-3d.webm',
      );
    }
  }
});
