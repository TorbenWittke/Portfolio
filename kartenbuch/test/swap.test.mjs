import test from 'node:test';
import assert from 'node:assert/strict';
import { fair, pack, unpack } from '../js/swap.js';

const known = (id) => !/fremd/.test(id);
test('Tausch-Link ueberlebt Hin- und Rueckweg', async () => {
  const owned = new Map([['sv03.5-006', { n: { 4: 3 } }], ['tk-bw-e-14', { n: { 1: 1 } }], ['smp-SM94', { n: { 1: 2, 2: 2 } }]]);
  const r = await unpack(await pack(owned, new Set(['base1-4'])), known);
  assert.deepEqual([...r.owned].sort(), [['sv03.5-006', 4], ['tk-bw-e-14', 1], ['smp-SM94', 3]].sort());
  assert.ok(Math.abs(Date.now() - r.at) < 5000);
  assert.deepEqual(r.spare, [{ id: 'sv03.5-006', v: 4, n: 2 }, { id: 'smp-SM94', v: 1, n: 1 }, { id: 'smp-SM94', v: 2, n: 1 }]);
  assert.deepEqual([...r.wishes], ['base1-4']);
});
test('2000 Karten passen in einen Link', async () => {
  const owned = new Map(Array.from({ length: 2000 }, (_, i) => [`set${i % 12}-${String(i * 7 % 300).padStart(3, '0')}${i}`, { n: { 1: i % 5 ? 1 : 2 } }]));
  assert.ok((await pack(owned, new Set())).length < 16000);
});
test('Kaputte, fremde und aufgeblasene Links werden abgewiesen', async () => {
  await assert.rejects(unpack('abc', known), /unvollständig/);
  await assert.rejects(unpack('', known), /unvollständig/);
  const zip = async (s) => Buffer.from(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
  await assert.rejects(unpack(await zip('{"v":9}'), known), /kennt/);
  await assert.rejects(unpack(await zip('a'.repeat(5e6)), known), /zu groß/);
  const r = await unpack(await zip(JSON.stringify({ v: 1, o: { fremd: '1' }, d: [['a-1', 3, 1], ['a-1', 1, -4], 7], w: 5 })), known);
  assert.deepEqual([r.owned.size, r.spare.length, r.wishes.size], [0, 0, 0]);
});
test('Vorschlag ist auf beiden Seiten aehnlich viel wert', () => {
  const l = (...x) => x.map((each) => ({ each }));
  const sum = (x) => x.reduce((s, y) => s + y.each, 0);
  const [a, b] = fair(l(1000, 300, 200, 50), l(700, 400, 350, 20, 5));
  assert.ok(sum(a) > 1000 && Math.abs(sum(a) - sum(b)) < sum(a) * 0.1, `${sum(a)} gegen ${sum(b)}`);
  const [c, d] = fair(l(9000, 100), l(110, 95));
  assert.ok(sum(c) === 100 && sum(d) > 0 && sum(d) <= 110);
  assert.deepEqual(fair([], l(5)), [[], []]);
});
test('Aeltere Links ohne Ausfuehrungen und Datum gehen weiter', async () => {
  const old = Buffer.from(await new Response(new Blob([JSON.stringify({ v: 1, o: { base1: '4,58' }, d: [['base1-4', 4, 1]], w: [] })]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
  const r = await unpack(old, known);
  assert.deepEqual([[...r.owned], r.at, r.spare.length], [[['base1-4', 0], ['base1-58', 0]], 0, 1]);
});
