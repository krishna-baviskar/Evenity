import { randomBytes } from 'node:crypto';
import type { CommercialOrderSummary } from '@evenity/contracts';
import { json, Router, type Response } from 'express';
import { z } from 'zod';

import { createAuthentication, requireIdentity } from '../auth/access.ts';
import type { Clock, createJwtService, JwtConfig } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import { parseBookingId } from '../bookings/booking-input.ts';
import {
  lockRequestedEventSeats,
  reserveBooking,
} from '../bookings/booking-repository.ts';
import {
  EventAlreadyStarted,
  HoldExpired,
  HoldNotFound,
  InsufficientSeats,
  SeatUnavailable,
} from '../bookings/errors.ts';
import { countActiveHeldTickets, expireStaleHolds } from '../bookings/holds.ts';
import { lockEvent, withEventTransaction } from '../events/event-lock.ts';
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import {
  CouponNotEligible,
  DemonstrationPaymentBlocked,
  InsufficientStock,
  InvalidPaymentSignature,
  OrderNotFound,
  PaymentNotFound,
} from './errors.ts';

export const SANDBOX_PAYMENT_PROVIDER = 'RAZORPAY_SANDBOX';

export function isSimulatedEventCode(eventCode: string): boolean {
  return /^DEMO-/i.test(eventCode.trim());
}

export function assertDemonstrationPaymentAllowed(
  eventCode: string,
  paymentMode: string,
  provider?: string,
): void {
  if (!isSimulatedEventCode(eventCode)) return;
  if (paymentMode !== 'SANDBOX_PAYMENT' && paymentMode !== 'RESERVATION_ONLY') {
    throw new DemonstrationPaymentBlocked(
      'Live commercial payments are blocked for simulated demonstration events.',
    );
  }
  if (
    paymentMode === 'SANDBOX_PAYMENT' &&
    provider !== undefined &&
    provider !== SANDBOX_PAYMENT_PROVIDER
  ) {
    throw new DemonstrationPaymentBlocked(
      'Only sandbox payment adapters are permitted for simulated demonstration events.',
    );
  }
}
import { calculateCouponDiscountMinor } from './food-coupons.ts';
import {
  issueTicketsForBooking,
  signPaymentVerification,
  signWebhookPayload,
  verifyPaymentVerification,
  verifyWebhookSignature,
} from './ticket-tokens.ts';

interface SeatSnapshotItem {
  seatId: string | null;
  seatClass: string;
  priceMinor: number;
}

const createOrderSchema = z.strictObject({
  eventId: z.uuid(),
  holdId: z.uuid(),
  idempotencyKey: z.string().trim().min(4).max(120),
  paymentMode: z.enum(['SANDBOX_PAYMENT', 'RESERVATION_ONLY']),
  couponCode: z.string().trim().min(1).max(40).optional(),
  addons: z
    .array(
      z.strictObject({
        productId: z.uuid(),
        quantity: z.int().min(1).max(50),
      }),
    )
    .max(20)
    .default([]),
});

function toOrderSummary(order: {
  id: string;
  eventId: string;
  bookingId: string | null;
  ticketQuantity: number;
  ticketSubtotalMinor: bigint;
  addonSubtotalMinor: bigint;
  convenienceFeeMinor: bigint;
  discountMinor: bigint;
  finalTotalMinor: bigint;
  couponCode: string | null;
  status: string;
  paymentStatus: string;
  addons: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: bigint;
  }>;
}): CommercialOrderSummary {
  return {
    id: order.id,
    eventId: order.eventId,
    bookingId: order.bookingId,
    ticketQuantity: order.ticketQuantity,
    ticketSubtotalMinor: order.ticketSubtotalMinor.toString(),
    addonSubtotalMinor: order.addonSubtotalMinor.toString(),
    convenienceFeeMinor: order.convenienceFeeMinor.toString(),
    discountMinor: order.discountMinor.toString(),
    finalTotalMinor: order.finalTotalMinor.toString(),
    couponCode: order.couponCode,
    status: order.status,
    paymentStatus: order.paymentStatus,
    addons: order.addons.map((a) => ({
      productId: a.productId,
      productName: a.productName,
      quantity: a.quantity,
      unitPriceMinor: a.unitPriceMinor,
      lineTotalMinor: a.lineTotalMinor.toString(),
    })),
  };
}

