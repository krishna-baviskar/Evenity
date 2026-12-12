import type {
  BookingMode,
  EventDetails,
  EventSeatMapResponse,
  EventVenueConfigurationInput,
} from '@evenity/contracts';
import {
  arrangeCinemaBanks,
  createCinemaLayout,
} from '../spatial/cinema/cinema-layout.ts';
import {
  isAdditionalSeat,
  withInventoryRows,
} from '../spatial/inventory-layout.ts';
import {
  generateVenueLayout,
  type SeatingClassId,
  type VenueConfig,
  type VenueType,
} from '../spatial/venue-engine.ts';
import {
  inferVenueTypeFromCategory,
  resolveVenueConfigForEvent,
  resolveVenueTemplate,
} from '../spatial/venue-resolver.ts';

export interface BlockEdits {
  rows?: string;
  seats?: string;
  seatClass?: SeatingClassId;
}
export interface VenueEdits {
  type?: VenueType;
  mode?: BookingMode;
  width?: string;
  depth?: string;
  screen?: string;
  seatWidths?: Partial<Record<SeatingClassId, string>>;
  blocks?: Record<string, BlockEdits>;
}

export function editorVenueBase(
  event: EventDetails | undefined,
  map: EventSeatMapResponse | undefined,
  category: string,
  type?: VenueType,
) {
  const saved = event && map?.eventId === event.id ? map : undefined;
  const additionalSeats = saved?.seats?.filter(isAdditionalSeat) ?? [];
  const original = resolveVenueConfigForEvent({
    category: event?.category ?? category,
    venue: event?.venue ?? '',
    venueLayout: saved?.venueLayout,
  });
  if (event && (!type || type === original.venueType)) {
    const config =
      original.venueType === 'cinema' || original.venueType === 'theatre'
        ? createCinemaLayout(
            original,
            saved?.venueLayout,
            saved?.seats?.filter((s) => !isAdditionalSeat(s)),
          ).config
        : original;
    return {
      config,
      additionalSeats,
      linkedBanks: false,
      mode: saved?.bookingMode ?? ('GENERAL_ADMISSION' as BookingMode),
    };
  }
  const venueType = type ?? inferVenueTypeFromCategory(category);
  const template = resolveVenueTemplate(venueType);
  if (venueType !== 'cinema' && venueType !== 'theatre')
    return {
      config: template,
      additionalSeats,
      linkedBanks: false,
      mode: 'GENERAL_ADMISSION' as BookingMode,
    };
  const blocks = ['left', 'centre', 'right'].map((id, index) => ({
    id,
    label: ['Left section', 'Centre section', 'Right section'][index]!,
    level: 'riser' as const,
    idPrefix: ['L-', 'C-', 'R-'][index]!,
    rowLabels: ['A', 'B', 'C', 'D'],
    seatsPerRow: index === 1 ? 6 : 3,
    seatClass: 'prime',
  }));
  const stored = { venueType, blocks };
  const config = createCinemaLayout(
    resolveVenueConfigForEvent({
      category: venueType,
      venue: template.name,
      venueLayout: stored,
    }),
    stored,
  ).config;
  return {
    config,
    additionalSeats,
    linkedBanks: true,
    mode: 'GENERAL_ADMISSION' as BookingMode,
  };
}

