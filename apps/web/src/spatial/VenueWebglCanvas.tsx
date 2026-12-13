import { Canvas } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

import { AisleLights } from './components/AisleLights.tsx';
import { BalconyStructure } from './components/BalconyStructure.tsx';
import { HallCamera } from './cinema/HallCamera.tsx';
import { LightingRig } from './components/LightingRig.tsx';
import { RiserDeck } from './components/RiserDeck.tsx';
import { SeatingBlockInstanced } from './components/SeatingBlockInstanced.tsx';
import { SeatPreviewRenderer } from './components/SeatPreviewRenderer.tsx';
import { StageEffects } from './components/StageEffects.tsx';
import { StageStructure } from './components/StageStructure.tsx';
import { VenueShell } from './components/VenueShell.tsx';
import type { CameraMode } from './camera-math.ts';
import type { ExperienceMode } from './experience-mode.tsx';
import type {
  CameraPose,
  GeneratedSeat,
  GeneratedVenueLayout,
  GeneratedZone,
  HeatmapMode,
} from './venue-engine.ts';

export interface VenueWebglCanvasProps {
  layout: GeneratedVenueLayout;
  eventTitle: string;
  mode: ExperienceMode;
  reducedMotion: boolean;
  intenseLighting: boolean;
  notifyContextLost(): void;
  unavailableSeatIds: ReadonlySet<string>;
  selectedSeatIds: readonly string[];
  confirmedSeatIds?: readonly string[] | undefined;
  hoveredSeatId?: string | undefined;
  selectedZoneId?: string | undefined;
  hoveredZoneId?: string | undefined;
  heatmapMode: HeatmapMode;
  qualityScores?: ReadonlyMap<string, number> | undefined;
  firstPersonMode: boolean;
  dimmedForShow: boolean;
  showCrowdAmbience: boolean;
  onHoverSeat?(seat: GeneratedSeat | undefined): void;
  onSelectSeat?: ((seat: GeneratedSeat) => void) | undefined;
  onHoverZone?(zone: GeneratedZone | undefined): void;
  onSelectZone?: ((zone: GeneratedZone) => void) | undefined;
  cameraPose?: CameraPose | undefined;
  cameraMode?: CameraMode | undefined;
  resetNonce?: number | undefined;
  previewPose?: CameraPose | undefined;
  previewVisible?: boolean | undefined;
  previewCanvas?: HTMLCanvasElement | null | undefined;
}

export default function VenueWebglCanvas({
  layout,
  eventTitle,
  mode,
  reducedMotion,
  intenseLighting,
  notifyContextLost,
  unavailableSeatIds,
  selectedSeatIds,
  confirmedSeatIds,
  hoveredSeatId,
  selectedZoneId,
  hoveredZoneId,
  heatmapMode,
  qualityScores,
  firstPersonMode,
  dimmedForShow,
  showCrowdAmbience,
  onHoverSeat,
  onSelectSeat,
  onHoverZone,
  onSelectZone,
  cameraPose,
  cameraMode = 'overview',
  resetNonce = 0,
  previewPose,
  previewVisible = false,
  previewCanvas = null,
}: VenueWebglCanvasProps) {
  const overview = layout.config.cameras.overview;
  const mountedRef = useRef(true);
  const detachListenerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      detachListenerRef.current?.();
      detachListenerRef.current = null;
    };
  }, []);

  return (
    <div className="venue-canvas-frame">
      <Canvas
        shadows={mode === 'cinematic'}
        dpr={mode === 'cinematic' ? [1, 1.75] : [1, 1.2]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{
          position: overview.position,
          fov: overview.fov ?? 48,
          near: 0.15,
          far: 450,
        }}
        onCreated={({ gl }) => {
          gl.domElement.tabIndex = 0;
          gl.domElement.setAttribute(
            'aria-label',
            'Auditorium preview. Drag or use arrow keys to rotate. Scroll or pinch to zoom.',
          );
          const handleLost = (event: Event) => {
            if (!mountedRef.current || !gl.domElement.isConnected) return;
            event.preventDefault();
            notifyContextLost();
          };
          gl.domElement.addEventListener('webglcontextlost', handleLost, {
            once: true,
          });
          detachListenerRef.current = () => {
            gl.domElement.removeEventListener('webglcontextlost', handleLost);
          };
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
          hoveredSeatId={hoveredSeatId}
          selectedZoneId={selectedZoneId}
          hoveredZoneId={hoveredZoneId}
          heatmapMode={heatmapMode}
          qualityScores={qualityScores}
          firstPersonMode={firstPersonMode}
          showCrowdAmbience={showCrowdAmbience}
          onHoverSeat={onHoverSeat}
          onSelectSeat={onSelectSeat}
          onHoverZone={onHoverZone}
          onSelectZone={onSelectZone}
        />
        <StageEffects
          venueType={layout.config.venueType}
          mode={mode}
          intenseLighting={intenseLighting}
          reducedMotion={reducedMotion}
        />
        {cameraPose && (
          <HallCamera
            layout={layout}
            pose={cameraPose}
            seated={cameraMode === 'seat'}
            reduced={reducedMotion}
            reset={resetNonce}
          />
        )}
        {previewCanvas && (
          <SeatPreviewRenderer
            previewPose={previewPose}
            visible={previewVisible && Boolean(previewPose)}
            canvasEl={previewCanvas}
          />
        )}
      </Canvas>
    </div>
  );
}