function toPaymentSummary(
  payment: {
    id: string;
    provider: string;
    providerOrderId: string;
    providerPaymentId: string | null;
    amountMinor: bigint;
    currency: string;
    status: string;
  } | null,
) {
  if (!payment) return null;
  return {
    id: payment.id,
    provider: payment.provider,
    providerOrderId: payment.providerOrderId,
    providerPaymentId: payment.providerPaymentId,
    amountMinor: payment.amountMinor.toString(),
    currency: payment.currency,
    status: payment.status,
  };
}

async function restoreOrderAddonsAndCoupon(
  tx: Prisma.TransactionClient,
  orderId: string,
) {
  const addons = await tx.commercialOrderAddon.findMany({
    where: { orderId, stockRestored: false },
  });
  for (const addon of addons) {
    await tx.foodProduct.update({
      where: { id: addon.productId },
      data: { stockAvailable: { increment: addon.quantity } },
    });
  }
  if (addons.length > 0) {
    await tx.commercialOrderAddon.updateMany({
      where: { orderId, stockRestored: false },
      data: { stockRestored: true },
    });
  }
  const redemption = await tx.couponRedemption.findUnique({
    where: { orderId },
  });
  if (redemption) {
    await tx.couponRedemption.delete({ where: { id: redemption.id } });
    await tx.coupon.update({
      where: { id: redemption.couponId },
      data: { usedCount: { decrement: 1 } },
    });
  }
}

