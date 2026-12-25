/* Safe localStorage helpers with automatic backup and JSON repair */

export function lsGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

export function lsRemove(key) {
  try { localStorage.removeItem(key); } catch {}
}

export function readJSON(key, fallback, repair) {
  const raw = lsGet(key);
  if (raw === null) return fallback();
  try {
    const fixed = repair(JSON.parse(raw));
    if (fixed !== null) return fixed;
  } catch {}
  lsSet(`${key}.backup`, raw);
  return fallback();
}
