/* Phone and tablet: habit cards instead of the month grid.
   Phone: swipe between Habits and Quests, with one stats card always on screen.
   Tablet: bottom Habits/Quests tabs. The month table stays in the page (hidden).
   Cards read from it and forward taps to it, so saving, streaks and sync keep working. */
const CARDS = ['Week', 'Month', 'Consistency'];
const TABS = ['habits', 'quests', 'schedule']; // left to right
const $ = (id) => document.getElementById(id);

const ICONS = {
  schedule: '<svg height="15" width="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/></svg>',
  habits: '<svg height="15" width="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5l2 2 5-5"/></svg>',
  quests: '<svg height="15" width="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4 6l1 1 2-2"/><path d="M4 12l1 1 2-2"/><circle cx="5.5" cy="18" r="1"/></svg>',
  flame: '<svg class="habit-streak-icon" height="10" width="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.5 2c.3 3.2-1.8 5.2-2.9 7-.5.9-.9 2-.8 3 .1.5.4 1 .8 1.2-.2-.9.1-1.9.8-2.6.1 1.6 1 2.7 1.9 3.6.9.9 1.6 2 1.6 3.4 0 2.1-1.6 3.9-3.9 4.2-3.4.4-6.3-2.1-6.5-5.5-.2-3.3 1.7-6.1 4-8.4C9.4 6 11.4 4.1 12.5 2Zm2.3 5.2c2.5 2 4.7 5.2 4.7 8.4 0 3.6-2.9 6.4-6.6 6.4a6.4 6.4 0 0 1-1.2-.1c2-.6 3.6-2.4 3.6-4.7 0-1.9-.9-3.3-2-4.4-.6-.6-1.1-1.2-1.4-2 .9-.3 2.1-1.6 2.9-3.6Z"/></svg>'
};

let switcher = null;
let isPhone = true;
let showYear = false;
let navSlot = null;
let view = null;
let mobileTabs = null;
let observer = null;
let activeTab = 'habits';
let swipeStart = null;
let statsToggle = null;
let statsDrawer = null;
let statsDrawerInner = null;
let prefObserver = null;
const narrowScreen = window.matchMedia('(max-width: 1000px)'); // three stats cards don't fit side by side
const wantsStatsToggle = () => isPhone && document.documentElement.getAttribute('data-mobile-stats-toggle') === 'on';
const applyStatsLayout = () => {
  configureStats(isPhone || narrowScreen.matches);
  applyStatsTogglePref();
};
let pressAt = null;
let month = '';
let end = 0; // last day shown in the seven-day strip
let jumpTo = ''; // 'first' or 'last' week after the arrows change month
let frame = 0;
let holdTimer = 0;
let held = false;
const activeChipAnims = new Map();

const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};

const days = () => [...$('matrixTable').querySelectorAll('tr.r-day th')];
const todayNumber = () => days().findIndex((th) => th.classList.contains('today')) + 1; // 0 if another month
const isFutureMonth = () => !todayNumber() && !$('matrixTable').querySelector('.check:not(:disabled), .measure-cell:not(:disabled)');

/* The newest day the strip may end on: today, or the end of the month. */
const lastDay = () => todayNumber() || days().length;

