/* Email codes: confirm a new account, and reset a forgotten password.
   Built from JavaScript so index.html doesn't need to change. */
import { $ } from './config.js';

export function initEmailCode(db, onClose) {
  const authForm = $('authForm');
  const actions = authForm.querySelector('.data-actions');

  actions.insertAdjacentHTML('beforebegin', `
    <p class="dialog-note">New accounts are confirmed with a code sent by email. Use an email you can open: it is how you reset a forgotten password.</p>`);
  actions.insertAdjacentHTML('afterend', `
    <div class="dialog-actions"><button type="button" class="ctrl-btn" id="forgotBtn">Forgot password?</button></div>`);
  authForm.insertAdjacentHTML('afterend', `
    <form id="codeForm" style="flex-direction:column;gap:0" hidden>
      <p class="dialog-note" id="codeNote"></p>
      <p class="data-status" id="codeStatus" role="status" hidden></p>
      <label class="dialog-field">Code from email
        <input type="text" id="codeInput" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" required />
      </label>
      <label class="dialog-field" id="newPasswordField">New password
        <input type="password" id="newPassword" autocomplete="new-password" minlength="8" />
      </label>
      <div class="data-actions">
        <button type="submit" class="primary-btn" id="codeSubmit"></button>
        <button type="button" class="ctrl-btn" id="codeResend">Resend code</button>
        <button type="button" class="ctrl-btn" id="codeBack">Back</button>
      </div>
    </form>`);

  let mode = 'signup'; // or 'recovery'
  let email = '';
  let verified = false;

  const say = (msg, isError = false) => {
    const el = $('codeStatus');
    el.textContent = msg;
    el.classList.toggle('is-error', isError);
    el.hidden = !msg;
  };

  function show(nextMode, nextEmail) {
    mode = nextMode;
    email = nextEmail;
    verified = false;
    const reset = mode === 'recovery';
    $('codeForm').reset();
    $('codeInput').disabled = false;
    $('newPasswordField').hidden = !reset;
    $('newPassword').required = reset;
    $('codeSubmit').textContent = reset ? 'Set password' : 'Confirm email';
    $('codeNote').textContent = reset
      ? `If ${email} has an account, a code is on its way. Enter it with your new password.`
      : `Enter the code we sent to ${email}. Already registered? Press Back and use Sign in or Forgot password.`;
    say('');
    authForm.hidden = true;
    $('codeForm').hidden = false;
    $('codeInput').focus();
  }

  function close() {
    $('codeForm').hidden = true;
    onClose();
  }

  const send = () => (mode === 'recovery'
    ? db.auth.resetPasswordForEmail(email)
    : db.auth.resend({ type: 'signup', email }));

  $('codeBack').addEventListener('click', close);
  $('codeResend').addEventListener('click', async () => {
    const { error } = await send();
    say(error ? error.message : 'Code sent. Check your inbox and spam folder.', !!error);
  });

  $('codeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    say('Checking…');
    if (!verified) {
      const { error } = await db.auth.verifyOtp({
        email, token: $('codeInput').value.trim(), type: mode === 'recovery' ? 'recovery' : 'email'
      });
      if (error) return say(error.message, true);
      verified = true; // a code works only once
      $('codeInput').disabled = true;
    }
    if (mode === 'recovery') {
      const { error } = await db.auth.updateUser({ password: $('newPassword').value });
      if (error) return say(error.message, true);
      alert('Password changed. You are signed in.');
    }
    $('authPassword').value = '';
    close();
  });

  $('forgotBtn').addEventListener('click', async () => {
    const input = $('authEmail');
    const address = input.value.trim();
    show('recovery', address);
    if (!address || !input.checkValidity()) {
      close();
      input.focus();
      alert('Type your email address first, then press "Forgot password?".');
      return;
    }
    const { error } = await send();
    if (error) say(error.message, true);
  });

  return {
    confirmSignup: (address) => show('signup', address),
    async resendSignup(address) {
      show('signup', address);
      const { error } = await send();
      if (error) say(error.message, true);
    }
  };
}
