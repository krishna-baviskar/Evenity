import type { CouponSummary, FoodProductSummary } from '@evenity/contracts';
import { json, Router } from 'express';
import { z } from 'zod';

import {
  createAuthentication,
  requireIdentity,
  requireRoles,
} from '../auth/access.ts';
import type { Clock, createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import { maxEventInteger, parseEventId } from '../events/event-input.ts';
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';
import { CouponCodeConflict, CouponNotEligible } from './errors.ts';

const foodInputSchema = z.strictObject({
  venueId: z.uuid().optional(),
  eventId: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().max(400).optional(),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => v.startsWith('/') || v.startsWith('https://'),
      'Provide an https:// or relative / artwork path.',
    )
    .optional(),
  priceMinor: z.int().min(0).max(maxEventInteger),
  stockAvailable: z.int().min(0).max(maxEventInteger),
  isActive: z.boolean().default(true),
});

function toFoodSummary(row: {
  id: string;
  venueId: string | null;
  eventId: string | null;
  name: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
  priceMinor: number;
  stockAvailable: number;
  isActive: boolean;
}): FoodProductSummary {
  return {
    id: row.id,
    venueId: row.venueId,
    eventId: row.eventId,
    name: row.name,
    category: row.category,
    description: row.description,
    imageUrl: row.imageUrl,
    priceMinor: row.priceMinor,
    stockAvailable: row.stockAvailable,
    isActive: row.isActive,
  };
}

export function createFoodRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
) {
  const router = Router();
  const adminOnly = requireRoles('ADMIN');
  const parseJson = json({ limit: '16kb' });

  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.get('/', async (request, response) => {
    const identity = requireIdentity(request);
    const eventId =
      typeof request.query.eventId === 'string' &&
      z.uuid().safeParse(request.query.eventId).success
        ? request.query.eventId
        : undefined;
    const venueId =
      typeof request.query.venueId === 'string' &&
      z.uuid().safeParse(request.query.venueId).success
        ? request.query.venueId
        : undefined;

    let resolvedVenueId = venueId;
    if (eventId && !resolvedVenueId) {
      const ev = await database.event.findUnique({
        where: { id: eventId },
        select: { venueId: true },
      });
      resolvedVenueId = ev?.venueId ?? undefined;
    }

    const where: Prisma.FoodProductWhereInput = {
      ...(identity.role !== 'ADMIN' ? { isActive: true } : {}),
      ...(eventId
        ? {
            OR: [
              { eventId },
              ...(resolvedVenueId
                ? [{ venueId: resolvedVenueId, eventId: null }]
                : [{ eventId: null, venueId: null }]),
            ],
          }
        : resolvedVenueId
          ? { venueId: resolvedVenueId }
          : {}),
    };

    const products = await database.foodProduct.findMany({
      where,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    response.json({ products: products.map(toFoodSummary) });
  });

  router.post('/', adminOnly, parseJson, async (request, response) => {
    const parsed = foodInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide valid food product details.');
    }
    const d = parsed.data;
    const created = await database.foodProduct.create({
      data: {
        name: d.name,
        category: d.category,
        priceMinor: d.priceMinor,
        stockAvailable: d.stockAvailable,
        isActive: d.isActive,
        ...(d.venueId !== undefined && { venueId: d.venueId }),
        ...(d.eventId !== undefined && { eventId: d.eventId }),
        ...(d.description !== undefined && { description: d.description }),
        ...(d.imageUrl !== undefined && { imageUrl: d.imageUrl }),
      },
    });
    response.status(201).json({ product: toFoodSummary(created) });
  });

  router.put('/:id', adminOnly, parseJson, async (request, response) => {
    const id = parseEventId(request.params.id);
    const parsed = foodInputSchema.partial().safeParse(request.body);
    if (!parsed.success || Object.keys(parsed.data).length === 0) {
      throw new InvalidRequest('Provide valid editable product fields.');
    }
    const d = parsed.data;
    const data: Prisma.FoodProductUpdateInput = {
      ...(d.name !== undefined && { name: d.name }),
      ...(d.category !== undefined && { category: d.category }),
      ...(d.description !== undefined && { description: d.description }),
      ...(d.imageUrl !== undefined && { imageUrl: d.imageUrl }),
      ...(d.priceMinor !== undefined && { priceMinor: d.priceMinor }),
      ...(d.stockAvailable !== undefined && {
        stockAvailable: d.stockAvailable,
      }),
      ...(d.isActive !== undefined && { isActive: d.isActive }),
    };
    const [updated] = await database.foodProduct.updateManyAndReturn({
      where: { id },
      data,
    });
    if (!updated) throw new InvalidRequest('Food product not found.');
    response.json({ product: toFoodSummary(updated) });
  });

  return router;
}

const couponCodeRegex = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

const couponInputSchema = z
  .strictObject({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .pipe(z.string().regex(couponCodeRegex)),
    title: z.string().trim().min(1).max(140),
    description: z.string().trim().max(400).optional(),
    discountType: z.enum(['PERCENTAGE', 'FIXED']),
    discountValue: z.int().min(1).max(maxEventInteger),
    minOrderMinor: z.int().min(0).max(maxEventInteger).default(0),
    maxDiscountMinor: z.int().min(0).max(maxEventInteger).optional(),
    eventId: z.uuid().optional(),
    category: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .transform((v) => v.toLowerCase())
      .optional(),
    startsAt: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    expiresAt: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
    usageLimit: z.int().min(1).max(1_000_000).optional(),
    perUserLimit: z.int().min(1).max(100).default(1),
    isActive: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.discountType === 'PERCENTAGE' && v.discountValue > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Percentage discount cannot exceed 100.',
      });
    }
    if (v.expiresAt <= v.startsAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'Expiry timestamp must be after start timestamp.',
      });
    }
  });