/* A button or chip that stands in for one cell of the hidden table. */
function proxy(source, cls, name, dayLabel) {
  const btn = make('button', cls);
  btn.type = 'button';
  const isCheck = source.matches('.check');
  const done = isCheck ? source.checked : source.classList.contains('is-filled');
  btn.classList.toggle('is-done', done);
  btn.classList.toggle('is-partial', source.classList.contains('is-partial'));
  btn.classList.toggle('is-missed', source.classList.contains('is-missed') && !done);
  btn.disabled = source.disabled;
  btn.dataset.id = source.dataset.id;
  btn.dataset.key = source.dataset.key;
  const value = isCheck ? '' : source.textContent.trim();
  if (isCheck) btn.setAttribute('aria-pressed', String(done));
  btn.setAttribute('aria-label', `${name}, ${dayLabel}: ${value || (done ? 'done' : 'not done')}`);

  const animKey = `${source.dataset.id}|${source.dataset.key}`;
  const now = Date.now();
  const srcCls = source.classList.contains('celebrate')
    ? 'celebrate'
    : source.classList.contains('uncheck-glow')
      ? 'uncheck-glow'
      : '';
  let entry = activeChipAnims.get(animKey);
  if (srcCls && (!entry || entry.cls !== srcCls || now - entry.startedAt >= 560)) {
    entry = { cls: srcCls, startedAt: now };
    activeChipAnims.set(animKey, entry);
  }
  if (entry) {
    const elapsed = now - entry.startedAt;
    const duration = entry.cls === 'celebrate' ? 540 : 460;
    if (elapsed < duration) {
      btn.classList.add(entry.cls);
      btn.style.animationDelay = `-${elapsed}ms`;
    } else {
      activeChipAnims.delete(animKey);
    }
  }
  return { btn, value, done, isCheck };
}

