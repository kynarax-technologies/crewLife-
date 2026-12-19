import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type CrewLifeTheme = 'dark' | 'light';

interface ThemeContextValue {
  theme: CrewLifeTheme;
  setTheme: (next: CrewLifeTheme) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'crewlife-theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): CrewLifeTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // ignore storage access issues
  }
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

function applyThemeToDocument(theme: CrewLifeTheme) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<CrewLifeTheme>(readInitialTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage write issues
    }
  }, [theme]);

  const setTheme = useCallback((next: CrewLifeTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
