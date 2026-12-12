import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { GeneratedVenueLayout } from '../venue-engine.ts';

const surfaces = {
  walls: ['#333d47', '#d3d3c8'],
  panel: ['#454d53', '#edeae0'],
  wood: ['#433935', '#b7a287'],
  carpet: ['#2c343f', '#888985'],
  steel: ['#27313b', '#7f8a8c'],
  metal: ['#726b62', '#afb2ac'],
  ceiling: ['#282f38', '#bfc4bf'],
  baffle: ['#3a4651', '#a5afad'],
  recess: ['#141b24', '#69757a'],
  silver: ['#a6bac3', '#a3bbc1'],
  warm: ['#d6a771', '#be904e'],
  door: ['#202d39', '#52626b'],
} as const;
type Finish = keyof typeof surfaces;

export function textileGrain() {
  const n = 64,
    data = new Uint8Array(n * n * 4);
  let seed = 1921;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const value = 115 + (i % 2) * 11 + (j % 3) * 4 + (seed / 4294967296) * 24;
      data.set([value, value, value, 255], (j * n + i) * 4);
    }
  const tex = new T.DataTexture(data, n, n, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
function architecture(layout: GeneratedVenueLayout) {
  const { dimensions: d, focalGeometry: f } = layout.config;
  const groups = new Map<Finish, T.BufferGeometry[]>();
  function box(
    key: Finish,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = new T.BoxGeometry(w, h, depth);
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(g);
  }
  const wall = d.width / 2,
    front = Math.min(-d.depth / 2, f.position[2] - 0.7),
    back = d.depth / 2 + 1;
  const length = back - front,
    mid = (front + back) / 2,
    ceiling = d.height;
  box('carpet', 0, -0.11, mid, d.width + 0.4, 0.22, length);
  box('recess', 0, ceiling * 0.5, front - 0.18, d.width, ceiling, 0.36);
  box('ceiling', 0, ceiling + 0.1, mid, d.width + 0.2, 0.22, length);
  box('panel', 0, ceiling * 0.5, back + 0.18, d.width, ceiling, 0.36);
  // Deep paired fins and recessed practical lights articulate the ceiling bays.
  const bays = Math.max(5, Math.min(16, Math.ceil(length / 2.7)));
  const step = length / bays;
  for (let j = 0; j < bays; j++) {
    const z = front + (j + 0.5) * step;
    box('baffle', 0, ceiling - 0.13, z, d.width - 0.1, 0.27, 0.24);
    box('recess', 0, ceiling - 0.06, z + 0.26, d.width - 0.05, 0.14, 0.14);
    for (const side of [-1, 1]) {
      box(
        'silver',
        side * wall * 0.67,
        ceiling - 0.274,
        z,
        wall * 0.46,
        0.012,
        0.027,
      );
      box(
        'steel',
        side * (wall - 0.08),
        ceiling * 0.49,
        z,
        0.22,
        ceiling * 0.98,
        step - 0.06,
      );
      box(
        'panel',
        side * (wall - 0.23),
        ceiling * 0.62,
        z,
        0.18,
        ceiling * 0.67,
        step - 0.25,
        -0.038,
      );
      box(
        'wood',
        side * (wall - 0.27),
        ceiling * 0.139,
        z,
        0.19,
        ceiling * 0.257,
        step - 0.075,
      );
      // Shallow diagonal acoustic flutes terminate at a brushed jamb.
      for (let k = 0; k < 6; k++) {
        const p = z + (k - 2.5) * (step * 0.115);
        box(
          'baffle',
          side * (wall - 0.35),
          ceiling * 0.6,
          p,
          0.08,
          ceiling * 0.625,
          0.048,
          -0.052,
        );
      }
      box(
        'metal',
        side * (wall - 0.39),
        ceiling * 0.56,
        z - step * 0.418,
        0.1,
        ceiling * 0.85,
        0.11,
        -0.045,
      );
      box(
        'silver',
        side * (wall - 0.45),
        ceiling * 0.61,
        z - step * 0.418,
        0.018,
        ceiling * 0.66,
        0.032,
        -0.045,
      );
      box(
        'warm',
        side * (wall - 0.42),
        ceiling * 0.26,
        z,
        0.024,
        0.025,
        step - 0.25,
      );
      if (j % 2 === 1) {
        box(
          'recess',
          side * (wall - 0.55),
          ceiling * 0.73,
          z + 0.25,
          0.38,
          0.61,
          0.42,
          0.13,
          0,
          side * 0.08,
        );
        for (let rib = 0; rib < 7; rib++)
          box(
            'steel',
            side * (wall - 0.75),
            ceiling * 0.7 + rib * 0.05,
            z + 0.25,
            0.016,
            0.014,
            0.32,
          );
      }
    }
  }
  // Fanned proscenium surround, low platform and narrow metallic nosing.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 9; k++)
      box(
        k % 3 === 0 ? 'wood' : 'baffle',
        side * (f.width / 2 + 0.19 + k * 0.14),
        ceiling * 0.47,
        front + 0.12 + 0.03 * k,
        0.07,
        ceiling * 0.88,
        0.15,
      );
    const doorZ = front + 3.45;
    box('recess', side * (wall - 0.4), 1.24, doorZ, 0.14, 2.48, 1.45);
    box('door', side * (wall - 0.497), 1.12, doorZ, 0.048, 2.24, 1.2);
    box('warm', side * (wall - 0.53), 2.31, doorZ, 0.032, 0.041, 1.27);
    box('metal', side * (wall - 0.54), 1.08, doorZ + 0.3, 0.055, 0.04, 0.25);
  }
  box(
    'steel',
    f.position[0],
    0.2,
    f.position[2] + 0.68,
    f.width + 1.15,
    0.4,
    2.8,
  );
  box(
    'metal',
    f.position[0],
    0.4,
    f.position[2] + 2.08,
    f.width + 1.15,
    0.032,
    0.055,
  );
  box(
    'warm',
    f.position[0],
    0.2,
    f.position[2] + 2.09,
    f.width * 0.77,
    0.019,
    0.033,
  );
  for (const riser of layout.risers) {
    const [x, y, z] = riser.position,
      top = y + riser.height * 0.5,
      block = layout.config.blocks.find((b) => b.id === riser.blockId)!;
    const width = block.seatsPerRow * block.seatSpacing + 0.09;
    box(
      'carpet',
      x,
      top * 0.5,
      z,
      width,
      Math.max(0.05, top),
      block.rowSpacing,
      0,
      riser.rotationY,
    );
    box(
      'steel',
      x,
      top - 0.035,
      z - block.rowSpacing * 0.5 + 0.018,
      width,
      0.055,
      0.04,
      0,
      riser.rotationY,
    );
  }
  return [...groups].map(([finish, parts]) => {
    const geometry = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    return { finish, geometry };
  });
}
// Stair treads follow the actual riser elevations, including separately configured row bands.
function stairRuns(layout: GeneratedVenueLayout) {
  const levels = new Map<
    string,
    { x: number; z: number; y: number; pitch: number; row: string }
  >();
  for (const riser of layout.risers) {
    const block = layout.config.blocks.find((b) => b.id === riser.blockId)!;
    const left =
      riser.position[0] - (block.seatsPerRow * block.seatSpacing) / 2;
    const right =
      riser.position[0] + (block.seatsPerRow * block.seatSpacing) / 2;
    for (const edge of [left - 0.35, right + 0.35]) {
      const x = edge,
        z = riser.position[2],
        y = riser.position[1] + riser.height / 2;
      levels.set(x.toFixed(2) + ':' + z.toFixed(2), {
        x,
        z,
        y,
        pitch: block.rowSpacing,
        row: riser.rowLabel,
      });
    }
  }
  return [...levels.values()];
}
function stairGeometry(steps: ReturnType<typeof stairRuns>) {
  const treads: T.BufferGeometry[] = [],
    lamps: T.BufferGeometry[] = [];
  for (const s of steps) {
    for (let i = 0; i < 2; i++) {
      const top = Math.max(0.035, s.y - (1 - i) * 0.15),
        z = s.z + s.pitch * (i * 0.5 - 0.25);
      treads.push(
        new T.BoxGeometry(0.72, top, s.pitch * 0.5).translate(s.x, top / 2, z),
      );
      lamps.push(
        new T.BoxGeometry(0.54, 0.021, 0.036).translate(
          s.x,
          top + 0.003,
          z - s.pitch * 0.23,
        ),
      );
    }
  }
  return [treads, lamps].map((parts) => {
    const g = parts.length ? mergeGeometries(parts)! : new T.BufferGeometry();
    parts.forEach((p) => p.dispose());
    return g;
  });
}
function labels(steps: ReturnType<typeof stairRuns>) {
  const names = [...new Set(steps.map((s) => s.row))],
    cols = 8,
    rows = Math.max(1, Math.ceil(names.length / cols));
  const canvas = document.createElement('canvas');
  canvas.width = cols * 64;
  canvas.height = rows * 48;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 27px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  names.forEach((row, i) => {
    ctx.fillStyle = '#d3caaf';
    ctx.fillText(
      row,
      ((i % cols) + 0.5) * 64,
      (Math.floor(i / cols) + 0.5) * 48,
      60,
    );
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const parts = steps.map((s) => {
    const i = names.indexOf(s.row),
      geo = new T.PlaneGeometry(0.3, 0.22),
      uv = geo.attributes.uv!;
    for (let v = 0; v < uv.count; v++)
      uv.setXY(
        v,
        ((i % cols) + uv.getX(v)) / cols,
        1 - (Math.floor(i / cols) + 1 - uv.getY(v)) / rows,
      );
    geo.rotateX(-Math.PI / 2);
    geo.translate(s.x, s.y + 0.009, s.z + 0.19);
    return geo;
  });
  const geometry = parts.length
    ? mergeGeometries(parts)!
    : new T.BufferGeometry();
  parts.forEach((g) => g.dispose());
  return { geometry, map };
}
export function CinemaInterior({
  layout,
  light,
}: {
  layout: GeneratedVenueLayout;
  light: boolean;
}) {
  const structure = useMemo(() => architecture(layout), [layout]);
  const steps = useMemo(() => stairRuns(layout), [layout]);
  const stairs = useMemo(() => stairGeometry(steps), [steps]);
  const signage = useMemo(() => labels(steps), [steps]);
  const grain = useMemo(textileGrain, []);
  useEffect(
    () => () => {
      structure.forEach((o) => o.geometry.dispose());
      stairs.forEach((g) => g.dispose());
      signage.geometry.dispose();
      signage.map.dispose();
      grain.dispose();
    },
    [structure, stairs, signage, grain],
  );
  return (
    <group>
      {structure.map(({ finish, geometry }) => (
        <mesh geometry={geometry} key={finish}>
          {finish === 'silver' || finish === 'warm' ? (
            <meshBasicMaterial
              toneMapped={false}
              color={surfaces[finish][light ? 1 : 0]}
            />
          ) : (
            <meshStandardMaterial
              color={surfaces[finish][light ? 1 : 0]}
              metalness={finish === 'metal' ? 0.58 : 0.08}
              roughness={finish === 'metal' ? 0.32 : 0.79}
              bumpMap={finish === 'carpet' || finish === 'panel' ? grain : null}
              bumpScale={0.009}
            />
          )}
        </mesh>
      ))}
      <mesh geometry={stairs[0]!}>
        <meshStandardMaterial
          color={light ? '#aba697' : '#464548'}
          roughness={0.85}
          bumpMap={grain}
          bumpScale={0.01}
        />
      </mesh>
      <mesh geometry={stairs[1]!}>
        <meshBasicMaterial
          color={light ? '#a38153' : '#ddae71'}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={signage.geometry}>
        <meshBasicMaterial
          map={signage.map}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
