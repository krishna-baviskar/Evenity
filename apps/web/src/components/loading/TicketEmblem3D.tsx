import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

function createTicketShape(
  width: number,
  height: number,
  cornerRadius: number,
  notchRadius: number,
): THREE.Shape {
  const halfW = width / 2;
  const halfH = height / 2;
  const shape = new THREE.Shape();

  shape.moveTo(-halfW + cornerRadius, -halfH);
  shape.lineTo(halfW - cornerRadius, -halfH);
  shape.absarc(
    halfW - cornerRadius,
    -halfH + cornerRadius,
    cornerRadius,
    -Math.PI / 2,
    0,
    false,
  );

  shape.lineTo(halfW, -notchRadius);
  shape.absarc(halfW, 0, notchRadius, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(halfW, halfH - cornerRadius);

  shape.absarc(
    halfW - cornerRadius,
    halfH - cornerRadius,
    cornerRadius,
    0,
    Math.PI / 2,
    false,
  );
  shape.lineTo(-halfW + cornerRadius, halfH);

  shape.absarc(
    -halfW + cornerRadius,
    halfH - cornerRadius,
    cornerRadius,
    Math.PI / 2,
    Math.PI,
    false,
  );
  shape.lineTo(-halfW, notchRadius);
  shape.absarc(-halfW, 0, notchRadius, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-halfW, -halfH + cornerRadius);

  shape.absarc(
    -halfW + cornerRadius,
    -halfH + cornerRadius,
    cornerRadius,
    Math.PI,
    Math.PI * 1.5,
    false,
  );

  return shape;
}

export interface TicketEmblem3DProps {
  readonly light: boolean;
  readonly pointerRotation: {
    readonly rotateXDeg: number;
    readonly rotateYDeg: number;
  };
  readonly reducedMotion: boolean;
  readonly exiting: boolean;
  readonly onReady?: (() => void) | undefined;
}

const PERFORATION_Y = [-0.4, -0.2, 0, 0.2, 0.4] as const;

export function TicketEmblem3D({
  light,
  pointerRotation,
  reducedMotion,
  exiting,
  onReady,
}: TicketEmblem3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const mountedAt = useRef<number | null>(null);
  const readySignaled = useRef(false);

  const geometries = useMemo(() => {
    const outerShape = createTicketShape(2.58, 1.46, 0.14, 0.18);
    const outerGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.028,
      bevelSegments: 5,
      curveSegments: 24,
    });
    outerGeo.center();

    const innerShape = createTicketShape(2.36, 1.26, 0.11, 0.155);
    const innerGeo = new THREE.ExtrudeGeometry(innerShape, {
      depth: 0.102,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 20,
    });
    innerGeo.center();

    const perfGeo = new THREE.BoxGeometry(0.034, 0.11, 0.024);
    const accentGeo = new THREE.BoxGeometry(0.76, 0.044, 0.024);
    const subtleBarGeo = new THREE.BoxGeometry(0.46, 0.03, 0.02);
    const ringGeo = new THREE.TorusGeometry(1.96, 0.011, 14, 96);

    return {
      outerGeo,
      innerGeo,
      perfGeo,
      accentGeo,
      subtleBarGeo,
      ringGeo,
    };
  }, []);

  const materials = useMemo(() => {
    const rimMat = new THREE.MeshStandardMaterial({
      color: light ? '#b88635' : '#d8b477',
      metalness: 0.88,
      roughness: 0.24,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      color: light ? '#f8f6f0' : '#121a22',
      metalness: light ? 0.18 : 0.42,
      roughness: light ? 0.34 : 0.38,
    });
    const detailMat = new THREE.MeshStandardMaterial({
      color: light ? '#845316' : '#d8b477',
      metalness: 0.85,
      roughness: 0.28,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: light ? '#9a6b24' : '#d8b477',
      metalness: 0.9,
      roughness: 0.22,
      transparent: true,
      opacity: light ? 0.32 : 0.44,
    });
    return { rimMat, faceMat, detailMat, ringMat };
  }, [light]);

  useEffect(() => {
    return () => {
      geometries.outerGeo.dispose();
      geometries.innerGeo.dispose();
      geometries.perfGeo.dispose();
      geometries.accentGeo.dispose();
      geometries.subtleBarGeo.dispose();
      geometries.ringGeo.dispose();
    };
  }, [geometries]);

  useEffect(() => {
    return () => {
      materials.rimMat.dispose();
      materials.faceMat.dispose();
      materials.detailMat.dispose();
      materials.ringMat.dispose();
    };
  }, [materials]);

  useFrame((state, delta) => {
    if (!readySignaled.current) {
      readySignaled.current = true;
      onReady?.();
    }

    if (mountedAt.current === null) {
      mountedAt.current = state.clock.elapsedTime;
    }

    const elapsed = state.clock.elapsedTime - mountedAt.current;
    const clampedDelta = Math.min(delta, 0.05);

    const group = groupRef.current;
    if (group) {
      const targetScale = exiting
        ? 1.04
        : reducedMotion
          ? 1
          : THREE.MathUtils.clamp(elapsed / 0.45, 0.82, 1);
      const scale = THREE.MathUtils.damp(
        group.scale.x,
        targetScale,
        8,
        clampedDelta,
      );
      group.scale.setScalar(scale);

      const baseRotX = 0.08;
      const baseRotY = -0.22;
      const baseRotZ = -0.14;

      const floatY = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.04;
      group.position.y = THREE.MathUtils.damp(
        group.position.y,
        floatY,
        6,
        clampedDelta,
      );

      const targetX =
        baseRotX + THREE.MathUtils.degToRad(pointerRotation.rotateXDeg);
      const targetY =
        baseRotY + THREE.MathUtils.degToRad(pointerRotation.rotateYDeg);
      const targetZ =
        baseRotZ + (reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.015);

      group.rotation.x = THREE.MathUtils.damp(
        group.rotation.x,
        targetX,
        7,
        clampedDelta,
      );
      group.rotation.y = THREE.MathUtils.damp(
        group.rotation.y,
        targetY,
        7,
        clampedDelta,
      );
      group.rotation.z = THREE.MathUtils.damp(
        group.rotation.z,
        targetZ,
        7,
        clampedDelta,
      );
    }

    if (ringRef.current) {
      ringRef.current.rotation.z = elapsed * (reducedMotion ? 0 : 0.14);
      ringRef.current.rotation.x =
        1.08 + THREE.MathUtils.degToRad(pointerRotation.rotateXDeg * 0.45);
      ringRef.current.rotation.y =
        -0.22 + THREE.MathUtils.degToRad(pointerRotation.rotateYDeg * 0.45);
    }

    if (sweepLightRef.current) {
      const sweepX = reducedMotion ? 0.65 : Math.sin(elapsed * 1.35) * 2.1;
      sweepLightRef.current.position.set(sweepX, 0.55, 2.2);
    }
  });

  return (
    <>
      <pointLight
        ref={sweepLightRef}
        position={[0.6, 0.55, 2.2]}
        intensity={light ? 2.4 : 4.2}
        distance={7.5}
        color={light ? '#fff6e0' : '#f2d399'}
      />

      <mesh
        ref={ringRef}
        geometry={geometries.ringGeo}
        material={materials.ringMat}
        position={[0, 0, -0.42]}
      />

      <group ref={groupRef} scale={[0.92, 0.92, 0.92]}>
        <mesh geometry={geometries.outerGeo} material={materials.rimMat} />
        <mesh geometry={geometries.innerGeo} material={materials.faceMat} />

        {/* Perforation seam matching favicon SVG */}
        {PERFORATION_Y.map((y) => (
          <group key={y}>
            <mesh
              geometry={geometries.perfGeo}
              material={materials.detailMat}
              position={[-0.36, y, 0.068]}
            />
            <mesh
              geometry={geometries.perfGeo}
              material={materials.detailMat}
              position={[-0.36, y, -0.068]}
            />
          </group>
        ))}

        {/* Architectural admission crest accents on ticket right stub */}
        <mesh
          geometry={geometries.accentGeo}
          material={materials.detailMat}
          position={[0.38, 0.16, 0.068]}
        />
        <mesh
          geometry={geometries.subtleBarGeo}
          material={materials.detailMat}
          position={[0.23, -0.06, 0.068]}
        />
      </group>
    </>
  );
}
