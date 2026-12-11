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
  setMode(mode: ExperienceMode): void;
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
  initialMode,
}: {
  children: ReactNode;
  webglSupported?: boolean;
  initialMode?: ExperienceMode;
}) {
  const [detectedWebgl, setDetectedWebgl] = useState<boolean>(() =>
    webglSupported !== undefined ? webglSupported : detectWebglSupport(),
  );
  const [reducedMotion, setReducedMotion] =
    useState<boolean>(detectReducedMotion);
  const [userMode, setUserMode] = useState<ExperienceMode | undefined>(
    initialMode,
  );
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

  const resolvedMode: ExperienceMode = !detectedWebgl
    ? 'classic'
    : (userMode ?? (reducedMotion ? 'performance' : 'cinematic'));

  const value = useMemo<ExperienceModeContextValue>(
    () => ({
      mode: resolvedMode,
      setMode: (nextMode) => {
        if (!detectedWebgl && nextMode !== 'classic') return;
        setUserMode(nextMode);
      },
      webglAvailable: detectedWebgl,
      reducedMotion,
      intenseLighting: intenseLighting && !reducedMotion,
      setIntenseLighting,
      notifyContextLost: () => {
        setDetectedWebgl(false);
        setUserMode('classic');
      },
    }),
    [detectedWebgl, intenseLighting, reducedMotion, resolvedMode],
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
    setMode: () => undefined,
    webglAvailable: false,
    reducedMotion: detectReducedMotion(),
    intenseLighting: false,
    setIntenseLighting: () => undefined,
    notifyContextLost: () => undefined,
  };
}

const MODE_OPTIONS: Array<{
  id: ExperienceMode;
  label: string;
  hint: string;
}> = [
  {
    id: 'cinematic',
    label: 'Cinematic',
    hint: 'Full 3D venue, reflections and lighting',
  },
  {
    id: 'performance',
    label: 'Performance',
    hint: 'Streamlined 3D lighting and effects',
  },
  {
    id: 'classic',
    label: 'Classic',
    hint: 'Accessible layout without WebGL',
  },
];

export function ExperienceModeSwitch({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { mode, setMode, webglAvailable } = useExperienceMode();

  return (
    <div
      className={compact ? 'mode-switch mode-switch-compact' : 'mode-switch'}
      role="radiogroup"
      aria-label="Experience mode"
    >
      {MODE_OPTIONS.map((option) => {
        const disabled = !webglAvailable && option.id !== 'classic';
        const checked = mode === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled}
            title={
              disabled ? `${option.label} requires WebGL support` : option.hint
            }
            className={
              checked
                ? 'mode-switch-option mode-switch-option-active'
                : 'mode-switch-option'
            }
            onClick={() => setMode(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
