import type { EventSearchInput } from '@evenity/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import type { AccountApi } from '../auth/session.tsx';
import { eventKey } from '../lib/server-state.ts';
import {
  fetchEventSeatMap,
  fetchEventShowtimes,
  listEvents,
  searchEvents,
} from './api.ts';

function eventCollection(
  api: AccountApi,
  scope: 'upcoming' | 'managed' | 'favourites',
  filters?: EventSearchInput,
) {
  const key = eventKey(api.accountId);
  return queryOptions({
    queryKey: filters ? [...key, 'search', filters] : [...key, scope],
    queryFn: ({ signal }) =>
      api.call((token) =>
        filters
          ? searchEvents(token, filters, signal)
          : listEvents(token, signal, scope),
      ),
  });
}

export function discoveryEvents(api: AccountApi, filters?: EventSearchInput) {
  return eventCollection(api, 'upcoming', filters);
}

export function favouriteEvents(api: AccountApi) {
  return eventCollection(api, 'favourites');
}

export function managedEvents(api: AccountApi) {
  return eventCollection(api, 'managed');
}

export function useEventSeatMap(api: AccountApi, id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...eventKey(api.accountId), 'seats', id],
    queryFn: ({ signal }) =>
      api.call((token) => fetchEventSeatMap(token, id, signal)),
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
