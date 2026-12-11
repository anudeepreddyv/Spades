// Colour themes. Each theme only swaps the eight colour variables in
// index.css (html[data-theme="..."]); the choice is saved per browser in
// localStorage under "theme". index.html applies it before the first paint.
// The tab icon is a spade in the theme's accent colour. Keep these colours
// and the spade path in step with the script in index.html.

export interface Theme { id: string; name: string; bg: string; accent: string }

export const THEMES: Theme[] = [
  { id: 'ember', name: 'Ember', bg: '#13110f', accent: '#ff6a4d' },
  { id: 'nebula', name: 'Nebula', bg: '#110e1c', accent: '#b892ff' },
  { id: 'aurora', name: 'Aurora', bg: '#0a1513', accent: '#3de0a0' },
  { id: 'abyss', name: 'Abyss', bg: '#0a1120', accent: '#4cc6ff' },
  { id: 'solar', name: 'Solar flare', bg: '#15120a', accent: '#ffc23d' },
  { id: 'mars', name: 'Mars', bg: '#170d0f', accent: '#ff4d61' },
];

const SPADE_PATH = 'M16 3 C12 8 5 11.5 5 17 C5 20.5 7.6 22.6 10.4 22.6 C12.4 22.6 14 21.6 15 20.2 C14.6 23.6 13.2 26.4 11 28.5 L21 28.5 C18.8 26.4 17.4 23.6 17 20.2 C18 21.6 19.6 22.6 21.6 22.6 C24.4 22.6 27 20.5 27 17 C27 11.5 20 8 16 3 Z';

/** Point the tab icon at a spade drawn in this colour. */
function setFavicon(color: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><path d='${SPADE_PATH}' fill='${color}'/></svg>`;
  document.querySelector('link[rel="icon"]')?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(svg)}`);
}

const STORAGE_KEY = 'theme';
const FADE_MS = 550;
let fadeTimer: ReturnType<typeof setTimeout> | undefined;

export function currentThemeId(): string {
  const id = document.documentElement.getAttribute('data-theme');
  return THEMES.some(t => t.id === id) ? (id as string) : 'ember';
}

/** Switch to a theme: fade the colours, update the phone browser bar and tab icon, save it. */
export function applyTheme(id: string): Theme {
  const theme = THEMES.find(t => t.id === id) ?? THEMES[0];
  const root = document.documentElement;

  root.classList.add('theme-fade');
  if (fadeTimer) clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), FADE_MS);

  root.setAttribute('data-theme', theme.id);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg);
  setFavicon(theme.accent);
  try { localStorage.setItem(STORAGE_KEY, theme.id); } catch { /* storage unavailable */ }
  return theme;
}

/** A random theme that is never the one showing now. */
export function applyRandomTheme(): Theme {
  const current = currentThemeId();
  const others = THEMES.filter(t => t.id !== current);
  return applyTheme(others[Math.floor(Math.random() * others.length)].id);
}