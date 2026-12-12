import { useMemo } from 'react';
import * as THREE from 'three';

import type { AisleConfig } from '../venue-engine.ts';

export function AisleLights({ aisles }: { aisles: readonly AisleConfig[] }) {
  const segments = useMemo(() => {
    return aisles.map((aisle) => {
      const start = new THREE.Vector3(...aisle.start);
      const end = new THREE.Vector3(...aisle.end);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const dir = end.clone().sub(start);
      const length = dir.length();
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        dir.clone().normalize(),
      );
      const euler = new THREE.Euler().setFromQuaternion(quat);
      return {
        aisle,
        mid: [mid.x, mid.y + 0.03, mid.z] as [number, number, number],
        rotation: [euler.x, euler.y, euler.z] as [number, number, number],
        length,
      };
    });
  }, [aisles]);

  return (
    <group name="aisle-lights">
      {segments.map(({ aisle, mid, rotation, length }) => (
        <group key={aisle.id} position={mid} rotation={rotation}>
          <mesh>
            <boxGeometry args={[aisle.width, 0.04, length]} />
            <meshStandardMaterial
              color="#191728"
              roughness={0.62}
              metalness={0.3}
            />
          </mesh>
          {aisle.illuminated && (
            <>
              <mesh position={[-aisle.width * 0.45, 0.028, 0]}>
                <boxGeometry args={[0.045, 0.02, length * 0.98]} />
                <meshStandardMaterial
                  color="#C6A6FF"
                  emissive="#7C3AED"
                  emissiveIntensity={1.65}
                />
              </mesh>
              <mesh position={[aisle.width * 0.45, 0.028, 0]}>
                <boxGeometry args={[0.045, 0.02, length * 0.98]} />
                <meshStandardMaterial
                  color="#C6A6FF"
                  emissive="#7C3AED"
                  emissiveIntensity={1.65}
                />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
}
