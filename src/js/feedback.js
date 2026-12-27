/* Undo toast notifications, one-shot CSS animation replay & smooth stat number rolling */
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
  if (!el || document.documentElement.dataset.anim === 'off') return;
  clearTimeout(animTimers.get(el));
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  animTimers.set(el, setTimeout(() => el.classList.remove(cls), ms));
}

const numFrames = new WeakMap();

function renderStatText(el, val, unitHtml) {
  const text = `${+val.toFixed(1)}`;
  if (unitHtml) {
    // Update the text node in place to avoid tearing down child elements each frame
    if (el.firstChild && el.firstChild.nodeType === 3 && el.childNodes.length === 2) {
      el.firstChild.nodeValue = text;
    } else {
      el.innerHTML = `${text}${unitHtml}`;
    }
  } else {
    el.textContent = `${text}%`;
  }
}

export function animateStatNumber(el, nextValue, { unitHtml = '', duration = 580 } = {}) {
  if (!el) return;
  const prevFrame = numFrames.get(el);
  if (prevFrame) {
    cancelAnimationFrame(prevFrame);
    numFrames.delete(el);
  }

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

  if (!hasPrev || Math.abs(target - start) < 0.05 || document.documentElement.dataset.anim === 'off') {
    renderStatText(el, target, unitHtml);
    return;
  }

  const goingUp = target > start;
  el.classList.remove('num-up', 'num-down');
  triggerAnim(el, goingUp ? 'num-up' : 'num-down', 680);

  const startedAt = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - startedAt) / duration);
    // Smooth cubic ease-out roll
    const eased = 1 - Math.pow(1 - t, 3);
    if (t < 1) {
      renderStatText(el, start + (target - start) * eased, unitHtml);
      numFrames.set(el, requestAnimationFrame(step));
    } else {
      numFrames.delete(el);
      renderStatText(el, target, unitHtml);
    }
  };
  renderStatText(el, start, unitHtml);
  numFrames.set(el, requestAnimationFrame(step));
}
