/* Three-way merge: "base" is what both sides had at the last sync.
   Anything changed on only one side is kept, so two devices don't wipe each other's work. */

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k]));
}

// Habits and quests have an id, saved colors have a hex.
const idOf = (item) => (isObj(item) ? item.id ?? item.hex : undefined);
const isList = (v) => Array.isArray(v) && v.every((item) => idOf(item) !== undefined);

// `undefined` means "not there". `preferRemote` decides real conflicts.
function merge(base, local, remote, preferRemote) {
  if (same(local, remote)) return local;
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;

  // Edited on one side, deleted on the other: keep the edit.
  if (local === undefined) return remote;
  if (remote === undefined) return local;

  if (isList(local) && isList(remote)) return mergeList(isList(base) ? base : [], local, remote, preferRemote);
  if (isObj(local) && isObj(remote)) return mergeObject(isObj(base) ? base : {}, local, remote, preferRemote);
  return preferRemote ? remote : local;
}

function mergeObject(base, local, remote, preferRemote) {
  const out = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const v = merge(base[k], local[k], remote[k], preferRemote);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function mergeList(base, local, remote, preferRemote) {
  const byId = (list) => new Map(list.map((item) => [idOf(item), item]));
  const b = byId(base);
  const l = byId(local);
  const r = byId(remote);

  // Keep the order of whichever side re-ordered; new items from the other side go last.
  const localKeptOrder = same(local.map(idOf).filter((id) => b.has(id)), base.map(idOf).filter((id) => l.has(id)));
  const [first, second] = preferRemote || localKeptOrder ? [remote, local] : [local, remote];

  const out = [];
  for (const id of new Set([...first.map(idOf), ...second.map(idOf)])) {
    const v = merge(b.get(id), l.get(id), r.get(id), preferRemote);
    if (v !== undefined) out.push(v);
  }
  return out;
}

const parse = (raw) => {
  if (typeof raw !== 'string') return undefined;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : undefined;
  } catch {
    return undefined;
  }
};

/* Merge raw localStorage strings. `null` = key not stored.
   `base === undefined` = this browser never synced this key, so the cloud wins conflicts. */
export function mergeRaw(base, local, remote) {
  const first = base === undefined;
  if (local === remote) return local;
  if (!first && local === base) return remote;
  if (!first && remote === base) return local;
  if (first && local === null) return remote;
  if (first && remote === null) return local;

  const l = parse(local);
  const r = parse(remote);
  if (l && r) return JSON.stringify(merge(parse(base), l, r, first));
  return first ? remote : local;
}
