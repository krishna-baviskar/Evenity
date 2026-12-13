import type {
  EventCreationInput,
  EventDetails,
  EventUpdateInput,
} from '@evenity/contracts';
import { z } from 'zod';

import { parseRupees } from '../lib/money.ts';
import { parseWholeNumber } from '../lib/numbers.ts';
import { localToUtc, toLocalInput } from '../lib/time.tsx';

const description = (label: string) =>
  z
    .string()
    .trim()
    .min(1, 'Enter ' + label + '.')
    .refine(
      (value) => !value.includes('\0'),
      'Remove the unsupported character.',
    );

export const editableEvent = z.object({
  eventCode: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/,
      'Use up to 64 letters, numbers, dots, hyphens or underscores. Start with a letter or number.',
    )
    .toUpperCase(),
  city: z
    .string()
    .trim()
    .max(100)
    .refine((value) => !value.includes('\0'))
    .transform((value) => value || null)
    .optional(),
  language: z
    .string()
    .trim()
    .max(100)
    .refine((value) => !value.includes('\0'))
    .transform((value) => value || null)
    .optional(),
  genre: z
    .string()
    .trim()
    .max(100)
    .refine((value) => !value.includes('\0'))
    .transform((value) => value || null)
    .optional(),
  performer: z
    .string()
    .trim()
    .max(100)
    .refine((value) => !value.includes('\0'))
    .transform((value) => value || null)
    .optional(),
  synopsis: z
    .string()
    .trim()
    .max(1200)
    .refine((value) => !value.includes('\0'))
    .transform((value) => value || null)
    .optional(),
  name: description('an event name'),
  venue: description('a venue'),
  category: description('a category').toLowerCase(),
  dateTime: z.iso.datetime({ error: 'Enter a valid local date and time.' }),
  ticketPriceMinor: z.string().transform((value, context) => {
    const minor = parseRupees(value);
    if (minor !== undefined) return minor;
    context.addIssue({
      code: 'custom',
      message:
        'Enter a price from ₹0 to ₹2,14,74,836.47 with up to two decimal places.',
    });
    return z.NEVER;
  }),
});

export const newEvent = editableEvent.extend({
  seatsAvailable: z.string().transform((value, context) => {
    const seats = parseWholeNumber(value.trim(), 0);
    if (seats !== undefined) return seats;
    context.addIssue({
      code: 'custom',
      message: 'Enter a whole number from 0 to 2,147,483,647.',
    });
    return z.NEVER;
  }),
}) satisfies z.ZodType<EventCreationInput>;

export function eventFormInput(
  form: HTMLFormElement,
  event: EventDetails | undefined,
) {
  const input = Object.fromEntries(new FormData(form));
  const wallTime = input.dateTime;
  const dateTime =
    event && wallTime === toLocalInput(event.dateTime)
      ? event.dateTime
      : typeof wallTime === 'string'
        ? localToUtc(wallTime)
        : undefined;
  for (const key of [
    'city',
    'language',
    'genre',
    'performer',
    'synopsis',
  ] as const) {
    if (!event?.[key] && input[key] === '') delete input[key];
  }
  return { ...input, dateTime };
}

export function changedEventFields(
  event: EventDetails,
  edit: z.output<typeof editableEvent>,
): EventUpdateInput {
  return Object.fromEntries(
    Object.entries(edit).filter(
      ([key, value]) => event[key as keyof typeof edit] !== value,
    ),
  );
}
