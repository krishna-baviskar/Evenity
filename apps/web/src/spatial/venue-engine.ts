import { z } from 'zod';

export type Vec3 = [number, number, number];

export type VenueType =
  'cinema' | 'concert' | 'theatre' | 'sports' | 'conference' | 'festival';

export type SeatingClassId =
  'classic' | 'prime' | 'vip' | 'recliner' | 'standing';

export type SeatStyle = 'standard' | 'prime' | 'recliner' | 'box' | 'standing';

export type HeatmapMode = 'class' | 'quality' | 'availability';

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov?: number;
}

export interface SecondaryStageConfig {
  id: string;
  name: string;
  position: Vec3;
  width: number;
  depth: number;
  accentHex: string;
}

export interface FocalGeometryConfig {
  kind:
    | 'curved-screen'
    | 'arena-stage'
    | 'proscenium-stage'
    | 'stadium-field'
    | 'keynote-stage'
    | 'festival-grounds';
  position: Vec3;
  width: number;
  height: number;
  depth: number;
  curvature?: number;
  hasRunningTrack?: boolean;
  secondaryStages?: SecondaryStageConfig[];
}

export interface SeatingClassConfig {
  id: SeatingClassId;
  label: string;
  style: SeatStyle;
  priceMultiplier: number;
  seatWidth: number;
  accentHex: string;
}

export interface SeatingBlockConfig {
  id: string;
  label: string;
  level:
    | 'floor'
    | 'orchestra'
    | 'riser'
    | 'mezzanine'
    | 'balcony'
    | 'box'
    | 'grandstand';
  rowLabels: string[];
  seatsPerRow: number;
  seatNumberStart?: number;
  idPrefix?: string;
  origin: Vec3;
  rotationY?: number;
  rowSpacing: number;
  seatSpacing: number;
  elevationStep: number;
  curveFactor?: number;
  classByRow?: Record<string, SeatingClassId>;
  defaultClass: SeatingClassId;
}

export interface AisleConfig {
  id: string;
  start: Vec3;
  end: Vec3;
  width: number;
  illuminated: boolean;
}

export interface BalconyConfig {
  id: string;
  label: string;
  position: Vec3;
  width: number;
  depth: number;
  overhangZ?: number;
  soffitHeight?: number;
}

export interface GeneralAdmissionZoneConfig {
  id: string;
  label: string;
  classId: SeatingClassId;
  position: Vec3;
  width: number;
  depth: number;
  elevation: number;
  capacityShare: number;
  previewEye: Vec3;
  lookAt?: Vec3;
}

export interface VenueConfig {
  venueType: VenueType;
  name: string;
  dimensions: {
    width: number;
    depth: number;
    height: number;
  };
  focalGeometry: FocalGeometryConfig;
  seatingClasses: SeatingClassConfig[];
  blocks: SeatingBlockConfig[];
  aisles: AisleConfig[];
  balconies: BalconyConfig[];
  generalAdmissionZones: GeneralAdmissionZoneConfig[];
  cameras: {
    overview: CameraPose;
    sections: Record<string, CameraPose>;
    postBookingEntrance: CameraPose;
  };
  lighting: {
    ambientIntensity: number;
    keyColor: string;
    accentColor: string;
    wallBars: number;
    spotlightCount: number;
    allowDynamicShow: boolean;
  };
  accessibilityPaths: Array<{
    id: string;
    label: string;
    waypoints: Vec3[];
  }>;
  materials: {
    shellHex: string;
    floorHex: string;
    floorRoughness: number;
    trimHex: string;
  };
}

export interface GeneratedSeat {
  id: string;
  blockId: string;
  blockLabel: string;
  level: SeatingBlockConfig['level'];
  rowLabel: string;
  rowIndex: number;
  seatNumber: number;
  seatIndexInBlock: number;
  classId: SeatingClassId;
  classLabel: string;
  seatStyle: SeatStyle;
  priceMultiplier: number;
  seatWidth: number;
  accentHex: string;
  position: Vec3;
  headrestPosition: Vec3;
  eyePosition: Vec3;
  lookAt: Vec3;
  rotationY: number;
}

export interface GeneratedRiser {
  id: string;
  blockId: string;
  rowLabel: string;
  position: Vec3;
  width: number;
  height: number;
  depth: number;
  rotationY: number;
}

