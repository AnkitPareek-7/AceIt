/* Schedule panel: plan timed blocks for today or later, then follow them. No statistics. */
import { $, COLOR_VARS, ID_RE, SCHEDULE_KEY, esc, isRealDate, keyOf, parseKey, todayDate, uid } from './config.js';
import { lsSet, readJSON } from './storage.js';
import { showUndo, triggerAnim } from './feedback.js';

const TEXT_MAX = 60;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function repairSchedule(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const store = {};
  for (const key of Object.keys(data)) {
    if (!isRealDate(key) || !Array.isArray(data[key])) continue;
    const ids = new Set();
    const list = [];
    for (const raw of data[key]) {
      if (!raw || typeof raw !== 'object') continue;
      const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, TEXT_MAX).trim() : '';
      if (!text || !TIME_RE.test(raw.start)) continue;
      let id = typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : uid();
      while (ids.has(id)) id = uid();
      ids.add(id);
      list.push({ id, start: raw.start, end: TIME_RE.test(raw.end) ? raw.end : '', text, done: raw.done === true });
    }
    if (list.length) store[key] = list;
  }
  return store;
}

export const loadSchedule = () => readJSON(SCHEDULE_KEY, () => ({}), repairSchedule);

let store = loadSchedule();
let dayOffset = 0;
let editingId = null;

const viewedDate = () => { const t = todayDate(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + dayOffset); };
const viewedKey = () => keyOf(viewedDate());
const byTime = (list) => list.slice().sort((a, b) => a.start.localeCompare(b.start));
const itemsOf = (key) => byTime(store[key] || []);
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const shortDate = (key) => parseKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function saveDay(key, list) {
  if (list.length) store[key] = list;
  else delete store[key];
  lsSet(SCHEDULE_KEY, JSON.stringify(store));
}

/* Which of today's blocks is running now, and which comes next. */
function nowAndNext(items) {
  const n = new Date();
  const now = n.getHours() * 60 + n.getMinutes();
  const live = new Set();
  items.forEach((item, i) => {
    const from = minutes(item.start);
    let to;
    if (item.end && item.end !== item.start) {
      to = minutes(item.end);
      if (to < from) to += 24 * 60; // runs past midnight
    } else {
      // No end time: it lasts until the next later block.
      const later = items.slice(i + 1).find((x) => x.start > item.start);
      to = later ? minutes(later.start) : 24 * 60;
    }
    if (now >= from && now < to) live.add(item.id);
  });
  const next = items.find((item) => minutes(item.start) > now && !item.done);
  return { live, next };
}

/* The nearest earlier day that has a schedule, for "Copy". */
const previousPlanned = (key) => Object.keys(store).filter((k) => k < key && store[k].length).sort().pop() || null;

function resetForm() {
  editingId = null;
  $('scheduleForm').reset();
  $('scheduleSubmit').textContent = 'Add';
  $('scheduleCancel').hidden = true;
}

function render() {
  const key = viewedKey();
  const isToday = dayOffset === 0;
  const isPast = dayOffset < 0;
  const items = itemsOf(key);
  const { live, next } = isToday ? nowAndNext(items) : { live: new Set(), next: null };
  if (editingId && !items.some((x) => x.id === editingId)) resetForm();

  $('scheduleDateLabel').textContent = viewedDate()
    .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
  $('scheduleDateInput').value = key;
  $('scheduleTodayBtn').disabled = isToday;
  $('scheduleForm').hidden = isPast;

  const status = $('scheduleStatus');
  const current = items.find((x) => live.has(x.id) && !x.done);
  let line = '';
  if (isPast) line = 'Past day';
  else if (!isToday) line = 'Planning ahead';
  else if (current) line = `Now: ${current.text}${current.end ? ` · until ${current.end}` : ''}`;
  else if (next) line = `Next: ${next.text} at ${next.start}`;
  status.textContent = line;
  status.hidden = !line;

  const list = $('scheduleList');
  if (!items.length) {
    const source = isPast ? null : previousPlanned(key);
    list.innerHTML = `<li class="focus-empty">${isPast ? 'Nothing was scheduled.' : 'No schedule yet.'}${source
      ? `<div class="empty-action"><button type="button" class="ctrl-btn" data-copy="${source}">Copy ${esc(shortDate(source))}</button></div>`
      : ''}</li>`;
    return;
  }

  const future = dayOffset > 0;
  list.innerHTML = items.map((item, i) => {
    const tag = live.has(item.id) && !item.done ? 'Now' : next && next.id === item.id ? 'Next' : '';
    const cls = ['focus-item', 'sch-item', item.done ? 'is-done' : '', tag === 'Now' ? 'is-now' : '', future ? 'is-readonly' : ''].filter(Boolean).join(' ');
    return `<li class="${cls}" style="--tc:${COLOR_VARS[i % COLOR_VARS.length]}">
      <label class="focus-toggle sch-tick"${future ? ' title="Upcoming"' : ''}>
        <input type="checkbox" class="focus-check sr-only" data-item="${item.id}" ${item.done ? 'checked' : ''} ${future ? 'disabled' : ''} aria-label="Done: ${esc(item.text)}">
        <span class="focus-box" aria-hidden="true"></span>
      </label>
      <button type="button" class="sch-body" data-edit="${item.id}" ${isPast ? 'disabled' : 'title="Edit"'}>
        <span class="sch-time">${item.start}${item.end ? `–${item.end}` : ''}${tag ? `<b class="sch-tag">${tag}</b>` : ''}</span>
        <span class="focus-text${item.done ? ' done' : ''}">${esc(item.text)}</span>
      </button>
      ${isPast ? '' : `<button type="button" class="focus-drop" data-drop="${item.id}" aria-label="Delete ${esc(item.text)}">Drop</button>`}
    </li>`;
  }).join('');
}

