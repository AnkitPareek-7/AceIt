/* Entry point: boot modules, handle midnight rollover, keyboard shortcuts & cross-tab sync */
import { ACCENT_KEY, ANCHOR_KEY, FOCUS_KEY, PREFS_KEY, ROUTINES_KEY, SAVED_COLORS_KEY, SCHEDULE_KEY, todayDate } from './config.js';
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
import { initSchedule, jumpScheduleToday, onScheduleDayRollover, showSide, syncScheduleFromStorage } from './schedule.js';
import './guide.js';

initPrefs(() => refreshAccent());
initAccent();
initRoutines();
initFocusList();
initSchedule();
initAccount(); // validation first, then initSync below

function syncAllFromStorage() {
  syncPrefsFromStorage();
  syncAccentFromStorage();
  syncRoutinesFromStorage();
  syncFocusFromStorage();
  syncScheduleFromStorage();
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
  onScheduleDayRollover(dayDelta);
}

setInterval(checkNewDay, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });
window.addEventListener('focus', checkNewDay);

window.addEventListener('storage', (e) => {
  if (e.key !== null && ![ROUTINES_KEY, FOCUS_KEY, ANCHOR_KEY, ACCENT_KEY, SAVED_COLORS_KEY, PREFS_KEY, SCHEDULE_KEY].includes(e.key)) return;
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
    showSide('quests');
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
    jumpScheduleToday();
  }
});

// Unified top-panel Options toggle (opens leftward inside the fixed header bar on all screens)
const masthead = document.getElementById('masthead');
const optionsToggleBtn = document.getElementById('optionsToggleBtn');
const optionsPanel = document.getElementById('headerOptionsPanel');

function setOptionsPanelOpen(open) {
  if (!masthead || !optionsToggleBtn || !optionsPanel) return;
  const next = Boolean(open);
  masthead.classList.toggle('is-options-open', next);
  optionsPanel.classList.toggle('is-open', next);
  optionsPanel.setAttribute('aria-hidden', String(!next));
  optionsPanel.inert = !next;
  optionsToggleBtn.setAttribute('aria-expanded', String(next));
}

if (optionsToggleBtn && optionsPanel && masthead) {
  setOptionsPanelOpen(false);
  optionsToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOptionsPanelOpen(!optionsPanel.classList.contains('is-open'));
  });
  optionsPanel.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) setOptionsPanelOpen(false);
  });
  document.getElementById('guideBtn')?.addEventListener('click', () => setOptionsPanelOpen(false));
  document.addEventListener('click', (e) => {
    if (!optionsPanel.classList.contains('is-open')) return;
    if (masthead.contains(e.target)) return;
    setOptionsPanelOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    if (!optionsPanel.classList.contains('is-open')) return;
    setOptionsPanelOpen(false);
    optionsToggleBtn.focus();
  });
}