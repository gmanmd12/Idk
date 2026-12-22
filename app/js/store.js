// What has been found, kept between visits. Saved privately to the person's own account when the
// page can do that, otherwise on this device.

export const items = new Map();
const watchers = new Set();
export const watch = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
const tell = (it, what) => { for (const fn of watchers) fn(it, what); };

let rows = null, assets = null, local = null;   // where to save
let whereKnown;                                  // resolves once we know
export const ready = new Promise((r) => (whereKnown = r));
const limit = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

// ------------------------------------------------------------------ on this device

function openLocal() {
  return new Promise((res) => {
    try {
      const q = indexedDB.open('sell-sheet', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('items', { keyPath: 'id' }); q.result.createObjectStore('photos'); };
      q.onsuccess = () => res(q.result); q.onerror = () => res(null); q.onblocked = () => res(null);
    } catch { res(null); }
  });
}
const run = (store, mode, fn) => new Promise((res) => {
  try { const q = fn(local.transaction(store, mode).objectStore(store)); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch { res(null); }
});

// ------------------------------------------------------------------ start up

/** Loads earlier finds. Calls tell() as they arrive; never blocks the page. */
export async function open() {
  const use = async (n) => { try { return await window.claude?.use(n); } catch { return null; } };
  const [db, user] = await limit(Promise.all([use('db'), use('user')]), 9000) || [];
  const id = db && user ? await limit(user.id(), 5000) : null;
  if (id) { rows = { all: db.collection('data/users/' + id), one: (key) => db.doc('data/users/' + id + '/' + key) }; assets = await limit(use('assets'), 4000); }
  const shelf = rows ? null : openLocal(); local = shelf && (await limit(shelf, 3000));
  let old = [];
  try {
    if (rows) old = ((await limit(rows.all.get(), 10000))?.docs || []).map((d) => structuredClone(d.data()));
    else if (local) old = (await run('items', 'readonly', (s) => s.getAll())) || [];
  } catch { /* nothing readable: start empty, and save new finds as they come */ }
  take(old);
  whereKnown(!!(rows || local));
  tell(null, 'loaded');
  for (const it of items.values()) if (dirty.has(it.id)) push(it.id);
  if (shelf && !local) shelf.then(late);
}
function take(old) { for (const it of old) if (it?.id && !items.has(it.id) && Number.isFinite(it.typ)) { if (it.state === 'checking') it.state = 'guess'; items.set(it.id, it); } }
/** A phone that has just been switched on can take a while to answer. Whatever was found meanwhile is saved then, pictures too. */
async function late(shelf) {
  if (!shelf) return;
  local = shelf;
  for (const it of [...items.values()]) if (it.crop) run('photos', 'readwrite', (s) => s.put(it.crop, it.id));
  take((await run('items', 'readonly', (s) => s.getAll())) || []); tell(null, 'loaded');
  for (const id of [...dirty]) push(id);
}

// ------------------------------------------------------------------ saving, one write at a time per thing

const dirty = new Set(), busy = new Set();
const plain = (it) => { const { crop, view, box, ...keep } = it; return JSON.parse(JSON.stringify(keep)); };
async function push(id) {
  if (busy.has(id)) return;
  busy.add(id);
  try {
    while (dirty.has(id)) {
      dirty.delete(id);
      const it = items.get(id);
      if (rows) { const d = rows.one(id); await (it ? d.set(plain(it)) : d.delete()); }
      else if (local) await run('items', 'readwrite', (s) => (it ? s.put(plain(it)) : s.delete(id)));
    }
  } catch { save.failed = true; tell(null, 'unsaved'); } finally { busy.delete(id); }
}
function save(id) { dirty.add(id); if (rows || local) setTimeout(push, 250, id); }

export function add(it) { items.set(it.id, it); save(it.id); tell(it, 'add'); return it; }
export function change(it, patch) { Object.assign(it, patch); if (items.has(it.id)) { save(it.id); tell(it, 'change'); } return it; }
export function remove(it) { items.delete(it.id); save(it.id); tell(it, 'remove'); }
/** After the chance to undo has passed, the photo goes too. */
export function forgetPhoto(it) { if (items.has(it.id)) return; if (it.photo && assets) assets.delete(it.photo).catch(() => {}); else if (local) run('photos', 'readwrite', (s) => s.delete(it.id)); urls.delete(it.id); }

// ------------------------------------------------------------------ photos

const urls = new Map(), looked = new Set(); // which pictures were looked for on this visit: never kept with the thing itself
export async function keepPhoto(it, blob) {
  const old = urls.get(it.id); if (old) URL.revokeObjectURL(old);
  it.crop = blob; urls.set(it.id, URL.createObjectURL(blob)); tell(it, 'photo');
  await ready;
  if (assets) { try { const was = it.photo, a = await assets.upload(blob); change(it, { photo: a.id }); if (was) assets.delete(was).catch(() => {}); } catch { /* the photo stays on screen for this visit */ } }
  else if (local) run('photos', 'readwrite', (s) => s.put(blob, it.id));
}
export function photoUrl(it) {
  if (urls.has(it.id)) return urls.get(it.id);
  if (it.photo) return '/_blob/' + it.photo;
  if (local && !looked.has(it.id)) { looked.add(it.id); fromPhone(it); }
  return '';
}
async function fromPhone(it) {
  const b = await run('photos', 'readonly', (s) => s.get(it.id)); if (!b) return null;
  if (!urls.has(it.id)) { it.crop = b; urls.set(it.id, URL.createObjectURL(b)); tell(it, 'photo'); }
  return it.crop || b;
}
export async function photoBlob(it) {
  if (it.crop) return it.crop;
  if (local && !it.photo && !urls.has(it.id)) return fromPhone(it); // nothing on screen has asked for it yet
  const u = photoUrl(it); if (!u) return null;
  try { const r = await fetch(u); return r.ok ? (it.crop = await r.blob()) : null; } catch { return null; }
}
export const newId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
