import { test, open, signIn, expect, sampleConcert, bearer } from './system.ts';

test.use({ video: 'on' });

test('search and filters open from the customer navbar', async ({
  page,
  system,
  context,
}) => {
  await system.register(system.customer);
  await open(page, system, '/login');
  await signIn(page, system.customer);
  const header = page.locator('.customer-nav');
  await expect(
    page.getByRole('heading', { name: 'Upcoming Live Experiences' }),
  ).toBeVisible();
  const shot = (name: string) =>
    page.screenshot({
      path: 'docs/screenshots/navbar-discovery/' + name + '.png',
    });
  await shot('after-desktop');
  await header.locator('.customer-tabs').screenshot({
    path: 'docs/screenshots/navbar-discovery/after-capsule.png',
  });
  const published = await system.createEvent({
    ...sampleConcert,
    eventCode: 'PUNE-LIVE',
    name: 'Pune Winter Live',
    city: 'Pune',
    venue: 'The Pune Auditorium',
  });
  const headers = bearer(await system.token(system.customer));
  expect(
    (
      await system.api.post('/api/events/' + published.id + '/book', {
        headers,
        data: { tickets: 1 },
      })
    ).status(),
  ).toBe(201);
  await header.getByRole('button', { name: 'Search events' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('searchbox')).toBeFocused();
  await expect(
    dialog.getByRole('heading', { name: 'Trending Now' }),
  ).toBeVisible();
  await shot('search');
  await dialog.getByRole('searchbox').fill('NEON-101');
  const result = dialog.getByRole('link', { name: /Neon Skyline/ });
  await expect(result).toBeVisible();
  await shot('autocomplete');
  await result.click();
  await expect(
    page.getByRole('heading', { name: sampleConcert.name, exact: true }),
  ).toBeVisible();
  await header.getByRole('link', { name: 'Events', exact: true }).click();
  await header.getByRole('button', { name: 'Advanced filters' }).click();
  await dialog.getByLabel('Venue', { exact: true }).fill('Orbit');
  await shot('filters');
  await dialog.getByRole('button', { name: 'Apply filters' }).click();
  await expect(
    page.getByRole('link', { name: /Book tickets for Neon Skyline/ }).first(),
  ).toBeVisible();
  await shot('applied');
  await header.getByRole('button', { name: /Select city/i }).click();
  await shot('city');
  await dialog.getByRole('button', { name: 'View All Cities' }).click();
  await shot('directory');
  await dialog.getByRole('searchbox').fill('Bombay');
  await shot('city-search');
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 18.52, longitude: 73.86 });
  await dialog.getByRole('button', { name: 'Detect my location' }).click();
  await expect(dialog.getByRole('button', { name: 'Use Pune' })).toBeVisible();
  await shot('detected-city');
  await dialog.getByRole('button', { name: 'Use Pune' }).click();
  await expect(page.getByText('No matching events')).toBeVisible();
  await page
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Book tickets for Pune Winter Live' }),
  ).toBeVisible();
  await page.reload();
  await header
    .getByTestId('guest-auth-controls')
    .getByRole('link', { name: 'Sign in' })
    .click();
  await signIn(page, system.customer);
  await expect(header.getByRole('button', { name: 'Pune' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await dialog.getByRole('searchbox').fill('NEON-101');
  await expect(dialog.getByText(/No experiences found/)).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Search across all cities' })
    .click();
  await expect(
    dialog.getByRole('link', { name: /Neon Skyline/ }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await header.getByRole('button', { name: 'Pune' }).click();
  await dialog.getByRole('button', { name: 'Browse All Cities' }).click();
  await header.getByRole('button', { name: 'Appearance' }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await shot('after-light');
  for (const width of [1440, 1024, 820, 768, 640, 541, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const capsule = await header.locator('.customer-tabs').boundingBox();
    const utilities = await header.locator('.customer-utilities').boundingBox();
    expect(Math.abs(capsule!.x + capsule!.width / 2 - width / 2)).toBeLessThan(
      2,
    );
    expect(
      capsule!.y >= utilities!.y + utilities!.height ||
        capsule!.x + capsule!.width <= utilities!.x,
    ).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [trigger, file] of [
    ['Search events', 'mobile-search'],
    ['All Cities', 'mobile-city'],
    ['Advanced filters', 'mobile-filters'],
  ] as const) {
    await header.getByRole('button', { name: trigger, exact: true }).click();
    await shot(file);
    await page.keyboard.press('Escape');
  }
});
