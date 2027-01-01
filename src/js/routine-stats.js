/* Pure schedule-aware routine calculation functions */
import { keyOf } from './config.js';

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/* A habit's own tracking date wins, then the combined date. Cells before it are locked. */
export const lockOf = (routine, anchorDate) => routine.track || anchorDate || null;

/* Where statistics start counting. With no tracking date at all: the habit's first day. */
export const startOf = (routine, anchorDate) => lockOf(routine, anchorDate) || routine.start;

export function cellState(routine, date, anchorDate, today) {
  const key = keyOf(date);
  if (date > today) return 'future';
  const lock = lockOf(routine, anchorDate);
  if (lock && key < lock) return 'locked';
  if (!routine.days.includes(date.getDay())) return routine.done[key] ? 'extra' : 'rest';
  return 'open';
}

export function rangeStats(routine, from, to, startKey, pendingKey) {
  let planned = 0;
  let done = 0;
  for (const d = midnight(from); d <= to; d.setDate(d.getDate() + 1)) {
    const key = keyOf(d);
    if (key < startKey || !routine.days.includes(d.getDay())) continue;
    if (routine.done[key]) {
      planned++;
      done++;
    } else if (key !== pendingKey) {
      planned++;
    }
  }
  return { planned, done };
}

export function streakStats(routine, anchorDate, today) {
  const startKey = startOf(routine, anchorDate);
  const todayKey = keyOf(today);
  if (startKey > todayKey) return { current: 0, best: 0 };

  const [sy, sm, sd] = startKey.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd);
  let run = 0;
  let best = 0;

  for (const d = midnight(start); d <= today; d.setDate(d.getDate() + 1)) {
    const key = keyOf(d);
    if (!routine.days.includes(d.getDay())) continue;
    if (routine.done[key]) {
      run++;
      if (run > best) best = run;
    } else if (key !== todayKey) {
      run = 0;
    }
  }

  return { current: run, best };
}
