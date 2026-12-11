import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import type {
  GeneratedSeat,
  GeneratedZone,
  HeatmapMode,
} from '../venue-engine.ts';

function resolveSeatAccentHex(
  seat: GeneratedSeat,
  options: {
    isUnavailable: boolean;
    isSelected: boolean;
    isConfirmed: boolean;
    isHovered: boolean;
    heatmapMode: HeatmapMode;
    qualityScore: number | undefined;
  },
): string {
  if (options.isConfirmed) return '#22C55E';
  if (options.isSelected) return '#EC4899';
  if (options.isUnavailable) return '#272436';

  if (options.heatmapMode === 'quality') {
    const score = options.qualityScore ?? 75;
    if (score >= 82) return '#22C55E'; // Excellent -> emerald
    if (score >= 66) return '#84CC16'; // Good -> yellow-green
    if (score >= 48) return '#F59E0B'; // Moderate -> amber
    return '#EF4444'; // Poor -> red
  }

  if (options.heatmapMode === 'availability') {
    return options.isHovered ? '#F5F5F7' : '#A855F7';
  }

  // Seating class mode: Classic lilac, Prime cyan, VIP/Recliner amber
  if (seat.classId === 'prime') return '#22D3EE';
  if (seat.classId === 'vip' || seat.classId === 'recliner') return '#F59E0B';
  return '#C6A6FF';
}

