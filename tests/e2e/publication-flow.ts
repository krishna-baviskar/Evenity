import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { EventResponse } from '@evenity/contracts';
import type { Page } from '@playwright/test';
import { expect, open, signIn, test } from './system.ts';

const evidenceFolder = new URL(
  '../../docs/screenshots/publication/',
  import.meta.url,
);

async function capturePublication(page: Page, name: string) {
  if (process.env.EVENITY_CAPTURE_PUBLICATION !== '1') return;
  await mkdir(evidenceFolder, { recursive: true });
  await page.screenshot({
    path: fileURLToPath(new URL(name + '.png', evidenceFolder)),
    animations: 'disabled',
  });
}

async function captureSiteReference(page: Page, name: string) {
  if (process.env.EVENITY_CAPTURE_REFERENCES !== '1') return;
  const directory = new URL(
    '../../docs/design-references/final/',
    import.meta.url,
  );
  await mkdir(directory, { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (name === '01-customer-booking') {
    await expect
      .poll(
        async () =>
          page
            .locator('.cin-hall canvas')
            .first()
            .evaluate((canvas) => {
              const sample = document.createElement('canvas');
              sample.width = 40;
              sample.height = 24;
              const context = sample.getContext('2d')!;
              context.drawImage(canvas as HTMLCanvasElement, 0, 0, 40, 24);
              const data = context.getImageData(0, 0, 40, 24).data;
              let bright = 0;
              for (let i = 0; i < data.length; i += 4) {
                if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) > 70)
                  bright++;
              }
              return bright;
            }),
        { timeout: 30000 },
      )
      .toBeGreaterThan(30);
  }
  await page.screenshot({
    path: fileURLToPath(new URL(name + '.png', directory)),
    animations: 'disabled',
  });
}

