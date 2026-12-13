import { expect, open, signIn, test } from './system.ts';

test('records customer and administrator authentication through the mechanical shell', async ({
  page,
  system,
}) => {
  await open(page, system, '/login');
  await page.getByRole('link', { name: 'Sign up' }).click();
  await page.getByRole('link', { name: 'Log in' }).click();
  await page.getByRole('link', { name: 'Sign up' }).click();
  const pause = page.getByRole('button', { name: 'Pause animation' });
  if (await pause.isVisible()) await pause.click();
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
  await page.getByLabel('Your email address', { exact: true }).focus();
  await page.getByRole('button', { name: 'Show password' }).click();
  await page.getByRole('button', { name: 'Hide password' }).click();
  await page.route(
    '**/api/auth/login',
    async (route) => {
      const response = await route.fetch();
      await expect(
        page.getByRole('button', { name: /Signing in/ }),
      ).toBeDisabled();
      await page.screenshot({ path: 'docs/screenshots/auth/processing.png' });
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await signIn(page, system.customer);
  await expect(page).toHaveURL(/\/events$/, { timeout: 45000 });
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await page
    .getByRole('region', { name: 'Profile' })
    .getByRole('button', { name: 'Sign out' })
    .click();
  await open(page, system, '/admin');
  await signIn(page, system.operator);
  await expect(page).toHaveURL(/\/admin(?:\/events)?$/);
  await expect(
    page.getByRole('heading', { name: /command centre/i }).first(),
  ).toBeVisible();
});
