import type { EventSearchInput } from '@evenity/contracts';
import { z } from 'zod';

import { parseRupees } from '../lib/money.ts';
import { localToUtc } from '../lib/time.tsx';

export const filterNames = [
  'availability',
  'bookingMode',
  'sort',
  'eventCode',
  'city',
  'language',
  'genre',
  'performer',
  'name',
  'venue',
  'category',
  'startDate',
  'endDate',
  'minPrice',
  'maxPrice',
] as const;
type FilterName = (typeof filterNames)[number];
export type FilterValues = Partial<Record<FilterName, string>>;
export type FilterErrors = Partial<Record<FilterName, string[]>>;

export function readFilters(source: { get(key: string): unknown }) {
  const values: FilterValues = {};
  for (const key of filterNames) {
    const raw = source.get(key);
    if (typeof raw === 'string' && raw.trim()) values[key] = raw.trim();
  }
  return values;
}

const text = z
  .string()
  .refine(
    (value) => !value.includes('\0'),
    'Remove the unsupported character.',
  );
const date = z.string().transform((value, context) => {
  const utc = localToUtc(value + 'T00:00');
  if (utc) return utc;
  context.addIssue({ code: 'custom', message: 'Enter a valid date.' });
  return z.NEVER;
});
const price = z.string().transform((value, context) => {
  const minor = parseRupees(value);
  if (minor !== undefined) return minor;
  context.addIssue({
    code: 'custom',
    message:
      'Enter a price from ₹0 to ₹2,14,74,836.47 with up to two decimal places.',
  });
  return z.NEVER;
});

export const searchFilters = z
  .object({
    availability: z.enum(['available', 'sold-out']).optional(),
    bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']).optional(),
    sort: z.enum(['upcoming', 'recent', 'price-asc', 'price-desc']).optional(),
    eventCode: z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, 'Enter a valid event code.')
      .toUpperCase()
      .optional(),
    city: text.max(100).optional(),
    language: text.max(100).optional(),
    genre: text.max(100).optional(),
    performer: text.max(100).optional(),
    name: text.optional(),
    venue: text.optional(),
    category: text.transform((value) => value.toLowerCase()).optional(),
    startDate: date.optional(),
    endDate: date.optional(),
    minPrice: price.optional(),
    maxPrice: price.optional(),
  })
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
    {
      path: ['endDate'],
      message: 'Before date must be on or after the from date.',
    },
  )
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    {
      path: ['maxPrice'],
      message: 'Maximum price must be at least the minimum.',
    },
  ) satisfies z.ZodType<EventSearchInput>;
