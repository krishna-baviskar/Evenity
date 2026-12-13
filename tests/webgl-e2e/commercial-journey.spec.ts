import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { bearer, expect, open, signIn, test } from '../e2e/system.ts';

async function verifyNonBlankWebglCanvas(
  page: Page,
  containerSelector: string,
) {
  const canvas = page.locator(`${containerSelector} canvas`).first();
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(300);
  const metrics = await canvas.evaluate((el) => {
    const htmlCanvas = el as HTMLCanvasElement;
    const dataUrl = htmlCanvas.toDataURL('image/png');
    return {
      width: htmlCanvas.width,
      height: htmlCanvas.height,
      dataLength: dataUrl.length,
    };
  });
  expect(metrics.width).toBeGreaterThan(180);
  expect(metrics.height).toBeGreaterThan(100);
  expect(metrics.dataLength).toBeGreaterThan(2_000);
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

test('completes commercial admin-to-customer 3D journey with holds, food, promo, sandbox payment, QR check-in, analytics and refund reconciliation', async ({
  page,
  browser,
  system,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await system.register(system.customer);
  const adminToken = await system.token(system.operator);

  // 1. Administrator creates an assigned-seating cinema event, venue, showtime and class pricing
  const premiere = await system.createEvent({
    eventCode: 'OBS-808',
    name: 'Obsidian Horizon Premiere',
    venue: 'Evenity Obsidian Cinema, Mumbai',
    category: 'cinema',
    dateTime: '2027-01-14T15:00:00.000Z',
    ticketPriceMinor: 50000,
    seatsAvailable: 24,
  });

  const venueResp = await system.api.put(`/api/events/${premiere.id}/venue`, {
    headers: bearer(adminToken),
    data: {
      bookingMode: 'ASSIGNED_SEATING',
      venueType: 'cinema',
      blocks: [
        {
          id: 'centre',
          label: 'Centre Orchestra',
          rowLabels: ['A', 'B', 'C', 'D'],
          seatsPerRow: 6,
          seatNumberStart: 1,
          seatClass: 'prime',
        },
      ],
    },
  });
  expect(venueResp.status()).toBe(200);

  const pricingResp = await system.api.put(
    `/api/events/${premiere.id}/pricing`,
    {
      headers: bearer(adminToken),
      data: {
        classPrices: { prime: 50000 },
      },
    },
  );
  expect(pricingResp.status()).toBe(200);

  // 2. Administrator enters Command Centre, inspects Live 3D hall, and publishes Food & Promo Offer
  await open(page, system, '/admin/events');
  await signIn(page, system.operator);
  await expect(
    page.getByRole('heading', { name: 'Command Centre' }),
  ).toBeVisible();

  // Ensure the premiere card is selected in Command Display so food item binds to it
  await page
    .locator('.display-card')
    .filter({ hasText: 'Obsidian Horizon Premiere' })
    .first()
    .click();

  await page.getByRole('button', { name: 'Live 3D hall' }).click();
  await verifyNonBlankWebglCanvas(page, '.command-live-stage');
  await checkAccessibility(page);

  await page.getByRole('button', { name: 'Food & Offers' }).click();
  await page.getByLabel('Product name').fill('Caramel Popcorn Combo');
  await page.getByLabel('Price in rupees').fill('250');
  await page.getByLabel('Stock quantity').fill('20');
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByText('Food & beverage product added.')).toBeVisible();

  await page.getByLabel('Coupon code').fill('SHOW10');
  await page.getByLabel('Discount percent').fill('10');
  await page.getByLabel('Offer title').fill('Premiere 10% Privilege');
  await page.getByRole('button', { name: 'Publish offer' }).click();
  await expect(page.getByText('Promotional coupon published.')).toBeVisible();

  // 3. Separate isolated customer browser session discovers event, inspects 3D stages & Offers
  const customerContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const buyer = await customerContext.newPage();
  buyer.on('pageerror', (err) => pageErrors.push(err.message));

  await open(buyer, system, '/events');
  await signIn(buyer, system.customer);
  await expect(
    buyer.getByRole('heading', { name: 'Upcoming events' }),
  ).toBeVisible();

  // Verify customer role isolation (never sees Command Centre)
  await expect(
    buyer.getByRole('link', { name: /Command Centre/i }),
  ).toHaveCount(0);

  // Open Interactive 3D stage directly inside Featured Events
  await buyer.getByRole('button', { name: 'Interactive 3D stage' }).click();
  await verifyNonBlankWebglCanvas(buyer, '.featured-stage-dock');

  // Visit Offers page and verify rotatable 3D privilege pass + published SHOW10 coupon
  await buyer.getByRole('link', { name: 'Offers', exact: true }).click();
  await expect(
    buyer.getByRole('heading', { name: 'Offers & Privileges' }),
  ).toBeVisible();
  await verifyNonBlankWebglCanvas(buyer, '.wallet-pass-canvas');
  await expect(buyer.getByText('SHOW10', { exact: true })).toBeVisible();
  await checkAccessibility(buyer);

  // 4. Customer returns via SPA navigation, opens 3D Cinema auditorium, compares seat viewpoints, selects seats & runs Commercial Checkout
  await buyer
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Events' })
    .click();
  await buyer
    .getByRole('link', {
      name: 'Book tickets for ' + premiere.name,
      exact: true,
    })
    .click();
  await expect(
    buyer.getByRole('heading', { name: premiere.name }),
  ).toBeVisible();
  await verifyNonBlankWebglCanvas(buyer, '.venue-canvas-frame');

  // Compare two seats side by side
  await buyer.getByRole('button', { name: 'Compare seats' }).click();
  const compareDialog = buyer.getByRole('dialog', {
    name: 'Compare seat viewpoints',
  });
  await expect(compareDialog).toBeVisible();
  await expect(
    compareDialog.getByText('Overall view score').first(),
  ).toBeVisible();
  await compareDialog.getByRole('button', { name: 'Close' }).click();

  // Select 2 contiguous seats via Smart Seat Finder
  const qty = buyer.getByRole('textbox', {
    name: 'Ticket quantity',
    exact: true,
  });
  await qty.fill('2');
  await buyer.getByRole('button', { name: 'Best seats for me' }).click();
  await buyer.getByRole('button', { name: 'Recommend 2 seats' }).click();
  await buyer.getByRole('button', { name: 'Book 2 seats' }).click();

  // Launch Commercial Checkout (Hold -> Food Add-ons -> Promo -> Sandbox Payment)
  await buyer
    .getByRole('button', { name: 'Add food, promo & sandbox pay' })
    .click();
  await expect(buyer.getByText(/Seats held for/i)).toBeVisible();
  await buyer
    .getByRole('button', { name: 'Add Caramel Popcorn Combo' })
    .click();
  await buyer.getByRole('button', { name: /Continue/i }).click();

  // Apply SHOW10 coupon (Tickets ₹1,000 + Popcorn ₹250 = ₹1,250; 10% off = ₹125; Payable = ₹1,125.00)
  await buyer.getByPlaceholder('Enter coupon code').fill('SHOW10');
  await buyer.getByRole('button', { name: 'Apply' }).click();
  await expect(buyer.getByText('₹1,125.00')).toBeVisible();

  await buyer
    .getByRole('button', { name: 'Proceed to Sandbox Payment' })
    .click();
  await buyer
    .getByRole('button', { name: /Authorize Sandbox Payment/i })
    .click();
  await expect(
    buyer.getByText('Your order and digital passes are confirmed!'),
  ).toBeVisible();
  await buyer.getByRole('button', { name: 'Open Ticket Wallet' }).click();

  // 5. Customer inspects 3D Ticket Pass Showcase, Digital Pass QR token & Notifications
  await expect(
    buyer.getByRole('heading', { name: 'My Bookings' }),
  ).toBeVisible();
  await verifyNonBlankWebglCanvas(buyer, '.wallet-pass-canvas');

  const ticketArticle = buyer.getByRole('article', {
    name: premiere.name,
    exact: true,
  });
  await ticketArticle
    .getByRole('button', { name: 'Digital pass & QR' })
    .click();
  const passDialog = buyer.getByRole('dialog', {
    name: 'Digital Admission Pass',
  });
  await expect(passDialog).toBeVisible();
  const qrToken = (
    await passDialog.locator('.digital-pass-token code').innerText()
  ).trim();
  expect(qrToken.startsWith('ev1.')).toBe(true);
  await passDialog.getByRole('button', { name: 'Done' }).click();

  await buyer.getByRole('button', { name: 'Notifications' }).click();
  await expect(
    buyer
      .getByRole('region', { name: 'Notifications' })
      .getByText('Booking & payment confirmed'),
  ).toBeVisible();
  await buyer.getByRole('button', { name: 'Notifications' }).click();

  // 6. Administrator scans QR token (first scan accepted, duplicate rejected) & inspects Analytics + Audit
  await page.getByRole('button', { name: 'QR Check-in' }).click();
  await page.getByLabel('Ticket QR token or code').fill(qrToken);
  await page.getByRole('button', { name: 'Verify & Check in' }).click();
  await expect(page.getByText(/Accepted: EVT-/i)).toBeVisible();

  await page.getByLabel('Ticket QR token or code').fill(qrToken);
  await page.getByRole('button', { name: 'Verify & Check in' }).click();
  await expect(
    page.getByText('Rejected: Duplicate scan — ticket already checked in.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Analytics & Reports' }).click();
  await expect(page.getByText('₹1,125.00').first()).toBeVisible();

  await page.getByRole('button', { name: 'Audit Trail' }).click();
  await expect(page.getByText('TICKET_CHECKED_IN').first()).toBeVisible();

  // 7. Customer cancels eligible booking; inventory & sandbox refund reconcile atomically
  await ticketArticle.getByRole('button', { name: 'Cancel booking' }).click();
  await buyer.getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(
    ticketArticle.getByText('Cancelled', { exact: true }),
  ).toBeVisible();

  const updatedEvent = await system.database.event.findUniqueOrThrow({
    where: { id: premiere.id },
  });
  expect(updatedEvent.seatsAvailable).toBe(24);

  const refundedOrder = await system.database.commercialOrder.findFirstOrThrow({
    where: { eventId: premiere.id },
    include: { payment: true },
  });
  expect(refundedOrder.status).toBe('CANCELLED');
  expect(refundedOrder.payment?.status).toBe('REFUNDED');

  expect(pageErrors).toEqual([]);
  await customerContext.close();
});
