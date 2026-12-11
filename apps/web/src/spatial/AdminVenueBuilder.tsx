import type {
  BookingMode,
  EventVenueConfigurationInput,
} from '@evenity/contracts';
import { useMemo, useState } from 'react';

import { configureEventVenue } from '../admin/api.ts';
import { useAccountApi } from '../auth/session.tsx';
import { ApiError } from '../lib/http.ts';
import { ErrorMessage, Notice } from '../ui/feedback.tsx';
import { resolveCameraTargetPose } from './camera-math.ts';
import {
  generateVenueLayout,
  type SeatingClassId,
  type VenueConfig,
  type VenueType,
} from './venue-engine.ts';
import { resolveVenueTemplate } from './venue-resolver.ts';
import { VenueStageSurface } from './VenueStageSurface.tsx';

const VENUE_TYPES: ReadonlyArray<{ id: VenueType; label: string }> = [
  { id: 'cinema', label: 'Cinema (Curved LED Hall)' },
  { id: 'concert', label: 'Concert Arena' },
  { id: 'theatre', label: 'Grand Proscenium Theatre' },
  { id: 'sports', label: 'Sports Stadium' },
  { id: 'conference', label: 'Keynote Conference Auditorium' },
  { id: 'festival', label: 'Open-Air Multi-Stage Festival' },
];

export function buildCustomVenueConfiguration(options: {
  venueType: VenueType;
  bookingMode: BookingMode;
  width: number;
  depth: number;
  focalOffsetZ: number;
  rowLabelsText: string;
  seatsPerRow: number;
  seatClass: SeatingClassId;
}): {
  previewConfig: VenueConfig;
  payload: EventVenueConfigurationInput;
  generatedSeats: number;
} {
  const base = resolveVenueTemplate(options.venueType);
  const parsedRows = options.rowLabelsText
    .split(',')
    .map((token) => token.trim().toUpperCase())
    .filter((token) => /^[A-Z0-9][A-Z0-9_-]{0,7}$/.test(token));
  const rowLabels = parsedRows.length > 0 ? parsedRows : ['A', 'B', 'C', 'D'];
  const clampedSeatsPerRow = Math.max(
    1,
    Math.min(24, Math.floor(options.seatsPerRow) || 8),
  );
  const width = Math.max(
    16,
    Math.min(160, options.width || base.dimensions.width),
  );
  const depth = Math.max(
    18,
    Math.min(160, options.depth || base.dimensions.depth),
  );

  const validClasses = new Set(base.seatingClasses.map((item) => item.id));
  const resolvedClass: SeatingClassId = validClasses.has(options.seatClass)
    ? options.seatClass
    : (base.seatingClasses[0]?.id ?? 'classic');

  const isStandingFestival =
    options.venueType === 'festival' &&
    options.bookingMode === 'GENERAL_ADMISSION';

  const customBlocks: VenueConfig['blocks'] = isStandingFestival
    ? []
    : [
        {
          id: 'left',
          label: 'Left Section',
          level: base.blocks[0]?.level ?? 'riser',
          rowLabels,
          seatsPerRow: Math.max(2, Math.floor(clampedSeatsPerRow * 0.5)),
          idPrefix: 'L-',
          origin: [-clampedSeatsPerRow * 0.65 - 2.2, 0.4, -3.8],
          rotationY: 0.1,
          rowSpacing: 1.32,
          seatSpacing: 0.94,
          elevationStep: 0.38,
          defaultClass: resolvedClass,
        },
        {
          id: 'centre',
          label: 'Centre Section',
          level: base.blocks[0]?.level ?? 'riser',
          rowLabels,
          seatsPerRow: clampedSeatsPerRow,
          idPrefix: 'C-',
          origin: [0, 0.4, -3.6],
          rotationY: 0,
          rowSpacing: 1.32,
          seatSpacing: 0.96,
          elevationStep: 0.38,
          curveFactor: 0.015,
          defaultClass: resolvedClass,
        },
        {
          id: 'right',
          label: 'Right Section',
          level: base.blocks[0]?.level ?? 'riser',
          rowLabels,
          seatsPerRow: Math.max(2, Math.floor(clampedSeatsPerRow * 0.5)),
          idPrefix: 'R-',
          origin: [clampedSeatsPerRow * 0.65 + 2.2, 0.4, -3.8],
          rotationY: -0.1,
          rowSpacing: 1.32,
          seatSpacing: 0.94,
          elevationStep: 0.38,
          defaultClass: resolvedClass,
        },
      ];

  const previewConfig: VenueConfig = {
    ...base,
    dimensions: {
      width,
      depth,
      height: base.dimensions.height,
    },
    focalGeometry: {
      ...base.focalGeometry,
      position: [
        base.focalGeometry.position[0],
        base.focalGeometry.position[1],
        options.focalOffsetZ,
      ],
    },
    blocks: customBlocks,
  };

  const generatedSeats = customBlocks.reduce(
    (sum, block) => sum + block.rowLabels.length * block.seatsPerRow,
    0,
  );

  const payload: EventVenueConfigurationInput = {
    bookingMode:
      options.venueType === 'festival'
        ? 'GENERAL_ADMISSION'
        : options.bookingMode,
    venueType: options.venueType,
    ...(customBlocks.length > 0
      ? {
          blocks: customBlocks.map((block) => ({
            id: block.id,
            label: block.label,
            rowLabels: block.rowLabels,
            seatsPerRow: block.seatsPerRow,
            seatClass: block.defaultClass,
            ...(block.idPrefix ? { idPrefix: block.idPrefix } : {}),
          })),
        }
      : {}),
    venueConfig: previewConfig as unknown as Record<string, unknown>,
  };

  return { previewConfig, payload, generatedSeats };
}

