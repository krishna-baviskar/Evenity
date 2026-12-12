// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { deferred, fillLogin, mockApi, renderApp } from './render-app.tsx';

test('keeps the mechanical panel mounted when switching to registration', async () => {
  const { user } = renderApp('/login');
  await user.type(
    screen.getByLabelText('Your email address'),
    'customer@example.test',
  );
  await user.type(screen.getByLabelText('Your password'), 'private draft');
  const panel = screen.getByTestId('auth-machine');
  await user.click(screen.getByRole('link', { name: 'Sign up' }));
  expect(
    await screen.findByRole('heading', { name: /Create your account/ }),
  ).toBeTruthy();
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(
    'customer@example.test',
  );
  expect(
    (screen.getByLabelText('Password', { exact: true }) as HTMLInputElement)
      .value,
  ).toBe('');
  expect(screen.getByTestId('auth-machine')).toBe(panel);
});

test('submits once while pending and allows retry after a network failure', async () => {
  const response = deferred<Response>();
  const request = mockApi(() => response.promise);
  const { user } = renderApp('/login');
  await fillLogin(user);
  const button = screen.getByRole('button', {
    name: /Signing in/,
  }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.submit(button.form!);
  expect(request).toHaveBeenCalledTimes(1);
  await act(async () => response.reject(new TypeError('Network failure')));
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Please try again',
  );
  expect(button.disabled).toBe(false);
});
