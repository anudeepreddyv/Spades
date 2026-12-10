// Colour themes. Each theme only swaps the eight colour variables in
// index.css (html[data-theme="..."]); the choice is saved per browser in
// localStorage under "theme". index.html applies it before the first paint.

export interface Theme { id: string; name: string; bg: string }

export const THEMES: Theme[] = [
  { id: 'ember', name: 'Ember', bg: '#13110f' },
  { id: 'nebula', name: 'Nebula', bg: '#110e1c' },
  { id: 'aurora', name: 'Aurora', bg: '#0a1513' },
  { id: 'abyss', name: 'Abyss', bg: '#0a1120' },
  { id: 'solar', name: 'Solar flare', bg: '#15120a' },
  { id: 'mars', name: 'Mars', bg: '#170d0f' },
];

const STORAGE_KEY = 'theme';
const FADE_MS = 550;
let fadeTimer: ReturnType<typeof setTimeout> | undefined;

export function currentThemeId(): string {
  const id = document.documentElement.getAttribute('data-theme');
  return THEMES.some(t => t.id === id) ? (id as string) : 'ember';
}

/** Switch to a theme: fade the colours, update the phone browser bar, save it. */
export function applyTheme(id: string): Theme {
  const theme = THEMES.find(t => t.id === id) ?? THEMES[0];
  const root = document.documentElement;

  root.classList.add('theme-fade');
  if (fadeTimer) clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), FADE_MS);

  root.setAttribute('data-theme', theme.id);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg);
  try { localStorage.setItem(STORAGE_KEY, theme.id); } catch { /* storage unavailable */ }
  return theme;
}

/** A random theme that is never the one showing now. */
export function applyRandomTheme(): Theme {
  const current = currentThemeId();
  const others = THEMES.filter(t => t.id !== current);
  return applyTheme(others[Math.floor(Math.random() * others.length)].id);
}
