/* Protocol matrix, 3-column metrics deck, reordering, colors, measure habits & dialogs */
import {
  $, COLOR_VARS, DAY_NAMES, HEX_RE, NAME_MAX, WEEK, WEEK_ORDER,
  esc, fmt, isRealDate, keyOf, pad, parseKey, pct, todayDate
} from './config.js';
import {
  cleanGoal, cleanUnit, fitDays, loadAnchorDate, loadRoutines, makeRoutine, saveAnchorDate, saveRoutines, sortDays
} from './routine-data.js';
import { cellState, lockOf, rangeStats, startOf, streakStats } from './routine-stats.js';
import { getSavedColors } from './accent.js';
import { animateStatNumber, showUndo, triggerAnim } from './feedback.js';

const cadenceLabel = (n) => (n === 7 ? 'Daily (7 days / wk)' : n === 1 ? '1 day / wk' : `${n} days / wk`);
const abbr = (d) => WEEK.find((w) => w.d === d).n.slice(0, 3);
const letter = (d) => WEEK.find((w) => w.d === d).l;
const longDate = (key) => parseKey(key).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const colorOf = (r, index) => (r && r.color ? r.color : COLOR_VARS[index % COLOR_VARS.length]);
const fmtNum = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '';
  return v >= 100 ? String(Math.round(v)) : String(+v.toFixed(1));
};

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
let dragFromIndex = null;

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

function makeTypeToggle(radioName, wrapEl, unitField, unitInput, goalLabel, goalInput) {
  const radios = [...document.querySelectorAll(`input[name="${radioName}"]`)];
  const get = () => {
    const val = radios.find((r) => r.checked)?.value;
    return val === 'measure' ? 'measure' : val === 'count' ? 'count' : 'simple';
  };
  const sync = () => {
    const t = get();
    const isMeasure = t === 'measure';
    const isCount = t === 'count';
    wrapEl.hidden = t === 'simple';
    wrapEl.classList.toggle('is-single', isCount);
    unitField.hidden = !isMeasure;
    unitInput.required = isMeasure;
    goalLabel.textContent = isCount ? 'Daily Target (opt.)' : 'Daily Goal (opt.)';
    goalInput.placeholder = isCount ? 'e.g. 8' : 'e.g. 2';
    goalInput.step = isCount ? '1' : 'any';
    goalInput.min = isCount ? '1' : '0.01';
  };
  const set = (type, unit = '', goal = null) => {
    const norm = type === 'measure' ? 'measure' : type === 'count' ? 'count' : 'simple';
    radios.forEach((r) => { r.checked = r.value === norm; });
    unitInput.value = unit || '';
    goalInput.value = goal ? String(goal) : '';
    sync();
  };
  radios.forEach((r) => r.addEventListener('change', sync));
  return { get, set, sync };
}

function makeHabitColorPicker(swatchesEl, pickerEl) {
  let selected = null;
  const render = () => {
    const palette = getSavedColors();
    const autoBtn = `<button type="button" class="hc-swatch hc-auto${!selected ? ' is-active' : ''}" data-hc="" title="Auto color (cycles palette)" aria-pressed="${!selected}">Auto</button>`;
    const btns = palette.map((c) => {
      const active = selected === c.hex;
      return `<button type="button" class="hc-swatch${active ? ' is-active' : ''}" data-hc="${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}" aria-pressed="${active}" style="background:${c.hex}"></button>`;
    }).join('');
    swatchesEl.innerHTML = autoBtn + btns;
    if (selected && HEX_RE.test(selected)) pickerEl.value = selected;
  };
  swatchesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.hc-swatch');
    if (!btn) return;
    selected = btn.dataset.hc ? btn.dataset.hc.toLowerCase() : null;
    render();
  });
  pickerEl.addEventListener('input', (e) => {
    selected = e.target.value.toLowerCase();
    render();
  });
  return {
    get: () => selected,
    set: (hex) => { selected = hex && HEX_RE.test(hex) ? hex.toLowerCase() : null; render(); },
    refresh: render
  };
}

const newPicker = makeDayPicker($('newDays'), $('newCadence'), $('newHint'));
const editPicker = makeDayPicker($('editDays'), $('editCadence'), $('editHint'));
const newType = makeTypeToggle('newType', $('newMeasureWrap'), $('newUnitField'), $('newUnit'), $('newGoalLabel'), $('newGoal'));
const editType = makeTypeToggle('editType', $('editMeasureWrap'), $('editUnitField'), $('editUnit'), $('editGoalLabel'), $('editGoal'));
const newColor = makeHabitColorPicker($('newColorSwatches'), $('newColorPicker'));
const editColor = makeHabitColorPicker($('editColorSwatches'), $('editColorPicker'));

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

/* What the Start buttons show: one date when every habit agrees, otherwise "Mixed". */
function trackingSummary() {
  const locks = [...new Set(routines.map((r) => lockOf(r, anchorDate)))];
  if (locks.length > 1) return { text: 'Mixed', short: 'Mixed', info: 'Habits have different tracking dates.' };
  const date = locks.length ? locks[0] : anchorDate;
  if (!date) return { text: '', short: 'Set', info: 'No tracking date set yet.' };
  return {
    text: longDate(date),
    short: longDate(date).replace(/,\s*\d{4}$/, '').trim(),
    info: `Tracking from ${longDate(date)}.`
  };
}

