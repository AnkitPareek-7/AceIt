/* Protocol matrix, 3-column metrics deck, anchor date & routine dialogs */
import {
  $, COLOR_VARS, DAY_NAMES, NAME_MAX, WEEK, WEEK_ORDER,
  esc, fmt, isRealDate, keyOf, pad, parseKey, pct, todayDate
} from './config.js';
import {
  fitDays, loadAnchorDate, loadRoutines, makeRoutine, saveAnchorDate, saveRoutines, sortDays
} from './routine-data.js';
import { cellState, rangeStats, startOf, streakStats } from './routine-stats.js';
import { animateStatNumber, showUndo, triggerAnim } from './feedback.js';

const cadenceLabel = (n) => (n === 7 ? 'Daily (7 days / wk)' : n === 1 ? '1 day / wk' : `${n} days / wk`);
const abbr = (d) => WEEK.find((w) => w.d === d).n.slice(0, 3);
const letter = (d) => WEEK.find((w) => w.d === d).l;
const longDate = (key) => parseKey(key).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const colorAt = (index) => COLOR_VARS[index % COLOR_VARS.length];

const CELL_NOTE = {
  locked: 'Before your tracking date',
  future: 'Upcoming day',
  rest: 'Off day',
  extra: 'Outside cadence — click to clear.'
};

let routines = loadRoutines();
let anchorDate = loadAnchorDate();
let viewOffset = 0;
let cycleIndex = Math.floor((new Date().getDate() - 1) / 7);
let lastGridMonth = '';

function makeDayPicker(box, select, hint) {
  select.innerHTML = [1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}">${cadenceLabel(n)}</option>`).join('');
  box.innerHTML = WEEK.map((w) =>
    `<label class="day-chip" title="${w.n}"><input type="checkbox" value="${w.d}"><span aria-hidden="true">${w.l}</span><span class="sr-only">${w.n}</span></label>`
  ).join('');
  const inputs = [...box.querySelectorAll('input')];
  const get = () => inputs.filter((i) => i.checked).map((i) => +i.value);
  const sync = () => {
    const days = get();
    select.value = days.length;
    hint.textContent = days.length === 7 ? 'Open every day.' : `Active: ${days.map(abbr).join(', ')}`;
  };
  const set = (days) => { inputs.forEach((i) => { i.checked = days.includes(+i.value); }); sync(); };
  box.addEventListener('change', (e) => { if (!get().length) e.target.checked = true; sync(); });
  select.addEventListener('change', () => set(fitDays(get(), +select.value)));
  return { get, set };
}

const newPicker = makeDayPicker($('newDays'), $('newCadence'), $('newHint'));
const editPicker = makeDayPicker($('editDays'), $('editCadence'), $('editHint'));

function calendar() {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + viewOffset, 1);
  const y = d.getFullYear();
  const m = d.getMonth();
  const n = new Date(y, m + 1, 0).getDate();
  const monthEnd = new Date(y, m, n);
  const todayStart = todayDate();
  return { d, y, m, n, today: viewOffset === 0 ? now.getDate() : 0, end: monthEnd < todayStart ? monthEnd : todayStart };
}

const dayKey = (c, day) => `${c.y}-${pad(c.m + 1)}-${pad(day)}`;

function renderAnchorNote() {
  const todayKey = keyOf(todayDate());
  $('anchorNote').textContent = !anchorDate
    ? 'No tracking day set — each routine tracks from its start date.'
    : anchorDate > todayKey
      ? `Tracking starts on ${longDate(anchorDate)} — cells stay locked until then.`
      : `Tracking from ${longDate(anchorDate)} — earlier cells locked.`;
  const stepText = $('emptyTrackStatus');
  if (stepText) {
    stepText.textContent = anchorDate ? `Tracking from ${longDate(anchorDate)}` : 'Set your tracking day';
  }
}

