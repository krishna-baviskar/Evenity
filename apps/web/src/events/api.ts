import type {
  EventDetails,
  EventListResponse,
  EventSearchInput,
  EventSeatMapResponse,
  ShowtimeSummary,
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
  publicationStatus: z
    .enum([
      'DRAFT',
      'PUBLISHED',
      'PAUSED',
      'COMPLETED',
      'CANCELLED',
      'ARCHIVED',
    ])
    .optional(),
  seriesId: z.uuid().nullish(),
  venueId: z.uuid().nullish(),
  hallId: z.uuid().nullish(),
  durationMinutes: z.int().min(15).max(1440).nullish(),
  classPrices: z.record(z.string(), eventInteger).nullish(),
  posterUrl: z.string().nullish(),
  bannerUrl: z.string().nullish(),
  trailerUrl: z.string().nullish(),
  ageGuidance: z.string().nullish(),
  organizer: z.string().nullish(),
  cancellationPolicy: z.string().nullish(),
}) satisfies z.ZodType<EventDetails>;

const listResponse = z.object({ events: z.array(eventSchema) });

const seatMapSchema = z.object({
  eventId: z.uuid(),
  bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']),
  venueLayout: z.record(z.string(), z.unknown()).nullable(),
  classPrices: z.record(z.string(), eventInteger).optional(),
  seats: z.array(
    z.object({
      seatId: z.string(),
      blockId: z.string(),
      rowLabel: z.string(),
      seatNumber: z.int().min(1),
      seatClass: z.string(),
      available: z.boolean(),
      heldByMe: z.boolean().optional(),
      priceMinor: eventInteger.optional(),
    }),
  ),
}) satisfies z.ZodType<EventSeatMapResponse>;

const showtimeSchema = z.object({
  id: z.uuid(),
  eventCode: z.string(),
  dateTime: z.iso.datetime(),
  venue: z.string(),
  ticketPriceMinor: eventInteger,
  seatsAvailable: eventInteger,
  totalCapacity: eventInteger,
  bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']).optional(),
  durationMinutes: z.int().min(15).max(1440).nullish(),
}) satisfies z.ZodType<ShowtimeSummary>;

const showtimesResponseSchema = z.object({
  showtimes: z.array(showtimeSchema),
});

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

export function fetchEventShowtimes(
  token: string,
  eventId: string,
  signal: AbortSignal,
): Promise<{ showtimes: ShowtimeSummary[] }> {
  return request(
    '/events/' + encodeURIComponent(eventId) + '/showtimes',
    200,
    showtimesResponseSchema,
    { token, signal },
  );
}

export function listPublicEvents(
  signal: AbortSignal,
): Promise<EventListResponse> {
  return request('/public/events', 200, listResponse, { signal });
}

export function searchPublicEvents(
  filters: EventSearchInput,
  signal: AbortSignal,
): Promise<EventListResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const suffix = params.toString();
  return request(
    suffix ? '/public/events/search?' + suffix : '/public/events',
    200,
    listResponse,
    { signal },
  );
}

export function fetchPublicEventSeatMap(
  eventId: string,
  signal: AbortSignal,
): Promise<EventSeatMapResponse> {
  return request(
    '/public/events/' + encodeURIComponent(eventId) + '/seats',
    200,
    seatMapSchema,
    { signal },
  );
}