export function verifyPublication(rendering: 'WebGL' | 'accessible') {
  const captureRun =
    rendering === 'WebGL' && process.env.EVENITY_CAPTURE_PUBLICATION === '1';
  const videoSize = { width: 1280, height: 800 };
  if (captureRun) test.use({ video: { mode: 'on', size: videoSize } });
  test.describe(rendering, () => {
    test('publishes, discovers and reserves the same performance in separate sessions', async ({
      page,
      browser,
      system,
    }) => {
      const context = await browser.newContext({
        timezoneId: 'Asia/Kolkata',
        viewport: { width: 1440, height: 900 },
        ...(captureRun && {
          recordVideo: {
            dir: test.info().outputPath('customer-video'),
            size: videoSize,
          },
        }),
      });
      try {
        const buyer = await context.newPage();
        await system.register(system.customer);
        await open(buyer, system, '/events');
        await signIn(buyer, system.customer);
        await expect(buyer.getByRole('article').first()).toBeVisible();
        await open(page, system, '/admin');
        await signIn(page, system.operator);
        await page.getByRole('link', { name: 'Create event' }).click();
        const name = 'An Evening in Amber';
        const code = 'AMBER-' + randomUUID().slice(0, 8).toUpperCase();
        const schedule = await page.evaluate(() => {
          const day = new Date(Date.now() + 7 * 86400000)
            .toISOString()
            .slice(0, 10);
          return { local: day + 'T19:30', utc: day + 'T14:00:00.000Z' };
        });
        await page.getByLabel('Event name').fill(name);
        await page.getByLabel('Event code').fill(code);
        await page
          .getByLabel('Venue', { exact: true })
          .fill('Lantern Theatre, Mumbai');
        await page.getByLabel('Category').fill('theatre');
        await page.getByText('Programme details', { exact: true }).click();
        await page.getByLabel('City', { exact: true }).fill('Mumbai');
        await page.getByLabel('Language', { exact: true }).fill('Marathi');
        await page
          .getByLabel('Synopsis', { exact: true })
          .fill('An intimate chamber performance.');
        await page.getByLabel('Event date and time').fill(schedule.local);
        await page.getByLabel('Ticket price (₹)').fill('798.25');
        await page.getByRole('button', { name: 'Seating layout' }).click();
        await page
          .getByLabel('Venue architecture type')
          .selectOption('theatre');
        await page
          .getByLabel('Seating reservation mode')
          .selectOption('ASSIGNED_SEATING');
        await page.getByLabel('Row labels (comma-separated)').fill('A, B');
        await page.getByLabel('Centre seats per row').fill('3');
        const created = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === '/api/events' &&
            response.request().method() === 'POST',
        );
        await page.getByRole('button', { name: 'Publish event' }).click();
        const response = await created;
        expect(response.status()).toBe(201);
        const { event } = (await response.json()) as EventResponse;
        const record = await system.database.event.findUniqueOrThrow({
          where: { eventCode: code },
        });
        expect(record).toMatchObject({
          id: event.id,
          name,
          dateTime: new Date(schedule.utc),
          bookingMode: 'ASSIGNED_SEATING',
          totalCapacity: 14,
          seatsAvailable: 14,
          ticketPriceMinor: 79825,
          deletedAt: null,
        });
        expect(
          await system.database.eventSeat.count({
            where: { eventId: event.id },
          }),
        ).toBe(14);
        const selected = page.getByRole('complementary', {
          name: 'Selected event',
        });
        await expect(selected.getByRole('heading', { name })).toBeVisible();
        await expect(selected.getByText(code)).toBeVisible();
        await selected.getByRole('button', { name: 'Preview venue' }).click();
        const adminPreview = page.getByRole('dialog', { name });
        await expect(
          adminPreview.getByLabel('Layout seat count'),
        ).toContainText('14 seats');
        await adminPreview.getByRole('button', { name: 'Close' }).click();
        if (rendering === 'WebGL')
          await captureSiteReference(page, '03-admin-command-centre');
        if (captureRun) await capturePublication(page, 'published');
        const refresh = buyer.getByRole('button', { name: 'Refresh events' });
        await expect(refresh).toBeVisible();
        await refresh.click();
        const featured = buyer.getByRole('region', { name: 'Featured events' });
        await expect(featured.getByText(name, { exact: true })).toBeVisible();
        await featured.getByRole('button', { name: 'View details' }).click();
        const details = buyer.getByRole('dialog', { name });
        await expect(
          details.getByText('An intimate chamber performance.'),
        ).toBeVisible();
        await details
          .getByRole('button', { name: 'Experience venue' })
          .click({ timeout: 5000 });
        const preview = details.getByRole('region', {
          name: 'Auditorium preview',
        });
        await expect(preview.getByLabel('Layout seat count')).toContainText(
          '14 seats',
        );
        if (rendering === 'WebGL') {
          await expect(preview.locator('canvas')).toBeVisible();
          if (process.env.EVENITY_CAPTURE_DISCOVERY === '1') {
            await details.screenshot({
              path: 'docs/screenshots/discovery/venue-preview.png',
              animations: 'disabled',
            });
          }
          await preview
            .getByRole('button', { name: 'Plan', exact: true })
            .click();
        }
        await expect(
          preview.getByRole('img', { name: 'Seating plan with 14 seats' }),
        ).toBeVisible();
        await details
          .getByRole('button', { name: 'Close', exact: true })
          .click();

        await expect(
          buyer.getByRole('link', { name: /Command centre/i }),
        ).toHaveCount(0);
        if (rendering === 'WebGL') {
          await captureSiteReference(buyer, '02-customer-events');
          await capturePublication(buyer, 'discovery');
        }
        const eventCard = buyer.getByRole('article', { name, exact: true });
        const heart = eventCard.getByRole('button', {
          name: 'Favourite ' + name,
        });
        await heart.click();
        await expect(heart).toHaveAttribute('aria-pressed', 'true');
        await buyer
          .getByRole('link', { name: 'Favourites', exact: true })
          .click();
        await expect(
          buyer.getByRole('heading', { name: 'Favourites', exact: true }),
        ).toBeVisible();
        await expect(eventCard).toBeVisible();
        await heart.click();
        await expect(
          buyer.getByRole('heading', { name: 'No upcoming favourites' }),
        ).toBeVisible();
        await buyer
          .getByRole('link', { name: 'Discover events', exact: true })
          .click();
        await buyer.getByRole('button', { name: 'Select City' }).click();
        await buyer
          .getByRole('button', { name: 'Mumbai', exact: true })
          .click();
        await buyer.getByRole('button', { name: 'Advanced filters' }).click();
        await buyer.getByLabel('Event name').fill(name);
        await buyer.getByLabel('Event code', { exact: true }).fill(code);
        await buyer.getByRole('button', { name: 'Apply filters' }).click();
        await expect(buyer.getByRole('article')).toHaveCount(1);
        const bookingLink = eventCard.getByRole('link', {
          name: 'Book tickets for ' + name,
        });
        await expect(bookingLink).toHaveAttribute('href', '/book/' + event.id);
        await bookingLink.click();
        await expect(
          buyer.getByRole('heading', { name, exact: true }),
        ).toBeVisible();
        const panel = buyer.getByRole('complementary', {
          name: 'Ticket reservation panel',
        });
        await expect(panel.getByText('14 seats available')).toBeVisible();
        if (rendering === 'WebGL') {
          await expect(
            buyer.locator('.venue-canvas-frame canvas').first(),
          ).toBeVisible();
          await captureSiteReference(buyer, '01-customer-booking');
          await buyer
            .getByRole('button', { name: 'Seat list', exact: true })
            .click();
          await buyer
            .getByRole('dialog', { name: 'Seat list' })
            .getByLabel('Row', { exact: true })
            .selectOption('A');
        }
        const assignedSeat = buyer.getByRole('button', { name: /^Seat C-A1,/ });
        await assignedSeat.click();
        await expect(assignedSeat).toHaveAttribute('aria-pressed', 'true');
        if (rendering === 'WebGL') {
          await buyer
            .getByRole('button', { name: 'Done', exact: true })
            .click();
          await buyer.evaluate(() => window.scrollTo(0, 0));
          await capturePublication(buyer, 'booking');
          await buyer.getByRole('button', { name: 'View from seat' }).click();
          const hall = buyer.getByRole('button', { name: 'Back to hall' });
          await expect(hall).toBeVisible();
          await hall.click();
        }
        await panel
          .getByRole('button', {
            name: rendering === 'WebGL' ? 'Book 1 seat' : 'Review booking',
          })
          .click();
        const review =
          rendering === 'WebGL'
            ? buyer.getByRole('dialog', { name: 'Review your booking' })
            : panel;
        await expect(
          review.getByText('₹798.25', { exact: true }).last(),
        ).toBeVisible();
        await review.getByRole('button', { name: 'Confirm booking' }).click();
        await expect(
          buyer.getByRole('heading', { name: 'Booking confirmed' }),
        ).toBeVisible();
        const booking = await system.database.booking.findFirstOrThrow({
          where: { eventId: event.id },
        });
        expect(booking).toMatchObject({
          status: 'CONFIRMED',
          ticketQuantity: 1,
          totalPriceMinor: 79825n,
        });
        const seat = () =>
          system.database.eventSeat.findUniqueOrThrow({
            where: { eventId_seatId: { eventId: event.id, seatId: 'C-A1' } },
          });
        expect((await seat()).activeBookingId).toBe(booking.id);
        const reserved = await system.database.event.findUniqueOrThrow({
          where: { id: event.id },
        });
        expect(reserved.seatsAvailable).toBe(13);
        if (rendering === 'WebGL')
          await capturePublication(buyer, 'confirmation');
        await page.getByRole('button', { name: 'Refresh inventory' }).click();
        const row = page.getByRole('row', { name: new RegExp(name) });
        await expect(
          row.getByRole('cell', { name: '13', exact: true }),
        ).toBeVisible();
        await expect(
          page
            .getByRole('region', { name: 'Upcoming inventory' })
            .getByText('2%'),
        ).toBeVisible();
        if (rendering === 'WebGL') {
          await page.evaluate(() => window.scrollTo(0, 0));
          await capturePublication(page, 'command-centre');
        }
        await buyer.getByRole('link', { name: 'View My Bookings' }).click();
        await buyer.reload();
        await signIn(buyer, system.customer);
        const ticket = buyer.getByRole('article', { name, exact: true });
        await expect(ticket.getByText(booking.id)).toBeVisible();
        await expect(ticket.getByText(/C-A1/).first()).toBeVisible();
        if (captureRun) await capturePublication(buyer, 'wallet');
        await ticket.getByRole('link', { name: 'Experience in 3D' }).click();
        await expect(buyer).toHaveURL(
          system.base + '/bookings/' + booking.id + '/experience',
        );
        const seatView = buyer.getByRole('complementary', {
          name: 'Booked seat view quality',
        });
        await expect(seatView.getByText('C-A1', { exact: true })).toBeVisible();
        await expect(
          seatView.getByRole('meter', { name: 'Distance' }),
        ).toBeVisible();
        await expect(buyer.getByText('Choose your seats')).toHaveCount(0);
        if (rendering === 'WebGL') {
          const hall = buyer.getByRole('region', {
            name: 'Theatre auditorium',
          });
          await expect(hall.locator('canvas')).toBeVisible();
          await buyer.getByRole('button', { name: 'Back to hall' }).click();
          await expect(hall.getByText(/C-A1/)).toBeVisible();
          await buyer
            .getByRole('button', { name: 'View from booked seat' })
            .click();
        } else {
          await expect(
            buyer.getByRole('img', { name: /2D seating plan.*C-A1/i }),
          ).toBeVisible();
        }
        await buyer.setViewportSize({ width: 390, height: 844 });
        await buyer.getByRole('button', { name: /show view quality/i }).click();
        await expect(
          seatView.getByRole('meter', { name: 'Sightline' }),
        ).toBeInViewport();
        await buyer
          .getByRole('link', { name: 'My Bookings', exact: true })
          .click();
        await buyer.setViewportSize({ width: 1440, height: 900 });
        await ticket.getByRole('button', { name: 'Cancel booking' }).click();
        await buyer
          .getByRole('button', { name: 'Confirm cancellation' })
          .click();
        await expect(
          ticket.getByText('Cancelled', { exact: true }),
        ).toBeVisible();
        await expect(seatView).toHaveCount(0);
        expect((await seat()).activeBookingId).toBeNull();
        const restored = await system.database.event.findUniqueOrThrow({
          where: { id: event.id },
        });
        const cancelled = await system.database.booking.findUniqueOrThrow({
          where: { id: booking.id },
        });
        expect(restored.seatsAvailable).toBe(record.totalCapacity);
        expect(cancelled.status).toBe('CANCELLED');
        await buyer.getByRole('link', { name: 'Events', exact: true }).click();
        await expect(
          buyer
            .getByRole('article', { name, exact: true })
            .getByText('14 seats available'),
        ).toBeVisible();
        await page.reload();
        await signIn(page, system.operator);
        await expect(
          row.getByRole('cell', { name: '14', exact: true }),
        ).toHaveCount(2);
        await expect(
          page
            .getByRole('region', { name: 'Upcoming inventory' })
            .getByText('0%'),
        ).toBeVisible();
        if (captureRun) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await capturePublication(page, 'restored');
          const adminVideo = page.video();
          const buyerVideo = buyer.video();
          if (!adminVideo || !buyerVideo)
            throw new Error('Both publication sessions must be recorded.');
          await Promise.all([page.close(), buyer.close()]);
          await Promise.all([
            adminVideo.saveAs(
              fileURLToPath(new URL('administrator.webm', evidenceFolder)),
            ),
            buyerVideo.saveAs(
              fileURLToPath(new URL('customer.webm', evidenceFolder)),
            ),
          ]);
          const evidence = {
            eventId: record.id,
            eventCode: record.eventCode,
            name: record.name,
            startsAt: record.dateTime,
            venue: record.venue,
            bookingMode: record.bookingMode,
            capacity: record.totalCapacity,
            availableAtPublication: record.seatsAvailable,
            bookingId: booking.id,
            seat: (await seat()).seatId,
            unitPriceMinor: booking.unitPriceMinor,
            totalPriceMinor: booking.totalPriceMinor.toString(),
            currency: booking.currency,
            availableAfterBooking: reserved.seatsAvailable,
            availableAfterCancellation: restored.seatsAvailable,
            finalBookingStatus: cancelled.status,
          };
          await writeFile(
            new URL('verification.json', evidenceFolder),
            JSON.stringify(evidence, null, 2) + '\n',
          );
        }
      } finally {
        await context.close();
      }
    });
  });
}
