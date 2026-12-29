/* Terminal display preferences: theme, animations & UI styles */
import { $, PREFS_KEY } from './config.js';
import { lsSet, readJSON } from './storage.js';

const THEMES = ['dark', 'prism'];
const FILL_MODES = ['outline', 'filled'];
const MARK_MODES = ['on', 'off'];
const BAR_STYLES = ['glow', 'filled', 'segment'];
const BTN_STYLES = ['glass', 'flat'];

const defaults = () => ({
  animations: true,
  theme: 'prism',
  checkboxTicked: 'outline',
  checkboxMissed: 'outline',
  checkboxMark: 'on',
  barStyle: 'glow',
  buttonStyle: 'glass',
  mobileStatsToggle: false
});

function pick(list, value, fallback) {
  return list.includes(value) ? value : fallback;
}

function repairPrefs(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const rawTheme = (data.theme === 'slate' || data.theme === 'aether') ? 'prism' : data.theme;
  // Migrate older single checkboxStyle preference if present
  const migratedTicked = data.checkboxTicked
    ? data.checkboxTicked
    : (data.checkboxStyle === 'filled' || data.checkboxStyle === 'square' ? 'filled' : 'outline');
  return {
    animations: data.animations !== false,
    theme: pick(THEMES, rawTheme, 'prism'),
    checkboxTicked: pick(FILL_MODES, migratedTicked, 'outline'),
    checkboxMissed: pick(FILL_MODES, data.checkboxMissed, 'outline'),
    checkboxMark: pick(MARK_MODES, data.checkboxMark, 'on'),
    barStyle: pick(BAR_STYLES, data.barStyle, 'glow'),
    buttonStyle: pick(BTN_STYLES, data.buttonStyle, 'glass'),
    mobileStatsToggle: data.mobileStatsToggle === true
  };
}

let prefs = readJSON(PREFS_KEY, defaults, repairPrefs);
let themeChangeCb = null;

function applyPrefs() {
  const root = document.documentElement;
  if (prefs.animations) root.removeAttribute('data-anim');
  else root.setAttribute('data-anim', 'off');

  if (prefs.theme === 'dark') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', prefs.theme);

  root.setAttribute('data-check-ticked', prefs.checkboxTicked);
  root.setAttribute('data-check-missed', prefs.checkboxMissed);
  root.setAttribute('data-check-mark', prefs.checkboxMark);
  root.setAttribute('data-bar-style', prefs.barStyle);
  root.setAttribute('data-btn-style', prefs.buttonStyle);
  root.setAttribute('data-mobile-stats-toggle', prefs.mobileStatsToggle ? 'on' : 'off');

  const animToggle = $('prefAnimations');
  if (animToggle) animToggle.checked = prefs.animations;

  const statsTogglePref = $('prefStatsToggle');
  if (statsTogglePref) statsTogglePref.checked = prefs.mobileStatsToggle;

  document.querySelectorAll('.theme-opt').forEach((btn) => {
    const active = btn.dataset.themeChoice === prefs.theme;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('.style-opt').forEach((btn) => {
    const group = btn.dataset.styleGroup;
    const val = btn.dataset.styleVal;
    const active = prefs[group] === val;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (themeChangeCb) themeChangeCb(prefs.theme);
}

export function getTheme() {
  return prefs.theme;
}

export function loadPrefs() {
  return { ...prefs };
}

export function savePrefs(next) {
  prefs = repairPrefs(next) || defaults();
  lsSet(PREFS_KEY, JSON.stringify(prefs));
  applyPrefs();
}

export function resetPrefs() {
  savePrefs(defaults());
}

export function syncPrefsFromStorage() {
  prefs = readJSON(PREFS_KEY, defaults, repairPrefs);
  applyPrefs();
}

export function initPrefs(onThemeChange) {
  themeChangeCb = onThemeChange || null;

  const animToggle = $('prefAnimations');
  if (animToggle) {
    animToggle.addEventListener('change', () => {
      savePrefs({ ...prefs, animations: animToggle.checked });
    });
  }

  const statsTogglePref = $('prefStatsToggle');
  if (statsTogglePref) {
    statsTogglePref.addEventListener('change', () => {
      savePrefs({ ...prefs, mobileStatsToggle: statsTogglePref.checked });
    });
  }

  document.querySelectorAll('.theme-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = pick(THEMES, btn.dataset.themeChoice, 'prism');
      if (prefs.theme !== theme) savePrefs({ ...prefs, theme });
    });
  });

  document.querySelectorAll('.style-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const group = btn.dataset.styleGroup;
      const val = btn.dataset.styleVal;
      if (!group || !val || prefs[group] === val) return;
      savePrefs({ ...prefs, [group]: val });
    });
  });

  applyPrefs();
}
