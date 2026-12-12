import type { BalconyConfig } from '../venue-engine.ts';

export function BalconyStructure({
  balconies,
}: {
  balconies: readonly BalconyConfig[];
}) {
  if (balconies.length === 0) return null;

  return (
    <group name="balcony-structures">
      {balconies.map((balcony) => (
        <group key={balcony.id} position={balcony.position}>
          {/* Structural cantilevered balcony slab */}
          <mesh position={[0, -0.22, 0]}>
            <boxGeometry args={[balcony.width, 0.42, balcony.depth]} />
            <meshStandardMaterial
              color="#151421"
              roughness={0.65}
              metalness={0.34}
            />
          </mesh>
          {/* Brushed titanium front balustrade + subtle platinum edge */}
          <mesh position={[0, 0.34, -balcony.depth * 0.48]}>
            <boxGeometry args={[balcony.width, 0.68, 0.12]} />
            <meshStandardMaterial
              color="#2A2B3B"
              roughness={0.35}
              metalness={0.76}
            />
          </mesh>
          <mesh position={[0, 0.7, -balcony.depth * 0.48]}>
            <boxGeometry args={[balcony.width, 0.05, 0.14]} />
            <meshStandardMaterial
              color="#C6A6FF"
              emissive="#7C3AED"
              emissiveIntensity={0.85}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
