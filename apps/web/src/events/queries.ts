import type { EventSearchInput } from '@evenity/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import type { AccountApi } from '../auth/session.tsx';
import { eventKey } from '../lib/server-state.ts';
import {
  fetchEventSeatMap,
  fetchEventShowtimes,
  fetchPublicEventSeatMap,
  listEvents,
  listPublicEvents,
  searchEvents,
  searchPublicEvents,
} from './api.ts';

function eventCollection(
  api: AccountApi | null,
  scope: 'upcoming' | 'managed' | 'favourites',
  filters?: EventSearchInput,
) {
  const accountScope = api?.accountId ?? 'guest';
  const key = eventKey(accountScope);
  return queryOptions({
    queryKey: filters ? [...key, 'search', filters] : [...key, scope],
    queryFn: ({ signal }) => {
      if (!api) {
        if (scope !== 'upcoming') {
          return Promise.resolve({ events: [] });
        }
        return filters
          ? searchPublicEvents(filters, signal)
          : listPublicEvents(signal);
      }
      return api.call((token) =>
        filters
          ? searchEvents(token, filters, signal)
          : listEvents(token, signal, scope),
      );
    },
  });
}

export function discoveryEvents(
  api: AccountApi | null,
  filters?: EventSearchInput,
) {
  return eventCollection(api, 'upcoming', filters);
}

export function favouriteEvents(api: AccountApi | null) {
  return eventCollection(api, 'favourites');
}

export function managedEvents(api: AccountApi) {
  return eventCollection(api, 'managed');
}

export function useEventSeatMap(
  api: AccountApi | null,
  id: string,
  enabled: boolean,
) {
  const accountScope = api?.accountId ?? 'guest';
  return useQuery({
    queryKey: [...eventKey(accountScope), 'seats', id],
    queryFn: ({ signal }) =>
      api
        ? api.call((token) => fetchEventSeatMap(token, id, signal))
        : fetchPublicEventSeatMap(id, signal),
    enabled,
  });
}

export function useEventShowtimes(
  api: AccountApi,
  id: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...eventKey(api.accountId), 'showtimes', id],
    queryFn: ({ signal }) =>
      api.call((token) => fetchEventShowtimes(token, id, signal)),
    enabled,
  });
}

export function useEventDetails(
  api: AccountApi,
  id: string,
  scope: 'upcoming' | 'managed' = 'upcoming',
) {
  const normalized = id.toLowerCase();
  return useQuery({
    ...(scope === 'managed' ? managedEvents(api) : discoveryEvents(api)),
    enabled: z.uuid().safeParse(id).success,
    select: ({ events }) =>
      events.find((event) => event.id === normalized) ?? null,
  });
}
