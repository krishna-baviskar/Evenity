import { useCallback, useEffect, useState } from 'react';

import { useExperienceMode } from '../spatial/experience-mode.tsx';

export type MotionOverride = 'auto' | 'animate' | 'reduce';

const MOTION_STORAGE_KEY = 'evenity.landing.motion';

export function useReducedMotion() {
  const { reducedMotion: systemReduced } = useExperienceMode();
  const [override, setOverride] = useState<MotionOverride>(() => {
    try {
      const saved = localStorage.getItem(MOTION_STORAGE_KEY);
      if (saved === 'animate' || saved === 'reduce') return saved;
    } catch {
      /* Storage is optional */
    }
    return 'auto';
  });

  useEffect(() => {
    // Sync if system preference changes while in auto mode
  }, [systemReduced]);

  const setMotionOverride = useCallback((next: MotionOverride) => {
    setOverride(next);
    try {
      if (next === 'auto') localStorage.removeItem(MOTION_STORAGE_KEY);
      else localStorage.setItem(MOTION_STORAGE_KEY, next);
    } catch {
      /* In-memory override remains active */
    }
  }, []);

  const reducedMotion =
    override === 'reduce'
      ? true
      : override === 'animate'
        ? false
        : systemReduced;

  return {
    reducedMotion,
    systemReduced,
    motionOverride: override,
    setMotionOverride,
  };
}
