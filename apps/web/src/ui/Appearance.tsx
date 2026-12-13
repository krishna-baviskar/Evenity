import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
type Theme = 'dark' | 'light' | 'system';
const preferenceKey = 'evenity.internal.appearance';

function useAppearancePreference() {
  const [preference, setPreference] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved === 'light' || saved === 'system') return saved;
    } catch {
      /* Storage is optional. */
    }
    return 'dark';
  });
  const [systemLight, setSystemLight] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false,
  );
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: light)');
    const change = () => setSystemLight(Boolean(query?.matches));
    query?.addEventListener('change', change);
    return () => query?.removeEventListener('change', change);
  }, []);
  function choose(theme: Theme) {
    setPreference(theme);
    try {
      localStorage.setItem(preferenceKey, theme);
    } catch {
      /* Use the in-memory preference. */
    }
  }
  const light = preference === 'system' ? systemLight : preference === 'light';
  useEffect(() => {
    const theme = light ? 'light' : 'dark';
    document.documentElement.dataset.evenityTheme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (meta) {
      meta.setAttribute('content', light ? '#F5F5F2' : '#080D12');
    }
  }, [light]);
  return {
    preference,
    choose,
    light,
  };
}

const AppearanceContext = createContext<ReturnType<
  typeof useAppearancePreference
> | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const appearance = useAppearancePreference();
  return <AppearanceContext value={appearance}>{children}</AppearanceContext>;
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error('The appearance provider is required.');
  return value;
}