function focusTodayColumn(c) {
  const month = `${c.y}-${c.m}`;
  if ($('matrixWrap').hidden || month === lastGridMonth) return;
  lastGridMonth = month;
  const scroller = $('matrixTable').parentElement;
  const todayCell = $('matrixTable').querySelector('th.today');
  if (!todayCell || scroller.scrollWidth <= scroller.clientWidth) { scroller.scrollLeft = 0; return; }
  scroller.scrollLeft = Math.max(0, todayCell.offsetLeft - (scroller.clientWidth - todayCell.offsetWidth) / 2);
}

function renderMatrix(c) {
  const today = todayDate();
  const days = Array.from({ length: c.n }, (_, i) => i + 1);
  const cycles = Math.ceil(c.n / 7);
  const wstart = (d) => (d % 7 === 1 ? 'wstart' : '');

  let names = '<tr class="r-wk"><th class="sub-heading" aria-label="Protocols"></th></tr><tr class="r-day"><th></th></tr>';
  let grid = '<tr class="r-wk">';
  for (let w = 0; w < cycles; w++) {
    grid += `<th class="wk wstart" colspan="${Math.min(7, c.n - w * 7)}">W${w + 1}</th>`;
  }
  grid += '</tr><tr class="r-day">' + days.map((d) => {
    const name = DAY_NAMES[new Date(c.y, c.m, d).getDay()];
    const key = dayKey(c, d);
    const cls = [wstart(d), d === c.today ? 'today' : '', anchorDate && key < anchorDate ? 'before' : '', key === anchorDate ? 'tstart' : ''].filter(Boolean).join(' ');
    const title = key === anchorDate ? `${name}: tracking date` : name;
    return `<th class="${cls}" title="${title}" aria-label="${title} ${d}"><span class="dn">${pad(d)}</span><span class="dw" aria-hidden="true">${name[0]}</span></th>`;
  }).join('') + '</tr>';

  names += routines.map((r, i) => {
    const partial = r.days.length < 7;
    const st = streakStats(r, anchorDate, today);
    const sTitle = `Current streak: ${st.current} active ${st.current === 1 ? 'day' : 'days'} · Best: ${st.best}`;
    return `<tr class="r-row" style="--c:${colorAt(i)}"><td class="name"><div class="name-row"><span class="tag">${esc(r.name)}</span><span class="name-meta"><span class="streak-meta${st.current === 0 ? ' is-zero' : ''}" data-streak-id="${r.id}" title="${sTitle}">${st.current}d</span><span class="meta-sep" aria-hidden="true">·</span><span class="goal-meta"${partial ? ` title="${r.days.map(abbr).join(', ')}"` : ''}>${partial ? r.days.map(letter).join('') : '7D'}</span></span></div></td></tr>`;
  }).join('');

  grid += routines.map((r, i) => `<tr class="r-row" style="--c:${colorAt(i)}">` + days.map((d) => {
    const key = dayKey(c, d);
    const state = cellState(r, new Date(c.y, c.m, d), anchorDate, today);
    const off = state === 'locked' || state === 'future' || state === 'rest';
    const cls = [wstart(d), d === c.today ? 'today-col' : '', state === 'rest' ? 'rest' : '', state === 'locked' ? 'locked' : '', key === anchorDate ? 'tstart' : ''].filter(Boolean).join(' ');
    return `<td class="${cls}"${CELL_NOTE[state] ? ` title="${CELL_NOTE[state]}"` : ''}><input type="checkbox" class="check" data-id="${r.id}" data-key="${key}" ${r.done[key] ? 'checked' : ''} ${off ? 'disabled' : ''} aria-label="${esc(r.name)} ${key}"></td>`;
  }).join('') + '</tr>').join('');

  $('routineNames').innerHTML = names;
  $('matrixTable').innerHTML = grid;
  $('matrixWrap').hidden = !routines.length;
  $('matrixEmpty').hidden = routines.length > 0;
  focusTodayColumn(c);
  $('monthLabel').textContent = c.d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
  const todayBtn = $('todayMonthBtn');
  if (todayBtn) todayBtn.disabled = viewOffset === 0;
  renderAnchorNote();
}

