/* JSON backup/restore and CSV export for routines, quests & display settings */
import {
  $, ACCENT_KEY, DEFAULT_ACCENT, FOCUS_KEY, HEX_RE, SAVED_COLORS_KEY, SCHEDULE_KEY, WEEK, isRealDate, keyOf, todayDate
} from './config.js';
import { lsGet, lsSet } from './storage.js';
import { loadAnchorDate, loadRoutines, repairRoutines, saveAnchorDate, saveRoutines } from './routine-data.js';
import { startOf, streakStats } from './routine-stats.js';
import { loadPrefs, savePrefs } from './prefs.js';
import { getSavedColors, repairSavedColors } from './accent.js';
import { showNotice } from './feedback.js';
import { loadSchedule, repairSchedule } from './schedule.js';

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function buildCsv(routines, anchorDate) {
  const today = todayDate();
  const dateSet = new Set();
  for (const r of routines) {
    for (const k of Object.keys(r.done)) if (r.done[k]) dateSet.add(k);
    if (r.values) for (const k of Object.keys(r.values)) if (r.values[k] > 0) dateSet.add(k);
  }
  const dates = [...dateSet].sort();
  const abbr = (d) => WEEK.find((w) => w.d === d)?.n.slice(0, 3) || '';
  const header = ['Routine', 'Type', 'Unit', 'Goal', 'Cadence', 'Start Date', 'Current Streak', 'Best Streak', 'Total Done', ...dates];
  const rows = [header.map(csvCell).join(',')];

  for (const r of routines) {
    const streak = streakStats(r, anchorDate, today);
    const total = Object.values(r.done).filter(Boolean).length;
    const cadence = r.days.length === 7 ? 'Daily (7D)' : r.days.map(abbr).join(' ');
    const isMeasure = r.type === 'measure';
    const isCount = r.type === 'count';
    const line = [
      r.name,
      isMeasure ? 'measure' : isCount ? 'count' : 'simple',
      isMeasure ? (r.unit || '') : '',
      (isMeasure || isCount) && r.goal ? r.goal : '',
      cadence,
      startOf(r, anchorDate),
      streak.current,
      streak.best,
      total,
      ...dates.map((k) => {
        if (isMeasure || isCount) return r.values?.[k] > 0 ? String(r.values[k]) : '0';
        return r.done[k] ? '1' : '0';
      })
    ];
    rows.push(line.map(csvCell).join(','));
  }

  return rows.join('\r\n');
}

function parseFocusRaw() {
  const raw = lsGet(FOCUS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function initBackup({ repairFocusStore, onDataRestored }) {
  const dialog = $('dataDialog');
  const fileInput = $('importJsonInput');
  const statusEl = $('dataStatus');
  const setStatus = (msg, isError = false) => {
    statusEl.textContent = msg;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = !msg;
  };

  $('dataBtn').addEventListener('click', () => {
    const rCount = loadRoutines().length;
    const qCount = Object.values(parseFocusRaw()).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
    setStatus(`${rCount} routine${rCount === 1 ? '' : 's'} · ${qCount} quest${qCount === 1 ? '' : 's'} stored locally.`);
    dialog.showModal();
  });

  $('dataClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  $('exportJsonBtn').addEventListener('click', () => {
    const payload = {
      app: 'aceit',
      version: 1,
      exportedAt: new Date().toISOString(),
      routines: loadRoutines(),
      anchorDate: loadAnchorDate(),
      quests: repairFocusStore(parseFocusRaw()) || {},
      accent: lsGet(ACCENT_KEY) || DEFAULT_ACCENT,
      savedColors: getSavedColors(),
      prefs: loadPrefs(),
      schedule: loadSchedule()
    };
    const stamp = keyOf(todayDate());
    downloadFile(`aceit-backup-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    setStatus(`Exported aceit-backup-${stamp}.json`);
    showNotice('Backup exported as JSON.');
  });

  $('exportCsvBtn').addEventListener('click', () => {
    const routines = loadRoutines();
    const anchorDate = loadAnchorDate();
    if (!routines.length) {
      setStatus('Add at least one routine before exporting CSV.', true);
      return;
    }
    const stamp = keyOf(todayDate());
    downloadFile(`aceit-routines-${stamp}.csv`, buildCsv(routines, anchorDate), 'text/csv;charset=utf-8');
    setStatus(`Exported aceit-routines-${stamp}.csv`);
    showNotice('Routines exported as CSV.');
  });

  $('importJsonBtn').addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setStatus('File is too large (max 5 MB).', true);
      return;
    }
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        setStatus('Invalid backup file format.', true);
        return;
      }
      const hasKnownField = ['routines', 'quests', 'anchorDate', 'accent', 'savedColors', 'prefs', 'schedule'].some((k) => k in data);
      if (!hasKnownField) {
        setStatus('No recognizable AceIt data found in file.', true);
        return;
      }

      if ('routines' in data) {
        const fixedRoutines = repairRoutines(data.routines);
        if (fixedRoutines === null) {
          setStatus('Routines field in backup is invalid.', true);
          return;
        }
        saveRoutines(fixedRoutines);
      }

      if ('anchorDate' in data) {
        saveAnchorDate(isRealDate(data.anchorDate) ? data.anchorDate : null);
      }

      if ('quests' in data) {
        const fixedQuests = repairFocusStore(data.quests);
        if (fixedQuests === null) {
          setStatus('Quests field in backup is invalid.', true);
          return;
        }
        lsSet(FOCUS_KEY, JSON.stringify(fixedQuests));
      }

      if ('accent' in data && typeof data.accent === 'string' && HEX_RE.test(data.accent)) {
        lsSet(ACCENT_KEY, data.accent.toLowerCase());
      }

      if ('savedColors' in data) {
        const fixedColors = repairSavedColors(data.savedColors);
        if (fixedColors !== null) lsSet(SAVED_COLORS_KEY, JSON.stringify(fixedColors));
      }

      if ('prefs' in data && data.prefs && typeof data.prefs === 'object') {
        savePrefs(data.prefs);
      }

      if ('schedule' in data) {
        const fixedSchedule = repairSchedule(data.schedule);
        if (fixedSchedule !== null) lsSet(SCHEDULE_KEY, JSON.stringify(fixedSchedule));
      }

      if (onDataRestored) onDataRestored();
      dialog.close();
      showNotice('Backup restored successfully.');
    } catch {
      setStatus('Could not read JSON file.', true);
    }
  });
}
