import type { BookingHistoryEntry, BookingResponse } from '@evenity/contracts';

import { concert } from './event-fixtures.ts';

export const confirmation: BookingResponse = {
  booking: {
    id: '247cb3e0-80fd-45f1-bc6c-3433f2238d3b',
    eventId: concert.id,
    tickets: 2,
    unitPriceMinor: 100001,
    totalPriceMinor: '200002',
    currency: 'INR',
    bookedAt: '2026-12-11T13:00:00.000Z',
    status: 'CONFIRMED',
  },
  event: {
    name: concert.name,
    venue: concert.venue,
    dateTime: concert.dateTime,
  },
};

export const historyEntry: BookingHistoryEntry = {
  ...confirmation.booking,
  cancelledAt: null,
  event: {
    ...confirmation.event,
    eventCode: concert.eventCode,
    category: concert.category,
  },
};
