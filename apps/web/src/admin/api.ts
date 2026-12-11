import type {
  AddSeatsInput,
  EventPublicationInput,
  EventResponse,
  EventUpdateInput,
  EventVenueConfigurationInput,
  EventVenueConfigurationResponse,
} from '@evenity/contracts';
import { z } from 'zod';

import { eventSchema } from '../events/api.ts';
import { ApiError, request } from '../lib/http.ts';

const response = z.object({
  event: eventSchema,
}) satisfies z.ZodType<EventResponse>;

const venueConfigurationResponse = z.object({
  venue: z.object({
    eventId: z.uuid(),
    bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']),
    venueType: z.string(),
    totalSeats: z.int().nonnegative(),
    availableSeats: z.int().nonnegative(),
  }),
}) satisfies z.ZodType<EventVenueConfigurationResponse>;

export function createEvent(
  token: string,
  body: EventPublicationInput,
): Promise<EventResponse> {
  return request('/events', 201, response, { method: 'POST', token, body });
}

export async function updateEvent(
  token: string,
  id: string,
  body: EventUpdateInput,
): Promise<EventResponse> {
  const result = await request(
    '/events/' + encodeURIComponent(id),
    200,
    response,
    { method: 'PUT', token, body },
  );
  if (result.event.id !== id) throw new ApiError('INVALID_RESPONSE', 200);
  return result;
}

export async function configureEventVenue(
  token: string,
  id: string,
  body: EventVenueConfigurationInput,
): Promise<EventVenueConfigurationResponse> {
  const result = await request(
    '/events/' + encodeURIComponent(id) + '/venue',
    200,
    venueConfigurationResponse,
    { method: 'PUT', token, body },
  );
  if (result.venue.eventId !== id) throw new ApiError('INVALID_RESPONSE', 200);
  return result;
}

export async function addEventSeats(
  token: string,
  id: string,
  body: AddSeatsInput,
): Promise<EventResponse> {
  const result = await request(
    '/events/' + encodeURIComponent(id) + '/add-seats',
    200,
    response,
    { method: 'POST', token, body },
  );
  if (result.event.id !== id) throw new ApiError('INVALID_RESPONSE', 200);
  return result;
}

export function deleteEvent(token: string, id: string): Promise<undefined> {
  return request('/events/' + encodeURIComponent(id), 204, z.undefined(), {
    method: 'DELETE',
    token,
  });
}
