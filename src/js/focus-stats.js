/* Pure Focus List summary statistics */
import { keyOf, parseKey } from './config.js';

const totals = (items, done, days) => ({ items, done, days, rate: items ? (done / items) * 100 : null });

function dayTotals(store, key) {
  const list = store[key] || [];
  return totals(list.length, list.filter((t) => t.done).length, list.length ? 1 : 0);
}

function priorActive(store, key) {
  const found = Object.keys(store).filter((k) => k < key && store[k].length).sort().pop();
  return found ? { key: found, date: parseKey(found), ...dayTotals(store, found) } : null;
}

function cycleOf(date) {
  const n = Math.ceil(date.getDate() / 7);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return { n, from: (n - 1) * 7 + 1, to: Math.min(n * 7, last) };
}

function rangeTotals(store, y, m, from, to, today) {
  const todayKey = keyOf(today);
  let items = 0;
  let done = 0;
  let days = 0;
  for (let d = from; d <= to; d++) {
    const key = keyOf(new Date(y, m, d));
    if (key > todayKey) break;
    const list = store[key];
    if (!list || !list.length) continue;
    items += list.length;
    done += list.filter((t) => t.done).length;
    days++;
  }
  return totals(items, done, days);
}

export function computeFocusStats(store, date, today) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const c = cycleOf(date);
  return {
    day: dayTotals(store, keyOf(date)),
    prior: priorActive(store, keyOf(date)),
    month: { y, m, ...rangeTotals(store, y, m, 1, new Date(y, m + 1, 0).getDate(), today) },
    cycle: { ...c, ...rangeTotals(store, y, m, c.from, c.to, today) }
  };
}
