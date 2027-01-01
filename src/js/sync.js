/* Cloud sync + sign-in. The app still reads and writes localStorage exactly as before;
   this file copies those seven keys to Supabase and back. */
import { $, ACCENT_KEY, ANCHOR_KEY, FOCUS_KEY, PREFS_KEY, ROUTINES_KEY, SAVED_COLORS_KEY, SCHEDULE_KEY } from './config.js';
import { lsGet, lsRemove, lsSet, onStorageWrite } from './storage.js';
import { mergeRaw } from './merge.js';
import { initEmailCode } from './email-code.js';
import { GOOGLE_LOGIN, SUPABASE_KEY, SUPABASE_URL } from './supabase-config.js';

const KEYS = [ROUTINES_KEY, FOCUS_KEY, ANCHOR_KEY, ACCENT_KEY, SAVED_COLORS_KEY, PREFS_KEY, SCHEDULE_KEY]; // schedule last: see the 23514 case below
const TABLE = 'user_data';
const OWNER_KEY = 'aceit.sync.owner'; // whose data is in this browser
const BASE_KEY = 'aceit.sync.base';   // copy of the data as of the last sync
const LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let db = null;
let emailCode = null;
let user = null;
let onRemoteChange = () => {};
let pushTimer = null;
let queue = Promise.resolve();

function setStatus(text, isError = false) {
  const el = $('syncStatus');
  el.textContent = text;
  el.classList.toggle('is-error', isError);
  el.hidden = !text;
}

function render() {
  $('authForm').hidden = !!user;
  $('accountPanel').hidden = !user;
  if (user) {
    const codeForm = $('codeForm');
    if (codeForm) codeForm.hidden = true;
    const footer = $('accountFooter');
    if (footer) footer.hidden = false;
  }
  $('accountEmail').textContent = user?.email ?? '';
  $('accountLabel').textContent = user ? 'Synced' : 'Sign in';
  $('accountClose').textContent = user ? 'Close' : 'Proceed without account';
  const localNote = $('localSaveNote');
  if (localNote) localNote.hidden = !!user;
  $('dataBtn').style.display = user ? 'none' : ''; // export/import only when signed out
}

const readBase = () => {
  try { return JSON.parse(lsGet(BASE_KEY)) || {}; } catch { return {}; }
};

function wipeLocal() {
  KEYS.forEach(lsRemove);
  lsRemove(BASE_KEY);
  lsRemove(OWNER_KEY);
}

// Habits, quests, a schedule or a tracking date. A changed theme alone isn't worth asking about.
const hasRecords = (read) => !!read(ANCHOR_KEY) || [ROUTINES_KEY, FOCUS_KEY, SCHEDULE_KEY].some((key) => {
  try { return Object.keys(JSON.parse(read(key)) || {}).length > 0; } catch { return false; }
});

// Popup shown when this browser AND the account both have data. Resolves 'merge', 'cloud' or 'cancel'.
function askDataChoice() {
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  dialog.innerHTML = `
    <form method="dialog" class="dialog-box">
      <h2>Data found in this browser</h2>
      <p class="dialog-note">Your account already has saved data too. What should happen to the data in this browser?</p>
      <p class="dialog-note"><strong>Merge</strong>: keep both. Where the same setting differs, your account wins.</p>
      <p class="dialog-note"><strong>Use account data</strong>: remove this browser's data and load your account.</p>
      <div class="data-actions">
        <button class="primary-btn" value="merge">Merge</button>
        <button class="ctrl-btn" value="cloud">Use account data</button>
        <button class="ctrl-btn" value="cancel">Cancel sign-in</button>
      </div>
    </form>`;
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      const choice = dialog.returnValue || 'cancel'; // Esc key = cancel
      dialog.remove();
      resolve(choice);
    });
    dialog.showModal();
  });
}

// A dialog other than Account is open: don't redraw the app underneath the person typing.
const busyEditing = () => !!document.querySelector('dialog[open]:not(#accountDialog)');