function updateStreakBadges() {
  const today = todayDate();
  for (const r of routines) {
    const badge = document.querySelector(`[data-streak-id="${r.id}"]`);
    if (!badge) continue;
    const st = streakStats(r, anchorDate, today);
    badge.textContent = `${st.current}d`;
    badge.classList.toggle('is-zero', st.current === 0);
    badge.title = `Current streak: ${st.current} active ${st.current === 1 ? 'day' : 'days'} · Best: ${st.best}`;
  }
}

function drawChart(chartId, avgId, entries, celebrate = false) {
  const el = $(chartId);
  const sig = JSON.stringify(entries.map((e, i) => `${i}:${e.label}`));
  const measured = entries.filter((e) => e.l !== '\u2013');
  const avgVal = measured.length ? measured.reduce((s, e) => s + e.v, 0) / measured.length : null;
  animateStatNumber($(avgId), avgVal);

  if (el.dataset.sig === sig) {
    el.querySelectorAll('.bar').forEach((bar, i) => {
      const e = entries[i];
      const was = parseFloat(bar.dataset.to) || 0;
      bar.dataset.to = e.v;
      bar.title = e.t;
      bar.style.background = e.c;
      bar.style.setProperty('--bc', e.c);
      const valSpan = bar.querySelector('span');
      if (e.l === '\u2013') {
        delete valSpan.dataset.num;
        valSpan.textContent = '\u2013';
      } else {
        animateStatNumber(valSpan, e.v, { duration: 360 });
      }
      bar.style.height = `${e.v}%`;
      if (celebrate && e.v > was + 0.01) triggerAnim(bar, 'bar-up');
    });
    return;
  }

  el.dataset.sig = sig;
  el.innerHTML = entries.length ? entries.map((e) =>
    `<div class="group"><div class="bars"><div class="bar" data-to="${e.v}" style="height:0%;background:${e.c};--bc:${e.c}" title="${esc(e.t)}"><span${e.l === '\u2013' ? '' : ` data-num="${e.v}"`}>${esc(e.l ?? fmt(e.v))}</span></div></div><label>${esc(e.label)}</label></div>`
  ).join('') : '<p class="chart-empty">Add a routine to view metrics.</p>';

  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.querySelectorAll('.bar').forEach((bar) => { bar.style.height = `${bar.dataset.to}%`; });
  }));
}

function renderCharts(c, celebrate = false) {
  const startKey = (r) => startOf(r, anchorDate);
  const emptyReason = (r, endKey) => (startKey(r) > endKey ? `starts ${longDate(startKey(r))}` : 'no active days in span');
  const build = (r, i, k, endKey) => {
    const color = colorAt(i);
    if (!k.planned) return { label: r.name, v: 0, l: '\u2013', c: color, t: `${r.name}: ${emptyReason(r, endKey)}` };
    const v = Math.min(100, pct(k.done, k.planned));
    return { label: r.name, v, c: color, t: `${r.name}: ${k.done} of ${k.planned} active days (${fmt(v)})` };
  };

  const spans = Array.from({ length: Math.ceil(c.n / 7) }, (_, w) => ({ from: w * 7 + 1, to: Math.min(w * 7 + 7, c.n) }));
  cycleIndex = Math.max(0, Math.min(cycleIndex, spans.length - 1));
  const span = spans[cycleIndex];
  const range = span.from === span.to ? `D${span.from}` : `D${span.from}\u2013${span.to}`;
  $('cycleLabel').textContent = `W${cycleIndex + 1} · ${range}`;
  $('cyclePrevBtn').disabled = cycleIndex === 0;
  $('cycleNextBtn').disabled = cycleIndex === spans.length - 1;

  const weekEnd = dayKey(c, span.to);
  const monthEnd = dayKey(c, c.n);
  const endKey = keyOf(c.end);
  const todayKey = keyOf(todayDate());

  drawChart('pulseChart', 'avgPulse', routines.map((r, i) =>
    build(r, i, rangeStats(r, new Date(c.y, c.m, span.from), new Date(c.y, c.m, span.to), startKey(r)), weekEnd)
  ), celebrate);

  drawChart('monthChart', 'avgMonth', routines.map((r, i) =>
    build(r, i, rangeStats(r, new Date(c.y, c.m, 1), new Date(c.y, c.m, c.n), startKey(r)), monthEnd)
  ), celebrate);

  drawChart('streakChart', 'avgStreak', routines.map((r, i) =>
    build(r, i, rangeStats(r, parseKey(startKey(r)), c.end, startKey(r), todayKey), endKey)
  ), celebrate);
}