function render() {
  frame = 0;
  if (!view) return;
  const wrap = $('matrixWrap');
  view.hidden = wrap.hidden;
  if (navSlot) navSlot.hidden = wrap.hidden;
  if (wrap.hidden) return;

  const heads = days();
  const label = $('monthLabel').textContent;
  const today = todayNumber();
  if (label !== month) {
    month = label;
    if (jumpTo === 'first') end = Math.min(7, lastDay());
    else if (jumpTo === 'last') end = lastDay();
    else end = isFutureMonth() ? 7 : lastDay();
    jumpTo = '';
  }
  // Early in a month the strip still shows the first full week.
  end = Math.min(Math.max(end, 7), heads.length);
  const start = Math.max(1, end - 6);
  const shown = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  const [mon, year] = month.split(' ');
  const monShort = mon.slice(0, 3);

  const focused = view.contains(document.activeElement) ? { ...document.activeElement.dataset, cls: document.activeElement.classList[0] } : null;

  const nav = make('div', 'week-nav');
  const startBtn = make('button', 'ctrl-btn start-nav-btn');
  const prev = make('button', 'ctrl-btn sq-btn', '←');
  const next = make('button', 'ctrl-btn sq-btn', '→');
  const todayBtn = make('button', 'ctrl-btn today-btn', 'Today');
  startBtn.type = prev.type = next.type = todayBtn.type = 'button';
  startBtn.dataset.anchor = '1';
  prev.dataset.step = '-1';
  next.dataset.step = '1';
  todayBtn.dataset.today = '1';
  const startRaw = $('anchorNote')?.textContent?.trim() ?? '';
  const startCleaned = startRaw.replace(/^Start:\s*/i, '').trim();
  const startShort = startCleaned ? startCleaned.replace(/,\s*\d{4}$/, '').trim() : 'Set';
  startBtn.setAttribute('title', startCleaned ? `Tracking start date: ${startCleaned}` : 'Choose the date you start tracking from');
  startBtn.setAttribute('aria-label', startCleaned ? `Current tracking from ${startCleaned}` : 'Set tracking start date');
  startBtn.append(make('b', '', startShort));
  prev.setAttribute('aria-label', 'Previous week');
  next.setAttribute('aria-label', 'Next week');
  todayBtn.setAttribute('aria-label', 'Jump to current week');
  next.disabled = !!today && end >= today;
  const navLabel = make('span', 'week-nav-label', `${monShort} ${start}–${end}${showYear && year ? ` ${year}` : ''}`);
  nav.append(startBtn, prev, navLabel, next, todayBtn);
  if (navSlot) navSlot.replaceChildren(nav);

  const names = $('routineNames').querySelectorAll('tr.r-row');
  const rows = $('matrixTable').querySelectorAll('tr.r-row');
  const progress = $('routineProgress').querySelectorAll('tr.r-row');

  const cards = [...rows].map((row, i) => {
    const name = names[i].querySelector('.tag').textContent;
    const card = make('article', 'habit-card');
    card.style.setProperty('--c', row.style.getPropertyValue('--c'));
    const unit = names[i].querySelector('.unit-meta')?.textContent ?? '';
    const goal = parseFloat(unit.replace(/,/g, ''));

    const head = make('div', 'habit-head');
    const text = make('div', 'habit-text');
    const titleRow = make('div', 'habit-title-row');
    const streakEl = names[i].querySelector('.streak-meta');
    const streak = streakEl?.textContent ?? '0d';
    const isZero = streakEl?.classList.contains('is-zero') || streak === '0d';
    const rate = progress[i]?.querySelector('.prog-val');
    const percent = rate?.dataset.num === undefined ? '–' : `${Math.round(rate.dataset.num * 10) / 10}%`;

    const stats = make('span', 'habit-inline-stats');
    stats.setAttribute('aria-label', `${streak} streak, ${percent} so far`);

    const streakSpan = make('span', `habit-stat habit-streak${isZero ? ' is-zero' : ''}`);
    streakSpan.title = 'Current streak';
    streakSpan.innerHTML = ICONS.flame;
    streakSpan.append(make('span', '', streak));

    const sep = make('span', 'habit-stat-sep', '·');
    sep.setAttribute('aria-hidden', 'true');

    const pctSpan = make('span', 'habit-stat habit-pct', `${percent} so far`);
    pctSpan.title = 'Cumulative progress so far since start date';

    stats.append(streakSpan, sep, pctSpan);
    titleRow.append(make('h3', '', name), stats);
    text.append(titleRow);
    head.append(text);

    const strip = make('div', 'day-strip');
    // Today's chip is wider and doubles as the mark button.
    strip.style.gridTemplateColumns = shown.map((d) => `minmax(0, ${d === today ? 1.8 : 1}fr)`).join(' ');
    shown.forEach((d) => {
      const th = heads[d - 1];
      const cell = row.cells[d - 1].firstElementChild;
      const { btn, value, done, isCheck } = proxy(cell, 'day-chip', name, `${mon} ${d}`);
      let top = th.querySelector('.dw').textContent;
      let main = value || (done ? '✓' : String(d));
      if (d === today) {
        btn.classList.add('is-today');
        top = '';
        if (cell.disabled) main = row.cells[d - 1].classList.contains('locked') ? 'Later' : 'Rest';
        else if (isCheck) main = done ? 'Done' : 'Mark';
        else if (cell.dataset.kind === 'count') main = `${goal ? `${value || 0}/${goal}` : value || 0} +`;
        else main = value || 'Log';
      }
      if (top) btn.append(make('small', '', top));
      btn.append(make('b', '', main));
      strip.append(btn);
    });

    card.append(head, strip);
    return card;
  });

  view.replaceChildren(...cards);
  syncStatsWeek(end);
  if (focused?.cls) view.querySelector(`.${focused.cls}[data-id="${focused.id}"][data-key="${focused.key}"]`)?.focus({ preventScroll: true });
}

const queueRender = () => { frame ||= requestAnimationFrame(render); };

const sourceFor = (btn) => $('matrixTable').querySelector(`[data-id="${btn.dataset.id}"][data-key="${btn.dataset.key}"]`);

function step(direction) {
  const limit = lastDay();
  if (direction < 0) {
    if (end > 7) end = Math.max(7, end - 7);
    else { jumpTo = 'last'; $('prevMonthBtn').click(); }
  } else if (end < limit) {
    end = Math.min(limit, end + 7);
  } else {
    jumpTo = 'first';
    $('nextMonthBtn').click();
  }
  queueRender();
}

