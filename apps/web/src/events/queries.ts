import type { EventSearchInput } from '@evenity/contracts';
import { queryOptions } from '@tanstack/react-query';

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
