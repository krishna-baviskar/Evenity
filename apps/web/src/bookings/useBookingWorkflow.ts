import type { EventDetails } from '@evenity/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import type { AccountApi } from '../auth/session.tsx';
import { multiplyPaise } from '../lib/money.ts';
import { refreshQueries } from '../lib/server-state.ts';
import { bookEvent } from './api.ts';
import { bookingRejection, type BookingState } from './booking-state.ts';
import { readFreshHistory } from './queries.ts';

export function useBookingWorkflow(api: AccountApi) {
  const client = useQueryClient();
  const [state, setState] = useState<BookingState>({ stage: 'IDLE' });
  const locked = useRef(false);

  function selectQuantity() {
    if (!locked.current) setState({ stage: 'SELECTING_QUANTITY' });
  }

  function reviewQuantity(
    tickets: number,
    unitPriceMinor: number,
    seatIds?: readonly string[],
  ) {
    if (locked.current) return;
    setState({
      stage: 'REVIEWING',
      review: {
        tickets,
        estimateMinor: multiplyPaise(unitPriceMinor, tickets),
        ...(seatIds && seatIds.length > 0 ? { seatIds: [...seatIds] } : {}),
      },
    });
  }

  async function confirm(
    event: EventDetails,
    onRefreshSeats?: (() => void) | undefined,
  ) {
    if (locked.current || state.stage !== 'REVIEWING') return;
    const started = Date.parse(event.dateTime) <= Date.now();
    if (started || state.review.tickets > event.seatsAvailable) {
      setState({
        stage: started ? 'EVENT_ALREADY_STARTED' : 'INSUFFICIENT_SEATS',
      });
      void refreshQueries(client, api, 'events');
      onRefreshSeats?.();
      return;
    }

    locked.current = true;
    const review = state.review;
    setState({ stage: 'SUBMITTING', review });
    try {
      const payload =
        review.seatIds && review.seatIds.length > 0
          ? { tickets: review.tickets, seatIds: review.seatIds }
          : { tickets: review.tickets };
      const receipt = await api.call((token) =>
        bookEvent(token, event.id, payload),
      );
      if (!api.isCurrent()) return;
      setState({ stage: 'CONFIRMED', receipt, review });
      void refreshQueries(client, api, 'bookings');
      onRefreshSeats?.();
    } catch (error) {
      if (!api.isCurrent()) return;
      const rejection = bookingRejection(error);
      setState(rejection);
      void refreshQueries(client, api, 'events');
      onRefreshSeats?.();
      if (rejection.stage !== 'OUTCOME_UNCERTAIN') {
        locked.current = false;
        return;
      }

      try {
        await readFreshHistory(client, api);
        if (api.isCurrent()) setState({ ...rejection, history: 'REFRESHED' });
      } catch {
        if (api.isCurrent()) setState({ ...rejection, history: 'UNAVAILABLE' });
      }
    }
  }

  return { state, selectQuantity, reviewQuantity, confirm };
}