export function AdminVenueBuilder({
  existingEventId,
  initialCategory = 'cinema',
  onConfiguredCapacityChange,
  onPendingPayloadChange,
}: {
  existingEventId?: string | undefined;
  initialCategory?: string | undefined;
  onConfiguredCapacityChange?: ((seats: number) => void) | undefined;
  onPendingPayloadChange?:
    ((payload: EventVenueConfigurationInput | undefined) => void) | undefined;
}) {
  const api = useAccountApi();
  const [open, setOpen] = useState(false);
  const [venueType, setVenueType] = useState<VenueType>(() => {
    const normalized = initialCategory.toLowerCase();
    if (
      normalized === 'concert' ||
      normalized === 'theatre' ||
      normalized === 'sports' ||
      normalized === 'conference' ||
      normalized === 'festival'
    ) {
      return normalized;
    }
    return 'cinema';
  });
  const [bookingMode, setBookingMode] =
    useState<BookingMode>('GENERAL_ADMISSION');
  const [width, setWidth] = useState('28');
  const [depth, setDepth] = useState('34');
  const [focalOffsetZ, setFocalOffsetZ] = useState('-12.5');
  const [rowLabelsText, setRowLabelsText] = useState('A, B, C, D');
  const [seatsPerRow, setSeatsPerRow] = useState('6');
  const [seatClass, setSeatClass] = useState<SeatingClassId>('prime');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const built = useMemo(
    () =>
      buildCustomVenueConfiguration({
        venueType,
        bookingMode,
        width: Number(width),
        depth: Number(depth),
        focalOffsetZ: Number(focalOffsetZ) || -12.5,
        rowLabelsText,
        seatsPerRow: Number(seatsPerRow),
        seatClass,
      }),
    [
      bookingMode,
      depth,
      focalOffsetZ,
      rowLabelsText,
      seatClass,
      seatsPerRow,
      venueType,
      width,
    ],
  );

  const previewLayout = useMemo(
    () => generateVenueLayout(built.previewConfig),
    [built.previewConfig],
  );
  const overviewPose = useMemo(
    () => resolveCameraTargetPose(previewLayout, { mode: 'overview' }),
    [previewLayout],
  );

  function syncDraft(nextOpen: boolean, nextBuilt = built) {
    if (!nextOpen) {
      onPendingPayloadChange?.(undefined);
      return;
    }
    onPendingPayloadChange?.(nextBuilt.payload);
    if (nextBuilt.payload.bookingMode === 'ASSIGNED_SEATING') {
      onConfiguredCapacityChange?.(nextBuilt.generatedSeats);
    }
  }

  async function saveExistingVenue() {
    if (!existingEventId || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await api.call((token) =>
        configureEventVenue(token, existingEventId, built.payload),
      );
      setNotice(
        `Venue configuration saved (${result.venue.bookingMode === 'ASSIGNED_SEATING' ? `${result.venue.totalSeats} assigned seats` : 'General admission'}).`,
      );
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.code === 'EVENT_HAS_ACTIVE_BOOKINGS'
      ) {
        setError(
          'Confirmed bookings exist for this event. Cancel active bookings before changing the assigned-seat layout.',
        );
      } else {
        setError(
          'Could not save venue configuration. Verify fields and retry.',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="venue-builder-panel"
      aria-labelledby="spatial-builder-heading"
    >
      <div className="venue-builder-header">
        <div>
          <h2 id="spatial-builder-heading">
            3D Architecture &amp; Seating Builder
          </h2>
          <p className="spatial-mode-note">
            Configure procedural 3D dimensions, seating blocks, aisles, and
            optional persistent assigned-seat inventory.
          </p>
        </div>
        <button
          type="button"
          className="button button-secondary button-small"
          aria-expanded={open}
          onClick={() => {
            const next = !open;
            setOpen(next);
            syncDraft(next);
          }}
        >
          {open ? 'Close 3D Venue Builder' : 'Open 3D Venue Builder'}
        </button>
      </div>

      {open && (
        <div className="venue-builder-body">
          <div className="editor-grid">
            <div className="field">
              <label htmlFor="vb-venue-type">Venue architecture type</label>
              <select
                id="vb-venue-type"
                value={venueType}
                onChange={(event) => {
                  const nextType = event.currentTarget.value as VenueType;
                  setVenueType(nextType);
                  if (nextType === 'festival') {
                    setBookingMode('GENERAL_ADMISSION');
                  }
                }}
              >
                {VENUE_TYPES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="vb-booking-mode">Seating reservation mode</label>
              <select
                id="vb-booking-mode"
                value={
                  venueType === 'festival' ? 'GENERAL_ADMISSION' : bookingMode
                }
                disabled={venueType === 'festival'}
                onChange={(event) => {
                  const nextMode = event.currentTarget.value as BookingMode;
                  setBookingMode(nextMode);
                  if (nextMode === 'ASSIGNED_SEATING') {
                    onConfiguredCapacityChange?.(built.generatedSeats);
                  }
                  onPendingPayloadChange?.({
                    ...built.payload,
                    bookingMode: nextMode,
                  });
                }}
              >
                <option value="GENERAL_ADMISSION">
                  General Admission (Quantity + 3D sightline preview)
                </option>
                <option value="ASSIGNED_SEATING">
                  Assigned Seating (Persistent seat-level locking)
                </option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="vb-width">Venue width (m)</label>
              <input
                id="vb-width"
                type="number"
                min={16}
                max={160}
                value={width}
                onChange={(event) => setWidth(event.currentTarget.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="vb-depth">Venue depth (m)</label>
              <input
                id="vb-depth"
                type="number"
                min={18}
                max={160}
                value={depth}
                onChange={(event) => setDepth(event.currentTarget.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="vb-focal-z">Stage or screen position Z (m)</label>
              <input
                id="vb-focal-z"
                type="number"
                step="0.5"
                value={focalOffsetZ}
                onChange={(event) => setFocalOffsetZ(event.currentTarget.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="vb-seat-class">Primary seating class</label>
              <select
                id="vb-seat-class"
                value={seatClass}
                onChange={(event) =>
                  setSeatClass(event.currentTarget.value as SeatingClassId)
                }
              >
                <option value="classic">Classic</option>
                <option value="prime">Prime</option>
                <option value="vip">VIP</option>
                <option value="recliner">Recliner</option>
              </select>
            </div>

            {venueType !== 'festival' && (
              <>
                <div className="field">
                  <label htmlFor="vb-rows">Row labels (comma-separated)</label>
                  <input
                    id="vb-rows"
                    type="text"
                    value={rowLabelsText}
                    onChange={(event) =>
                      setRowLabelsText(event.currentTarget.value)
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="vb-seats-per-row">Centre seats per row</label>
                  <input
                    id="vb-seats-per-row"
                    type="number"
                    min={2}
                    max={24}
                    value={seatsPerRow}
                    onChange={(event) =>
                      setSeatsPerRow(event.currentTarget.value)
                    }
                  />
                </div>
              </>
            )}
          </div>

          <p className="venue-badge">
            Generated architecture: {built.generatedSeats} numbered seats ·{' '}
            {previewLayout.zones.length} general admission zones
          </p>

          <VenueStageSurface
            layout={previewLayout}
            eventTitle={`Preview · ${built.previewConfig.name}`}
            unavailableSeatIds={new Set()}
            selectedSeatIds={[]}
            isPreviewData
            showAccessibleSeatMap={false}
            cameraPose={overviewPose}
            cameraMode="overview"
          />

          {error && <ErrorMessage>{error}</ErrorMessage>}
          {notice && <Notice>{notice}</Notice>}

          {existingEventId && (
            <div className="actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={saving}
                onClick={() => void saveExistingVenue()}
              >
                {saving
                  ? 'Saving venue configuration…'
                  : 'Save venue configuration'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
