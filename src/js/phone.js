/* Phone only: one stats card at a time, Today + previous day in the grid, hold-to-subtract. */
const CARDS = ['Week', 'Month', 'Consistency'];
let switcher = null;
let observer = null;
let shownMonth = '';
let width = 0;
let hintText = '';
let holdTimer = 0;
let held = false;

const $ = (id) => document.getElementById(id);

/* Put today at the right edge of the grid, with the previous day beside it. */
function showToday() {
  const table = $('matrixTable');
  const scroller = table.parentElement;
  const today = table.querySelector('th.today');
  if (today) {
    const gap = today.getBoundingClientRect().right - scroller.getBoundingClientRect().left - scroller.clientWidth;
    scroller.scrollLeft += gap;
  } else {
    // Past months open on their last days, future months on their first.
    const future = !table.querySelector('.check:not(:disabled), .measure-cell:not(:disabled)');
    scroller.scrollLeft = future ? 0 : scroller.scrollWidth;
  }
}

function onRender() {
  const month = $('monthLabel').textContent;
  if (month === shownMonth || !$('matrixTable').offsetWidth) return;
  shownMonth = month;
  showToday();
}

function onResize() {
  if (window.innerWidth === width) return; // ignore the address bar showing and hiding
  width = window.innerWidth;
  showToday();
}

function showCard(index) {
  document.querySelector('.metrics-grid').dataset.card = index;
  switcher.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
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
  if (switcher) return;
  switcher = document.createElement('div');
  switcher.className = 'stat-switch';
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Choose a stats card');
  switcher.innerHTML = CARDS.map((name) => `<button type="button">${name}</button>`).join('');
  switcher.addEventListener('click', (e) => {
    const i = [...switcher.children].indexOf(e.target);
    if (i >= 0) showCard(i);
  });
  document.querySelector('.metrics-strip').prepend(switcher);
  showCard(0);

  hintText = $('scrollHint').textContent;
  $('scrollHint').textContent = '← Swipe for earlier days';

  observer = new MutationObserver(onRender);
  observer.observe($('matrixTable'), { childList: true });
  width = window.innerWidth;
  window.addEventListener('resize', onResize);
  HOLD_EVENTS.forEach(([type, fn]) => document.addEventListener(type, fn, true));
  shownMonth = $('monthLabel').textContent;
  requestAnimationFrame(showToday);
  document.fonts.ready.then(showToday);
}

export function disable() {
  if (!switcher) return;
  cancelHold();
  observer.disconnect();
  window.removeEventListener('resize', onResize);
  HOLD_EVENTS.forEach(([type, fn]) => document.removeEventListener(type, fn, true));
  switcher.remove();
  switcher = null;
  delete document.querySelector('.metrics-grid').dataset.card;
  $('scrollHint').textContent = hintText;
}
