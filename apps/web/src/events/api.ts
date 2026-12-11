import type {
  EventDetails,
  EventListResponse,
  EventSearchInput,
} from '@evenity/contracts';
import { z } from 'zod';

import { request } from '../lib/http.ts';
import { maxEventInteger } from '../lib/numbers.ts';

export const eventInteger = z.int().min(0).max(maxEventInteger);

export const eventSchema = z.object({
  id: z.uuid(),
  eventCode: z.string(),
  name: z.string(),
  venue: z.string(),
  category: z.string(),
  dateTime: z.iso.datetime(),
  ticketPriceMinor: eventInteger,
  seatsAvailable: eventInteger,
  totalCapacity: eventInteger,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<EventDetails>;

const listResponse = z.object({ events: z.array(eventSchema) });

export function listEvents(
  token: string,
  signal: AbortSignal,
): Promise<EventListResponse> {
  return request('/events', 200, listResponse, { token, signal });
}

export function searchEvents(
  token: string,
  filters: EventSearchInput,
  signal: AbortSignal,
): Promise<EventListResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return request('/events/search?' + params, 200, listResponse, {
    token,
    signal,
  });
}
