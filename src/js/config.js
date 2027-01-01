/* Shared constants, default accent presets, weekday definitions & tiny helpers */

// Storage key strings preserve previously saved browser data.
export const ROUTINES_KEY = 'evolve.v1';
export const FOCUS_KEY = 'evolve.todos';
export const ANCHOR_KEY = 'evolve.trackStart';
export const ACCENT_KEY = 'aceit.accent';
export const SAVED_COLORS_KEY = 'aceit.savedColors';
export const PREFS_KEY = 'aceit.prefs';
export const SCHEDULE_KEY = 'aceit.schedule';
export const MAX_SAVED_COLORS = 8;

export const DEFAULT_ACCENT = '#18ff7c';
export const ACCENT_PRESETS = [
  { name: 'Lime', hex: '#18ff7c' },
  { name: 'Cobalt', hex: '#4f7cff' },
  { name: 'Acid', hex: '#a3ff12' },
  { name: 'Cyan', hex: '#00e5ff' },
  { name: 'Amber', hex: '#ffb703' },
  { name: 'Flare', hex: '#ff6b2b' },
  { name: 'Violet', hex: '#b388ff' }
];

export const COLOR_VARS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Monday-first weekday definitions (d = JavaScript getDay(), Sunday = 0).
export const WEEK = [
  { d: 1, l: 'M', n: 'Monday' },
  { d: 2, l: 'T', n: 'Tuesday' },
  { d: 3, l: 'W', n: 'Wednesday' },
  { d: 4, l: 'T', n: 'Thursday' },
  { d: 5, l: 'F', n: 'Friday' },
  { d: 6, l: 'S', n: 'Saturday' },
  { d: 0, l: 'S', n: 'Sunday' }
];
export const WEEK_ORDER = WEEK.map((w) => w.d);

export const DEFAULT_DAYS = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
  7: [1, 2, 3, 4, 5, 6, 0]
};

export const NAME_MAX = 30;
export const ITEM_MAX = 50;

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const ID_RE = /^[\w-]{1,64}$/;

export const $ = (id) => document.getElementById(id);
export const pad = (n) => String(n).padStart(2, '0');
export const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const pct = (n, total) => (n / total) * 100;
export const fmt = (v) => `${+v.toFixed(1)}%`;
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const todayDate = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
export const isRealDate = (k) => typeof k === 'string' && DATE_RE.test(k) && keyOf(parseKey(k)) === k;
export const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));