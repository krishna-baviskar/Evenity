import type { EventSeatStatus } from '@evenity/contracts';
import { isAdditionalSeat, withInventoryRows } from '../inventory-layout.ts';
import {
  generateVenueLayout,
  validateVenueConfig,
  type AisleConfig,
  type SeatingBlockConfig,
  type VenueConfig,
} from '../venue-engine.ts';
import {
  auditoriumTemplate,
  resolveVenueConfigForEvent,
} from '../venue-resolver.ts';

function furnish(config: VenueConfig, inventory?: EventSeatStatus[]) {
  const layout = generateVenueLayout(withInventoryRows(config, inventory));
  for (const seat of layout.seats)
    seat.eyePosition[1] = seat.position[1] + 1.07;
  for (const entry of inventory ?? []) {
    const seat = layout.seatsById.get(entry.seatId);
    if (!seat) continue;
    if (isAdditionalSeat(entry)) seat.rowLabel = entry.rowLabel;
    const id = entry.seatClass.toLowerCase();
    const known = config.seatingClasses.find((cls) => cls.id === id);
    seat.classLabel = known?.label ?? (id === 'vip' ? 'VIP' : entry.seatClass);
    if (known) {
      seat.classId = known.id;
      seat.seatStyle = known.style;
    } else if (id === 'vip') {
      seat.classId = 'vip';
      seat.seatStyle = 'recliner';
    }
  }
  return layout;
}
const pitch = 1.25,
  aisleWidth = 1.28;
function arrangeBands(blocks: SeatingBlockConfig[], spacing: number) {
  const bands: { blocks: SeatingBlockConfig[]; span: number; rows: number }[] =
    [];
  for (const block of blocks) {
    const w = block.seatsPerRow * spacing;
    let band = bands.at(-1);
    if (!band || band.span + aisleWidth + w > 70) {
      band = { blocks: [], span: 0, rows: 0 };
      bands.push(band);
    }
    band.span += w + (band.blocks.length ? aisleWidth : 0);
    band.rows = Math.max(band.rows, block.rowLabels.length);
    band.blocks.push(block);
  }
  return bands;
}
export function createCinemaLayout(
  base: VenueConfig,
  stored: Record<string, unknown> | null | undefined,
  inventory?: EventSeatStatus[],
) {
  let geometry = base;
  if (stored?.venueConfig && validateVenueConfig(stored.venueConfig).success) {
    if (
      (base.venueType === 'concert' || base.venueType === 'conference') &&
      base.focalGeometry.kind !== 'curved-screen'
    ) {
      // Re-seat older stage configurations using their persisted row and seat identifiers.
      const template = auditoriumTemplate(base.venueType, base.name);
      geometry = arrangeCinemaBanks(
        { ...template, seatingClasses: base.seatingClasses },
        base.blocks,
      );
    }
    const supplied = furnish(geometry, inventory);
    if (
      !inventory?.length ||
      (supplied.seats.length === inventory.length &&
        inventory.every((s) => supplied.seatsById.has(s.seatId)))
    )
      return supplied;
    // Older or independently written visual JSON can disagree with materialized seat IDs.
    geometry = resolveVenueConfigForEvent({
      category: 'cinema',
      venue: base.name,
      venueLayout: { ...stored, venueConfig: undefined },
    });
  }
  const demonstration = !Array.isArray(stored?.blocks) || !stored.blocks.length;
  const source =
    demonstration &&
    ['cinema', 'concert', 'conference'].includes(base.venueType)
      ? geometry.blocks.map((block, i) => ({
          ...block,
          seatsPerRow: i === 1 ? 10 : 4,
          seatNumberStart: [1, 5, 15][i] ?? 1,
        }))
      : geometry.blocks;
  return furnish(arrangeCinemaBanks(geometry, source), inventory);
}

export function arrangeCinemaBanks(
  geometry: VenueConfig,
  source: SeatingBlockConfig[],
): VenueConfig {
  const spacing = Math.max(
    0.91,
    ...geometry.seatingClasses.map((c) => c.seatWidth + 0.1),
  );
  const bands = arrangeBands(source, spacing);
  const rows = Math.max(
    1,
    bands.reduce((sum, band) => sum + band.rows, 0),
  );
  const width = Math.max(15.8, ...bands.map((band) => band.span + 3.15));
  const depth = Math.max(23, rows * pitch + 12);
  const front = -depth / 2 + 8.5;
  const aisles: AisleConfig[] = [],
    blocks: SeatingBlockConfig[] = [];
  let firstRow = 0;
  for (const band of bands) {
    let edge = -band.span / 2;
    for (const [i, block] of band.blocks.entries()) {
      const bankWidth = block.seatsPerRow * spacing,
        y = 0.26 + firstRow * 0.32,
        z = front + firstRow * pitch;
      blocks.push({
        ...block,
        origin: [edge + bankWidth / 2, y, z],
        rotationY: 0,
        rowSpacing: pitch,
        seatSpacing: spacing,
        elevationStep: 0.32,
        curveFactor: 0,
      });
      edge += bankWidth;
      if (i < band.blocks.length - 1) {
        const x = edge + aisleWidth / 2;
        aisles.push({
          id: 'aisle-' + block.id,
          start: [x, y, z],
          end: [x, y + (band.rows - 1) * 0.32, z + (band.rows - 1) * pitch],
          width: aisleWidth,
          illuminated: true,
        });
        edge += aisleWidth;
      }
    }
    firstRow += band.rows;
  }
  const screenWidth = width * 0.795;
  const screenHeight = Math.min(screenWidth / 2.48, 9);
  const screenY = 1.25 + screenHeight * 0.5;
  const eyeY = 0.26 + (rows - 1) * 0.32 + 5.75,
    back = front + (rows - 1) * pitch;
  return {
    ...geometry,
    blocks,
    aisles,
    dimensions: {
      width,
      depth: Math.max(depth, (back + 5.35) * 2 + 1.6),
      height: Math.max(screenHeight + 3, eyeY + 1.1),
    },
    focalGeometry: {
      ...geometry.focalGeometry,
      position: [0, screenY, -depth / 2 + 1.05],
      width: screenWidth,
      height: screenHeight,
      curvature: 0.19,
    },
    cameras: {
      ...geometry.cameras,
      overview: {
        position: [0.48, eyeY, back + 5.35],
        target: [0, screenY * 0.63, front - 0.8],
        fov: 52,
      },
    },
  };
}
