import type { EventDetails, EventListResponse } from '@evenity/contracts';
import { z } from 'zod';

import { request } from '../lib/http.ts';

export const eventIntegerLimit = 2_147_483_647;
export const eventInteger = z.int().min(0).max(eventIntegerLimit);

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