export function calculateCouponDiscountMinor(
  coupon: {
    discountType: 'PERCENTAGE' | 'FIXED';
    discountValue: number;
    minOrderMinor: bigint;
    maxDiscountMinor: bigint | null;
  },
  subtotalMinor: bigint,
): bigint {
  if (subtotalMinor < coupon.minOrderMinor) {
    throw new CouponNotEligible();
  }
  let discount =
    coupon.discountType === 'PERCENTAGE'
      ? (subtotalMinor * BigInt(coupon.discountValue)) / 100n
      : BigInt(coupon.discountValue);
  if (coupon.maxDiscountMinor !== null && discount > coupon.maxDiscountMinor) {
    discount = coupon.maxDiscountMinor;
  }
  if (discount > subtotalMinor) {
    discount = subtotalMinor;
  }
  return discount;
}

function toCouponSummary(row: {
  id: string;
  code: string;
  title: string;
  description: string | null;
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
}): CouponSummary {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    discountType: row.discountType,
    discountValue: row.discountValue,
    minOrderMinor: row.minOrderMinor.toString(),
    maxDiscountMinor:
      row.maxDiscountMinor !== null ? row.maxDiscountMinor.toString() : null,
    eventId: row.eventId,
    category: row.category,
    startsAt: row.startsAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    usageLimit: row.usageLimit,
    usedCount: row.usedCount,
    perUserLimit: row.perUserLimit,
    isActive: row.isActive,
  };
}

export function createCouponRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
  clock: Clock = () => new Date(),
) {
  const router = Router();
  const adminOnly = requireRoles('ADMIN');
  const parseJson = json({ limit: '16kb' });

  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.get('/', async (request, response) => {
    const identity = requireIdentity(request);
    const now = clock();
    const coupons = await database.coupon.findMany({
      where:
        identity.role === 'ADMIN'
          ? {}
          : {
              isActive: true,
              startsAt: { lte: now },
              expiresAt: { gt: now },
            },
      orderBy: [{ createdAt: 'desc' }],
    });
    response.json({ coupons: coupons.map(toCouponSummary) });
  });

  router.post('/', adminOnly, parseJson, async (request, response) => {
    const parsed = couponInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide valid promotional offer details.');
    }
    const d = parsed.data;
    try {
      const created = await database.coupon.create({
        data: {
          code: d.code,
          title: d.title,
          discountType: d.discountType,
          discountValue: d.discountValue,
          minOrderMinor: BigInt(d.minOrderMinor),
          startsAt: d.startsAt,
          expiresAt: d.expiresAt,
          perUserLimit: d.perUserLimit,
          isActive: d.isActive,
          ...(d.description !== undefined && { description: d.description }),
          ...(d.maxDiscountMinor !== undefined && {
            maxDiscountMinor: BigInt(d.maxDiscountMinor),
          }),
          ...(d.eventId !== undefined && { eventId: d.eventId }),
          ...(d.category !== undefined && { category: d.category }),
          ...(d.usageLimit !== undefined && { usageLimit: d.usageLimit }),
        },
      });
      response.status(201).json({ coupon: toCouponSummary(created) });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new CouponCodeConflict();
      }
      throw error;
    }
  });

  router.post('/preview', parseJson, async (request, response) => {
    const previewSchema = z.strictObject({
      code: z.string().trim().min(1).max(40),
      eventId: z.uuid(),
      subtotalMinor: z.int().min(0).max(maxEventInteger),
    });
    const parsed = previewSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide a valid coupon preview request.');
    }
    const { id: userId } = requireIdentity(request);
    const now = clock();
    const code = parsed.data.code.toUpperCase();

    const [coupon, event] = await Promise.all([
      database.coupon.findUnique({ where: { code } }),
      database.event.findFirst({
        where: { id: parsed.data.eventId, deletedAt: null },
        select: { id: true, category: true },
      }),
    ]);
    if (
      !coupon ||
      !event ||
      !coupon.isActive ||
      coupon.startsAt > now ||
      coupon.expiresAt <= now ||
      (coupon.eventId && coupon.eventId !== event.id) ||
      (coupon.category && coupon.category !== event.category.toLowerCase()) ||
      (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
    ) {
      throw new CouponNotEligible();
    }

    const userRedemptions = await database.couponRedemption.count({
      where: { couponId: coupon.id, userId },
    });
    if (userRedemptions >= coupon.perUserLimit) {
      throw new CouponNotEligible();
    }

    const subtotal = BigInt(parsed.data.subtotalMinor);
    const discountMinor = calculateCouponDiscountMinor(coupon, subtotal);
    response.json({
      coupon: toCouponSummary(coupon),
      discountMinor: discountMinor.toString(),
      payableMinor: (subtotal - discountMinor).toString(),
    });
  });

  return router;
}
