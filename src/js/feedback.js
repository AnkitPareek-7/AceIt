/* Undo toast notifications and one-shot CSS animation replay */
import { $ } from './config.js';

let undoAction = null;
let toastTimer = null;
const animTimers = new WeakMap();

export function hideToast() {
  clearTimeout(toastTimer);
  undoAction = null;
  $('toast').hidden = true;
}

export function showUndo(message, undo) {
  undoAction = undo;
  $('toastText').textContent = message;
  $('toastUndo').hidden = false;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 8000);
}

export function showNotice(message) {
  undoAction = null;
  $('toastText').textContent = message;
  $('toastUndo').hidden = true;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4000);
}

export function hasUndo() {
  return !!undoAction && !$('toast').hidden;
}

export function triggerUndo() {
  const undo = undoAction;
  if (!undo) return false;
  hideToast();
  undo();
  return true;
}

$('toastUndo').addEventListener('click', () => {
  triggerUndo();
});

export function triggerAnim(el, cls, ms = 1200) {
  if (!el) return;
  clearTimeout(animTimers.get(el));
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  animTimers.set(el, setTimeout(() => el.classList.remove(cls), ms));
}

const numFrames = new WeakMap();
const prefersReduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function renderStatText(el, val, unitHtml) {
  const text = `${+val.toFixed(1)}`;
  if (unitHtml) el.innerHTML = `${text}${unitHtml}`;
  else el.textContent = `${text}%`;
}

export function animateStatNumber(el, nextValue, { unitHtml = '', duration = 420 } = {}) {
  if (!el) return;
  const prevFrame = numFrames.get(el);
  if (prevFrame) cancelAnimationFrame(prevFrame);

  if (nextValue === null || nextValue === undefined || Number.isNaN(nextValue)) {
    delete el.dataset.num;
    el.textContent = '\u2013';
    el.classList.remove('num-up', 'num-down');
    return;
  }

  const target = Math.max(0, Math.min(100, +nextValue));
  const hasPrev = el.dataset.num !== undefined;
  const start = hasPrev ? parseFloat(el.dataset.num) : target;
  el.dataset.num = String(target);

  if (!hasPrev || Math.abs(target - start) < 0.05 || prefersReduced()) {
    renderStatText(el, target, unitHtml);
    return;
  }

  const goingUp = target > start;
  triggerAnim(el, goingUp ? 'num-up' : 'num-down', 620);

  const startedAt = performance.now();
  const glyphs = '0123456789';
  const step = (now) => {
    const t = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    if (t < 1) {
      const val = start + (target - start) * eased;
      // Subtle terminal digit flicker during the first ~45% of the transition
      if (t < 0.45 && Math.round(now / 36) % 2 === 0) {
        const whole = Math.round(val);
        const jitter = glyphs[(Math.floor(now / 17) + whole) % 10];
        const txt = `${whole}.${jitter}`;
        if (unitHtml) el.innerHTML = `${txt}${unitHtml}`;
        else el.textContent = `${txt}%`;
      } else {
        renderStatText(el, val, unitHtml);
      }
      numFrames.set(el, requestAnimationFrame(step));
    } else {
      numFrames.delete(el);
      renderStatText(el, target, unitHtml);
    }
  };
  numFrames.set(el, requestAnimationFrame(step));
}
