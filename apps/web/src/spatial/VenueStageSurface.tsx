import { Canvas } from '@react-three/fiber';
import { useState, type ReactNode } from 'react';

import { formatInr } from '../lib/money.ts';
import { AisleLights } from './components/AisleLights.tsx';
import { BalconyStructure } from './components/BalconyStructure.tsx';
import { LightingRig } from './components/LightingRig.tsx';
import { RiserDeck } from './components/RiserDeck.tsx';
import { SeatingBlockInstanced } from './components/SeatingBlockInstanced.tsx';
import { StageEffects } from './components/StageEffects.tsx';
import { StageStructure } from './components/StageStructure.tsx';
import { VenueInfoOverlay } from './components/VenueInfoOverlay.tsx';
import { VenueShell } from './components/VenueShell.tsx';
import { useExperienceMode } from './experience-mode.tsx';
import type {
  GeneratedSeat,
  GeneratedVenueLayout,
  GeneratedZone,
  HeatmapMode,
} from './venue-engine.ts';

export interface VenueStageSurfaceProps {
  layout: GeneratedVenueLayout;
  eventTitle?: string | undefined;
  unavailableSeatIds: ReadonlySet<string>;
  selectedSeatIds: readonly string[];
  confirmedSeatIds?: readonly string[] | undefined;
  selectedZoneId?: string | undefined;
  heatmapMode?: HeatmapMode | undefined;
  qualityScores?: ReadonlyMap<string, number> | undefined;
  qualityBands?: ReadonlyMap<string, string> | undefined;
  isPreviewData?: boolean | undefined;
  unitPriceMinor?: number | undefined;
  firstPersonMode?: boolean | undefined;
  dimmedForShow?: boolean | undefined;
  showCrowdAmbience?: boolean | undefined;
  showAccessibleSeatMap?: boolean | undefined;
  onToggleSeat?: ((seat: GeneratedSeat) => void) | undefined;
  onSelectZone?: ((zone: GeneratedZone) => void) | undefined;
  onInspectSeat?: ((seat: GeneratedSeat | undefined) => void) | undefined;
  onInspectZone?: ((zone: GeneratedZone | undefined) => void) | undefined;
  cameraRig?: ReactNode;
  secondaryPreview?: ReactNode;
}

