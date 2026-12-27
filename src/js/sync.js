/* Cloud sync + sign-in. The app still reads and writes localStorage exactly as before;
   this file copies those six keys to Supabase and back. */
import { $, ACCENT_KEY, ANCHOR_KEY, FOCUS_KEY, PREFS_KEY, ROUTINES_KEY, SAVED_COLORS_KEY } from './config.js';
import { lsGet, lsRemove, lsSet, onStorageWrite } from './storage.js';
import { mergeRaw } from './merge.js';
import { GOOGLE_LOGIN, SUPABASE_KEY, SUPABASE_URL } from './supabase-config.js';

const KEYS = [ROUTINES_KEY, FOCUS_KEY, ANCHOR_KEY, ACCENT_KEY, SAVED_COLORS_KEY, PREFS_KEY];
const TABLE = 'user_data';
const OWNER_KEY = 'aceit.sync.owner'; // whose data is in this browser
const BASE_KEY = 'aceit.sync.base';   // copy of the data as of the last sync
const LIBRARY = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let db = null;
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
  $('accountEmail').textContent = user?.email ?? '';
  $('accountLabel').textContent = user ? 'Synced' : 'Sign in';
}

const readBase = () => {
  try { return JSON.parse(lsGet(BASE_KEY)) || {}; } catch { return {}; }
};

function wipeLocal() {
  KEYS.forEach(lsRemove);
  lsRemove(BASE_KEY);
  lsRemove(OWNER_KEY);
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
  for (const { key, value, row } of uploads) {
    const query = row
      ? db.from(TABLE).update({ value, revision: row.revision + 1 })
        .eq('user_id', uid).eq('key', key).eq('revision', row.revision)
      : db.from(TABLE).insert({ user_id: uid, key, value });
    const { data, error: writeError } = await query.select('key');
    if (user?.id !== uid) return false;
    if (writeError && writeError.code !== '23505') throw writeError;
    if (writeError || !data.length) { conflict = true; continue; }
    base[key] = value;
    lsSet(BASE_KEY, JSON.stringify(base));
  }
  if (conflict) return 'retry';
  return true;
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
    if (error) setStatus(error.message, true);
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
    else if (!data.session) setStatus('Check your email to confirm, then sign in.');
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

  onStorageWrite((key) => { if (user && KEYS.includes(key)) schedulePush(); });

  db.auth.onAuthStateChange((_event, session) => {
    const next = session?.user ?? null;
    const isNew = next && next.id !== user?.id;
    user = next;
    render();
    // Supabase advises not to call it from inside this callback, so defer.
    if (isNew) setTimeout(syncNow, 0);
  });

  const refresh = () => { if (user && !document.hidden) syncNow(); };
  window.addEventListener('focus', refresh);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30000);
}
