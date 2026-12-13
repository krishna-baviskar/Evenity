import {
  act,
  cleanup,
  configure,
  render,
  screen,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createMemoryRouter,
  RouterProvider,
  type InitialEntry,
} from 'react-router-dom';
import { afterEach, vi } from 'vitest';

import { App } from '../src/App.tsx';

configure({ asyncUtilTimeout: 10_000 });

// jsdom provides the dialog element but leaves its browser methods unimplemented.
if (!HTMLDialogElement.prototype.showModal) {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      value(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      },
    },
    close: {
      value(this: HTMLDialogElement) {
        this.removeAttribute('open');
      },
    },
  });
}

export const customer = {
  id: '5314eb9a-5219-4538-b3bf-31cf0042bc0b',
  name: 'Asha Shah',
  email: 'asha@example.test',
  role: 'CUSTOMER',
} as const;

export const admin = {
  ...customer,
  id: 'beb057d9-e2d4-4ae8-8511-6a07653ea9ab',
  name: 'Operations Lead',
  email: 'operator@example.test',
  role: 'ADMIN',
} as const;

export function mockApi(
  handler: (url: string, options: RequestInit) => Response | Promise<Response>,
) {
  const fetch = vi.fn(async (url: string, options: RequestInit) =>
    handler(url, options),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

export function apiError(status: number, code: string) {
  return Response.json(
    { error: { code, message: 'Untrusted service detail.' } },
    { status },
  );
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

export function renderApp(
  entry: InitialEntry = '/',
  props?: Parameters<typeof App>[0],
) {
  const router = createMemoryRouter(
    [{ path: '*', element: <App {...props} /> }],
    { initialEntries: [entry] },
  );
  const { unmount } = render(<RouterProvider router={router} />);
  return {
    router,
    unmount,
    user: userEvent.setup(),
    navigate: async (to: string) =>
      act(async () => {
        await router.navigate(to);
      }),
  };
}

export async function fillLogin(
  user: ReturnType<typeof userEvent.setup>,
  email: string = customer.email,
) {
  await user.type(await screen.findByLabelText('Your email address'), email);
  await user.type(
    screen.getByLabelText('Your password', { exact: true }),
    'test passphrase only',
  );
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
