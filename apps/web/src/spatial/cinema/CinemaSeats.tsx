import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  mergeGeometries,
  mergeVertices,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { GeneratedSeat, HeatmapMode } from '../venue-engine.ts';
import { textileGrain } from './CinemaInterior.tsx';

const dye: Record<string, string> = {
  classic: '#bdaaf1',
  prime: '#95e0e9',
  recliner: '#f5c278',
  vip: '#f5c278',
};

function cushion(
  w: number,
  h: number,
  d: number,
  r: number,
  x: number,
  y: number,
  z: number,
) {
  return new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z);
}
function piping(points: number[][], radius: number) {
  const curve = new T.CatmullRomCurve3(
    points.map(([x = 0, y = 0, z = 0]) => new T.Vector3(x, y, z)),
  );
  return new T.TubeGeometry(curve, 8, radius, 4, false).toNonIndexed();
}
function combine(parts: T.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  if (!merged) throw new Error('Could not assemble the cinema seat.');
  const indexed = mergeVertices(merged);
  merged.dispose();
  return indexed;
}
// A waisted back with a rounded shoulder, lumbar curve and swept side bolsters.
function backrest(
  width: number,
  height: number,
  depth: number,
  offset: number,
) {
  const silhouette = new T.Shape();
  silhouette.moveTo(-0.29, 0.02);
  silhouette.quadraticCurveTo(-0.45, 0.04, -0.44, 0.24);
  silhouette.bezierCurveTo(-0.41, 0.48, -0.56, 0.7, -0.49, 0.88);
  silhouette.quadraticCurveTo(-0.47, 1, -0.27, 1);
  silhouette.bezierCurveTo(-0.1, 1.035, 0.1, 1.035, 0.27, 1);
  silhouette.quadraticCurveTo(0.47, 1, 0.49, 0.88);
  silhouette.bezierCurveTo(0.56, 0.7, 0.41, 0.48, 0.44, 0.24);
  silhouette.quadraticCurveTo(0.45, 0.04, 0.29, 0.02);
  silhouette.closePath();
  const mesh = new T.ExtrudeGeometry(silhouette, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.021,
    bevelSize: 0.027,
    bevelSegments: 2,
    curveSegments: 4,
  });
  const pos = mesh.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    pos.setXYZ(
      i,
      x * width,
      0.29 + y * height,
      pos.getZ(i) + offset - y * 0.13 + x * x * 0.21,
    );
  }
  mesh.computeVertexNormals();
  return mesh;
}
function seatModel(premium: boolean) {
  const width = premium ? 0.7 : 0.61,
    height = premium ? 0.63 : 0.59;
  const squab = cushion(
    width,
    0.18,
    premium ? 0.64 : 0.53,
    0.081,
    0,
    0.37,
    0.045,
  );
  const tip = 0.29 + height;
  const parts = [
    squab,
    backrest(width, height, 0.085, -0.13),
    cushion(width * 0.83, 0.2, 0.16, 0.068, 0, tip + 0.033, -0.2),
  ];
  const shell = [
    backrest(width * 1.025, height * 0.975, 0.056, -0.177),
    cushion(width * 0.94, 0.12, 0.51, 0.05, 0, 0.25, 0.025),
    cushion(0.22, 0.22, 0.23, 0.042, 0, 0.155, -0.02),
    cushion(0.48, 0.054, 0.41, 0.026, 0, 0.031, -0.014),
  ];
  const trim: T.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const x = sign * (width * 0.5 + 0.051);
    parts.push(
      cushion(
        premium ? 0.14 : 0.107,
        0.11,
        premium ? 0.61 : 0.51,
        0.047,
        x,
        0.525,
        0.025,
      ),
    );
    shell.push(cushion(0.084, 0.22, 0.32, 0.036, x, 0.395, -0.033));
    trim.push(cushion(0.095, 0.018, 0.34, 0.008, x, 0.464, 0.034));
    if (premium) {
      const ring = new T.TorusGeometry(0.035, 0.008, 5, 14).toNonIndexed();
      ring.rotateX(Math.PI / 2).translate(x, 0.581, 0.205);
      trim.push(ring);
    }
  }
  const seamZ = -0.284,
    topY = tip + 0.04;
  const seams = [
    piping(
      [
        [-width * 0.39, 0.57, -0.204],
        [-width * 0.2, 0.54, -0.245],
        [0, 0.534, -0.255],
        [width * 0.2, 0.54, -0.245],
        [width * 0.39, 0.57, -0.204],
      ],
      0.009,
    ),
    piping(
      [
        [-width * 0.34, 0.32, 0.337],
        [0, 0.316, 0.345],
        [width * 0.34, 0.32, 0.337],
      ],
      0.009,
    ),
  ];
  for (const s of [-1, 1])
    seams.push(
      piping(
        [
          [width * 0.3 * s, 0.43, -0.193],
          [width * 0.34 * s, 0.57, -0.213],
          [width * 0.38 * s, 0.72, -0.243],
          [width * 0.34 * s, 0.81, -0.269],
        ],
        0.005,
      ),
    );
  const strip = cushion(width * 0.66, 0.043, 0.032, 0.015, 0, topY, seamZ);
  return {
    fabric: combine(parts),
    shell: combine(shell),
    trim: combine(trim),
    seam: combine(seams),
    strip,
    halo: new T.PlaneGeometry(width * 1.03, 0.2)
      .rotateY(Math.PI)
      .translate(0, topY, seamZ - 0.019),
    hitArea: new T.BoxGeometry(width + 0.13, tip + 0.12, 0.64).translate(
      0,
      (tip + 0.12) / 2,
      0,
    ),
  };
}
type Model = ReturnType<typeof seatModel>;
interface SeatProps {
  seats: GeneratedSeat[];
  selected?: readonly string[] | undefined;
  confirmed?: readonly string[] | undefined;
  unavailable: ReadonlySet<string>;
  hovered: string | undefined;
  mode: HeatmapMode;
  scores?: ReadonlyMap<string, number> | undefined;
  light: boolean;
  streamlined: boolean;
  inspect?: ((seat: GeneratedSeat | undefined) => void) | undefined;
  select?: ((seat: GeneratedSeat) => void) | undefined;
}

