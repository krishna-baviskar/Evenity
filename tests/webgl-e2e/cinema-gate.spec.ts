import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';

import { auditBookingIntegrity } from '../../apps/api/src/bookings/integrity-audit.ts';
import { createCinemaLayout } from '../../apps/web/src/spatial/cinema/cinema-layout.ts';
import {
  CINEMA_VENUE_CONFIG,
  type SeatingBlockConfig,
} from '../../apps/web/src/spatial/venue-engine.ts';
import { bearer, expect, open, signIn, test } from '../e2e/system.ts';

const directory = fileURLToPath(
  new URL('../../docs/screenshots/cinema-gate/', import.meta.url),
);
async function capture(page: Page, name: string) {
  if (process.env.EVENITY_CAPTURE_CINEMA !== '1') return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: directory + name + '.png',
    animations: 'disabled',
  });
}

async function previewBrightness(preview: Locator) {
  const png = await preview.screenshot({ scale: 'css' });
  return preview.page().evaluate(async (encoded) => {
    const captured = new Image();
    captured.src = 'data:image/png;base64,' + encoded;
    await captured.decode();
    const sample = document.createElement('canvas');
    sample.width = 128;
    sample.height = 72;
    const ctx = sample.getContext('2d')!;
    ctx.drawImage(captured, 0, 0, sample.width, sample.height);
    const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
    let bright = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i]! > 70 && pixels[i + 3]! > 200) bright++;
    return bright;
  }, png.toString('base64'));
}

async function measureOverview(canvas: Locator) {
  return canvas.evaluate(async (element) => {
    const gl = (element as HTMLCanvasElement).getContext('webgl2')!;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debug
      ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
      : 'undisclosed';
    let calls = 0;
    const countDraw =
      <Args extends unknown[]>(draw: (...args: Args) => void) =>
      (...args: Args) => {
        calls++;
        draw.apply(gl, args);
      };
    const draw = gl.drawElements,
      arrays = gl.drawArrays;
    const instances = gl.drawElementsInstanced,
      arrayInstances = gl.drawArraysInstanced;
    gl.drawElements = countDraw(draw);
    gl.drawArrays = countDraw(arrays);
    gl.drawElementsInstanced = countDraw(instances);
    gl.drawArraysInstanced = countDraw(arrayInstances);
    const intervals: number[] = [],
      draws: number[] = [];
    try {
      let previous = await new Promise<number>(requestAnimationFrame);
      let warmed = 0;
      while (intervals.length < 60) {
        calls = 0;
        const now = await new Promise<number>(requestAnimationFrame);
        if (!calls) continue;
        if (warmed++ >= 5) {
          intervals.push(now - previous);
          draws.push(calls);
        }
        previous = now;
      }
    } finally {
      gl.drawElements = draw;
      gl.drawArrays = arrays;
      gl.drawElementsInstanced = instances;
      gl.drawArraysInstanced = arrayInstances;
    }
    intervals.sort((a, b) => a - b);
    draws.sort((a, b) => a - b);
    return {
      renderer,
      samples: draws.length,
      medianMs: intervals[29],
      p95Ms: intervals[56],
      minDraws: draws[0],
      medianDraws: draws[29],
      maxDraws: draws.at(-1),
    };
  });
}

