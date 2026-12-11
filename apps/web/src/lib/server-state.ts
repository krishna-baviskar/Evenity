import type { QueryClient, QueryFilters } from '@tanstack/react-query';

import type { AccountApi } from '../auth/session.tsx';
import { ApiError } from './http.ts';

export const accountKey = (accountId: string) =>
  ['private', accountId] as const;
export const eventKey = (accountId: string) =>
  [...accountKey(accountId), 'events'] as const;
export const bookingKey = (accountId: string) =>
  [...accountKey(accountId), 'bookings'] as const;

export async function refreshQueries(
  client: QueryClient,
  api: AccountApi,
  area: 'events' | 'bookings',
) {
  if (!api.isCurrent()) return;
  const filters: QueryFilters = {
    queryKey:
      area === 'events' ? eventKey(api.accountId) : accountKey(api.accountId),
  };
  await client.cancelQueries(filters);
  if (api.isCurrent()) await client.invalidateQueries(filters);
}

export function retryRead(failures: number, error: Error) {
  return (
    failures < 1 &&
    error instanceof ApiError &&
    (error.code === 'NETWORK' ||
      (error.status !== undefined && error.status >= 500))
  );
}
