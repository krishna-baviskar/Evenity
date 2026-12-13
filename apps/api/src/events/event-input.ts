import { z } from 'zod';

import { InvalidRequest } from '../http/errors.ts';
import {
  venueConfigurationSchema,
  type VenueConfiguration,
} from './venue-seating.ts';

export const maxEventInteger = 2_147_483_647;
export const seatCountSchema = z.int().min(1).max(maxEventInteger);

const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('\0'));
const category = text.toLowerCase();
const nonnegativeInteger = z.int().min(0).max(maxEventInteger);
const timestamp = z.iso
  .datetime({ offset: true })
  .regex(/T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/)
  .transform((value) => new Date(value))
  .refine(
    (value) => value.getUTCFullYear() >= 1 && value.getUTCFullYear() <= 9999,
  );

export const createEventSchema = z.strictObject({
  eventCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)
    .toUpperCase(),
  city: text.max(100).nullable().exactOptional(),
  language: text.max(100).nullable().exactOptional(),
  genre: text.max(100).nullable().exactOptional(),
  performer: text.max(100).nullable().exactOptional(),
  synopsis: text.max(1200).nullable().exactOptional(),
  name: text,
  venue: text,
  category,
  dateTime: timestamp,
  ticketPriceMinor: nonnegativeInteger,
  seatsAvailable: nonnegativeInteger,
});

export type EventCreation = z.output<typeof createEventSchema>;

export const addSeatsSchema = z.strictObject({
  seats: seatCountSchema,
});

export const eventIdSchema = z.uuid();

export function parseEventId(value: string): string {
  const id = eventIdSchema.safeParse(value);
  if (!id.success) throw new InvalidRequest('Provide a valid event ID.');
  return id.data;
}

export type EventUpdate = Partial<Omit<EventCreation, 'seatsAvailable'>> & {
  venueConfiguration?: VenueConfiguration;
};

export const updateEventSchema = createEventSchema
  .omit({ seatsAvailable: true })
  .partial()
  .extend({ venueConfiguration: venueConfigurationSchema.optional() })
  .transform(
    (input) =>
      Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ) as EventUpdate,
  )
  .refine((input) => Object.keys(input).length > 0);

const priceQuery = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(nonnegativeInteger);

export const eventSearchSchema = z
  .strictObject({
    availability: z.enum(['available', 'sold-out']).optional(),
    bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']).optional(),
    sort: z.enum(['upcoming', 'recent', 'price-asc', 'price-desc']).optional(),
    eventCode: createEventSchema.shape.eventCode.optional(),
    city: text.max(100).optional(),
    language: text.max(100).optional(),
    genre: text.max(100).optional(),
    performer: text.max(100).optional(),
    name: text.optional(),
    venue: text.optional(),
    category: category.optional(),
    startDate: timestamp.optional(),
    endDate: timestamp.optional(),
    minPrice: priceQuery.optional(),
    maxPrice: priceQuery.optional(),
  })
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
  )
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
  );

export const customerSearchSchema = eventSearchSchema.safeExtend({
  q: text.max(150).optional(),
  limit: z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(30))
    .optional(),
});
export type EventSearch = z.output<typeof customerSearchSchema>;