export function SeatingBlockInstanced({
  seats,
  zones,
  unavailableSeatIds,
  selectedSeatIds,
  confirmedSeatIds,
  hoveredSeatId,
  selectedZoneId,
  hoveredZoneId,
  heatmapMode = 'class',
  qualityScores,
  firstPersonMode = false,
  showCrowdAmbience = false,
  onHoverSeat,
  onSelectSeat,
  onHoverZone,
  onSelectZone,
}: {
  seats: readonly GeneratedSeat[];
  zones: readonly GeneratedZone[];
  unavailableSeatIds: ReadonlySet<string>;
  selectedSeatIds: readonly string[];
  confirmedSeatIds?: readonly string[] | undefined;
  hoveredSeatId?: string | undefined;
  selectedZoneId?: string | undefined;
  hoveredZoneId?: string | undefined;
  heatmapMode?: HeatmapMode | undefined;
  qualityScores?: ReadonlyMap<string, number> | undefined;
  firstPersonMode?: boolean | undefined;
  showCrowdAmbience?: boolean | undefined;
  onHoverSeat?: ((seat: GeneratedSeat | undefined) => void) | undefined;
  onSelectSeat?: ((seat: GeneratedSeat) => void) | undefined;
  onHoverZone?: ((zone: GeneratedZone | undefined) => void) | undefined;
  onSelectZone?: ((zone: GeneratedZone) => void) | undefined;
}) {
  const shellRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);
  const headrestRef = useRef<THREE.InstancedMesh>(null);

  const shellGeo = useMemo(() => new THREE.BoxGeometry(1, 0.24, 0.56), []);
  const backGeo = useMemo(() => new THREE.BoxGeometry(0.96, 0.62, 0.14), []);
  const headrestGeo = useMemo(
    () => new THREE.BoxGeometry(0.68, 0.11, 0.12),
    [],
  );

  useEffect(() => {
    return () => {
      shellGeo.dispose();
      backGeo.dispose();
      headrestGeo.dispose();
    };
  }, [backGeo, headrestGeo, shellGeo]);

  const selectedSet = useMemo(
    () => new Set(selectedSeatIds),
    [selectedSeatIds],
  );
  const confirmedSet = useMemo(
    () => new Set(confirmedSeatIds ?? []),
    [confirmedSeatIds],
  );

  useLayoutEffect(() => {
    const shellMesh = shellRef.current;
    const backMesh = backRef.current;
    const headrestMesh = headrestRef.current;
    if (!shellMesh || !backMesh || !headrestMesh || seats.length === 0) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const shellBase = new THREE.Color();

    seats.forEach((seat, idx) => {
      const isUnavailable = unavailableSeatIds.has(seat.id);
      const isSelected = selectedSet.has(seat.id);
      const isConfirmed = confirmedSet.has(seat.id);
      const isHovered = hoveredSeatId === seat.id && !isUnavailable;
      const liftY = isHovered ? 0.09 : isSelected || isConfirmed ? 0.04 : 0;
      const depthScale = seat.seatStyle === 'recliner' ? 1.18 : 1;

      // Seat cushion / graphite shell base
      dummy.position.set(
        seat.position[0],
        seat.position[1] + 0.22 + liftY,
        seat.position[2],
      );
      dummy.rotation.set(0, seat.rotationY, 0);
      dummy.scale.set(seat.seatWidth, 1, depthScale);
      dummy.updateMatrix();
      shellMesh.setMatrixAt(idx, dummy.matrix);

      // Seat backrest tilted slightly back
      const sinY = Math.sin(seat.rotationY);
      const cosY = Math.cos(seat.rotationY);
      dummy.position.set(
        seat.position[0] - sinY * 0.21,
        seat.position[1] + 0.54 + liftY,
        seat.position[2] - cosY * 0.21,
      );
      dummy.rotation.set(-0.12, seat.rotationY, 0);
      dummy.scale.set(seat.seatWidth, 1, 1);
      dummy.updateMatrix();
      backMesh.setMatrixAt(idx, dummy.matrix);

      // Individual illuminated headrest
      dummy.position.set(
        seat.headrestPosition[0],
        seat.headrestPosition[1] + liftY,
        seat.headrestPosition[2],
      );
      dummy.rotation.set(0, seat.rotationY, 0);
      dummy.scale.set(
        seat.seatWidth,
        firstPersonMode ? 0.55 : isHovered ? 1.25 : 1,
        1,
      );
      dummy.updateMatrix();
      headrestMesh.setMatrixAt(idx, dummy.matrix);

      const accentHex = resolveSeatAccentHex(seat, {
        isUnavailable,
        isSelected,
        isConfirmed,
        isHovered,
        heatmapMode,
        qualityScore: qualityScores?.get(seat.id),
      });
      color.set(accentHex);
      if (isHovered) {
        color.lerp(new THREE.Color('#FFFFFF'), 0.28);
      }

      if (isUnavailable) {
        shellBase.set('#14131D');
      } else if (isSelected || isConfirmed || heatmapMode === 'quality') {
        shellBase.set('#1F1B2E').lerp(color, 0.42);
      } else {
        shellBase.set('#1C1B29').lerp(color, isHovered ? 0.32 : 0.14);
      }

      shellMesh.setColorAt(idx, shellBase);
      backMesh.setColorAt(idx, shellBase);
      headrestMesh.setColorAt(idx, color);
    });

    shellMesh.instanceMatrix.needsUpdate = true;
    backMesh.instanceMatrix.needsUpdate = true;
    headrestMesh.instanceMatrix.needsUpdate = true;
    if (shellMesh.instanceColor) shellMesh.instanceColor.needsUpdate = true;
    if (backMesh.instanceColor) backMesh.instanceColor.needsUpdate = true;
    if (headrestMesh.instanceColor)
      headrestMesh.instanceColor.needsUpdate = true;
  }, [
    confirmedSet,
    firstPersonMode,
    heatmapMode,
    hoveredSeatId,
    qualityScores,
    seats,
    selectedSet,
    unavailableSeatIds,
  ]);

  const handlePointerMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (event.instanceId === undefined) return;
    const seat = seats[event.instanceId];
    if (seat) onHoverSeat?.(seat);
  };

  const handlePointerOut = () => {
    onHoverSeat?.(undefined);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.instanceId === undefined) return;
    const seat = seats[event.instanceId];
    if (seat && !unavailableSeatIds.has(seat.id)) {
      onSelectSeat?.(seat);
    }
  };

  const beamedSeats = useMemo(() => {
    if (firstPersonMode) return [];
    return seats.filter(
      (seat) => selectedSet.has(seat.id) || confirmedSet.has(seat.id),
    );
  }, [confirmedSet, firstPersonMode, seats, selectedSet]);

  return (
    <group name="seating-blocks-and-zones">
      {seats.length > 0 && (
        <>
          <instancedMesh
            ref={shellRef}
            args={[shellGeo, undefined, seats.length]}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handleClick}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial roughness={0.48} metalness={0.32} />
          </instancedMesh>

          <instancedMesh
            ref={backRef}
            args={[backGeo, undefined, seats.length]}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handleClick}
            castShadow
          >
            <meshStandardMaterial roughness={0.52} metalness={0.28} />
          </instancedMesh>

          <instancedMesh
            ref={headrestRef}
            args={[headrestGeo, undefined, seats.length]}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handleClick}
          >
            <meshStandardMaterial
              roughness={0.25}
              metalness={0.2}
              toneMapped={false}
            />
          </instancedMesh>
        </>
      )}

      {/* Restrained selection / confirmed beams — automatically hidden in first-person mode */}
      {beamedSeats.map((seat) => {
        const isConfirmed = confirmedSet.has(seat.id);
        const beamHex = isConfirmed ? '#22C55E' : '#EC4899';
        return (
          <group
            key={`beam-${seat.id}`}
            position={[
              seat.position[0],
              seat.position[1] + 1.25,
              seat.position[2],
            ]}
          >
            <mesh>
              <cylinderGeometry args={[0.04, 0.16, 1.85, 14, 1, true]} />
              <meshBasicMaterial
                color={beamHex}
                transparent
                opacity={0.34}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, -1.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.26, 0.35, 24]} />
              <meshBasicMaterial color={beamHex} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}

      {/* General Admission interactive standing / VIP viewing zones */}
      {zones.map((zone) => {
        const isSelected = selectedZoneId === zone.id;
        const isHovered = hoveredZoneId === zone.id;
        const zoneColor = isSelected
          ? '#EC4899'
          : isHovered
            ? '#F5F5F7'
            : zone.accentHex;
        return (
          <group
            key={zone.id}
            position={[
              zone.position[0],
              zone.position[1] + zone.elevation,
              zone.position[2],
            ]}
          >
            <mesh
              position={[0, 0.04, 0]}
              onPointerOver={(event) => {
                event.stopPropagation();
                onHoverZone?.(zone);
              }}
              onPointerOut={() => onHoverZone?.(undefined)}
              onClick={(event) => {
                event.stopPropagation();
                onSelectZone?.(zone);
              }}
            >
              <boxGeometry args={[zone.width, 0.08, zone.depth]} />
              <meshStandardMaterial
                color={zoneColor}
                emissive={zoneColor}
                emissiveIntensity={isSelected ? 0.58 : isHovered ? 0.42 : 0.2}
                transparent
                opacity={0.42}
                roughness={0.4}
              />
            </mesh>

            {/* Zone marker beacon */}
            {!firstPersonMode && (
              <mesh position={[0, 0.85, 0]}>
                <octahedronGeometry args={[0.26, 0]} />
                <meshStandardMaterial
                  color={zoneColor}
                  emissive={zoneColor}
                  emissiveIntensity={1.2}
                />
              </mesh>
            )}

            {/* Procedural crowd ambience silhouettes on GA floors */}
            {showCrowdAmbience &&
              Array.from({ length: 10 }).map((_, idx) => {
                const u = ((idx * 37) % 10) / 10 - 0.45;
                const w = ((idx * 53) % 10) / 10 - 0.45;
                return (
                  <mesh
                    key={`${zone.id}-crowd-${idx}`}
                    position={[
                      u * (zone.width * 0.78),
                      0.68,
                      w * (zone.depth * 0.74),
                    ]}
                  >
                    <capsuleGeometry args={[0.16, 0.72, 4, 8]} />
                    <meshStandardMaterial
                      color="#161424"
                      emissive={zone.accentHex}
                      emissiveIntensity={0.14}
                    />
                  </mesh>
                );
              })}
          </group>
        );
      })}
    </group>
  );
}