async function syncOnce() {
  if (!user || busyEditing()) return false;
  const uid = user.id;

  const { data: rows, error } = await db.from(TABLE).select('key, value, revision').eq('user_id', uid);
  if (error) throw error;
  if (user?.id !== uid || busyEditing()) return false;

  // Another account's data is still here (its session expired): set it aside, don't mix it in.
  const owner = lsGet(OWNER_KEY);
  if (owner && owner !== uid) {
    lsSet(`aceit.sync.stash.${owner}`, JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, lsGet(k)]))));
    wipeLocal();
    onRemoteChange();
  }

  // First time this browser's data meets this account: let the person decide.
  if (!lsGet(OWNER_KEY)) {
    const cloud = new Map(rows.map((row) => [row.key, row.value]));
    const differs = KEYS.some((k) => cloud.has(k) && lsGet(k) !== null && lsGet(k) !== cloud.get(k));
    if (differs && hasRecords(lsGet) && hasRecords((k) => cloud.get(k))) {
      let choice = await askDataChoice();
      if (choice === 'cloud' && !confirm('Remove the habits and quests stored in this browser?')) choice = 'cancel';
      if (user?.id !== uid) return false;
      if (choice === 'cancel') {
        user = null;
        await db.auth.signOut({ scope: 'local' });
        render();
        return 'cancelled';
      }
      if (choice === 'cloud') {
        lsSet('aceit.sync.stash.guest', JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, lsGet(k)]))));
        wipeLocal();
        onRemoteChange();
      }
      if (choice === 'merge') lsSet(OWNER_KEY, uid); // answered: don't ask again
      return 'retry'; // read the cloud again: time has passed while the popup was open
    }
  }
  lsSet(OWNER_KEY, uid);

  // Step 1: merge cloud into this browser (no awaits here, so nothing can slip in between).
  const base = readBase();
  const remote = new Map(rows.map((row) => [row.key, row]));
  const uploads = [];
  let changed = false;

  for (const key of KEYS) {
    const row = remote.get(key);
    const local = lsGet(key);
    const merged = row ? mergeRaw(base[key], local, row.value) : local;

    if (merged !== local) {
      if (merged === null) lsRemove(key);
      else lsSet(key, merged);
      changed = true;
    }
    if (row ? merged !== row.value : merged !== null) uploads.push({ key, value: merged, row });
    else base[key] = merged;
  }
  lsSet(BASE_KEY, JSON.stringify(base));
  if (changed) onRemoteChange();

  // Step 2: upload what the cloud is missing. `revision` stops us overwriting a newer save.
  let conflict = false;
  let blocked = false;
  for (const { key, value, row } of uploads) {
    const query = row
      ? db.from(TABLE).update({ value, revision: row.revision + 1 })
        .eq('user_id', uid).eq('key', key).eq('revision', row.revision)
      : db.from(TABLE).insert({ user_id: uid, key, value });
    const { data, error: writeError } = await query.select('key');
    if (user?.id !== uid) return false;
    // The database still has the old list of allowed keys: keep syncing everything else.
    if (writeError?.code === '23514' && key === SCHEDULE_KEY) { blocked = true; continue; }
    if (writeError && writeError.code !== '23505') throw writeError;
    if (writeError || !data.length) { conflict = true; continue; }
    base[key] = value;
    lsSet(BASE_KEY, JSON.stringify(base));
  }
  if (conflict) return 'retry';
  return blocked ? 'blocked' : true;
}