export interface GeneratedZone extends GeneralAdmissionZoneConfig {
  accentHex: string;
  classLabel: string;
  resolvedLookAt: Vec3;
}

export interface GeneratedVenueLayout {
  config: VenueConfig;
  seats: GeneratedSeat[];
  seatsById: Map<string, GeneratedSeat>;
  risers: GeneratedRiser[];
  zones: GeneratedZone[];
}

const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

const cameraPoseSchema = z.object({
  position: vec3Schema,
  target: vec3Schema,
  fov: z.number().min(20).max(110).optional(),
});

const seatingClassIdSchema = z.enum([
  'classic',
  'prime',
  'vip',
  'recliner',
  'standing',
]);

export const venueConfigSchema = z
  .object({
    venueType: z.enum([
      'cinema',
      'concert',
      'theatre',
      'sports',
      'conference',
      'festival',
    ]),
    name: z.string().trim().min(1),
    dimensions: z.object({
      width: z.number().positive().max(400),
      depth: z.number().positive().max(400),
      height: z.number().positive().max(150),
    }),
    focalGeometry: z.object({
      kind: z.enum([
        'curved-screen',
        'arena-stage',
        'proscenium-stage',
        'stadium-field',
        'keynote-stage',
        'festival-grounds',
      ]),
      position: vec3Schema,
      width: z.number().positive(),
      height: z.number().nonnegative(),
      depth: z.number().positive(),
      curvature: z.number().min(0).max(1).optional(),
      hasRunningTrack: z.boolean().optional(),
      secondaryStages: z
        .array(
          z.object({
            id: z.string().min(1),
            name: z.string().min(1),
            position: vec3Schema,
            width: z.number().positive(),
            depth: z.number().positive(),
            accentHex: z.string().min(4),
          }),
        )
        .optional(),
    }),
    seatingClasses: z
      .array(
        z.object({
          id: seatingClassIdSchema,
          label: z.string().min(1),
          style: z.enum(['standard', 'prime', 'recliner', 'box', 'standing']),
          priceMultiplier: z.number().positive(),
          seatWidth: z.number().positive().max(2.5),
          accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        }),
      )
      .min(1),
    blocks: z.array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        level: z.enum([
          'floor',
          'orchestra',
          'riser',
          'mezzanine',
          'balcony',
          'box',
          'grandstand',
        ]),
        rowLabels: z.array(z.string().min(1)).min(1),
        seatsPerRow: z.number().int().min(1).max(80),
        seatNumberStart: z.number().int().min(1).optional(),
        idPrefix: z.string().optional(),
        origin: vec3Schema,
        rotationY: z.number().optional(),
        rowSpacing: z.number().positive(),
        seatSpacing: z.number().positive(),
        elevationStep: z.number().nonnegative(),
        curveFactor: z.number().min(0).max(0.5).optional(),
        classByRow: z.record(z.string(), seatingClassIdSchema).optional(),
        defaultClass: seatingClassIdSchema,
      }),
    ),
    aisles: z.array(
      z.object({
        id: z.string().min(1),
        start: vec3Schema,
        end: vec3Schema,
        width: z.number().positive(),
        illuminated: z.boolean(),
      }),
    ),
    balconies: z.array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        position: vec3Schema,
        width: z.number().positive(),
        depth: z.number().positive(),
        overhangZ: z.number().optional(),
        soffitHeight: z.number().optional(),
      }),
    ),
    generalAdmissionZones: z.array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        classId: seatingClassIdSchema,
        position: vec3Schema,
        width: z.number().positive(),
        depth: z.number().positive(),
        elevation: z.number().nonnegative(),
        capacityShare: z.number().positive(),
        previewEye: vec3Schema,
        lookAt: vec3Schema.optional(),
      }),
    ),
    cameras: z.object({
      overview: cameraPoseSchema,
      sections: z.record(z.string(), cameraPoseSchema),
      postBookingEntrance: cameraPoseSchema,
    }),
    lighting: z.object({
      ambientIntensity: z.number().nonnegative(),
      keyColor: z.string().min(4),
      accentColor: z.string().min(4),
      wallBars: z.number().int().min(0).max(40),
      spotlightCount: z.number().int().min(0).max(32),
      allowDynamicShow: z.boolean(),
    }),
    accessibilityPaths: z.array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        waypoints: z.array(vec3Schema).min(2),
      }),
    ),
    materials: z.object({
      shellHex: z.string().min(4),
      floorHex: z.string().min(4),
      floorRoughness: z.number().min(0).max(1),
      trimHex: z.string().min(4),
    }),
  })
  .superRefine((config, ctx) => {
    if (
      config.blocks.length === 0 &&
      config.generalAdmissionZones.length === 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['blocks'],
        message:
          'Venue must define at least one seating block or general admission zone.',
      });
    }
    const definedClasses = new Set(
      config.seatingClasses.map((item) => item.id),
    );
    for (const block of config.blocks) {
      if (!definedClasses.has(block.defaultClass)) {
        ctx.addIssue({
          code: 'custom',
          path: ['blocks'],
          message: `Unknown default seating class ${block.defaultClass}.`,
        });
      }
      if (block.classByRow) {
        for (const cls of Object.values(block.classByRow)) {
          if (!definedClasses.has(cls)) {
            ctx.addIssue({
              code: 'custom',
              path: ['blocks'],
              message: `Unknown row seating class ${cls}.`,
            });
          }
        }
      }
    }
    for (const zone of config.generalAdmissionZones) {
      if (!definedClasses.has(zone.classId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['generalAdmissionZones'],
          message: `Unknown zone seating class ${zone.classId}.`,
        });
      }
    }
  });

