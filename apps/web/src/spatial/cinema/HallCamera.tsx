import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import {
  confineLens,
  createHallOrbit,
  hallBounds,
  limitHallPosition,
} from './hall-orbit.ts';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { interpolateCameraPose } from '../camera-math.ts';
import type {
  CameraPose,
  GeneratedVenueLayout,
  Vec3,
} from '../venue-engine.ts';

// Frame the screen and every seat from inside the rear wall at the editor viewport's aspect ratio.
function frameAuditorium(
  { config, seats }: GeneratedVenueLayout,
  aspect: number,
): CameraPose {
  const y = config.dimensions.height - 0.6,
    z = config.dimensions.depth / 2 - 0.4;
  const screen = config.focalGeometry;
  const points: Vec3[] = [
    [
      Math.abs(screen.position[0]) + screen.width / 2,
      screen.position[1] + screen.height / 2,
      screen.position[2] + 0.5,
    ],
    [
      Math.abs(screen.position[0]) + screen.width / 2,
      screen.position[1] - screen.height / 2,
      screen.position[2] + 0.5,
    ],
  ];
  for (const seat of seats) {
    const x = Math.abs(seat.position[0]) + seat.seatWidth / 2 + 0.18;
    points.push(
      [x, seat.position[1], seat.position[2] + 0.42],
      [x, seat.position[1] + 1.05, seat.position[2] + 0.42],
    );
  }
  const angles = points.map(([, height, depth]) =>
    Math.atan2(height - y, z - depth),
  );
  const tilt = (Math.min(...angles) + Math.max(...angles)) / 2;
  const sin = Math.sin(tilt),
    cos = Math.cos(tilt);
  let tangent = 0.3;
  for (const [x, height, depth] of points) {
    const dy = height - y,
      dz = z - depth,
      distance = Math.max(0.1, dz * cos + dy * sin);
    tangent = Math.max(
      tangent,
      x / (distance * aspect),
      Math.abs(dy * cos - dz * sin) / distance,
    );
  }
  const look = config.dimensions.depth * 0.55;
  return {
    position: [0, y, z],
    target: [0, y + sin * look, z - cos * look],
    fov: MathUtils.radToDeg(2 * Math.atan(tangent * 1.07)),
  };
}

