import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testClock, testJwt } from './test-auth.ts';

describe('Public read-only published events and seat-map endpoints', () => {
  it('keeps GET /api/events protected (401) while serving published upcoming events on GET /api/public/events', async () => {
    const sampleDate = new Date('2027-03-10T18:30:00.000Z');
    const findMany = vi.fn().mockResolvedValue([
      {
        id: '9e9445b7-0991-445e-969f-6b19a2127700',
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
        bookingMode: 'ASSIGNED_SEATING',
        publicationStatus: 'PUBLISHED',
        seriesId: null,
        venueId: null,
        hallId: null,
        durationMinutes: 166,
        classPrices: { classic: 45000, prime: 55000, recliner: 75000 },
        posterUrl: null,
        bannerUrl: null,
        trailerUrl: null,
        ageGuidance: null,
        organizer: null,
        cancellationPolicy: null,
        createdAt: sampleDate,
        updatedAt: sampleDate,
      },
    ]);

    const database = {
      event: { findMany },
    } as unknown as PrismaClient;

    const app = createApp({
      database,
      jwt: testJwt,
      clock: testClock,
    });

    // Protected assessment endpoint remains 401 without token
    await request(app).get('/api/events').expect(401);

    // Scoped public endpoint returns upcoming PUBLISHED events
    const res = await request(app).get('/api/public/events').expect(200);
    expect(res.body.events).toHaveLength(1);
    expect(res.body.events[0]).toMatchObject({
      id: '9e9445b7-0991-445e-969f-6b19a2127700',
      eventCode: 'CINE-101',
      name: 'Dune: Part Two IMAX',
      seatsAvailable: 46,
      totalCapacity: 48,
      bookingMode: 'ASSIGNED_SEATING',
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          publicationStatus: 'PUBLISHED',
        }),
      }),
    );
  });

  it('serves anonymous seat availability (preserving booked seats) on GET /api/public/events/:id/seats only for published upcoming events', async () => {
    const eventId = '9e9445b7-0991-445e-969f-6b19a2127700';
    const findFirst = vi
      .fn()
      // 1st call: public guard check
      .mockResolvedValueOnce({ id: eventId })
      // 2nd call: getEventSeatMap lookup
      .mockResolvedValueOnce({
        id: eventId,
        ticketPriceMinor: 55000,
        classPrices: { prime: 55000 },
        bookingMode: 'ASSIGNED_SEATING',
        venueLayout: { venueType: 'cinema', bookingMode: 'ASSIGNED_SEATING' },
        eventSeats: [
          {
            seatId: 'E5',
            blockId: 'centre',
            rowLabel: 'E',
            seatNumber: 5,
            seatClass: 'prime',
            activeBookingId: 'booked-123',
            seatHoldItems: [],
          },
          {
            seatId: 'E6',
            blockId: 'centre',
            rowLabel: 'E',
            seatNumber: 6,
            seatClass: 'prime',
            activeBookingId: null,
            seatHoldItems: [],
          },
        ],
      })
      // 3rd call: unpublished/draft event check -> null
      .mockResolvedValueOnce(null);

    const database = {
      event: { findFirst },
    } as unknown as PrismaClient;

    const app = createApp({
      database,
      jwt: testJwt,
      clock: testClock,
    });

    const seatRes = await request(app)
      .get(`/api/public/events/${eventId}/seats`)
      .expect(200);
    expect(seatRes.body.seats).toEqual([
      {
        seatId: 'E5',
        blockId: 'centre',
        rowLabel: 'E',
        seatNumber: 5,
        seatClass: 'prime',
        available: false,
        priceMinor: 55000,
      },
      {
        seatId: 'E6',
        blockId: 'centre',
        rowLabel: 'E',
        seatNumber: 6,
        seatClass: 'prime',
        available: true,
        priceMinor: 55000,
      },
    ]);
    // Ensure booking IDs / PII are never leaked
    expect(JSON.stringify(seatRes.body)).not.toContain('booked-123');

    // Unpublished or missing event returns 404
    await request(app).get(`/api/public/events/${eventId}/seats`).expect(404);
  });
});