export function VenueStageSurface({
  layout,
  eventTitle = layout.config.name,
  unavailableSeatIds,
  selectedSeatIds,
  confirmedSeatIds,
  selectedZoneId,
  heatmapMode = 'class',
  qualityScores,
  qualityBands,
  isPreviewData = false,
  unitPriceMinor,
  firstPersonMode = false,
  dimmedForShow = false,
  showCrowdAmbience = false,
  showAccessibleSeatMap = true,
  onToggleSeat,
  onSelectZone,
  onInspectSeat,
  onInspectZone,
  cameraRig,
  secondaryPreview,
}: VenueStageSurfaceProps) {
  const {
    mode,
    webglAvailable,
    reducedMotion,
    intenseLighting,
    notifyContextLost,
  } = useExperienceMode();

  const [hoveredSeat, setHoveredSeat] = useState<GeneratedSeat | undefined>();
  const [hoveredZone, setHoveredZone] = useState<GeneratedZone | undefined>();

  const handleInspectSeat = (seat: GeneratedSeat | undefined) => {
    setHoveredSeat(seat);
    onInspectSeat?.(seat);
  };

  const handleInspectZone = (zone: GeneratedZone | undefined) => {
    setHoveredZone(zone);
    onInspectZone?.(zone);
  };

  const render3D = mode !== 'classic' && webglAvailable;
  const overview = layout.config.cameras.overview;

  return (
    <div
      className="venue-stage-container"
      data-experience-mode={mode}
      data-venue-type={layout.config.venueType}
    >
      {render3D ? (
        <div className="venue-canvas-frame">
          <Canvas
            shadows={mode === 'cinematic'}
            dpr={mode === 'cinematic' ? [1, 1.75] : [1, 1.2]}
            camera={{
              position: overview.position,
              fov: overview.fov ?? 48,
              near: 0.15,
              far: 450,
            }}
            onCreated={({ gl }) => {
              const handleLost = (event: Event) => {
                event.preventDefault();
                notifyContextLost();
              };
              gl.domElement.addEventListener('webglcontextlost', handleLost, {
                once: true,
              });
            }}
          >
            <color attach="background" args={['#07070D']} />
            <fog attach="fog" args={['#07070D', 26, 130]} />
            <LightingRig
              config={layout.config}
              mode={mode}
              intenseLighting={intenseLighting}
              dimmedForShow={dimmedForShow}
            />
            <VenueShell
              config={layout.config}
              mode={mode}
              dimmedForShow={dimmedForShow}
            />
            <StageStructure
              focal={layout.config.focalGeometry}
              venueType={layout.config.venueType}
              eventTitle={eventTitle}
              animate={!reducedMotion}
            />
            <RiserDeck risers={layout.risers} />
            <AisleLights aisles={layout.config.aisles} />
            <BalconyStructure balconies={layout.config.balconies} />
            <SeatingBlockInstanced
              seats={layout.seats}
              zones={layout.zones}
              unavailableSeatIds={unavailableSeatIds}
              selectedSeatIds={selectedSeatIds}
              confirmedSeatIds={confirmedSeatIds}
              hoveredSeatId={hoveredSeat?.id}
              selectedZoneId={selectedZoneId}
              hoveredZoneId={hoveredZone?.id}
              heatmapMode={heatmapMode}
              qualityScores={qualityScores}
              firstPersonMode={firstPersonMode}
              showCrowdAmbience={showCrowdAmbience}
              onHoverSeat={handleInspectSeat}
              onSelectSeat={onToggleSeat}
              onHoverZone={handleInspectZone}
              onSelectZone={onSelectZone}
            />
            <StageEffects
              venueType={layout.config.venueType}
              mode={mode}
              intenseLighting={intenseLighting}
              reducedMotion={reducedMotion}
            />
            {cameraRig}
            {secondaryPreview}
          </Canvas>
        </div>
      ) : (
        <div
          className="venue-classic-poster"
          role="region"
          aria-label={`${layout.config.name} architectural layout`}
        >
          <div className="venue-classic-screen-indicator">
            <span>
              {layout.config.focalGeometry.kind === 'curved-screen'
                ? 'CURVED LED SCREEN'
                : layout.config.focalGeometry.kind === 'stadium-field'
                  ? 'CENTRAL PLAYING FIELD'
                  : 'MAIN STAGE'}
            </span>
          </div>
        </div>
      )}

      <VenueInfoOverlay
        venueName={layout.config.name}
        venueType={layout.config.venueType}
        isPreviewData={isPreviewData}
        inspectedSeat={hoveredSeat}
        inspectedZone={hoveredZone}
        isSeatUnavailable={
          hoveredSeat ? unavailableSeatIds.has(hoveredSeat.id) : false
        }
        unitPriceMinor={unitPriceMinor}
        viewQualityScore={
          hoveredSeat ? qualityScores?.get(hoveredSeat.id) : undefined
        }
        viewQualityBand={
          hoveredSeat ? qualityBands?.get(hoveredSeat.id) : undefined
        }
      />

      {/* Keyboard-accessible and Classic-mode seat & zone controls */}
      {(showAccessibleSeatMap || !render3D) && (
        <div
          className={
            render3D ? 'venue-seat-map venue-seat-map-drawer' : 'venue-seat-map'
          }
          role="region"
          aria-label="Accessible venue positions"
        >
          {layout.zones.length > 0 && (
            <div
              className="venue-zone-grid"
              role="group"
              aria-label="Viewing zones"
            >
              {layout.zones.map((zone) => {
                const active = selectedZoneId === zone.id;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    aria-pressed={active}
                    className={
                      active ? 'seat-chip seat-chip-selected' : 'seat-chip'
                    }
                    onFocus={() => handleInspectZone(zone)}
                    onBlur={() => handleInspectZone(undefined)}
                    onMouseEnter={() => handleInspectZone(zone)}
                    onMouseLeave={() => handleInspectZone(undefined)}
                    onClick={() => onSelectZone?.(zone)}
                  >
                    {zone.label} · {zone.classLabel}
                  </button>
                );
              })}
            </div>
          )}

          {layout.seats.length > 0 && (
            <div className="venue-blocks-grid">
              {layout.config.blocks.map((block) => {
                const blockSeats = layout.seats.filter(
                  (seat) => seat.blockId === block.id,
                );
                return (
                  <div
                    key={block.id}
                    className="venue-block-section"
                    role="group"
                    aria-label={block.label}
                  >
                    <p className="venue-block-title">{block.label}</p>
                    <div className="venue-seat-buttons">
                      {blockSeats.map((seat) => {
                        const unavailable = unavailableSeatIds.has(seat.id);
                        const selected = selectedSeatIds.includes(seat.id);
                        const score = qualityScores?.get(seat.id);
                        const pricePart =
                          unitPriceMinor !== undefined
                            ? `, ${formatInr(unitPriceMinor)}`
                            : '';
                        const scorePart =
                          score !== undefined ? `, view ${score} of 100` : '';
                        const statusPart = unavailable
                          ? ', unavailable'
                          : selected
                            ? ', selected'
                            : ', available';
                        return (
                          <button
                            key={seat.id}
                            type="button"
                            disabled={unavailable}
                            aria-pressed={selected}
                            aria-label={`Seat ${seat.id}, ${seat.classLabel}${pricePart}${scorePart}${statusPart}`}
                            className={
                              selected
                                ? 'seat-chip seat-chip-selected'
                                : unavailable
                                  ? 'seat-chip seat-chip-unavailable'
                                  : `seat-chip seat-chip-${seat.classId}`
                            }
                            onFocus={() => handleInspectSeat(seat)}
                            onBlur={() => handleInspectSeat(undefined)}
                            onMouseEnter={() => handleInspectSeat(seat)}
                            onMouseLeave={() => handleInspectSeat(undefined)}
                            onClick={() => onToggleSeat?.(seat)}
                          >
                            {seat.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
