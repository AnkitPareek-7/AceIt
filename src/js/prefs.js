/* Terminal display preferences: theme, CRT scanlines & blinking cursor */
import { $, PREFS_KEY } from './config.js';
import { lsSet, readJSON } from './storage.js';

const defaults = () => ({ scanlines: true, cursor: true, theme: 'dark' });

function repairPrefs(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return {
    scanlines: data.scanlines !== false,
    cursor: data.cursor !== false,
    theme: data.theme === 'light' ? 'light' : 'dark'
  };
}

let prefs = readJSON(PREFS_KEY, defaults, repairPrefs);
let themeChangeCb = null;

function applyPrefs() {
  const root = document.documentElement;
  if (prefs.scanlines) root.removeAttribute('data-scanlines');
  else root.setAttribute('data-scanlines', 'off');

  if (prefs.cursor) root.removeAttribute('data-cursor');
  else root.setAttribute('data-cursor', 'off');

  if (prefs.theme === 'light') root.setAttribute('data-theme', 'light');
  else root.removeAttribute('data-theme');

  const scanToggle = $('prefScanlines');
  const cursorToggle = $('prefCursor');
  if (scanToggle) scanToggle.checked = prefs.scanlines;
  if (cursorToggle) cursorToggle.checked = prefs.cursor;

  document.querySelectorAll('.theme-opt').forEach((btn) => {
    const active = btn.dataset.themeChoice === prefs.theme;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (themeChangeCb) themeChangeCb(prefs.theme);
}

export function isLightTheme() {
  return prefs.theme === 'light';
}

export function loadPrefs() {
  return { ...prefs };
}

export function savePrefs(next) {
  prefs = repairPrefs(next) || defaults();
  lsSet(PREFS_KEY, JSON.stringify(prefs));
  applyPrefs();
}

export function syncPrefsFromStorage() {
  prefs = readJSON(PREFS_KEY, defaults, repairPrefs);
  applyPrefs();
}

export function initPrefs(onThemeChange) {
  themeChangeCb = onThemeChange || null;
  const scanToggle = $('prefScanlines');
  const cursorToggle = $('prefCursor');
  if (scanToggle) {
    scanToggle.addEventListener('change', () => {
      savePrefs({ ...prefs, scanlines: scanToggle.checked });
    });
  }
  if (cursorToggle) {
    cursorToggle.addEventListener('change', () => {
      savePrefs({ ...prefs, cursor: cursorToggle.checked });
    });
  }
  document.querySelectorAll('.theme-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = btn.dataset.themeChoice === 'light' ? 'light' : 'dark';
      if (prefs.theme !== theme) savePrefs({ ...prefs, theme });
    });
  });
  applyPrefs();
}