test('reviews the twelve-row cinema in a single viewport and reserves the inspected seats through PostgreSQL', async ({
  page,
  system,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const event = await system.createEvent({
    eventCode: 'TIDE-126',
    name: 'After the Tide',
    venue: 'Meridian Cinema, Mumbai',
    category: 'cinema',
    dateTime: '2027-02-20T14:00:00.000Z',
    ticketPriceMinor: 55000,
    seatsAvailable: 216,
  });
  const demo = createCinemaLayout(CINEMA_VENUE_CONFIG, null).config;
  const blocks = demo.blocks.flatMap((block) => {
    return [
      [0, 4, 'classic'],
      [4, 9, 'prime'],
      [9, 12, 'recliner'],
    ].map(
      ([start, end, tier]) =>
        ({
          ...block,
          id: block.id + '-' + tier,
          rowLabels: block.rowLabels.slice(Number(start), Number(end)),
          defaultClass: tier,
          origin: [
            block.origin[0],
            block.origin[1] + Number(start) * block.elevationStep,
            block.origin[2] + Number(start) * block.rowSpacing,
          ],
        }) as SeatingBlockConfig,
    );
  });
  const response = await system.api.put('/api/events/' + event.id + '/venue', {
    headers: bearer(await system.token(system.operator)),
    data: {
      bookingMode: 'ASSIGNED_SEATING',
      venueType: 'cinema',
      venueConfig: { ...demo, blocks },
      blocks: blocks.map((b) => ({
        id: b.id,
        label: b.label,
        rowLabels: b.rowLabels,
        seatClass: b.defaultClass,
        seatsPerRow: b.seatsPerRow,
        seatNumberStart: b.seatNumberStart,
      })),
    },
  });
  expect(response.status()).toBe(200);
  await system.register(system.secondCustomer);
  const reserved = ['B6', 'B7', 'C13', 'E10', 'E11', 'G3', 'H12', 'K16'];
  const prior = await system.api.post('/api/events/' + event.id + '/book', {
    headers: bearer(await system.token(system.secondCustomer)),
    data: { tickets: reserved.length, seatIds: reserved },
  });
  expect(prior.status()).toBe(201);
  await system.register(system.customer);
  await open(page, system, '/book/' + event.id);
  await signIn(page, system.customer);
  const hall = page.getByRole('region', { name: 'Cinema auditorium' });
  const canvas = hall.locator('canvas');
  await expect(canvas).toBeVisible();
  const preview = page.getByLabel('Live view from seat camera');
  await expect
    .poll(() => previewBrightness(preview), { timeout: 18000 })
    .toBeGreaterThan(850);
  await page.mouse.move(5, 5);
  await expect(canvas).toHaveCSS('height', '900px');
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
    900,
  );
  await capture(page, '01-overview');
  if (process.env.EVENITY_MEASURE_CINEMA === '1') {
    console.info(
      'Cinematic overview with compact preview',
      await measureOverview(canvas),
    );
    const profile = page.getByRole('button', {
      name: 'Profile and experience mode',
    });
    await profile.click();
    await page.getByRole('radio', { name: 'Performance' }).click();
    await profile.click();
    await expect.poll(() => previewBrightness(preview)).toBeGreaterThan(850);
    console.info(
      'Performance overview with compact preview',
      await measureOverview(canvas),
    );
    await profile.click();
    await page.getByRole('radio', { name: 'Cinematic' }).click();
    await profile.click();
  }
  let hit = false;
  for (const y of [600, 555, 510, 660, 460, 735]) {
    for (const x of [660, 732, 625, 690, 780, 840]) {
      await page.mouse.move(x, y);
      const tip = page.getByRole('tooltip');
      if (
        (await tip.isVisible()) &&
        (await tip.textContent())?.includes('Available')
      ) {
        hit = true;
        break;
      }
    }
    if (hit) break;
  }
  expect(hit, 'A pointer can inspect a visible seat in the hall').toBe(true);
  await capture(page, '02-hover');
  const hovered = (
    await page.getByRole('tooltip').locator('strong').innerText()
  ).split(' · ')[0]!;
  await expect(page.locator('.cin-preview-caption')).toContainText(
    'Seat ' + hovered,
  );
  await page.mouse.down();
  await page.mouse.up();
  await expect(
    page.getByRole('button', { name: 'Remove seat ' + hovered, exact: true }),
  ).toBeVisible();
  await page.mouse.move(5, 5);
  await capture(page, '03-selection');
  const seatList = page.getByRole('button', { name: 'Seat list', exact: true });
  await seatList.focus();
  await page.keyboard.press('Enter');
  const list = page.getByRole('dialog', { name: 'Seat list' });
  await expect(
    list.getByRole('button', { name: new RegExp('^Seat ' + hovered + ',') }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(seatList).toBeFocused();
  await page.getByRole('radio', { name: 'View quality' }).click();
  await capture(page, '04-view-quality');
  await page.getByRole('button', { name: 'Expand preview' }).click();
  await expect
    .poll(() => preview.evaluate((el) => el.getBoundingClientRect().width))
    .toBeGreaterThan(500);
  await expect
    .poll(() => previewBrightness(preview), { timeout: 18000 })
    .toBeGreaterThan(850);
  await capture(page, '05-live-preview');
  await page.getByRole('button', { name: 'Reduce preview' }).click();
  await page.getByRole('radio', { name: 'Classes' }).click();
  await page.getByRole('button', { name: 'View from seat' }).click();
  await expect(
    page.getByRole('button', { name: 'Back to hall' }),
  ).toBeVisible();
  await page.waitForTimeout(1200);
  await capture(page, '06-seated');
  await page.getByRole('button', { name: 'Back to hall' }).click();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await page.waitForTimeout(1100);
  await expect(
    page.getByRole('button', { name: 'Remove seat ' + hovered, exact: true }),
  ).toBeVisible();
  await capture(page, '07-light');
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [768, 1024],
    [430, 932],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await expect(
      page.getByRole('button', { name: 'Book 1 seat' }),
    ).toBeInViewport();
    if (width < height) {
      await expect
        .soft(
          page.getByRole('button', { name: 'Open reservation' }),
          `The hall has a collapsed booking sheet at ${width} × ${height}`,
        )
        .toBeInViewport({ ratio: 1 });
      await expect
        .soft(
          page.getByRole('button', { name: 'Hide preview' }),
          `The complete preview control is reachable at ${width} × ${height}`,
        )
        .toBeInViewport({ ratio: 1 });
    }
    if (width === 768) await capture(page, '12-tablet-hall');
  }
  await capture(page, '11-mobile-hall');
  await page.getByRole('button', { name: 'Open reservation' }).click();
  await capture(page, '10-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });
  const original = await canvas.elementHandle();
  await page.getByRole('button', { name: 'Book 1 seat' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Review your booking' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Back to seats' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Book 1 seat' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('dialog', { name: 'Review your booking' }),
  ).toBeVisible();
  await capture(page, '08-review');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  const receipt = page.getByRole('dialog', { name: 'Booking confirmed' });
  await expect(receipt).toContainText(hovered);
  await capture(page, '09-confirmation');
  expect(await original?.evaluate((el) => el.isConnected)).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations.map((v) => v.id),
  ).toEqual([]);
  const committed = await system.database.booking.findFirstOrThrow({
    where: { id: await receipt.locator('code').innerText() },
    include: {
      bookingSeats: { select: { seatId: true } },
      activeSeats: { select: { seatId: true } },
      event: { select: { seatsAvailable: true } },
    },
  });
  expect(committed.status).toBe('CONFIRMED');
  expect(committed.eventId).toBe(event.id);
  expect(committed.bookingSeats).toEqual([{ seatId: hovered }]);
  expect(committed.activeSeats).toEqual([{ seatId: hovered }]);
  expect(committed.event.seatsAvailable).toBe(216 - reserved.length - 1);
  expect(committed.totalPriceMinor).toBe(55000n);
  expect(await auditBookingIntegrity(system.database)).toMatchObject({
    ok: true,
    eventsChecked: '4',
    bookingsChecked: '2',
  });
  expect(errors).toEqual([]);
});

test('previews a configured general-admission cinema and books only the ticket quantity', async ({
  page,
  system,
}) => {
  const event = await system.createEvent({
    eventCode: 'MATINEE-31',
    name: 'Morning Matinée',
    venue: 'Gallery Room',
    category: 'cinema',
    dateTime: '2027-02-21T05:00:00.000Z',
    ticketPriceMinor: 35000,
    seatsAvailable: 10,
  });
  const configured = await system.api.put(
    '/api/events/' + event.id + '/venue',
    {
      headers: bearer(await system.token(system.operator)),
      data: {
        bookingMode: 'GENERAL_ADMISSION',
        venueType: 'cinema',
        blocks: [
          {
            id: 'gallery',
            label: 'Gallery',
            idPrefix: 'G-',
            rowLabels: ['R'],
            seatsPerRow: 3,
            seatClass: 'prime',
          },
        ],
      },
    },
  );
  expect(configured.status()).toBe(200);
  await system.register(system.customer);
  await open(page, system, '/events/' + event.id);
  await signIn(page, system.customer);
  await page.getByRole('button', { name: 'Seat list', exact: true }).click();
  const list = page.getByRole('dialog', { name: 'Seat list' });
  const sightline = list.getByRole('button', {
    name: 'Seat G-R2, Prime, example view',
  });
  await expect(sightline).toBeVisible();
  await sightline.click();
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.cin-preview-caption')).toContainText('View G-R2');
  await page.getByRole('button', { name: 'Increase ticket quantity' }).click();
  await page.getByRole('button', { name: 'Book 2 tickets' }).click();
  const review = page.getByRole('dialog', { name: 'Review your booking' });
  await expect(review).toContainText('General admission');
  const bookingRequest = page.waitForRequest(
    (req) =>
      req.method() === 'POST' &&
      req.url().endsWith('/api/events/' + event.id + '/book'),
  );
  await review.getByRole('button', { name: 'Confirm booking' }).click();
  expect((await bookingRequest).postDataJSON()).toEqual({ tickets: 2 });
  const receipt = page.getByRole('dialog', { name: 'Booking confirmed' });
  await expect(receipt).toBeVisible();
  expect(
    await system.database.booking.findUniqueOrThrow({
      where: { id: await receipt.locator('code').innerText() },
      select: {
        eventId: true,
        ticketQuantity: true,
        totalPriceMinor: true,
        status: true,
        bookingSeats: true,
        event: { select: { seatsAvailable: true } },
      },
    }),
  ).toEqual({
    eventId: event.id,
    ticketQuantity: 2,
    totalPriceMinor: 70000n,
    status: 'CONFIRMED',
    bookingSeats: [],
    event: { seatsAvailable: 8 },
  });
});
