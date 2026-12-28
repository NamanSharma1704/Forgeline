'use client';

import { useLayoutEffect } from 'react';
import { Icon } from './Icon';
import { THEME_STORAGE_KEY } from './theme';

/** Sets the theme, and matches the phone browser's own bar to the page. */
function applyTheme(theme: string) {
  document.documentElement.dataset.theme = theme;
  // Our own tag, first in <head>: browsers use the first, and React may re-create the one it owns.
  let meta = document.querySelector<HTMLMetaElement>('meta[data-theme-color]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.dataset.themeColor = '';
    document.head.prepend(meta);
  }
  meta.content = getComputedStyle(document.body).backgroundColor;
}

/**
 * Spec 5.10: dark by default, with a light option.
 *
 * Follows node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md: the
 * inline script in <head> (theme.ts) applies the saved theme before first paint, and this effect
 * re-applies it after React's development-mode remount resets <html>. Both icons render and CSS
 * shows the right one, so server and client markup always match and nothing flickers.
 */
export function ThemeToggle() {
  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') applyTheme(saved);
    } catch {
      // Storage can be blocked; the default theme still works.
    }
  }, []);

  const toggle = () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Not persisted, but the switch still applies for this visit.
    }
  };

  return (
    <button
      type="button"
      className="icon-button"
      onClick={toggle}
      aria-label="Switch between dark and light theme"
      title="Switch theme"
    >
      <Icon name="sun" className="when-dark" />
      <Icon name="moon" className="when-light" />
    </button>
  );
}