function goTo(offset) {
  dayOffset = offset;
  resetForm();
  render();
}

export const jumpScheduleToday = () => goTo(0);

export function onScheduleDayRollover(dayDelta) {
  if (dayOffset !== 0) dayOffset -= dayDelta; // keep showing the same date
  render();
}

export function syncScheduleFromStorage() {
  store = loadSchedule();
  render();
}

/* Laptop widths show Quests or Schedule in the side column; very wide screens show both. */
export function showSide(side) {
  const board = document.querySelector('.board');
  board.dataset.side = side === 'schedule' ? 'schedule' : 'quests';
  document.querySelectorAll('.side-switch button').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.side === board.dataset.side)));
}

export function initSchedule() {
  showSide('quests');
  document.querySelectorAll('.side-switch button').forEach((b) => b.addEventListener('click', () => showSide(b.dataset.side)));

  $('schedulePrevBtn').addEventListener('click', () => goTo(dayOffset - 1));
  $('scheduleNextBtn').addEventListener('click', () => goTo(dayOffset + 1));
  $('scheduleTodayBtn').addEventListener('click', jumpScheduleToday);
  $('scheduleDateBtn').addEventListener('click', () => {
    const input = $('scheduleDateInput');
    try { input.showPicker(); } catch { input.focus(); input.click(); }
  });
  $('scheduleDateInput').addEventListener('change', (e) => {
    if (isRealDate(e.target.value)) goTo(Math.round((parseKey(e.target.value) - todayDate()) / 864e5));
  });
  $('scheduleCancel').addEventListener('click', resetForm);

  $('scheduleForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (dayOffset < 0) return;
    const start = $('scheduleStart').value;
    const end = $('scheduleEnd').value;
    const text = $('scheduleText').value.trim().slice(0, TEXT_MAX);
    if (!TIME_RE.test(start) || !text) return;
    const key = viewedKey();
    const list = (store[key] || []).slice();
    const at = list.findIndex((x) => x.id === editingId);
    const item = { id: at < 0 ? uid() : editingId, start, end: TIME_RE.test(end) ? end : '', text, done: at < 0 ? false : list[at].done };
    if (at < 0) list.push(item);
    else list[at] = item;
    saveDay(key, list);
    resetForm();
    render();
  });

  $('scheduleList').addEventListener('change', (e) => {
    const id = e.target.dataset.item;
    if (!id || dayOffset > 0) return;
    const key = viewedKey();
    const item = (store[key] || []).find((x) => x.id === id);
    if (!item) return;
    item.done = e.target.checked;
    saveDay(key, store[key]);
    render();
    const box = $('scheduleList').querySelector(`[data-item="${id}"]`)?.nextElementSibling;
    if (box) triggerAnim(box, item.done ? 'celebrate' : 'uncheck-glow', 540);
  });

  $('scheduleList').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const key = viewedKey();
    if (btn.dataset.copy) {
      saveDay(key, (store[btn.dataset.copy] || []).map((x) => ({ ...x, id: uid(), done: false })));
      render();
      return;
    }
    const list = store[key] || [];
    const item = list.find((x) => x.id === (btn.dataset.edit || btn.dataset.drop));
    if (!item) return;
    if (btn.dataset.edit) {
      editingId = item.id;
      $('scheduleStart').value = item.start;
      $('scheduleEnd').value = item.end;
      $('scheduleText').value = item.text;
      $('scheduleSubmit').textContent = 'Save';
      $('scheduleCancel').hidden = false;
      $('scheduleText').focus();
      return;
    }
    saveDay(key, list.filter((x) => x.id !== item.id));
    render();
    showUndo(`Dropped "${item.text}"`, () => {
      saveDay(key, [...(store[key] || []), item]);
      render();
    });
  });

  // Keep the Now / Next markers current (the form is left alone while typing).
  setInterval(() => { if (dayOffset === 0 && !document.hidden) render(); }, 30000);
  render();
}