function renderAnchorNote() {
  const note = $('anchorNote');
  const sum = trackingSummary();
  note.hidden = !sum.text;
  note.textContent = sum.text ? `Start: ${sum.text}` : '';
  const startBtn = $('startDateBtn');
  const startVal = $('startDateValue');
  if (startVal) startVal.textContent = sum.short;
  if (startBtn) {
    startBtn.title = sum.info;
    startBtn.setAttribute('aria-label', `${sum.info} Change tracking date`);
  }
  const stepText = $('emptyTrackStatus');
  if (stepText) stepText.textContent = sum.text ? `Start: ${sum.text}` : 'Set your tracking day';
}

function syncScrollHint() {
  const hint = $('scrollHint');
  if (!hint) return;
  if ($('matrixWrap').hidden) { hint.hidden = true; return; }
  const scroller = $('matrixTable').parentElement;
  hint.hidden = scroller.scrollWidth <= scroller.clientWidth + 2;
}

function focusTodayColumn(c) {
  const month = `${c.y}-${c.m}`;
  if ($('matrixWrap').hidden) { syncScrollHint(); return; }
  if (month === lastGridMonth) { syncScrollHint(); return; }
  lastGridMonth = month;
  const scroller = $('matrixTable').parentElement;
  const todayCell = $('matrixTable').querySelector('th.today');
  if (!todayCell || scroller.scrollWidth <= scroller.clientWidth) {
    scroller.scrollLeft = 0;
  } else {
    scroller.scrollLeft = Math.max(0, todayCell.offsetLeft - (scroller.clientWidth - todayCell.offsetWidth) / 2);
  }
  syncScrollHint();
}

