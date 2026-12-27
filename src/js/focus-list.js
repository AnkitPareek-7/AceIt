/* Daily Quests panel: temporal read-only/plan modes, carry-over, priority flags & 2x2 Execution Metrics */
import { $, COLOR_VARS, DATE_RE, FOCUS_KEY, ID_RE, ITEM_MAX, esc, fmt, keyOf, parseKey, todayDate, uid } from './config.js';
import { lsSet, readJSON } from './storage.js';
import { animateStatNumber, showUndo, triggerAnim } from './feedback.js';
import { computeFocusStats } from './focus-stats.js';

function cleanList(list) {
  if (!Array.isArray(list)) return [];
  const ids = new Set();
  const result = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, ITEM_MAX).trim() : '';
    if (!text) continue;
    let id = typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : uid();
    while (ids.has(id)) id = uid();
    ids.add(id);
    result.push({ id, text, done: raw.done === true });
  }
  return result;
}

export function repairFocusStore(data) {
  if (Array.isArray(data)) {
    const list = cleanList(data);
    return list.length ? { [keyOf(new Date())]: list } : {};
  }
  if (!data || typeof data !== 'object') return null;
  const store = {};
  for (const k of Object.keys(data)) {
    if (!DATE_RE.test(k)) continue;
    const list = cleanList(data[k]);
    if (list.length) store[k] = list;
  }
  return store;
}

function parsePriority(text) {
  const m = text.match(/^([!~])\s*(.+)$/);
  if (!m) return { level: 'normal', rank: 1, label: text };
  if (m[1] === '!') return { level: 'high', rank: 0, label: m[2] };
  return { level: 'low', rank: 2, label: m[2] };
}

let store = readJSON(FOCUS_KEY, () => ({}), repairFocusStore);
let dayOffset = 0;
let unlockedDateKey = null;

const viewedDate = () => { const t = todayDate(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + dayOffset); };
const viewedKey = () => keyOf(viewedDate());
const activeItems = () => store[viewedKey()] || [];
const saveStore = () => lsSet(FOCUS_KEY, JSON.stringify(store));
const colorAt = (index) => COLOR_VARS[index % COLOR_VARS.length];
const ratio = (t) => (t.items ? `${t.done}/${t.items}` : '\u2013');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const normText = (s) => s.trim().toLowerCase();

function setItemsFor(key, list) {
  if (list.length) store[key] = list;
  else delete store[key];
  saveStore();
}

function setItems(list) {
  setItemsFor(viewedKey(), list);
}

function getUnfinishedFromKey(sourceKey) {
  const todayKey = keyOf(todayDate());
  if (!sourceKey || sourceKey >= todayKey) return [];
  const todayTexts = new Set((store[todayKey] || []).map((t) => normText(t.text)));
  return (store[sourceKey] || []).filter((t) => !t.done && !todayTexts.has(normText(t.text)));
}

function latestPriorUnfinished() {
  const todayKey = keyOf(todayDate());
  const keys = Object.keys(store).filter((k) => k < todayKey && store[k]?.length).sort().reverse();
  for (const k of keys) {
    const items = getUnfinishedFromKey(k);
    if (items.length) return { key: k, date: parseKey(k), items };
  }
  return null;
}

function carryItemsToToday(sourceKey) {
  const missing = getUnfinishedFromKey(sourceKey);
  if (!missing.length) return;
  const todayKey = keyOf(todayDate());
  const prev = (store[todayKey] || []).slice();
  const added = missing.map((item) => ({ id: uid(), text: item.text, done: false }));
  const next = prev.concat(added);
  setItemsFor(todayKey, next);
  if (dayOffset !== 0) {
    dayOffset = 0;
    unlockedDateKey = null;
  }
  renderList();
  showUndo(`Carried over ${plural(added.length, 'quest')} to today`, () => {
    setItemsFor(todayKey, prev);
    renderList();
  });
}

