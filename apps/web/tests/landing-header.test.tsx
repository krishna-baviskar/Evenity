// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { mockApi, renderApp } from './render-app.tsx';

test('landing guests can sign in or register directly from the header', async () => {
  mockApi(() => Response.json({ events: [] }));
  renderApp('/');
  const nav = await screen.findByRole('navigation', {
    name: 'Main navigation',
  });
  const header = within(nav.closest('header')!);
  expect(
    header.getByRole('link', { name: 'Sign In' }).getAttribute('href'),
  ).toBe('/login');
  expect(
    header.getByRole('link', { name: 'Get Started' }).getAttribute('href'),
  ).toBe('/register');
  expect(header.queryByRole('button', { name: /notification/i })).toBeNull();
});
