import type { EventSearchInput } from '@evenity/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import type { AccountApi } from '../auth/session.tsx';
import { eventKey } from '../lib/server-state.ts';
import { listEvents, searchEvents } from './api.ts';

export function discoveryEvents(api: AccountApi, filters?: EventSearchInput) {
  const key = eventKey(api.accountId);
  return queryOptions({
    queryKey: filters ? [...key, 'search', filters] : [...key, 'upcoming'],
    queryFn: ({ signal }) =>
      api.call((token) =>
        filters
          ? searchEvents(token, filters, signal)
          : listEvents(token, signal),
      ),
  });
}

export function useEventDetails(api: AccountApi, id: string) {
  const normalized = id.toLowerCase();
  return useQuery({
    ...discoveryEvents(api),
    enabled: z.uuid().safeParse(id).success,
    select: ({ events }) =>
      events.find((event) => event.id === normalized) ?? null,
  });
}