function updateBox(id, { label, sub, rate, title }, celebrate) {
  const box = $(id);
  const fill = box.querySelector('.metric-fill');
  const value = box.querySelector('.sb-value');
  const prev = parseFloat(box.dataset.rate) || 0;
  const next = rate ?? 0;
  box.querySelector('.sb-label').textContent = label;
  box.querySelector('.sb-sub').textContent = sub;
  animateStatNumber(value, rate, { unitHtml: '<span class="sb-unit">%</span>', duration: 580 });
  box.title = title;
  box.dataset.rate = next;
  if (celebrate && next > prev + 0.01) {
    fill.classList.remove('bar-down');
    triggerAnim(fill, 'bar-up', 780);
  } else if (next < prev - 0.01) {
    fill.classList.remove('bar-up');
    triggerAnim(fill, 'bar-down', 620);
  }
  requestAnimationFrame(() => {
    fill.style.width = `${next}%`;
  });
}

function renderSummary(celebrate = false) {
  const today = todayDate();
  const date = viewedDate();
  const s = computeFocusStats(store, date, today);
  const short = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
  const monthShort = date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  const dayLabel = dayOffset === 0 ? 'Active Day' : short(date);
  const range = `${s.cycle.from === s.cycle.to ? '' : `${s.cycle.from}\u2013`}${s.cycle.to}`;
  const endMonth = new Date(date.getFullYear(), date.getMonth(), s.cycle.to).toLocaleDateString('en-US', { month: 'short' });

  updateBox('sbDay', {
    label: dayLabel,
    sub: ratio(s.day),
    rate: s.day.rate,
    title: s.day.items ? `${dayLabel}: ${s.day.done} of ${plural(s.day.items, 'item')} (${fmt(s.day.rate)})` : `${dayLabel}: no items`
  }, celebrate);

  const headLine = $('focusProgressLine');
  if (headLine) headLine.style.width = `${s.day.rate ?? 0}%`;

  updateBox('sbPrior', {
    label: 'Prior Active',
    sub: s.prior ? `${short(s.prior.date)} \u00b7 ${ratio(s.prior)}` : '\u2013',
    rate: s.prior?.rate ?? null,
    title: s.prior ? `Prior Active (${short(s.prior.date)}): ${s.prior.done} of ${plural(s.prior.items, 'item')} (${fmt(s.prior.rate)})` : 'No earlier active day'
  }, false);

  updateBox('sbMonth', {
    label: `Month (${monthShort})`,
    sub: s.month.items ? `${ratio(s.month)} \u00b7 ${s.month.days}d` : '\u2013',
    rate: s.month.rate,
    title: s.month.items ? `${monthShort}: ${s.month.done} of ${plural(s.month.items, 'item')} across ${plural(s.month.days, 'day')} (${fmt(s.month.rate)})` : `${monthShort}: no items`
  }, celebrate);

  updateBox('sbCycle', {
    label: `Week ${s.cycle.n}`,
    sub: ratio(s.cycle),
    rate: s.cycle.rate,
    title: s.cycle.items ? `Week ${s.cycle.n} (${endMonth} ${range}): ${s.cycle.done} of ${plural(s.cycle.items, 'item')} (${fmt(s.cycle.rate)})` : `Week ${s.cycle.n} (${endMonth} ${range}): no items`
  }, celebrate);
}

