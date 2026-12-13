import type { VenueConfiguration } from '../events/venue-seating.ts';

export function buildCinemaAssignedLayout(options?: {
  rows?: readonly string[];
  vipRecliner?: boolean;
}): VenueConfiguration {
  const rowLabels = [
    ...(options?.rows ?? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']),
  ];
  const vip = Boolean(options?.vipRecliner);
  return {
    bookingMode: 'ASSIGNED_SEATING',
    venueType: 'cinema',
    blocks: [
      {
        id: 'left',
        label: 'Left Wing',
        rowLabels,
        seatsPerRow: 4,
        seatNumberStart: 1,
        seatClass: vip ? 'prime' : 'classic',
      },
      {
        id: 'centre',
        label: 'Centre Orchestra',
        rowLabels,
        seatsPerRow: vip ? 7 : 8,
        seatNumberStart: 5,
        seatClass: vip ? 'recliner' : 'prime',
      },
      {
        id: 'right',
        label: 'Right Wing',
        rowLabels,
        seatsPerRow: 4,
        seatNumberStart: vip ? 12 : 13,
        seatClass: vip ? 'prime' : 'classic',
      },
    ],
  };
}

export function buildCinemaGeneralLayout(): VenueConfiguration {
  return {
    bookingMode: 'GENERAL_ADMISSION',
    venueType: 'cinema',
  };
}

export function buildTheatreAssignedLayout(
  venueDisplayName: string,
  compact = false,
): VenueConfiguration {
  const blocks = compact
    ? [
        {
          id: 'orchestra-left',
          label: 'Orchestra Left',
          rowLabels: ['A', 'B', 'C', 'D', 'E'],
          seatsPerRow: 3,
          idPrefix: 'OL-',
          seatClass: 'classic',
        },
        {
          id: 'orchestra-centre',
          label: 'Orchestra Centre',
          rowLabels: ['A', 'B', 'C', 'D', 'E', 'F'],
          seatsPerRow: 6,
          idPrefix: 'OC-',
          seatClass: 'prime',
        },
        {
          id: 'orchestra-right',
          label: 'Orchestra Right',
          rowLabels: ['A', 'B', 'C', 'D', 'E'],
          seatsPerRow: 3,
          idPrefix: 'OR-',
          seatClass: 'classic',
        },
        {
          id: 'mezzanine',
          label: 'Dress Circle Mezzanine',
          rowLabels: ['A', 'B', 'C'],
          seatsPerRow: 10,
          idPrefix: 'MZ-',
          seatClass: 'vip',
        },
      ]
    : [
        {
          id: 'orchestra-left',
          label: 'Orchestra Left',
          rowLabels: ['A', 'B', 'C', 'D', 'E', 'F'],
          seatsPerRow: 4,
          idPrefix: 'OL-',
          seatClass: 'classic',
        },
        {
          id: 'orchestra-centre',
          label: 'Orchestra Centre',
          rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
          seatsPerRow: 8,
          idPrefix: 'OC-',
          seatClass: 'prime',
        },
        {
          id: 'orchestra-right',
          label: 'Orchestra Right',
          rowLabels: ['A', 'B', 'C', 'D', 'E', 'F'],
          seatsPerRow: 4,
          idPrefix: 'OR-',
          seatClass: 'classic',
        },
        {
          id: 'mezzanine',
          label: 'Dress Circle Mezzanine',
          rowLabels: ['A', 'B', 'C'],
          seatsPerRow: 10,
          idPrefix: 'MZ-',
          seatClass: 'prime',
        },
        {
          id: 'grand-balcony',
          label: 'Upper Grand Balcony',
          rowLabels: ['A', 'B', 'C'],
          seatsPerRow: 10,
          idPrefix: 'GB-',
          seatClass: 'classic',
        },
        {
          id: 'box-west',
          label: 'Royal Box West',
          rowLabels: ['A', 'B'],
          seatsPerRow: 2,
          idPrefix: 'BW-',
          seatClass: 'vip',
        },
        {
          id: 'box-east',
          label: 'Royal Box East',
          rowLabels: ['A', 'B'],
          seatsPerRow: 2,
          idPrefix: 'BE-',
          seatClass: 'vip',
        },
      ];

  const configBlocks = blocks.map((b) => {
    if (b.id === 'orchestra-left') {
      return {
        id: b.id,
        label: b.label,
        level: 'orchestra',
        rowLabels: b.rowLabels,
        seatsPerRow: b.seatsPerRow,
        idPrefix: b.idPrefix,
        origin: [-6.1, 0.25, -5.8],
        rotationY: 0.14,
        rowSpacing: 1.24,
        seatSpacing: 0.9,
        elevationStep: 0.22,
        defaultClass: b.seatClass,
      };
    }
    if (b.id === 'orchestra-centre') {
      return {
        id: b.id,
        label: b.label,
        level: 'orchestra',
        rowLabels: b.rowLabels,
        seatsPerRow: b.seatsPerRow,
        idPrefix: b.idPrefix,
        origin: [0, 0.25, -5.5],
        rowSpacing: 1.24,
        seatSpacing: 0.92,
        elevationStep: 0.22,
        curveFactor: 0.02,
        defaultClass: b.seatClass,
      };
    }
    if (b.id === 'orchestra-right') {
      return {
        id: b.id,
        label: b.label,
        level: 'orchestra',
        rowLabels: b.rowLabels,
        seatsPerRow: b.seatsPerRow,
        idPrefix: b.idPrefix,
        origin: [6.1, 0.25, -5.8],
        rotationY: -0.14,
        rowSpacing: 1.24,
        seatSpacing: 0.9,
        elevationStep: 0.22,
        defaultClass: b.seatClass,
      };
    }
    if (b.id === 'mezzanine') {
      return {
        id: b.id,
        label: b.label,
        level: 'mezzanine',
        rowLabels: b.rowLabels,
        seatsPerRow: b.seatsPerRow,
        idPrefix: b.idPrefix,
        origin: [0, 4.8, 3.8],
        rowSpacing: 1.25,
        seatSpacing: 0.94,
        elevationStep: 0.45,
        curveFactor: 0.022,
        defaultClass: b.seatClass,
      };
    }
    if (b.id === 'grand-balcony') {
      return {
        id: b.id,
        label: b.label,
        level: 'balcony',
        rowLabels: b.rowLabels,
        seatsPerRow: b.seatsPerRow,
        idPrefix: b.idPrefix,
        origin: [0, 8.6, 7.8],
        rowSpacing: 1.25,
        seatSpacing: 0.94,
        elevationStep: 0.52,
        curveFactor: 0.02,
        defaultClass: b.seatClass,
      };
    }
    if (b.id === 'box-west') {
      return {
        id: b.id,
        label: b.label,
        level: 'box',
        rowLabels: b.rowLabels,
        seatsPerRow: b.seatsPerRow,
        idPrefix: b.idPrefix,
        origin: [-10.2, 4.6, -4.4],
        rotationY: 0.68,
        rowSpacing: 1.2,
        seatSpacing: 0.98,
        elevationStep: 0.36,
        defaultClass: b.seatClass,
      };
    }
    return {
      id: b.id,
      label: b.label,
      level: 'box',
      rowLabels: b.rowLabels,
      seatsPerRow: b.seatsPerRow,
      idPrefix: b.idPrefix,
      origin: [10.2, 4.6, -4.4],
      rotationY: -0.68,
      rowSpacing: 1.2,
      seatSpacing: 0.98,
      elevationStep: 0.36,
      defaultClass: b.seatClass,
    };
  });

  return {
    bookingMode: 'ASSIGNED_SEATING',
    venueType: 'theatre',
    blocks,
    venueConfig: {
      venueType: 'theatre',
      name: venueDisplayName,
      dimensions: { width: 28, depth: 34, height: 17 },
      focalGeometry: {
        kind: 'proscenium-stage',
        position: [0, 1.1, -12.4],
        width: 14.4,
        height: 7.2,
        depth: 5.6,
      },
      seatingClasses: [
        {
          id: 'classic',
          label: 'Rear Orchestra & Balcony',
          style: 'standard',
          priceMultiplier: 1,
          seatWidth: 0.56,
          accentHex: '#C6A6FF',
        },
        {
          id: 'prime',
          label: 'Front Orchestra & Mezzanine',
          style: 'prime',
          priceMultiplier: 1.3,
          seatWidth: 0.62,
          accentHex: '#22D3EE',
        },
        {
          id: 'vip',
          label: 'Grand Viewing Box',
          style: 'box',
          priceMultiplier: 1.75,
          seatWidth: 0.74,
          accentHex: '#F59E0B',
        },
      ],
      blocks: configBlocks,
      aisles: [
        {
          id: 'theatre-aisle-left',
          start: [-3.95, 0.25, -6.0],
          end: [-3.95, 2.1, 4.2],
          width: 1.0,
          illuminated: true,
        },
        {
          id: 'theatre-aisle-right',
          start: [3.95, 0.25, -6.0],
          end: [3.95, 2.1, 4.2],
          width: 1.0,
          illuminated: true,
        },
      ],
      balconies: compact
        ? [
            {
              id: 'theatre-mezzanine-slab',
              label: 'Mezzanine Deck',
              position: [0, 4.5, 5.1],
              width: 16.5,
              depth: 4.8,
              overhangZ: 2.1,
              soffitHeight: 3.15,
            },
          ]
        : [
            {
              id: 'theatre-mezzanine-slab',
              label: 'Mezzanine Deck',
              position: [0, 4.5, 5.1],
              width: 16.5,
              depth: 4.8,
              overhangZ: 2.1,
              soffitHeight: 3.15,
            },
            {
              id: 'theatre-balcony-slab',
              label: 'Grand Balcony Deck',
              position: [0, 8.3, 9.1],
              width: 17.5,
              depth: 4.8,
              overhangZ: 6.7,
              soffitHeight: 7.8,
            },
          ],
      generalAdmissionZones: [],
      cameras: {
        overview: {
          position: [0, 10.6, 15.2],
          target: [0, 3.2, -10.5],
          fov: 50,
        },
        sections: {
          'orchestra-centre': {
            position: [0, 3.6, 3.2],
            target: [0, 2.8, -11.8],
            fov: 48,
          },
          mezzanine: {
            position: [0, 6.8, 7.6],
            target: [0, 2.8, -11.8],
            fov: 48,
          },
        },
        postBookingEntrance: {
          position: [-3.95, 2.4, 10.8],
          target: [0, 3.0, -11.8],
          fov: 52,
        },
      },
      lighting: {
        ambientIntensity: 0.32,
        keyColor: '#F59E0B',
        accentColor: '#C6A6FF',
        wallBars: 8,
        spotlightCount: 4,
        allowDynamicShow: true,
      },
      accessibilityPaths: [
        {
          id: 'theatre-orchestra-access',
          label: 'Step-free orchestra promenade to front & mid orchestra bays',
          waypoints: [
            [-11, 0.25, 2],
            [-3.95, 0.25, -1.5],
            [0, 0.25, -5.5],
          ],
        },
      ],
      materials: {
        shellHex: '#100B14',
        floorHex: '#17111D',
        floorRoughness: 0.34,
        trimHex: '#B7955B',
      },
    },
  };
}

export function buildConcertAssignedLayout(): VenueConfiguration {
  return {
    bookingMode: 'ASSIGNED_SEATING',
    venueType: 'concert',
    blocks: [
      {
        id: 'lower-bowl',
        label: 'Lower Arena Bowl',
        rowLabels: ['A', 'B', 'C', 'D', 'E', 'F'],
        seatsPerRow: 10,
        idPrefix: 'LA-',
        seatClass: 'prime',
      },
      {
        id: 'vip-west',
        label: 'VIP Platform West',
        rowLabels: ['A', 'B'],
        seatsPerRow: 5,
        idPrefix: 'VW-',
        seatClass: 'vip',
      },
      {
        id: 'vip-east',
        label: 'VIP Platform East',
        rowLabels: ['A', 'B'],
        seatsPerRow: 5,
        idPrefix: 'VE-',
        seatClass: 'vip',
      },
      {
        id: 'upper-balcony',
        label: 'Arena Sky Balcony',
        rowLabels: ['A', 'B', 'C'],
        seatsPerRow: 12,
        idPrefix: 'UB-',
        seatClass: 'classic',
      },
    ],
  };
}

export function buildConcertGeneralLayout(): VenueConfiguration {
  return {
    bookingMode: 'GENERAL_ADMISSION',
    venueType: 'concert',
  };
}

export function buildConferenceAssignedLayout(): VenueConfiguration {
  return {
    bookingMode: 'ASSIGNED_SEATING',
    venueType: 'conference',
    blocks: [
      {
        id: 'west-wing',
        label: 'West Delegate Wing',
        rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
        seatsPerRow: 4,
        idPrefix: 'WW-',
        seatClass: 'classic',
      },
      {
        id: 'centre-west',
        label: 'Centre West Section',
        rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
        seatsPerRow: 6,
        idPrefix: 'CW-',
        seatClass: 'prime',
      },
      {
        id: 'centre-east',
        label: 'Centre East Section',
        rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
        seatsPerRow: 6,
        idPrefix: 'CE-',
        seatClass: 'prime',
      },
      {
        id: 'east-wing',
        label: 'East Delegate Wing',
        rowLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
        seatsPerRow: 4,
        idPrefix: 'EW-',
        seatClass: 'classic',
      },
    ],
  };
}

export function buildConferenceGeneralLayout(): VenueConfiguration {
  return {
    bookingMode: 'GENERAL_ADMISSION',
    venueType: 'conference',
  };
}
