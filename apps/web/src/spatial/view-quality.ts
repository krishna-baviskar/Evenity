import type {
  GeneratedSeat,
  GeneratedVenueLayout,
  GeneratedZone,
  Vec3,
  VenueConfig,
  VenueType,
} from './venue-engine.ts';

export type ViewQualityBand = 'poor' | 'moderate' | 'good' | 'excellent';

export interface ViewQualityFactors {
  distance: number;
  horizontal: number;
  vertical: number;
  sightline: number;
}

export interface ViewQualityEvaluation {
  score: number;
  band: ViewQualityBand;
  factors: ViewQualityFactors;
  explanation: string;
  disclaimer: string;
}

interface ScoringProfile {
  idealDistance: number;
  distanceTolerance: number;
  idealVerticalDeg: number;
  verticalToleranceDeg: number;
  maxHorizontalDeg: number;
  weights: {
    distance: number;
    horizontal: number;
    vertical: number;
    sightline: number;
  };
}

export const VIEW_QUALITY_DISCLAIMER =
  'Heuristic geometric estimate for visual comparison, not a certified architectural sightline measurement.';

function resolveProfile(config: VenueConfig): ScoringProfile {
  const depth = config.dimensions.depth;
  const venueType: VenueType = config.venueType;

  switch (venueType) {
    case 'cinema':
      return {
        idealDistance: config.focalGeometry.width * 0.92,
        distanceTolerance: config.focalGeometry.width * 0.78,
        idealVerticalDeg: 5,
        verticalToleranceDeg: 22,
        maxHorizontalDeg: 44,
        weights: {
          distance: 0.3,
          horizontal: 0.3,
          vertical: 0.25,
          sightline: 0.15,
        },
      };
    case 'theatre':
      return {
        idealDistance: depth * 0.42,
        distanceTolerance: depth * 0.38,
        idealVerticalDeg: -6,
        verticalToleranceDeg: 24,
        maxHorizontalDeg: 46,
        weights: {
          distance: 0.28,
          horizontal: 0.28,
          vertical: 0.22,
          sightline: 0.22,
        },
      };
    case 'conference':
      return {
        idealDistance: config.focalGeometry.width * 0.95,
        distanceTolerance: depth * 0.42,
        idealVerticalDeg: 3,
        verticalToleranceDeg: 20,
        maxHorizontalDeg: 38,
        weights: {
          distance: 0.32,
          horizontal: 0.32,
          vertical: 0.21,
          sightline: 0.15,
        },
      };
    case 'concert':
      return {
        idealDistance: depth * 0.38,
        distanceTolerance: depth * 0.45,
        idealVerticalDeg: -4,
        verticalToleranceDeg: 28,
        maxHorizontalDeg: 54,
        weights: {
          distance: 0.34,
          horizontal: 0.26,
          vertical: 0.2,
          sightline: 0.2,
        },
      };
    case 'festival':
      return {
        idealDistance: depth * 0.34,
        distanceTolerance: depth * 0.48,
        idealVerticalDeg: 2,
        verticalToleranceDeg: 30,
        maxHorizontalDeg: 58,
        weights: {
          distance: 0.36,
          horizontal: 0.26,
          vertical: 0.18,
          sightline: 0.2,
        },
      };
    case 'sports':
      return {
        idealDistance: Math.max(config.focalGeometry.depth * 0.72, 26),
        distanceTolerance: Math.max(config.dimensions.width * 0.45, 38),
        idealVerticalDeg: -14,
        verticalToleranceDeg: 22,
        maxHorizontalDeg: 62,
        weights: {
          distance: 0.26,
          horizontal: 0.32,
          vertical: 0.27,
          sightline: 0.15,
        },
      };
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function scoreToBand(score: number): ViewQualityBand {
  if (score >= 82) return 'excellent';
  if (score >= 66) return 'good';
  if (score >= 48) return 'moderate';
  return 'poor';
}

function computeBalconyObstructionPenalty(
  eye: Vec3,
  focalBottomY: number,
  focalTopY: number,
  focalZ: number,
  config: VenueConfig,
): number {
  let penalty = 0;
  for (const balcony of config.balconies) {
    const overhangZ =
      balcony.overhangZ ?? balcony.position[2] - balcony.depth * 0.5;
    const soffitY = balcony.soffitHeight ?? balcony.position[1] - 0.35;
    const balustradeTopY = balcony.position[1] + 0.75;

    const rayFraction = (overhangZ - eye[2]) / (focalZ - eye[2] || -1);
    if (rayFraction <= 0.02 || rayFraction >= 0.98) continue;

    const topRayY = eye[1] + (focalTopY - eye[1]) * rayFraction;
    const bottomRayY = eye[1] + (focalBottomY - eye[1]) * rayFraction;
    const minRayY = Math.min(topRayY, bottomRayY);
    const maxRayY = Math.max(topRayY, bottomRayY);
    const coneSpan = Math.max(0.5, maxRayY - minRayY);

    if (eye[1] <= soffitY + 0.35) {
      if (topRayY > soffitY) {
        const clipRatio = clamp01((topRayY - soffitY) / coneSpan);
        penalty = Math.max(penalty, 0.18 + clipRatio * 0.52);
      } else {
        penalty = Math.max(penalty, clamp01((eye[2] - overhangZ) / 10) * 0.2);
      }
      continue;
    }

    const overlapLow = Math.max(minRayY, soffitY);
    const overlapHigh = Math.min(maxRayY, balustradeTopY);
    if (overlapHigh > overlapLow) {
      const blockedFraction = clamp01((overlapHigh - overlapLow) / coneSpan);
      penalty = Math.max(penalty, 0.2 + blockedFraction * 0.55);
    }
  }
  return penalty;
}

export function evaluatePointViewQuality(
  eye: Vec3,
  elevationAboveFloor: number,
  config: VenueConfig,
): ViewQualityEvaluation {
  const profile = resolveProfile(config);
  const focal = config.focalGeometry.position;

  if (config.venueType === 'sports') {
    // Playing-area visibility scoring: midfield alignment, pitch elevation overview, and corner distance
    const dx = eye[0] - focal[0];
    const dz = eye[2] - focal[2];
    const groundDist = Math.hypot(dx, dz) || 1;
    const distanceFactor = clamp01(
      1 -
        Math.abs(groundDist - profile.idealDistance) /
          profile.distanceTolerance,
    );

    // Midfield sideline seats (small |x| along touchline or centered endline) beat deep diagonal corners
    const halfFieldW = config.focalGeometry.width * 0.5 || 34;
    const cornerRatio =
      (Math.abs(dx) / (halfFieldW * 1.35)) *
      (Math.abs(dz) / ((config.focalGeometry.depth * 0.5 || 23) * 1.45));
    const midfieldAlignment = clamp01(
      1 - Math.abs(dx) / (config.dimensions.width * 0.55),
    );
    const horizontalFactor = clamp01(
      midfieldAlignment * 0.72 + (1 - clamp01(cornerRatio)) * 0.28,
    );

    // Stadium sightlines require sufficient elevation to see across the entire pitch
    const downwardAngleDeg =
      (Math.atan2(focal[1] - eye[1], groundDist) * 180) / Math.PI;
    const verticalFactor = clamp01(
      1 -
        Math.abs(downwardAngleDeg - profile.idealVerticalDeg) /
          profile.verticalToleranceDeg,
    );

    const lowPitchSightline = clamp01(0.48 + elevationAboveFloor / 10);
    const factors: ViewQualityFactors = {
      distance: Math.round(distanceFactor * 100),
      horizontal: Math.round(horizontalFactor * 100),
      vertical: Math.round(verticalFactor * 100),
      sightline: Math.round(lowPitchSightline * 100),
    };
    const raw =
      (distanceFactor * profile.weights.distance +
        horizontalFactor * profile.weights.horizontal +
        verticalFactor * profile.weights.vertical +
        lowPitchSightline * profile.weights.sightline) *
      100;
    const score = Math.round(Math.max(0, Math.min(100, raw)));
    const band = scoreToBand(score);
    const explanation =
      score >= 80
        ? 'Elevated midfield vantage provides clear full-pitch touchline visibility.'
        : elevationAboveFloor < 2.2
          ? 'Low field-side elevation foreshortens distant touchlines across the playing area.'
          : 'Diagonal stadium angle offers broad pitch atmosphere with moderate distance to the far side.';

    return {
      score,
      band,
      factors,
      explanation,
      disclaimer: VIEW_QUALITY_DISCLAIMER,
    };
  }

  const dx = focal[0] - eye[0];
  const dy = focal[1] - eye[1];
  const dz = focal[2] - eye[2];
  const horizDist = Math.hypot(dx, dz) || 1;
  const dist3d = Math.hypot(dx, dy, dz) || 1;

  // 1. Viewing distance factor (extra close-proximity penalty below 55% of ideal distance)
  const closePenalty =
    dist3d < profile.idealDistance * 0.62
      ? ((profile.idealDistance * 0.62 - dist3d) /
          (profile.idealDistance * 0.62)) *
        0.35
      : 0;
  const distanceFactor = clamp01(
    1 -
      Math.abs(dist3d - profile.idealDistance) / profile.distanceTolerance -
      closePenalty,
  );

  // 2. Horizontal viewing angle & lateral centredness
  const lateralOffsetRatio =
    Math.abs(eye[0] - focal[0]) / (config.focalGeometry.width * 0.65 || 10);
  const horizontalAngleDeg =
    (Math.atan2(Math.abs(eye[0] - focal[0]), Math.abs(dz) || 1) * 180) /
    Math.PI;
  const angleScore = clamp01(1 - horizontalAngleDeg / profile.maxHorizontalDeg);
  const centredScore = clamp01(1 - lateralOffsetRatio * 0.55);
  const horizontalFactor = clamp01(angleScore * 0.6 + centredScore * 0.4);

  // 3. Vertical viewing angle
  const verticalAngleDeg = (Math.atan2(dy, horizDist) * 180) / Math.PI;
  const verticalFactor = clamp01(
    1 -
      Math.abs(verticalAngleDeg - profile.idealVerticalDeg) /
        profile.verticalToleranceDeg,
  );

  // 4. Geometric obstruction & riser clearance estimate
  const focalBottomY = focal[1] - config.focalGeometry.height * 0.5;
  const focalTopY = focal[1] + config.focalGeometry.height * 0.5;
  const overhangPenalty = computeBalconyObstructionPenalty(
    eye,
    focalBottomY,
    focalTopY,
    focal[2],
    config,
  );
  const riserClearanceBonus = clamp01(0.76 + elevationAboveFloor * 0.08);
  const sightlineFactor = clamp01(riserClearanceBonus * (1 - overhangPenalty));

  const factors: ViewQualityFactors = {
    distance: Math.round(distanceFactor * 100),
    horizontal: Math.round(horizontalFactor * 100),
    vertical: Math.round(verticalFactor * 100),
    sightline: Math.round(sightlineFactor * 100),
  };

  const weighted =
    (distanceFactor * profile.weights.distance +
      horizontalFactor * profile.weights.horizontal +
      verticalFactor * profile.weights.vertical +
      sightlineFactor * profile.weights.sightline) *
    100;
  const score = Math.round(Math.max(0, Math.min(100, weighted)));
  const band = scoreToBand(score);

  const reasons: string[] = [];
  if (overhangPenalty > 0.15) {
    reasons.push('upper balcony overhang trims high vertical sightlines');
  } else if (factors.horizontal >= 82 && factors.distance >= 78) {
    reasons.push(
      'centred horizontal alignment and comfortable viewing distance',
    );
  } else if (dist3d < profile.idealDistance * 0.65) {
    reasons.push(
      'close front-section proximity increases upward viewing angle',
    );
  } else if (factors.horizontal < 62) {
    reasons.push('angled side perspective toward the main focal plane');
  } else {
    reasons.push('balanced distance and clear stepped elevation');
  }

  if (config.venueType === 'conference') {
    reasons.push('clear presentation slide readability');
  } else if (elevationAboveFloor >= 1.5 && overhangPenalty <= 0.15) {
    reasons.push('unobstructed riser sightline');
  }

  const joined = reasons.join(' with ');
  const explanation = joined.charAt(0).toUpperCase() + joined.slice(1) + '.';

  return {
    score,
    band,
    factors,
    explanation,
    disclaimer: VIEW_QUALITY_DISCLAIMER,
  };
}

export function evaluateSeatViewQuality(
  seat: GeneratedSeat,
  config: VenueConfig,
): ViewQualityEvaluation {
  return evaluatePointViewQuality(seat.eyePosition, seat.position[1], config);
}

export function evaluateZoneViewQuality(
  zone: GeneratedZone,
  config: VenueConfig,
): ViewQualityEvaluation {
  return evaluatePointViewQuality(zone.previewEye, zone.elevation, config);
}

export interface VenueViewQualitySummary {
  bySeatId: Map<string, ViewQualityEvaluation>;
  scoresBySeatId: Map<string, number>;
  bandsBySeatId: Map<string, ViewQualityBand>;
  byZoneId: Map<string, ViewQualityEvaluation>;
}

export function evaluateVenueViewQuality(
  layout: GeneratedVenueLayout,
): VenueViewQualitySummary {
  const bySeatId = new Map<string, ViewQualityEvaluation>();
  const scoresBySeatId = new Map<string, number>();
  const bandsBySeatId = new Map<string, ViewQualityBand>();
  const byZoneId = new Map<string, ViewQualityEvaluation>();

  for (const seat of layout.seats) {
    const result = evaluateSeatViewQuality(seat, layout.config);
    bySeatId.set(seat.id, result);
    scoresBySeatId.set(seat.id, result.score);
    bandsBySeatId.set(seat.id, result.band);
  }

  for (const zone of layout.zones) {
    byZoneId.set(zone.id, evaluateZoneViewQuality(zone, layout.config));
  }

  return {
    bySeatId,
    scoresBySeatId,
    bandsBySeatId,
    byZoneId,
  };
}
