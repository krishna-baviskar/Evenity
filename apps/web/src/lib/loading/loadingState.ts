import {
  BLOCKING_LAYERS,
  LOADING_LAYER_PRIORITY,
  type LoadingOperation,
  type StartupSplashPolicyInput,
} from './loadingTypes.ts';

export function normalizeProgress(
  value: number | null | undefined,
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function resolveBlockingOperation(
  operations: readonly LoadingOperation[],
): LoadingOperation | null {
  let highest: LoadingOperation | null = null;
  let highestPriority = -1;

  for (const op of operations) {
    if (!BLOCKING_LAYERS.has(op.layer)) {
      continue;
    }
    const priority = LOADING_LAYER_PRIORITY[op.layer];
    if (
      priority > highestPriority ||
      (priority === highestPriority &&
        highest !== null &&
        op.startedAt >= highest.startedAt)
    ) {
      highest = op;
      highestPriority = priority;
    }
  }

  return highest;
}

export function shouldShowStartupSplash({
  hasCompletedInitialSplash,
  initialReady,
  pathname,
  reducedMotion,
  isTestEnv,
}: StartupSplashPolicyInput): boolean {
  if (hasCompletedInitialSplash || initialReady || reducedMotion || isTestEnv) {
    return false;
  }

  // Legal pages are static reference documents and should reveal directly.
  if (/^\/(privacy-policy|terms-and-conditions)\/?$/i.test(pathname)) {
    return false;
  }

  return true;
}
