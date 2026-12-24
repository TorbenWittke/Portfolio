// Sammlung auf dem Geraet (IndexedDB). Es wird nichts hochgeladen.
let db;
export const owned = new Map(); // Karten-ID -> { id, n: { Variante: Anzahl }, at }

const done = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const finished = (tx) => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });

export async function open() {
  const req = indexedDB.open('kartenbuch', 2);
  req.onupgradeneeded = ({ oldVersion }) => {
    if (oldVersion < 1) {
      req.result.createObjectStore('cards', { keyPath: 'id' });
      req.result.createObjectStore('photos');
    }
    if (oldVersion < 2) req.result.createObjectStore('meta');
  };
  db = await done(req);
  db.onversionchange = () => db.close();
  for (const c of await done(db.transaction('cards').objectStore('cards').getAll())) owned.set(c.id, c);
  for (const id of (await getMeta('wishes')) || []) wishes.add(id);
  navigator.storage?.persist?.().catch(() => {});
}

// Einzelwerte: wishes, history, live (nachgeladene Preise)
export const getMeta = (key) => done(db.transaction('meta').objectStore('meta').get(key));
export async function setMeta(key, value) {
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put(value, key);
  await finished(tx);
}
export const wishes = new Set();
export async function wish(id, on) {
  const next = new Set(wishes);
  if (on) next.add(id); else next.delete(id);
  await setMeta('wishes', [...next]);
  if (on) wishes.add(id); else wishes.delete(id);
}

export const count = (id) => Object.values(owned.get(id)?.n || {}).reduce((a, b) => a + b, 0);
export const countOf = (id, variant) => owned.get(id)?.n[variant] || 0;

export async function change(id, variant, by) {
  const old = owned.get(id);
  const n = { ...old?.n };
  n[variant] = Math.max(0, (n[variant] || 0) + by);
  if (!n[variant]) delete n[variant];
  const entry = { id, n, at: old?.at || Date.now() };
  const empty = !Object.keys(n).length;
  const tx = db.transaction('cards', 'readwrite');
  if (empty) tx.objectStore('cards').delete(id); else tx.objectStore('cards').put(entry);
  await finished(tx);
  if (empty) owned.delete(id); else owned.set(id, entry);
}

export const getPhoto = (id) => done(db.transaction('photos').objectStore('photos').get(id));
export async function setPhoto(id, blob) {
  const tx = db.transaction('photos', 'readwrite');
  if (blob) tx.objectStore('photos').put(blob, id); else tx.objectStore('photos').delete(id);
  await finished(tx);
}

const toDataURL = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

export async function backup() {
  const store = db.transaction('photos').objectStore('photos');
  const [keys, blobs] = await Promise.all([done(store.getAllKeys()), done(store.getAll())]);
  const photos = {};
  for (let i = 0; i < keys.length; i++) photos[keys[i]] = await toDataURL(blobs[i]);
  return new Blob([JSON.stringify({ app: 'kartenbuch', version: 2, cards: [...owned.values()], wishes: [...wishes], history: (await getMeta('history')) || [], photos })], { type: 'application/json' });
}

// Ersetzt die Sammlung. Prueft erst alles, bevor etwas geschrieben wird.
export async function restore(text, knownId) {
  const data = JSON.parse(text);
  if (data?.app !== 'kartenbuch' || !Array.isArray(data.cards)) throw new Error('Das ist keine Kartenbuch-Sicherung.');
  const cards = [];
  for (const c of data.cards) {
    if (!knownId(c?.id)) continue;
    const n = {};
    for (const v of [1, 2, 4, 8]) if (Number.isInteger(c.n?.[v]) && c.n[v] > 0) n[v] = c.n[v];
    if (Object.keys(n).length) cards.push({ id: c.id, n, at: Number(c.at) || Date.now() });
  }
  const photos = [];
  for (const [id, url] of Object.entries(data.photos || {})) {
    if (knownId(id) && /^data:image\/(jpeg|png|webp);base64,/.test(url)) {
      const [head, body] = url.split(',');
      photos.push([id, new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: head.slice(5, -7) })]);
    }
  }
  const wanted = (Array.isArray(data.wishes) ? data.wishes : []).filter(knownId);
  const history = (Array.isArray(data.history) ? data.history : []).filter((h) => Array.isArray(h) && /^\d{4}-\d\d-\d\d$/.test(h[0]) && h[1] >= 0 && h[2] >= 0).map((h) => [h[0], Number(h[1]), Number(h[2])]);
  const tx = db.transaction(['cards', 'photos', 'meta'], 'readwrite');
  const cs = tx.objectStore('cards');
  const ps = tx.objectStore('photos');
  cs.clear(); ps.clear();
  tx.objectStore('meta').put(wanted, 'wishes');
  tx.objectStore('meta').put(history, 'history');
  cards.forEach((c) => cs.put(c));
  photos.forEach(([id, b]) => ps.put(b, id));
  await finished(tx);
  wishes.clear();
  wanted.forEach((id) => wishes.add(id));
  owned.clear();
  cards.forEach((c) => owned.set(c.id, c));
  return { cards: cards.length, skipped: data.cards.length - cards.length };
}
