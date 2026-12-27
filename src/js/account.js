/* Client-side validation for the Account & Sync form.
   Opening/closing the dialog and talking to Supabase live in sync.js.
   Call initAccount() BEFORE initSync() so invalid input is stopped here. */
import { $ } from './config.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initAccount() {
  const form = $('authForm');
  const emailInput = $('authEmail');
  const passwordInput = $('authPassword');
  const statusEl = $('syncStatus');
  const signUpBtn = $('signUpBtn');

  if (!form || !emailInput || !passwordInput || !statusEl) return;

  const setStatus = (msg, isError = false) => {
    statusEl.textContent = msg;
    statusEl.classList.toggle('is-error', isError);
    statusEl.hidden = !msg;
  };

  const fail = (msg, input) => {
    setStatus(msg, true);
    input.focus();
    return false;
  };

  const validateCredentials = () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email) return fail('Please enter your email address.', emailInput);
    if (!EMAIL_RE.test(email)) return fail('Please enter a valid email address.', emailInput);
    if (!password) return fail('Please enter your password.', passwordInput);
    if (password.length < 8) return fail('Password must be at least 8 characters long.', passwordInput);
    setStatus('');
    return true;
  };

  // If the input is invalid, stop the event before sync.js sends it to Supabase.
  const guard = (e) => {
    if (validateCredentials()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  form.noValidate = true;
  form.addEventListener('submit', guard);
  signUpBtn?.addEventListener('click', guard);

  const clearError = () => { if (statusEl.classList.contains('is-error')) setStatus(''); };
  emailInput.addEventListener('input', clearError);
  passwordInput.addEventListener('input', clearError);
}