function SeatBank({ model, inspect, ...p }: SeatProps & { model: Model }) {
  const root = useRef<T.Group>(null);
  const lamps = useRef<T.InstancedMesh>(null);
  const halos = useRef<T.InstancedMesh>(null);
  const grain = useMemo(textileGrain, []);
  const shades = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,.78)');
    grad.addColorStop(0.52, 'rgba(0,0,0,.52)');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const contact = new T.CanvasTexture(canvas),
      footprint = new T.PlaneGeometry(0.94, 0.93)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.008, 0);
    const pixels = new Uint8Array(64 * 24 * 4);
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 64; x++) {
        const dx = Math.max(0, Math.abs(x - 31.5) - 16) / 10;
        const dy = (y - 11.5) / 6;
        const alpha = Math.round(255 * Math.exp(-2 * (dx * dx + dy * dy)));
        pixels.set([255, 255, 255, alpha], (y * 64 + x) * 4);
      }
    }
    const glow = new T.DataTexture(pixels, 64, 24);
    glow.magFilter = glow.minFilter = T.LinearFilter;
    glow.needsUpdate = true;
    return { contact, footprint, glow };
  }, []);
  useEffect(
    () => () => {
      grain.dispose();
      shades.contact.dispose();
      shades.glow.dispose();
      shades.footprint.dispose();
    },
    [grain, shades],
  );
  useLayoutEffect(() => {
    if (!root.current) return;
    const matrix = new T.Object3D();
    for (const child of root.current.children) {
      const mesh = child as T.InstancedMesh;
      p.seats.forEach((seat, i) => {
        matrix.position.set(...seat.position);
        // Full width of the sculpted chair, including both armrests.
        const modelWidth =
          seat.seatStyle === 'recliner' || seat.classId === 'vip'
            ? 0.942
            : 0.819;
        matrix.scale.set(seat.seatWidth / modelWidth, 1, 1);
        const turn =
          T.MathUtils.euclideanModulo(seat.rotationY, Math.PI * 2) - Math.PI;
        matrix.rotation.set(
          0,
          Math.PI + T.MathUtils.clamp(turn, -0.29, 0.29),
          0,
        );
        matrix.updateMatrix();
        mesh.setMatrixAt(i, matrix.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [p.seats, model, p.streamlined]);
  useLayoutEffect(() => {
    const mesh = lamps.current;
    if (!mesh) return;
    const color = new T.Color();
    p.seats.forEach((s, i) => {
      if (p.confirmed?.includes(s.id)) color.set('#53e0a3');
      else if (p.unavailable.has(s.id))
        color.set(p.light ? '#667079' : '#464955');
      else if (p.selected?.includes(s.id)) color.set('#ff8bbc');
      else if (p.mode === 'quality') {
        const score = p.scores?.get(s.id) ?? 0;
        color.setHSL((score / 100) * 0.34, 0.69, 0.61, T.SRGBColorSpace);
      } else
        color.set(
          p.mode === 'availability' ? '#94e1d0' : (dye[s.classId] ?? '#d4dfe1'),
        );
      if (s.id === p.hovered) color.lerp(new T.Color('#ffffff'), 0.55);
      mesh.setColorAt(i, color);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (halos.current) halos.current.instanceColor = mesh.instanceColor;
  }, [
    p.seats,
    p.selected,
    p.confirmed,
    p.unavailable,
    p.hovered,
    p.mode,
    p.scores,
    p.light,
    p.streamlined,
  ]);
  const seatAt = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    e.instanceId === undefined ? undefined : p.seats[e.instanceId];
  return (
    <group ref={root}>
      <instancedMesh
        args={[model.hitArea, undefined, p.seats.length]}
        visible={false}
        {...(inspect && {
          onPointerMove(e: ThreeEvent<PointerEvent>) {
            const seat = seatAt(e);
            if (seat) {
              e.stopPropagation();
              inspect(seat);
            }
          },
          onPointerOut: () => inspect(undefined),
        })}
        onClick={(e) => {
          const seat = seatAt(e);
          if (seat && e.delta < 5) {
            e.stopPropagation();
            p.select?.(seat);
          }
        }}
      />
      <instancedMesh args={[model.fabric, undefined, p.seats.length]}>
        <meshStandardMaterial
          color={p.light ? '#626e73' : '#323c47'}
          roughness={0.7}
          metalness={0.06}
          bumpMap={grain}
          bumpScale={0.003}
        />
      </instancedMesh>
      <instancedMesh args={[model.shell, undefined, p.seats.length]}>
        <meshStandardMaterial
          color={p.light ? '#46535a' : '#252e38'}
          roughness={0.43}
          metalness={0.26}
        />
      </instancedMesh>
      {!p.streamlined && (
        <instancedMesh args={[model.trim, undefined, p.seats.length]}>
          <meshStandardMaterial
            color={p.light ? '#9a9990' : '#8a7c68'}
            roughness={0.34}
            metalness={0.55}
          />
        </instancedMesh>
      )}
      {!p.streamlined && (
        <instancedMesh args={[model.seam, undefined, p.seats.length]}>
          <meshStandardMaterial
            color={p.light ? '#879399' : '#58616a'}
            roughness={0.7}
          />
        </instancedMesh>
      )}
      <instancedMesh
        ref={lamps}
        args={[model.strip, undefined, p.seats.length]}
      >
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {!p.streamlined && (
        <instancedMesh
          ref={halos}
          args={[model.halo, undefined, p.seats.length]}
        >
          <meshBasicMaterial
            map={shades.glow}
            blending={T.AdditiveBlending}
            transparent
            depthWrite={false}
            toneMapped={false}
            opacity={p.light ? 0.14 : 0.42}
          />
        </instancedMesh>
      )}
      <instancedMesh
        args={[shades.footprint, undefined, p.seats.length]}
        raycast={() => {}}
      >
        <meshBasicMaterial
          map={shades.contact}
          transparent
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
}
export function CinemaSeats(p: SeatProps) {
  const models = useMemo(() => [seatModel(false), seatModel(true)], []);
  const banks = useMemo(
    () => [
      p.seats.filter((s) => s.seatStyle !== 'recliner' && s.classId !== 'vip'),
      p.seats.filter((s) => s.seatStyle === 'recliner' || s.classId === 'vip'),
    ],
    [p.seats],
  );
  useEffect(
    () => () => {
      models.forEach((model) =>
        Object.values(model).forEach((g) => g.dispose()),
      );
    },
    [models],
  );
  return (
    <>
      {banks.map(
        (seats, i) =>
          seats.length > 0 && (
            <SeatBank {...p} key={i} seats={seats} model={models[i]!} />
          ),
      )}
    </>
  );
}
