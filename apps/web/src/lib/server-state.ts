import { ApiError } from './http.ts';

export const accountKey = (accountId: string) =>
  ['private', accountId] as const;
export const eventKey = (accountId: string) =>
  [...accountKey(accountId), 'events'] as const;

export function retryRead(failures: number, error: Error) {
  return (
    failures < 1 &&
    error instanceof ApiError &&
    (error.code === 'NETWORK' ||
      (error.status !== undefined && error.status >= 500))
  );
}
