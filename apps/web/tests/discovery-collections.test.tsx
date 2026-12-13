// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { concert } from './event-fixtures.ts';
import { customer, fillLogin, mockApi, renderApp } from './render-app.tsx';

test('shows the latest published event first in the Recently Added collection', async () => {
  const latest = {
    ...concert,
    id: 'c8daed80-340f-4ae3-ae41-d48a86815d6e',
    name: 'New performance',
    createdAt: '2030-01-01T12:00:00Z',
  };
  mockApi((url) =>
    Response.json(
      url.endsWith('/login')
        ? { user: customer, token: 'customer-token' }
        : {
            events: [{ ...concert, createdAt: '2029-01-01T12:00:00Z' }, latest],
          },
    ),
  );
  const { user } = renderApp('/events');
  await fillLogin(user);
  const rail = await screen.findByRole('region', {
    name: 'Recently Added Events',
  });
  expect(
    within(rail)
      .getAllByRole('link', { name: /^Open booking for / })[0]
      ?.getAttribute('href'),
  ).toBe('/book/' + latest.id);
});
