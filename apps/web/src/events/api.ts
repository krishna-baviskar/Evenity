import type {
  EventDetails,
  EventListResponse,
  EventSearchInput,
  EventSeatMapResponse,
} from '@evenity/contracts';
import { z } from 'zod';

import { request } from '../lib/http.ts';
import { maxEventInteger } from '../lib/numbers.ts';

export const eventInteger = z.int().min(0).max(maxEventInteger);

export const eventSchema = z.object({
  id: z.uuid(),
  favourite: z.boolean().optional(),
  eventCode: z.string(),
  name: z.string(),
  city: z.string().nullish(),
  language: z.string().nullish(),
  genre: z.string().nullish(),
  performer: z.string().nullish(),
  synopsis: z.string().nullish(),
  venue: z.string(),
  category: z.string(),
  dateTime: z.iso.datetime(),
  ticketPriceMinor: eventInteger,
  seatsAvailable: eventInteger,
  totalCapacity: eventInteger,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']).optional(),
}) satisfies z.ZodType<EventDetails>;

const listResponse = z.object({ events: z.array(eventSchema) });

const seatMapSchema = z.object({
  eventId: z.uuid(),
  bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']),
  venueLayout: z.record(z.string(), z.unknown()).nullable(),
  seats: z.array(
    z.object({
      seatId: z.string(),
      blockId: z.string(),
      rowLabel: z.string(),
      seatNumber: z.int().min(1),
      seatClass: z.string(),
      available: z.boolean(),
    }),
  ),
}) satisfies z.ZodType<EventSeatMapResponse>;

export function listEvents(
  token: string,
  signal: AbortSignal,
  scope: 'upcoming' | 'managed' | 'favourites' = 'upcoming',
): Promise<EventListResponse> {
  return request(
    scope === 'upcoming' ? '/events' : '/events/' + scope,
    200,
    listResponse,
    { token, signal },
  );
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

export function fetchEventSeatMap(
  token: string,
  eventId: string,
  signal: AbortSignal,
): Promise<EventSeatMapResponse> {
  return request(
    '/events/' + encodeURIComponent(eventId) + '/seats',
    200,
    seatMapSchema,
    { token, signal },
  );
}

export function saveFavourite(token: string, eventId: string, save: boolean) {
  return request(
    '/events/' + encodeURIComponent(eventId) + '/favourite',
    204,
    z.undefined(),
    { token, method: save ? 'PUT' : 'DELETE' },
  );
}
