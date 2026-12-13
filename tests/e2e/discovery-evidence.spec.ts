import { mkdir } from 'node:fs/promises';
import { test, expect, bearer, open, sampleConcert, signIn } from './system.ts';

test('captures customer discovery and verifies independent rails and booking destinations', async ({
  page,
  system,
}) => {
  const dir = 'docs/screenshots/customer-discovery';
  await mkdir(dir, { recursive: true });
  await system.register(system.customer);
  const token = await system.token(system.customer);
  const names = [
    'After Hours',
    'Matinee',
    'Opening Night',
    'City Lights',
    'Sunday Session',
    'Late Set',
    'Encore',
    'Nightfall',
    'Moonrise',
  ];
  let latest = '';
  for (const [i, name] of names.entries()) {
    const input = {
      ...sampleConcert,
      name,
      eventCode: 'DISC-' + i,
      category: ['theatre', 'concert', 'cinema'][i % 3]!,
      seatsAvailable: 4,
    };
    const event = await system.createEvent(input);
    latest = event.id;
    const booking = await system.api.post('/api/events/' + event.id + '/book', {
      headers: bearer(token),
      data: { tickets: 1 },
    });
    expect(booking.status()).toBe(201);
  }
  const assigned = {
    ...sampleConcert,
    name: 'Grand Circle',
    eventCode: 'DISC-3D',
    seatsAvailable: 4,
    venueConfiguration: {
      bookingMode: 'ASSIGNED_SEATING',
      venueType: 'theatre',
      blocks: [
        {
          id: 'centre',
          label: 'Centre',
          rowLabels: ['A'],
          seatsPerRow: 4,
          seatClass: 'prime',
        },
      ],
    },
  };
  await system.createEvent(assigned);
  await open(page, system, '/events');
  await signIn(page, system.customer);
  await expect(
    page.getByRole('region', { name: 'Recently Added Events', exact: true }),
  ).toBeVisible();
  const fullPage = {
    fullPage: true,
    style:
      '#root:has(> .customer-nav){height:auto}.customer-nav + .page-content{overflow:visible;flex:none}',
  };
  await page.screenshot({ path: dir + '/desktop-dark.png', ...fullPage });
  await page.locator('.discovery-hero').screenshot({ path: dir + '/hero.png' });
  await page
    .locator('.category-nav')
    .screenshot({ path: dir + '/categories.png' });
  for (const [index, rail] of (
    await page.locator('.discovery-collection').all()
  ).entries())
    await rail.screenshot({
      path: dir + '/collection-' + (index + 1) + '.png',
    });
  const ranked = page.getByRole('region', { name: 'Top 10 Events' });
  const recent = page.getByRole('region', {
    name: 'Recently Added Events',
    exact: true,
  });
  const before = await recent
    .locator('.discovery-track')
    .evaluate((el) => el.scrollLeft);
  await ranked.scrollIntoViewIfNeeded();
  await page.screencast.start({ path: dir + '/carousel-navigation.webm' });
  await ranked.getByRole('button', { name: 'Next in Top 10 Events' }).click();
  await expect
    .poll(() =>
      ranked.locator('.discovery-track').evaluate((el) => el.scrollLeft),
    )
    .toBeGreaterThan(0);
  expect(
    await recent.locator('.discovery-track').evaluate((el) => el.scrollLeft),
  ).toBe(before);
  await recent
    .getByRole('button', { name: 'Next in Recently Added Events' })
    .click();
  await expect
    .poll(() =>
      recent.locator('.discovery-track').evaluate((el) => el.scrollLeft),
    )
    .toBeGreaterThan(before + 10);
  await page.screencast.stop();
  await page.getByRole('button', { name: 'Appearance' }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await page.screenshot({ path: dir + '/desktop-light.png', ...fullPage });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 820, height: 1180 });
  expect(
    await page
      .locator('.discovery-track')
      .first()
      .evaluate((el) => getComputedStyle(el).scrollBehavior),
  ).toBe('auto');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(820);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: dir + '/mobile.png', ...fullPage });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await recent.getByRole('link', { name: 'Open booking for Moonrise' }).click();
  await expect(page).toHaveURL(new RegExp('/book/' + latest + '$'));
});
