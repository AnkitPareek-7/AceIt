/* Phone only: top menu + info button, fixed bottom Habits/Quests tabs,
   habit cards instead of the month grid, and one stats card at a time.
   The month table stays in the page (hidden). Cards read from it and forward taps to it,
   so saving, streaks and sync keep working exactly as on desktop. */
const CARDS = ['Week', 'Month', 'Consistency'];
const $ = (id) => document.getElementById(id);

const ICONS = {
  info: '<svg height="16" width="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-5"/><path d="M12 8h.01"/></svg>',
  menu: '<svg height="16" width="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>',
  account: '<svg height="14" width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  export: '<svg height="14" width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  github: '<svg height="14" width="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>',
  habits: '<svg height="15" width="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5l2 2 5-5"/></svg>',
  quests: '<svg height="15" width="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4 6l1 1 2-2"/><path d="M4 12l1 1 2-2"/><circle cx="5.5" cy="18" r="1"/></svg>',
  stats: '<svg height="13" width="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="20" x2="6" y2="12"/><line x1="12" y1="20" x2="12" y2="6"/><line x1="18" y1="20" x2="18" y2="15"/></svg>',
  chevron: '<svg class="stats-toggle-chevron" height="13" width="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 15 12 9 18 15"/></svg>',
  flame: '<svg class="habit-streak-icon" height="10" width="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.5 2c.3 3.2-1.8 5.2-2.9 7-.5.9-.9 2-.8 3 .1.5.4 1 .8 1.2-.2-.9.1-1.9.8-2.6.1 1.6 1 2.7 1.9 3.6.9.9 1.6 2 1.6 3.4 0 2.1-1.6 3.9-3.9 4.2-3.4.4-6.3-2.1-6.5-5.5-.2-3.3 1.7-6.1 4-8.4C9.4 6 11.4 4.1 12.5 2Zm2.3 5.2c2.5 2 4.7 5.2 4.7 8.4 0 3.6-2.9 6.4-6.6 6.4a6.4 6.4 0 0 1-1.2-.1c2-.6 3.6-2.4 3.6-4.7 0-1.9-.9-3.3-2-4.4-.6-.6-1.1-1.2-1.4-2 .9-.3 2.1-1.6 2.9-3.6Z"/></svg>'
};

let switcher = null;
let statsToggleBtn = null;
let statsDrawer = null;
let statsOpen = false;
let view = null;
let mobileActions = null;
let mobileMenu = null;
let mobileMenuBtn = null;
let mobileTabs = null;
let mobileGuideNote = null;
let observer = null;
let headerObserver = null;
let activeTab = 'habits';
let month = '';
let end = 0; // last day shown in the seven-day strip
let jumpTo = ''; // 'first' or 'last' week after the arrows change month
let frame = 0;
let holdTimer = 0;
let held = false;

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
  return { btn, value, done, isCheck };
}

function render() {
  frame = 0;
  if (!view) return;
  const wrap = $('matrixWrap');
  view.hidden = wrap.hidden;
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
  const prev = make('button', 'ctrl-btn sq-btn', '←');
  const next = make('button', 'ctrl-btn sq-btn', '→');
  const todayBtn = make('button', 'ctrl-btn today-btn', 'Today');
  prev.type = next.type = todayBtn.type = 'button';
  prev.dataset.step = '-1';
  next.dataset.step = '1';
  todayBtn.dataset.today = '1';
  prev.setAttribute('aria-label', 'Previous week');
  next.setAttribute('aria-label', 'Next week');
  todayBtn.setAttribute('aria-label', 'Jump to current week');
  next.disabled = !!today && end >= today;
  const navLabel = make('span', 'week-nav-label', `${monShort} ${start}–${end}${year ? ` ${year}` : ''}`);
  nav.append(prev, navLabel, next, todayBtn);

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

    const source = today ? row.cells[today - 1].firstElementChild : null;
    if (source) {
      const { btn, value, done, isCheck } = proxy(source, 'today-btn-big', name, 'today');
      let caption = done ? '✓ Done' : 'Mark';
      if (!isCheck) {
        const counting = source.dataset.kind === 'count';
        const amount = goal ? `${value || 0}/${goal}` : value || '0';
        caption = counting ? `${amount}  +` : value ? amount : 'Log';
      }
      if (source.disabled) caption = 'Rest';
      btn.textContent = caption;
      head.append(btn);
    }

    const strip = make('div', 'day-strip');
    shown.forEach((d) => {
      const th = heads[d - 1];
      const cell = row.cells[d - 1].firstElementChild;
      const { btn, value, done } = proxy(cell, 'day-chip', name, `${mon} ${d}`);
      btn.classList.toggle('is-today', d === today);
      btn.append(make('small', '', th.querySelector('.dw').textContent), make('b', '', value || (done ? '✓' : String(d))));
      strip.append(btn);
    });

    card.append(head, strip);
    return card;
  });

  view.replaceChildren(nav, ...cards);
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
  sourceFor(btn)?.click();
  queueRender();
}

