/* Phone only: Quests / Habits tabs, and hold-to-subtract on count cells. */
let nav = null;
let holdTimer = 0;
let held = false;

const board = () => document.querySelector('.board');

function showTab(tab) {
  board().dataset.tab = tab;
  nav.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
  if (tab !== 'habits') return;
  // The grid was hidden, so bring today's column into view now.
  const cell = document.querySelector('#matrixTable th.today');
  const scroller = cell?.closest('.scroll');
  if (scroller) scroller.scrollLeft = Math.max(0, cell.offsetLeft - (scroller.clientWidth - cell.offsetWidth) / 2);
}

function startHold(e) {
  held = false;
  const btn = e.target.closest('.measure-cell[data-kind="count"]');
  if (e.pointerType !== 'touch' || !btn || btn.disabled) return;
  holdTimer = setTimeout(() => {
    held = true;
    btn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  }, 650);
}

const cancelHold = () => clearTimeout(holdTimer);

function onContextMenu(e) {
  // Android fires its own long-press menu event; don't subtract twice.
  if (e.isTrusted) { cancelHold(); held = true; }
}

function eatClick(e) {
  if (!held) return;
  held = false;
  e.stopPropagation();
  e.preventDefault();
}

const HOLD_EVENTS = [['pointerdown', startHold], ['pointerup', cancelHold], ['pointercancel', cancelHold], ['contextmenu', onContextMenu], ['click', eatClick]];

export function enable() {
  if (nav) return;
  nav = document.createElement('nav');
  nav.className = 'phone-tabs';
  nav.setAttribute('aria-label', 'Sections');
  nav.innerHTML = '<button type="button" data-tab="quests">Quests</button><button type="button" data-tab="habits">Habits</button>';
  nav.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
  document.body.append(nav);
  HOLD_EVENTS.forEach(([type, fn]) => document.addEventListener(type, fn, true));
  showTab('quests');
}

export function disable() {
  if (!nav) return;
  cancelHold();
  HOLD_EVENTS.forEach(([type, fn]) => document.removeEventListener(type, fn, true));
  nav.remove();
  nav = null;
  delete board().dataset.tab;
}
