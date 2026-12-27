/* Entry point: boot modules, handle midnight rollover, keyboard shortcuts & cross-tab sync */
import { ACCENT_KEY, ANCHOR_KEY, FOCUS_KEY, PREFS_KEY, ROUTINES_KEY, SAVED_COLORS_KEY, todayDate } from './config.js';
import { initAccent, refreshAccent, syncAccentFromStorage } from './accent.js';
import { initPrefs, syncPrefsFromStorage } from './prefs.js';
import { initBackup } from './backup.js';
import { initAccount } from './account.js';
import { initSync } from './sync.js';
import { hasUndo, hideToast, triggerUndo } from './feedback.js';
import { initRoutines, jumpMonthToday, onRoutinesDayRollover, stepMonth, syncRoutinesFromStorage } from './routines.js';
import {
  focusQuestPrompt, initFocusList, jumpFocusToday, onFocusDayRollover, repairFocusStore, stepFocusDay, syncFocusFromStorage
} from './focus-list.js';
import './guide.js';

initPrefs(() => refreshAccent());
initAccent();
initRoutines();
initFocusList();
initAccount(); // validation first, then initSync below

function syncAllFromStorage() {
  syncPrefsFromStorage();
  syncAccentFromStorage();
  syncRoutinesFromStorage();
  syncFocusFromStorage();
}

initBackup({
  repairFocusStore,
  onDataRestored: syncAllFromStorage
});

initSync({
  onRemoteChange: () => {
    hideToast();
    syncAllFromStorage();
  }
});

let lastToday = todayDate();
function checkNewDay() {
  const today = todayDate();
  if (today.getTime() === lastToday.getTime()) return;
  const dayDelta = Math.round((today - lastToday) / 864e5);
  const monthDelta = (today.getFullYear() - lastToday.getFullYear()) * 12 + today.getMonth() - lastToday.getMonth();
  lastToday = today;
  onRoutinesDayRollover(today, monthDelta);
  onFocusDayRollover(dayDelta);
}

setInterval(checkNewDay, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });
window.addEventListener('focus', checkNewDay);

window.addEventListener('storage', (e) => {
  if (e.key !== null && ![ROUTINES_KEY, FOCUS_KEY, ANCHOR_KEY, ACCENT_KEY, SAVED_COLORS_KEY, PREFS_KEY].includes(e.key)) return;
  hideToast();
  syncAllFromStorage();
});

document.addEventListener('keydown', (e) => {
  const el = e.target;
  const inField = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  const dialogOpen = !!document.querySelector('dialog[open]');

  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
    if (!inField && !dialogOpen && hasUndo()) {
      e.preventDefault();
      triggerUndo();
    }
    return;
  }

  if (inField || dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === '/') {
    e.preventDefault();
    focusQuestPrompt();
  } else if (e.key === '[') {
    e.preventDefault();
    stepFocusDay(-1);
  } else if (e.key === ']') {
    e.preventDefault();
    stepFocusDay(1);
  } else if (e.key === '{') {
    e.preventDefault();
    stepMonth(-1);
  } else if (e.key === '}') {
    e.preventDefault();
    stepMonth(1);
  } else if (e.key === 't' || e.key === 'T') {
    e.preventDefault();
    jumpMonthToday();
    jumpFocusToday();
  }
});