function onClick(e) {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (held) { held = false; return; }
  if (btn.dataset.anchor) { $('anchorBtn')?.click(); return; }
  if (btn.dataset.step) { step(Number(btn.dataset.step)); return; }
  if (btn.dataset.today) {
    if (!todayNumber()) {
      jumpTo = 'last';
      $('todayMonthBtn').click();
    } else {
      end = lastDay();
    }
    queueRender();
    return;
  }
  if (btn.dataset.id && btn.dataset.key) {
    activeChipAnims.delete(`${btn.dataset.id}|${btn.dataset.key}`);
  }
  sourceFor(btn)?.click();
  queueRender();
}

/* Hold (or right-click) a count habit to subtract 1. */
function subtract(btn) {
  const source = sourceFor(btn);
  if (source?.dataset.kind !== 'count') return false;
  if (btn.dataset.id && btn.dataset.key) {
    activeChipAnims.delete(`${btn.dataset.id}|${btn.dataset.key}`);
  }
  source.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  queueRender();
  return true;
}

function onPointerDown(e) {
  held = false;
  const btn = e.target.closest('button[data-id]');
  if (e.pointerType !== 'touch' || !btn) return;
  pressAt = { x: e.clientX, y: e.clientY };
  holdTimer = setTimeout(() => { held = subtract(btn); }, 600);
}

const cancelHold = () => clearTimeout(holdTimer);

/* A finger that travels is swiping or scrolling, not holding. */
function onPointerMove(e) {
  if (pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10) cancelHold();
}

function onContextMenu(e) {
  const btn = e.target.closest('button[data-id]');
  if (!btn) return;
  e.preventDefault();
  cancelHold();
  if (held) return; // the hold timer already handled it
  const done = subtract(btn);
  held = done && e.button !== 2; // a touch long-press is followed by a click on some phones
}

function syncStatsWeek(day) {
  const cycleLabel = $('cycleLabel');
  if (!cycleLabel || !day) return;
  const targetW = Math.floor((day - 1) / 7);
  for (let i = 0; i < 6; i++) {
    const m = cycleLabel.textContent.match(/^W(\d+)/);
    if (!m) break;
    const cur = Number(m[1]) - 1;
    if (cur === targetW) break;
    const btn = cur > targetW ? $('cyclePrevBtn') : $('cycleNextBtn');
    if (!btn || btn.disabled) break;
    btn.click();
    const after = cycleLabel.textContent.match(/^W(\d+)/);
    if (!after || Number(after[1]) - 1 === cur) break;
  }
}

function showCard(index) {
  const grid = document.querySelector('.metrics-grid');
  if (grid) grid.dataset.card = index;
  switcher?.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
}

/* Phones and narrow tablets show one stats card with a switcher; wider tablets show all three. */
function configureStats(oneAtATime) {
  const strip = document.querySelector('.metrics-strip');
  const grid = document.querySelector('.metrics-grid');
  if (!strip || !grid) return;

  if (!oneAtATime) {
    teardownStatsToggle();
    switcher?.remove();
    switcher = null;
    delete grid.dataset.card;
    return;
  }
  if (switcher) return;
  switcher = make('div', 'stat-switch');
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Choose a stats card');
  CARDS.forEach((name, i) => {
    const btn = make('button', '', name);
    btn.type = 'button';
    btn.addEventListener('click', () => showCard(i));
    switcher.append(btn);
  });
  strip.prepend(switcher);
  showCard(0);
}

function setStatsOpen(open) {
  const panel = document.querySelector('.matrix-panel');
  panel?.classList.toggle('is-stats-open', open);
  if (statsDrawer) statsDrawer.setAttribute('aria-hidden', String(!open));
  if (!statsToggle) return;
  statsToggle.setAttribute('aria-expanded', String(open));
  statsToggle.textContent = open ? 'Hide stats ▴' : 'Show stats ▾';
}