export function HallCamera({
  pose: requestedPose,
  seated,
  reset,
  reduced,
  layout,
  frameLayout,
}: {
  pose: CameraPose;
  seated: boolean;
  reset: number;
  reduced: boolean;
  layout: GeneratedVenueLayout;
  frameLayout?: GeneratedVenueLayout | undefined;
}) {
  const { camera, gl, size } = useThree(),
    lens = camera as PerspectiveCamera;
  const pose = useMemo(
    () =>
      frameLayout
        ? frameAuditorium(
            frameLayout,
            Math.max(1, size.width) / Math.max(1, size.height),
          )
        : requestedPose,
    [requestedPose, frameLayout, size.width, size.height],
  );
  const bounds = useMemo(() => hallBounds(layout), [layout]);
  const controls = useRef<OrbitControls | null>(null);
  const saved = useRef<CameraPose | null>(null);
  const last = useRef<{ seated: boolean; reset: number } | null>(null);
  const flight = useRef<{ from: CameraPose; to: CameraPose; t: number } | null>(
    null,
  );
  const central = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const fov = useRef(53);
  const seatZoom = useRef(1);
  const head = useRef({ yaw: 0, pitch: 0, baseYaw: 0, basePitch: 0 });
  useLayoutEffect(() => {
    const orbit = createHallOrbit(
      lens,
      gl.domElement,
      layout.config.dimensions.depth,
    );
    controls.current = orbit;
    return () => {
      orbit.dispose();
      controls.current = null;
    };
  }, [lens, gl, layout.config.dimensions.depth]);
  useLayoutEffect(() => {
    const room = gl.domElement.closest('.cinema-room');
    if (!room) {
      central.current = { x: 0, y: 0, w: size.width, h: size.height };
      return;
    }
    const event = room.querySelector<HTMLElement>('.cin-event')!,
      panel = room.querySelector<HTMLElement>('.cin-reservation')!;
    function measure() {
      const w = size.width,
        h = size.height,
        right = panel.getBoundingClientRect(),
        left = event.getBoundingClientRect();
      const bottomSheet = right.width >= w - 1;
      const centerX = bottomSheet
        ? w / 2
        : (Math.min(left.right, w * 0.24) * 0.52 + right.left) * 0.5;
      const centerY = bottomSheet
        ? left.bottom + (right.top - left.bottom) * 0.35
        : h * 0.49;
      central.current = { x: w / 2 - centerX, y: h / 2 - centerY, w, h };
      lens.setViewOffset(w, h, central.current.x, central.current.y, w, h);
      lens.updateProjectionMatrix();
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(event);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [size.width, size.height, gl, lens]);
  useLayoutEffect(() => {
    const orbit = controls.current;
    if (!orbit) return;
    const from: CameraPose = {
      position: lens.position.toArray(),
      target: orbit.target.toArray(),
      fov: fov.current,
    };
    const prev = last.current;
    if (seated && prev && !prev.seated) saved.current = from;
    const dest =
      !seated && prev?.seated && prev.reset === reset && saved.current
        ? saved.current
        : pose;
    last.current = { seated, reset };
    orbit.enabled = false;
    // Flush residual drag inertia before a reset or a change of camera.
    orbit.enableDamping = false;
    orbit.update();
    seatZoom.current = 1;
    const direction = new Vector3(...dest.target).sub(
      new Vector3(...dest.position),
    );
    head.current = {
      yaw: 0,
      pitch: 0,
      baseYaw: Math.atan2(direction.x, -direction.z),
      basePitch: Math.atan2(direction.y, Math.hypot(direction.x, direction.z)),
    };
    if (!prev) {
      lens.position.set(...dest.position);
      orbit.object.position.copy(lens.position);
      confineLens(lens.position, bounds, seated);
      orbit.target.set(...dest.target);
      lens.lookAt(orbit.target);
      fov.current = dest.fov ?? 53;
      flight.current = null;
      orbit.enabled = !seated;
    } else flight.current = { from, to: dest, t: 0 };
  }, [pose, seated, reset, lens, bounds]);
  useEffect(() => {
    const el = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    const separation = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const zoom = (factor: number) => {
      seatZoom.current = MathUtils.clamp(seatZoom.current * factor, 0.48, 1.35);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(MathUtils.clamp(e.deltaY, -200, 200) * 0.0015));
    };
    const start = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const drag = pointers.get(e.pointerId);
      if (!drag) return;
      const before = separation();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size > 1) {
        const after = separation();
        if (before > 1 && after > 1) zoom(before / after);
        return;
      }
      head.current.yaw -= (e.clientX - drag.x) * 0.006;
      head.current.pitch = MathUtils.clamp(
        head.current.pitch + (e.clientY - drag.y) * 0.005,
        -0.65,
        0.65,
      );
    };
    const finish = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
    };
    const keys = (e: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
        return;
      e.preventDefault();
      const yaw =
        e.key === 'ArrowLeft' ? -0.08 : e.key === 'ArrowRight' ? 0.08 : 0;
      const pitch =
        e.key === 'ArrowUp' ? 0.07 : e.key === 'ArrowDown' ? -0.07 : 0;
      if (!seated) {
        const orbit = controls.current;
        if (orbit?.enabled) {
          if (yaw) orbit.rotateLeft(-yaw);
          if (pitch) orbit.rotateUp(pitch);
        }
        return;
      }
      head.current.yaw += yaw;
      head.current.pitch = MathUtils.clamp(
        head.current.pitch + pitch,
        -0.65,
        0.65,
      );
    };
    if (seated) {
      el.addEventListener('wheel', wheel, { passive: false });
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
    }
    el.addEventListener('keydown', keys);
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', start);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', finish);
      el.removeEventListener('pointercancel', finish);
      el.removeEventListener('keydown', keys);
    };
  }, [seated, gl]);
  useFrame((_, dt) => {
    const orbit = controls.current;
    if (!orbit) return;
    orbit.enableDamping = !reduced;
    const motion = flight.current;
    if (motion) {
      motion.t = reduced ? 1 : Math.min(1, motion.t + dt / 0.94);
      const p = interpolateCameraPose(motion.from, motion.to, motion.t);
      lens.position.set(...p.position);
      confineLens(lens.position, bounds, seated);
      if (motion.t === 1) orbit.object.position.set(...p.position);
      orbit.target.set(...p.target);
      lens.lookAt(orbit.target);
      fov.current = p.fov ?? 53;
      if (motion.t === 1) {
        flight.current = null;
        orbit.enabled = !seated;
      }
    } else if (seated) {
      const { yaw, pitch, baseYaw, basePitch } = head.current;
      const a = baseYaw + yaw,
        b = MathUtils.clamp(basePitch + pitch, -1.38, 1.38);
      orbit.target.set(
        lens.position.x + Math.sin(a) * Math.cos(b),
        lens.position.y + Math.sin(b),
        lens.position.z - Math.cos(a) * Math.cos(b),
      );
      lens.lookAt(orbit.target);
    } else {
      orbit.update();
      limitHallPosition(
        lens.position,
        orbit.object.position,
        orbit.target,
        bounds,
      );
      lens.lookAt(orbit.target);
    }
    const view = central.current;
    const adjusted = frameLayout
      ? fov.current
      : Math.min(
          95,
          MathUtils.radToDeg(
            2 *
              Math.atan(
                Math.tan(
                  MathUtils.degToRad((fov.current * seatZoom.current) / 2),
                ) * Math.max(1, 1.14 / (view.w / view.h)),
              ),
          ),
        );
    if (Math.abs(lens.fov - adjusted) > 0.002) {
      lens.fov = adjusted;
      lens.updateProjectionMatrix();
    }
  });
  return null;
}
