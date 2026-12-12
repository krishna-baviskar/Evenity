import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';

import type { ExperienceMode } from '../experience-mode.tsx';
import type { VenueConfig } from '../venue-engine.ts';

export function LightingRig({
  config,
  mode,
  intenseLighting,
  dimmedForShow = false,
}: {
  config: VenueConfig;
  mode: ExperienceMode;
  intenseLighting: boolean;
  dimmedForShow?: boolean;
}) {
  const beamGroupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!intenseLighting || mode !== 'cinematic' || !beamGroupRef.current) {
      return;
    }
    // Smooth continuous sweep — no rapid strobes
    const t = state.clock.elapsedTime;
    beamGroupRef.current.children.forEach((child, idx) => {
      child.rotation.z = Math.sin(t * 0.65 + idx * 1.1) * 0.28;
      child.rotation.x = 0.35 + Math.cos(t * 0.5 + idx * 0.8) * 0.16;
    });
  });

  const ambientBase = dimmedForShow
    ? config.lighting.ambientIntensity * 0.52
    : config.lighting.ambientIntensity;

  const showVolumetricCones =
    intenseLighting &&
    mode === 'cinematic' &&
    config.lighting.spotlightCount > 0 &&
    (config.venueType === 'concert' ||
      config.venueType === 'festival' ||
      config.venueType === 'theatre');

  return (
    <group name="venue-lighting-rig">
      <ambientLight intensity={ambientBase} color="#DFD8F7" />
      <hemisphereLight
        color={config.lighting.keyColor}
        groundColor="#090910"
        intensity={dimmedForShow ? 0.36 : 0.58}
      />

      {/* Primary architectural key light */}
      <directionalLight
        position={[8, config.dimensions.height * 0.9, 10]}
        intensity={dimmedForShow ? 0.62 : 1.05}
        color="#F5F5F7"
        castShadow={mode === 'cinematic'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Screen / Stage bounce illumination */}
      <pointLight
        position={[
          config.focalGeometry.position[0],
          config.focalGeometry.position[1] + 1.4,
          config.focalGeometry.position[2] + 3.2,
        ]}
        intensity={mode === 'cinematic' ? 18 : 11}
        distance={config.dimensions.depth * 0.95}
        decay={1.6}
        color={config.lighting.keyColor}
      />
      <pointLight
        position={[
          config.focalGeometry.position[0],
          config.focalGeometry.position[1] + 2.5,
          config.focalGeometry.position[2] + 6.5,
        ]}
        intensity={mode === 'cinematic' ? 10 : 6}
        distance={config.dimensions.depth * 0.8}
        decay={1.7}
        color={config.lighting.accentColor}
      />

      {/* Smooth volumetric-style spotlight cones for live stage environments */}
      {showVolumetricCones && (
        <group
          ref={beamGroupRef}
          position={[
            config.focalGeometry.position[0],
            config.focalGeometry.position[1] +
              config.focalGeometry.height +
              1.2,
            config.focalGeometry.position[2] + 0.5,
          ]}
        >
          {Array.from({
            length: Math.min(6, config.lighting.spotlightCount),
          }).map((_, index, list) => {
            const ratio =
              list.length === 1 ? 0 : index / (list.length - 1) - 0.5;
            const x = ratio * config.focalGeometry.width * 0.78;
            const coneColor =
              index % 2 === 0
                ? config.lighting.keyColor
                : config.lighting.accentColor;
            return (
              <mesh key={`beam-${index}`} position={[x, -4.6, 2.4]}>
                <coneGeometry args={[2.1, 11.5, 16, 1, true]} />
                <meshBasicMaterial
                  color={coneColor}
                  transparent
                  opacity={0.085}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
}
