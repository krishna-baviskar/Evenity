import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testClock, testJwt } from './test-auth.ts';

const sampleDate = new Date('2027-03-10T18:30:00.000Z');
const sampleEventId = '9e9445b7-0991-445e-969f-6b19a2127700';

const publishedRow = {
  id: sampleEventId,
  eventCode: 'CINE-101',
  name: 'Dune: Part Two IMAX',
  venue: 'Obsidian Cinema Hall',
  city: 'Mumbai',
  language: 'English',
  genre: 'Sci-Fi',
  performer: null,
  synopsis: 'Special screening',
  category: 'cinema',
  dateTime: sampleDate,
  ticketPriceMinor: 55000,
  seatsAvailable: 46,
  totalCapacity: 48,
  bookingMode: 'ASSIGNED_SEATING' as const,
  publicationStatus: 'PUBLISHED' as const,
  seriesId: null,
  venueId: null,
  hallId: null,
  durationMinutes: 166,
  classPrices: { prime: 55000 },
  posterUrl: null,
  bannerUrl: null,
  trailerUrl: null,
  ageGuidance: null,
  organizer: null,
  cancellationPolicy: null,
  createdAt: sampleDate,
  updatedAt: sampleDate,
};

describe('Public discovery API parity and security boundaries', () => {
  it('supports q and limit parameters on GET /api/public/events/search for unauthenticated visitors', async () => {
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([publishedRow])
      .mockResolvedValue([]);
    const database = { event: { findMany } } as unknown as PrismaClient;

    const app = createApp({
      database,
      jwt: testJwt,
      clock: testClock,
    });

    const response = await request(app)
      .get('/api/public/events/search?q=Dune&limit=8&city=Mumbai')
      .expect(200);

    expect(response.body.events).toHaveLength(1);
    expect(response.body.events[0]).toMatchObject({
      id: sampleEventId,
      name: 'Dune: Part Two IMAX',
      city: 'Mumbai',
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              deletedAt: null,
              publicationStatus: 'PUBLISHED',
            }),
          ]),
        }),
      }),
    );
  });

  it('serves published read-only reviews on GET /api/public/events/:id/reviews and rejects unpublished events with 404', async () => {
    const eventFindFirst = vi
      .fn()
      .mockResolvedValueOnce({ id: sampleEventId })
      .mockResolvedValueOnce(null);
    const reviewFindMany = vi.fn().mockResolvedValue([
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        rating: 5,
        comment: 'Immersive 70mm projection.',
        verifiedBooking: true,
        createdAt: sampleDate,
        user: { name: 'Asha' },
      },
    ]);

    const database = {
      event: { findFirst: eventFindFirst },
      review: { findMany: reviewFindMany },
    } as unknown as PrismaClient;

    const app = createApp({
      database,
      jwt: testJwt,
      clock: testClock,
    });

    const res = await request(app)
      .get(`/api/public/events/${sampleEventId}/reviews`)
      .expect(200);

    expect(res.body).toMatchObject({
      eventId: sampleEventId,
      averageRating: 5,
      totalRatings: 1,
    });
    expect(res.body.reviews[0]).toMatchObject({
      authorName: 'Asha',
      rating: 5,
      verifiedBooking: true,
    });
    expect(eventFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: sampleEventId,
          deletedAt: null,
          publicationStatus: 'PUBLISHED',
        }),
      }),
    );

    // Unpublished/draft events return 404
    await request(app)
      .get(`/api/public/events/${sampleEventId}/reviews`)
      .expect(404);
  });

  it('keeps booking, holds, favourites, reviews submission, wallet, tickets, notifications, and admin endpoints protected (401)', async () => {
    const database = {} as unknown as PrismaClient;
    const app = createApp({ database, jwt: testJwt, clock: testClock });

    await request(app).get('/api/events').expect(401);
    await request(app).get('/api/events/favourites').expect(401);
    await request(app)
      .post(`/api/events/${sampleEventId}/book`)
      .send({ tickets: 1 })
      .expect(401);
    await request(app)
      .post(`/api/events/${sampleEventId}/holds`)
      .send({ tickets: 1 })
      .expect(401);
    await request(app)
      .put(`/api/events/${sampleEventId}/favourite`)
      .expect(401);
    await request(app)
      .post(`/api/events/${sampleEventId}/reviews`)
      .send({ rating: 5, comment: 'Great' })
      .expect(401);
    await request(app).get('/api/bookings/me').expect(401);
    await request(app).get('/api/tickets/me').expect(401);
    await request(app).get('/api/notifications').expect(401);
    await request(app).get('/api/events/managed').expect(401);
  });
});
