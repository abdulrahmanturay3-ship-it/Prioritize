import { useCallback, useEffect, useState } from 'react';
import {
  getThemeMetaColor,
  loadThemePreference,
  resolveThemePreference,
  saveThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '../domain/theme';

function readSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useAppTheme(activeSurface: 'website' | 'app' | 'founder') {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    loadThemePreference()
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    readSystemPrefersDark()
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved: ResolvedTheme = resolveThemePreference(preference, systemPrefersDark);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.appSurface = activeSurface;
    root.dataset.theme = resolved;
    if (activeSurface === 'app' && resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        activeSurface === 'website' ? '#101122' : getThemeMetaColor(resolved)
      );
    }
  }, [activeSurface, resolved]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    saveThemePreference(next);
  }, []);

  const toggleQuickTheme = useCallback(() => {
    setPreference(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setPreference]);

  return {
    preference,
    resolved,
    setPreference,
    toggleQuickTheme,
  };
}
