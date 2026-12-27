/* Account & Sync dialog controller (ready for cloud auth integration) */
import { $ } from './config.js';

export function initAccount() {
  const btn = $('accountBtn');
  const dialog = $('accountDialog');
  const closeBtn = $('accountClose');
  const form = $('authForm');
  const statusEl = $('syncStatus');
  const signUpBtn = $('signUpBtn');
  const googleBtn = $('googleBtn');
  const syncNowBtn = $('syncNowBtn');
  const signOutBtn = $('signOutBtn');

  if (!btn || !dialog) return;

  const setStatus = (msg, isError = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = !msg;
  };

  btn.addEventListener('click', () => {
    setStatus('');
    dialog.showModal();
  });

  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  const notConnected = () => {
    setStatus('Cloud sync is not connected yet. Complete Firebase setup to enable sign-in and cross-device sync.', true);
  };

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      notConnected();
    });
  }
  if (signUpBtn) signUpBtn.addEventListener('click', notConnected);
  if (googleBtn) googleBtn.addEventListener('click', notConnected);
  if (syncNowBtn) syncNowBtn.addEventListener('click', notConnected);
  if (signOutBtn) signOutBtn.addEventListener('click', notConnected);
}