async function finalizeOrderIntoBooking(
  tx: Prisma.TransactionClient,
  jwtKey: Uint8Array,
  order: {
    id: string;
    userId: string;
    eventId: string;
    holdId: string | null;
    ticketQuantity: number;
    seatSnapshot: Prisma.JsonValue;
  },
  now: Date,
  capturedPayment: boolean,
): Promise<{ bookingId: string } | null> {
  const event = await lockEvent(tx, order.eventId, { includeDeleted: true });
  if (
    !event ||
    event.deletedAt !== null ||
    event.dateTime <= now ||
    event.seatsAvailable < order.ticketQuantity
  ) {
    return null;
  }

  await expireStaleHolds(tx, order.eventId, now);

  const snapshot: SeatSnapshotItem[] = Array.isArray(order.seatSnapshot)
    ? (order.seatSnapshot as unknown as SeatSnapshotItem[])
    : [];

  if (event.bookingMode === 'GENERAL_ADMISSION') {
    const heldByOthers = await countActiveHeldTickets(
      tx,
      order.eventId,
      now,
      order.userId,
    );
    if (order.ticketQuantity > event.seatsAvailable - heldByOthers) {
      return null;
    }
    const unitPriceMinor = event.ticketPriceMinor;
    const booking = await reserveBooking(tx, {
      eventId: order.eventId,
      userId: order.userId,
      ticketQuantity: order.ticketQuantity,
      unitPriceMinor,
      totalPriceMinor: BigInt(unitPriceMinor) * BigInt(order.ticketQuantity),
      bookedAt: now,
    });
    if (order.holdId) {
      await tx.seatHold.updateMany({
        where: { id: order.holdId, status: 'ACTIVE' },
        data: { status: 'CONSUMED', updatedAt: now },
      });
    }
    await issueTicketsForBooking(tx, jwtKey, {
      bookingId: booking.id,
      eventId: order.eventId,
      userId: order.userId,
      createdAt: now,
      seats:
        order.ticketQuantity <= 20
          ? Array.from({ length: order.ticketQuantity }, () => ({
              seatId: null,
              seatClass: 'general',
              priceMinor: unitPriceMinor,
            }))
          : [
              {
                seatId: null,
                seatClass: `general-group:${order.ticketQuantity}`,
                priceMinor: unitPriceMinor,
              },
            ],
    });
    await tx.notification.create({
      data: {
        userId: order.userId,
        type: capturedPayment ? 'PAYMENT_CONFIRMED' : 'BOOKING_CONFIRMED',
        title: `Tickets confirmed for ${event.name}`,
        body: `${order.ticketQuantity} ticket(s) reserved at ${event.venue}.`,
        href: '/bookings',
        dedupeKey: `booking-confirmed:${booking.id}`,
        createdAt: now,
      },
    });
    return { bookingId: booking.id };
  }

  const seatIds = snapshot
    .map((s) => s.seatId)
    .filter((id): id is string => typeof id === 'string');
  if (seatIds.length !== order.ticketQuantity) return null;

  const lockedSeats = await lockRequestedEventSeats(tx, order.eventId, seatIds);
  if (
    lockedSeats.length !== seatIds.length ||
    lockedSeats.some((s) => s.activeBookingId !== null)
  ) {
    return null;
  }

  // Ensure another user has not placed an active hold on these seats
  const otherHold = await tx.seatHoldItem.findFirst({
    where: {
      eventSeatId: { in: lockedSeats.map((s) => s.id) },
      hold: {
        status: 'ACTIVE',
        expiresAt: { gt: now },
        userId: { not: order.userId },
      },
    },
    select: { holdId: true },
  });
  if (otherHold) return null;

  const seatByCode = new Map(lockedSeats.map((row) => [row.seatId, row.id]));
  const unitPriceMinor = event.ticketPriceMinor;
  const booking = await reserveBooking(tx, {
    eventId: order.eventId,
    userId: order.userId,
    ticketQuantity: order.ticketQuantity,
    unitPriceMinor,
    totalPriceMinor: BigInt(unitPriceMinor) * BigInt(order.ticketQuantity),
    bookedAt: now,
  });

  const claimed = await tx.eventSeat.updateMany({
    where: {
      eventId: order.eventId,
      seatId: { in: seatIds },
      activeBookingId: null,
    },
    data: { activeBookingId: booking.id },
  });
  if (claimed.count !== seatIds.length) {
    throw new SeatUnavailable();
  }

  await tx.bookingSeat.createMany({
    data: seatIds.map((seatId, index) => ({
      bookingId: booking.id,
      eventSeatId: seatByCode.get(seatId)!,
      seatId,
      sortOrder: index,
    })),
  });

  if (order.holdId) {
    await tx.seatHold.updateMany({
      where: { id: order.holdId },
      data: { status: 'CONSUMED', updatedAt: now },
    });
  }

  await issueTicketsForBooking(tx, jwtKey, {
    bookingId: booking.id,
    eventId: order.eventId,
    userId: order.userId,
    createdAt: now,
    seats: snapshot,
  });

  await tx.notification.create({
    data: {
      userId: order.userId,
      type: capturedPayment ? 'PAYMENT_CONFIRMED' : 'BOOKING_CONFIRMED',
      title: `Tickets confirmed for ${event.name}`,
      body: `Seats ${seatIds.join(', ')} confirmed at ${event.venue}.`,
      href: '/bookings',
      dedupeKey: `booking-confirmed:${booking.id}`,
      createdAt: now,
    },
  });

  return { bookingId: booking.id };
}