export function validateVenueConfig(config: unknown) {
  return venueConfigSchema.safeParse(config);
}

const CINEMA_ROWS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
];

const CINEMA_ROW_CLASSES: Record<string, SeatingClassId> = {
  A: 'classic',
  B: 'classic',
  C: 'classic',
  D: 'classic',
  E: 'prime',
  F: 'prime',
  G: 'prime',
  H: 'prime',
  I: 'prime',
  J: 'recliner',
  K: 'recliner',
  L: 'recliner',
};

export const CINEMA_VENUE_CONFIG: VenueConfig = {
  venueType: 'cinema',
  name: 'Evenity Obsidian IMAX Hall',
  dimensions: {
    width: 24,
    depth: 34,
    height: 13.5,
  },
  focalGeometry: {
    kind: 'curved-screen',
    position: [0, 4.7, -13.4],
    width: 19.2,
    height: 8.2,
    depth: 0.45,
    curvature: 0.22,
  },
  seatingClasses: [
    {
      id: 'classic',
      label: 'Classic',
      style: 'standard',
      priceMultiplier: 1,
      seatWidth: 0.56,
      accentHex: '#C6A6FF',
    },
    {
      id: 'prime',
      label: 'Prime',
      style: 'prime',
      priceMultiplier: 1.25,
      seatWidth: 0.62,
      accentHex: '#22D3EE',
    },
    {
      id: 'recliner',
      label: 'Recliner',
      style: 'recliner',
      priceMultiplier: 1.6,
      seatWidth: 0.8,
      accentHex: '#F59E0B',
    },
  ],
  blocks: [
    {
      id: 'left',
      label: 'Left Wing',
      level: 'riser',
      rowLabels: CINEMA_ROWS,
      seatsPerRow: 4,
      seatNumberStart: 1,
      origin: [-6.45, 0.35, -5.8],
      rotationY: 0.11,
      rowSpacing: 1.38,
      seatSpacing: 0.94,
      elevationStep: 0.42,
      curveFactor: 0.015,
      classByRow: CINEMA_ROW_CLASSES,
      defaultClass: 'classic',
    },
    {
      id: 'centre',
      label: 'Centre Orchestra',
      level: 'riser',
      rowLabels: CINEMA_ROWS,
      seatsPerRow: 8,
      seatNumberStart: 5,
      origin: [0, 0.35, -5.5],
      rotationY: 0,
      rowSpacing: 1.38,
      seatSpacing: 0.96,
      elevationStep: 0.42,
      curveFactor: 0.018,
      classByRow: CINEMA_ROW_CLASSES,
      defaultClass: 'prime',
    },
    {
      id: 'right',
      label: 'Right Wing',
      level: 'riser',
      rowLabels: CINEMA_ROWS,
      seatsPerRow: 4,
      seatNumberStart: 13,
      origin: [6.45, 0.35, -5.8],
      rotationY: -0.11,
      rowSpacing: 1.38,
      seatSpacing: 0.94,
      elevationStep: 0.42,
      curveFactor: 0.015,
      classByRow: CINEMA_ROW_CLASSES,
      defaultClass: 'classic',
    },
  ],
  aisles: [
    {
      id: 'aisle-left',
      start: [-4.15, 0.35, -6.1],
      end: [-4.15, 5.05, 9.9],
      width: 1.1,
      illuminated: true,
    },
    {
      id: 'aisle-right',
      start: [4.15, 0.35, -6.1],
      end: [4.15, 5.05, 9.9],
      width: 1.1,
      illuminated: true,
    },
  ],
  balconies: [],
  generalAdmissionZones: [],
  cameras: {
    overview: {
      position: [0, 10.8, 15.6],
      target: [0, 3.5, -5.8],
      fov: 48,
    },
    sections: {
      left: {
        position: [-7.2, 6.2, 8.8],
        target: [-1.5, 4.2, -11.5],
        fov: 50,
      },
      centre: {
        position: [0, 6.4, 8.5],
        target: [0, 4.4, -12.4],
        fov: 50,
      },
      right: {
        position: [7.2, 6.2, 8.8],
        target: [1.5, 4.2, -11.5],
        fov: 50,
      },
    },
    postBookingEntrance: {
      position: [-4.15, 2.2, 11.4],
      target: [0, 4.4, -12.4],
      fov: 52,
    },
  },
  lighting: {
    ambientIntensity: 0.34,
    keyColor: '#7C3AED',
    accentColor: '#22D3EE',
    wallBars: 10,
    spotlightCount: 4,
    allowDynamicShow: true,
  },
  accessibilityPaths: [
    {
      id: 'cinema-accessible-entry',
      label: 'Step-free front concourse to Row A accessible spaces',
      waypoints: [
        [-9.5, 0.35, -6.5],
        [-4.15, 0.35, -6.1],
        [0, 0.35, -5.5],
      ],
    },
  ],
  materials: {
    shellHex: '#090910',
    floorHex: '#10101A',
    floorRoughness: 0.24,
    trimHex: '#8E96A8',
  },
};

