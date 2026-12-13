// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { createCinemaLayout } from '../src/spatial/cinema/cinema-layout.ts';
import { CINEMA_VENUE_CONFIG } from '../src/spatial/venue-engine.ts';
import {
  createHallOrbit,
  hallBounds,
  limitHallPosition,
} from '../src/spatial/cinema/hall-orbit.ts';

test('two full turns stay inside the fitted auditorium without losing zoom at walls', () => {
  const layout = createCinemaLayout(CINEMA_VENUE_CONFIG, null);
  const bounds = hallBounds(layout);
  const lens = new PerspectiveCamera();
  const orbit = createHallOrbit(
    lens,
    document.createElement('canvas'),
    layout.config.dimensions.depth,
  );
  const overview = layout.config.cameras.overview;
  orbit.target.set(...overview.target);
  orbit.object.position.set(...overview.position);
  orbit.update();
  const start = orbit.object.position.clone();
  const offset = new Vector3();
  const { width, height, depth } = layout.config.dimensions;
  const screen = layout.config.focalGeometry;
  for (let i = 0; i < 144; i++) {
    orbit.rotateLeft(Math.PI / 36);
    orbit.update();
    limitHallPosition(
      lens.position,
      orbit.object.position,
      orbit.target,
      bounds,
    );
    expect(Math.abs(lens.position.x)).toBeLessThanOrEqual(width / 2 - 1);
    expect(lens.position.z).toBeGreaterThan(
      screen.position[2] + screen.width * (screen.curvature ?? 0.18) * 0.29,
    );
    expect(lens.position.z).toBeLessThan(depth / 2);
    expect(lens.position.y).toBeLessThan(height - 0.4);
    expect(lens.position.y).toBeGreaterThan(0.6);
    offset.subVectors(lens.position, orbit.target);
    expect(
      Math.sin(Math.atan2(offset.x, offset.z) - orbit.getAzimuthalAngle()),
    ).toBeCloseTo(0);
    if (i === 35) expect(offset.z).toBeLessThan(0);
  }
  expect(lens.position.distanceTo(start)).toBeLessThan(0.001);
  limitHallPosition(
    lens.position,
    new Vector3(500, 500, 500),
    orbit.target,
    bounds,
  );
  expect(lens.position.y).toBeLessThan(height - 0.4);
  orbit.dispose();
});
