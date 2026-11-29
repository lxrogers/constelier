'use client';
import { useCallback, useSyncExternalStore } from 'react';
import { THEME_KEY, type Theme } from '@/lib/theme';

const read = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function subscribe(changed: () => void) {
  const watch = new MutationObserver(changed);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => watch.disconnect();
}

// The theme now showing (see lib/theme.ts), and a way to change it that is remembered on this device.
export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => 'dark');
  const setTheme = useCallback((next: Theme) => {
    if (next === 'dark') document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  }, []);
  return { theme, setTheme };
}