function renderAll(celebrate = false) {
  const c = calendar();
  renderMatrix(c);
  renderCharts(c, celebrate);
}

/* ---------- Dialogs ---------- */
const newDialog = $('newRoutineDialog');
const editDialog = $('routineDialog');
const anchorDialog = $('anchorDialog');
let editMode = 'modify';
let selectedIndex = 0;

function syncEditFields() {
  const r = routines[selectedIndex];
  $('editName').value = r ? r.name : '';
  if (r) editPicker.set(r.days);
}

function openEditDialog(mode) {
  editMode = mode;
  selectedIndex = 0;
  const modify = mode === 'modify';
  const empty = routines.length === 0;
  $('routineDialogTitle').textContent = modify ? 'Modify Routine' : 'Remove Routine';
  $('routineDialogEmpty').textContent = `No routines to ${modify ? 'modify' : 'remove'}.`;
  $('routineDialogEmpty').hidden = !empty;
  $('routineList').hidden = empty;
  $('editNameWrap').hidden = $('editCadenceWrap').hidden = $('editDaysWrap').hidden = empty || !modify;
  $('editName').required = modify;
  $('routineOk').hidden = empty;
  $('routineOk').textContent = modify ? 'Apply' : 'Remove';
  $('routineOk').classList.toggle('danger', !modify);
  $('routineList').innerHTML = '<legend class="sr-only">Choose a routine</legend>' + routines.map((r, i) =>
    `<label class="dialog-row"><input type="radio" name="selectedRoutine" value="${i}" ${i === selectedIndex ? 'checked' : ''}><span class="dialog-swatch" style="--c:${colorAt(i)}"></span><span class="dialog-name">${esc(r.name)}</span></label>`
  ).join('');
  syncEditFields();
  editDialog.showModal();
  if (!empty && modify) { $('editName').focus(); $('editName').select(); }
}

export function onRoutinesDayRollover(today, monthDelta) {
  if (viewOffset !== 0) viewOffset -= monthDelta;
  else cycleIndex = Math.floor((today.getDate() - 1) / 7);
  renderAll();
}

export function syncRoutinesFromStorage() {
  routines = loadRoutines();
  anchorDate = loadAnchorDate();
  [newDialog, editDialog, anchorDialog].forEach((d) => { if (d.open) d.close(); });
  renderAll();
}

function resetCycle() {
  cycleIndex = viewOffset === 0 ? Math.floor((calendar().today - 1) / 7) : 0;
}

export function stepMonth(delta) {
  viewOffset += delta;
  resetCycle();
  renderAll();
}

export function jumpMonthToday() {
  if (viewOffset === 0) return;
  viewOffset = 0;
  resetCycle();
  renderAll();
}