export function makeVenueDraft(
  base: ReturnType<typeof editorVenueBase>,
  edits: VenueEdits,
) {
  const { config: original, linkedBanks } = base;
  let error = '';
  function number(
    input: string | undefined,
    previous: number,
    min: number,
    max: number,
    label: string,
    integer = false,
  ) {
    if (input === undefined) return previous;
    const n = Number(input);
    if (
      input.trim() &&
      Number.isFinite(n) &&
      n >= min &&
      n <= max &&
      (!integer || Number.isInteger(n))
    )
      return n;
    error ||= `Enter ${label} from ${min} to ${max}.`;
    return previous;
  }
  const mode = edits.mode ?? base.mode;
  const seatingClasses = original.seatingClasses.map((c) => ({
    ...c,
    seatWidth: number(
      edits.seatWidths?.[c.id],
      c.seatWidth,
      0.35,
      2.5,
      'a seat width',
    ),
  }));
  const blocks = original.blocks.map((block) => {
    const change = edits.blocks?.[linkedBanks ? 'centre' : block.id];
    if (!change) return block;
    const rowLabels =
      change.rows === undefined
        ? block.rowLabels
        : change.rows.split(',').map((row) => row.trim());
    const validRows =
      rowLabels.length <= 32 &&
      new Set(rowLabels).size === rowLabels.length &&
      rowLabels.every((row) => /^[A-Z0-9][A-Z0-9_-]{0,15}$/i.test(row));
    if (!validRows)
      error ||= 'Enter up to 32 distinct row labels separated by commas.';
    let seatsPerRow = number(
      change.seats,
      block.seatsPerRow,
      1,
      60,
      'a whole seat count',
      true,
    );
    if (linkedBanks && change.seats !== undefined && block.id !== 'centre')
      seatsPerRow = Math.max(2, Math.floor(seatsPerRow / 2));
    const updated = {
      ...block,
      rowLabels: validRows ? rowLabels : block.rowLabels,
      seatsPerRow,
    };
    if (change.seatClass && change.seatClass !== block.defaultClass) {
      updated.defaultClass = change.seatClass;
      delete updated.classByRow;
    }
    return updated;
  });
  const additionalSeats =
    mode === 'ASSIGNED_SEATING' ? base.additionalSeats : [];
  const seatCount = blocks.reduce(
    (n, b) => n + b.seatsPerRow * b.rowLabels.length,
    additionalSeats.length,
  );
  if (mode === 'ASSIGNED_SEATING' && (seatCount < 1 || seatCount > 2000))
    error ||= 'Assigned seating needs between 1 and 2,000 seats.';
  let room = { ...original, seatingClasses, blocks };
  const hall = room.venueType === 'cinema' || room.venueType === 'theatre';
  const resizeBanks =
    blocks.some(
      (b, i) =>
        b.seatsPerRow !== original.blocks[i]!.seatsPerRow ||
        b.rowLabels.length !== original.blocks[i]!.rowLabels.length,
    ) ||
    seatingClasses.some(
      (c, i) => c.seatWidth !== original.seatingClasses[i]!.seatWidth,
    );
  if (hall && resizeBanks) {
    const arranged = arrangeCinemaBanks(room, blocks);
    room = {
      ...arranged,
      dimensions: {
        width: Math.max(original.dimensions.width, arranged.dimensions.width),
        depth: Math.max(original.dimensions.depth, arranged.dimensions.depth),
        height: Math.max(
          original.dimensions.height,
          arranged.dimensions.height,
        ),
      },
    };
  }
  const width = number(
    edits.width,
    room.dimensions.width,
    1,
    400,
    'a venue width',
  );
  const depth = number(
    edits.depth,
    room.dimensions.depth,
    1,
    400,
    'a venue depth',
  );
  const offset = number(
    edits.screen,
    room.focalGeometry.position[2],
    -depth / 2,
    depth / 2,
    'a screen or stage position',
  );
  const config: VenueConfig = {
    ...room,
    dimensions: { ...room.dimensions, width, depth },
    focalGeometry: {
      ...room.focalGeometry,
      position: [
        room.focalGeometry.position[0],
        room.focalGeometry.position[1],
        offset,
      ],
    },
  };
  const payload: EventVenueConfigurationInput = {
    bookingMode: mode,
    venueType: config.venueType,
    blocks: blocks.map((b) => ({
      id: b.id,
      label: b.label,
      rowLabels: b.rowLabels,
      seatsPerRow: b.seatsPerRow,
      seatClass: b.defaultClass,
      ...(b.idPrefix !== undefined && { idPrefix: b.idPrefix }),
      ...(b.seatNumberStart !== undefined && {
        seatNumberStart: b.seatNumberStart,
      }),
    })),
    venueConfig: config as unknown as Record<string, unknown>,
  };
  const fits =
    config.dimensions.width <= 400 &&
    config.dimensions.depth <= 400 &&
    config.dimensions.height <= 150;
  if (!fits) error ||= 'Reduce the row count or seats per row to fit the room.';
  const canPreview =
    fits && (mode === 'GENERAL_ADMISSION' || seatCount <= 2000);
  const display = withInventoryRows(
    canPreview ? config : original,
    additionalSeats,
  );
  const layout = generateVenueLayout(display);
  if (
    hall &&
    (edits.width !== undefined ||
      edits.depth !== undefined ||
      edits.screen !== undefined)
  ) {
    const outside = layout.seats.some(
      (s) =>
        Math.abs(s.position[0]) + s.seatWidth / 2 > width / 2 ||
        Math.abs(s.position[2]) + 0.4 > display.dimensions.depth / 2 ||
        s.position[2] <= offset,
    );
    if (
      outside ||
      Math.abs(offset) > depth / 2 ||
      config.focalGeometry.width > width
    )
      error ||=
        'Increase the room dimensions or move the screen in front of the seating.';
  }
  if (layout.seats.length !== seatCount && fits && seatCount <= 2000)
    error ||=
      'A section uses a seat number already in the additional inventory.';
  if (layout.seats.length !== layout.seatsById.size)
    error ||=
      'Seat numbers overlap between sections. Use distinct rows in each section.';
  return { layout, payload, seatCount, error, config };
}
