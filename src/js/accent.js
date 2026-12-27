/* Style & asset color manager: saved palette (up to 8), custom picker, save/delete & theme-aware token derivation */
import {
  $, ACCENT_KEY, ACCENT_PRESETS, DEFAULT_ACCENT, HEX_RE, MAX_SAVED_COLORS, SAVED_COLORS_KEY, esc
} from './config.js';
import { lsGet, lsSet, readJSON } from './storage.js';
import { getTheme, isLightTheme, resetPrefs } from './prefs.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function hsl(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  return `hsl(${Math.round(hue)} ${Math.round(Math.max(0, Math.min(100, s)))}% ${Math.round(Math.max(0, Math.min(100, l)))}%)`;
}

function contrastInk(r, g, b) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.54 ? '#041008' : '#f7fbf9';
}

const defaultSavedColors = () => ACCENT_PRESETS.slice(0, MAX_SAVED_COLORS).map((p) => ({
  name: p.name,
  hex: p.hex.toLowerCase()
}));

const LEGACY_COLOR_MAP = {
  '#00f0b5': { name: 'Cobalt', hex: '#4f7cff' },
  '#ff5d73': { name: 'Flare', hex: '#ff6b2b' }
};

export function repairSavedColors(data) {
  if (!Array.isArray(data)) return null;
  const seen = new Set();
  const list = [];
  for (const raw of data) {
    if (list.length >= MAX_SAVED_COLORS) break;
    let hex = '';
    let name = '';
    if (typeof raw === 'string') {
      hex = raw.trim().toLowerCase();
    } else if (raw && typeof raw === 'object') {
      hex = typeof raw.hex === 'string' ? raw.hex.trim().toLowerCase() : '';
      name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 14) : '';
    }
    if (LEGACY_COLOR_MAP[hex]) {
      name = LEGACY_COLOR_MAP[hex].name;
      hex = LEGACY_COLOR_MAP[hex].hex;
    }
    if (!HEX_RE.test(hex) || seen.has(hex)) continue;
    seen.add(hex);
    list.push({ name: name || hex.toUpperCase(), hex });
  }
  return list;
}

let savedColors = readJSON(SAVED_COLORS_KEY, defaultSavedColors, repairSavedColors);

function loadAccent() {
  const saved = lsGet(ACCENT_KEY);
  const norm = saved ? saved.toLowerCase() : '';
  if (LEGACY_COLOR_MAP[norm]) return LEGACY_COLOR_MAP[norm].hex;
  return norm && HEX_RE.test(norm) ? norm : DEFAULT_ACCENT;
}

let currentAccent = loadAccent();

function saveSavedColors() {
  lsSet(SAVED_COLORS_KEY, JSON.stringify(savedColors));
}

export function getSavedColors() {
  return savedColors.map((c) => ({ ...c }));
}

function updateSaveControls() {
  const countEl = $('accentCount');
  if (countEl) countEl.textContent = `${savedColors.length} / ${MAX_SAVED_COLORS}`;

  const saveBtn = $('accentSaveBtn');
  if (!saveBtn) return;
  const exists = savedColors.some((c) => c.hex === currentAccent);
  const full = savedColors.length >= MAX_SAVED_COLORS;
  if (exists) {
    saveBtn.textContent = 'Saved';
    saveBtn.disabled = true;
  } else if (full) {
    saveBtn.textContent = `Max ${MAX_SAVED_COLORS}`;
    saveBtn.disabled = true;
  } else {
    saveBtn.textContent = 'Save Color';
    saveBtn.disabled = false;
  }
}

