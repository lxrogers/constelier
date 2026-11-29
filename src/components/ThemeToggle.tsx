'use client';
import { usePathname } from 'next/navigation';
import { useTheme } from '@/hooks/useTheme';
import { LIGHT_ONLY } from '@/lib/theme';
import './ThemeToggle.css';

// A quiet icon button in each page's nav that switches between the cream
// theme and the dark one. It shows where a press leads: a moon by day, a sun
// by night.
export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const dark = theme === 'dark';
  if (LIGHT_ONLY.test(usePathname() || '')) return null;
  return (
    <button type="button" className="theme-toggle" aria-pressed={dark} aria-label="Dark theme" title={dark ? 'Switch to the light theme' : 'Switch to the dark theme'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>
          : <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />}
      </svg>
    </button>
  );
}
