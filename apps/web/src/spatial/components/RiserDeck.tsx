import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import type { GeneratedRiser } from '../venue-engine.ts';

export function RiserDeck({ risers }: { risers: readonly GeneratedRiser[] }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const boxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  useEffect(() => {
    return () => boxGeo.dispose();
  }, [boxGeo]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || risers.length === 0) return;
    const dummy = new THREE.Object3D();
    risers.forEach((riser, idx) => {
      dummy.position.set(
        riser.position[0],
        riser.position[1],
        riser.position[2],
      );
      dummy.rotation.set(0, riser.rotationY, 0);
      dummy.scale.set(riser.width, riser.height, riser.depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [risers]);

  if (risers.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[boxGeo, undefined, risers.length]}
      receiveShadow
      name="riser-decks"
    >
      <meshStandardMaterial color="#14131F" roughness={0.72} metalness={0.24} />
    </instancedMesh>
  );
}
