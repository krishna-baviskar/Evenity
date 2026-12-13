// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { concert } from './event-fixtures.ts';
import {
  admin,
  apiError,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

const signedIn = () => Response.json({ user: admin, token: 'admin-token' });

test('expands the admin auditorium without losing the event draft', async () => {
  mockApi((url) =>
    url.endsWith('/login') ? signedIn() : Response.json({ events: [] }),
  );
  const { user } = renderApp('/admin/events/new');
  await fillLogin(user, admin.email);
  const input = await screen.findByLabelText<HTMLInputElement>('Event name');
  await user.type(input, 'After the Tide');
  const preview = screen.getByRole('region', { name: 'Auditorium preview' });
  await user.click(screen.getByRole('button', { name: 'Hide event editor' }));
  expect(
    screen.queryByRole('complementary', { name: 'Event editor' }),
  ).toBeNull();
  expect(screen.getByRole('region', { name: 'Auditorium preview' })).toBe(
    preview,
  );
  await user.click(screen.getByRole('button', { name: 'Show event editor' }));
  expect(screen.getByLabelText<HTMLInputElement>('Event name').value).toBe(
    'After the Tide',
  );
});

test.each(['theatre', 'concert', 'conference'])(
  'publishes the configured %s draft and generated capacity in the event request',
  async (venueType) => {
    const fetch = mockApi((url, options) => {
      if (url.endsWith('/login')) return signedIn();
      if (options.method === 'POST')
        return Response.json({ event: concert }, { status: 201 });
      return Response.json({ events: [concert] });
    });
    const { user } = renderApp('/admin/events/new');
    await fillLogin(user, admin.email);
    await screen.findByRole('heading', { name: 'Create event' });
    const tabs = screen.getByRole('navigation', { name: 'Main navigation' });
    for (const name of ['Events', 'Booking', 'My Bookings'])
      expect(within(tabs).queryByRole('link', { name })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Search events' })).toBeNull();
    expect(
      within(tabs)
        .getByRole('link', { name: 'Command centre' })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(
      await screen.findByRole('region', { name: 'Auditorium preview' }),
    ).toBeTruthy();
    await user.type(
      await screen.findByLabelText('Event name'),
      'Stalls opening',
    );
    await user.type(screen.getByLabelText('Event code'), 'STALLS-1');
    await user.type(
      screen.getByLabelText('Venue', { exact: true }),
      'West Stage',
    );
    await user.type(screen.getByLabelText('Category'), 'performance');
    fireEvent.change(screen.getByLabelText('Event date and time'), {
      target: { value: '2099-02-10T19:30' },
    });
    await user.type(screen.getByLabelText('Ticket price (₹)'), '798.25');
    await user.click(screen.getByRole('button', { name: 'Seating layout' }));
    await user.selectOptions(
      screen.getByLabelText('Seating reservation mode'),
      'ASSIGNED_SEATING',
    );
    await user.selectOptions(
      screen.getByLabelText('Venue architecture type'),
      venueType,
    );
    expect(screen.queryByRole('option', { name: 'Sports stadium' })).toBeNull();
    expect(
      screen.queryByRole('option', { name: 'Outdoor festival' }),
    ).toBeNull();
    fireEvent.change(screen.getByLabelText('Row labels (comma-separated)'), {
      target: { value: 'V' },
    });
    fireEvent.change(screen.getByLabelText('Centre seats per row'), {
      target: { value: '2' },
    });
    expect(
      screen.getByRole('status', { name: 'Layout seat count' }).textContent,
    ).toContain('6 seats');
    await user.click(screen.getByRole('button', { name: 'Publish event' }));
    const publish = fetch.mock.calls.find(
      ([url, options]) => url === '/api/events' && options.method === 'POST',
    );
    expect(JSON.parse(String(publish?.[1].body))).toMatchObject({
      seatsAvailable: 6,
      venueConfiguration: {
        venueType,
        bookingMode: 'ASSIGNED_SEATING',
        blocks: expect.arrayContaining([
          expect.objectContaining({
            id: 'centre',
            rowLabels: ['V'],
            seatsPerRow: 2,
          }),
        ]),
      },
    });
    expect(
      fetch.mock.calls.some(([, options]) => options.method === 'PUT'),
    ).toBe(false);
  },
);

test('creates a real event with exact price and handles a duplicate code', async () => {
  let saves = 0;
  let events = [concert];
  const fetch = mockApi((url, options) => {
    if (url.endsWith('/login')) return signedIn();
    if (options.method === 'POST') {
      if (saves++ === 0) return apiError(409, 'EVENT_CODE_CONFLICT');
      const created = {
        ...concert,
        id: 'ce4d2cbe-591b-4b5d-8510-352e9f000037',
        ...JSON.parse(String(options.body)),
        totalCapacity: 48,
      };
      events = [...events, created];
      return Response.json({ event: created }, { status: 201 });
    }
    return Response.json({ events });
  });
  const { user } = renderApp('/admin');
  await fillLogin(user, admin.email);
  await user.click(await screen.findByRole('link', { name: 'Create event' }));
  await screen.findByRole('heading', { name: 'Create event' });
  await user.type(screen.getByLabelText('Event code'), 'night-001');
  await user.type(screen.getByLabelText('Event name'), 'Studio Live');
  await user.type(screen.getByLabelText('Venue'), 'Hall West');
  await user.type(screen.getByLabelText('Category'), 'Conference');
  fireEvent.change(screen.getByLabelText('Event date and time'), {
    target: { value: '2099-02-10T19:30' },
  });
  await user.type(screen.getByLabelText('Ticket price (₹)'), '999.49');
  const capacity = screen.getByLabelText<HTMLInputElement>('Available seats');
  expect(capacity.readOnly).toBe(true);
  expect(capacity.value).toBe('48');
  const publish = screen.getByRole('button', { name: 'Publish event' });
  await user.click(publish);
  expect(
    await screen.findByText('This event code is already in use.'),
  ).toBeTruthy();
  const code = screen.getByLabelText('Event code');
  expect(document.activeElement).toBe(code);
  await user.clear(code);
  await user.type(code, 'studio-001');
  await user.click(publish);
  expect(await screen.findByText('Studio Live was created.')).toBeTruthy();
  expect(await screen.findByRole('row', { name: /Studio Live/ })).toBeTruthy();
  const writes = fetch.mock.calls
    .filter(([, options]) => options.method === 'POST')
    .slice(1);
  expect(writes).toHaveLength(2);
  expect(JSON.parse(String(writes[1]?.[1].body))).toMatchObject({
    eventCode: 'STUDIO-001',
    name: 'Studio Live',
    venue: 'Hall West',
    category: 'conference',
    dateTime: new Date('2099-02-10T19:30').toISOString(),
    ticketPriceMinor: 99949,
    seatsAvailable: 48,
    venueConfiguration: { bookingMode: 'ASSIGNED_SEATING' },
  });
});

test('opens the saved sections in the editor and preserves their seat numbers when editing one section', async () => {
  const event = {
    ...concert,
    category: 'movie',
    bookingMode: 'ASSIGNED_SEATING',
    seatsAvailable: 4,
    totalCapacity: 4,
  };
  const block = {
    id: 'circle',
    label: 'Circle',
    idPrefix: 'T-',
    rowLabels: ['J'],
    seatNumberStart: 7,
    seatsPerRow: 4,
    seatClass: 'prime',
  };
  const fetch = mockApi((url, options) => {
    if (url.endsWith('/login')) return signedIn();
    if (url.endsWith('/seats'))
      return Response.json({
        eventId: event.id,
        bookingMode: event.bookingMode,
        venueLayout: {
          venueType: 'cinema',
          bookingMode: event.bookingMode,
          blocks: [block],
        },
        seats: [7, 8, 9, 10].map((n) => ({
          seatId: 'T-J' + n,
          blockId: 'circle',
          rowLabel: 'J',
          seatNumber: n,
          seatClass: 'prime',
          available: true,
        })),
      });
    if (options.method === 'PUT') return Response.json({ event });
    return Response.json({ events: [event] });
  });
  const { user } = renderApp('/admin/events/' + event.id + '/edit');
  await fillLogin(user, admin.email);
  await screen.findByRole('region', { name: 'Auditorium preview' });
  await user.type(screen.getByLabelText('Event name'), ' Live');
  await user.click(screen.getByRole('button', { name: 'Seating layout' }));
  expect(
    (await screen.findByLabelText<HTMLSelectElement>('Seating section')).value,
  ).toBe('circle');
  expect(
    screen.getByRole('status', { name: 'Layout seat count' }).textContent,
  ).toContain('4 seats');
  fireEvent.change(screen.getByLabelText('Seats per row'), {
    target: { value: '5' },
  });
  expect(
    screen.getByRole('status', { name: 'Layout seat count' }).textContent,
  ).toContain('5 seats');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByRole('heading', { name: 'Command centre' });
  const writes = fetch.mock.calls.filter(([, o]) => o.method === 'PUT');
  expect(writes).toHaveLength(1);
  expect(JSON.parse(String(writes[0]![1].body))).toMatchObject({
    name: event.name + ' Live',
    venueConfiguration: {
      bookingMode: event.bookingMode,
      blocks: [{ ...block, seatsPerRow: 5 }],
    },
  });
});

test('preloads edit data and only sends changed event fields', async () => {
  let event = concert;
  const fetch = mockApi((url, options) => {
    if (url.endsWith('/login')) return signedIn();
    if (options.method === 'PUT') {
      event = { ...event, ...JSON.parse(String(options.body)) };
      return Response.json({ event });
    }
    return Response.json({ events: [event] });
  });
  const { user } = renderApp('/admin');
  await fillLogin(user, admin.email);
  const row = await screen.findByRole('row', { name: /Midnight Circuit/ });
  await user.click(within(row).getByRole('link', { name: 'Edit' }));
  await screen.findByRole('heading', { name: 'Edit event' });
  expect(screen.queryByLabelText('Available seats')).toBeNull();
  const name = screen.getByLabelText('Event name') as HTMLInputElement;
  expect(name.value).toBe(concert.name);
  await user.clear(name);
  await user.type(name, 'Midnight Circuit Live');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(
    await screen.findByText('Midnight Circuit Live was updated.'),
  ).toBeTruthy();
  const write = fetch.mock.calls.find(
    ([, options]) => options.method === 'PUT',
  );
  expect(write?.[0]).toBe('/api/events/' + concert.id);
  expect(JSON.parse(String(write?.[1].body))).toEqual({
    name: 'Midnight Circuit Live',
  });
});
