import { json, Router } from 'express';
import { z } from 'zod';

import {
  createAuthentication,
  requireIdentity,
  requireRoles,
} from '../auth/access.ts';
import type { Clock, createJwtService, JwtConfig } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import { parseBookingId } from '../bookings/booking-input.ts';
import { withEventTransaction } from '../events/event-lock.ts';
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { TicketAlreadyCheckedIn, TicketInvalid } from './errors.ts';
import { verifyTicketQrToken } from './ticket-tokens.ts';

function sanitizeCsvCell(
  value: string | number | bigint | null | undefined,
): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replaceAll('"', '""')}"`;
  }
  return formulaSafe;
}

const scanInputSchema = z
  .strictObject({
    qrToken: z.string().trim().min(8).max(240).optional(),
    ticketCode: z.string().trim().min(4).max(40).optional(),
    eventId: z.uuid().optional(),
  })
  .refine((v) => Boolean(v.qrToken || v.ticketCode), {
    message: 'Provide a QR token or ticket code.',
  });

export function createAdminOperationsRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  jwtConfig: JwtConfig,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const parseJson = json({ limit: '16kb' });

  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
    requireRoles('ADMIN'),
  );

  router.post('/check-in/scan', parseJson, async (request, response) => {
    const parsed = scanInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide a valid QR token or ticket code.');
    }
    const { id: adminId } = requireIdentity(request);
    const input = parsed.data;

    let resolvedTicketId: string | undefined;
    if (input.qrToken) {
      const verified = verifyTicketQrToken(jwtConfig.key, input.qrToken);
      if (!verified) {
        throw new TicketInvalid();
      }
      if (input.eventId && verified.eventId !== input.eventId) {
        throw new TicketInvalid();
      }
      resolvedTicketId = verified.ticketId;
    }

    const result = await withEventTransaction(database, async (tx) => {
      const now = clock();
      const [locked] = resolvedTicketId
        ? await tx.$queryRaw<
            Array<{
              id: string;
              bookingId: string;
              eventId: string;
              ticketCode: string;
              seatId: string | null;
              seatClass: string;
              status: string;
              checkedInAt: Date | null;
            }>
          >`
            SELECT "id", "booking_id" AS "bookingId", "event_id" AS "eventId",
                   "ticket_code" AS "ticketCode", "seat_id" AS "seatId",
                   "seat_class" AS "seatClass", "status",
                   "checked_in_at" AS "checkedInAt"
            FROM "issued_tickets"
            WHERE "id" = ${resolvedTicketId}::uuid
            FOR UPDATE
          `
        : await tx.$queryRaw<
            Array<{
              id: string;
              bookingId: string;
              eventId: string;
              ticketCode: string;
              seatId: string | null;
              seatClass: string;
              status: string;
              checkedInAt: Date | null;
            }>
          >`
            SELECT "id", "booking_id" AS "bookingId", "event_id" AS "eventId",
                   "ticket_code" AS "ticketCode", "seat_id" AS "seatId",
                   "seat_class" AS "seatClass", "status",
                   "checked_in_at" AS "checkedInAt"
            FROM "issued_tickets"
            WHERE "ticket_code" = ${(input.ticketCode ?? '').toUpperCase()}
            FOR UPDATE
          `;

      if (!locked || (input.eventId && locked.eventId !== input.eventId)) {
        throw new TicketInvalid();
      }

      const booking = await tx.booking.findUnique({
        where: { id: locked.bookingId },
        select: {
          status: true,
          event: {
            select: {
              name: true,
              venue: true,
              dateTime: true,
              deletedAt: true,
            },
          },
        },
      });
      if (
        !booking ||
        booking.status !== 'CONFIRMED' ||
        booking.event.deletedAt !== null ||
        locked.status === 'CANCELLED'
      ) {
        throw new TicketInvalid();
      }

      if (locked.status === 'CHECKED_IN') {
        throw new TicketAlreadyCheckedIn();
      }

      await tx.issuedTicket.update({
        where: { id: locked.id },
        data: {
          status: 'CHECKED_IN',
          checkedInAt: now,
          checkedInById: adminId,
        },
      });

      await tx.ticketCheckIn.create({
        data: {
          ticketId: locked.id,
          eventId: locked.eventId,
          scannedById: adminId,
          outcome: 'ACCEPTED',
          scannedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'TICKET_CHECK_IN',
          entityType: 'ISSUED_TICKET',
          entityId: locked.id,
          outcome: 'SUCCESS',
          summary: {
            ticketCode: locked.ticketCode,
            eventId: locked.eventId,
            seatId: locked.seatId,
          } as Prisma.InputJsonObject,
          createdAt: now,
        },
      });

      return {
        ticketId: locked.id,
        ticketCode: locked.ticketCode,
        bookingId: locked.bookingId,
        eventId: locked.eventId,
        eventName: booking.event.name,
        venue: booking.event.venue,
        dateTime: booking.event.dateTime.toISOString(),
        seatId: locked.seatId,
        seatClass: locked.seatClass,
        status: 'CHECKED_IN',
        checkedInAt: now.toISOString(),
      };
    });

    response.json({ checkIn: result });
  });

  router.get('/check-in/stats', async (request, response) => {
    const eventId =
      typeof request.query.eventId === 'string' &&
      z.uuid().safeParse(request.query.eventId).success
        ? request.query.eventId
        : undefined;

    const whereValid = {
      ...(eventId ? { eventId } : {}),
      status: { in: ['VALID', 'CHECKED_IN'] },
    };

    const [confirmedTickets, checkedInTickets, recentScans] = await Promise.all(
      [
        database.issuedTicket.count({ where: whereValid }),
        database.issuedTicket.count({
          where: { ...(eventId ? { eventId } : {}), status: 'CHECKED_IN' },
        }),
        database.ticketCheckIn.findMany({
          where: eventId ? { eventId } : {},
          orderBy: [{ scannedAt: 'desc' }],
          take: 15,
          include: {
            ticket: { select: { ticketCode: true, seatId: true } },
            event: { select: { name: true } },
          },
        }),
      ],
    );

    const remainingTickets = Math.max(0, confirmedTickets - checkedInTickets);
    const checkInPercentage =
      confirmedTickets > 0
        ? Math.round((checkedInTickets / confirmedTickets) * 1000) / 10
        : 0;

    response.json({
      confirmedTickets,
      checkedInTickets,
      remainingTickets,
      checkInPercentage,
      recentScans: recentScans.map((s) => ({
        id: s.id,
        ticketCode: s.ticket.ticketCode,
        seatId: s.ticket.seatId,
        eventName: s.event.name,
        outcome: s.outcome,
        scannedAt: s.scannedAt.toISOString(),
      })),
    });
  });

  router.get('/bookings', async (request, response) => {
    const q = typeof request.query.q === 'string' ? request.query.q.trim() : '';
    const status =
      request.query.status === 'CONFIRMED' ||
      request.query.status === 'CANCELLED'
        ? request.query.status
        : undefined;
    const eventId =
      typeof request.query.eventId === 'string' &&
      z.uuid().safeParse(request.query.eventId).success
        ? request.query.eventId
        : undefined;

    const where: Prisma.BookingWhereInput = {
      ...(status ? { status } : {}),
      ...(eventId ? { eventId } : {}),
      ...(q
        ? z.uuid().safeParse(q).success
          ? { id: q.toLowerCase() }
          : {
              OR: [
                { event: { name: { contains: q, mode: 'insensitive' } } },
                { event: { eventCode: { equals: q.toUpperCase() } } },
                {
                  issuedTickets: {
                    some: { ticketCode: { equals: q.toUpperCase() } },
                  },
                },
              ],
            }
        : {}),
    };

    const rows = await database.booking.findMany({
      where,
      orderBy: [{ bookedAt: 'desc' }],
      take: 50,
      select: {
        id: true,
        eventId: true,
        ticketQuantity: true,
        unitPriceMinor: true,
        totalPriceMinor: true,
        status: true,
        bookedAt: true,
        cancelledAt: true,
        event: {
          select: { name: true, eventCode: true, venue: true, dateTime: true },
        },
        bookingSeats: {
          orderBy: { sortOrder: 'asc' },
          select: { seatId: true },
        },
        commercialOrder: {
          select: {
            finalTotalMinor: true,
            discountMinor: true,
            addonSubtotalMinor: true,
            paymentStatus: true,
          },
        },
        issuedTickets: {
          select: { ticketCode: true, status: true },
        },
      },
    });

    response.json({
      bookings: rows.map((b) => ({
        id: b.id,
        eventId: b.eventId,
        eventName: b.event.name,
        eventCode: b.event.eventCode,
        venue: b.event.venue,
        dateTime: b.event.dateTime.toISOString(),
        tickets: b.ticketQuantity,
        seatIds: b.bookingSeats.map((s) => s.seatId),
        reservationAmountMinor: b.totalPriceMinor.toString(),
        paymentStatus: b.commercialOrder?.paymentStatus ?? 'RESERVATION_ONLY',
        paidTotalMinor: b.commercialOrder?.finalTotalMinor.toString() ?? null,
        status: b.status,
        bookedAt: b.bookedAt.toISOString(),
        cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
        checkedInCount: b.issuedTickets.filter((t) => t.status === 'CHECKED_IN')
          .length,
      })),
    });
  });

  router.get('/analytics', async (_request, response) => {
    const now = clock();
    const [
      events,
      confirmedAgg,
      cancelledCount,
      activeHoldsAgg,
      capturedAgg,
      refundAgg,
      validTicketCount,
      checkedInCount,
    ] = await Promise.all([
      database.event.findMany({
        where: { deletedAt: null },
        orderBy: [{ dateTime: 'asc' }],
        select: {
          id: true,
          eventCode: true,
          name: true,
          category: true,
          venue: true,
          dateTime: true,
          totalCapacity: true,
          seatsAvailable: true,
          ticketPriceMinor: true,
          publicationStatus: true,
        },
      }),
      database.booking.aggregate({
        where: { status: 'CONFIRMED' },
        _sum: { ticketQuantity: true, totalPriceMinor: true },
        _count: { id: true },
      }),
      database.booking.count({ where: { status: 'CANCELLED' } }),
      database.seatHold.aggregate({
        where: { status: 'ACTIVE', expiresAt: { gt: now } },
        _sum: { quantity: true },
      }),
      database.payment.aggregate({
        where: { status: { in: ['CAPTURED', 'REFUNDED'] } },
        _sum: { amountMinor: true },
      }),
      database.refund.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amountMinor: true },
      }),
      database.issuedTicket.count({
        where: { status: { in: ['VALID', 'CHECKED_IN'] } },
      }),
      database.issuedTicket.count({
        where: { status: 'CHECKED_IN' },
      }),
    ]);

    const grossCaptured = capturedAgg._sum.amountMinor ?? 0n;
    const refunded = refundAgg._sum.amountMinor ?? 0n;
    const netCaptured =
      grossCaptured >= refunded ? grossCaptured - refunded : 0n;
    const reservationValue = confirmedAgg._sum.totalPriceMinor ?? 0n;

    response.json({
      summary: {
        publishedUpcomingEvents: events.filter(
          (e) => e.publicationStatus === 'PUBLISHED' && e.dateTime > now,
        ).length,
        totalEvents: events.length,
        confirmedBookings: confirmedAgg._count.id,
        confirmedTickets: confirmedAgg._sum.ticketQuantity ?? 0,
        cancelledBookings: cancelledCount,
        heldSeats: activeHoldsAgg._sum.quantity ?? 0,
        checkedInTickets: checkedInCount,
        checkInPercentage:
          validTicketCount > 0
            ? Math.round((checkedInCount / validTicketCount) * 1000) / 10
            : 0,
      },
      financials: {
        reservationValueMinor: reservationValue.toString(),
        grossCapturedMinor: grossCaptured.toString(),
        refundedMinor: refunded.toString(),
        netCapturedMinor: netCaptured.toString(),
      },
      events: events.map((e) => {
        const sold = e.totalCapacity - e.seatsAvailable;
        return {
          id: e.id,
          eventCode: e.eventCode,
          name: e.name,
          category: e.category,
          venue: e.venue,
          dateTime: e.dateTime.toISOString(),
          totalCapacity: e.totalCapacity,
          seatsAvailable: e.seatsAvailable,
          reservedSeats: sold,
          occupancyPercentage:
            e.totalCapacity > 0
              ? Math.round((sold / e.totalCapacity) * 1000) / 10
              : 0,
        };
      }),
    });
  });

  router.get('/analytics/export.csv', async (_request, response) => {
    const events = await database.event.findMany({
      where: { deletedAt: null },
      orderBy: [{ dateTime: 'asc' }],
      select: {
        eventCode: true,
        name: true,
        category: true,
        venue: true,
        dateTime: true,
        totalCapacity: true,
        seatsAvailable: true,
        ticketPriceMinor: true,
      },
    });

    const header = [
      'event_code',
      'event_name',
      'category',
      'venue',
      'starts_at',
      'total_capacity',
      'available_seats',
      'reserved_seats',
      'ticket_price_minor',
    ].join(',');

    const lines = events.map((e) =>
      [
        sanitizeCsvCell(e.eventCode),
        sanitizeCsvCell(e.name),
        sanitizeCsvCell(e.category),
        sanitizeCsvCell(e.venue),
        sanitizeCsvCell(e.dateTime.toISOString()),
        sanitizeCsvCell(e.totalCapacity),
        sanitizeCsvCell(e.seatsAvailable),
        sanitizeCsvCell(e.totalCapacity - e.seatsAvailable),
        sanitizeCsvCell(e.ticketPriceMinor),
      ].join(','),
    );

    response.set('Content-Type', 'text/csv; charset=utf-8');
    response.set(
      'Content-Disposition',
      'attachment; filename="evenity-analytics.csv"',
    );
    response.send([header, ...lines].join('\n') + '\n');
  });

  router.post('/reviews/:id/moderate', parseJson, async (request, response) => {
    const reviewId = parseBookingId(request.params.id);
    const { id: adminId } = requireIdentity(request);
    const modSchema = z.strictObject({
      status: z.enum(['PUBLISHED', 'HIDDEN']),
      reason: z.string().trim().min(3).max(240),
    });
    const parsed = modSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide moderation status and reason.');
    }
    const now = clock();
    const [updated] = await database.review.updateManyAndReturn({
      where: { id: reviewId },
      data: {
        status: parsed.data.status,
        moderationReason: parsed.data.reason,
        updatedAt: now,
      },
    });
    if (!updated) throw new InvalidRequest('Review not found.');

    await database.auditLog.create({
      data: {
        actorId: adminId,
        action: 'REVIEW_MODERATED',
        entityType: 'REVIEW',
        entityId: reviewId,
        outcome: 'SUCCESS',
        summary: {
          status: parsed.data.status,
          reason: parsed.data.reason,
        } as Prisma.InputJsonObject,
        createdAt: now,
      },
    });

    response.json({
      review: {
        id: updated.id,
        status: updated.status,
        moderationReason: updated.moderationReason,
      },
    });
  });

  router.get('/audit-logs', async (_request, response) => {
    const rows = await database.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 60,
      include: { actor: { select: { name: true, role: true } } },
    });
    response.json({
      logs: rows.map((row) => ({
        id: row.id,
        actorId: row.actorId,
        actorName: row.actor?.name ?? 'System',
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        outcome: row.outcome,
        summary: row.summary,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  });

  return router;
}