function renderMatrix(c) {
  const today = todayDate();
  const todayKey = keyOf(today);
  const days = Array.from({ length: c.n }, (_, i) => i + 1);
  const cycles = Math.ceil(c.n / 7);
  const wstart = (d) => (d % 7 === 1 ? 'wstart' : '');

  let names = '<tr class="r-wk"><th class="sub-heading" aria-label="Protocols"></th></tr><tr class="r-day"><th></th></tr>';
  let prog = '<tr class="r-wk"><th class="prog-heading" aria-label="Progress">Prog</th></tr><tr class="r-day"><th class="prog-sub">So far</th></tr>';
  let grid = '<tr class="r-wk">';
  for (let w = 0; w < cycles; w++) {
    grid += `<th class="wk wstart" colspan="${Math.min(7, c.n - w * 7)}">W${w + 1}</th>`;
  }
  grid += '</tr><tr class="r-day">' + days.map((d) => {
    const name = DAY_NAMES[new Date(c.y, c.m, d).getDay()];
    const key = dayKey(c, d);
    // A day header is dimmed only when no habit is being tracked yet on that day.
    const locks = routines.map((r) => lockOf(r, anchorDate));
    const before = locks.length > 0 && locks.every((l) => l && key < l);
    const isStart = locks.includes(key);
    const cls = [wstart(d), d === c.today ? 'today' : '', before ? 'before' : '', isStart ? 'tstart' : ''].filter(Boolean).join(' ');
    const title = isStart ? `${name}: tracking date` : name;
    return `<th class="${cls}" title="${title}" aria-label="${title} ${d}"><span class="dn">${pad(d)}</span><span class="dw" aria-hidden="true">${name[0]}</span></th>`;
  }).join('') + '</tr>';

  names += routines.map((r, i) => {
    const partial = r.days.length < 7;
    const st = streakStats(r, anchorDate, today);
    const sTitle = `Current streak: ${st.current} active ${st.current === 1 ? 'day' : 'days'} · Best: ${st.best}`;
    let unitTag = '';
    if (r.type === 'measure') {
      unitTag = `<span class="unit-meta" title="Measure unit${r.goal ? ` · goal ${fmtNum(r.goal)} ${esc(r.unit || '')}` : ''}">${r.goal ? fmtNum(r.goal) : ''}${esc(r.unit || 'u')}</span><span class="meta-sep" aria-hidden="true">·</span>`;
    } else if (r.type === 'count') {
      unitTag = `<span class="unit-meta" title="Count habit${r.goal ? ` · target ${fmtNum(r.goal)}` : ''}">${r.goal ? `${fmtNum(r.goal)}x` : '&times;'}</span><span class="meta-sep" aria-hidden="true">·</span>`;
    }
    return `<tr class="r-row" data-idx="${i}" draggable="true" style="--c:${colorOf(r, i)}"><td class="name" title="${lockOf(r, anchorDate) ? `Tracking from ${longDate(lockOf(r, anchorDate))}. ` : ''}Drag to reorder"><div class="name-row"><span class="drag-grip" aria-hidden="true">⋮⋮</span><span class="tag">${esc(r.name)}</span><span class="name-meta">${unitTag}<span class="streak-meta${st.current === 0 ? ' is-zero' : ''}" data-streak-id="${r.id}" data-streak="${st.current}" title="${sTitle}">${st.current}d</span><span class="meta-sep" aria-hidden="true">·</span><span class="goal-meta"${partial ? ` title="${r.days.map(abbr).join(', ')}"` : ''}>${partial ? r.days.map(letter).join('') : '7D'}</span></span></div></td></tr>`;
  }).join('');

  prog += routines.map((r, i) => {
    const sk = startOf(r, anchorDate);
    const k = rangeStats(r, parseKey(sk), c.end, sk, todayKey);
    const rate = k.planned ? Math.min(100, pct(k.done, k.planned)) : null;
    const tip = k.planned
      ? `${esc(r.name)}: ${k.done} of ${k.planned} active days (${fmt(rate)})`
      : `${esc(r.name)}: no active days yet`;
    return `<tr class="r-row" style="--c:${colorOf(r, i)}"><td class="prog-cell" data-prog-cell="${r.id}" title="${tip}"><div class="prog-wrap"><span class="prog-val" data-prog-id="${r.id}"${rate === null ? '' : ` data-num="${rate}"`}>${rate === null ? '&ndash;' : fmt(rate)}</span><div class="prog-track"><div class="prog-fill" data-prog-bar="${r.id}" style="width:${rate === null ? 0 : rate}%"></div></div></div></td></tr>`;
  }).join('');

  grid += routines.map((r, i) => {
    const startKey = startOf(r, anchorDate);
    return `<tr class="r-row" style="--c:${colorOf(r, i)}">` + days.map((d) => {
      const key = dayKey(c, d);
      const state = cellState(r, new Date(c.y, c.m, d), anchorDate, today);
      const off = state === 'locked' || state === 'future' || state === 'rest';
      const missed = state === 'open' && key < todayKey && key >= startKey && !r.done[key];
      const cls = [wstart(d), d === c.today ? 'today-col' : '', state === 'rest' ? 'rest' : '', state === 'locked' ? 'locked' : '', key === lockOf(r, anchorDate) ? 'tstart' : ''].filter(Boolean).join(' ');

      if (r.type === 'count') {
        const val = Math.round(r.values?.[key] || 0);
        const hasVal = val > 0;
        const met = hasVal && (!r.goal || val >= r.goal);
        const fillPct = hasVal && r.goal ? Math.min(100, (val / r.goal) * 100) : (hasVal ? 100 : 0);
        const mCls = ['measure-cell count-cell', met ? 'is-filled' : hasVal ? 'is-partial' : '', missed ? 'is-missed' : ''].filter(Boolean).join(' ');
        const tip = off
          ? (CELL_NOTE[state] || '')
          : `${esc(r.name)} (${key}): ${val}${r.goal ? ` / ${fmtNum(r.goal)}` : ''}${missed ? ' · missed' : ''} — click +1 · Shift/right-click −1`;
        return `<td class="${cls}"${tip ? ` title="${tip}"` : ''}><button type="button" class="${mCls}" data-kind="count" data-id="${r.id}" data-key="${key}" style="--fill:${fillPct}%" ${off ? 'disabled' : ''} aria-label="${esc(r.name)} ${key} count ${val}${missed ? ' missed' : ''}">${hasVal ? val : ''}</button></td>`;
      }

      if (r.type === 'measure') {
        const val = r.values?.[key] || 0;
        const hasVal = val > 0;
        const met = hasVal && (!r.goal || val >= r.goal);
        const fillPct = hasVal && r.goal ? Math.min(100, (val / r.goal) * 100) : (hasVal ? 100 : 0);
        const mCls = ['measure-cell', met ? 'is-filled' : hasVal ? 'is-partial' : '', missed ? 'is-missed' : ''].filter(Boolean).join(' ');
        const unitStr = r.unit ? ` ${r.unit}` : '';
        const tip = off
          ? (CELL_NOTE[state] || '')
          : `${esc(r.name)} (${key}): ${hasVal ? `${fmtNum(val)}${unitStr}` : 'not logged'}${r.goal ? ` / ${fmtNum(r.goal)}${unitStr}` : ''}${missed ? ' · missed' : ''} — click to edit`;
        return `<td class="${cls}"${tip ? ` title="${tip}"` : ''}><button type="button" class="${mCls}" data-kind="measure" data-id="${r.id}" data-key="${key}" style="--fill:${fillPct}%" ${off ? 'disabled' : ''} aria-label="${esc(r.name)} ${key} ${hasVal ? fmtNum(val) + unitStr : 'empty'}${missed ? ' missed' : ''}">${hasVal ? esc(fmtNum(val)) : ''}</button></td>`;
      }

      const cCls = missed ? 'check is-missed' : 'check';
      const tip = CELL_NOTE[state] || (missed ? `${esc(r.name)} (${key}): missed` : '');
      return `<td class="${cls}"${tip ? ` title="${tip}"` : ''}><input type="checkbox" class="${cCls}" data-id="${r.id}" data-key="${key}" ${r.done[key] ? 'checked' : ''} ${off ? 'disabled' : ''} aria-label="${esc(r.name)} ${key}${missed ? ' missed' : ''}"></td>`;
    }).join('') + '</tr>';
  }).join('');

  $('routineNames').innerHTML = names;
  $('matrixTable').innerHTML = grid;
  $('routineProgress').innerHTML = prog;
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
    const prev = parseInt(badge.dataset.streak, 10);
    const st = streakStats(r, anchorDate, today);
    badge.dataset.streak = String(st.current);
    badge.textContent = `${st.current}d`;
    badge.classList.toggle('is-zero', st.current === 0);
    badge.title = `Current streak: ${st.current} active ${st.current === 1 ? 'day' : 'days'} · Best: ${st.best}`;
    if (!Number.isNaN(prev) && st.current !== prev) {
      triggerAnim(badge, st.current > prev ? 'num-up' : 'num-down', 620);
    }
  }
}

