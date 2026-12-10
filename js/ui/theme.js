// Theme preference: 'dark' (default) | 'light' | 'system'. Stored in localStorage because it must be
// readable synchronously before first paint (see js/boot.js, which repeats this logic).
// <html data-theme> always holds the effective theme: 'dark' or 'light'.
const KEY = 'coffee.theme';
const LIGHT_QUERY = '(prefers-color-scheme: light)';

export const THEMES = ['dark', 'light', 'system'];

export function getThemePref() {
  try {
    const value = localStorage.getItem(KEY);
    return THEMES.includes(value) ? value : 'dark';
  } catch {
    return 'dark';
  }
}

export function setThemePref(pref) {
  if (!THEMES.includes(pref)) return;
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    // Storage blocked: the choice still applies for this session.
  }
  applyTheme(pref);
}

export function applyTheme(pref = getThemePref()) {
  const light = pref === 'light' || (pref === 'system' && window.matchMedia(LIGHT_QUERY).matches);
  const root = document.documentElement;
  root.dataset.theme = light ? 'light' : 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

export function watchSystemTheme() {
  window.matchMedia(LIGHT_QUERY).addEventListener('change', () => {
    if (getThemePref() === 'system') applyTheme();
  });
}
