import type { VenueSummary } from '@evenity/contracts';
import { json, Router } from 'express';
import { z } from 'zod';

import { createAuthentication, requireRoles } from '../auth/access.ts';
import type { createJwtService } from '../auth/tokens.ts';
import { findUserIdentity } from '../auth/user-repository.ts';
import { VenueNotFound } from '../events/errors.ts';
import { parseEventId } from '../events/event-input.ts';
import { venueConfigurationSchema } from '../events/venue-seating.ts';
import type { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { InvalidRequest } from '../http/errors.ts';

const hallInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  capacity: z.int().min(1).max(2_000),
  turnaroundMinutes: z.int().min(0).max(360).default(30),
  layout: venueConfigurationSchema,
});

const venueInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  city: z.string().trim().min(1).max(100),
  address: z.string().trim().min(1).max(300),
  venueType: z.enum([
    'cinema',
    'concert',
    'theatre',
    'sports',
    'conference',
    'festival',
  ]),
  facilities: z.array(z.string().trim().min(1).max(80)).max(24).default([]),
  halls: z.array(hallInputSchema).min(1).max(16),
});

function toVenueSummary(row: {
  id: string;
  name: string;
  city: string;
  address: string;
  venueType: string;
  facilities: Prisma.JsonValue;
  halls: Array<{
    id: string;
    name: string;
    capacity: number;
    turnaroundMinutes: number;
    layoutVersion: number;
    layout: Prisma.JsonValue;
  }>;
}): VenueSummary {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    address: row.address,
    venueType: row.venueType,
    facilities: Array.isArray(row.facilities)
      ? row.facilities.filter(
          (item): item is string => typeof item === 'string',
        )
      : [],
    halls: row.halls.map((hall) => ({
      id: hall.id,
      name: hall.name,
      capacity: hall.capacity,
      turnaroundMinutes: hall.turnaroundMinutes,
      layoutVersion: hall.layoutVersion,
      layout:
        hall.layout && typeof hall.layout === 'object'
          ? (hall.layout as Record<string, unknown>)
          : {},
    })),
  };
}

export function createVenueRouter(
  database: PrismaClient,
  tokens: ReturnType<typeof createJwtService>,
) {
  const router = Router();
  const adminOnly = requireRoles('ADMIN');
  const parseJson = json({ limit: '64kb' });

  router.use(
    createAuthentication(tokens.verify, (id) => findUserIdentity(database, id)),
  );

  router.get('/', async (_request, response) => {
    const rows = await database.venue.findMany({
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
      include: { halls: { orderBy: { name: 'asc' } } },
    });
    response.json({ venues: rows.map(toVenueSummary) });
  });

  router.post('/', adminOnly, parseJson, async (request, response) => {
    const parsed = venueInputSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvalidRequest('Provide valid venue and hall details.');
    }
    const { halls, facilities, ...venueData } = parsed.data;
    const hallNames = new Set(halls.map((h) => h.name.toLowerCase()));
    if (hallNames.size !== halls.length) {
      throw new InvalidRequest('Hall names must be unique within a venue.');
    }
    const created = await database.venue.create({
      data: {
        ...venueData,
        facilities: facilities as Prisma.InputJsonArray,
        halls: {
          create: halls.map((hall) => ({
            name: hall.name,
            capacity: hall.capacity,
            turnaroundMinutes: hall.turnaroundMinutes,
            layout: hall.layout as Prisma.InputJsonObject,
          })),
        },
      },
      include: { halls: { orderBy: { name: 'asc' } } },
    });
    response.status(201).json({ venue: toVenueSummary(created) });
  });

  router.put('/:id', adminOnly, parseJson, async (request, response) => {
    const id = parseEventId(request.params.id);
    const updateSchema = venueInputSchema.omit({ halls: true }).partial();
    const parsed = updateSchema.safeParse(request.body);
    if (!parsed.success || Object.keys(parsed.data).length === 0) {
      throw new InvalidRequest('Provide valid editable venue fields.');
    }
    const existing = await database.venue.findUnique({ where: { id } });
    if (!existing) throw new VenueNotFound();

    const { facilities, name, city, address, venueType } = parsed.data;
    const data: Prisma.VenueUpdateInput = {
      ...(name !== undefined && { name }),
      ...(city !== undefined && { city }),
      ...(address !== undefined && { address }),
      ...(venueType !== undefined && { venueType }),
      ...(facilities !== undefined && {
        facilities: facilities as Prisma.InputJsonArray,
      }),
    };
    const updated = await database.venue.update({
      where: { id },
      data,
      include: { halls: { orderBy: { name: 'asc' } } },
    });
    response.json({ venue: toVenueSummary(updated) });
  });

  return router;
}
