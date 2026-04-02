// ===================== Imports =====================
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isThemeId, resolveLightDark } from '../../shared/theme.js';
import { useAuth } from './AuthContext';
import { useUserPreferences } from './UserPreferencesContext';

// ===================== Context =====================
const ThemeContext = createContext({
  theme: 'light',
  resolvedLightDark: 'light',
  toggleTheme: () => {},
});

const THEME_STORAGE_KEY = 'testifyThemePreference';

export const ThemeProvider = ({ children }) => {
  const { user } = useAuth();
  const {
    preferences,
    loading: prefsLoading,
    updatePreferences,
  } = useUserPreferences();
  const [theme, setTheme] = useState('light');
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [prefersDark, setPrefersDark] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setPrefersDark(mq.matches);
    const onChange = () => setPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeId(stored)) {
      setTheme(stored);
    }
  }, []);

  useEffect(() => {
    if (!user || prefsLoading) {
      return;
    }
    const t = preferences.theme;
    if (isThemeId(t)) {
      setTheme(t);
      window.localStorage.setItem(THEME_STORAGE_KEY, t);
    }
  }, [user, prefsLoading, preferences.theme]);

  const resolvedLightDark = useMemo(
    () => resolveLightDark(theme, prefersDark),
    [theme, prefersDark],
  );

  useLayoutEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const root = document.documentElement;

    root.classList.add('theme-switching');

    const dark = resolveLightDark(theme, prefersDark);
    if (dark === 'dark') {
      root.classList.add('theme-dark');
    } else {
      root.classList.remove('theme-dark');
    }

    if (theme === 'highContrast') {
      root.classList.add('theme-high-contrast');
    } else {
      root.classList.remove('theme-high-contrast');
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  }, [theme, prefersDark]);

  const toggleTheme = useCallback(() => {
    const prev = themeRef.current;
    const effective = resolveLightDark(prev, prefersDark);
    const next = effective === 'dark' ? 'light' : 'dark';
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    }
    setTheme(next);
    if (user) {
      void updatePreferences({ theme: next }).catch(() => {});
    }
  }, [user, prefersDark, updatePreferences]);

  const value = useMemo(
    () => ({
      theme,
      resolvedLightDark,
      toggleTheme,
    }),
    [theme, resolvedLightDark, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
