// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { customer, fillLogin, mockApi, renderApp } from './render-app.tsx';

afterEach(() => {
  cleanup();
});

test('renders public Privacy Policy directly while logged out with metadata, TOC, Google User Data section, and theme toggle', async () => {
  mockApi(() => Response.json({ events: [] }));
  const { user, router } = renderApp('/privacy-policy');

  const heading = await screen.findByRole('heading', {
    level: 1,
    name: 'Privacy Policy',
  });
  expect(heading).toBeTruthy();
  expect(router.state.location.pathname).toBe('/privacy-policy');
  expect(document.title).toBe('Privacy Policy — Evenity');
  expect(
    document.querySelector('meta[name="description"]')?.getAttribute('content'),
  ).toMatch(/privacy policy/i);
  expect(
    document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
  ).toMatch(/\/privacy-policy$/);

  expect(screen.getByText(/Effective Date:/i)).toBeTruthy();
  expect(screen.getByText(/Last Updated:/i)).toBeTruthy();

  const toc = screen.getByRole('navigation', { name: 'Table of contents' });
  expect(
    within(toc).getByRole('link', { name: /Google Sign-In/i }),
  ).toBeTruthy();

  // Required Google API Services User Data Policy links & honest scope disclosure
  expect(
    screen
      .getByRole('link', { name: /Google API Services User Data Policy/i })
      .getAttribute('href'),
  ).toBe('https://developers.google.com/terms/api-services-user-data-policy');
  const googlePermsLinks = screen.getAllByRole('link', {
    name: /Google Account Permissions/i,
  });
  expect(googlePermsLinks.length).toBeGreaterThanOrEqual(1);
  expect(
    googlePermsLinks.every(
      (link) =>
        link.getAttribute('href') ===
        'https://myaccount.google.com/connections',
    ),
  ).toBe(true);

  // Theme switcher works cleanly on legal layout
  const root = document.querySelector('.ev-landing-root');
  expect(root?.getAttribute('data-landing-theme')).toBe('dark');
  await user.click(
    screen.getByRole('button', { name: 'Switch to light theme' }),
  );
  expect(root?.getAttribute('data-landing-theme')).toBe('light');

  // Collapsible TOC button toggles aria-expanded cleanly
  const mobileTocToggle = screen.getByRole('button', {
    name: /Table of contents/i,
  });
  expect(mobileTocToggle.getAttribute('aria-expanded')).toBe('false');
  await user.click(mobileTocToggle);
  expect(mobileTocToggle.getAttribute('aria-expanded')).toBe('true');

  // Back to Home works cleanly
  await user.click(screen.getByRole('link', { name: /Back to Home/i }));
  await screen.findByRole('heading', {
    level: 1,
    name: /just book it.*experience it/i,
  });
});

test('renders public Terms and Conditions with TMDB attribution, accurate 5-minute hold disclosure, and footer links', async () => {
  mockApi(() => Response.json({ events: [] }));
  const { user, router } = renderApp('/');

  const landingFooter = within(
    await screen.findByRole('contentinfo', {}, { timeout: 5000 }),
  );
  expect(
    landingFooter
      .getByRole('link', { name: 'Privacy Policy' })
      .getAttribute('href'),
  ).toBe('/privacy-policy');

  await user.click(
    landingFooter.getByRole('link', { name: 'Terms & Conditions' }),
  );

  expect(
    await screen.findByRole('heading', {
      level: 1,
      name: 'Terms and Conditions',
    }),
  ).toBeTruthy();
  expect(router.state.location.pathname).toBe('/terms-and-conditions');
  expect(document.title).toBe('Terms and Conditions — Evenity');
  expect(screen.getAllByText(/5-minute/i).length).toBeGreaterThanOrEqual(1);

  // Official TMDB attribution & logo included in Intellectual Property section
  const main = within(screen.getByRole('main'));
  expect(
    main.getByText(
      /This product uses the TMDB API but is not endorsed or certified by TMDB\./i,
    ),
  ).toBeTruthy();
  expect(main.getByRole('img', { name: 'TMDB' }).getAttribute('src')).toBe(
    '/attribution/tmdb-logo.svg',
  );
});

test('links Privacy Policy and Terms from login, signup without preselected checkboxes, and workspace footer while preserving auth', async () => {
  mockApi((url) =>
    url.endsWith('/login')
      ? Response.json({ token: 'customer-token', user: customer })
      : Response.json({ events: [] }),
  );

  const { user, router } = renderApp('/register');
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(
    screen.getByText(/By creating an account, you agree to the/i),
  ).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'Terms & Conditions' })
      .getAttribute('href'),
  ).toBe('/terms-and-conditions');
  expect(
    screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href'),
  ).toBe('/privacy-policy');

  await user.click(screen.getByRole('link', { name: 'Log in' }));
  await screen.findByRole('heading', { name: 'Welcome back.' });
  expect(
    screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href'),
  ).toBe('/privacy-policy');
  expect(
    screen
      .getByRole('link', { name: 'Terms & Conditions' })
      .getAttribute('href'),
  ).toBe('/terms-and-conditions');

  await fillLogin(user);
  await screen.findByRole('heading', { name: 'Upcoming events' });

  // Workspace Footer contains both legal links and visiting legal page preserves active session
  const appFooter = within(screen.getByRole('contentinfo'));
  await user.click(appFooter.getByRole('link', { name: 'Privacy Policy' }));
  await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' });
  expect(router.state.location.pathname).toBe('/privacy-policy');
  expect(screen.getByRole('button', { name: 'Account menu' })).toBeTruthy();
});