/* Hold (or right-click) a count habit to subtract 1. */
function subtract(btn) {
  const source = sourceFor(btn);
  if (source?.dataset.kind !== 'count') return false;
  source.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  queueRender();
  return true;
}

function onPointerDown(e) {
  held = false;
  const btn = e.target.closest('button[data-id]');
  if (e.pointerType !== 'touch' || !btn) return;
  holdTimer = setTimeout(() => { held = subtract(btn); }, 600);
}

const cancelHold = () => clearTimeout(holdTimer);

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

function setStatsOpen(open) {
  statsOpen = Boolean(open);
  const strip = document.querySelector('.metrics-strip');
  if (strip) strip.classList.toggle('is-open', statsOpen);
  if (statsDrawer) {
    statsDrawer.classList.toggle('is-open', statsOpen);
    statsDrawer.setAttribute('aria-hidden', String(!statsOpen));
    statsDrawer.inert = !statsOpen;
  }
  if (statsToggleBtn) {
    statsToggleBtn.setAttribute('aria-expanded', String(statsOpen));
    const label = statsToggleBtn.querySelector('.stats-toggle-label');
    if (label) label.textContent = statsOpen ? 'Hide Stats' : 'Stats Report';
  }
}

function showCard(index) {
  document.querySelector('.metrics-grid').dataset.card = index;
  switcher.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
}

