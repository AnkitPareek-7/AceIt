/* Routine data creation, weekday schedule helpers, validation & persistence */
import {
  ANCHOR_KEY, DATE_RE, DEFAULT_DAYS, ID_RE, NAME_MAX, ROUTINES_KEY, WEEK_ORDER,
  isRealDate, keyOf, uid
} from './config.js';
import { lsGet, lsRemove, lsSet, readJSON } from './storage.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isValidDays = (d) => Array.isArray(d) && d.length >= 1 && d.length <= 7 &&
  d.every((n) => WEEK_ORDER.includes(n)) && new Set(d).size === d.length;

export const sortDays = (days) => [...days].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b));

export function fitDays(current, count) {
  const days = sortDays(current);
  if (days.length === count) return days;
  if (days.length > count) {
    const suggested = DEFAULT_DAYS[count];
    return suggested.every((d) => days.includes(d)) ? sortDays(suggested) : days.slice(0, count);
  }
  for (const d of [...DEFAULT_DAYS[count], ...WEEK_ORDER]) {
    if (days.length >= count) break;
    if (!days.includes(d)) days.push(d);
  }
  return sortDays(days);
}

export function makeRoutine(name, days) {
  const sorted = sortDays(days);
  return { id: uid(), name, days: sorted, start: keyOf(new Date()), done: {} };
}

const defaultRoutines = () => [];

export function repairRoutines(data) {
  if (!Array.isArray(data)) return null;
  const ids = new Set();
  const list = [];
  for (let i = 0; i < data.length; i++) {
    const raw = data[i];
    if (!isObj(raw)) continue;
    const done = {};
    if (isObj(raw.done)) {
      for (const k of Object.keys(raw.done)) if (DATE_RE.test(k) && raw.done[k]) done[k] = true;
    }
    const first = Object.keys(done).sort()[0];
    let start = typeof raw.start === 'string' && DATE_RE.test(raw.start) ? raw.start : (first || keyOf(new Date()));
    if (first && first < start) start = first;
    let id = typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : uid();
    while (ids.has(id)) id = uid();
    ids.add(id);
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, NAME_MAX).trim() : '';
    const days = isValidDays(raw.days) ? sortDays(raw.days) : [...WEEK_ORDER];
    list.push({ id, name: name || `Routine ${i + 1}`, days, start, done });
  }
  return list;
}

export const loadRoutines = () => readJSON(ROUTINES_KEY, defaultRoutines, repairRoutines);
export const saveRoutines = (list) => lsSet(ROUTINES_KEY, JSON.stringify(list));

export const loadAnchorDate = () => {
  const value = lsGet(ANCHOR_KEY);
  return isRealDate(value) ? value : null;
};

export const saveAnchorDate = (value) => {
  if (value) lsSet(ANCHOR_KEY, value);
  else lsRemove(ANCHOR_KEY);
};
