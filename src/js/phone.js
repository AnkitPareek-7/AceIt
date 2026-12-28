/* Phone only: habit cards instead of the month grid, and one stats card at a time.
   The month table stays in the page (hidden). Cards read from it and forward taps to it,
   so saving, streaks and sync keep working exactly as on desktop. */
const CARDS = ['Week', 'Month', 'Consistency'];
const $ = (id) => document.getElementById(id);

let switcher = null;
let view = null;
let observer = null;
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
  const [mon] = month.split(' ');

  const focused = view.contains(document.activeElement) ? { ...document.activeElement.dataset, cls: document.activeElement.classList[0] } : null;

  const nav = make('div', 'week-nav');
  const prev = make('button', '', '←');
  const next = make('button', '', '→');
  prev.type = next.type = 'button';
  prev.dataset.step = '-1';
  next.dataset.step = '1';
  prev.setAttribute('aria-label', 'Earlier days');
  next.setAttribute('aria-label', 'Later days');
  next.disabled = !!today && end >= today;
  nav.append(prev, make('span', '', `${mon} ${start} – ${end}`), next);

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
    const streak = names[i].querySelector('.streak-meta')?.textContent ?? '0d';
    const rate = progress[i]?.querySelector('.prog-val');
    const percent = rate?.dataset.num === undefined ? '–' : `${Math.round(rate.dataset.num * 10) / 10}%`;
    text.append(make('h3', '', name), make('p', '', `${streak} streak · ${percent} so far`));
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

function showCard(index) {
  document.querySelector('.metrics-grid').dataset.card = index;
  switcher.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
}

export function enable() {
  if (view) return;
  switcher = make('div', 'stat-switch');
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Choose a stats card');
  CARDS.forEach((name, i) => {
    const btn = make('button', '', name);
    btn.type = 'button';
    btn.addEventListener('click', () => showCard(i));
    switcher.append(btn);
  });
  document.querySelector('.metrics-strip').prepend(switcher);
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
  $('matrixTable').removeEventListener('change', queueRender);
  view.remove();
  switcher.remove();
  view = switcher = null;
  delete document.querySelector('.metrics-grid').dataset.card;
}
