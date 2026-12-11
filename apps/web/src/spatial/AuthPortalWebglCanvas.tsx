import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';

export type PortalDoorState = 'closed' | 'authenticating' | 'open';

function ArchitecturalDoors({
  doorState,
  destinationRole,
  reducedMotion,
}: {
  doorState: PortalDoorState;
  destinationRole: 'CUSTOMER' | 'ADMIN';
  reducedMotion: boolean;
}) {
  const leftDoorRef = useRef<THREE.Group>(null);
  const rightDoorRef = useRef<THREE.Group>(null);

  const targetOffset =
    doorState === 'open' ? 1.55 : doorState === 'authenticating' ? 0.14 : 0.02;
  const seamColor = destinationRole === 'ADMIN' ? '#22D3EE' : '#7C3AED';
  const innerGlow = destinationRole === 'ADMIN' ? '#22C55E' : '#C6A6FF';

  useFrame((_state, delta) => {
    const left = leftDoorRef.current;
    const right = rightDoorRef.current;
    if (!left || !right) return;

    if (reducedMotion) {
      left.position.x = -0.82 - targetOffset;
      right.position.x = 0.82 + targetOffset;
      return;
    }

    const speed = Math.min(1, delta * 5.5);
    left.position.x += (-0.82 - targetOffset - left.position.x) * speed;
    right.position.x += (0.82 + targetOffset - right.position.x) * speed;
  });

  return (
    <group name="architectural-entrance-doors">
      <ambientLight intensity={0.38} color="#E6E0FA" />
      <directionalLight position={[4, 6, 6]} intensity={1.15} color="#F5F5F7" />
      <pointLight
        position={[0, 1.8, -1.6]}
        intensity={doorState === 'open' ? 16 : 8}
        color={innerGlow}
        distance={14}
      />

      {/* Reflective obsidian threshold floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.55, 0]}>
        <planeGeometry args={[14, 12]} />
        <meshStandardMaterial
          color="#0D0C16"
          roughness={0.24}
          metalness={0.58}
        />
      </mesh>

      {/* Brushed titanium portal arch frame */}
      <mesh position={[-1.85, 0.2, 0]}>
        <boxGeometry args={[0.38, 3.6, 0.52]} />
        <meshStandardMaterial
          color="#6E7689"
          roughness={0.34}
          metalness={0.82}
        />
      </mesh>
      <mesh position={[1.85, 0.2, 0]}>
        <boxGeometry args={[0.38, 3.6, 0.52]} />
        <meshStandardMaterial
          color="#6E7689"
          roughness={0.34}
          metalness={0.82}
        />
      </mesh>
      <mesh position={[0, 2.08, 0]}>
        <boxGeometry args={[4.15, 0.38, 0.56]} />
        <meshStandardMaterial
          color="#6E7689"
          roughness={0.34}
          metalness={0.82}
        />
      </mesh>

      {/* Inner destination chamber halo */}
      <mesh position={[0, 0.2, -1.8]}>
        <planeGeometry args={[3.4, 3.4]} />
        <meshStandardMaterial
          color={innerGlow}
          emissive={seamColor}
          emissiveIntensity={doorState === 'open' ? 1.7 : 0.75}
        />
      </mesh>

      {/* Twin obsidian & brushed-titanium doors */}
      <group ref={leftDoorRef} position={[-0.84, 0.18, 0]}>
        <mesh>
          <boxGeometry args={[1.62, 3.38, 0.22]} />
          <meshStandardMaterial
            color="#13121E"
            roughness={0.42}
            metalness={0.62}
          />
        </mesh>
        <mesh position={[0.78, 0, 0.12]}>
          <boxGeometry args={[0.05, 3.1, 0.04]} />
          <meshStandardMaterial
            color={innerGlow}
            emissive={seamColor}
            emissiveIntensity={1.65}
          />
        </mesh>
      </group>

      <group ref={rightDoorRef} position={[0.84, 0.18, 0]}>
        <mesh>
          <boxGeometry args={[1.62, 3.38, 0.22]} />
          <meshStandardMaterial
            color="#13121E"
            roughness={0.42}
            metalness={0.62}
          />
        </mesh>
        <mesh position={[-0.78, 0, 0.12]}>
          <boxGeometry args={[0.05, 3.1, 0.04]} />
          <meshStandardMaterial
            color={innerGlow}
            emissive={seamColor}
            emissiveIntensity={1.65}
          />
        </mesh>
      </group>
    </group>
  );
}

export default function AuthPortalWebglCanvas({
  doorState,
  destinationRole,
  reducedMotion,
}: {
  doorState: PortalDoorState;
  destinationRole: 'CUSTOMER' | 'ADMIN';
  reducedMotion: boolean;
}) {
  return (
    <div className="auth-portal-canvas">
      <Canvas
        dpr={[1, 1.5]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: [0, 0.35, 5.4], fov: 44, near: 0.1, far: 50 }}
      >
        <color attach="background" args={['#08080F']} />
        <ArchitecturalDoors
          doorState={doorState}
          destinationRole={destinationRole}
          reducedMotion={reducedMotion}
        />
      </Canvas>
    </div>
  );
}
