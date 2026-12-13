import { randomUUID } from 'node:crypto';
import { bearer, expect, open, sampleConcert, signIn, test } from './system.ts';

test('supports guest landing curation, public /events discovery, booking login continuation, and backend security boundaries', async ({
  page,
  system,
}) => {
  await system.register(system.customer);
  const seriesId = randomUUID();

  // Seed 8 upcoming published events across categories + repeated seriesId + 1 unpublished DRAFT event
  const oppenheimer1 = await system.createEvent({
    ...sampleConcert,
    eventCode: 'CINE-A1',
    name: 'Oppenheimer IMAX Mumbai',
    category: 'cinema',
    city: 'Mumbai',
    venue: 'Evenity Grand Cinema',
    dateTime: '2027-01-12T13:30:00.000Z',
  });
  const oppenheimer2 = await system.createEvent({
    ...sampleConcert,
    eventCode: 'CINE-A2',
    name: 'Oppenheimer IMAX Pune',
    category: 'cinema',
    city: 'Pune',
    venue: 'Horizon Multiplex',
    dateTime: '2027-01-13T13:30:00.000Z',
  });
  await system.database.event.updateMany({
    where: { id: { in: [oppenheimer1.id, oppenheimer2.id] } },
    data: { seriesId },
  });
  const comedyShow = await system.createEvent({
    ...sampleConcert,
    eventCode: 'COM-101',
    name: 'Midnight Comedy Club Pune',
    category: 'comedy',
    city: 'Pune',
    venue: 'The Spotlight Comedy Club',
    dateTime: '2027-01-14T14:30:00.000Z',
  });
  await system.createEvent({
    ...sampleConcert,
    eventCode: 'CON-202',
    name: 'Symphonic Horizon Bengaluru',
    category: 'concert',
    city: 'Bengaluru',
    venue: 'Symphony Concert Hall',
    dateTime: '2027-01-15T14:30:00.000Z',
  });
  await system.createEvent({
    ...sampleConcert,
    eventCode: 'THT-303',
    name: 'Glass Menagerie Stage',
    category: 'theatre',
    city: 'Delhi-NCR',
    venue: 'Meridian Theatre',
    dateTime: '2027-01-17T14:30:00.000Z',
  });
  await system.createEvent({
    ...sampleConcert,
    eventCode: 'CINE-B1',
    name: 'Starlight Anthology',
    category: 'cinema',
    city: 'Hyderabad',
    venue: 'Aurora Cinema',
    dateTime: '2027-01-18T14:30:00.000Z',
  });
  await system.createEvent({
    ...sampleConcert,
    eventCode: 'CON-304',
    name: 'Acoustic Sessions Night',
    category: 'concert',
    city: 'Chennai',
    venue: 'Orbit Arena',
    dateTime: '2027-01-19T14:30:00.000Z',
  });
  const hiddenDraft = await system.createEvent({
    ...sampleConcert,
    eventCode: 'DRAFT-99',
    name: 'Secret Unpublished Premiere',
    category: 'cinema',
    city: 'Pune',
    venue: 'Private Hall',
    dateTime: '2027-01-20T14:30:00.000Z',
  });
  const operatorToken = await system.token(system.operator);
  expect(
    (
      await system.api.put(`/api/events/${hiddenDraft.id}/publication`, {
        headers: bearer(operatorToken),
        data: { publicationStatus: 'DRAFT' },
      })
    ).status(),
  ).toBe(200);

  // Track guest API traffic & client errors across Scenarios A & B
  const guestPrivateRequests: string[] = [];
  const guest401Urls: string[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const pathname = new URL(req.url()).pathname;
    if (
      pathname === '/api/events' ||
      pathname.startsWith('/api/events/') ||
      pathname.startsWith('/api/notifications') ||
      pathname.startsWith('/api/bookings') ||
      pathname.startsWith('/api/favourites')
    ) {
      guestPrivateRequests.push(pathname);
    }
  });
  page.on('response', (res) => {
    if (res.status() === 401) guest401Urls.push(res.url());
  });

  // Scenario A: Landing page shows max 6 curated unique cards & Show More Events goes straight to public /events
  await open(page, system, '/');
  const showMoreBtn = page.getByRole('link', { name: /Show More Events/i });
  await expect(showMoreBtn).toBeVisible();
  const previewSection = page.locator('section').filter({ has: showMoreBtn });
  await expect(previewSection.getByRole('article').first()).toBeVisible();
  const previewCount = await previewSection.getByRole('article').count();
  expect(previewCount).toBeGreaterThan(0);
  expect(previewCount).toBeLessThanOrEqual(4);
  await expect(previewSection.getByText(hiddenDraft.name)).toHaveCount(0);

  // Deduplication check: both Oppenheimer Mumbai & Pune cannot appear as duplicates in the preview
  const seriesCards = await previewSection
    .getByRole('heading', { name: /Oppenheimer IMAX/ })
    .count();
  expect(seriesCards).toBeLessThanOrEqual(1);

  await showMoreBtn.click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(
    page.getByRole('heading', { name: 'Events', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: comedyShow.name }).first(),
  ).toBeVisible();
  await expect(page.getByText(hiddenDraft.name)).toHaveCount(0);

  // Shared taskbar preserved for guests with Events active, My Bookings visible, and Sign in / Sign up links
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(
    nav.getByRole('link', { name: 'Events', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    nav.getByRole('link', { name: 'My Bookings', exact: true }),
  ).toBeVisible();
  const guestAuth = page.getByTestId('guest-auth-controls');
  await expect(guestAuth.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(guestAuth.getByRole('link', { name: 'Sign up' })).toBeVisible();

  // Verify light theme & mobile viewport (390x844) without overflow
  const header = page.locator('.customer-nav');
  await header.getByRole('button', { name: 'Appearance' }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(header).toHaveAttribute('data-theme', 'light');
  await page.keyboard.press('Escape');
  for (const width of [320, 361, 390, 540, 541, 640]) {
    await page.setViewportSize({ width, height: 844 });
    for (const link of await guestAuth.getByRole('link').all()) {
      expect(
        await link.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const label = range.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return (
            label.left >= box.left &&
            label.right <= box.right &&
            box.left >= 0 &&
            box.right <= innerWidth
          );
        }),
        `guest link at ${width}px`,
      ).toBe(true);
      await link.click({ trial: true });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(hasHorizontalOverflow).toBe(false);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await header.getByRole('button', { name: 'Appearance' }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.keyboard.press('Escape');

  // Scenario B: Guest search, city selection, and View details without login
  await header.getByRole('button', { name: 'Search events' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill(comedyShow.eventCode);
  await expect(
    dialog.getByRole('link', { name: new RegExp(comedyShow.name) }).first(),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Close search' }).click();

  await header.getByRole('button', { name: /Select City|All Cities/i }).click();
  await dialog.getByRole('button', { name: 'Pune' }).click();
  await expect(
    page.getByRole('heading', { name: comedyShow.name }).first(),
  ).toBeVisible();

  const comedyCard = page.getByRole('article', { name: comedyShow.name });
  await comedyCard.getByRole('button', { name: 'View details' }).click();
  await expect(
    page.getByRole('dialog', { name: comedyShow.name }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  expect(guestPrivateRequests).toEqual([]);
  expect(guest401Urls).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);

  // Scenario C & D: Book tickets redirects guest to login preserving /book/:id, then continues to booking
  await comedyCard
    .getByRole('link', { name: `Book tickets for ${comedyShow.name}` })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  expect(
    await system.database.booking.count({ where: { eventId: comedyShow.id } }),
  ).toBe(0);

  await signIn(page, system.customer);
  await expect(page).toHaveURL(new RegExp(`/book/${comedyShow.id}$`));
  await expect(
    page.getByRole('heading', { name: comedyShow.name }),
  ).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Ticket quantity', exact: true })
    .fill('1');
  await page.getByRole('button', { name: 'Review booking' }).click();
  await page
    .getByRole('button', { name: 'Confirm booking', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Booking confirmed' }),
  ).toBeVisible();

  // Scenario F: Guest API security & unsafe redirect hardening
  expect(
    (
      await system.api.post(`/api/events/${comedyShow.id}/book`, {
        data: { tickets: 1 },
      })
    ).status(),
  ).toBe(401);
  expect((await system.api.get('/api/bookings/me')).status()).toBe(401);
  expect(
    (
      await system.api.post(`/api/events/${comedyShow.id}/seat-holds`, {
        data: { seatIds: ['A1'] },
      })
    ).status(),
  ).toBe(401);
  expect((await system.api.get('/api/events/managed')).status()).toBe(401);
  const publicRes = await system.api.get('/api/public/events');
  expect(publicRes.status()).toBe(200);
  const publicBody = (await publicRes.json()) as {
    events: Array<{ id: string }>;
  };
  expect(publicBody.events.some((e) => e.id === hiddenDraft.id)).toBe(false);

  // Verify customer bearer can fetch bookings cleanly
  const custToken = await system.token(system.customer);
  const bookingsRes = await system.api.get('/api/bookings/me', {
    headers: bearer(custToken),
  });
  expect(bookingsRes.status()).toBe(200);
  const bookingsJson = (await bookingsRes.json()) as {
    bookings: Array<{ eventId: string }>;
  };
  expect(bookingsJson.bookings.some((b) => b.eventId === comedyShow.id)).toBe(
    true,
  );
});
