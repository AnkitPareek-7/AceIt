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