function renderSwatches() {
  const presetsBox = $('accentPresets');
  if (!presetsBox) return;
  if (!savedColors.length) {
    presetsBox.innerHTML = '<p class="accent-empty">No saved colors yet. Pick a color below and click Save Color.</p>';
    updateSaveControls();
    return;
  }
  presetsBox.innerHTML = savedColors.map((p) => {
    const active = p.hex === currentAccent;
    return `
      <div class="accent-slot${active ? ' is-active' : ''}">
        <button type="button" class="accent-swatch${active ? ' is-active' : ''}" data-hex="${p.hex}" title="${esc(p.name)} (${p.hex.toUpperCase()})" aria-pressed="${active}">
          <span class="swatch-dot" style="background:${p.hex}"></span>
          <span class="swatch-name">${esc(p.name)}</span>
        </button>
        <button type="button" class="accent-del" data-del-hex="${p.hex}" title="Delete ${esc(p.name)}" aria-label="Delete ${esc(p.name)}">&times;</button>
      </div>`;
  }).join('');
  updateSaveControls();
}

function applyAccent(hex) {
  const theme = getTheme();
  const light = isLightTheme();
  const prism = theme === 'prism';
  const [rawR, rawG, rawB] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(rawR, rawG, rawB);

  // In light theme, deepen ultra-bright colors; in prism, keep hue crisp against dark obsidian glass
  let [r, g, b] = [rawR, rawG, rawB];
  if (light && l > 44) {
    [r, g, b] = hslToRgb(h, Math.min(96, Math.max(58, s)), Math.min(40, Math.max(32, l - 22)));
  } else if (prism) {
    [r, g, b] = hslToRgb(h, Math.min(92, Math.max(54, s)), Math.min(62, Math.max(48, l)));
  }
  const effectiveHex = rgbToHex(r, g, b);

  const root = document.documentElement.style;
  const c2 = light
    ? hsl(h + 24, Math.min(95, s + 4), Math.min(44, Math.max(34, l - 16)))
    : prism
      ? hsl(h + 34, Math.min(94, Math.max(58, s + 4)), Math.min(62, Math.max(48, l + 2)))
      : hsl(h + 24, Math.min(100, s + 4), Math.min(68, l + 4));
  const c3 = light
    ? hsl(h - 24, Math.min(92, s), Math.min(42, Math.max(32, l - 18)))
    : prism
      ? hsl(h - 30, Math.min(90, Math.max(52, s)), Math.min(58, Math.max(44, l - 4)))
      : hsl(h - 24, s, Math.max(46, l - 4));
  const c4 = light
    ? hsl(h + 44, Math.max(48, s - 6), Math.min(46, Math.max(35, l - 14)))
    : prism
      ? hsl(h + 68, Math.min(86, Math.max(52, s)), Math.min(60, Math.max(46, l - 2)))
      : hsl(h + 44, Math.max(48, s - 6), Math.min(72, l + 6));
  const c5 = light
    ? hsl(h - 44, Math.max(48, s - 6), Math.min(44, Math.max(34, l - 16)))
    : prism
      ? hsl(h - 62, Math.min(84, Math.max(50, s)), Math.min(58, Math.max(44, l - 4)))
      : hsl(h - 44, Math.max(48, s - 6), Math.min(68, l + 2));

  root.setProperty('--emerald', effectiveHex);
  root.setProperty('--emerald-soft', `rgba(${r}, ${g}, ${b}, ${prism ? 0.08 : light ? 0.11 : 0.085})`);
  root.setProperty('--emerald-glow', `rgba(${r}, ${g}, ${b}, ${prism ? 0.16 : light ? 0.28 : 0.24})`);
  root.setProperty('--emerald-dim', `rgba(${r}, ${g}, ${b}, ${prism ? 0.38 : light ? 0.56 : 0.44})`);
  root.setProperty('--glow-title', `rgba(${r}, ${g}, ${b}, ${prism ? 0.08 : light ? 0.14 : 0.11})`);
  root.setProperty('--glow-ambient', `rgba(${r}, ${g}, ${b}, ${prism ? 0.05 : light ? 0.08 : 0.06})`);
  root.setProperty('--glow-secondary', `color-mix(in srgb, ${c4} ${prism ? '6%' : light ? '8%' : '6%'}, transparent)`);
  root.setProperty('--glow-tertiary', light ? `color-mix(in srgb, ${c5} 7%, transparent)` : 'transparent');
  root.setProperty('--prism-grad-light', `color-mix(in srgb, ${effectiveHex} 16%, #f4f6fa)`);
  root.setProperty('--prism-grad-a', 'rgba(255, 255, 255, 0.36)');
  root.setProperty('--prism-grad-b', `color-mix(in srgb, ${c4} 32%, transparent)`);
  root.setProperty('--prism-grad-c', `color-mix(in srgb, ${c5} 21%, transparent)`);
  root.setProperty('--prism-grad-deep', '#000000');
  root.setProperty('--prism-grad-shift', '#000000');
  root.setProperty('--rule-strong', prism ? 'rgba(255, 255, 255, 0.22)' : `rgba(${r}, ${g}, ${b}, ${light ? 0.34 : 0.20})`);
  root.setProperty('--on-emerald', contrastInk(r, g, b));

  // Cohesive 5-tone palette derived from the chosen asset color
  root.setProperty('--c1', effectiveHex);
  root.setProperty('--c2', c2);
  root.setProperty('--c3', c3);
  root.setProperty('--c4', c4);
  root.setProperty('--c5', c5);

  const swatch = $('colorBtnSwatch');
  if (swatch) swatch.style.background = hex;
  const picker = $('accentPicker');
  if (picker) picker.value = hex;
  const hexReadout = $('accentHex');
  if (hexReadout) hexReadout.textContent = hex.toUpperCase();

  document.querySelectorAll('#accentPresets .accent-slot').forEach((slot) => {
    const btn = slot.querySelector('.accent-swatch');
    const active = btn && btn.dataset.hex.toLowerCase() === hex;
    slot.classList.toggle('is-active', active);
    if (btn) {
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  });
  updateSaveControls();
}

function setAccent(hex) {
  if (!HEX_RE.test(hex)) return;
  currentAccent = hex.toLowerCase();
  lsSet(ACCENT_KEY, currentAccent);
  applyAccent(currentAccent);
}

export function refreshAccent() {
  applyAccent(currentAccent);
}

export function syncAccentFromStorage() {
  savedColors = readJSON(SAVED_COLORS_KEY, defaultSavedColors, repairSavedColors);
  currentAccent = loadAccent();
  renderSwatches();
  applyAccent(currentAccent);
}

export function initAccent() {
  const dialog = $('accentDialog');
  const presetsBox = $('accentPresets');

  renderSwatches();

  $('colorBtn').addEventListener('click', () => {
    renderSwatches();
    applyAccent(currentAccent);
    dialog.showModal();
  });

  presetsBox.addEventListener('click', (e) => {
    const delBtn = e.target.closest('.accent-del');
    if (delBtn) {
      const hex = delBtn.dataset.delHex;
      savedColors = savedColors.filter((c) => c.hex !== hex);
      saveSavedColors();
      renderSwatches();
      return;
    }
    const btn = e.target.closest('.accent-swatch');
    if (btn) setAccent(btn.dataset.hex);
  });

  $('accentSaveBtn').addEventListener('click', () => {
    if (savedColors.length >= MAX_SAVED_COLORS) return;
    if (savedColors.some((c) => c.hex === currentAccent)) return;
    const presetMatch = ACCENT_PRESETS.find((p) => p.hex.toLowerCase() === currentAccent);
    savedColors.push({
      name: presetMatch ? presetMatch.name : currentAccent.toUpperCase(),
      hex: currentAccent
    });
    saveSavedColors();
    renderSwatches();
  });

  $('accentPicker').addEventListener('input', (e) => setAccent(e.target.value));
  $('accentReset').addEventListener('click', () => {
    resetPrefs();
    savedColors = defaultSavedColors();
    saveSavedColors();
    renderSwatches();
    setAccent(DEFAULT_ACCENT);
  });
  $('accentClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  applyAccent(currentAccent);
}
