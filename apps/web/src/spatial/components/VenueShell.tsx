import { useMemo } from 'react';

import type { ExperienceMode } from '../experience-mode.tsx';
import type { VenueConfig } from '../venue-engine.ts';

export function VenueShell({
  config,
  mode,
  dimmedForShow = false,
}: {
  config: VenueConfig;
  mode: ExperienceMode;
  dimmedForShow?: boolean;
}) {
  const { width, depth, height } = config.dimensions;
  const openAir =
    config.venueType === 'festival' || config.venueType === 'sports';

  const wallBars = useMemo(() => {
    const count = config.lighting.wallBars;
    if (count <= 0 || openAir) return [];
    const halfCount = Math.max(1, Math.floor(count / 2));
    const items: Array<{ id: string; x: number; z: number }> = [];
    const span = depth * 0.76;
    for (let i = 0; i < halfCount; i += 1) {
      const ratio = halfCount === 1 ? 0.5 : i / (halfCount - 1);
      const z = -span * 0.5 + ratio * span;
      items.push({
        id: `left-bar-${i}`,
        x: -width * 0.49,
        z,
      });
      items.push({
        id: `right-bar-${i}`,
        x: width * 0.49,
        z,
      });
    }
    return items;
  }, [config.lighting.wallBars, depth, openAir, width]);

  const barEmissive = dimmedForShow ? 0.45 : 1.35;

  return (
    <group name="venue-shell">
      {/* Main architectural floor with restrained obsidian reflection */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow={mode === 'cinematic'}
      >
        <planeGeometry args={[width * 1.35, depth * 1.35]} />
        <meshStandardMaterial
          color={config.materials.floorHex}
          roughness={
            mode === 'cinematic' ? config.materials.floorRoughness : 0.55
          }
          metalness={mode === 'cinematic' ? 0.52 : 0.25}
        />
      </mesh>

      {!openAir && (
        <>
          {/* Left & Right obsidian acoustic walls */}
          <mesh position={[-width * 0.5, height * 0.5, 0]}>
            <boxGeometry args={[0.35, height, depth]} />
            <meshStandardMaterial
              color={config.materials.shellHex}
              roughness={0.82}
              metalness={0.18}
            />
          </mesh>
          <mesh position={[width * 0.5, height * 0.5, 0]}>
            <boxGeometry args={[0.35, height, depth]} />
            <meshStandardMaterial
              color={config.materials.shellHex}
              roughness={0.82}
              metalness={0.18}
            />
          </mesh>

          {/* Front & Rear walls */}
          <mesh position={[0, height * 0.5, -depth * 0.5]}>
            <boxGeometry args={[width, height, 0.4]} />
            <meshStandardMaterial
              color="#06060C"
              roughness={0.9}
              metalness={0.12}
            />
          </mesh>
          <mesh position={[0, height * 0.5, depth * 0.5]}>
            <boxGeometry args={[width, height, 0.4]} />
            <meshStandardMaterial
              color={config.materials.shellHex}
              roughness={0.86}
              metalness={0.15}
            />
          </mesh>

          {/* Acoustic ribbed ceiling */}
          <mesh position={[0, height, 0]}>
            <boxGeometry args={[width, 0.3, depth]} />
            <meshStandardMaterial
              color="#07070E"
              roughness={0.9}
              metalness={0.2}
            />
          </mesh>
        </>
      )}

      {/* Brushed titanium architectural wall ribs & vertical wall light bars */}
      {wallBars.map((bar) => (
        <group key={bar.id} position={[bar.x, height * 0.46, bar.z]}>
          <mesh>
            <boxGeometry args={[0.16, height * 0.76, 0.24]} />
            <meshStandardMaterial
              color={config.materials.trimHex}
              roughness={0.38}
              metalness={0.78}
            />
          </mesh>
          <mesh position={[bar.x < 0 ? 0.09 : -0.09, 0, 0]}>
            <boxGeometry args={[0.04, height * 0.68, 0.07]} />
            <meshStandardMaterial
              color={config.lighting.keyColor}
              emissive={config.lighting.keyColor}
              emissiveIntensity={barEmissive}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
