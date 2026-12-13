import type {
  CommercialOrderSummary,
  CouponSummary,
  FoodProductSummary,
  IssuedTicketSummary,
  SeatHoldDetails,
} from '@evenity/contracts';
import { z } from 'zod';

import { request } from '../lib/http.ts';

const holdSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  quantity: z.int().min(1),
  seatIds: z.array(z.string()),
  status: z.enum(['ACTIVE', 'EXPIRED', 'RELEASED', 'CONSUMED']),
  totalTicketPriceMinor: z.string(),
  expiresAt: z.iso.datetime(),
}) satisfies z.ZodType<SeatHoldDetails>;

const foodSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid().nullable(),
  eventId: z.uuid().nullable(),
  name: z.string(),
  category: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  priceMinor: z.int().min(0),
  stockAvailable: z.int().min(0),
  isActive: z.boolean(),
}) satisfies z.ZodType<FoodProductSummary>;

const couponSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  discountType: z.enum(['PERCENTAGE', 'FIXED']),
  discountValue: z.int().min(1),
  minOrderMinor: z.string(),
  maxDiscountMinor: z.string().nullable(),
  eventId: z.uuid().nullable(),
  category: z.string().nullable(),
  startsAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  usageLimit: z.int().nullable(),
  usedCount: z.int().min(0),
  perUserLimit: z.int().min(1),
  isActive: z.boolean(),
}) satisfies z.ZodType<CouponSummary>;

const orderSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  bookingId: z.uuid().nullable(),
  ticketQuantity: z.int().min(1),
  ticketSubtotalMinor: z.string(),
  addonSubtotalMinor: z.string(),
  convenienceFeeMinor: z.string(),
  discountMinor: z.string(),
  finalTotalMinor: z.string(),
  couponCode: z.string().nullable(),
  status: z.string(),
  paymentStatus: z.string(),
  addons: z.array(
    z.object({
      productId: z.uuid(),
      productName: z.string(),
      quantity: z.int().min(1),
      unitPriceMinor: z.int().min(0),
      lineTotalMinor: z.string(),
    }),
  ),
}) satisfies z.ZodType<CommercialOrderSummary>;

const paymentSummarySchema = z
  .object({
    id: z.uuid(),
    provider: z.string(),
    providerOrderId: z.string(),
    providerPaymentId: z.string().nullable(),
    amountMinor: z.string(),
    currency: z.string(),
    status: z.string(),
  })
  .nullable();

const ticketSchema = z.object({
  id: z.uuid(),
  ticketCode: z.string(),
  bookingId: z.uuid(),
  eventId: z.uuid(),
  seatId: z.string().nullable(),
  seatClass: z.string(),
  priceMinor: z.int().min(0),
  status: z.string(),
  qrToken: z.string(),
  checkedInAt: z.iso.datetime().nullable(),
}) satisfies z.ZodType<IssuedTicketSummary>;

export function createHoldRequest(
  token: string,
  eventId: string,
  tickets: number,
  seatIds?: readonly string[],
) {
  return request(
    `/events/${encodeURIComponent(eventId)}/holds`,
    201,
    z.object({ hold: holdSchema }),
    {
      token,
      method: 'POST',
      body: seatIds?.length ? { tickets, seatIds } : { tickets },
    },
  );
}

export function releaseHoldRequest(token: string, holdId: string) {
  return request(
    `/holds/${encodeURIComponent(holdId)}`,
    200,
    z.object({ hold: holdSchema }),
    { token, method: 'DELETE' },
  );
}

export function listFoodProducts(
  token: string,
  eventId: string,
  signal?: AbortSignal,
) {
  return request(
    `/food-products?eventId=${encodeURIComponent(eventId)}`,
    200,
    z.object({ products: z.array(foodSchema) }),
    { token, signal },
  );
}

export function listCoupons(token: string, signal?: AbortSignal) {
  return request(
    '/coupons',
    200,
    z.object({ coupons: z.array(couponSchema) }),
    { token, signal },
  );
}

export function previewCouponRequest(
  token: string,
  code: string,
  eventId: string,
  subtotalMinor: number,
) {
  return request(
    '/coupons/preview',
    200,
    z.object({
      coupon: couponSchema,
      discountMinor: z.string(),
      payableMinor: z.string(),
    }),
    {
      token,
      method: 'POST',
      body: { code, eventId, subtotalMinor },
    },
  );
}

export function createCommercialOrder(
  token: string,
  body: {
    eventId: string;
    holdId: string;
    idempotencyKey: string;
    paymentMode: 'SANDBOX_PAYMENT' | 'RESERVATION_ONLY';
    couponCode?: string | undefined;
    addons: Array<{ productId: string; quantity: number }>;
  },
) {
  return request(
    '/checkout/orders',
    201,
    z.object({ order: orderSchema, payment: paymentSummarySchema }),
    { token, method: 'POST', body },
  );
}

export function authorizeSandboxPayment(token: string, paymentId: string) {
  return request(
    `/payments/${encodeURIComponent(paymentId)}/sandbox-authorize`,
    200,
    z.object({
      mode: z.string(),
      paymentId: z.uuid(),
      providerOrderId: z.string(),
      providerPaymentId: z.string(),
      signature: z.string(),
    }),
    { token, method: 'POST', body: { outcome: 'SUCCESS' } },
  );
}

export function verifySandboxPayment(
  token: string,
  body: { paymentId: string; providerPaymentId: string; signature: string },
) {
  return request(
    '/payments/verify',
    200,
    z.object({
      deduplicated: z.boolean(),
      order: orderSchema,
      payment: paymentSummarySchema,
    }),
    { token, method: 'POST', body },
  );
}

export function listMyIssuedTickets(token: string, signal?: AbortSignal) {
  return request(
    '/tickets/me',
    200,
    z.object({ tickets: z.array(ticketSchema) }),
    { token, signal },
  );
}