function updateProgressColumn() {
  const c = calendar();
  const todayKey = keyOf(todayDate());
  for (const r of routines) {
    const valEl = document.querySelector(`[data-prog-id="${r.id}"]`);
    const barEl = document.querySelector(`[data-prog-bar="${r.id}"]`);
    const cellEl = document.querySelector(`[data-prog-cell="${r.id}"]`);
    if (!valEl || !barEl) continue;
    const sk = startOf(r, anchorDate);
    const k = rangeStats(r, parseKey(sk), c.end, sk, todayKey);
    const rate = k.planned ? Math.min(100, pct(k.done, k.planned)) : null;
    animateStatNumber(valEl, rate, { duration: 540 });
    barEl.style.width = `${rate === null ? 0 : rate}%`;
    if (cellEl) {
      cellEl.title = k.planned
        ? `${r.name}: ${k.done} of ${k.planned} active days (${fmt(rate)})`
        : `${r.name}: no active days yet`;
    }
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
      const increased = e.v > was + 0.01;
      const decreased = e.v < was - 0.01;
      bar.dataset.to = e.v;
      bar.title = e.t;
      bar.style.setProperty('--bc', e.c);
      const valSpan = bar.querySelector('span');
      if (e.l === '\u2013') {
        delete valSpan.dataset.num;
        valSpan.textContent = '\u2013';
      } else {
        animateStatNumber(valSpan, e.v, { duration: 540 });
      }
      // Restart pulse animation BEFORE updating height so forced reflow doesn't cancel the height transition
      if (celebrate && increased) {
        bar.classList.remove('bar-down');
        triggerAnim(bar, 'bar-up', 850);
      } else if (decreased) {
        bar.classList.remove('bar-up');
        triggerAnim(bar, 'bar-down', 650);
      }
      requestAnimationFrame(() => {
        bar.style.height = `${e.v}%`;
      });
    });
    return;
  }

  el.dataset.sig = sig;
  el.innerHTML = entries.length ? entries.map((e) =>
    `<div class="group"><div class="bars"><div class="bar" data-to="${e.v}" style="height:0%;--bc:${e.c}" title="${esc(e.t)}"><span${e.l === '\u2013' ? '' : ` data-num="${e.v}"`}>${esc(e.l ?? fmt(e.v))}</span></div></div><label>${esc(e.label)}</label></div>`
  ).join('') : '<p class="chart-empty">&ndash;</p>';

  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.querySelectorAll('.bar').forEach((bar) => {
      bar.style.height = `${bar.dataset.to}%`;
    });
  }));
}

function sumValues(r, from, to, startKey) {
  if ((r.type !== 'measure' && r.type !== 'count') || !r.values) return 0;
  let total = 0;
  for (const d = new Date(from.getFullYear(), from.getMonth(), from.getDate()); d <= to; d.setDate(d.getDate() + 1)) {
    const key = keyOf(d);
    if (key < startKey) continue;
    if (r.values[key] > 0) total += r.values[key];
  }
  return total;
}

