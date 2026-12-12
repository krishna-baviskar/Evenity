import type { BookingHistoryEntry, BookingResponse } from '@evenity/contracts';

import { ApiError, outcomeUncertain } from '../lib/http.ts';

export function isUpcomingBooking(ticket: BookingHistoryEntry, now: number) {
  return (
    ticket.status === 'CONFIRMED' && Date.parse(ticket.event.dateTime) > now
  );
}

export interface BookingReview {
  tickets: number;
  estimateMinor: bigint;
  seatIds?: string[] | undefined;
}

type BookingConflict =
  | 'INSUFFICIENT_SEATS'
  | 'SEAT_UNAVAILABLE'
  | 'EVENT_UNAVAILABLE'
  | 'EVENT_ALREADY_STARTED'
  | 'AUTHENTICATION_REQUIRED'
  | 'REQUEST_FAILED';

export type BookingState =
  | { stage: 'IDLE' | 'SELECTING_QUANTITY' }
  | { stage: 'REVIEWING' | 'SUBMITTING'; review: BookingReview }
  | { stage: 'CONFIRMED'; receipt: BookingResponse; review: BookingReview }
  | { stage: BookingConflict }
  | {
      stage: 'OUTCOME_UNCERTAIN';
      history: 'CHECKING' | 'REFRESHED' | 'UNAVAILABLE';
      requestId?: string | undefined;
    };

export function bookingRejection(error: unknown): BookingState {
  if (outcomeUncertain(error)) {
    return {
      stage: 'OUTCOME_UNCERTAIN',
      history: 'CHECKING',
      requestId: error instanceof ApiError ? error.requestId : undefined,
    };
  }

  if (error instanceof ApiError) {
    if (error.status === 401) return { stage: 'AUTHENTICATION_REQUIRED' };
    if (error.code === 'SEAT_UNAVAILABLE') return { stage: 'SEAT_UNAVAILABLE' };
    if (error.code === 'INSUFFICIENT_SEATS')
      return { stage: 'INSUFFICIENT_SEATS' };
    if (error.code === 'EVENT_ALREADY_STARTED')
      return { stage: 'EVENT_ALREADY_STARTED' };
    if (error.status === 404) return { stage: 'EVENT_UNAVAILABLE' };
  }
  return { stage: 'REQUEST_FAILED' };
}

export function bookingMessage(stage: BookingState['stage']) {
  switch (stage) {
    case 'INSUFFICIENT_SEATS':
      return 'There are fewer seats available. Choose a new quantity.';
    case 'SEAT_UNAVAILABLE':
      return 'One or more selected seats were just reserved. Choose another available seat.';
    case 'EVENT_ALREADY_STARTED':
      return 'This event has already started.';
    case 'EVENT_UNAVAILABLE':
      return 'This event is no longer available.';
    case 'REQUEST_FAILED':
      return 'The booking was rejected. Review the quantity and try again.';
    default:
      return undefined;
  }
}
