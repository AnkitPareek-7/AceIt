/* Account & Sync dialog: open/close controls and client-side form validation */
import { $ } from './config.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initAccount() {
  const btn = $('accountBtn');
  const dialog = $('accountDialog');
  const closeBtn = $('accountClose');
  const form = $('authForm');
  const emailInput = $('authEmail');
  const passwordInput = $('authPassword');
  const statusEl = $('syncStatus');
  const signUpBtn = $('signUpBtn');

  if (!btn || !dialog) return;

  const setStatus = (msg, isError = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = !msg;
  };

  const validateCredentials = () => {
    const email = (emailInput?.value || '').trim();
    const password = passwordInput?.value || '';

    if (!email) {
      setStatus('Please enter your email address.', true);
      emailInput?.focus();
      return false;
    }
    if (!EMAIL_RE.test(email)) {
      setStatus('Please enter a valid email address.', true);
      emailInput?.focus();
      return false;
    }
    if (!password) {
      setStatus('Please enter your password.', true);
      passwordInput?.focus();
      return false;
    }
    if (password.length < 8) {
      setStatus('Password must be at least 8 characters long.', true);
      passwordInput?.focus();
      return false;
    }
    setStatus('');
    return true;
  };

  btn.addEventListener('click', () => {
    setStatus('');
    dialog.showModal();
  });

  if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  if (form) {
    form.noValidate = true;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      validateCredentials();
    });
  }

  if (signUpBtn) {
    signUpBtn.addEventListener('click', () => {
      validateCredentials();
    });
  }

  if (emailInput) emailInput.addEventListener('input', () => { if (statusEl && !statusEl.hidden) setStatus(''); });
  if (passwordInput) passwordInput.addEventListener('input', () => { if (statusEl && !statusEl.hidden) setStatus(''); });
}
