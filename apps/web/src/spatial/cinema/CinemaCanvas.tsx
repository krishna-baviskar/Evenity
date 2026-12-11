import { Canvas, useThree } from '@react-three/fiber';
import { Html, useTexture } from '@react-three/drei';
import { Component, Suspense, useEffect, type ReactNode } from 'react';
import { ACESFilmicToneMapping, PMREMGenerator, SRGBColorSpace } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { HallPreview } from './HallPreview.tsx';
import type { ExperienceMode } from '../experience-mode.tsx';
import type {
  CameraPose,
  GeneratedSeat,
  GeneratedVenueLayout,
  HeatmapMode,
} from '../venue-engine.ts';
import { CinemaInterior } from './CinemaInterior.tsx';
import { CinemaSeats } from './CinemaSeats.tsx';
import { HallCamera } from './HallCamera.tsx';
import { ProjectionScreen } from './ProjectionScreen.tsx';

interface Props {
  layout: GeneratedVenueLayout;
  mode: ExperienceMode;
  reducedMotion: boolean;
  light: boolean;
  showtime: boolean;
  notifyContextLost(): void;
  unavailableSeatIds: ReadonlySet<string>;
  selectedSeatIds: string[];
  hoveredSeatId: string | undefined;
  heatmapMode: HeatmapMode;
  qualityScores: ReadonlyMap<string, number>;
  onHoverSeat(seat: GeneratedSeat | undefined): void;
  onSelectSeat(seat: GeneratedSeat): void;
  cameraPose: CameraPose;
  seated: boolean;
  resetNonce: number;
  previewPose: CameraPose | undefined;
  previewWindow: HTMLDivElement | null;
  expandedPreview: boolean;
  previewVisible: boolean;
  reservationOpen: boolean;
}
class CanvasBoundary extends Component<
  { fallback(): void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.fallback();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
function ContextEvents({ lost }: { lost(): void }) {
  const { gl } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      'aria-label',
      'Interactive auditorium. Drag to look around, or use the seat list to inspect seats.',
    );
    const report = (e: Event) => {
      e.preventDefault();
      lost();
    };
    canvas.addEventListener('webglcontextlost', report);
    return () => canvas.removeEventListener('webglcontextlost', report);
  }, [gl, lost]);
  return null;
}
function ReflectedLight() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl),
      studio = new RoomEnvironment();
    const target = generator.fromScene(studio, 0.045);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.17;
    studio.dispose();
    generator.dispose();
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene]);
  return null;
}

function TheatreStage({ layout }: Pick<Props, 'layout'>) {
  const { focalGeometry: focal } = layout.config;
  const scenery = useTexture('/programme/theatre.jpg');
  scenery.colorSpace = SRGBColorSpace;
  const height = Math.min(focal.height, focal.width / 2.25);
  return (
    <group position={[focal.position[0], 0, focal.position[2]]}>
      <mesh position={[0, height / 2 + 0.48, 0]}>
        <planeGeometry args={[focal.width, height]} />
        <meshBasicMaterial map={scenery} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.2, 0.6]}>
        <boxGeometry args={[focal.width * 1.06, 0.52, 2.4]} />
        <meshStandardMaterial color="#503624" metalness={0.2} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.35, 1.82]}>
        <boxGeometry args={[focal.width, 0.04, 0.06]} />
        <meshBasicMaterial color="#e2a35d" />
      </mesh>
    </group>
  );
}

export default function CinemaCanvas(p: Props) {
  const { config } = p.layout,
    d = config.dimensions,
    f = config.focalGeometry;
  const light = p.light && !p.showtime;
  const marked = p.layout.seatsById.get(p.selectedSeatIds.at(-1) ?? '');
  return (
    <div className="venue-canvas-frame">
      <CanvasBoundary fallback={p.notifyContextLost}>
        <Canvas
          dpr={p.mode === 'performance' ? 0.85 : [1, 1.5]}
          gl={{
            antialias: true,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance',
          }}
          camera={{
            position: config.cameras.overview.position,
            fov: 53,
            near: 0.09,
            far: Math.max(120, d.depth * 3),
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = SRGBColorSpace;
            gl.toneMapping = ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.08;
          }}
        >
          <color attach="background" args={[light ? '#b8bcbd' : '#19242d']} />
          <hemisphereLight
            args={[
              light ? '#fff8ef' : '#b4c9dd',
              light ? '#aea597' : '#595951',
              light ? 1.9 : p.showtime ? 0.47 : 0.88,
            ]}
          />
          <directionalLight
            position={[-d.width * 0.32, d.height * 0.92, d.depth * 0.35]}
            color={light ? '#fff0d9' : '#d8e8ff'}
            intensity={light ? 1.6 : p.showtime ? 0.32 : 1.04}
          />
          <directionalLight
            position={[d.width * 0.48, d.height * 0.48, -d.depth * 0.38]}
            color="#ffcd9b"
            intensity={p.showtime ? 0.42 : 0.83}
          />
          <pointLight
            position={[f.position[0], f.position[1], f.position[2] + 1.3]}
            intensity={p.showtime ? 45 : 88}
            color="#ffd3aa"
            distance={28}
            decay={2}
          />
          {p.mode === 'cinematic' && <ReflectedLight />}
          <CinemaInterior layout={p.layout} light={light} />
          <Suspense fallback={null}>
            {config.venueType === 'theatre' ? (
              <TheatreStage layout={p.layout} />
            ) : (
              <ProjectionScreen
                focal={f}
                still={p.reducedMotion || p.reservationOpen}
              />
            )}
          </Suspense>
          <CinemaSeats
            seats={p.layout.seats}
            selected={p.selectedSeatIds}
            unavailable={p.unavailableSeatIds}
            hovered={p.hoveredSeatId}
            mode={p.heatmapMode}
            scores={p.qualityScores}
            light={light}
            streamlined={p.mode === 'performance'}
            inspect={p.onHoverSeat}
            select={p.onSelectSeat}
          />
          {marked && !p.seated && (
            <Html
              center
              zIndexRange={[1, 0]}
              position={[
                marked.position[0],
                marked.position[1] + 1.19,
                marked.position[2],
              ]}
              style={{ pointerEvents: 'none' }}
            >
              <span className="cin-seat-marker">✓ {marked.id}</span>
            </Html>
          )}
          <HallCamera
            pose={p.cameraPose}
            seated={p.seated}
            reset={p.resetNonce}
            reduced={p.reducedMotion}
            config={config}
          />
          <HallPreview
            pose={p.previewPose}
            active={p.previewVisible}
            windowEl={p.previewWindow}
            expanded={p.expandedPreview}
            performanceMode={p.mode === 'performance'}
          />
          <ContextEvents lost={p.notifyContextLost} />
        </Canvas>
      </CanvasBoundary>
    </div>
  );
}
