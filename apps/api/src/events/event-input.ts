import { z } from 'zod';

const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('\0'));
const nonnegativeInteger = z.int().min(0).max(2_147_483_647);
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
  name: text,
  venue: text,
  category: text.toLowerCase(),
  dateTime: timestamp,
  ticketPriceMinor: nonnegativeInteger,
  seatsAvailable: nonnegativeInteger,
});

export type EventCreation = z.output<typeof createEventSchema>;

export const eventSearchSchema = z.strictObject({
  name: text.optional(),
  venue: text.optional(),
});

export type EventSearch = z.output<typeof eventSearchSchema>;
