import { useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import type { ExperienceMode } from '../experience-mode.tsx';
import type { VenueType } from '../venue-engine.ts';

export function StageEffects({
  venueType,
  mode,
  intenseLighting,
  reducedMotion,
}: {
  venueType: VenueType;
  mode: ExperienceMode;
  intenseLighting: boolean;
  reducedMotion: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);

  const showParticles =
    mode === 'cinematic' &&
    intenseLighting &&
    !reducedMotion &&
    (venueType === 'concert' || venueType === 'festival');

  const particleGeometry = useMemo(() => {
    const count = 120;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      // Deterministic Halton-like distribution so renders remain reproducible
      const u = ((i * 73) % count) / count - 0.5;
      const v = ((i * 41) % count) / count;
      const w = ((i * 29) % count) / count - 0.5;
      positions[i * 3] = u * 26;
      positions[i * 3 + 1] = 1.2 + v * 11;
      positions[i * 3 + 2] = w * 24;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => {
    return () => particleGeometry.dispose();
  }, [particleGeometry]);

  useFrame((state) => {
    if (!showParticles || !pointsRef.current) return;
    pointsRef.current.rotation.y = state.clock.elapsedTime * 0.04;
    pointsRef.current.position.y =
      Math.sin(state.clock.elapsedTime * 0.45) * 0.35;
  });

  return (
    <>
      {showParticles && (
        <points ref={pointsRef} geometry={particleGeometry}>
          <pointsMaterial
            size={0.14}
            color="#C6A6FF"
            transparent
            opacity={0.55}
            sizeAttenuation
          />
        </points>
      )}
      {mode === 'cinematic' && (
        <EffectComposer multisampling={0}>
          <Bloom
            intensity={0.34}
            luminanceThreshold={0.78}
            luminanceSmoothing={0.28}
            mipmapBlur
          />
        </EffectComposer>
      )}
    </>
  );
}
