// @vitest-environment jsdom
import type {
  BookingHistoryEntry,
  EventSeatMapResponse,
} from '@evenity/contracts';
import { act, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import CinemaCanvas from '../src/spatial/cinema/CinemaCanvas.tsx';
import { resolveCameraTargetPose } from '../src/spatial/camera-math.ts';
import { evaluateSeatViewQuality } from '../src/spatial/view-quality.ts';
import { historyEntry } from './booking-fixtures.ts';
import {
  customer,
  deferred,
  fillLogin,
  mockApi,
  renderApp,
} from './render-app.tsx';

vi.mock('../src/spatial/cinema/CinemaCanvas.tsx', () => ({
  default: vi.fn(() => <canvas aria-label="Rendered auditorium" />),
}));
vi.mock('../src/spatial/AuthPortalWebglCanvas.tsx', () => ({
  default: () => null,
}));

const ticket = {
  ...historyEntry,
  event: { ...historyEntry.event, category: 'cinema' },
  seatIds: ['BAL-X3', 'BAL-X2'],
};
const path = '/bookings/' + ticket.id + '/experience';
const block = {
  id: 'balcony',
  label: 'Upper balcony',
  idPrefix: 'BAL-',
  rowLabels: ['X'],
  seatsPerRow: 4,
  seatClass: 'prime',
};
const map: EventSeatMapResponse = {
  eventId: ticket.eventId,
  bookingMode: 'ASSIGNED_SEATING',
  venueLayout: { venueType: 'cinema', blocks: [block] },
  seats: [1, 2, 3, 4].map((number) => ({
    seatId: 'BAL-X' + number,
    blockId: block.id,
    rowLabel: 'X',
    seatNumber: number,
    seatClass: block.seatClass,
    available: number === 4,
  })),
};

function serveTicket(
  bookings: BookingHistoryEntry[],
  readMap = (): Response | Promise<Response> => Response.json(map),
) {
  return mockApi((url) => {
    if (url.endsWith('/login'))
      return Response.json({ user: customer, token: 'customer-token' });
    if (url.endsWith('/bookings/me')) return Response.json({ bookings });
    if (url.endsWith('/events/' + ticket.eventId + '/seats')) return readMap();
    throw new Error('Unexpected request ' + url);
  });
}

test('enters the full auditorium at the ticketed seat and keeps its quality pinned while exploring', async () => {
  const pending = deferred<Response>();
  const fetch = serveTicket([ticket], () => pending.promise);
  const { user, router } = renderApp('/bookings', {
    webglSupportedOverride: true,
  });
  await fillLogin(user);
  await user.click(
    await screen.findByRole('link', { name: 'Experience in 3D' }),
  );
  expect(router.state.location.pathname).toBe(path);
  expect(screen.queryByRole('heading', { name: 'My Bookings' })).toBeNull();
  expect(screen.queryByLabelText('Rendered auditorium')).toBeNull();
  pending.resolve(Response.json(map));
  await screen.findByLabelText('Rendered auditorium');
  const panel = within(
    screen.getByRole('complementary', { name: 'Booked seat view quality' }),
  );
  const scene = () => vi.mocked(CinemaCanvas).mock.lastCall![0];
  const layout = scene().layout;
  expect(layout.seats.map((s) => s.id)).toEqual(map.seats.map((s) => s.seatId));
  expect(scene().confirmedSeatIds).toEqual(ticket.seatIds);
  expect(scene().unavailableSeatIds).toEqual(
    new Set(['BAL-X1', 'BAL-X2', 'BAL-X3']),
  );
  function checkSeat(id: string) {
    const quality = evaluateSeatViewQuality(
      layout.seatsById.get(id)!,
      layout.config,
    );
    expect(scene().seated).toBe(true);
    expect(scene().cameraPose).toEqual(
      resolveCameraTargetPose(layout, { mode: 'seat', seatId: id }),
    );
    expect(panel.getByText(quality.score + '/100')).toBeTruthy();
    for (const [label, value] of [
      ['Distance', quality.factors.distance],
      ['Alignment', quality.factors.horizontal],
      ['Eye level', quality.factors.vertical],
      ['Sightline', quality.factors.sightline],
    ] as const) {
      expect(
        panel.getByRole('meter', { name: label }).getAttribute('value'),
      ).toBe(String(value));
    }
  }
  checkSeat('BAL-X3');
  const seats = screen.getByRole('combobox', { name: 'Booked seat' });
  expect(
    within(seats)
      .getAllByRole('option')
      .map((s) => s.textContent),
  ).toEqual(ticket.seatIds);
  await user.selectOptions(seats, 'BAL-X2');
  checkSeat('BAL-X2');
  await user.click(screen.getByRole('button', { name: 'Back to hall' }));
  act(() => {
    const otherSeat = layout.seatsById.get('BAL-X4')!;
    scene().onHoverSeat?.(otherSeat);
    scene().onSelectSeat?.(otherSeat);
  });
  expect(scene().seated).toBe(false);
  expect(scene().cameraPose).toEqual(
    resolveCameraTargetPose(layout, { mode: 'overview' }),
  );
  expect(panel.getByText('BAL-X2', { selector: 'strong' })).toBeTruthy();
  await user.click(
    screen.getByRole('button', { name: 'View from booked seat' }),
  );
  checkSeat('BAL-X2');
  await user.click(screen.getByRole('button', { name: 'Reset camera' }));
  expect(scene().seated).toBe(false);
  expect(scene().activeBookedSeatId).toBe('BAL-X2');
  expect(screen.queryByText('Choose your seats')).toBeNull();
  expect(screen.queryByLabelText('Ticket quantity')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Seat list' })).toBeNull();
  expect(
    fetch.mock.calls.filter(
      ([url, options]) =>
        !url.endsWith('/login') && (options.method ?? 'GET') !== 'GET',
    ),
  ).toHaveLength(0);
});

test('returns to the booked experience after sign-in and shows the real seat in the 2D hall', async () => {
  serveTicket([ticket]);
  const { user, router } = renderApp(path);
  await fillLogin(user);
  const plan = await screen.findByRole('img', {
    name: /2D seating plan.*BAL-X3/i,
  });
  expect(router.state.location.pathname).toBe(path);
  expect(within(plan).getByText('Screen')).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('Booked seat'), 'BAL-X2');
  expect(
    screen.getByRole('img', { name: /2D seating plan.*BAL-X2/i }),
  ).toBeTruthy();
  expect(screen.queryByLabelText('Ticket quantity')).toBeNull();
});

test.each([
  ['cancelled', [{ ...ticket, status: 'CANCELLED' as const }]],
  [
    'past',
    [
      {
        ...ticket,
        event: { ...ticket.event, dateTime: '2000-01-01T10:00:00Z' },
      },
    ],
  ],
  ['missing from this wallet', []],
] as const)(
  'does not open a reservation that is %s',
  async (_reason, bookings) => {
    const fetch = serveTicket([...bookings]);
    const { user } = renderApp(path);
    await fillLogin(user);
    await screen.findByRole('heading', { name: 'Booking unavailable' });
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/seats'))).toBe(
      false,
    );
  },
);

test('rejects a released seat on the ticket and retries the saved map', async () => {
  let released = true;
  serveTicket([ticket], () =>
    Response.json(
      released
        ? {
            ...map,
            seats: map.seats.map((s) => ({ ...s, available: true })),
          }
        : map,
    ),
  );
  const { user } = renderApp(path);
  await fillLogin(user);
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /does not match/i,
  );
  expect(screen.queryByRole('meter')).toBeNull();
  released = false;
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByRole('meter', { name: 'Sightline' });
});

test('opens general admission in the hall without assigning a seat or a quality score', async () => {
  serveTicket([historyEntry], () =>
    Response.json({
      eventId: ticket.eventId,
      bookingMode: 'GENERAL_ADMISSION',
      venueLayout: { venueType: 'cinema' },
      seats: [],
    }),
  );
  const { user } = renderApp(path);
  await fillLogin(user);
  await screen.findByRole('heading', { name: 'General admission' });
  expect(screen.queryAllByRole('meter')).toHaveLength(0);
  expect(screen.queryByLabelText('Booked seat')).toBeNull();
});
