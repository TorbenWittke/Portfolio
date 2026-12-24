import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCatalog } from '../js/match.js';
import { Prices, daily, kindsOf, table } from '../js/prices.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const file = read('prices.json');
const catalog = buildCatalog(read('cards.json'));
const get = (id) => catalog.byId.get(id);

test('Preisliste passt zum Katalog', () => {
  assert.equal(file.p.length, catalog.cards.length);
  assert.ok(file.p.filter(Boolean).length > 20000);
});
test('Ausreisser im Trend verfaelschen den Preis nicht', () => {
  assert.deepEqual(table([['h', { trend: 0.02, avg7: 0.51, avg30: 0.68 }]]), [0, 0, 51, 0]);
});
test('Reverse Holo hat einen eigenen Preis, fehlende Werte bleiben unbekannt', () => {
  const g = { idProduct: 1, trend: 0.1, 'trend-holo': 0.3 };
  assert.deepEqual(table([['n', g], ['r', g]]), [10, 30, 0, 0]);
  assert.deepEqual(table([['n', { idProduct: 1, trend: 0.1 }], ['r', { idProduct: 1, trend: 0.1 }]]), [10, 0, 0, 0]);
  assert.deepEqual(table([['n', undefined]]), [0, 0, 0, 0]);
});
test('Sonderstempel zaehlen nicht als normale Karte', () => {
  assert.deepEqual(kindsOf([{ type: 'normal', stamp: ['staff'] }, { type: 'normal' }, { type: 'holo', stamp: ['1st-edition'] }]).map((k) => k[0]), ['n', 'f']);
});
test('Neuere Live-Preise gehen vor, aeltere nicht', () => {
  const card = get('sv03.5-006');
  const at = Date.parse(file.date);
  assert.equal(new Prices(file, { [card.id]: { t: [0, 0, 999, 0], at: at + 1 } }).of(card, 4), 999);
  assert.notEqual(new Prices(file, { [card.id]: { t: [0, 0, 999, 0], at: at - 1 } }).of(card, 4), 999);
});
test('Unbekannte Ausfuehrung nutzt den Kartenpreis und gilt als Schaetzung', () => {
  const p = new Prices(file); const card = get('mcd26-003');
  assert.ok(p.of(card, 4) > 0);
  assert.equal(p.of(card, 2), p.of(card, 4));
  assert.equal(p.exact(card, 4), true);
  assert.equal(p.exact(card, 2), false);
});
test('Ohne Preisdatei bleibt alles bedienbar', () => assert.equal(new Prices(null).of(get('sv03.5-006')), 0));
test('Auffrischen holt neue Preise, auch wenn einzelne fehlen', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => (u.includes('sv03.5-006') ? { ok: true, json: async () => ({ pricing: { cardmarket: { idProduct: 5, trend: 7, avg7: 8, avg30: 9 } } }) } : { ok: false, status: 404 });
  const p = new Prices({ ...file, date: '2020-01-01T00:00:00Z' });
  assert.equal(await p.refresh([get('sv03.5-006'), get('sv03.5-001')]), 1);
  globalThis.fetch = real;
  assert.equal(p.of(get('sv03.5-006'), 4), 800);
});
test('Cardmarket-Link fuehrt ohne Anmeldung zur Suche', () => {
  assert.equal(new Prices(file).link(get('sv03.5-006')), 'https://www.cardmarket.com/de/Pokemon/Products/Search?searchString=Charizard%20ex');
});
test('Tagespreise nur, wenn sie neuer sind und zum Katalog passen', async () => {
  const real = globalThis.fetch;
  const old = '2020-01-01T00:00:00Z';
  const give = (x) => { globalThis.fetch = async () => ({ ok: true, json: async () => x }); };
  give(file); assert.equal(await daily(old, catalog), file);
  give({ ...file, catalog: '1999-01-01' }); assert.equal(await daily(old, catalog), null);
  give({ ...file, p: file.p.slice(1) }); assert.equal(await daily(old, catalog), null);
  give({ ...file, date: '2019-01-01T00:00:00Z' }); assert.equal(await daily(old, catalog), null);
  globalThis.fetch = async () => ({ ok: false }); assert.equal(await daily(old, catalog), null);
  globalThis.fetch = async () => { throw new Error('nicht noetig'); };
  assert.equal(await daily(new Date().toISOString(), catalog), null);
  globalThis.fetch = real;
});
