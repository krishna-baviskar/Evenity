import { z } from 'zod';

const errorEnvelope = z.object({
  error: z.object({ code: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/) }),
});

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status?: number,
    readonly requestId?: string,
    readonly retryAfter?: number,
  ) {
    super(code);
  }
}

export function outcomeUncertain(error: unknown) {
  return (
    !(error instanceof ApiError) ||
    error.code === 'NETWORK' ||
    error.code === 'INVALID_RESPONSE' ||
    error.status === 408 ||
    (error.status ?? 0) >= 500
  );
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  token?: string | undefined;
  body?: unknown;
  signal?: AbortSignal | undefined;
}

export async function request<T>(
  path: string,
  status: number,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(
    /\/+$/,
    '',
  );
  const headers = new Headers({ Accept: 'application/json' });
  if (options.token) headers.set('Authorization', 'Bearer ' + options.token);
  if (options.body !== undefined)
    headers.set('Content-Type', 'application/json');

  let response: Response;
  const timeout = AbortSignal.timeout(20_000);
  try {
    response = await fetch(base + path, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
      signal: options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
    });
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiError('NETWORK');
  }

  const rawRequestId = response.headers.get('X-Request-ID');
  const requestId =
    rawRequestId && /^[a-f0-9-]{36}$/i.test(rawRequestId)
      ? rawRequestId
      : undefined;
  const rawRetry = response.headers.get('Retry-After') ?? '';
  const retryAfter = /^\d{1,6}$/.test(rawRetry) ? Number(rawRetry) : undefined;
  let json: unknown;
  if (response.status !== 204) {
    try {
      json = await response.json();
    } catch (cause) {
      if (options.signal?.aborted) throw cause;
    }
  }

  if (!response.ok) {
    const result = errorEnvelope.safeParse(json);
    throw new ApiError(
      result.success ? result.data.error.code : 'HTTP_ERROR',
      response.status,
      requestId,
      retryAfter,
    );
  }

  const result = schema.safeParse(json);
  if (response.status !== status || !result.success) {
    throw new ApiError('INVALID_RESPONSE', response.status, requestId);
  }
  return result.data;
}
