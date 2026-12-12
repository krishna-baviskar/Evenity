import { usesAuditorium } from './venue-resolver.ts';
import { useMemo, useState } from 'react';
import type { EventSeatStatus } from '@evenity/contracts';
import { withInventoryRows } from './inventory-layout.ts';

import { resolveCameraTargetPose, type CameraMode } from './camera-math.ts';
import { CameraHudControls } from './components/CameraHudControls.tsx';
import { HeatmapModeControl } from './components/HeatmapModeControl.tsx';
import { SmartSeatFinderPanel } from './components/SmartSeatFinderPanel.tsx';
import { useExperienceMode } from './experience-mode.tsx';
import {
  CINEMA_VENUE_CONFIG,
  generateVenueLayout,
  toggleSeatSelection,
  type GeneratedSeat,
  type GeneratedZone,
  type HeatmapMode,
  type VenueConfig,
} from './venue-engine.ts';
import { VenueStageSurface } from './VenueStageSurface.tsx';
import { evaluateVenueViewQuality } from './view-quality.ts';

export type BookingSeatingMode = 'GENERAL_ADMISSION' | 'ASSIGNED_SEATING';

export function VenueBookingExplorer({
  config = CINEMA_VENUE_CONFIG,
  eventTitle,
  bookingMode = 'GENERAL_ADMISSION',
  ticketQuantity,
  unitPriceMinor,
  availableSeatIds,
  inventory,
  selectedSeatIds,
  onChangeSelectedSeats,
}: {
  config?: VenueConfig | undefined;
  eventTitle: string;
  bookingMode?: BookingSeatingMode | undefined;
  ticketQuantity: number;
  unitPriceMinor: number;
  availableSeatIds?: ReadonlySet<string> | undefined;
  inventory?: EventSeatStatus[] | undefined;
  selectedSeatIds: readonly string[];
  onChangeSelectedSeats(seatIds: string[]): void;
}) {
  const { mode, webglAvailable, intenseLighting, setIntenseLighting } =
    useExperienceMode();
  const layout = useMemo(
    () => generateVenueLayout(withInventoryRows(config, inventory)),
    [config, inventory],
  );
  const qualitySummary = useMemo(
    () => evaluateVenueViewQuality(layout),
    [layout],
  );

  const isPreviewInventory = bookingMode === 'GENERAL_ADMISSION';
  const unavailableIds = useMemo(
    () =>
      isPreviewInventory
        ? new Set<string>()
        : new Set(
            layout.seats
              .filter((seat) => !availableSeatIds?.has(seat.id))
              .map((seat) => seat.id),
          ),
    [availableSeatIds, isPreviewInventory, layout.seats],
  );

  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [sectionId, setSectionId] = useState<string | undefined>(
    layout.config.blocks[0]?.id,
  );
  const [yawOffsetRad, setYawOffsetRad] = useState(0);
  const [resetNonce, setResetNonce] = useState(0);
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('class');
  const [inspectedSeat, setInspectedSeat] = useState<
    GeneratedSeat | undefined
  >();
  const [inspectedZone, setInspectedZone] = useState<
    GeneratedZone | undefined
  >();
  const [selectedZoneId, setSelectedZoneId] = useState<string | undefined>(
    layout.zones[0]?.id,
  );
  const [previewVisible, setPreviewVisible] = useState(true);
  const [previewCanvas, setPreviewCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const [seatDrawerOpen, setSeatDrawerOpen] = useState(false);

  const activeFocusSeatId =
    inspectedSeat?.id ?? selectedSeatIds[selectedSeatIds.length - 1];
  const activeFocusSeat = activeFocusSeatId
    ? layout.seatsById.get(activeFocusSeatId)
    : undefined;
  const activeFocusZone =
    inspectedZone ?? layout.zones.find((zone) => zone.id === selectedZoneId);

  const primaryCameraPose = useMemo(
    () =>
      resolveCameraTargetPose(layout, {
        mode: cameraMode,
        sectionId,
        seatId: activeFocusSeat?.id,
        zoneId: activeFocusZone?.id,
        yawOffsetRad: cameraMode === 'seat' ? yawOffsetRad : 0,
      }),
    [
      activeFocusSeat?.id,
      activeFocusZone?.id,
      cameraMode,
      layout,
      sectionId,
      yawOffsetRad,
    ],
  );

  const secondaryPreviewPose = useMemo(() => {
    if (!activeFocusSeat && !activeFocusZone) return undefined;
    return resolveCameraTargetPose(layout, {
      mode: 'seat',
      seatId: activeFocusSeat?.id,
      zoneId: activeFocusZone?.id,
    });
  }, [activeFocusSeat, activeFocusZone, layout]);

  const activeQuality = activeFocusSeat
    ? qualitySummary.bySeatId.get(activeFocusSeat.id)
    : activeFocusZone
      ? qualitySummary.byZoneId.get(activeFocusZone.id)
      : undefined;

  const sections = useMemo(
    () =>
      layout.config.blocks.map((block) => ({
        id: block.id,
        label: block.label,
      })),
    [layout.config.blocks],
  );

  const render3D =
    mode !== 'classic' && webglAvailable && usesAuditorium(config.venueType);

  return (
    <div className="spatial-explorer-shell">
      <div className="spatial-explorer-toolbar">
        <div>
          <h2 className="spatial-explorer-heading">
            Interactive venue explorer
          </h2>
          <p className="spatial-mode-note">
            {bookingMode === 'ASSIGNED_SEATING'
              ? 'Assigned seating — select your exact available seats to reserve them at confirmation.'
              : 'General admission preview — inspecting seats or zones previews sightlines and does not guarantee a specific assigned seat.'}
          </p>
        </div>
        <div className="spatial-toolbar-actions">
          {render3D && layout.config.lighting.allowDynamicShow && (
            <button
              type="button"
              className="camera-btn"
              aria-pressed={intenseLighting}
              onClick={() => setIntenseLighting(!intenseLighting)}
            >
              {intenseLighting ? 'Calm stage lights' : 'Enable live lights'}
            </button>
          )}
          {render3D && (
            <button
              type="button"
              className="camera-btn"
              aria-expanded={seatDrawerOpen}
              onClick={() => setSeatDrawerOpen(!seatDrawerOpen)}
            >
              {seatDrawerOpen
                ? 'Hide keyboard seat list'
                : 'Keyboard seat list'}
            </button>
          )}
        </div>
      </div>

      <VenueStageSurface
        layout={layout}
        eventTitle={eventTitle}
        unavailableSeatIds={unavailableIds}
        selectedSeatIds={selectedSeatIds}
        selectedZoneId={selectedZoneId}
        heatmapMode={heatmapMode}
        qualityScores={qualitySummary.scoresBySeatId}
        qualityBands={qualitySummary.bandsBySeatId}
        isPreviewData={isPreviewInventory}
        unitPriceMinor={unitPriceMinor}
        firstPersonMode={cameraMode === 'seat'}
        showCrowdAmbience={
          layout.config.venueType === 'concert' ||
          layout.config.venueType === 'festival'
        }
        showAccessibleSeatMap={!render3D || seatDrawerOpen}
        onInspectSeat={setInspectedSeat}
        onInspectZone={setInspectedZone}
        onToggleSeat={(seat) => {
          const next = toggleSeatSelection(selectedSeatIds, seat, {
            maxSeats: Math.max(1, ticketQuantity),
            unavailableIds,
          });
          onChangeSelectedSeats(next);
        }}
        onSelectZone={(zone) => {
          setSelectedZoneId(zone.id);
          setInspectedZone(zone);
        }}
        cameraPose={primaryCameraPose}
        cameraMode={cameraMode}
        resetNonce={resetNonce}
        previewPose={secondaryPreviewPose}
        previewVisible={previewVisible}
        previewCanvas={previewCanvas}
      />

      <div className="spatial-bottom-dock">
        {render3D && (
          <div className="live-preview-dock">
            {previewVisible && (
              <div className="live-preview-frame">
                <div className="live-preview-header">
                  <span>
                    Live seat-view camera
                    {activeFocusSeat
                      ? ` · Seat ${activeFocusSeat.id}`
                      : activeFocusZone
                        ? ` · ${activeFocusZone.label}`
                        : ' · Hover or select a position'}
                  </span>
                </div>
                <canvas
                  ref={setPreviewCanvas}
                  width={256}
                  height={144}
                  className="live-preview-canvas"
                  aria-label="Secondary Three.js live seat-view preview"
                />
              </div>
            )}

            <CameraHudControls
              mode={cameraMode}
              sections={sections}
              activeSectionId={sectionId}
              canEnterSeatView={Boolean(activeFocusSeat || activeFocusZone)}
              previewVisible={previewVisible}
              onChangeMode={(nextMode) => {
                setYawOffsetRad(0);
                setCameraMode(nextMode);
              }}
              onSelectSection={setSectionId}
              onAdjustYaw={(delta) =>
                setYawOffsetRad((prev) => (delta === 0 ? 0 : prev + delta))
              }
              onReset={() => {
                setYawOffsetRad(0);
                setCameraMode('overview');
                setResetNonce((n) => n + 1);
              }}
              onTogglePreview={() => setPreviewVisible((v) => !v)}
            />
          </div>
        )}

        <div className="spatial-analysis-grid">
          <HeatmapModeControl
            mode={heatmapMode}
            onChange={setHeatmapMode}
            showAvailability={!isPreviewInventory}
          />

          <SmartSeatFinderPanel
            layout={layout}
            quantity={Math.max(1, ticketQuantity)}
            unavailableIds={unavailableIds}
            qualitySummary={qualitySummary}
            baseUnitPriceMinor={unitPriceMinor}
            preview={isPreviewInventory}
            onApplyRecommendation={(recommendation) => {
              onChangeSelectedSeats(recommendation.seatIds);
              const firstSeat = layout.seatsById.get(
                recommendation.seatIds[0] ?? '',
              );
              if (firstSeat) setInspectedSeat(firstSeat);
            }}
          />
        </div>

        {activeQuality && (activeFocusSeat || activeFocusZone) && (
          <div
            className="view-quality-readout"
            role="region"
            aria-label="Selected position sightline summary"
          >
            <div className="view-quality-head">
              <div>
                <strong>
                  {activeFocusSeat
                    ? `Seat ${activeFocusSeat.id} · ${activeFocusSeat.classLabel}`
                    : `${activeFocusZone?.label} · ${activeFocusZone?.classLabel}`}
                </strong>
                <p>{activeQuality.explanation}</p>
              </div>
              <div className="view-quality-score-box">
                <span className="view-score-number">
                  {activeQuality.score}/100
                </span>
                <span className="view-score-band">{activeQuality.band}</span>
              </div>
            </div>
            <div className="view-quality-factors">
              <span>Distance {activeQuality.factors.distance}%</span>
              <span>Alignment {activeQuality.factors.horizontal}%</span>
              <span>Vertical angle {activeQuality.factors.vertical}%</span>
              <span>Sightline {activeQuality.factors.sightline}%</span>
            </div>
            <div className="view-quality-footer">
              <small>{activeQuality.disclaimer}</small>
              {render3D && (
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => {
                    setYawOffsetRad(0);
                    setCameraMode(cameraMode === 'seat' ? 'overview' : 'seat');
                  }}
                >
                  {cameraMode === 'seat'
                    ? 'Back to venue overview'
                    : 'Sit in this position'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
