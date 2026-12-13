export type LoadingLayer =
  | 'bootstrap'
  | 'auth'
  | 'route'
  | 'venue'
  | 'transaction'
  | 'local'
  | 'background';

export const LOADING_LAYER_PRIORITY: Readonly<Record<LoadingLayer, number>> = {
  bootstrap: 7,
  auth: 6,
  route: 5,
  venue: 4,
  transaction: 3,
  local: 2,
  background: 1,
};

export const BLOCKING_LAYERS: ReadonlySet<LoadingLayer> = new Set([
  'bootstrap',
  'auth',
  'route',
  'venue',
  'transaction',
]);

export interface LoadingOperationInput {
  readonly id: string;
  readonly layer: LoadingLayer;
  readonly message: string;
  readonly stage?: string | undefined;
  readonly progress?: number | null | undefined;
  readonly cancellable?: boolean | undefined;
  readonly error?: string | null | undefined;
}

export interface LoadingOperation extends LoadingOperationInput {
  readonly startedAt: number;
}

export interface StartupSplashPolicyInput {
  readonly hasCompletedInitialSplash: boolean;
  readonly initialReady: boolean;
  readonly pathname: string;
  readonly reducedMotion: boolean;
  readonly isTestEnv: boolean;
}