async function settleSandboxPayment(
  database: PrismaClient,
  jwtKey: Uint8Array,
  paymentId: string,
  providerPaymentId: string,
  clock: Clock,
  webhookEvent?: { providerEventId: string; eventType: string },
) {
  return withEventTransaction(database, async (tx) => {
    const now = clock();

    if (webhookEvent) {
      const existingEvent = await tx.paymentWebhookEvent.findUnique({
        where: { providerEventId: webhookEvent.providerEventId },
      });
      if (existingEvent) {
        const existingPayment = await tx.payment.findUnique({
          where: { id: paymentId },
          include: { order: { include: { addons: true } } },
        });
        if (!existingPayment) throw new PaymentNotFound();
        return {
          deduplicated: true,
          order: toOrderSummary(existingPayment.order),
          payment: toPaymentSummary(existingPayment),
        };
      }
    }

    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: {
          include: {
            addons: true,
            event: { select: { eventCode: true } },
          },
        },
      },
    });
    if (!payment) throw new PaymentNotFound();
    assertDemonstrationPaymentAllowed(
      payment.order.event.eventCode,
      'SANDBOX_PAYMENT',
      payment.provider,
    );

    if (webhookEvent) {
      await tx.paymentWebhookEvent.create({
        data: {
          providerEventId: webhookEvent.providerEventId,
          paymentId: payment.id,
          eventType: webhookEvent.eventType,
          processedAt: now,
        },
      });
    }

    if (
      payment.order.status === 'CONFIRMED' ||
      payment.order.status === 'RECONCILIATION_REQUIRED' ||
      payment.order.status === 'CANCELLED'
    ) {
      return {
        deduplicated: true,
        order: toOrderSummary(payment.order),
        payment: toPaymentSummary(payment),
      };
    }

    const bookingOutcome = await finalizeOrderIntoBooking(
      tx,
      jwtKey,
      payment.order,
      now,
      true,
    );

    if (bookingOutcome) {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          providerPaymentId,
          status: 'CAPTURED',
          capturedAt: now,
          updatedAt: now,
        },
      });
      const updatedOrder = await tx.commercialOrder.update({
        where: { id: payment.order.id },
        data: {
          bookingId: bookingOutcome.bookingId,
          status: 'CONFIRMED',
          paymentStatus: 'CAPTURED',
          updatedAt: now,
        },
        include: { addons: true },
      });
      return {
        deduplicated: false,
        order: toOrderSummary(updatedOrder),
        payment: toPaymentSummary(updatedPayment),
      };
    }

    // Inventory no longer available after hold expired -> never oversell; reconcile & refund!
    await restoreOrderAddonsAndCoupon(tx, payment.order.id);
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId,
        status: 'REFUNDED',
        capturedAt: now,
        failureReason: 'SEAT_UNAVAILABLE_AFTER_HOLD_EXPIRY',
        updatedAt: now,
      },
    });
    await tx.refund.create({
      data: {
        paymentId: payment.id,
        amountMinor: payment.amountMinor,
        status: 'COMPLETED',
        reason: 'SEAT_UNAVAILABLE_AFTER_HOLD_EXPIRY',
        providerRefundId: 'rfnd_sbx_' + randomBytes(5).toString('hex'),
        createdAt: now,
        completedAt: now,
      },
    });
    const reconciledOrder = await tx.commercialOrder.update({
      where: { id: payment.order.id },
      data: {
        status: 'RECONCILIATION_REQUIRED',
        paymentStatus: 'REFUNDED',
        updatedAt: now,
      },
      include: { addons: true },
    });
    await tx.notification.create({
      data: {
        userId: payment.order.userId,
        type: 'REFUND_COMPLETED',
        title: 'Seat hold expired — payment refunded',
        body: 'Your hold expired before payment completed. A full sandbox refund was issued.',
        href: '/bookings',
        dedupeKey: `order-reconciled:${payment.order.id}`,
        createdAt: now,
      },
    });

    return {
      deduplicated: false,
      order: toOrderSummary(reconciledOrder),
      payment: toPaymentSummary(updatedPayment),
    };
  });
}

