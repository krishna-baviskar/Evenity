import { queryOptions, type QueryClient } from '@tanstack/react-query';

import type { AccountApi } from '../auth/session.tsx';
import { bookingKey } from '../lib/server-state.ts';
import { listBookings } from './api.ts';

export function bookingHistory(api: AccountApi) {
  return queryOptions({
    queryKey: bookingKey(api.accountId),
    queryFn: ({ signal }) => api.call((token) => listBookings(token, signal)),
  });
}

export async function readFreshHistory(client: QueryClient, api: AccountApi) {
  const options = bookingHistory(api);
  await client.cancelQueries({ queryKey: options.queryKey });
  if (!api.isCurrent()) return undefined;
  return client.fetchQuery({ ...options, staleTime: 0 });
}
