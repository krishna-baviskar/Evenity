import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

export type VenueVisualKind =
  'cinema' | 'theatre' | 'concert' | 'conference' | 'comedy';

function resolveSeatRows(kind: VenueVisualKind): {
  readonly rows: number;
  readonly cols: number;
  readonly curved: boolean;
} {
  switch (kind) {
    case 'concert':
      return { rows: 4, cols: 9, curved: true };
    case 'theatre':
      return { rows: 4, cols: 8, curved: true };
    case 'conference':
      return { rows: 4, cols: 7, curved: false };
    case 'comedy':
      return { rows: 3, cols: 5, curved: true };
    case 'cinema':
    default:
      return { rows: 4, cols: 8, curved: true };
  }
}

function ProceduralVenueRig({
  kind,
  light,
  reducedMotion,
  onReady,
}: {
  readonly kind: VenueVisualKind;
  readonly light: boolean;
  readonly reducedMotion: boolean;
  readonly onReady?: (() => void) | undefined;
}) {
  const rigRef = useRef<THREE.Group>(null);
  const seatsRef = useRef<THREE.InstancedMesh>(null);
  const signaled = useRef(false);
  const layout = useMemo(() => resolveSeatRows(kind), [kind]);
  const totalSeats = layout.rows * layout.cols;

  const { stageGeo, seatGeo, accentMat, bodyMat } = useMemo(() => {
    const sGeo =
      kind === 'cinema'
        ? new THREE.BoxGeometry(2.6, 0.95, 0.08)
        : new THREE.CylinderGeometry(0.95, 1.08, 0.16, 32);
    const stGeo = new THREE.BoxGeometry(0.18, 0.12, 0.16);
    const aMat = new THREE.MeshStandardMaterial({
      color: light ? '#845316' : '#d8b477',
      metalness: 0.8,
      roughness: 0.28,
    });
    const bMat = new THREE.MeshStandardMaterial({
      color: light ? '#d8d2c6' : '#24313e',
      metalness: 0.35,
      roughness: 0.5,
    });
    return { stageGeo: sGeo, seatGeo: stGeo, accentMat: aMat, bodyMat: bMat };
  }, [kind, light]);

  useEffect(() => {
    return () => {
      stageGeo.dispose();
      seatGeo.dispose();
      accentMat.dispose();
      bodyMat.dispose();
    };
  }, [stageGeo, seatGeo, accentMat, bodyMat]);

  useEffect(() => {
    const mesh = seatsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < layout.rows; r++) {
      const z = 0.2 + r * 0.34;
      const tierY = r * 0.08;
      for (let c = 0; c < layout.cols; c++) {
        const normX = c - (layout.cols - 1) / 2;
        const x = normX * 0.28;
        const curveZ = layout.curved ? Math.abs(normX) * 0.035 : 0;
        dummy.position.set(x, tierY, z - curveZ);
        dummy.rotation.y = layout.curved ? -normX * 0.04 : 0;
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [layout]);

  useFrame((state) => {
    if (!signaled.current) {
      signaled.current = true;
      onReady?.();
    }
    if (rigRef.current && !reducedMotion) {
      rigRef.current.rotation.y =
        Math.sin(state.clock.elapsedTime * 0.55) * 0.14;
    }
  });

  return (
    <group ref={rigRef} position={[0, -0.25, 0]}>
      <mesh
        geometry={stageGeo}
        material={accentMat}
        position={[0, kind === 'cinema' ? 0.56 : 0.08, -0.88]}
      />
      <instancedMesh ref={seatsRef} args={[seatGeo, bodyMat, totalSeats]} />
    </group>
  );
}

export function VenueAssemblyScene({
  kind,
  light,
  reducedMotion,
  onReady,
  onContextLost,
}: {
  readonly kind: VenueVisualKind;
  readonly light: boolean;
  readonly reducedMotion: boolean;
  readonly onReady?: (() => void) | undefined;
  readonly onContextLost?: (() => void) | undefined;
}) {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    const gl = rendererRef.current;
    return () => {
      if (gl) {
        gl.dispose();
        rendererRef.current = null;
      }
    };
  }, []);

  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 1.45, 3.1], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
      onCreated={({ gl }) => {
        rendererRef.current = gl;
        gl.domElement.addEventListener(
          'webglcontextlost',
          (event) => {
            event.preventDefault();
            onContextLost?.();
          },
          { once: true },
        );
      }}
    >
      <ambientLight intensity={light ? 0.9 : 0.45} />
      <directionalLight
        position={[2.5, 4, 3]}
        intensity={1.5}
        color={light ? '#fff6e5' : '#e6cfa3'}
      />
      <directionalLight
        position={[-2.5, 2, -2]}
        intensity={0.75}
        color={light ? '#e2d8c7' : '#78c7d8'}
      />
      <ProceduralVenueRig
        kind={kind}
        light={light}
        reducedMotion={reducedMotion}
        onReady={onReady}
      />
    </Canvas>
  );
}

export default VenueAssemblyScene;
