import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { normalizeProgress, resolveBlockingOperation } from './loadingState.ts';
import type {
  LoadingLayer,
  LoadingOperation,
  LoadingOperationInput,
} from './loadingTypes.ts';

export interface LoadingContextValue {
  readonly operations: readonly LoadingOperation[];
  readonly blockingOperation: LoadingOperation | null;
  readonly hasBackgroundActivity: boolean;
  readonly hasCompletedInitialSplash: boolean;
  startOperation(input: LoadingOperationInput): void;
  updateOperation(
    id: string,
    patch: Partial<Omit<LoadingOperationInput, 'id'>>,
  ): void;
  endOperation(id: string): void;
  markInitialSplashComplete(): void;
}

const LoadingContext = createContext<LoadingContextValue | null>(null);

export function LoadingProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [operationMap, setOperationMap] = useState<
    ReadonlyMap<string, LoadingOperation>
  >(() => new Map());
  const [hasCompletedInitialSplash, setHasCompletedInitialSplash] =
    useState(false);

  const startOperation = useCallback((input: LoadingOperationInput) => {
    setOperationMap((prev) => {
      const next = new Map(prev);
      const existing = prev.get(input.id);
      next.set(input.id, {
        ...input,
        progress: normalizeProgress(input.progress),
        startedAt: existing?.startedAt ?? Date.now(),
      });
      return next;
    });
  }, []);

  const updateOperation = useCallback(
    (id: string, patch: Partial<Omit<LoadingOperationInput, 'id'>>) => {
      setOperationMap((prev) => {
        const existing = prev.get(id);
        if (!existing) return prev;
        const next = new Map(prev);
        next.set(id, {
          ...existing,
          ...patch,
          progress:
            patch.progress !== undefined
              ? normalizeProgress(patch.progress)
              : existing.progress,
        });
        return next;
      });
    },
    [],
  );

  const endOperation = useCallback((id: string) => {
    setOperationMap((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const markInitialSplashComplete = useCallback(() => {
    setHasCompletedInitialSplash(true);
  }, []);

  const value = useMemo<LoadingContextValue>(() => {
    const operations = Array.from(operationMap.values());
    const blockingOperation = resolveBlockingOperation(operations);
    const hasBackgroundActivity = operations.some(
      (op) => op.layer === 'background' || op.layer === 'local',
    );
    return {
      operations,
      blockingOperation,
      hasBackgroundActivity,
      hasCompletedInitialSplash,
      startOperation,
      updateOperation,
      endOperation,
      markInitialSplashComplete,
    };
  }, [
    operationMap,
    hasCompletedInitialSplash,
    startOperation,
    updateOperation,
    endOperation,
    markInitialSplashComplete,
  ]);

  return <LoadingContext value={value}>{children}</LoadingContext>;
}

const NOOP_LOADING_CONTEXT: LoadingContextValue = {
  operations: [],
  blockingOperation: null,
  hasBackgroundActivity: false,
  hasCompletedInitialSplash: false,
  startOperation: () => undefined,
  updateOperation: () => undefined,
  endOperation: () => undefined,
  markInitialSplashComplete: () => undefined,
};

export function useLoading(): LoadingContextValue {
  const ctx = useContext(LoadingContext);
  return ctx ?? NOOP_LOADING_CONTEXT;
}

export function useTrackLoading(
  id: string,
  active: boolean,
  options: {
    readonly layer: LoadingLayer;
    readonly message: string;
    readonly stage?: string | undefined;
    readonly progress?: number | null | undefined;
  },
) {
  const { startOperation, endOperation } = useLoading();

  useEffect(() => {
    if (!active) {
      endOperation(id);
      return;
    }
    startOperation({
      id,
      layer: options.layer,
      message: options.message,
      stage: options.stage,
      progress: options.progress,
    });
    return () => {
      endOperation(id);
    };
  }, [
    id,
    active,
    options.layer,
    options.message,
    options.stage,
    options.progress,
    startOperation,
    endOperation,
  ]);
}
