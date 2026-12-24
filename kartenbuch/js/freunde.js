// Freunde und Tauschanfragen. Hochgeladen werden nur Spitzname, Kartenliste und Wunschliste, und das erst nach der Anmeldung.
import * as store from './store.js';

const SERVER = 'https://pcidtxblxvyjxfxauhws.supabase.co';
const KEY = 'sb_publishable_APNNSpnTYusDdPUYM_6_uw_kpqBhCXl'; // oeffentlicher Schluessel, erlaubt nur die kb_-Funktionen
let server = SERVER;
try { if (location.hostname === 'localhost') server = localStorage.getItem('testserver') || SERVER; } catch { /* privater Modus */ }

let secret = ''; // liegt nur auf diesem Handy und in der eigenen Sicherung
let sent = -1; // Stand der Sammlung, den der Server zuletzt uebernommen hat
let listener = () => {};
let queue = Promise.resolve();
export let state = null; // zuletzt bekannter Stand vom Server, auch ohne Netz lesbar

export const active = () => Boolean(secret);
export const waiting = () => (state ? state.friends.filter((f) => f.state === 'rein').length + state.trades.filter((t) => !t.mine && t.state === 'offen').length : 0);

async function call(name, args) {
  let res;
  try {
    res = await fetch(`${server}/rest/v1/rpc/kb_${name}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout?.(20000) });
  } catch { throw new Error('Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.'); }
  const body = await res.json().catch(() => null);
  if (res.ok) return body;
  // Eigene Meldungen der Datenbank sind fuer Menschen geschrieben, alles andere nicht
  const e = new Error(['P0001', 'KB404'].includes(body?.code) ? body.message : 'Der Freunde-Server antwortet gerade nicht. Versuche es später noch einmal.');
  e.gone = body?.code === 'KB404';
  throw e;
}

const inTurn = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

async function take(next) {
  const before = state;
  state = { id: next.id, name: next.name, code: next.code, friends: next.friends, trades: next.trades };
  await store.setMeta('freunde', state);
  return before;
}

async function exchange() {
  const booked = (await store.getMeta('gebucht')) || [];
  const rev = store.rev();
  const fresh = rev !== sent;
  const args = { secret, booked: state?.trades.filter((t) => t.state === 'ja' && !t.booked && booked.includes(t.id)).map((t) => t.id) || [] };
  if (fresh) { args.cards = Object.fromEntries([...store.owned].map(([id, c]) => [id, c.n])); args.wishes = [...store.wishes]; }
  const next = await call('sync', args);
  if (fresh && next.kept) sent = rev;
  return next;
}

// Gleicht ab und traegt angenommene Tausche genau einmal ins Buch ein
async function round(first) {
  const before = state;
  const done = [];
  if (first) await take(first);
  for (let k = 0; k < 4; k++) {
    if (!secret) return;
    if (k || !first) await take(await exchange());
    const open = state.trades.filter((t) => t.state === 'ja' && !t.booked);
    for (const t of open) if (await store.book(t.id, t.give, t.get)) done.push(t);
    if (!open.length && sent === store.rev()) break;
  }
  listener({ before, changed: JSON.stringify(before) !== JSON.stringify(state), done });
}

export const sync = () => (secret ? inTurn(() => (secret ? round() : null)) : Promise.resolve());
// Vor dem Anfragen und Annehmen muss der Server die aktuelle Sammlung kennen
const act = (name, args) => inTurn(async () => { await round(); const next = await call(name, { secret, ...args }); await round(next); });

export async function start(onChange) {
  listener = onChange;
  await load();
  sync().catch(console.warn);
}
export async function load() {
  const known = secret;
  secret = (await store.getMeta('konto')) || '';
  state = secret && (secret === known || !known) ? (await store.getMeta('freunde')) || null : null;
  sent = -1;
}
export const join = (name) => inTurn(async () => {
  const fresh = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const next = await call('join', { name, secret: fresh });
  await store.setMeta('konto', fresh);
  secret = fresh; sent = -1;
  await take(next);
  await round();
});
const forget = async () => { await store.setMeta('konto', ''); await store.setMeta('freunde', null); secret = ''; state = null; sent = -1; listener({ before: null, changed: true, done: [] }); };
export const leave = () => inTurn(async () => {
  await round().catch((e) => { if (!e.gone) throw e; }); // angenommene Tausche noch eintragen
  try { await call('leave', { secret }); } catch (e) { if (!e.gone) throw e; }
  await forget();
});
export const reset = () => inTurn(forget);
export const rename = (name) => act('rename', { name });
export const addFriend = (code) => act('friend_add', { code });
export const answerFriend = (friend, yes) => act('friend_answer', { friend, yes });
export const cardsOf = (friend) => call('friend_cards', { secret, friend });
export const ask = (friend, give, get) => act('trade_ask', { friend, give, get });
export const answer = (trade, yes) => act('trade_answer', { trade, yes });