export async function cancelCommercialOrderOnBookingCancel(
  tx: Prisma.TransactionClient,
  bookingId: string,
  cancelledAt: Date,
) {
  await tx.issuedTicket.updateMany({
    where: { bookingId, status: 'VALID' },
    data: { status: 'CANCELLED' },
  });

  const order = await tx.commercialOrder.findUnique({
    where: { bookingId },
    include: { payment: true },
  });
  if (!order) return;

  await restoreOrderAddonsAndCoupon(tx, order.id);

  let nextPaymentStatus = order.paymentStatus;
  if (order.payment && order.payment.status === 'CAPTURED') {
    nextPaymentStatus = 'REFUNDED';
    await tx.payment.update({
      where: { id: order.payment.id },
      data: { status: 'REFUNDED', updatedAt: cancelledAt },
    });
    await tx.refund.create({
      data: {
        paymentId: order.payment.id,
        bookingId,
        amountMinor: order.payment.amountMinor,
        status: 'COMPLETED',
        reason: 'CUSTOMER_BOOKING_CANCELLATION',
        providerRefundId: 'rfnd_sbx_' + randomBytes(5).toString('hex'),
        createdAt: cancelledAt,
        completedAt: cancelledAt,
      },
    });
  }

  await tx.commercialOrder.update({
    where: { id: order.id },
    data: {
      status: 'CANCELLED',
      paymentStatus: nextPaymentStatus,
      updatedAt: cancelledAt,
    },
  });
}

