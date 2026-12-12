import type { EventSeatStatus } from '@evenity/contracts';
import {
  generateVenueLayout,
  type SeatingBlockConfig,
  type VenueConfig,
} from './venue-engine.ts';

export function isAdditionalSeat(seat: EventSeatStatus) {
  return (
    seat.blockId === 'overflow' &&
    seat.rowLabel === 'EXT' &&
    seat.seatId === 'EXT-' + seat.seatNumber
  );
}

// Add-seats inventory has stable numbers but no authored coordinates. Place it in
// rear rows using the same geometry in the editor, checkout and ticket viewer.
export function withInventoryRows(
  config: VenueConfig,
  inventory?: readonly EventSeatStatus[],
): VenueConfig {
  const extra = inventory?.filter(isAdditionalSeat);
  if (!extra?.length) return config;
  const layout = generateVenueLayout(config);
  const missing = extra
    .filter((s) => !layout.seatsById.has(s.seatId))
    .sort((a, b) => a.seatNumber - b.seatNumber);
  if (!missing.length) return config;
  const seatClass =
    config.seatingClasses.find((c) => c.id === 'classic') ??
    config.seatingClasses[0]!;
  const pitch = Math.max(0.91, seatClass.seatWidth + 0.12);
  const columns = Math.min(
    60,
    Math.max(
      Math.ceil(missing.length / 32),
      Math.floor((Math.max(18, config.dimensions.width) - 3) / pitch),
    ),
  );
  const width = Math.max(config.dimensions.width, columns * pitch + 3);
  const back = Math.max(0, ...layout.seats.map((s) => s.position[2])) + 1.5;
  const elevation =
    Math.max(0.25, ...layout.seats.map((s) => s.position[1])) + 0.32;
  const rows: SeatingBlockConfig[] = [];
  for (const [index, seat] of missing.entries()) {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const rowLength = Math.min(columns, missing.length - row * columns);
    const last = rows.at(-1);
    if (
      last &&
      column > 0 &&
      last.seatNumberStart! + last.seatsPerRow === seat.seatNumber
    ) {
      last.seatsPerRow++;
      last.origin[0] += pitch / 2;
    } else {
      rows.push({
        id: 'inventory-' + seat.seatNumber,
        label: 'Additional seating',
        level: 'riser',
        rowLabels: ['EXT-'],
        seatNumberStart: seat.seatNumber,
        seatsPerRow: 1,
        origin: [
          (column - (rowLength - 1) / 2) * pitch,
          elevation + row * 0.32,
          back + row * 1.25,
        ],
        seatSpacing: pitch,
        rowSpacing: 1.25,
        elevationStep: 0.32,
        defaultClass: seatClass.id,
      });
    }
  }
  const rear = rows.at(-1)!.origin;
  return {
    ...config,
    blocks: [...config.blocks, ...rows],
    dimensions: {
      width,
      depth: Math.max(config.dimensions.depth, (rear[2] + 6.2) * 2),
      height: Math.max(config.dimensions.height, rear[1] + 6.5),
    },
    cameras: {
      ...config.cameras,
      overview: {
        ...config.cameras.overview,
        position: [
          0,
          Math.max(config.cameras.overview.position[1], rear[1] + 5),
          Math.max(config.cameras.overview.position[2], rear[2] + 5),
        ],
      },
    },
  };
}
