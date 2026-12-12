import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';

import { ScreenDisplay } from './ScreenDisplay.tsx';
import type { FocalGeometryConfig, VenueType } from '../venue-engine.ts';

export function StageStructure({
  focal,
  venueType,
  eventTitle,
  animate,
}: {
  focal: FocalGeometryConfig;
  venueType: VenueType;
  eventTitle: string;
  animate: boolean;
}) {
  const leftCurtainRef = useRef<THREE.Mesh>(null);
  const rightCurtainRef = useRef<THREE.Mesh>(null);
  const actorARef = useRef<THREE.Mesh>(null);
  const actorBRef = useRef<THREE.Mesh>(null);
  const ballRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!animate) return;
    const t = state.clock.elapsedTime;

    // Theatre curtains smoothly open & gently breathe
    if (venueType === 'theatre') {
      const openRatio = 0.62 + 0.16 * Math.sin(t * 0.45);
      const halfSpan = focal.width * 0.48;
      if (leftCurtainRef.current) {
        leftCurtainRef.current.position.x = -halfSpan * openRatio;
        leftCurtainRef.current.scale.x = Math.max(0.24, 1 - openRatio * 0.68);
      }
      if (rightCurtainRef.current) {
        rightCurtainRef.current.position.x = halfSpan * openRatio;
        rightCurtainRef.current.scale.x = Math.max(0.24, 1 - openRatio * 0.68);
      }
      if (actorARef.current) {
        actorARef.current.position.x = Math.sin(t * 0.7) * 2.4;
      }
      if (actorBRef.current) {
        actorBRef.current.position.x = -Math.cos(t * 0.55) * 2.1;
      }
    }

    // Sports field animated tactical play indicator
    if (venueType === 'sports' && ballRef.current) {
      ballRef.current.position.x = Math.sin(t * 0.85) * (focal.width * 0.34);
      ballRef.current.position.z = Math.cos(t * 1.15) * (focal.depth * 0.28);
      ballRef.current.position.y = 0.32 + Math.abs(Math.sin(t * 2.6)) * 0.75;
    }
  });

  if (focal.kind === 'curved-screen') {
    return (
      <ScreenDisplay
        focal={focal}
        title={eventTitle}
        venueType={venueType}
        animate={animate}
      />
    );
  }

  if (focal.kind === 'keynote-stage') {
    return (
      <group name="conference-keynote-stage">
        <ScreenDisplay
          focal={{
            ...focal,
            position: [
              focal.position[0],
              focal.position[1] + 3.4,
              focal.position[2] - 1.2,
            ],
            curvature: 0.08,
          }}
          title={eventTitle}
          venueType="conference"
          animate={animate}
        />
        <mesh position={focal.position}>
          <boxGeometry args={[focal.width, 0.9, focal.depth]} />
          <meshStandardMaterial
            color="#171625"
            roughness={0.42}
            metalness={0.48}
          />
        </mesh>
        {/* Brushed titanium speaker lectern */}
        <mesh
          position={[
            focal.position[0] - 2.6,
            focal.position[1] + 1.05,
            focal.position[2] + 0.9,
          ]}
        >
          <boxGeometry args={[0.72, 1.2, 0.52]} />
          <meshStandardMaterial
            color="#8E96A8"
            roughness={0.32}
            metalness={0.82}
          />
        </mesh>
      </group>
    );
  }

  if (focal.kind === 'proscenium-stage') {
    return (
      <group position={focal.position} name="theatre-proscenium-stage">
        {/* Warm hardwood dark stage deck */}
        <mesh position={[0, -0.45, 0]}>
          <boxGeometry args={[focal.width, 0.95, focal.depth]} />
          <meshStandardMaterial
            color="#201622"
            roughness={0.44}
            metalness={0.22}
          />
        </mesh>
        {/* Golden proscenium arch frame */}
        <mesh position={[-focal.width * 0.52, focal.height * 0.45, 1.8]}>
          <boxGeometry args={[0.9, focal.height, 0.9]} />
          <meshStandardMaterial
            color="#8C6A3D"
            roughness={0.34}
            metalness={0.72}
          />
        </mesh>
        <mesh position={[focal.width * 0.52, focal.height * 0.45, 1.8]}>
          <boxGeometry args={[0.9, focal.height, 0.9]} />
          <meshStandardMaterial
            color="#8C6A3D"
            roughness={0.34}
            metalness={0.72}
          />
        </mesh>
        <mesh position={[0, focal.height * 0.94, 1.8]}>
          <boxGeometry args={[focal.width * 1.1, 0.85, 0.95]} />
          <meshStandardMaterial
            color="#8C6A3D"
            roughness={0.34}
            metalness={0.72}
          />
        </mesh>
        {/* Animated opening curtains */}
        <mesh
          ref={leftCurtainRef}
          position={[-focal.width * 0.34, focal.height * 0.44, 1.5]}
        >
          <boxGeometry args={[focal.width * 0.36, focal.height * 0.88, 0.28]} />
          <meshStandardMaterial
            color="#5A1838"
            roughness={0.78}
            metalness={0.08}
          />
        </mesh>
        <mesh
          ref={rightCurtainRef}
          position={[focal.width * 0.34, focal.height * 0.44, 1.5]}
        >
          <boxGeometry args={[focal.width * 0.36, focal.height * 0.88, 0.28]} />
          <meshStandardMaterial
            color="#5A1838"
            roughness={0.78}
            metalness={0.08}
          />
        </mesh>
        {/* Scenic abstract arches & performer silhouettes */}
        <mesh position={[0, focal.height * 0.36, -1.6]}>
          <torusGeometry args={[2.8, 0.14, 12, 36, Math.PI]} />
          <meshStandardMaterial
            color="#F59E0B"
            emissive="#F59E0B"
            emissiveIntensity={1.1}
          />
        </mesh>
        <mesh ref={actorARef} position={[-1.4, 0.95, -0.3]}>
          <capsuleGeometry args={[0.26, 1.15, 6, 12]} />
          <meshStandardMaterial color="#100D18" roughness={0.6} />
        </mesh>
        <mesh ref={actorBRef} position={[1.4, 0.95, -0.7]}>
          <capsuleGeometry args={[0.26, 1.15, 6, 12]} />
          <meshStandardMaterial color="#1A1328" roughness={0.6} />
        </mesh>
        {/* Warm golden footlight bar */}
        <mesh position={[0, 0.06, focal.depth * 0.46]}>
          <boxGeometry args={[focal.width * 0.84, 0.08, 0.12]} />
          <meshStandardMaterial
            color="#FCD34D"
            emissive="#F59E0B"
            emissiveIntensity={1.55}
          />
        </mesh>
      </group>
    );
  }

  if (focal.kind === 'stadium-field') {
    return (
      <group position={focal.position} name="sports-stadium-field">
        {focal.hasRunningTrack && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry
              args={[
                Math.min(focal.width, focal.depth) * 0.46,
                Math.max(focal.width, focal.depth) * 0.62,
                48,
              ]}
            />
            <meshStandardMaterial color="#5B2333" roughness={0.78} />
          </mesh>
        )}
        {/* Turf pitch */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
          <planeGeometry args={[focal.width, focal.depth]} />
          <meshStandardMaterial color="#134E32" roughness={0.76} />
        </mesh>
        {/* Crisp pitch boundary & centre markings */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
          <ringGeometry args={[2.55, 2.7, 36]} />
          <meshBasicMaterial color="#F5F5F7" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
          <planeGeometry args={[0.14, focal.depth * 0.94]} />
          <meshBasicMaterial color="#F5F5F7" />
        </mesh>
        {/* Suspended central scoreboard */}
        <group position={[0, 12.6, 0]}>
          <mesh>
            <boxGeometry args={[6.2, 2.3, 3.8]} />
            <meshStandardMaterial
              color="#141320"
              roughness={0.36}
              metalness={0.75}
            />
          </mesh>
          <mesh position={[0, 0, 1.93]}>
            <planeGeometry args={[5.6, 1.8]} />
            <meshStandardMaterial
              color="#22D3EE"
              emissive="#7C3AED"
              emissiveIntensity={1.25}
            />
          </mesh>
        </group>
        {/* Corner stadium floodlight towers */}
        {[
          [-focal.width * 0.68, -focal.depth * 0.68],
          [focal.width * 0.68, -focal.depth * 0.68],
          [-focal.width * 0.68, focal.depth * 0.68],
          [focal.width * 0.68, focal.depth * 0.68],
        ].map(([tx, tz], index) => (
          <group key={`tower-${index}`} position={[tx!, 0, tz!]}>
            <mesh position={[0, 8.5, 0]}>
              <cylinderGeometry args={[0.22, 0.34, 17, 8]} />
              <meshStandardMaterial
                color="#6D7486"
                metalness={0.8}
                roughness={0.35}
              />
            </mesh>
            <mesh position={[0, 17.2, 0]}>
              <boxGeometry args={[2.2, 1.1, 0.45]} />
              <meshStandardMaterial
                color="#F5F5F7"
                emissive="#E0F2FE"
                emissiveIntensity={2.1}
              />
            </mesh>
          </group>
        ))}
        {/* Live tactical ball indicator */}
        <mesh ref={ballRef} position={[0, 0.35, 0]}>
          <sphereGeometry args={[0.28, 16, 16]} />
          <meshStandardMaterial
            color="#F5F5F7"
            emissive="#22C55E"
            emissiveIntensity={1.2}
          />
        </mesh>
      </group>
    );
  }

  // Concert Arena monumental stage OR Festival multi-stage grounds
  return (
    <group name="arena-or-festival-stage">
      <group position={focal.position}>
        <mesh position={[0, 0.65, 0]}>
          <boxGeometry args={[focal.width, 1.3, focal.depth]} />
          <meshStandardMaterial
            color="#12111D"
            roughness={0.36}
            metalness={0.62}
          />
        </mesh>
        {/* Stage catwalk thrust */}
        <mesh position={[0, 0.58, focal.depth * 0.72]}>
          <boxGeometry args={[3.1, 1.16, focal.depth * 0.62]} />
          <meshStandardMaterial
            color="#181628"
            roughness={0.35}
            metalness={0.68}
          />
        </mesh>
        {/* Panoramic LED backdrop */}
        <ScreenDisplay
          focal={{
            ...focal,
            position: [0, focal.height * 0.54 + 1.1, -focal.depth * 0.42],
            curvature: 0.16,
          }}
          title={eventTitle}
          venueType={venueType}
          animate={animate}
        />
        {/* Overhead titanium lighting truss */}
        <mesh position={[0, focal.height + 1.7, 0]}>
          <boxGeometry args={[focal.width * 1.08, 0.36, 0.36]} />
          <meshStandardMaterial
            color="#8E96A8"
            metalness={0.85}
            roughness={0.3}
          />
        </mesh>
      </group>

      {/* Festival secondary stages & decorative installations */}
      {focal.secondaryStages?.map((stage) => (
        <group key={stage.id} position={stage.position}>
          <mesh position={[0, 0.45, 0]}>
            <boxGeometry args={[stage.width, 0.9, stage.depth]} />
            <meshStandardMaterial
              color="#151422"
              roughness={0.42}
              metalness={0.55}
            />
          </mesh>
          <mesh position={[0, 3.2, 0]}>
            <torusGeometry args={[stage.width * 0.42, 0.16, 10, 32, Math.PI]} />
            <meshStandardMaterial
              color={stage.accentHex}
              emissive={stage.accentHex}
              emissiveIntensity={1.5}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