function renderModeBars(key, isToday, isPast, isFuture, isUnlocked) {
  const modeBar = $('focusModeBar');
  const modeTag = $('focusModeTag');
  const modeBtn = $('focusModeBtn');
  const modeCarryBtn = $('focusModeCarryBtn');
  const carryBar = $('focusCarryBar');
  const form = $('focusForm');

  form.hidden = !isToday && !isUnlocked;

  if (isToday) {
    modeBar.hidden = true;
    const carry = latestPriorUnfinished();
    if (carry) {
      const label = carry.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
      $('focusCarryText').textContent = `${plural(carry.items.length, 'unfinished quest')} from ${label}`;
      carryBar.dataset.source = carry.key;
      carryBar.hidden = false;
    } else {
      carryBar.hidden = true;
    }
    return;
  }

  carryBar.hidden = true;
  modeBar.hidden = false;

  if (isPast) {
    modeTag.textContent = isUnlocked ? 'Editing' : 'Read-Only';
    modeTag.className = `mode-tag${isUnlocked ? ' is-editing' : ''}`;
    modeBtn.textContent = isUnlocked ? 'Done' : 'Edit';
    modeBtn.className = isUnlocked ? 'primary-btn mode-btn' : 'ctrl-btn mode-btn';
    const missing = getUnfinishedFromKey(key);
    modeCarryBtn.hidden = missing.length === 0;
    modeCarryBtn.textContent = missing.length ? `Carry (${missing.length})` : 'Carry';
    modeCarryBtn.title = `Copy ${plural(missing.length, 'unfinished quest')} to today`;
  } else if (isFuture) {
    modeTag.textContent = isUnlocked ? 'Planning' : 'Future';
    modeTag.className = `mode-tag${isUnlocked ? ' is-editing' : ' is-future'}`;
    modeBtn.textContent = isUnlocked ? 'Done' : 'Plan Future Quest';
    modeBtn.className = isUnlocked ? 'ctrl-btn mode-btn' : 'primary-btn mode-btn';
    modeCarryBtn.hidden = true;
  }
}

function renderList() {
  const list = $('focusList');
  const key = viewedKey();
  const isToday = dayOffset === 0;
  const isPast = dayOffset < 0;
  const isFuture = dayOffset > 0;
  const isUnlocked = unlockedDateKey === key;
  const canToggle = isToday || (isPast && isUnlocked);
  const canEditItems = isToday || isUnlocked;

  const items = activeItems()
    .map((item, idx) => ({ item, idx, prio: parsePriority(item.text) }))
    .sort((a, b) => a.prio.rank - b.prio.rank || a.idx - b.idx);

  const dateText = viewedDate().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
  $('focusDateLabel').textContent = dateText;
  $('focusTodayBtn').disabled = isToday;
  $('focusNextBtn').disabled = false;

  renderModeBars(key, isToday, isPast, isFuture, isUnlocked);

  if (items.length) {
    list.innerHTML = items.map(({ item, idx, prio }) => {
      const badge = prio.level === 'high'
        ? '<span class="prio-tag is-high" title="High priority">[!]</span>'
        : prio.level === 'low'
          ? '<span class="prio-tag is-low" title="Low priority">[~]</span>'
          : '';
      const lockedCls = !canToggle ? ' is-readonly' : '';
      const prioCls = prio.level !== 'normal' ? ` prio-${prio.level}` : '';
      const checkTitle = isFuture ? 'Upcoming quest' : !canToggle ? 'Click Edit to toggle past quests' : '';
      return `
        <li class="focus-item${item.done ? ' is-done' : ''}${lockedCls}${prioCls}" style="--tc:${colorAt(idx)}">
          <label class="focus-toggle"${checkTitle ? ` title="${checkTitle}"` : ''}>
            <input type="checkbox" class="focus-check sr-only" data-item="${item.id}" ${item.done ? 'checked' : ''} ${!canToggle ? 'disabled' : ''} aria-label="Toggle ${esc(item.text)}">
            <span class="focus-box" aria-hidden="true"></span>
            ${badge}
            <span class="focus-text${item.done ? ' done' : ''}">${esc(prio.label)}</span>
          </label>
          ${canEditItems ? `<button type="button" class="focus-drop" data-drop="${item.id}" aria-label="Drop ${esc(item.text)}">Drop</button>` : ''}
        </li>
      `;
    }).join('');
  } else if (isToday) {
    list.innerHTML = '<li class="focus-empty">No quests.</li>';
  } else if (isFuture) {
    list.innerHTML = isUnlocked
      ? '<li class="focus-empty">Add a future quest above.</li>'
      : '<li class="focus-empty">No quests planned.<div class="empty-action"><button type="button" class="primary-btn" id="emptyPlanFutureBtn">Plan Future Quest</button></div></li>';
  } else {
    list.innerHTML = '<li class="focus-empty">Nothing logged.</li>';
  }

  renderSummary();
}

