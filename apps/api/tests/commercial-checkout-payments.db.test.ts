import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { createApp } from '../src/app.ts';
import { createJwtService } from '../src/auth/tokens.ts';
import { auditBookingIntegrity } from '../src/bookings/integrity-audit.ts';
import type { PrismaClient } from '../src/generated/prisma/client.ts';
import { testJwt as jwt } from './test-auth.ts';
import { createMigratedTestDatabase } from './test-postgres.ts';

describe('food add-ons, coupons, authoritative checkout and sandbox payment reconciliation', () => {
  let closeDatabase: (() => Promise<void>) | undefined;
  let database!: PrismaClient;
  let currentClock = new Date('2027-04-10T10:00:00.000Z');
  let adminUserId!: string;
  let customerOneId!: string;
  let customerTwoId!: string;
  let adminToken!: string;
  let customerOneToken!: string;
  let customerTwoToken!: string;

  async function refreshTokens() {
    const tokens = createJwtService(jwt, () => currentClock);
    [adminToken, customerOneToken, customerTwoToken] = await Promise.all([
      tokens.issue({ id: adminUserId, role: 'ADMIN' }),
      tokens.issue({ id: customerOneId, role: 'CUSTOMER' }),
      tokens.issue({ id: customerTwoId, role: 'CUSTOMER' }),
    ]);
  }

  beforeAll(async () => {
    const migrated = await createMigratedTestDatabase();
    database = migrated.database;
    closeDatabase = migrated.close;

    const [adminUser, customerOne, customerTwo] = await Promise.all([
      database.user.create({
        data: {
          name: 'Commerce Admin',
          email: 'commerce-admin@example.test',
          passwordHash: 'argon2id-test-hash',
          role: 'ADMIN',
        },
      }),
      database.user.create({
        data: {
          name: 'Buyer One',
          email: 'buyer1@example.test',
          passwordHash: 'argon2id-test-hash',
          role: 'CUSTOMER',
        },
      }),
      database.user.create({
        data: {
          name: 'Buyer Two',
          email: 'buyer2@example.test',
          passwordHash: 'argon2id-test-hash',
          role: 'CUSTOMER',
        },
      }),
    ]);

    adminUserId = adminUser.id;
    customerOneId = customerOne.id;
    customerTwoId = customerTwo.id;
    await refreshTokens();
  });

  afterAll(async () => {
    await closeDatabase?.();
  });

  test('computes authoritative totals with food and coupons, deduplicates idempotency keys, verifies HMAC payment signatures and reconciles refunds', async () => {
    currentClock = new Date('2027-04-10T10:00:00.000Z');
    await refreshTokens();
    const app = createApp({ database, jwt, clock: () => currentClock });

    const eventResp = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'COMMERCE-IMAX-01',
        name: 'Interstellar Symphony Live',
        venue: 'Evenity Obsidian Cinema',
        city: 'Mumbai',
        category: 'cinema',
        dateTime: '2027-05-01T18:00:00.000Z',
        ticketPriceMinor: 50000,
        seatsAvailable: 4,
        venueConfiguration: {
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'cinema',
          blocks: [
            {
              id: 'centre',
              label: 'Centre',
              rowLabels: ['E'],
              seatsPerRow: 4,
              seatClass: 'prime',
            },
          ],
        },
      });
    expect(eventResp.status).toBe(201);
    const eventId = eventResp.body.event.id as string;

    // Admin adds a limited-stock Popcorn combo (stock: 2, price: ₹250 = 25000 paise)
    const foodResp = await request(app)
      .post('/api/food-products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventId,
        name: 'Caramel Popcorn & Cola Combo',
        category: 'Combo',
        description: 'Fresh caramel popcorn with chilled beverage.',
        priceMinor: 25000,
        stockAvailable: 2,
      });
    expect(foodResp.status).toBe(201);
    const productId = foodResp.body.product.id as string;

    // Admin creates a 20% off coupon capped at ₹200 (20000 paise) with global usageLimit = 1
    const couponResp = await request(app)
      .post('/api/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'GOLD20',
        title: '20% Premiere Privilege',
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minOrderMinor: 50000,
        maxDiscountMinor: 20000,
        eventId,
        startsAt: '2027-04-01T00:00:00.000Z',
        expiresAt: '2027-04-30T23:59:59.000Z',
        usageLimit: 1,
        perUserLimit: 1,
      });
    expect(couponResp.status).toBe(201);

    // Customer 1 holds seats E1, E2
    const holdResp = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ tickets: 2, seatIds: ['E1', 'E2'] });
    expect(holdResp.status).toBe(201);
    const holdId = holdResp.body.hold.id as string;

    // Create authoritative commercial order (2 tickets = 100000 + 2 combos = 50000 -> 150000; 20% = 30000 capped at 20000 -> final = 130000)
    const orderPayload = {
      eventId,
      holdId,
      idempotencyKey: 'order-c1-first',
      paymentMode: 'SANDBOX_PAYMENT',
      couponCode: 'gold20',
      addons: [{ productId, quantity: 2 }],
    };

    const orderResp = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send(orderPayload);
    expect(orderResp.status).toBe(201);
    expect(orderResp.body.order).toMatchObject({
      ticketSubtotalMinor: '100000',
      addonSubtotalMinor: '50000',
      discountMinor: '20000',
      finalTotalMinor: '130000',
      status: 'PENDING_PAYMENT',
      paymentStatus: 'PENDING',
    });
    const orderId = orderResp.body.order.id as string;
    const paymentId = orderResp.body.payment.id as string;

    // Repeating with the same idempotencyKey returns the existing order without consuming extra stock
    const retryResp = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send(orderPayload);
    expect(retryResp.status).toBe(200);
    expect(retryResp.body.order.id).toBe(orderId);

    // Customer 2 cannot exceed exhausted food stock (stock 2 already allocated) or exhausted coupon usageLimit (1)
    const holdTwo = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${customerTwoToken}`)
      .send({ tickets: 1, seatIds: ['E3'] });
    expect(holdTwo.status).toBe(201);

    const outOfStockResp = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerTwoToken}`)
      .send({
        eventId,
        holdId: holdTwo.body.hold.id,
        idempotencyKey: 'order-c2-stock',
        paymentMode: 'RESERVATION_ONLY',
        addons: [{ productId, quantity: 1 }],
      });
    expect(outOfStockResp.status).toBe(409);
    expect(outOfStockResp.body.error.code).toBe('INSUFFICIENT_STOCK');

    const couponExhaustedResp = await request(app)
      .post('/api/checkout/orders')
      .set('Authorization', `Bearer ${customerTwoToken}`)
      .send({
        eventId,
        holdId: holdTwo.body.hold.id,
        idempotencyKey: 'order-c2-coupon',
        paymentMode: 'RESERVATION_ONLY',
        couponCode: 'GOLD20',
      });
    expect(couponExhaustedResp.status).toBe(409);
    expect(couponExhaustedResp.body.error.code).toBe('COUPON_NOT_ELIGIBLE');

    // Forged payment verification signature is rejected
    const forgedVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({
        paymentId,
        providerPaymentId: 'pay_forged_123',
        signature:
          '0000000000000000000000000000000000000000000000000000000000000000',
      });
    expect(forgedVerify.status).toBe(400);
    expect(forgedVerify.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    // Authorize sandbox payment and finalize via verified webhook (simulating lost frontend callback + duplicate webhook)
    const sandboxAuth = await request(app)
      .post(`/api/payments/${paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ outcome: 'SUCCESS' });
    expect(sandboxAuth.status).toBe(200);

    const webhookOne = await request(app)
      .post('/api/payments/webhooks/sandbox')
      .set('X-Evenity-Signature', sandboxAuth.body.webhookSignature)
      .send(sandboxAuth.body.webhookPayload);
    expect(webhookOne.status).toBe(200);
    expect(webhookOne.body.order.status).toBe('CONFIRMED');
    expect(webhookOne.body.order.bookingId).toBeTruthy();
    const bookingId = webhookOne.body.order.bookingId as string;

    // Duplicate delivery of the same webhook event is safely deduplicated
    const webhookDup = await request(app)
      .post('/api/payments/webhooks/sandbox')
      .set('X-Evenity-Signature', sandboxAuth.body.webhookSignature)
      .send(sandboxAuth.body.webhookPayload);
    expect(webhookDup.status).toBe(200);
    expect(webhookDup.body.deduplicated).toBe(true);

    // Cancelling the paid booking restores seats + food stock and initiates refund
    const cancelResp = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({});
    expect(cancelResp.status).toBe(200);
    expect(cancelResp.body.booking.status).toBe('CANCELLED');

    const refreshedOrder = await request(app)
      .get(`/api/checkout/orders/${orderId}`)
      .set('Authorization', `Bearer ${customerOneToken}`);
    expect(refreshedOrder.status).toBe(200);
    expect(refreshedOrder.body.order.status).toBe('CANCELLED');
    expect(refreshedOrder.body.order.paymentStatus).toBe('REFUNDED');

    const audit = await auditBookingIntegrity(database);
    expect(audit.ok).toBe(true);
  });

  test('never oversells a seat when a hold expires and another buyer books before late payment capture', async () => {
    currentClock = new Date('2027-04-10T14:00:00.000Z');
    await refreshTokens();
    const app = createApp({ database, jwt, clock: () => currentClock });

    const eventResp = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'LATE-CAPTURE-01',
        name: 'Velvet Curtain',
        venue: 'Lantern Theatre',
        category: 'theatre',
        dateTime: '2027-05-05T19:00:00.000Z',
        ticketPriceMinor: 40000,
        seatsAvailable: 1,
        venueConfiguration: {
          bookingMode: 'ASSIGNED_SEATING',
          venueType: 'theatre',
          blocks: [
            {
              id: 'orch',
              label: 'Orchestra',
              rowLabels: ['A'],
              seatsPerRow: 1,
              seatClass: 'prime',
            },
          ],
        },
      });
    const eventId = eventResp.body.event.id as string;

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
        idempotencyKey: 'late-capture-order',
        paymentMode: 'SANDBOX_PAYMENT',
      });
    expect(orderResp.status).toBe(201);
    const paymentId = orderResp.body.payment.id as string;

    const sandboxAuth = await request(app)
      .post(`/api/payments/${paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerOneToken}`)
      .send({ outcome: 'SUCCESS' });

    // Hold expires after 6 minutes and Customer 2 legitimately books A1
    currentClock = new Date('2027-04-10T14:06:30.000Z');
    await refreshTokens();
    const competitorBook = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${customerTwoToken}`)
      .send({ tickets: 1, seatIds: ['A1'] });
    expect(competitorBook.status).toBe(201);

    // Late webhook arrives for Customer 1's captured payment -> does NOT oversell A1; flags reconciliation + refund!
    const lateWebhook = await request(app)
      .post('/api/payments/webhooks/sandbox')
      .set('X-Evenity-Signature', sandboxAuth.body.webhookSignature)
      .send(sandboxAuth.body.webhookPayload);
    expect(lateWebhook.status).toBe(200);
    expect(lateWebhook.body.order.status).toBe('RECONCILIATION_REQUIRED');
    expect(lateWebhook.body.order.paymentStatus).toBe('REFUNDED');
    expect(lateWebhook.body.order.bookingId).toBeNull();

    const audit = await auditBookingIntegrity(database);
    expect(audit.ok).toBe(true);
  });
});