function renderCharts(c, celebrate = false) {
  const startKey = (r) => startOf(r, anchorDate);
  const emptyReason = (r, endKey) => (startKey(r) > endKey ? `starts ${longDate(startKey(r))}` : 'no active days in span');
  const build = (r, i, k, endKey, from, to) => {
    const color = colorOf(r, i);
    if (!k.planned) return { label: r.name, v: 0, l: '\u2013', c: color, t: `${r.name}: ${emptyReason(r, endKey)}` };
    const v = Math.min(100, pct(k.done, k.planned));
    const extra = r.type === 'measure'
      ? ` · total ${fmtNum(sumValues(r, from, to, startKey(r)))}${r.unit ? ` ${r.unit}` : ''}`
      : r.type === 'count'
        ? ` · total ${Math.round(sumValues(r, from, to, startKey(r)))}`
        : '';
    return { label: r.name, v, c: color, t: `${r.name}: ${k.done} of ${k.planned} active days (${fmt(v)})${extra}` };
  };

  const spans = Array.from({ length: Math.ceil(c.n / 7) }, (_, w) => ({ from: w * 7 + 1, to: Math.min(w * 7 + 7, c.n) }));
  cycleIndex = Math.max(0, Math.min(cycleIndex, spans.length - 1));
  const span = spans[cycleIndex];
  const range = span.from === span.to ? `${span.from}` : `${span.from}\u2013${span.to}`;
  $('cycleLabel').textContent = `W${cycleIndex + 1} · ${range}`;
  $('cyclePrevBtn').disabled = cycleIndex === 0;
  $('cycleNextBtn').disabled = cycleIndex === spans.length - 1;

  const weekFrom = new Date(c.y, c.m, span.from);
  const weekTo = new Date(c.y, c.m, span.to);
  const monthFrom = new Date(c.y, c.m, 1);
  const monthTo = new Date(c.y, c.m, c.n);
  const weekEnd = dayKey(c, span.to);
  const monthEnd = dayKey(c, c.n);
  const endKey = keyOf(c.end);
  const todayKey = keyOf(todayDate());

  // Days that haven't happened yet don't count, and today only counts once it's done.
  const upTo = (to) => (to < todayDate() ? to : todayDate());

  drawChart('pulseChart', 'avgPulse', routines.map((r, i) =>
    build(r, i, rangeStats(r, weekFrom, upTo(weekTo), startKey(r), todayKey), weekEnd, weekFrom, weekTo)
  ), celebrate);

  drawChart('monthChart', 'avgMonth', routines.map((r, i) =>
    build(r, i, rangeStats(r, monthFrom, upTo(monthTo), startKey(r), todayKey), monthEnd, monthFrom, monthTo)
  ), celebrate);

  drawChart('streakChart', 'avgStreak', routines.map((r, i) => {
    const sf = parseKey(startKey(r));
    return build(r, i, rangeStats(r, sf, c.end, startKey(r), todayKey), endKey, sf, c.end);
  }), celebrate);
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
const measureDialog = $('measureDialog');
let editMode = 'modify';
let selectedIndex = 0;
let activeMeasure = null;
let editTrack = { value: '', cleared: false };

function renderRoutineRadioList() {
  const modify = editMode === 'modify';
  $('routineList').innerHTML = '<legend class="sr-only">Choose a routine</legend>' + routines.map((r, i) => {
    const orderBtns = modify && routines.length > 1
      ? `<span class="order-btns">
          <button type="button" class="order-btn" data-move="-1" data-idx="${i}" title="Move up" aria-label="Move ${esc(r.name)} up" ${i === 0 ? 'disabled' : ''}>&uarr;</button>
          <button type="button" class="order-btn" data-move="1" data-idx="${i}" title="Move down" aria-label="Move ${esc(r.name)} down" ${i === routines.length - 1 ? 'disabled' : ''}>&darr;</button>
        </span>`
      : '';
    const typeTag = r.type === 'measure'
      ? `<span class="dialog-unit">${esc(r.unit || 'unit')}</span>`
      : r.type === 'count'
        ? `<span class="dialog-unit">${r.goal ? `${fmtNum(r.goal)}x` : 'cnt'}</span>`
        : '';
    return `<div class="dialog-row-wrap"><label class="dialog-row"><input type="radio" name="selectedRoutine" value="${i}" ${i === selectedIndex ? 'checked' : ''}><span class="dialog-swatch" style="--c:${colorOf(r, i)}"></span><span class="dialog-name">${esc(r.name)}</span>${typeTag}</label>${orderBtns}</div>`;
  }).join('');
}

function syncEditFields() {
  const r = routines[selectedIndex];
  $('editName').value = r ? r.name : '';
  if (r) {
    editPicker.set(r.days);
    editType.set(r.type, r.unit || '', r.goal || null);
    editColor.set(r.color || null);
    editTrack = { value: startOf(r, anchorDate), cleared: false };
    $('editTrack').value = editTrack.value;
    syncEditTrackHint(r);
  }
}

function syncEditTrackHint(r) {
  const own = !!r.track && !editTrack.cleared;
  $('editTrackHint').textContent = own
    ? 'This habit has its own tracking date.'
    : anchorDate ? `Following the combined date (${longDate(anchorDate)}).` : 'Counting from the day this habit began.';
  $('editTrackClear').hidden = !own;
  $('editTrackClear').textContent = anchorDate ? 'Use combined date' : 'Remove own date';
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
  $('editNameWrap').hidden = $('editTypeWrap').hidden = $('editColorWrap').hidden = $('editCadenceWrap').hidden = $('editDaysWrap').hidden = $('editTrackWrap').hidden = empty || !modify;
  if (empty || !modify) $('editMeasureWrap').hidden = true;
  $('editName').required = modify;
  $('editUnit').required = modify && !empty && routines[0]?.type === 'measure';
  $('routineOk').hidden = empty;
  $('routineOk').textContent = modify ? 'Apply' : 'Remove';
  $('routineOk').classList.toggle('danger', !modify);
  renderRoutineRadioList();
  syncEditFields();
  editDialog.showModal();
  if (!empty && modify) { $('editName').focus(); $('editName').select(); }
}

function moveRoutine(from, to) {
  if (from === to || from < 0 || to < 0 || from >= routines.length || to >= routines.length) return;
  const [item] = routines.splice(from, 1);
  routines.splice(to, 0, item);
  saveRoutines(routines);
  if (selectedIndex === from) selectedIndex = to;
  else if (from < selectedIndex && to >= selectedIndex) selectedIndex--;
  else if (from > selectedIndex && to <= selectedIndex) selectedIndex++;
  renderAll();
}

function openMeasureDialog(routineId, key, cellBtn) {
  const r = routines.find((x) => x.id === routineId);
  if (!r) return;
  activeMeasure = { id: routineId, key, cellBtn };
  const val = r.values?.[key] || '';
  const unitStr = r.unit ? ` (${r.unit})` : '';
  $('measureTitle').textContent = r.name;
  $('measureSub').textContent = longDate(key);
  $('measureUnitLabel').textContent = `Amount${unitStr}`;
  $('measureInput').value = val ? String(val) : '';
  const hint = $('measureGoalHint');
  if (r.goal) {
    hint.hidden = false;
    hint.textContent = `Daily goal: ${fmtNum(r.goal)}${r.unit ? ` ${r.unit}` : ''}`;
  } else {
    hint.hidden = true;
  }
  $('measureClear').hidden = !(r.values?.[key] > 0);
  measureDialog.showModal();
  $('measureInput').focus();
  $('measureInput').select();
}

function commitMeasureValue(rawVal) {
  if (!activeMeasure) return;
  const { id, key } = activeMeasure;
  const r = routines.find((x) => x.id === id);
  if (!r) return;
  if (!r.values) r.values = {};
  const prevDone = !!r.done[key];
  const val = Number(rawVal);
  const valid = Number.isFinite(val) && val > 0;
  let celebrate = false;

  if (valid) {
    r.values[key] = +val.toFixed(4);
    const met = !r.goal || r.values[key] >= r.goal;
    if (met) {
      r.done[key] = true;
      if (key < r.start) r.start = key;
      celebrate = !prevDone;
    } else {
      delete r.done[key];
    }
  } else {
    delete r.values[key];
    delete r.done[key];
  }

  saveRoutines(routines);
  measureDialog.close();
  renderAll(celebrate);

  // Highlight the updated cell smoothly
  const updatedBtn = document.querySelector(`.measure-cell[data-id="${id}"][data-key="${key}"]`);
  if (updatedBtn) {
    const cls = valid ? 'celebrate' : 'uncheck-glow';
    triggerAnim(updatedBtn, cls, 600);
    triggerAnim(updatedBtn.parentElement, cls, 600);
  }
  activeMeasure = null;
}

export function onRoutinesDayRollover(today, monthDelta) {
  if (viewOffset !== 0) viewOffset -= monthDelta;
  else cycleIndex = Math.floor((today.getDate() - 1) / 7);
  renderAll();
}

export function syncRoutinesFromStorage() {
  routines = loadRoutines();
  anchorDate = loadAnchorDate();
  [newDialog, editDialog, anchorDialog, measureDialog].forEach((d) => { if (d.open) d.close(); });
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

  // Checkbox toggle for simple habits
  $('matrixTable').addEventListener('change', (e) => {
    const el = e.target;
    if (!el.classList.contains('check')) return;
    const r = routines.find((x) => x.id === el.dataset.id);
    if (!r) return;
    const key = el.dataset.key;
    const today = todayDate();
    const todayKey = keyOf(today);
    const st = cellState(r, parseKey(key), anchorDate, today);
    if (el.checked) {
      r.done[key] = true;
      if (key < r.start) r.start = key;
      el.classList.remove('uncheck-glow', 'is-missed');
      el.parentElement.classList.remove('uncheck-glow');
      el.parentElement.title = '';
      triggerAnim(el, 'celebrate', 650);
      triggerAnim(el.parentElement, 'celebrate', 650);
    } else {
      delete r.done[key];
      el.classList.remove('celebrate');
      el.parentElement.classList.remove('celebrate');
      triggerAnim(el, 'uncheck-glow', 540);
      triggerAnim(el.parentElement, 'uncheck-glow', 540);
      const afterState = cellState(r, parseKey(key), anchorDate, today);
      if (afterState === 'rest') {
        el.disabled = true;
        el.classList.remove('is-missed');
        el.parentElement.classList.add('rest');
        el.parentElement.title = CELL_NOTE.rest;
      } else {
        const missedNow = st === 'open' && key < todayKey && key >= startOf(r, anchorDate);
        el.classList.toggle('is-missed', missedNow);
        el.parentElement.title = missedNow ? `${r.name} (${key}): missed` : '';
      }
    }
    saveRoutines(routines);
    updateStreakBadges();
    updateProgressColumn();
    renderCharts(calendar(), el.checked);
  });

  // Adjust a count habit directly in-cell (+1 / -1)
  const stepCountCell = (btn, delta) => {
    const id = btn.dataset.id;
    const key = btn.dataset.key;
    const r = routines.find((x) => x.id === id);
    if (!r) return;
    if (!r.values) r.values = {};
    const prev = Math.round(r.values[key] || 0);
    const next = Math.max(0, prev + delta);
    const prevDone = !!r.done[key];
    let celebrate = false;

    if (next > 0) {
      r.values[key] = next;
      const met = !r.goal || next >= r.goal;
      if (met) {
        r.done[key] = true;
        if (key < r.start) r.start = key;
        celebrate = !prevDone;
      } else {
        delete r.done[key];
      }
    } else {
      delete r.values[key];
      delete r.done[key];
    }

    saveRoutines(routines);
    const today = todayDate();
    const todayKey = keyOf(today);
    const stNow = cellState(r, parseKey(key), anchorDate, today);
    const metNow = next > 0 && (!r.goal || next >= r.goal);
    const missedNow = stNow === 'open' && key < todayKey && key >= startOf(r, anchorDate) && !r.done[key];
    const fillPct = next > 0 && r.goal ? Math.min(100, (next / r.goal) * 100) : (next > 0 ? 100 : 0);
    btn.textContent = next > 0 ? String(next) : '';
    btn.style.setProperty('--fill', `${fillPct}%`);
    btn.classList.toggle('is-filled', metNow);
    btn.classList.toggle('is-partial', next > 0 && !metNow);
    btn.classList.toggle('is-missed', missedNow);
    btn.setAttribute('aria-label', `${r.name} ${key} count ${next}${missedNow ? ' missed' : ''}`);
    btn.parentElement.title = `${r.name} (${key}): ${next}${r.goal ? ` / ${fmtNum(r.goal)}` : ''}${missedNow ? ' · missed' : ''} — click +1 · Shift/right-click −1`;

    const cls = delta > 0 ? 'celebrate' : 'uncheck-glow';
    btn.classList.remove('celebrate', 'uncheck-glow');
    btn.parentElement.classList.remove('celebrate', 'uncheck-glow');
    triggerAnim(btn, cls, 560);
    triggerAnim(btn.parentElement, cls, 560);

    if (next === 0 && stNow === 'rest') {
      btn.disabled = true;
      btn.classList.remove('is-missed');
      btn.parentElement.classList.add('rest');
      btn.parentElement.title = CELL_NOTE.rest;
    }

    updateStreakBadges();
    updateProgressColumn();
    renderCharts(calendar(), celebrate || (delta > 0 && next > 0));
  };

  // Count (+1 / Shift-click -1) & Measure cell click
  $('matrixTable').addEventListener('click', (e) => {
    const btn = e.target.closest('.measure-cell');
    if (!btn || btn.disabled) return;
    if (btn.dataset.kind === 'count') {
      stepCountCell(btn, e.shiftKey ? -1 : 1);
      return;
    }
    openMeasureDialog(btn.dataset.id, btn.dataset.key, btn);
  });

  // Right-click decrements a Count cell by 1
  $('matrixTable').addEventListener('contextmenu', (e) => {
    const btn = e.target.closest('.measure-cell[data-kind="count"]');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    stepCountCell(btn, -1);
  });

  // Direct drag-and-drop reordering on #routineNames rows
  const namesTable = $('routineNames');
  namesTable.addEventListener('dragstart', (e) => {
    const row = e.target.closest('tr.r-row');
    if (!row) return;
    dragFromIndex = parseInt(row.dataset.idx, 10);
    row.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragFromIndex)); } catch {}
  });
  namesTable.addEventListener('dragover', (e) => {
    if (dragFromIndex === null) return;
    const row = e.target.closest('tr.r-row');
    if (!row) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    namesTable.querySelectorAll('tr.r-row').forEach((tr) => tr.classList.remove('drag-over-top', 'drag-over-bottom'));
    const to = parseInt(row.dataset.idx, 10);
    if (to !== dragFromIndex) {
      row.classList.add(to < dragFromIndex ? 'drag-over-top' : 'drag-over-bottom');
    }
  });
  namesTable.addEventListener('drop', (e) => {
    if (dragFromIndex === null) return;
    const row = e.target.closest('tr.r-row');
    if (!row) return;
    e.preventDefault();
    const to = parseInt(row.dataset.idx, 10);
    const from = dragFromIndex;
    dragFromIndex = null;
    moveRoutine(from, to);
  });
  namesTable.addEventListener('dragend', () => {
    dragFromIndex = null;
    namesTable.querySelectorAll('tr.r-row').forEach((tr) => tr.classList.remove('is-dragging', 'drag-over-top', 'drag-over-bottom'));
  });

  const openNewDialog = () => {
    $('newName').value = '';
    newType.set('simple', '', null);
    newColor.set(null);
    newPicker.set(WEEK_ORDER);
    $('newTrack').value = keyOf(todayDate());
    newDialog.showModal();
    $('newName').focus();
  };
  /* "All habits" edits the combined date; picking one habit edits only that habit's date. */
  const trackTarget = () => routines.find((r) => r.id === $('anchorTarget').value) || null;
  const fillTrackDialog = () => {
    const r = trackTarget();
    const current = r ? lockOf(r, anchorDate) : anchorDate;
    $('anchorInput').value = current || (r ? r.start : keyOf(todayDate()));
    $('anchorReset').hidden = r ? !r.track : !(anchorDate || routines.some((x) => x.track));
    $('anchorReset').textContent = r ? (anchorDate ? 'Use combined' : 'Remove own date') : 'Reset';
    $('anchorCurrentInfo').textContent = r
      ? (r.track ? `Own date: ${longDate(r.track)}.` : anchorDate ? `Follows the combined date: ${longDate(anchorDate)}.` : 'No tracking date set yet.')
      : trackingSummary().info;
    $('anchorScopeNote').textContent = r
      ? `Only "${r.name}" changes. Earlier days are locked and left out of its statistics.`
      : 'One date for every habit. It replaces any individual dates.';
  };
  const openTrackDialog = () => {
    $('anchorTarget').innerHTML = '<option value="">All habits (combined)</option>' + routines.map((r) => {
      const lock = lockOf(r, anchorDate);
      return `<option value="${r.id}">${esc(r.name)}${lock ? ` · ${longDate(lock)}` : ''}</option>`;
    }).join('');
    fillTrackDialog();
    anchorDialog.showModal();
  };

  /* Apply a date (or null to clear) to the chosen target, with Undo. */
  const applyTracking = (value) => {
    const r = trackTarget();
    const before = { anchor: anchorDate, own: new Map(routines.map((x) => [x.id, x.track])) };
    if (r) {
      if (value) r.track = value;
      else delete r.track;
    } else {
      anchorDate = value;
      saveAnchorDate(value);
      routines.forEach((x) => { delete x.track; });
    }
    saveRoutines(routines);
    renderAll();
    anchorDialog.close();
    showUndo(r ? `Tracking date updated for "${r.name}"` : 'Tracking date updated for all habits', () => {
      anchorDate = before.anchor;
      saveAnchorDate(anchorDate);
      routines.forEach((x) => {
        if (before.own.get(x.id)) x.track = before.own.get(x.id);
        else delete x.track;
      });
      saveRoutines(routines);
      renderAll();
    });
  };

  $('addRoutineBtn').addEventListener('click', openNewDialog);
  $('emptyAddBtn').addEventListener('click', openNewDialog);
  $('newCancel').addEventListener('click', () => newDialog.close());
  $('newRoutineForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('newName').value.trim().slice(0, NAME_MAX).trim();
    if (!name) { $('newName').focus(); return; }
    const type = newType.get();
    const unit = type === 'measure' ? cleanUnit($('newUnit').value) : '';
    if (type === 'measure' && !unit) { $('newUnit').focus(); return; }
    const goal = type === 'measure'
      ? cleanGoal($('newGoal').value)
      : type === 'count'
        ? (cleanGoal($('newGoal').value) ? Math.max(1, Math.round(cleanGoal($('newGoal').value))) : null)
        : null;
    const track = $('newTrack').value;
    if (!isRealDate(track)) { $('newTrack').focus(); return; }
    routines.push(makeRoutine(name, newPicker.get(), { type, unit, goal, color: newColor.get(), track }));
    saveRoutines(routines);
    renderAll();
    newDialog.close();
  });

  $('measureCancel').addEventListener('click', () => { activeMeasure = null; measureDialog.close(); });
  $('measureClear').addEventListener('click', () => commitMeasureValue(0));
  $('measureForm').addEventListener('submit', (e) => {
    e.preventDefault();
    commitMeasureValue($('measureInput').value);
  });

  $('anchorBtn').addEventListener('click', openTrackDialog);
  $('startDateBtn')?.addEventListener('click', openTrackDialog);
  $('emptyTrackBtn').addEventListener('click', openTrackDialog);
  $('anchorCancel').addEventListener('click', () => anchorDialog.close());
  $('anchorNow').addEventListener('click', () => { $('anchorInput').value = keyOf(todayDate()); });
  $('anchorTarget').addEventListener('change', fillTrackDialog);
  $('anchorReset').addEventListener('click', () => applyTracking(null));
  $('anchorForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = $('anchorInput').value;
    if (!isRealDate(value)) { $('anchorInput').focus(); return; }
    applyTracking(value);
  });

  $('editTrackClear').addEventListener('click', () => {
    const r = routines[selectedIndex];
    if (!r) return;
    editTrack = { value: anchorDate || r.start, cleared: true };
    $('editTrack').value = editTrack.value;
    syncEditTrackHint(r);
  });

  $('modifyBtn').addEventListener('click', () => openEditDialog('modify'));
  $('removeBtn').addEventListener('click', () => openEditDialog('remove'));
  $('routineCancel').addEventListener('click', () => editDialog.close());
  $('routineList').addEventListener('change', (e) => {
    if (e.target.name !== 'selectedRoutine') return;
    selectedIndex = parseInt(e.target.value, 10);
    syncEditFields();
  });
  $('routineList').addEventListener('click', (e) => {
    const moveBtn = e.target.closest('.order-btn');
    if (!moveBtn || moveBtn.disabled) return;
    const from = parseInt(moveBtn.dataset.idx, 10);
    const delta = parseInt(moveBtn.dataset.move, 10);
    moveRoutine(from, from + delta);
    renderRoutineRadioList();
  });
  $('routineList').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

  [newDialog, editDialog, anchorDialog, measureDialog].forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  $('routineForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const index = selectedIndex;
    const r = routines[index];
    if (!r) { editDialog.close(); return; }

    if (editMode === 'modify') {
      const name = $('editName').value.trim().slice(0, NAME_MAX).trim();
      if (!name) { $('editName').focus(); return; }
      const type = editType.get();
      const unit = type === 'measure' ? cleanUnit($('editUnit').value) : '';
      if (type === 'measure' && !unit) { $('editUnit').focus(); return; }
      const goal = type === 'measure'
        ? cleanGoal($('editGoal').value)
        : type === 'count'
          ? (cleanGoal($('editGoal').value) ? Math.max(1, Math.round(cleanGoal($('editGoal').value))) : null)
          : null;
      // Only pin a date to this habit if the person changed it.
      const track = $('editTrack').value;
      if (isRealDate(track) && track !== editTrack.value) r.track = track;
      else if (editTrack.cleared) delete r.track;
      r.name = name;
      r.days = sortDays(editPicker.get());
      r.color = editColor.get();
      r.type = type;
      if (type === 'measure' || type === 'count') {
        if (type === 'measure') r.unit = unit;
        else delete r.unit;
        r.goal = goal;
        if (!r.values) r.values = {};
        if (type === 'count') {
          for (const k of Object.keys(r.values)) {
            const iv = Math.round(r.values[k]);
            if (iv > 0) r.values[k] = iv;
            else delete r.values[k];
          }
        }
        // Re-evaluate completion against updated goal if numeric values exist
        for (const k of Object.keys(r.values)) {
          if (r.values[k] > 0) {
            if (!r.goal || r.values[k] >= r.goal) r.done[k] = true;
            else delete r.done[k];
          }
        }
      } else {
        delete r.unit;
        delete r.goal;
        delete r.values;
      }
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

  window.addEventListener('resize', syncScrollHint);
  renderAll();
}