function setTab(tab) {
  activeTab = tab === 'quests' ? 'quests' : 'habits';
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

function setMenuOpen(open) {
  if (!mobileMenu || !mobileMenuBtn) return;
  mobileMenu.hidden = !open;
  mobileMenuBtn.setAttribute('aria-expanded', String(open));
}

function syncMobileMenu() {
  if (!mobileMenu) return;
  const accountText = mobileMenu.querySelector('[data-menu-label="account"]');
  if (accountText && $('accountLabel')) {
    const label = $('accountLabel').textContent.trim();
    accountText.textContent = label === 'Synced' ? 'Account (Synced)' : 'Account';
  }
  const swatch = mobileMenu.querySelector('.mobile-menu-swatch');
  if (swatch && $('colorBtnSwatch')) {
    swatch.style.background = $('colorBtnSwatch').style.background || 'var(--emerald)';
  }
  const exportItem = mobileMenu.querySelector('[data-menu-action="export"]');
  if (exportItem && $('dataBtn')) {
    exportItem.hidden = $('dataBtn').style.display === 'none';
  }
}

function onDocumentClick(e) {
  if (!mobileMenu || mobileMenu.hidden) return;
  if (mobileActions && mobileActions.contains(e.target)) return;
  setMenuOpen(false);
}

function onDocumentKeydown(e) {
  if (e.key === 'Escape' && mobileMenu && !mobileMenu.hidden) {
    setMenuOpen(false);
    mobileMenuBtn?.focus();
  }
}

function buildMobileChrome() {
  // Top-right actions: Info icon + three-line option menu (Account, Style, Export, GitHub)
  mobileActions = make('div', 'mobile-actions');

  const infoBtn = make('button', 'icon-btn icon-only mobile-info-btn');
  infoBtn.type = 'button';
  infoBtn.title = 'Info & Guide';
  infoBtn.setAttribute('aria-label', 'Info and guide');
  infoBtn.setAttribute('aria-haspopup', 'dialog');
  infoBtn.innerHTML = ICONS.info;
  infoBtn.addEventListener('click', () => {
    setMenuOpen(false);
    $('guideBtn')?.click();
  });

  mobileMenuBtn = make('button', 'icon-btn icon-only mobile-menu-btn');
  mobileMenuBtn.type = 'button';
  mobileMenuBtn.title = 'Options';
  mobileMenuBtn.setAttribute('aria-label', 'Open menu options');
  mobileMenuBtn.setAttribute('aria-haspopup', 'menu');
  mobileMenuBtn.setAttribute('aria-expanded', 'false');
  mobileMenuBtn.innerHTML = ICONS.menu;
  mobileMenuBtn.addEventListener('click', () => {
    syncMobileMenu();
    setMenuOpen(mobileMenu.hidden);
  });

  mobileMenu = make('div', 'mobile-menu');
  mobileMenu.setAttribute('role', 'menu');
  mobileMenu.hidden = true;

  const addMenuButton = (action, label, iconHtml, targetId) => {
    const item = make('button', 'mobile-menu-item');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.dataset.menuAction = action;
    item.innerHTML = iconHtml;
    const text = make('span', '', label);
    text.dataset.menuLabel = action;
    item.append(text);
    item.addEventListener('click', () => {
      setMenuOpen(false);
      $(targetId)?.click();
    });
    mobileMenu.append(item);
  };

  addMenuButton('account', 'Account', ICONS.account, 'accountBtn');
  addMenuButton('style', 'Style', '<span class="btn-swatch mobile-menu-swatch" aria-hidden="true"></span>', 'colorBtn');
  addMenuButton('export', 'Export', ICONS.export, 'dataBtn');

  const githubLink = document.createElement('a');
  githubLink.className = 'mobile-menu-item';
  githubLink.setAttribute('role', 'menuitem');
  githubLink.href = 'https://github.com/AnkitPareek-7';
  githubLink.target = '_blank';
  githubLink.rel = 'noopener';
  githubLink.innerHTML = ICONS.github;
  githubLink.append(make('span', '', 'GitHub'));
  githubLink.addEventListener('click', () => setMenuOpen(false));
  mobileMenu.append(githubLink);

  mobileActions.append(infoBtn, mobileMenuBtn, mobileMenu);
  document.querySelector('.masthead')?.append(mobileActions);

  // Sync Account status, accent swatch & Export visibility into the mobile menu
  syncMobileMenu();
  headerObserver = new MutationObserver(syncMobileMenu);
  if ($('accountLabel')) headerObserver.observe($('accountLabel'), { childList: true, characterData: true, subtree: true });
  if ($('colorBtnSwatch')) headerObserver.observe($('colorBtnSwatch'), { attributes: true, attributeFilter: ['style'] });
  if ($('dataBtn')) headerObserver.observe($('dataBtn'), { attributes: true, attributeFilter: ['style'] });

  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', onDocumentKeydown);

  // Mention menu options inside the Info/Guide dialog on mobile
  const guideBody = document.querySelector('#guideDialog .guide-body');
  if (guideBody) {
    mobileGuideNote = make('div', 'mobile-guide-options');
    const heading = make('h3', '', 'Menu Options');
    const list = make('ul');
    [
      ['Account', 'sign in to sync your habits and quests across devices.'],
      ['Style', 'switch themes (Dark, Ace), pick asset colors, bar & button styles, and animations.'],
      ['Export', 'back up or restore your data as JSON, or export routines to CSV (available when signed out).'],
      ['GitHub', 'open the project author\'s GitHub profile.']
    ].forEach(([name, desc]) => {
      const li = make('li');
      const strong = make('strong', '', name);
      li.append(strong, `: ${desc}`);
      list.append(li);
    });
    mobileGuideNote.append(heading, list);
    guideBody.prepend(mobileGuideNote);
  }

  // Bottom fixed shuffle panel: Habits & Quests
  mobileTabs = make('nav', 'mobile-tabs');
  mobileTabs.setAttribute('aria-label', 'Switch section');
  [
    ['habits', 'Habits', ICONS.habits],
    ['quests', 'Quests', ICONS.quests]
  ].forEach(([tab, label, icon]) => {
    const btn = make('button', 'mobile-tab-btn');
    btn.type = 'button';
    btn.dataset.tab = tab;
    btn.innerHTML = icon;
    btn.append(make('span', '', label));
    btn.addEventListener('click', () => setTab(tab));
    mobileTabs.append(btn);
  });
  document.querySelector('.shell')?.append(mobileTabs);
  setTab(activeTab);
}

export function enable() {
  if (view) return;
  buildMobileChrome();

  const strip = document.querySelector('.metrics-strip');
  const grid = document.querySelector('.metrics-grid');

  switcher = make('div', 'stat-switch');
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Choose a stats card');
  CARDS.forEach((name, i) => {
    const btn = make('button', '', name);
    btn.type = 'button';
    btn.addEventListener('click', () => showCard(i));
    switcher.append(btn);
  });

  statsToggleBtn = make('button', 'stats-toggle-btn');
  statsToggleBtn.type = 'button';
  statsToggleBtn.innerHTML = ICONS.stats;
  const toggleLabel = make('span', 'stats-toggle-label', 'Stats Report');
  statsToggleBtn.append(toggleLabel);
  statsToggleBtn.insertAdjacentHTML('beforeend', ICONS.chevron);
  statsToggleBtn.addEventListener('click', () => setStatsOpen(!statsOpen));

  statsDrawer = make('div', 'stats-drawer');
  const drawerInner = make('div', 'stats-drawer-inner');
  drawerInner.append(switcher, grid);
  statsDrawer.append(drawerInner);

  strip.replaceChildren(statsToggleBtn, statsDrawer);
  setStatsOpen(false);
  showCard(0);

  view = make('div', 'habit-view');
  view.addEventListener('click', onClick);
  view.addEventListener('pointerdown', onPointerDown);
  view.addEventListener('pointerup', cancelHold);
  view.addEventListener('pointercancel', cancelHold);
  view.addEventListener('contextmenu', onContextMenu);
  $('matrixWrap').before(view);

  // Redraw whenever the hidden table changes: taps, month changes, sync, undo.
  observer = new MutationObserver(queueRender);
  ['routineNames', 'matrixTable', 'routineProgress', 'matrixWrap'].forEach((id) => {
    observer.observe($(id), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-num', 'data-streak', 'disabled'] });
  });
  $('matrixTable').addEventListener('change', queueRender);
  month = '';
  render();
}

export function disable() {
  if (!view) return;
  cancelHold();
  observer.disconnect();
  headerObserver?.disconnect();
  document.removeEventListener('click', onDocumentClick);
  document.removeEventListener('keydown', onDocumentKeydown);
  $('matrixTable').removeEventListener('change', queueRender);
  view.remove();
  const strip = document.querySelector('.metrics-strip');
  const grid = document.querySelector('.metrics-grid');
  if (strip && grid) {
    strip.append(grid);
    strip.classList.remove('is-open');
  }
  statsToggleBtn?.remove();
  statsDrawer?.remove();
  switcher?.remove();
  mobileActions?.remove();
  mobileTabs?.remove();
  mobileGuideNote?.remove();
  view = switcher = statsToggleBtn = statsDrawer = mobileActions = mobileMenu = mobileMenuBtn = mobileTabs = mobileGuideNote = headerObserver = null;
  statsOpen = false;
  delete document.querySelector('.metrics-grid').dataset.card;
  const board = document.querySelector('.board');
  if (board) delete board.dataset.tab;
}
