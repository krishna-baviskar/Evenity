import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { auditBookingIntegrity } from '../src/bookings/integrity-audit.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testJwt as jwt } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

describe('reusable venues, independent showtimes, class pricing and temporary seat holds', () => {
  let closeDatabase: (() => Promise<void>) | undefined;
  let database!: PrismaClient;
  let currentClock = new Date('2027-03-10T10:00:00.000Z');
  let adminUserId!: string;
  let customerOneId!: string;
  let customerTwoId!: string;
  let adminToken!: string;
  let customerOneToken!: string;
  let customerTwoToken!: string;

  function refreshTokens() {
    const tokens = createJwtService(jwt, () => currentClock);
    return Promise.all([
      tokens.issue({ id: adminUserId, role: 'ADMIN' }),
      tokens.issue({ id: customerOneId, role: 'CUSTOMER' }),
      tokens.issue({ id: customerTwoId, role: 'CUSTOMER' }),
    ]).then(([a, c1, c2]) => {
      adminToken = a;
      customerOneToken = c1;
      customerTwoToken = c2;
    });
  }

  beforeAll(async () => {
    const migrated = await createMigratedTestDatabase();
    database = migrated.database;
    closeDatabase = migrated.close;

    const adminUser = await database.user.create({
      data: {
        name: 'Venue Admin',
        email: 'venue-admin@example.test',
        passwordHash: 'argon2id-test-hash',
        role: 'ADMIN',
      },
    });
    const customerOne = await database.user.create({
      data: {
        name: 'Customer One',
        email: 'c1@example.test',
        passwordHash: 'argon2id-test-hash',
        role: 'CUSTOMER',
      },
    });
    const customerTwo = await database.user.create({
      data: {
        name: 'Customer Two',
        email: 'c2@example.test',
        passwordHash: 'argon2id-test-hash',
        role: 'CUSTOMER',
      },
    });

    adminUserId = adminUser.id;
    customerOneId = customerOne.id;
    customerTwoId = customerTwo.id;
    await refreshTokens();
  });

  afterAll(async () => {
    await closeDatabase?.();
  });

  test('creates reusable venues, isolates multi-showtime seat inventory and rejects overlapping hall schedules', async () => {
    currentClock = new Date('2027-03-10T10:00:00.000Z');
    const app = createApp({ database, jwt, clock: () => currentClock });

    const venueResp = await request(app)
      .post('/api/venues')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Evenity Obsidian Cinema',
        city: 'Mumbai',
        address: 'Nariman Point, Mumbai',
        venueType: 'cinema',
        facilities: ['Dolby Atmos', 'Wheelchair Access', 'Food Counter'],
        halls: [
          {
            name: 'Screen 1',
            capacity: 6,
            turnaroundMinutes: 30,
            layout: {
              bookingMode: 'ASSIGNED_SEATING',
              venueType: 'cinema',
              blocks: [
                {
                  id: 'centre',
                  label: 'Centre',
                  rowLabels: ['A', 'B'],
                  seatsPerRow: 3,
                  seatClass: 'prime',
                },
              ],
            },
          },
        ],
      });
    expect(venueResp.status).toBe(201);
    const venueId = venueResp.body.venue.id as string;
    const hallId = venueResp.body.venue.halls[0].id as string;

    // Create primary Friday 4:00 PM performance
    const baseEventResp = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'HSTORM-FRI-1600',
        name: 'Horizon Storm',
        venue: 'Evenity Obsidian Cinema · Screen 1',
        city: 'Mumbai',
        category: 'cinema',
        dateTime: '2027-03-12T16:00:00.000Z',
        ticketPriceMinor: 42000,
        seatsAvailable: 6,
        venueConfiguration: {
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'cinema',
          blocks: [
            {
              id: 'centre',
              label: 'Centre',
              rowLabels: ['A', 'B'],
              seatsPerRow: 3,
              seatClass: 'prime',
            },
          ],
        },
      });
    expect(baseEventResp.status).toBe(201);
    const primaryId = baseEventResp.body.event.id as string;

    // Attach primary performance to Screen 1 (120m duration) and add Friday 7:30 PM showtime
    const scheduleResp = await request(app)
      .post(`/api/events/${primaryId}/showtimes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        venueId,
        hallId,
        durationMinutes: 120,
        occurrences: [
          {
            eventCode: 'HSTORM-FRI-1930',
            dateTime: '2027-03-12T19:30:00.000Z',
            ticketPriceMinor: 48000,
          },
        ],
      });
    expect(scheduleResp.status).toBe(201);
    expect(scheduleResp.body.showtimes).toHaveLength(2);
    const eveningId = scheduleResp.body.showtimes[1].id as string;

    // Overlapping showtime in the same hall (5:00 PM collides with 4:00 PM + 120m + 30m turnaround) is rejected
    const overlapResp = await request(app)
      .post(`/api/events/${primaryId}/showtimes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        venueId,
        hallId,
        durationMinutes: 120,
        occurrences: [
          {
            eventCode: 'HSTORM-FRI-1700',
            dateTime: '2027-03-12T17:00:00.000Z',
            ticketPriceMinor: 42000,
          },
        ],
      });
    expect(overlapResp.status).toBe(409);
    expect(overlapResp.body.error.code).toBe('SHOWTIME_OVERLAP');

    // Booking A1 on Friday 4:00 PM leaves A1 available on Friday 7:30 PM
    const bookAfternoon = await request(app)
      .post(`/api/events/${primaryId}/book`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ tickets: 1, seatIds: ['A1'] });
    expect(bookAfternoon.status).toBe(201);

    const eveningSeats = await request(app)
      .get(`/api/events/${eveningId}/seats`)
      .set('Authorization', `Bearer ${customerTwoToken}`);
    expect(eveningSeats.status).toBe(200);
    expect(
      eveningSeats.body.seats.find(
        (s: { seatId: string }) => s.seatId === 'A1',
      ),
    ).toMatchObject({ seatId: 'A1', available: true });

    const showtimesList = await request(app)
      .get(`/api/events/${primaryId}/showtimes`)
      .set('Authorization', `Bearer ${customerTwoToken}`);
    expect(showtimesList.status).toBe(200);
    expect(showtimesList.body.showtimes).toEqual([
      expect.objectContaining({ id: primaryId, seatsAvailable: 5 }),
      expect.objectContaining({ id: eveningId, seatsAvailable: 6 }),
    ]);
  });

  test('enforces concurrent temporary seat holds, server-clock expiration, release idempotency and class pricing', async () => {
    currentClock = new Date('2027-03-10T12:00:00.000Z');
    await refreshTokens();
    const app = createApp({ database, jwt, clock: () => currentClock });

    const eventResp = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'HOLD-IMAX-01',
        name: 'Obsidian Symphony',
        venue: 'Grand Hall',
        category: 'cinema',
        dateTime: '2027-04-01T18:00:00.000Z',
        ticketPriceMinor: 30000,
        seatsAvailable: 4,
        venueConfiguration: {
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'cinema',
          blocks: [
            {
              id: 'classic-block',
              label: 'Classic',
              rowLabels: ['A'],
              seatsPerRow: 2,
              seatClass: 'classic',
            },
            {
              id: 'vip-block',
              label: 'VIP Recliner',
              rowLabels: ['D'],
              seatsPerRow: 2,
              seatClass: 'recliner',
            },
          ],
        },
      });
    expect(eventResp.status).toBe(201);
    const eventId = eventResp.body.event.id as string;

    // Configure authoritative seat-class pricing
    const pricingResp = await request(app)
      .put(`/api/events/${eventId}/pricing`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        classPrices: {
          classic: 30000,
          recliner: 65000,
        },
      });
    expect(pricingResp.status).toBe(200);

    const seatMapBefore = await request(app)
      .get(`/api/events/${eventId}/seats`)
      .set('Authorization', `Bearer ${customerOneToken}`);
    expect(seatMapBefore.body.classPrices).toEqual({
      classic: 30000,
      recliner: 65000,
    });
    expect(
      seatMapBefore.body.seats.find(
        (s: { seatId: string }) => s.seatId === 'D1',
      ),
    ).toMatchObject({ priceMinor: 65000, available: true });

    // Concurrent holds on D1 by Customer 1 and Customer 2 -> exactly one 201, one 409 SEAT_UNAVAILABLE
    const [hold1, hold2] = await Promise.all([
      request(app)
        .post(`/api/events/${eventId}/holds`)
        .set('Authorization', `Bearer ${customerOneToken}`)
        .send({ tickets: 1, seatIds: ['D1'] }),
      request(app)
        .post(`/api/events/${eventId}/holds`)
        .set('Authorization', `Bearer ${customerTwoToken}`)
        .send({ tickets: 1, seatIds: ['D1'] }),
    ]);

    const statuses = [hold1.status, hold2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    const winner = hold1.status === 201 ? hold1 : hold2;
    const winnerToken =
      hold1.status === 201 ? customerOneToken : customerTwoToken;
    const loserToken =
      hold1.status === 201 ? customerTwoToken : customerOneToken;
    expect(winner.body.hold.status).toBe('ACTIVE');
    expect(winner.body.hold.totalTicketPriceMinor).toBe('65000');

    // Loser cannot bypass the hold via direct POST /api/events/:id/book while hold is active
    const blockedDirectBook = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${loserToken}`)
      .send({ tickets: 1, seatIds: ['D1'] });
    expect(blockedDirectBook.status).toBe(409);
    expect(blockedDirectBook.body.error.code).toBe('SEAT_UNAVAILABLE');

    // Advance clock past 5-minute expiration -> seat automatically becomes available again
    currentClock = new Date('2027-03-10T12:06:00.000Z');
    const afterExpiryHold = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${loserToken}`)
      .send({ tickets: 1, seatIds: ['D1'] });
    expect(afterExpiryHold.status).toBe(201);
    const activeHoldId = afterExpiryHold.body.hold.id as string;

    // Releasing a hold twice is safe and idempotent, and Winner can then book D1 directly
    const releaseOnce = await request(app)
      .delete(`/api/holds/${activeHoldId}`)
      .set('Authorization', `Bearer ${loserToken}`);
    expect(releaseOnce.status).toBe(200);
    expect(releaseOnce.body.hold.status).toBe('RELEASED');

    const releaseTwice = await request(app)
      .delete(`/api/holds/${activeHoldId}`)
      .set('Authorization', `Bearer ${loserToken}`);
    expect(releaseTwice.status).toBe(200);
    expect(releaseTwice.body.hold.status).toBe('RELEASED');

    const bookAfterRelease = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ tickets: 1, seatIds: ['D1'] });
    expect(bookAfterRelease.status).toBe(201);

    const audit = await auditBookingIntegrity(database);
    expect(audit.ok).toBe(true);
  });
});
