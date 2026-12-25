/* Accent / asset color selector: presets, custom hex picker & live CSS token derivation */
import { $, ACCENT_KEY, ACCENT_PRESETS, DEFAULT_ACCENT, HEX_RE } from './config.js';
import { lsGet, lsSet } from './storage.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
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

function hsl(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  return `hsl(${Math.round(hue)} ${Math.round(Math.max(0, Math.min(100, s)))}% ${Math.round(Math.max(0, Math.min(100, l)))}%)`;
}

function contrastInk(r, g, b) {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.54 ? '#041008' : '#f4faf6';
}

function loadAccent() {
  const saved = lsGet(ACCENT_KEY);
  return saved && HEX_RE.test(saved) ? saved.toLowerCase() : DEFAULT_ACCENT;
}

let currentAccent = loadAccent();

function applyAccent(hex) {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const root = document.documentElement.style;
  const c2 = hsl(h + 24, Math.min(100, s + 4), Math.min(68, l + 4));
  const c3 = hsl(h - 24, s, Math.max(46, l - 4));
  const c4 = hsl(h + 44, Math.max(48, s - 6), Math.min(72, l + 6));
  const c5 = hsl(h - 44, Math.max(48, s - 6), Math.min(68, l + 2));

  root.setProperty('--emerald', hex);
  root.setProperty('--emerald-soft', `rgba(${r}, ${g}, ${b}, 0.10)`);
  root.setProperty('--emerald-glow', `rgba(${r}, ${g}, ${b}, 0.34)`);
  root.setProperty('--emerald-dim', `rgba(${r}, ${g}, ${b}, 0.50)`);
  root.setProperty('--glow-title', `rgba(${r}, ${g}, ${b}, 0.21)`);
  root.setProperty('--glow-ambient', `rgba(${r}, ${g}, ${b}, 0.13)`);
  root.setProperty('--glow-secondary', `color-mix(in srgb, ${c4} 13%, transparent)`);
  root.setProperty('--glow-tertiary', `color-mix(in srgb, ${c5} 9.5%, transparent)`);
  root.setProperty('--rule-strong', `rgba(${r}, ${g}, ${b}, 0.26)`);
  root.setProperty('--on-emerald', contrastInk(r, g, b));

  // Cohesive 5-tone palette derived from the chosen asset color
  root.setProperty('--c1', hex);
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

  document.querySelectorAll('.accent-swatch').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.hex.toLowerCase() === hex);
    btn.setAttribute('aria-pressed', String(btn.dataset.hex.toLowerCase() === hex));
  });
}

function setAccent(hex) {
  if (!HEX_RE.test(hex)) return;
  currentAccent = hex.toLowerCase();
  lsSet(ACCENT_KEY, currentAccent);
  applyAccent(currentAccent);
}

export function syncAccentFromStorage() {
  currentAccent = loadAccent();
  applyAccent(currentAccent);
}

export function initAccent() {
  const dialog = $('accentDialog');
  const presetsBox = $('accentPresets');

  presetsBox.innerHTML = ACCENT_PRESETS.map((p) => `
    <button type="button" class="accent-swatch" data-hex="${p.hex}" title="${p.name}" aria-pressed="false">
      <span class="swatch-dot" style="background:${p.hex}"></span>
      <span class="swatch-name">${p.name}</span>
    </button>
  `).join('');

  $('colorBtn').addEventListener('click', () => {
    applyAccent(currentAccent);
    dialog.showModal();
  });

  presetsBox.addEventListener('click', (e) => {
    const btn = e.target.closest('.accent-swatch');
    if (btn) setAccent(btn.dataset.hex);
  });

  $('accentPicker').addEventListener('input', (e) => setAccent(e.target.value));
  $('accentReset').addEventListener('click', () => setAccent(DEFAULT_ACCENT));
  $('accentClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  applyAccent(currentAccent);
}