function teardownStatsToggle() {
  const strip = document.querySelector('.metrics-strip');
  const grid = document.querySelector('.metrics-grid');
  document.querySelector('.matrix-panel')?.classList.remove('has-stats-toggle', 'is-stats-open');
  if (statsDrawer && strip) {
    if (switcher) strip.prepend(switcher);
    if (grid) strip.append(grid);
    statsDrawer.remove();
  }
  statsToggle?.remove();
  statsToggle = statsDrawer = statsDrawerInner = null;
}

/* Stats stay fixed on screen by default; mobile users can opt into the collapsible toggle inside Style. */
function applyStatsTogglePref() {
  const strip = document.querySelector('.metrics-strip');
  const grid = document.querySelector('.metrics-grid');
  if (!strip || !grid || !switcher || !wantsStatsToggle()) {
    teardownStatsToggle();
    return;
  }
  if (statsToggle) return;

  statsToggle = make('button', 'stats-toggle');
  statsToggle.type = 'button';
  statsToggle.addEventListener('click', () => setStatsOpen(statsToggle.getAttribute('aria-expanded') !== 'true'));

  statsDrawer = make('div', 'stats-drawer');
  statsDrawerInner = make('div', 'stats-drawer-inner');
  statsDrawerInner.append(switcher, grid);
  statsDrawer.append(statsDrawerInner);
  strip.append(statsToggle, statsDrawer);

  document.querySelector('.matrix-panel')?.classList.add('has-stats-toggle');
  setStatsOpen(false);
}

