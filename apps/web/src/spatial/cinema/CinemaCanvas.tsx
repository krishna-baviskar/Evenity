import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ACESFilmicToneMapping,
  PMREMGenerator,
  SRGBColorSpace,
  Vector3,
} from 'three';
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
  selectedSeatIds?: readonly string[];
  confirmedSeatIds?: readonly string[];
  activeBookedSeatId?: string | undefined;
  hoveredSeatId?: string | undefined;
  heatmapMode?: HeatmapMode;
  qualityScores?: ReadonlyMap<string, number>;
  onHoverSeat?(seat: GeneratedSeat | undefined): void;
  onSelectSeat?(seat: GeneratedSeat): void;
  cameraPose: CameraPose;
  seated: boolean;
  resetNonce: number;
  preview?: {
    pose: CameraPose | undefined;
    windowEl: HTMLDivElement | null;
    expanded: boolean;
    active: boolean;
  };
  reservationOpen?: boolean;
  frameAuditorium?: boolean;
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
function ContextEvents({ lost, seated }: { lost(): void; seated: boolean }) {
  const { gl } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      'aria-label',
      seated
        ? 'View from your seat. Drag or use the arrow keys to look around. Scroll or pinch to zoom.'
        : 'Auditorium overview. Drag or use the arrow keys to orbit. Scroll or pinch to zoom.',
    );
    const report = (e: Event) => {
      e.preventDefault();
      lost();
    };
    canvas.addEventListener('webglcontextlost', report);
    return () => canvas.removeEventListener('webglcontextlost', report);
  }, [gl, lost, seated]);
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

function SeatMarkerPosition({
  seat,
  marker,
}: {
  seat: GeneratedSeat;
  marker: RefObject<HTMLSpanElement | null>;
}) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const label = marker.current;
    if (!label) return;
    point.set(...seat.position);
    point.y += 1.19;
    camera.updateMatrixWorld();
    point.project(camera);
    label.style.visibility =
      point.z >= -1 && point.z <= 1 ? 'visible' : 'hidden';
    const x = ((point.x + 1) * size.width) / 2;
    const y = ((1 - point.y) * size.height) / 2;
    label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  });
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
  const marker = useRef<HTMLSpanElement>(null);
  const marked = p.seated
    ? undefined
    : p.layout.seatsById.get(
        p.activeBookedSeatId ?? p.selectedSeatIds?.at(-1) ?? '',
      );
  return (
    <div className="venue-canvas-frame" data-experience-mode={p.mode}>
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
                venueType={config.venueType}
                focal={f}
                still={p.reducedMotion || Boolean(p.reservationOpen)}
              />
            )}
          </Suspense>
          <CinemaSeats
            seats={p.layout.seats}
            selected={p.selectedSeatIds}
            confirmed={p.confirmedSeatIds}
            unavailable={p.unavailableSeatIds}
            hovered={p.hoveredSeatId}
            mode={p.heatmapMode ?? 'class'}
            scores={p.qualityScores}
            light={light}
            streamlined={p.mode === 'performance'}
            inspect={p.onHoverSeat}
            select={p.onSelectSeat}
          />
          <HallCamera
            pose={p.cameraPose}
            seated={p.seated}
            reset={p.resetNonce}
            reduced={p.reducedMotion}
            layout={p.layout}
            frameLayout={p.frameAuditorium ? p.layout : undefined}
          />
          {marked && <SeatMarkerPosition seat={marked} marker={marker} />}
          {p.preview && (
            <HallPreview
              {...p.preview}
              performanceMode={p.mode === 'performance'}
            />
          )}
          <ContextEvents lost={p.notifyContextLost} seated={p.seated} />
        </Canvas>
        {marked && (
          <span
            ref={marker}
            className="cin-seat-marker"
            data-booked={Boolean(p.activeBookedSeatId)}
          >
            ✓ {marked.id}
          </span>
        )}
      </CanvasBoundary>
    </div>
  );
}
