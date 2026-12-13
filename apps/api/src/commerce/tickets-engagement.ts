import type { IssuedTicketSummary } from '@evenity/contracts';
import { json, Router } from 'express';
import { z } from 'zod';

import { createAuthentication, requireIdentity } from '../auth/access.ts';
import type { Clock, createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import { parseBookingId } from '../bookings/booking-input.ts';
import { EventNotFound } from '../events/errors.ts';
import { parseEventId } from '../events/event-input.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { ReviewConflict, ReviewNotEligible } from './errors.ts';

function toIssuedTicketSummary(row: {
  id: string;
  ticketCode: string;
  bookingId: string;
  eventId: string;
  seatId: string | null;
  seatClass: string;
  priceMinor: number;
  status: string;
  qrToken: string;
  checkedInAt: Date | null;
}): IssuedTicketSummary {
  return {
    id: row.id,
    ticketCode: row.ticketCode,
    bookingId: row.bookingId,
    eventId: row.eventId,
    seatId: row.seatId,
    seatClass: row.seatClass,
    priceMinor: row.priceMinor,
    status: row.status,
    qrToken: row.qrToken,
    checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
  };
}

export function createTicketsRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
) {
  const router = Router();
  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.get('/me', async (request, response) => {
    const { id: userId } = requireIdentity(request);
    const bookingId =
      typeof request.query.bookingId === 'string' &&
      z.uuid().safeParse(request.query.bookingId).success
        ? request.query.bookingId
        : undefined;

    const rows = await database.issuedTicket.findMany({
      where: {
        userId,
        ...(bookingId ? { bookingId } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { ticketCode: 'asc' }],
    });
    response.json({ tickets: rows.map(toIssuedTicketSummary) });
  });

  return router;
}

export function createNotificationsRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.get('/', async (request, response) => {
    const { id: userId } = requireIdentity(request);
    const [notifications, unreadCount] = await Promise.all([
      database.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }],
        take: 40,
      }),
      database.notification.count({
        where: { userId, readAt: null },
      }),
    ]);
    response.json({
      unreadCount,
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        href: n.href,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  });

  router.post(
    '/read-all',
    json({ limit: '4kb' }),
    async (request, response) => {
      const { id: userId } = requireIdentity(request);
      const now = clock();
      await database.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: now },
      });
      response.json({ unreadCount: 0 });
    },
  );

  router.post(
    '/:id/read',
    json({ limit: '4kb' }),
    async (request, response) => {
      const id = parseBookingId(request.params.id);
      const { id: userId } = requireIdentity(request);
      const now = clock();
      await database.notification.updateMany({
        where: { id, userId, readAt: null },
        data: { readAt: now },
      });
      const unreadCount = await database.notification.count({
        where: { userId, readAt: null },
      });
      response.json({ unreadCount });
    },
  );

  return router;
}

const reviewInputSchema = z.strictObject({
  rating: z.int().min(1).max(5),
  comment: z.string().trim().min(2).max(1000),
});

export async function readPublishedEventReviews(
  database: PrismaClient,
  eventId: string,
  options: { publishedOnly?: boolean } = {},
) {
  const event = await database.event.findFirst({
    where: {
      id: eventId,
      deletedAt: null,
      ...(options.publishedOnly ? { publicationStatus: 'PUBLISHED' } : {}),
    },
    select: { id: true },
  });
  if (!event) throw new EventNotFound();

  const rows = await database.review.findMany({
    where: { eventId, status: 'PUBLISHED' },
    orderBy: [{ createdAt: 'desc' }],
    take: 50,
    include: { user: { select: { name: true } } },
  });

  const distribution: Record<number, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let sum = 0;
  for (const r of rows) {
    distribution[r.rating] = (distribution[r.rating] ?? 0) + 1;
    sum += r.rating;
  }

  return {
    eventId,
    averageRating:
      rows.length > 0 ? Number((sum / rows.length).toFixed(2)) : null,
    totalRatings: rows.length,
    distribution,
    reviews: rows.map((r) => ({
      id: r.id,
      authorName: r.user.name,
      rating: r.rating,
      comment: r.comment,
      verifiedBooking: r.verifiedBooking,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export function createEventReviewsRouter(
  database: PrismaClient,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const parseJson = json({ limit: '8kb' });

  router.get('/:id/reviews', async (request, response) => {
    const eventId = parseEventId(request.params.id);
    response.json(await readPublishedEventReviews(database, eventId));
  });

  router.post('/:id/reviews', parseJson, async (request, response) => {
    const eventId = parseEventId(request.params.id);
    const { id: userId } = requireIdentity(request);
    const parsed = reviewInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide a rating from 1 to 5 and a review.');
    }

    const event = await database.event.findFirst({
      where: { id: eventId, deletedAt: null },
      select: { id: true },
    });
    if (!event) throw new EventNotFound();

    const confirmedBooking = await database.booking.findFirst({
      where: { eventId, userId, status: 'CONFIRMED' },
      select: { id: true },
    });
    if (!confirmedBooking) {
      throw new ReviewNotEligible();
    }

    const now = clock();
    try {
      const created = await database.review.create({
        data: {
          eventId,
          userId,
          rating: parsed.data.rating,
          comment: parsed.data.comment,
          verifiedBooking: true,
          status: 'PUBLISHED',
          createdAt: now,
          updatedAt: now,
        },
        include: { user: { select: { name: true } } },
      });
      response.status(201).json({
        review: {
          id: created.id,
          authorName: created.user.name,
          rating: created.rating,
          comment: created.comment,
          verifiedBooking: created.verifiedBooking,
          createdAt: created.createdAt.toISOString(),
        },
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ReviewConflict();
      }
      throw error;
    }
  });

  router.post(
    '/:id/reviews/:reviewId/report',
    parseJson,
    async (request, response) => {
      const eventId = parseEventId(request.params.id);
      const reviewId = parseBookingId(request.params.reviewId);
      const updated = await database.review.updateMany({
        where: { id: reviewId, eventId },
        data: { reportedCount: { increment: 1 } },
      });
      if (updated.count === 0) throw new InvalidRequest('Review not found.');
      response.json({ reported: true });
    },
  );

  return router;
}
