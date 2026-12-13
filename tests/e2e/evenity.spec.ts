import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import {
  bearer,
  capture,
  expect,
  open,
  sampleConcert,
  signIn,
  test,
} from './system.ts';

function navigation(page: Page) {
  return page.getByRole('navigation', { name: 'Main navigation' });
}

async function accessibility(page: Page) {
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

async function review(page: Page, event: string, quantity: string) {
  await page
    .getByRole('link', { name: 'Book tickets for ' + event, exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Ticket quantity', exact: true })
    .fill(quantity);
  await page.getByRole('button', { name: 'Review booking' }).click();
  await expect(
    page.getByRole('heading', { name: 'Review your booking' }),
  ).toBeVisible();
}

async function cancelFromWallet(page: Page, name: string) {
  const ticket = page.getByRole('article', { name, exact: true });
  const openDialog = ticket.getByRole('button', { name: 'Cancel booking' });
  await openDialog.click();
  const dialog = page.getByRole('dialog', { name: 'Cancel booking?' });
  await expect(
    dialog.getByRole('button', { name: 'Keep booking' }),
  ).toBeFocused();
  await dialog.getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(
    page.getByText('Booking cancelled. The seats are available again.'),
  ).toBeVisible();
  await expect(ticket.getByText('Cancelled', { exact: true })).toBeVisible();
}

test('customer registers, searches, books, cancels and verifies the restored seats', async ({
  page,
  system,
}) => {
  await open(page, system);
  await expect(
    page.getByRole('heading', { name: /just book it/i }),
  ).toBeVisible();
  await capture(page, 'landing');
  await accessibility(page);

  await page
    .locator('.ev-landing-header')
    .getByRole('link', { name: 'Get Started', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Create your account' }),
  ).toBeVisible();
  await capture(page, 'registration');
  await accessibility(page);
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
  await capture(page, 'login');
  await accessibility(page);
  await signIn(page, system.customer);
  await expect(
    page.getByRole('heading', { name: 'Upcoming events' }),
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'The Last Interval' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('article', { name: 'Arena Cup Finals' })
      .getByRole('button', { name: 'Book tickets' }),
  ).toBeDisabled();
  await capture(page, 'discovery');
  await accessibility(page);

  await page.getByRole('button', { name: 'Advanced filters' }).click();
  await page.getByLabel('Event name').fill('Neon');
  await page.getByLabel('Venue').fill('Orbit');
  await page.getByLabel('Category', { exact: true }).fill('concert');
  await page.getByLabel('From date').fill('2027-01-15');
  await page.getByLabel('Before date').fill('2027-01-17');
  await page.getByLabel('Minimum price (₹)').fill('1200.25');
  await page.getByLabel('Maximum price (₹)').fill('1250.25');
  const search = page.waitForResponse(
    (response) =>
      response.url().includes('/api/events/search?') &&
      response.status() === 200,
  );
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await search;
  await expect(page.getByRole('article')).toHaveCount(1);
  await review(page, sampleConcert.name, '2');
  await expect(page.getByText('₹2,500.50')).toBeVisible();
  await capture(page, 'booking');
  await accessibility(page);
  await page
    .getByRole('button', { name: 'Confirm booking', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Booking confirmed' }),
  ).toBeVisible();
  const booking = await system.database.booking.findFirstOrThrow();
  expect(booking.totalPriceMinor).toBe(250050n);
  expect(booking.ticketQuantity).toBe(2);
  await expect(page.getByText(booking.id)).toBeVisible();
  await capture(page, 'ticket');
  await accessibility(page);

  await page.getByRole('link', { name: 'View My Bookings' }).click();
  await expect(page.getByText(booking.id)).toBeVisible();
  await capture(page, 'wallet');
  const cancel = page.getByRole('button', {
    name: 'Cancel booking',
    exact: true,
  });
  await cancel.click();
  await accessibility(page);
  await page.keyboard.press('Escape');
  await expect(cancel).toBeFocused();
  await cancelFromWallet(page, sampleConcert.name);

  await navigation(page)
    .getByRole('link', { name: 'Events', exact: true })
    .click();
  await expect(
    page
      .getByRole('article', { name: sampleConcert.name })
      .getByText('12 seats available'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Profile' }).click();
  await page
    .getByRole('region', { name: 'Profile' })
    .getByRole('button', { name: 'Sign out' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Welcome back.' }),
  ).toBeVisible();
  expect(
    await system.database.booking.count({ where: { status: 'CANCELLED' } }),
  ).toBe(1);
});

test('administrator publishes, edits and replenishes an event, then deletes after owner cancellation', async ({
  page,
  browser,
  system,
}) => {
  await open(page, system, '/admin/events/new');
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, system.operator);
  await expect(
    page.getByRole('heading', { name: 'Create event' }),
  ).toBeVisible();
  await capture(page, 'admin-create');
  await accessibility(page);

  await page.getByLabel('Event name').fill('Night Signals');
  await page.getByLabel('Event code').fill('SIGNAL-501');
  await page.getByLabel('Venue').fill('Harbour Hall');
  await page.getByLabel('Category').fill('concert');
  await page.getByLabel('Event date and time').fill('2027-01-27T19:30');
  await page.getByLabel('Ticket price (₹)').fill('799.25');
  await page.getByLabel('Available seats').fill('6');
  await page.getByRole('button', { name: 'Publish event' }).click();
  await expect(page.getByText('Night Signals was created.')).toBeVisible();
  const row = page.getByRole('row', { name: /Night Signals/ });
  await expect(row).toBeVisible();

  await row.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Event name').fill('Night Signals Live');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Night Signals Live was updated.')).toBeVisible();

  await row.getByRole('button', { name: 'Add seats' }).click();
  const seats = page.getByRole('dialog', { name: 'Add seats' });
  await seats.getByLabel('Seats to add').fill('5');
  await expect(seats.getByText('11 total · 11 available')).toBeVisible();
  await accessibility(page);
  await seats.getByRole('button', { name: 'Confirm seat addition' }).click();
  await expect(
    page.getByText('Seats added. 11 seats are available.'),
  ).toBeVisible();
  await expect(row.getByRole('cell', { name: '11', exact: true })).toHaveCount(
    2,
  );
  await capture(page, 'admin');
  await accessibility(page);

  await system.register(system.customer);
  const context = await browser.newContext({ timezoneId: 'Asia/Kolkata' });
  try {
    const customerPage = await context.newPage();
    await open(customerPage, system, '/admin/events');
    await signIn(customerPage, system.customer);
    await expect(customerPage).toHaveURL(/\/events$/);
    await expect(
      navigation(customerPage).getByRole('link', { name: 'Command centre' }),
    ).toHaveCount(0);
    const token = await system.token(system.customer);
    const denied = await system.api.post('/api/events', {
      headers: bearer(token),
      data: sampleConcert,
    });
    expect(denied.status()).toBe(403);

    await review(customerPage, 'Night Signals Live', '2');
    await customerPage
      .getByRole('button', { name: 'Confirm booking', exact: true })
      .click();
    await expect(
      customerPage.getByRole('heading', { name: 'Booking confirmed' }),
    ).toBeVisible();

    await row.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Confirm deletion' }).click();
    await expect(
      page.getByText(
        'Confirmed bookings must be cancelled by their owners before this event can be deleted.',
      ),
    ).toBeVisible();
    await expect(row).toBeVisible();

    await customerPage.getByRole('link', { name: 'View My Bookings' }).click();
    await cancelFromWallet(customerPage, 'Night Signals Live');
    await row.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Confirm deletion' }).click();
    await expect(
      page.getByText('Night Signals Live was deleted.'),
    ).toBeVisible();
    await expect(row).toHaveCount(0);

    await navigation(customerPage)
      .getByRole('link', { name: 'Events', exact: true })
      .click();
    await expect(
      customerPage.getByRole('article', { name: sampleConcert.name }),
    ).toBeVisible();
    await expect(
      customerPage.getByRole('article', { name: 'Night Signals Live' }),
    ).toHaveCount(0);
    await navigation(customerPage)
      .getByRole('link', { name: 'My Bookings', exact: true })
      .click();
    await expect(
      customerPage
        .getByRole('article', { name: 'Night Signals Live' })
        .getByText('Cancelled', { exact: true }),
    ).toBeVisible();
    expect(
      (
        await system.database.event.findUniqueOrThrow({
          where: { eventCode: 'SIGNAL-501' },
        })
      ).deletedAt,
    ).not.toBeNull();
  } finally {
    await context.close();
  }
});

test('rejects an in-flight availability conflict with real inventory changes', async ({
  page,
  system,
}) => {
  const event = await system.createEvent({
    ...sampleConcert,
    name: 'Final Seat',
    eventCode: 'FINAL-1',
    seatsAvailable: 2,
  });
  await system.register(system.customer);
  await system.register(system.secondCustomer);
  await open(page, system, '/login');
  await signIn(page, system.customer);
  await review(page, event.name, '2');
  const competitor = await system.token(system.secondCustomer);
  const result = await system.api.post('/api/events/' + event.id + '/book', {
    data: { tickets: 2 },
    headers: bearer(competitor),
  });
  expect(result.status()).toBe(201);

  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(
    page.getByText('There are fewer seats available. Choose a new quantity.'),
  ).toBeVisible();
  await expect(page.getByText('Sold out')).toBeVisible();
  expect(
    await system.database.booking.count({ where: { eventId: event.id } }),
  ).toBe(1);
});

test('reconciles a committed booking when its HTTP response is lost', async ({
  page,
  system,
}) => {
  await system.register(system.customer);
  await open(page, system, '/login');
  await signIn(page, system.customer);
  await review(page, sampleConcert.name, '2');
  await page.route('**/api/events/*/book', async (route) => {
    const response = await route.fetch({ maxRetries: 0 });
    expect(response.status()).toBe(201);
    await route.abort('connectionreset');
  });

  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(
    page.getByRole('heading', { name: 'Booking outcome uncertain' }),
  ).toBeVisible();
  await expect(page.getByText(/Booking history was refreshed/)).toBeVisible();
  await page.getByRole('link', { name: 'View My Bookings' }).click();
  await expect(
    page
      .getByRole('article', { name: sampleConcert.name })
      .getByText('Confirmed', { exact: true }),
  ).toBeVisible();
  expect(await system.database.booking.count()).toBe(1);
});

test('rejects direct protected navigation and returns expired sessions to sign-in', async ({
  page,
  system,
}) => {
  await system.register(system.customer);
  await open(page, system, '/bookings');
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, system.customer);
  await expect(
    page.getByRole('heading', { name: 'My Bookings' }),
  ).toBeVisible();
  await expect(page.getByText('No bookings yet')).toBeVisible();
  system.ageSession();
  await navigation(page)
    .getByRole('link', { name: 'Events', exact: true })
    .click();
  await expect(
    page.getByText('Your session expired. Sign in again to continue.'),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('keeps navigation and discovery usable on mobile with the keyboard and reduced motion', async ({
  page,
  system,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await system.register(system.customer);
  await open(page, system);
  await expect(
    page.getByRole('heading', { name: /just book it/i }),
  ).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  expect(
    await page.evaluate(
      () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await capture(page, 'mobile-landing');
  const browse = page.getByRole('link', { name: 'Explore Events' }).first();
  await browse.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('article', { name: sampleConcert.name }),
  ).toBeVisible();
  const guestSignIn = page
    .getByTestId('guest-auth-controls')
    .getByRole('link', { name: 'Sign in' });
  await guestSignIn.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Welcome back.' }),
  ).toBeVisible();
  await page.getByLabel('Your email address').focus();
  await page.keyboard.type(system.customer.email);
  await page.keyboard.press('Tab');
  await page.keyboard.type(system.customer.password);
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('article', { name: sampleConcert.name }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await capture(page, 'mobile-discovery');
  await accessibility(page);
  const tabs = navigation(page);
  for (const name of ['Events', 'My Bookings'])
    await expect(
      tabs.getByRole('link', { name, exact: true }),
    ).toBeInViewport();
  await expect(
    tabs.getByRole('link', { name: 'Booking', exact: true }),
  ).toHaveCount(0);
  const wallet = tabs.getByRole('link', { name: 'My Bookings' });
  const events = tabs.getByRole('link', { name: 'Events', exact: true });
  await wallet.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'My Bookings' }),
  ).toBeVisible();
  await expect(wallet).toHaveAttribute('aria-current', 'page');
  const highlight = (property: string) =>
    tabs.evaluate(
      (bar, key) => getComputedStyle(bar, '::before').getPropertyValue(key),
      property,
    );
  expect(await highlight('transition-duration')).toBe('0s');
  await events.click();
  const heading = page.getByRole('heading', { name: 'Events', exact: true });
  await expect(heading).toBeVisible();
  const header = await page.getByRole('banner').boundingBox();
  const headingBox = (await heading.boundingBox())!;
  const initialTop = headingBox.y;
  expect(initialTop).toBeGreaterThanOrEqual(header!.y + header!.height);
  await page.mouse.move(48, header!.height + 90);
  await page.mouse.wheel(
    0,
    Math.ceil(
      initialTop -
        header!.height +
        Math.max(4, Math.min(8, headingBox.height / 3)),
    ),
  );
  await expect
    .poll(async () => (await heading.boundingBox())!.y)
    .toBeLessThan(header!.height);
  const visibleTop = await heading.evaluate(
    (title) =>
      new Promise<number>((resolve) => {
        const observer = new IntersectionObserver(([entry]) => {
          observer.disconnect();
          resolve(entry!.intersectionRect.top);
        });
        observer.observe(title);
      }),
  );
  expect(visibleTop).toBeGreaterThanOrEqual(header!.height);
  await wallet.click();
  await page.setViewportSize({ width: 768, height: 960 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    768,
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await highlight('transition-duration')).not.toBe('0s');
  const walletPosition = await highlight('transform');
  await events.click();
  await expect(events).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => highlight('transform')).not.toBe(walletPosition);
  await page.goBack();
  await expect(wallet).toHaveAttribute('aria-current', 'page');
});
