import type {
  EventSeatMapResponse,
  EventVenueConfigurationResponse,
} from '@evenity/contracts';
import { z } from 'zod';

import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { EventHasActiveBookings, EventNotFound } from './errors.ts';
import { withActiveEvent } from './event-lock.ts';

const seatToken = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/);

const blockLayoutSchema = z.strictObject({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  rowLabels: z.array(seatToken).min(1).max(32),
  seatsPerRow: z.int().min(1).max(60),
  seatClass: z.string().trim().min(1).max(32),
  idPrefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{0,12}$/)
    .optional(),
  seatNumberStart: z.int().min(1).max(500).optional(),
});

export const venueConfigurationSchema = z
  .strictObject({
    bookingMode: z.enum(['GENERAL_ADMISSION', 'ASSIGNED_SEATING']),
    venueType: z.enum([
      'cinema',
      'concert',
      'theatre',
      'sports',
      'conference',
      'festival',
    ]),
    blocks: z.array(blockLayoutSchema).max(16).optional(),
    venueConfig: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.bookingMode === 'ASSIGNED_SEATING' &&
      (!value.blocks || value.blocks.length === 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['blocks'],
        message: 'Assigned seating requires at least one seating block.',
      });
    }
  });

export type VenueConfiguration = z.output<typeof venueConfigurationSchema>;

interface MaterializedSeat {
  seatId: string;
  blockId: string;
  rowLabel: string;
  seatNumber: number;
  seatClass: string;
}

export function materializeSeats(
  blocks: NonNullable<VenueConfiguration['blocks']>,
): MaterializedSeat[] {
  const seats: MaterializedSeat[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const prefix = block.idPrefix ?? '';
    const startNumber = block.seatNumberStart ?? 1;
    for (const rowLabel of block.rowLabels) {
      for (let idx = 0; idx < block.seatsPerRow; idx += 1) {
        const seatNumber = startNumber + idx;
        const seatId = `${prefix}${rowLabel}${seatNumber}`;
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(seatId)) {
          throw new InvalidRequest(`Invalid generated seat ID ${seatId}.`);
        }
        if (seen.has(seatId)) {
          throw new InvalidRequest(
            `Duplicate generated seat ID ${seatId}. Use distinct row prefixes across blocks.`,
          );
        }
        seen.add(seatId);
        seats.push({
          seatId,
          blockId: block.id,
          rowLabel,
          seatNumber,
          seatClass: block.seatClass,
        });
      }
    }
  }

  if (seats.length === 0 || seats.length > 2_000) {
    throw new InvalidRequest(
      'Assigned seating layout must generate between 1 and 2000 seats.',
    );
  }
  return seats;
}

export async function configureEventVenue(
  database: PrismaClient,
  eventId: string,
  input: VenueConfiguration,
): Promise<EventVenueConfigurationResponse> {
  return withActiveEvent(database, eventId, async (transaction, current) => {
    const activeBooking = await transaction.booking.findFirst({
      where: { eventId, status: 'CONFIRMED' },
      select: { id: true },
    });
    if (activeBooking) {
      throw new EventHasActiveBookings();
    }

    await transaction.eventSeat.deleteMany({ where: { eventId } });

    const storedLayout = input as unknown as Prisma.InputJsonObject;

    if (input.bookingMode === 'ASSIGNED_SEATING') {
      const seats = materializeSeats(input.blocks ?? []);
      await transaction.eventSeat.createMany({
        data: seats.map((seat) => ({
          eventId,
          ...seat,
        })),
      });
      await transaction.event.update({
        where: { id: eventId },
        data: {
          bookingMode: 'ASSIGNED_SEATING',
          venueLayout: storedLayout,
          totalCapacity: seats.length,
          seatsAvailable: seats.length,
        },
        select: { id: true },
      });

      return {
        venue: {
          eventId,
          bookingMode: 'ASSIGNED_SEATING',
          venueType: input.venueType,
          totalSeats: seats.length,
          availableSeats: seats.length,
        },
      };
    }

    await transaction.event.update({
      where: { id: eventId },
      data: {
        bookingMode: 'GENERAL_ADMISSION',
        venueLayout: storedLayout,
      },
      select: { id: true },
    });

    return {
      venue: {
        eventId,
        bookingMode: 'GENERAL_ADMISSION',
        venueType: input.venueType,
        totalSeats: current.totalCapacity,
        availableSeats: current.seatsAvailable,
      },
    };
  });
}

export async function getEventSeatMap(
  database: PrismaClient,
  eventId: string,
): Promise<EventSeatMapResponse> {
  const event = await database.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: {
      id: true,
      bookingMode: true,
      venueLayout: true,
      eventSeats: {
        orderBy: [
          { blockId: 'asc' },
          { rowLabel: 'asc' },
          { seatNumber: 'asc' },
          { seatId: 'asc' },
        ],
        select: {
          seatId: true,
          blockId: true,
          rowLabel: true,
          seatNumber: true,
          seatClass: true,
          activeBookingId: true,
        },
      },
    },
  });

  if (!event) throw new EventNotFound();

  return {
    eventId: event.id,
    bookingMode: event.bookingMode,
    venueLayout:
      event.venueLayout && typeof event.venueLayout === 'object'
        ? (event.venueLayout as Record<string, unknown>)
        : null,
    seats: event.eventSeats.map((seat) => ({
      seatId: seat.seatId,
      blockId: seat.blockId,
      rowLabel: seat.rowLabel,
      seatNumber: seat.seatNumber,
      seatClass: seat.seatClass,
      available: seat.activeBookingId === null,
    })),
  };
}
