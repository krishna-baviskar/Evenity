// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { apiError, mockApi, renderApp } from './render-app.tsx';

test('keeps a duplicate-email registrant on the form and focuses the email field', async () => {
  const fetch = mockApi(() => apiError(409, 'EMAIL_CONFLICT'));
  const { user, router } = renderApp('/register');
  await user.type(screen.getByLabelText('Name'), 'Asha Shah');
  const email = screen.getByLabelText('Email');
  await user.type(email, 'asha@example.test');
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'test passphrase only',
  );
  await user.type(
    screen.getByLabelText('Confirm password'),
    'test passphrase only',
  );
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /already has an account/,
  );
  expect(document.activeElement).toBe(email);
  expect(router.state.location.pathname).toBe('/register');
  expect(fetch).toHaveBeenCalledTimes(1);
});
