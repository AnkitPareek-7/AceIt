/* Terminal display preferences: CRT scanlines & blinking cursor */
import { $, PREFS_KEY } from './config.js';
import { lsSet, readJSON } from './storage.js';

const defaults = () => ({ scanlines: true, cursor: true });

function repairPrefs(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return {
    scanlines: data.scanlines !== false,
    cursor: data.cursor !== false
  };
}

let prefs = readJSON(PREFS_KEY, defaults, repairPrefs);

function applyPrefs() {
  const root = document.documentElement;
  if (prefs.scanlines) root.removeAttribute('data-scanlines');
  else root.setAttribute('data-scanlines', 'off');

  if (prefs.cursor) root.removeAttribute('data-cursor');
  else root.setAttribute('data-cursor', 'off');

  const scanToggle = $('prefScanlines');
  const cursorToggle = $('prefCursor');
  if (scanToggle) scanToggle.checked = prefs.scanlines;
  if (cursorToggle) cursorToggle.checked = prefs.cursor;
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

export function initPrefs() {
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
  applyPrefs();
}
