import type { SeatHoldDetails } from '@evenity/contracts';
import { json, Router } from 'express';
import { z } from 'zod';

import { createAuthentication, requireIdentity } from '../auth/access.ts';
import type { Clock, createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import {
  parseClassPrices,
  resolveSeatPriceMinor,
} from '../events/class-pricing.ts';
import { parseEventId } from '../events/event-input.ts';
import { withActiveEvent, withEventTransaction } from '../events/event-lock.ts';
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { bookingInput, parseBookingId } from './booking-input.ts';
import { lockRequestedEventSeats } from './booking-repository.ts';
import {
  EventAlreadyStarted,
  HoldLimitExceeded,
  HoldNotFound,
  InsufficientSeats,
  SeatUnavailable,
} from './errors.ts';

export const DEFAULT_HOLD_DURATION_MS = 5 * 60_000;
const MAX_ACTIVE_HOLDS_PER_USER_EVENT = 2;
const MAX_HELD_TICKETS_PER_USER_EVENT = 10;

export async function expireStaleHolds(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date,
) {
  await tx.seatHold.updateMany({
    where: {
      eventId,
      status: 'ACTIVE',
      expiresAt: { lte: now },
    },
    data: { status: 'EXPIRED', updatedAt: now },
  });
}

export async function countActiveHeldTickets(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date,
  excludeUserId?: string,
): Promise<number> {
  const agg = await tx.seatHold.aggregate({
    where: {
      eventId,
      status: 'ACTIVE',
      expiresAt: { gt: now },
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {}),
    },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}

function toHoldDetails(
  hold: {
    id: string;
    eventId: string;
    quantity: number;
    status: 'ACTIVE' | 'EXPIRED' | 'RELEASED' | 'CONSUMED';
    totalTicketPriceMinor: bigint;
    expiresAt: Date;
  },
  seatIds: string[],
): SeatHoldDetails {
  return {
    id: hold.id,
    eventId: hold.eventId,
    quantity: hold.quantity,
    seatIds,
    status: hold.status,
    totalTicketPriceMinor: hold.totalTicketPriceMinor.toString(),
    expiresAt: hold.expiresAt.toISOString(),
  };
}

export async function createSeatHold(
  database: PrismaClient,
  eventId: string,
  userId: string,
  tickets: number,
  clock: Clock,
  seatIds?: readonly string[],
  holdDurationMs: number = DEFAULT_HOLD_DURATION_MS,
): Promise<SeatHoldDetails> {
  return withActiveEvent(database, eventId, async (tx, event) => {
    const now = clock();
    if (event.dateTime <= now) throw new EventAlreadyStarted();

    await expireStaleHolds(tx, eventId, now);

    const existingUserHolds = await tx.seatHold.findMany({
      where: {
        eventId,
        userId,
        status: 'ACTIVE',
        expiresAt: { gt: now },
      },
      select: { id: true, quantity: true },
    });
    const userHeldQuantity = existingUserHolds.reduce(
      (sum, h) => sum + h.quantity,
      0,
    );
    if (
      existingUserHolds.length >= MAX_ACTIVE_HOLDS_PER_USER_EVENT ||
      userHeldQuantity + tickets > MAX_HELD_TICKETS_PER_USER_EVENT
    ) {
      throw new HoldLimitExceeded();
    }

    const totalActiveHeld = await countActiveHeldTickets(tx, eventId, now);
    if (tickets > event.seatsAvailable - totalActiveHeld) {
      if (event.bookingMode === 'ASSIGNED_SEATING') throw new SeatUnavailable();
      throw new InsufficientSeats();
    }

    const eventRow = await tx.event.findUnique({
      where: { id: eventId },
      select: { classPrices: true, publicationStatus: true },
    });
    if (eventRow && eventRow.publicationStatus !== 'PUBLISHED') {
      throw new InvalidRequest(
        'This performance is not open for reservations.',
      );
    }
    const classPrices = parseClassPrices(eventRow?.classPrices);
    const expiresAt = new Date(now.getTime() + holdDurationMs);

    if (event.bookingMode === 'GENERAL_ADMISSION') {
      if (seatIds !== undefined) {
        throw new InvalidRequest(
          'General admission events do not accept assigned seat identifiers.',
        );
      }
      const totalTicketPriceMinor =
        BigInt(event.ticketPriceMinor) * BigInt(tickets);
      const created = await tx.seatHold.create({
        data: {
          eventId,
          userId,
          quantity: tickets,
          status: 'ACTIVE',
          totalTicketPriceMinor,
          expiresAt,
          createdAt: now,
          updatedAt: now,
        },
      });
      return toHoldDetails(created, []);
    }

    if (!seatIds || seatIds.length !== tickets) {
      throw new InvalidRequest(
        'Provide assigned seat identifiers matching the ticket quantity.',
      );
    }
    if (new Set(seatIds).size !== seatIds.length) {
      throw new InvalidRequest(
        'Seat identifiers must be unique within a hold request.',
      );
    }

    const lockedSeats = await lockRequestedEventSeats(tx, eventId, seatIds);
    if (lockedSeats.length !== seatIds.length) {
      throw new InvalidRequest(
        'One or more seat identifiers do not belong to this event.',
      );
    }
    if (lockedSeats.some((s) => s.activeBookingId !== null)) {
      throw new SeatUnavailable();
    }

    const conflictingHoldItem = await tx.seatHoldItem.findFirst({
      where: {
        eventSeatId: { in: lockedSeats.map((s) => s.id) },
        hold: {
          status: 'ACTIVE',
          expiresAt: { gt: now },
        },
      },
      select: { holdId: true },
    });
    if (conflictingHoldItem) {
      throw new SeatUnavailable();
    }

    const seatDetails = await tx.eventSeat.findMany({
      where: { id: { in: lockedSeats.map((s) => s.id) } },
      select: { id: true, seatId: true, seatClass: true },
    });
    const detailByCode = new Map(seatDetails.map((s) => [s.seatId, s]));

    let totalTicketPriceMinor = 0n;
    const items = seatIds.map((code) => {
      const detail = detailByCode.get(code)!;
      const priceMinor = resolveSeatPriceMinor(
        detail.seatClass,
        event.ticketPriceMinor,
        classPrices,
      );
      totalTicketPriceMinor += BigInt(priceMinor);
      return {
        eventSeatId: detail.id,
        seatId: code,
        seatClass: detail.seatClass,
        priceMinor,
      };
    });

    const created = await tx.seatHold.create({
      data: {
        eventId,
        userId,
        quantity: tickets,
        status: 'ACTIVE',
        totalTicketPriceMinor,
        expiresAt,
        createdAt: now,
        updatedAt: now,
        items: { createMany: { data: items } },
      },
    });
    return toHoldDetails(created, [...seatIds]);
  });
}

export async function releaseSeatHold(
  database: PrismaClient,
  holdId: string,
  userId: string,
  clock: Clock,
): Promise<SeatHoldDetails> {
  return withEventTransaction(database, async (tx) => {
    const now = clock();
    const hold = await tx.seatHold.findFirst({
      where: { id: holdId, userId },
      include: { items: { orderBy: { seatId: 'asc' } } },
    });
    if (!hold) throw new HoldNotFound();

    const seatIds = hold.items.map((item) => item.seatId);
    if (hold.status === 'RELEASED' || hold.status === 'EXPIRED') {
      return toHoldDetails(hold, seatIds);
    }
    if (hold.status === 'CONSUMED') {
      throw new InvalidRequest('Consumed holds cannot be released.');
    }

    const nextStatus = hold.expiresAt <= now ? 'EXPIRED' : 'RELEASED';
    const updated = await tx.seatHold.update({
      where: { id: hold.id },
      data: { status: nextStatus, updatedAt: now },
    });
    return toHoldDetails(updated, seatIds);
  });
}

export function createHoldsRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.delete('/:id', async (request, response) => {
    const holdId = parseBookingId(request.params.id);
    const { id: userId } = requireIdentity(request);
    const hold = await releaseSeatHold(database, holdId, userId, clock);
    response.json({ hold });
  });

  return router;
}

export const createHoldInputSchema = bookingInput.extend({
  holdDurationSeconds: z.int().min(30).max(900).optional(),
});

export function createEventHoldsRouter(database: PrismaClient, clock: Clock) {
  const router = Router();
  router.post(
    '/:id/holds',
    json({ limit: '8kb' }),
    async (request, response) => {
      const eventId = parseEventId(request.params.id);
      const { id: userId } = requireIdentity(request);
      const parsed = createHoldInputSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new InvalidRequest('Provide valid seat hold details.');
      }
      const hold = await createSeatHold(
        database,
        eventId,
        userId,
        parsed.data.tickets,
        clock,
        parsed.data.seatIds,
        parsed.data.holdDurationSeconds
          ? parsed.data.holdDurationSeconds * 1000
          : DEFAULT_HOLD_DURATION_MS,
      );
      response.status(201).json({ hold });
    },
  );
  return router;
}
