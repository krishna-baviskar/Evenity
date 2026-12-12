// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { renderApp } from './render-app.tsx';

test('keeps the mechanical panel mounted when switching to registration', async () => {
  const { user } = renderApp('/login');
  const panel = screen.getByTestId('auth-machine');
  await user.click(screen.getByRole('link', { name: 'Sign up' }));
  expect(await screen.findByRole('heading', { name: /Create your account/ })).toBeTruthy();
  expect(screen.getByTestId('auth-machine')).toBe(panel);
});