function setTab(tab) {
  activeTab = TABS.includes(tab) ? tab : 'habits';
  const board = document.querySelector('.board');
  if (board) board.dataset.tab = activeTab;
  if (mobileTabs) {
    mobileTabs.querySelectorAll('button').forEach((btn) => {
      const active = btn.dataset.tab === activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
}

/* Phone gets two small page dots; tablet gets labelled tabs. */
function buildMobileChrome() {
  mobileTabs?.remove();
  mobileTabs = make('nav', isPhone ? 'page-dots' : 'mobile-tabs');
  mobileTabs.setAttribute('aria-label', 'Switch section');
  [
    ['habits', 'Habits', ICONS.habits],
    ['quests', 'Quests', ICONS.quests],
    ['schedule', 'Schedule', ICONS.schedule]
  ].forEach(([tab, label, icon]) => {
    const btn = make('button', isPhone ? 'page-dot' : 'mobile-tab-btn');
    btn.type = 'button';
    btn.dataset.tab = tab;
    if (isPhone) {
      btn.setAttribute('aria-label', label);
    } else {
      btn.innerHTML = icon;
      btn.append(make('span', '', label));
    }
    btn.addEventListener('click', () => setTab(tab));
    mobileTabs.append(btn);
  });
  document.querySelector('.shell')?.append(mobileTabs);
  setTab(activeTab);
}

/* Swipe between Habits, Quests and Schedule (phone only). The cards follow the finger. */
function onSwipeStart(e) {
  const t = e.touches[0];
  swipeStart = isPhone && e.touches.length === 1 && !e.target.closest('input, textarea, select, dialog')
    ? { x: t.clientX, y: t.clientY, time: Date.now(), dragging: false }
    : null;
}

function onSwipeMove(e) {
  if (!swipeStart) return;
  const dx = e.touches[0].clientX - swipeStart.x;
  const dy = e.touches[0].clientY - swipeStart.y;
  if (!swipeStart.dragging) {
    if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { swipeStart = null; return; } // vertical scroll
    if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swipeStart.dragging = true;
    cancelHold();
  }
  const board = e.currentTarget;
  const at = TABS.indexOf(activeTab);
  const drag = at === 0 ? Math.min(0, dx) : at === TABS.length - 1 ? Math.max(0, dx) : dx;
  board.classList.add('is-dragging');
  board.style.setProperty('--drag', `${drag}px`);
}

function endDrag() {
  const board = document.querySelector('.board');
  board?.classList.remove('is-dragging');
  board?.style.removeProperty('--drag');
}

function onSwipeEnd(e) {
  const start = swipeStart;
  swipeStart = null;
  endDrag();
  if (!start?.dragging || e.type === 'touchcancel') return;
  const dx = e.changedTouches[0].clientX - start.x;
  const flick = Date.now() - start.time < 300 && Math.abs(dx) > 40;
  if (!flick && Math.abs(dx) < window.innerWidth * 0.3) return;
  const next = TABS.indexOf(activeTab) + (dx < 0 ? 1 : -1);
  setTab(TABS[Math.max(0, Math.min(TABS.length - 1, next))]);
}

export function enable(options = {}) {
  const nextPhone = options.isPhone ?? true;
  const nextShowYear = options.showYear ?? false;

  if (view) {
    const yearChanged = showYear !== nextShowYear;
    showYear = nextShowYear;
    if (isPhone !== nextPhone) {
      isPhone = nextPhone;
      buildMobileChrome();
      applyStatsLayout();
    }
    if (yearChanged) queueRender();
    return;
  }

  isPhone = nextPhone;
  showYear = nextShowYear;
  buildMobileChrome();

  // Put Start | ← week → | Today inside the fixed Habits panel header alongside symbol buttons
  const panelHead = document.querySelector('.matrix-panel .panel-head');
  const toolbar = panelHead?.querySelector('.toolbar');
  if (panelHead && toolbar) {
    navSlot = make('div', 'week-nav-slot');
    navSlot.addEventListener('click', onClick);
    panelHead.insertBefore(navSlot, toolbar);
  }

  applyStatsLayout();
  narrowScreen.addEventListener('change', applyStatsLayout);

  prefObserver = new MutationObserver(applyStatsTogglePref);
  prefObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mobile-stats-toggle'] });

  const board = document.querySelector('.board');
  board.addEventListener('touchstart', onSwipeStart, { passive: true });
  board.addEventListener('touchmove', onSwipeMove, { passive: true });
  board.addEventListener('touchend', onSwipeEnd, { passive: true });
  board.addEventListener('touchcancel', onSwipeEnd, { passive: true });

  view = make('div', 'habit-view');
  view.addEventListener('click', onClick);
  view.addEventListener('pointerdown', onPointerDown);
  view.addEventListener('pointerup', cancelHold);
  view.addEventListener('pointercancel', cancelHold);
  view.addEventListener('pointermove', onPointerMove);
  view.addEventListener('contextmenu', onContextMenu);
  $('matrixWrap').before(view);

  // Redraw whenever the hidden table changes: taps, month changes, sync, undo.
  observer = new MutationObserver(queueRender);
  ['routineNames', 'matrixTable', 'routineProgress', 'matrixWrap', 'anchorNote'].forEach((id) => {
    const el = $(id);
    if (el) observer.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-num', 'data-streak', 'disabled'] });
  });
  $('matrixTable').addEventListener('change', queueRender);
  month = '';
  render();
}

export function disable() {
  if (!view) return;
  cancelHold();
  observer.disconnect();
  $('matrixTable').removeEventListener('change', queueRender);
  view.remove();
  navSlot?.remove();
  configureStats(false);
  mobileTabs?.remove();
  prefObserver?.disconnect();
  prefObserver = null;
  document.querySelector('.board')?.removeEventListener('touchstart', onSwipeStart);
  document.querySelector('.board')?.removeEventListener('touchmove', onSwipeMove);
  document.querySelector('.board')?.removeEventListener('touchend', onSwipeEnd);
  document.querySelector('.board')?.removeEventListener('touchcancel', onSwipeEnd);
  narrowScreen.removeEventListener('change', applyStatsLayout);
  activeChipAnims.clear();
  endDrag();
  view = navSlot = mobileTabs = null;
  const board = document.querySelector('.board');
  if (board) delete board.dataset.tab;
}