export function stepFocusDay(delta) {
  dayOffset += delta;
  unlockedDateKey = null;
  renderList();
}

export function jumpFocusToday() {
  if (dayOffset === 0 && unlockedDateKey === null) return;
  dayOffset = 0;
  unlockedDateKey = null;
  renderList();
}

export function focusQuestPrompt() {
  if (!$('focusForm').hidden) {
    $('focusInput').focus();
    return;
  }
  const modeBtn = $('focusModeBtn');
  if (modeBtn && !$('focusModeBar').hidden) modeBtn.focus();
}

export function onFocusDayRollover(dayDelta) {
  if (dayOffset !== 0) dayOffset -= dayDelta;
  renderList();
}

export function syncFocusFromStorage() {
  store = readJSON(FOCUS_KEY, () => ({}), repairFocusStore);
  renderList();
}

export function initFocusList() {
  $('focusPrevBtn').addEventListener('click', () => stepFocusDay(-1));
  $('focusNextBtn').addEventListener('click', () => stepFocusDay(1));
  $('focusTodayBtn').addEventListener('click', jumpFocusToday);

  const toggleUnlock = () => {
    const key = viewedKey();
    const opening = unlockedDateKey !== key;
    unlockedDateKey = opening ? key : null;
    renderList();
    if (opening && !$('focusForm').hidden) $('focusInput').focus();
  };

  $('focusModeBtn').addEventListener('click', toggleUnlock);
  $('focusModeCarryBtn').addEventListener('click', () => carryItemsToToday(viewedKey()));
  $('focusCarryBtn').addEventListener('click', () => {
    const source = $('focusCarryBar').dataset.source;
    if (source) carryItemsToToday(source);
  });

  $('focusForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (dayOffset !== 0 && unlockedDateKey !== viewedKey()) return;
    const text = $('focusInput').value.trim();
    if (!text) return;
    const next = activeItems().slice();
    next.push({ id: uid(), text: text.slice(0, ITEM_MAX), done: false });
    $('focusInput').value = '';
    setItems(next);
    renderList();
  });

  $('focusList').addEventListener('change', (e) => {
    const id = e.target.dataset.item;
    if (!id) return;
    const canToggle = dayOffset === 0 || (dayOffset < 0 && unlockedDateKey === viewedKey());
    if (!canToggle) {
      e.target.checked = !e.target.checked;
      return;
    }
    const item = activeItems().find((t) => t.id === id);
    if (!item) return;
    item.done = e.target.checked;
    const row = e.target.closest('.focus-item');
    const box = row.querySelector('.focus-box');
    row.classList.toggle('is-done', item.done);
    row.querySelector('.focus-text').classList.toggle('done', item.done);
    if (item.done) {
      row.classList.remove('uncheck-glow');
      box.classList.remove('uncheck-glow');
      triggerAnim(row, 'celebrate', 620);
      triggerAnim(box, 'celebrate', 620);
    } else {
      row.classList.remove('celebrate');
      box.classList.remove('celebrate');
      triggerAnim(row, 'uncheck-glow', 520);
      triggerAnim(box, 'uncheck-glow', 520);
    }
    saveStore();
    renderSummary(item.done);
  });

  $('focusList').addEventListener('click', (e) => {
    if (e.target.closest('#emptyPlanFutureBtn')) {
      unlockedDateKey = viewedKey();
      renderList();
      $('focusInput').focus();
      return;
    }
    const id = e.target.dataset.drop;
    if (!id) return;
    if (dayOffset !== 0 && unlockedDateKey !== viewedKey()) return;
    const key = viewedKey();
    const items = activeItems();
    const index = items.findIndex((t) => t.id === id);
    if (index < 0) return;
    const removed = items[index];
    setItems(items.filter((t) => t.id !== id));
    renderList();
    showUndo(`Dropped "${removed.text}"`, () => {
      const restored = (store[key] || []).slice();
      restored.splice(Math.min(index, restored.length), 0, removed);
      store[key] = restored;
      saveStore();
      renderList();
    });
  });

  renderList();
}
