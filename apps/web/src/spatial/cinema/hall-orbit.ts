import { MathUtils, type PerspectiveCamera, type Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GeneratedVenueLayout } from '../venue-engine.ts';

export function createHallOrbit(
  lens: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  depth: number,
) {
  // Keep the requested orbit separate so touching a wall never shrinks future turns.
  const orbit = new OrbitControls(lens.clone(), canvas);
  orbit.enablePan = false;
  orbit.dampingFactor = 0.12;
  orbit.minDistance = 2.3;
  orbit.maxDistance = depth * 0.99;
  orbit.minPolarAngle = 0.35;
  orbit.maxPolarAngle = Math.PI * 0.49;
  orbit.rotateSpeed = 0.75;
  return orbit;
}

export function hallBounds({ config, seats }: GeneratedVenueLayout) {
  const { dimensions: d, focalGeometry: screen } = config;
  const sag = screen.width * (screen.curvature ?? 0.18) * 0.29;
  const back = d.depth / 2 - 0.4;
  const rows = new Map<number, number>();
  for (const {
    position: [, y, z],
  } of seats)
    rows.set(z, Math.max(rows.get(z) ?? 0, y + 1.55));
  return {
    side: d.width / 2 - 1.1,
    ceiling: d.height - 0.55,
    front: Math.min(
      back - 1,
      Math.max(-d.depth / 2 + 1, screen.position[2] + Math.max(2.4, sag + 0.6)),
    ),
    back,
    rows: [...rows].sort(([a], [b]) => a - b),
  };
}

type Bounds = ReturnType<typeof hallBounds>;

// Protect the rendered lens during camera flights as well as interactive movement.
export function confineLens(
  position: Vector3,
  bounds: Bounds,
  seated: boolean,
) {
  position.x = MathUtils.clamp(position.x, -bounds.side, bounds.side);
  position.z = MathUtils.clamp(position.z, bounds.front, bounds.back);
  let floor = 0.85;
  if (!seated) {
    for (const [z, y] of bounds.rows) {
      if (z > position.z + 2) break;
      floor = Math.max(floor, y - Math.max(0, z - position.z - 0.7));
    }
  }
  position.y = MathUtils.clamp(
    position.y,
    Math.min(floor, bounds.ceiling),
    bounds.ceiling,
  );
}

export function limitHallPosition(
  out: Vector3,
  requested: Vector3,
  target: Vector3,
  bounds: Bounds,
) {
  const x = requested.x - target.x,
    z = requested.z - target.z;
  // Shorten the horizontal ray at the first wall, preserving its azimuth.
  const scale = Math.min(
    1,
    x === 0 ? 1 : ((x > 0 ? bounds.side : -bounds.side) - target.x) / x,
    z === 0 ? 1 : ((z > 0 ? bounds.back : bounds.front) - target.z) / z,
  );
  out.copy(target).lerp(requested, Math.max(0, scale));
  confineLens(out, bounds, false);
}
