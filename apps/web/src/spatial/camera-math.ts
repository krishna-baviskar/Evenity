import type { CameraPose, GeneratedVenueLayout, Vec3 } from './venue-engine.ts';

export type CameraMode = 'overview' | 'section' | 'seat' | 'arrival';

export interface CameraTargetRequest {
  mode: CameraMode;
  sectionId?: string | undefined;
  seatId?: string | undefined;
  zoneId?: string | undefined;
  yawOffsetRad?: number | undefined;
  pitchOffsetRad?: number | undefined;
}

export function clampToVenueBounds(
  position: Vec3,
  dimensions: { width: number; depth: number; height: number },
  openAir: boolean,
): Vec3 {
  const margin = openAir ? 0 : 0.65;
  const maxX = dimensions.width * 0.5 - margin;
  const maxZ = dimensions.depth * 0.5 - margin;
  const maxY = openAir ? dimensions.height * 1.8 : dimensions.height - 0.55;
  return [
    Math.max(-maxX, Math.min(maxX, position[0])),
    Math.max(0.45, Math.min(maxY, position[1])),
    Math.max(-maxZ, Math.min(maxZ, position[2])),
  ];
}

function applyHeadLookOffset(
  eye: Vec3,
  baseTarget: Vec3,
  yawOffsetRad = 0,
  pitchOffsetRad = 0,
): Vec3 {
  if (yawOffsetRad === 0 && pitchOffsetRad === 0) {
    return baseTarget;
  }
  const dx = baseTarget[0] - eye[0];
  const dy = baseTarget[1] - eye[1];
  const dz = baseTarget[2] - eye[2];
  const horizDist = Math.hypot(dx, dz) || 1;
  const baseYaw = Math.atan2(dx, dz);
  const basePitch = Math.atan2(dy, horizDist);

  const nextYaw = baseYaw + yawOffsetRad;
  const clampedPitch = Math.max(
    -Math.PI * 0.36,
    Math.min(Math.PI * 0.36, basePitch + pitchOffsetRad),
  );
  const totalDist = Math.hypot(dx, dy, dz) || 10;
  const cosPitch = Math.cos(clampedPitch);

  return [
    round4(eye[0] + Math.sin(nextYaw) * cosPitch * totalDist),
    round4(eye[1] + Math.sin(clampedPitch) * totalDist),
    round4(eye[2] + Math.cos(nextYaw) * cosPitch * totalDist),
  ];
}

export function resolveCameraTargetPose(
  layout: GeneratedVenueLayout,
  request: CameraTargetRequest,
): CameraPose {
  const openAir =
    layout.config.venueType === 'festival' ||
    layout.config.venueType === 'sports';

  if (request.mode === 'arrival') {
    const arrival = layout.config.cameras.postBookingEntrance;
    return {
      position: clampToVenueBounds(
        arrival.position,
        layout.config.dimensions,
        openAir,
      ),
      target: arrival.target,
      fov: arrival.fov ?? 52,
    };
  }

  if (request.mode === 'section' && request.sectionId) {
    const configured = layout.config.cameras.sections[request.sectionId];
    if (configured) {
      return {
        position: clampToVenueBounds(
          configured.position,
          layout.config.dimensions,
          openAir,
        ),
        target: configured.target,
        fov: configured.fov ?? 50,
      };
    }
    const sectionSeats = layout.seats.filter(
      (seat) => seat.blockId === request.sectionId,
    );
    if (sectionSeats.length > 0) {
      const midSeat = sectionSeats[Math.floor(sectionSeats.length / 2)]!;
      return {
        position: clampToVenueBounds(
          [
            midSeat.position[0] * 1.12,
            midSeat.position[1] + 3.4,
            midSeat.position[2] + 4.2,
          ],
          layout.config.dimensions,
          openAir,
        ),
        target: midSeat.lookAt,
        fov: 50,
      };
    }
  }

  if (request.mode === 'seat') {
    if (request.seatId) {
      const seat = layout.seatsById.get(request.seatId);
      if (seat) {
        const eye = clampToVenueBounds(
          seat.eyePosition,
          layout.config.dimensions,
          openAir,
        );
        return {
          position: eye,
          target: applyHeadLookOffset(
            eye,
            seat.lookAt,
            request.yawOffsetRad,
            request.pitchOffsetRad,
          ),
          fov: 54,
        };
      }
    }
    if (request.zoneId) {
      const zone = layout.zones.find((item) => item.id === request.zoneId);
      if (zone) {
        const eye = clampToVenueBounds(
          zone.previewEye,
          layout.config.dimensions,
          openAir,
        );
        return {
          position: eye,
          target: applyHeadLookOffset(
            eye,
            zone.resolvedLookAt,
            request.yawOffsetRad,
            request.pitchOffsetRad,
          ),
          fov: 56,
        };
      }
    }
  }

  const overview = layout.config.cameras.overview;
  return {
    position: clampToVenueBounds(
      overview.position,
      layout.config.dimensions,
      openAir,
    ),
    target: overview.target,
    fov: overview.fov ?? 48,
  };
}

export function computeCameraTransitionDuration(
  reducedMotion: boolean,
): number {
  return reducedMotion ? 0 : 760;
}

function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function interpolateCameraPose(
  from: CameraPose,
  to: CameraPose,
  progress: number,
): CameraPose {
  const e = easeInOutCubic(progress);
  // Subtle vertical clearance arc prevents grazing intermediate seat backrests during fly-to-seat
  const clearanceArc =
    Math.abs(from.position[1] - to.position[1]) > 0.5
      ? Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI) * 0.25
      : 0;

  return {
    position: [
      round4(from.position[0] + (to.position[0] - from.position[0]) * e),
      round4(
        from.position[1] +
          (to.position[1] - from.position[1]) * e +
          clearanceArc,
      ),
      round4(from.position[2] + (to.position[2] - from.position[2]) * e),
    ],
    target: [
      round4(from.target[0] + (to.target[0] - from.target[0]) * e),
      round4(from.target[1] + (to.target[1] - from.target[1]) * e),
      round4(from.target[2] + (to.target[2] - from.target[2]) * e),
    ],
    fov: round4((from.fov ?? 48) + ((to.fov ?? 48) - (from.fov ?? 48)) * e),
  };
}

export function shouldRenderLivePreview({
  visible,
  hasTarget,
  elapsedSinceLastMs,
  maxFps = 12,
}: {
  visible: boolean;
  hasTarget: boolean;
  elapsedSinceLastMs: number;
  maxFps?: number;
}): boolean {
  if (!visible || !hasTarget || maxFps <= 0) return false;
  const minIntervalMs = 1000 / maxFps;
  return elapsedSinceLastMs >= minIntervalMs;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