// One sync at a time, across all tabs of this browser.
function syncNow() {
  const run = async () => {
    if (!user) return false;
    try {
      setStatus('Syncing…');
      let result = 'retry';
      for (let i = 0; i < 3 && result === 'retry'; i++) result = await syncOnce();
      if (result === true) setStatus(`Saved to cloud at ${new Date().toLocaleTimeString()}`);
      else if (result === 'blocked') setStatus('Schedule is saved on this device only. Run the new supabase/schema.sql to sync it.', true);
      else if (result === 'cancelled') setStatus('Sign-in cancelled. Your browser data is unchanged.');
      else setStatus('Changes waiting to sync.');
      return result === true;
    } catch (err) {
      console.error('AceIt sync failed', err);
      setStatus('Offline or sync failed. Your changes are kept on this device.', true);
      return false;
    }
  };
  const locked = () => (navigator.locks ? navigator.locks.request('aceit-sync', run) : run());
  queue = queue.then(locked, locked);
  return queue;
}

function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(syncNow, 1500);
}

async function signOut() {
  const saved = await syncNow();
  if (!user) return; // sign-in was cancelled at the popup: keep the browser data
  if (!saved && !confirm('Some changes have not reached the cloud and will be lost. Sign out anyway?')) return;
  clearTimeout(pushTimer);
  user = null;
  await db.auth.signOut({ scope: 'local' }); // this device only
  wipeLocal(); // so the next person on this browser doesn't see your data
  onRemoteChange();
  setStatus('');
  render();
}

function wireDialog() {
  const dialog = $('accountDialog');
  $('accountBtn').addEventListener('click', () => dialog.showModal());
  $('accountClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  const credentials = () => ({ email: $('authEmail').value.trim(), password: $('authPassword').value });

  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!db) return;
    setStatus('Signing in…');
    const { error } = await db.auth.signInWithPassword(credentials());
    if (error?.code === 'email_not_confirmed') {
      setStatus('');
      emailCode.resendSignup(credentials().email);
    } else if (error) setStatus(error.message, true);
    else $('authPassword').value = '';
  });

  $('signUpBtn').addEventListener('click', async () => {
    if (!db || !$('authForm').reportValidity()) return;
    setStatus('Creating account…');
    const { data, error } = await db.auth.signUp({
      ...credentials(),
      options: { emailRedirectTo: location.origin + location.pathname }
    });
    if (error) setStatus(error.message, true);
    else if (!data.session) {
      setStatus('');
      emailCode.confirmSignup(credentials().email);
    }
    else $('authPassword').value = '';
  });

  $('googleBtn').hidden = !GOOGLE_LOGIN;
  $('googleBtn').addEventListener('click', async () => {
    if (!db) return;
    const { error } = await db.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname }
    });
    if (error) setStatus(error.message, true);
  });

  $('syncNowBtn').addEventListener('click', syncNow);
  $('signOutBtn').addEventListener('click', signOut);
}

export async function initSync(options) {
  onRemoteChange = options.onRemoteChange;
  wireDialog();
  render();
  if (SUPABASE_URL.includes('YOUR-PROJECT')) {
    setStatus('Cloud sync is not set up yet: edit src/js/supabase-config.js.', true);
    return;
  }

  try {
    const { createClient } = await import(LIBRARY);
    db = createClient(SUPABASE_URL, SUPABASE_KEY);
  } catch (err) {
    console.error(err);
    setStatus('Could not load Supabase. The app still works on this device.', true);
    return;
  }

  emailCode = initEmailCode(db, render);

  onStorageWrite((key) => { if (user && KEYS.includes(key)) schedulePush(); });

  db.auth.onAuthStateChange((event, session) => {
    const next = session?.user ?? null;
    const isNew = next && next.id !== user?.id;
    user = next;
    render();
    // New visitor (not signed in, nothing saved in this browser): open the sign-in window.
    const isEmpty = KEYS.every((k) => lsGet(k) === null);
    if (event === 'INITIAL_SESSION' && !user && isEmpty && !document.querySelector('dialog[open]')) {
      $('accountDialog').showModal();
    }
    // Supabase advises not to call it from inside this callback, so defer.
    if (isNew) setTimeout(syncNow, 0);
  });

  const refresh = () => { if (user && !document.hidden) syncNow(); };
  window.addEventListener('focus', refresh);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30000);
}