export function initRoutines() {
  $('prevMonthBtn').addEventListener('click', () => stepMonth(-1));
  $('nextMonthBtn').addEventListener('click', () => stepMonth(1));
  $('todayMonthBtn').addEventListener('click', jumpMonthToday);
  $('cyclePrevBtn').addEventListener('click', () => { if (cycleIndex > 0) { cycleIndex--; renderCharts(calendar()); } });
  $('cycleNextBtn').addEventListener('click', () => { cycleIndex++; renderCharts(calendar()); });

  $('matrixTable').addEventListener('change', (e) => {
    const el = e.target;
    if (!el.classList.contains('check')) return;
    const r = routines.find((x) => x.id === el.dataset.id);
    if (!r) return;
    const key = el.dataset.key;
    if (el.checked) {
      r.done[key] = true;
      if (key < r.start) r.start = key;
      triggerAnim(el, 'celebrate');
      triggerAnim(el.parentElement, 'celebrate');
    } else {
      delete r.done[key];
      if (cellState(r, parseKey(key), anchorDate, todayDate()) === 'rest') {
        el.disabled = true;
        el.parentElement.classList.add('rest');
        el.parentElement.title = CELL_NOTE.rest;
      }
    }
    saveRoutines(routines);
    updateStreakBadges();
    renderCharts(calendar(), el.checked);
  });

  const openNewDialog = () => {
    $('newName').value = '';
    newPicker.set(WEEK_ORDER);
    newDialog.showModal();
    $('newName').focus();
  };
  const openTrackDialog = () => {
    $('anchorInput').value = anchorDate || keyOf(todayDate());
    $('anchorReset').hidden = !anchorDate;
    anchorDialog.showModal();
  };

  $('addRoutineBtn').addEventListener('click', openNewDialog);
  $('emptyAddBtn').addEventListener('click', openNewDialog);
  $('newCancel').addEventListener('click', () => newDialog.close());
  $('newRoutineForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('newName').value.trim().slice(0, NAME_MAX).trim();
    if (!name) { $('newName').focus(); return; }
    routines.push(makeRoutine(name, newPicker.get()));
    saveRoutines(routines);
    renderAll();
    newDialog.close();
  });

  $('anchorBtn').addEventListener('click', openTrackDialog);
  $('emptyTrackBtn').addEventListener('click', openTrackDialog);
  $('anchorCancel').addEventListener('click', () => anchorDialog.close());
  $('anchorNow').addEventListener('click', () => { $('anchorInput').value = keyOf(todayDate()); });
  $('anchorReset').addEventListener('click', () => {
    anchorDate = null;
    saveAnchorDate(null);
    renderAll();
    anchorDialog.close();
  });
  $('anchorForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = $('anchorInput').value;
    if (!isRealDate(value)) { $('anchorInput').focus(); return; }
    anchorDate = value;
    saveAnchorDate(value);
    renderAll();
    anchorDialog.close();
  });

  $('modifyBtn').addEventListener('click', () => openEditDialog('modify'));
  $('removeBtn').addEventListener('click', () => openEditDialog('remove'));
  $('routineCancel').addEventListener('click', () => editDialog.close());
  $('routineList').addEventListener('change', (e) => { selectedIndex = parseInt(e.target.value, 10); syncEditFields(); });
  $('routineList').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

  [newDialog, editDialog, anchorDialog].forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  $('routineForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const index = selectedIndex;
    const r = routines[index];
    if (!r) { editDialog.close(); return; }

    if (editMode === 'modify') {
      const name = $('editName').value.trim().slice(0, NAME_MAX).trim();
      if (!name) { $('editName').focus(); return; }
      r.name = name;
      r.days = sortDays(editPicker.get());
      saveRoutines(routines);
      renderAll();
      editDialog.close();
      return;
    }

    routines.splice(index, 1);
    saveRoutines(routines);
    renderAll();
    editDialog.close();
    showUndo(`Removed "${r.name}"`, () => {
      routines.splice(Math.min(index, routines.length), 0, r);
      saveRoutines(routines);
      renderAll();
    });
  });

  renderAll();
}
