// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

test('registers a customer through the SPA and directs them to sign in', async () => {
  window.history.replaceState(null, '', '/register');
  document.body.innerHTML = '<div id="root"></div>';
  const request = vi.fn<
    (url: string, options: RequestInit) => Promise<Response>
  >(async () =>
    Response.json(
      {
        user: {
          id: '5314eb9a-5219-4538-b3bf-31cf0042bc0b',
          name: 'Asha Shah',
          email: 'asha@example.test',
          role: 'CUSTOMER',
        },
      },
      { status: 201 },
    ),
  );
  vi.stubGlobal('fetch', request);
  await import('../src/main.ts');

  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'Create your account.' });
  await user.type(screen.getByLabelText('Name'), 'Asha Shah');
  await user.type(screen.getByLabelText('Email'), 'asha@example.test');
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'test passphrase only',
  );
  await user.type(
    screen.getByLabelText('Confirm password'),
    'different test passphrase',
  );
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText('Passwords must match.')).toBeTruthy();
  expect(request).not.toHaveBeenCalled();

  await user.clear(screen.getByLabelText('Confirm password'));
  await user.type(
    screen.getByLabelText('Confirm password'),
    'test passphrase only',
  );
  await user.click(screen.getByRole('button', { name: 'Create account' }));

  expect((await screen.findByRole('status')).textContent).toBe(
    'Account created. Sign in to continue.',
  );
  expect(window.location.pathname).toBe('/login');
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0]!;
  expect(url).toMatch(/\/api\/auth\/register$/);
  expect(options.method).toBe('POST');
  expect(JSON.parse(String(options.body))).toEqual({
    name: 'Asha Shah',
    email: 'asha@example.test',
    password: 'test passphrase only',
  });
});
