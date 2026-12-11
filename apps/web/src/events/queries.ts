import { queryOptions } from '@tanstack/react-query';

import type { AccountApi } from '../auth/session.tsx';
import { eventKey } from '../lib/server-state.ts';
import { listEvents } from './api.ts';

export function upcomingEvents(api: AccountApi) {
  return queryOptions({
    queryKey: [...eventKey(api.accountId), 'upcoming'],
    queryFn: ({ signal }) => api.call((token) => listEvents(token, signal)),
  });
}
