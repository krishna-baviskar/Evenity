import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ExperienceMode = 'cinematic' | 'performance' | 'classic';

export interface ExperienceModeContextValue {
  mode: ExperienceMode;
  webglAvailable: boolean;
  reducedMotion: boolean;
  intenseLighting: boolean;
  setIntenseLighting(enabled: boolean): void;
  notifyContextLost(): void;
}

export function detectWebglSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl');
    return Boolean(context);
  } catch {
    return false;
  }
}

function detectReducedMotion(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const ExperienceContext = createContext<ExperienceModeContextValue | null>(
  null,
);

export function ExperienceModeProvider({
  children,
  webglSupported,
}: {
  children: ReactNode;
  webglSupported?: boolean;
}) {
  const [detectedWebgl, setDetectedWebgl] = useState<boolean>(() =>
    webglSupported !== undefined ? webglSupported : detectWebglSupport(),
  );
  const [reducedMotion, setReducedMotion] =
    useState<boolean>(detectReducedMotion);
  const [intenseLighting, setIntenseLighting] = useState<boolean>(
    () => !detectReducedMotion(),
  );

  useEffect(() => {
    if (webglSupported !== undefined) {
      setDetectedWebgl(webglSupported);
    }
  }, [webglSupported]);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
      if (event.matches) setIntenseLighting(false);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const value = useMemo<ExperienceModeContextValue>(
    () => ({
      mode: !detectedWebgl
        ? 'classic'
        : reducedMotion
          ? 'performance'
          : 'cinematic',
      webglAvailable: detectedWebgl,
      reducedMotion,
      intenseLighting: intenseLighting && !reducedMotion,
      setIntenseLighting,
      notifyContextLost: () => setDetectedWebgl(false),
    }),
    [detectedWebgl, intenseLighting, reducedMotion],
  );

  return (
    <ExperienceContext.Provider value={value}>
      {children}
    </ExperienceContext.Provider>
  );
}

export function useExperienceMode(): ExperienceModeContextValue {
  const context = useContext(ExperienceContext);
  if (context) return context;
  return {
    mode: 'classic',
    webglAvailable: false,
    reducedMotion: detectReducedMotion(),
    intenseLighting: false,
    setIntenseLighting: () => undefined,
    notifyContextLost: () => undefined,
  };
}