export function createCheckoutRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  jwtConfig: JwtConfig,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const parseJson = json({ limit: '32kb' });

  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.get('/orders/:id', async (request, response) => {
    const id = parseBookingId(request.params.id);
    const identity = requireIdentity(request);
    const order = await database.commercialOrder.findFirst({
      where: identity.role === 'ADMIN' ? { id } : { id, userId: identity.id },
      include: { addons: true, payment: true },
    });
    if (!order) throw new OrderNotFound();
    response.json({
      order: toOrderSummary(order),
      payment: toPaymentSummary(order.payment),
    });
  });

  router.post('/orders', parseJson, async (request, response) => {
    const parsed = createOrderSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide valid checkout order details.');
    }
    const { id: userId } = requireIdentity(request);
    const input = parsed.data;

    const existing = await database.commercialOrder.findUnique({
      where: {
        userId_idempotencyKey: {
          userId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: { addons: true, payment: true },
    });
    if (existing) {
      response.status(200).json({
        order: toOrderSummary(existing),
        payment: toPaymentSummary(existing.payment),
      });
      return;
    }

    const result = await withEventTransaction(database, async (tx) => {
      const now = clock();
      const event = await lockEvent(tx, input.eventId);
      if (!event) throw new OrderNotFound();
      assertDemonstrationPaymentAllowed(
        event.eventCode,
        input.paymentMode,
        input.paymentMode === 'SANDBOX_PAYMENT'
          ? SANDBOX_PAYMENT_PROVIDER
          : undefined,
      );
      if (event.dateTime <= now) throw new EventAlreadyStarted();

      await expireStaleHolds(tx, input.eventId, now);

      const hold = await tx.seatHold.findFirst({
        where: {
          id: input.holdId,
          userId,
          eventId: input.eventId,
        },
        include: { items: { orderBy: { seatId: 'asc' } } },
      });
      if (!hold) throw new HoldNotFound();
      if (hold.status === 'EXPIRED' || hold.expiresAt <= now) {
        throw new HoldExpired();
      }
      if (hold.status !== 'ACTIVE') {
        throw new InvalidRequest('This seat hold is no longer active.');
      }

      const seatSnapshot: SeatSnapshotItem[] =
        hold.items.length > 0
          ? hold.items.map((item) => ({
              seatId: item.seatId,
              seatClass: item.seatClass,
              priceMinor: item.priceMinor,
            }))
          : hold.quantity <= 20
            ? Array.from({ length: hold.quantity }, () => ({
                seatId: null,
                seatClass: 'general',
                priceMinor: event.ticketPriceMinor,
              }))
            : [
                {
                  seatId: null,
                  seatClass: `general-group:${hold.quantity}`,
                  priceMinor: event.ticketPriceMinor,
                },
              ];

      const ticketSubtotalMinor = hold.totalTicketPriceMinor;

      // Lock & decrement food stock in deterministic ID order
      let addonSubtotalMinor = 0n;
      const addonRows: Array<{
        productId: string;
        productName: string;
        quantity: number;
        unitPriceMinor: number;
        lineTotalMinor: bigint;
      }> = [];

      const mergedAddons = new Map<string, number>();
      for (const item of input.addons) {
        mergedAddons.set(
          item.productId,
          (mergedAddons.get(item.productId) ?? 0) + item.quantity,
        );
      }

      if (mergedAddons.size > 0) {
        const productIds = [...mergedAddons.keys()].sort();
        const lockedProducts = await tx.$queryRaw<
          Array<{
            id: string;
            name: string;
            priceMinor: number;
            stockAvailable: number;
            isActive: boolean;
          }>
        >`
          SELECT "id", "name", "price_minor" AS "priceMinor",
                 "stock_available" AS "stockAvailable",
                 "is_active" AS "isActive"
          FROM "food_products"
          WHERE "id" = ANY(${productIds}::uuid[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;
        if (lockedProducts.length !== productIds.length) {
          throw new InvalidRequest('One or more food products do not exist.');
        }
        for (const product of lockedProducts) {
          const qty = mergedAddons.get(product.id)!;
          if (!product.isActive || product.stockAvailable < qty) {
            throw new InsufficientStock();
          }
          await tx.foodProduct.update({
            where: { id: product.id },
            data: { stockAvailable: { decrement: qty } },
          });
          const lineTotal = BigInt(product.priceMinor) * BigInt(qty);
          addonSubtotalMinor += lineTotal;
          addonRows.push({
            productId: product.id,
            productName: product.name,
            quantity: qty,
            unitPriceMinor: product.priceMinor,
            lineTotalMinor: lineTotal,
          });
        }
      }

      const grossSubtotal = ticketSubtotalMinor + addonSubtotalMinor;
      let discountMinor = 0n;
      let lockedCouponId: string | undefined;
      let canonicalCouponCode: string | undefined;

      if (input.couponCode) {
        const code = input.couponCode.trim().toUpperCase();
        const [coupon] = await tx.$queryRaw<
          Array<{
            id: string;
            code: string;
            discountType: 'PERCENTAGE' | 'FIXED';
            discountValue: number;
            minOrderMinor: bigint;
            maxDiscountMinor: bigint | null;
            eventId: string | null;
            category: string | null;
            startsAt: Date;
            expiresAt: Date;
            usageLimit: number | null;
            usedCount: number;
            perUserLimit: number;
            isActive: boolean;
          }>
        >`
          SELECT "id", "code",
                 "discount_type" AS "discountType",
                 "discount_value" AS "discountValue",
                 "min_order_minor" AS "minOrderMinor",
                 "max_discount_minor" AS "maxDiscountMinor",
                 "event_id" AS "eventId",
                 "category",
                 "starts_at" AS "startsAt",
                 "expires_at" AS "expiresAt",
                 "usage_limit" AS "usageLimit",
                 "used_count" AS "usedCount",
                 "per_user_limit" AS "perUserLimit",
                 "is_active" AS "isActive"
          FROM "coupons"
          WHERE "code" = ${code}
          FOR UPDATE
        `;
        if (
          !coupon ||
          !coupon.isActive ||
          coupon.startsAt > now ||
          coupon.expiresAt <= now ||
          (coupon.eventId && coupon.eventId !== input.eventId) ||
          (coupon.category &&
            coupon.category !== event.category.toLowerCase()) ||
          (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
        ) {
          throw new CouponNotEligible();
        }
        const userRedemptions = await tx.couponRedemption.count({
          where: { couponId: coupon.id, userId },
        });
        if (userRedemptions >= coupon.perUserLimit) {
          throw new CouponNotEligible();
        }
        discountMinor = calculateCouponDiscountMinor(coupon, grossSubtotal);
        await tx.coupon.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
        lockedCouponId = coupon.id;
        canonicalCouponCode = coupon.code;
      }

      const finalTotalMinor = grossSubtotal - discountMinor;
      const needsPayment =
        input.paymentMode === 'SANDBOX_PAYMENT' && finalTotalMinor > 0n;

      const createdOrder = await tx.commercialOrder.create({
        data: {
          userId,
          eventId: input.eventId,
          holdId: hold.id,
          idempotencyKey: input.idempotencyKey,
          ticketQuantity: hold.quantity,
          seatSnapshot: seatSnapshot as unknown as Prisma.InputJsonArray,
          ticketSubtotalMinor,
          addonSubtotalMinor,
          convenienceFeeMinor: 0n,
          discountMinor,
          finalTotalMinor,
          ...(canonicalCouponCode !== undefined && {
            couponCode: canonicalCouponCode,
          }),
          status: needsPayment ? 'PENDING_PAYMENT' : 'CONFIRMED',
          paymentStatus: needsPayment ? 'PENDING' : 'NOT_REQUIRED',
          createdAt: now,
          updatedAt: now,
          ...(addonRows.length > 0 && {
            addons: { createMany: { data: addonRows } },
          }),
        },
        include: { addons: true },
      });

      if (lockedCouponId) {
        await tx.couponRedemption.create({
          data: {
            couponId: lockedCouponId,
            userId,
            orderId: createdOrder.id,
            discountMinor,
            redeemedAt: now,
          },
        });
      }

      if (!needsPayment) {
        const finalized = await finalizeOrderIntoBooking(
          tx,
          jwtConfig.key,
          createdOrder,
          now,
          false,
        );
        if (!finalized) throw new InsufficientSeats();
        const confirmedOrder = await tx.commercialOrder.update({
          where: { id: createdOrder.id },
          data: { bookingId: finalized.bookingId, updatedAt: now },
          include: { addons: true },
        });
        return { order: confirmedOrder, payment: null };
      }

      const payment = await tx.payment.create({
        data: {
          orderId: createdOrder.id,
          provider: SANDBOX_PAYMENT_PROVIDER,
          providerOrderId: 'order_sbx_' + randomBytes(6).toString('hex'),
          amountMinor: finalTotalMinor,
          currency: 'INR',
          status: 'PENDING',
          createdAt: now,
          updatedAt: now,
        },
      });

      return { order: createdOrder, payment };
    });

    response.status(201).json({
      order: toOrderSummary(result.order),
      payment: toPaymentSummary(result.payment),
    });
  });

  return router;
}

export function createPaymentsRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  jwtConfig: JwtConfig,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const auth = createAuthentication(tokens.verify, (id) =>
    findUserIdentity(database, id),
  );

  // Public verified webhook endpoint (uses raw body text for HMAC-SHA256 verification)
  router.post(
    '/webhooks/sandbox',
    json({
      limit: '16kb',
      verify: (_req, res, buf) => {
        (res as Response).locals.rawWebhookBody = buf.toString('utf8');
      },
    }),
    async (request, response) => {
      const signature = request.get('X-Evenity-Signature') ?? '';
      const rawBody =
        typeof response.locals.rawWebhookBody === 'string'
          ? response.locals.rawWebhookBody
          : JSON.stringify(request.body ?? {});

      if (!verifyWebhookSignature(jwtConfig.key, rawBody, signature)) {
        throw new InvalidPaymentSignature();
      }

      const webhookSchema = z.strictObject({
        providerEventId: z.string().trim().min(4).max(120),
        eventType: z.enum(['payment.captured', 'payment.failed']),
        paymentId: z.uuid(),
        providerPaymentId: z.string().trim().min(4).max(120),
      });
      const parsed = webhookSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new InvalidRequest('Invalid webhook payload.');
      }

      if (parsed.data.eventType === 'payment.failed') {
        const now = clock();
        const failed = await withEventTransaction(database, async (tx) => {
          const existing = await tx.paymentWebhookEvent.findUnique({
            where: { providerEventId: parsed.data.providerEventId },
          });
          const payment = await tx.payment.findUnique({
            where: { id: parsed.data.paymentId },
            include: { order: { include: { addons: true } } },
          });
          if (!payment) throw new PaymentNotFound();
          if (existing || payment.order.status !== 'PENDING_PAYMENT') {
            return {
              deduplicated: true,
              order: toOrderSummary(payment.order),
              payment: toPaymentSummary(payment),
            };
          }
          await tx.paymentWebhookEvent.create({
            data: {
              providerEventId: parsed.data.providerEventId,
              paymentId: payment.id,
              eventType: parsed.data.eventType,
              processedAt: now,
            },
          });
          await restoreOrderAddonsAndCoupon(tx, payment.order.id);
          const updatedPayment = await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: 'FAILED',
              failureReason: 'SANDBOX_DECLINED',
              updatedAt: now,
            },
          });
          const updatedOrder = await tx.commercialOrder.update({
            where: { id: payment.order.id },
            data: {
              status: 'CANCELLED',
              paymentStatus: 'FAILED',
              updatedAt: now,
            },
            include: { addons: true },
          });
          return {
            deduplicated: false,
            order: toOrderSummary(updatedOrder),
            payment: toPaymentSummary(updatedPayment),
          };
        });
        response.json(failed);
        return;
      }

      const settled = await settleSandboxPayment(
        database,
        jwtConfig.key,
        parsed.data.paymentId,
        parsed.data.providerPaymentId,
        clock,
        {
          providerEventId: parsed.data.providerEventId,
          eventType: parsed.data.eventType,
        },
      );
      response.json(settled);
    },
  );

  // Authenticated sandbox authorization simulator (test mode only; no live charges)
  router.post(
    '/:id/sandbox-authorize',
    auth,
    json({ limit: '8kb' }),
    async (request, response) => {
      const paymentId = parseBookingId(request.params.id);
      const { id: userId } = requireIdentity(request);
      const bodySchema = z.strictObject({
        outcome: z.enum(['SUCCESS', 'FAILURE']).default('SUCCESS'),
      });
      const parsed = bodySchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        throw new InvalidRequest('Provide a valid sandbox outcome.');
      }

      const payment = await database.payment.findUnique({
        where: { id: paymentId },
        include: { order: true },
      });
      if (!payment || payment.order.userId !== userId) {
        throw new PaymentNotFound();
      }

      const providerPaymentId = 'pay_sbx_' + randomBytes(6).toString('hex');
      const providerEventId = 'evt_sbx_' + randomBytes(6).toString('hex');
      const signature = signPaymentVerification(
        jwtConfig.key,
        payment.providerOrderId,
        providerPaymentId,
      );
      const webhookPayload = {
        providerEventId,
        eventType:
          parsed.data.outcome === 'SUCCESS'
            ? ('payment.captured' as const)
            : ('payment.failed' as const),
        paymentId: payment.id,
        providerPaymentId,
      };
      const webhookSignature = signWebhookPayload(
        jwtConfig.key,
        JSON.stringify(webhookPayload),
      );

      response.json({
        mode: 'SANDBOX_TEST_ONLY',
        paymentId: payment.id,
        providerOrderId: payment.providerOrderId,
        providerPaymentId,
        signature,
        webhookPayload,
        webhookSignature,
      });
    },
  );

  // Authenticated client payment verification endpoint
  router.post(
    '/verify',
    auth,
    json({ limit: '8kb' }),
    async (request, response) => {
      const verifySchema = z.strictObject({
        paymentId: z.uuid(),
        providerPaymentId: z.string().trim().min(4).max(120),
        signature: z.string().trim().min(16).max(128),
      });
      const parsed = verifySchema.safeParse(request.body);
      if (!parsed.success) {
        throw new InvalidPaymentSignature();
      }
      const { id: userId } = requireIdentity(request);
      const payment = await database.payment.findUnique({
        where: { id: parsed.data.paymentId },
        include: { order: true },
      });
      if (!payment || payment.order.userId !== userId) {
        throw new PaymentNotFound();
      }

      if (
        !verifyPaymentVerification(
          jwtConfig.key,
          payment.providerOrderId,
          parsed.data.providerPaymentId,
          parsed.data.signature,
        )
      ) {
        throw new InvalidPaymentSignature();
      }

      const settled = await settleSandboxPayment(
        database,
        jwtConfig.key,
        payment.id,
        parsed.data.providerPaymentId,
        clock,
      );
      response.json(settled);
    },
  );

  return router;
}