export function generateVenueLayout(config: VenueConfig): GeneratedVenueLayout {
  const parsed = validateVenueConfig(config);
  if (!parsed.success) {
    throw new Error('Invalid VenueConfig supplied to generateVenueLayout.');
  }

  const classMap = new Map(
    config.seatingClasses.map((seatingClass) => [
      seatingClass.id,
      seatingClass,
    ]),
  );

  const focalTarget: Vec3 = [
    config.focalGeometry.position[0],
    config.focalGeometry.position[1],
    config.focalGeometry.position[2],
  ];

  const seats: GeneratedSeat[] = [];
  const seatsById = new Map<string, GeneratedSeat>();
  const risers: GeneratedRiser[] = [];

  for (const block of config.blocks) {
    const rotY = block.rotationY ?? 0;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const numberStart = block.seatNumberStart ?? 1;
    const prefix = block.idPrefix ?? '';
    const curve = block.curveFactor ?? 0;

    block.rowLabels.forEach((rowLabel, rowIndex) => {
      const classId = block.classByRow?.[rowLabel] ?? block.defaultClass;
      const classInfo = classMap.get(classId);
      if (!classInfo) {
        throw new Error(`Missing seating class definition for ${classId}`);
      }

      const localRowZ = rowIndex * block.rowSpacing;
      const rowElevation = block.origin[1] + rowIndex * block.elevationStep;

      const riserCenterX = block.origin[0] + sinY * localRowZ;
      const riserCenterZ = block.origin[2] + cosY * localRowZ;
      const riserHeight = Math.max(0.18, block.elevationStep + 0.08);
      risers.push({
        id: `${block.id}-riser-${rowLabel}`,
        blockId: block.id,
        rowLabel,
        position: [
          round4(riserCenterX),
          round4(rowElevation - riserHeight * 0.5),
          round4(riserCenterZ + 0.05),
        ],
        width: round4(block.seatsPerRow * block.seatSpacing + 0.48),
        height: round4(riserHeight),
        depth: round4(block.rowSpacing * 0.94),
        rotationY: rotY,
      });

      const halfSpan = (block.seatsPerRow - 1) * 0.5;
      for (let i = 0; i < block.seatsPerRow; i += 1) {
        const centeredIndex = i - halfSpan;
        const localX = centeredIndex * block.seatSpacing;
        const archOffsetZ = curve > 0 ? -Math.pow(centeredIndex, 2) * curve : 0;
        const localZ = localRowZ + archOffsetZ;

        const worldX = block.origin[0] + localX * cosY + localZ * sinY;
        const worldZ = block.origin[2] - localX * sinY + localZ * cosY;
        const worldY = rowElevation;

        const seatNumber = numberStart + i;
        const id = `${prefix}${rowLabel}${seatNumber}`;

        const dx = focalTarget[0] - worldX;
        const dz = focalTarget[2] - worldZ;
        const distXZ = Math.hypot(dx, dz) || 1;
        const forwardX = dx / distXZ;
        const forwardZ = dz / distXZ;

        const seatRotationY = Math.atan2(dx, dz);
        const headrestHeight = classInfo.style === 'recliner' ? 0.82 : 0.76;
        // Eye sits naturally above seat base and slightly forward of backrest so zero clipping occurs
        const eyePosition: Vec3 = [
          round4(worldX + forwardX * 0.22),
          round4(worldY + 0.86),
          round4(worldZ + forwardZ * 0.22),
        ];
        const headrestPosition: Vec3 = [
          round4(worldX - forwardX * 0.16),
          round4(worldY + headrestHeight),
          round4(worldZ - forwardZ * 0.16),
        ];

        const generated: GeneratedSeat = {
          id,
          blockId: block.id,
          blockLabel: block.label,
          level: block.level,
          rowLabel,
          rowIndex,
          seatNumber,
          seatIndexInBlock: i,
          classId,
          classLabel: classInfo.label,
          seatStyle: classInfo.style,
          priceMultiplier: classInfo.priceMultiplier,
          seatWidth: classInfo.seatWidth,
          accentHex: classInfo.accentHex,
          position: [round4(worldX), round4(worldY), round4(worldZ)],
          headrestPosition,
          eyePosition,
          lookAt: focalTarget,
          rotationY: round4(seatRotationY),
        };
        seats.push(generated);
        seatsById.set(id, generated);
      }
    });
  }

  const zones: GeneratedZone[] = config.generalAdmissionZones.map((zone) => {
    const classInfo = classMap.get(zone.classId)!;
    return {
      ...zone,
      accentHex: classInfo.accentHex,
      classLabel: classInfo.label,
      resolvedLookAt: zone.lookAt ?? focalTarget,
    };
  });

  return {
    config,
    seats,
    seatsById,
    risers,
    zones,
  };
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface PreviewOccupancy {
  isPreviewData: true;
  unavailableIds: Set<string>;
}

export function createPreviewOccupancy(
  seats: readonly GeneratedSeat[],
  seedKey: string,
  targetOccupancyRatio = 0.22,
): PreviewOccupancy {
  const unavailableIds = new Set<string>();
  for (const seat of seats) {
    const score = (fnv1aHash(`${seedKey}:${seat.id}`) % 1000) / 1000;
    if (score < targetOccupancyRatio) {
      unavailableIds.add(seat.id);
    }
  }
  return {
    isPreviewData: true,
    unavailableIds,
  };
}

export interface SeatSelectionRules {
  maxSeats: number;
  unavailableIds: ReadonlySet<string>;
}

export function toggleSeatSelection(
  currentSelected: readonly string[],
  seat: Pick<GeneratedSeat, 'id'>,
  rules: SeatSelectionRules,
): string[] {
  if (rules.unavailableIds.has(seat.id) || rules.maxSeats <= 0) {
    return [...currentSelected];
  }
  if (currentSelected.includes(seat.id)) {
    return currentSelected.filter((id) => id !== seat.id);
  }
  if (rules.maxSeats === 1) {
    return [seat.id];
  }
  if (currentSelected.length >= rules.maxSeats) {
    return [...currentSelected];
  }
  return [...currentSelected, seat.id];
}
