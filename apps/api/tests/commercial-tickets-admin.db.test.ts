import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testJwt as jwt } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

describe('digital tickets, atomic QR check-in, verified reviews, notifications, analytics and audit logs', () => {
  let closeDatabase: (() => Promise<void>) | undefined;
  let database!: PrismaClient;
  const currentClock = new Date('2027-06-10T12:00:00.000Z');
  let adminToken!: string;
  let customerOneToken!: string;
  let customerTwoToken!: string;

  beforeAll(async () => {
    const migrated = await createMigratedTestDatabase();
    database = migrated.database;
    closeDatabase = migrated.close;

    const [adminUser, customerOne, customerTwo] = await Promise.all([
      database.user.create({
        data: {
          name: 'Ops Gatekeeper',
          email: 'gate-admin@example.test',
          passwordHash: 'argon2id-test-hash',
          role: 'ADMIN',
        },
      }),
      database.user.create({
        data: {
          name: 'Attendee One',
          email: 'attendee1@example.test',
          passwordHash: 'argon2id-test-hash',
          role: 'CUSTOMER',
        },
      }),
      database.user.create({
        data: {
          name: 'Unbooked Visitor',
          email: 'visitor2@example.test',
          passwordHash: 'argon2id-test-hash',
          role: 'CUSTOMER',
        },
      }),
    ]);

    const tokens = createJwtService(jwt, () => currentClock);
    [adminToken, customerOneToken, customerTwoToken] = await Promise.all([
      tokens.issue({ id: adminUser.id, role: 'ADMIN' }),
      tokens.issue({ id: customerOne.id, role: 'CUSTOMER' }),
      tokens.issue({ id: customerTwo.id, role: 'CUSTOMER' }),
    ]);
  });

  afterAll(async () => {
    await closeDatabase?.();
  });

  test('enforces atomic single-entry QR check-in, verified booking reviews, notifications, formula-safe CSV export and audit logs', async () => {
    const app = createApp({ database, jwt, clock: () => currentClock });

    // Create event whose name starts with "=" to verify CSV formula-injection neutralization
    const eventResp = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'QR-CHECKIN-01',
        name: '=HYPERLINK("http://evil.example","Grand Gala")',
        venue: 'Obsidian Grand Theatre',
        city: 'Mumbai',
        category: 'theatre',
        dateTime: '2027-07-01T19:00:00.000Z',
        ticketPriceMinor: 60000,
        seatsAvailable: 4,
        venueConfiguration: {
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'theatre',
          blocks: [
            {
              id: 'orch',
              label: 'Orchestra',
              rowLabels: ['A'],
              seatsPerRow: 4,
              seatClass: 'prime',
            },
          ],
        },
      });
    expect(eventResp.status).toBe(201);
    const eventId = eventResp.body.event.id as string;

    // Customer 1 completes commercial sandbox-paid order for A1
    const holdResp = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ tickets: 1, seatIds: ['A1'] });
    expect(holdResp.status).toBe(201);

    const orderResp = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({
        eventId,
        holdId: holdResp.body.hold.id,
        idempotencyKey: 'qr-order-1',
        paymentMode: 'SANDBOX_PAYMENT',
      });
    expect(orderResp.status).toBe(201);

    const authPay = await request(app)
      .post(`/api/payments/${orderResp.body.payment.id}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ outcome: 'SUCCESS' });

    const verifyPay = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({
        paymentId: orderResp.body.payment.id,
        providerPaymentId: authPay.body.providerPaymentId,
        signature: authPay.body.signature,
      });
    expect(verifyPay.status).toBe(200);

    // Customer 1 fetches verifiable digital tickets (no PII in QR token)
    const myTickets = await request(app)
      .get('/api/tickets/me')
      .set('Authorization', `Bearer ${customerOneToken}`);
    expect(myTickets.status).toBe(200);
    expect(myTickets.body.tickets).toHaveLength(1);
    const ticket = myTickets.body.tickets[0];
    expect(ticket.seatId).toBe('A1');
    expect(ticket.qrToken).not.toContain('attendee1@example.test');

    // Customers cannot access admin QR check-in
    const customerScanAttempt = await request(app)
      .post('/api/admin/check-in/scan')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ qrToken: ticket.qrToken, eventId });
    expect(customerScanAttempt.status).toBe(403);

    // Forged QR token is rejected
    const forgedScan = await request(app)
      .post('/api/admin/check-in/scan')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ qrToken: ticket.qrToken + 'tampered', eventId });
    expect(forgedScan.status).toBe(400);
    expect(forgedScan.body.error.code).toBe('TICKET_INVALID');

    // Two concurrent admin scans of the exact same ticket: exactly ONE 200, ONE 409 TICKET_ALREADY_CHECKED_IN
    const [scanA, scanB] = await Promise.all([
      request(app)
        .post('/api/admin/check-in/scan')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ qrToken: ticket.qrToken, eventId }),
      request(app)
        .post('/api/admin/check-in/scan')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ qrToken: ticket.qrToken, eventId }),
    ]);
    const scanStatuses = [scanA.status, scanB.status].sort((a, b) => a - b);
    expect(scanStatuses).toEqual([200, 409]);

    const checkInStats = await request(app)
      .get(`/api/admin/check-in/stats?eventId=${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(checkInStats.status).toBe(200);
    expect(checkInStats.body).toMatchObject({
      confirmedTickets: 1,
      checkedInTickets: 1,
      remainingTickets: 0,
      checkInPercentage: 100,
    });

    // Unbooked Customer 2 cannot submit a verified review
    const unbookedReview = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${customerTwoToken}`)
      .send({ rating: 5, comment: 'Never attended.' });
    expect(unbookedReview.status).toBe(403);
    expect(unbookedReview.body.error.code).toBe('REVIEW_NOT_ELIGIBLE');

    // Booked Customer 1 submits a verified 5-star review; duplicate is blocked
    const validReview = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ rating: 5, comment: 'Magnificent sightlines from A1!' });
    expect(validReview.status).toBe(201);
    expect(validReview.body.review.verifiedBooking).toBe(true);

    const dupReview = await request(app)
      .post(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ rating: 4, comment: 'Second review.' });
    expect(dupReview.status).toBe(409);

    const publicReviews = await request(app)
      .get(`/api/events/${eventId}/reviews`)
      .set('Authorization', `Bearer ${customerTwoToken}`);
    expect(publicReviews.status).toBe(200);
    expect(publicReviews.body.averageRating).toBe(5);
    expect(publicReviews.body.totalRatings).toBe(1);

    // Customer 1 sees confirmation notification and marks all read
    const notificationsResp = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${customerOneToken}`);
    expect(notificationsResp.status).toBe(200);
    expect(notificationsResp.body.unreadCount).toBeGreaterThanOrEqual(1);

    const markReadResp = await request(app)
      .post('/api/notifications/read-all')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({});
    expect(markReadResp.status).toBe(200);
    expect(markReadResp.body.unreadCount).toBe(0);

    // Admin analytics & formula-safe CSV export + audit trail
    const analyticsResp = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsResp.status).toBe(200);
    expect(analyticsResp.body.financials.grossCapturedMinor).toBe('60000');
    expect(analyticsResp.body.financials.netCapturedMinor).toBe('60000');

    const csvResp = await request(app)
      .get('/api/admin/analytics/export.csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvResp.status).toBe(200);
    expect(csvResp.text).toContain("'=HYPERLINK");

    const auditResp = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditResp.status).toBe(200);
    expect(
      auditResp.body.logs.some(
        (log: { action: string }) => log.action === 'TICKET_CHECK_IN',
      ),
    ).toBe(true);
  });
});
