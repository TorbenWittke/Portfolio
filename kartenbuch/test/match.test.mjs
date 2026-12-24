// node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCatalog, parseNumbers, search, similarity, Vote } from '../js/match.js';

const catalog = buildCatalog(JSON.parse(fs.readFileSync(new URL('../data/cards.json', import.meta.url), 'utf8')));
const hit = (nameText, numberText) => { const r = new Vote(catalog).add({ nameText, numberText }); return r.match?.id; };

test('Katalog hat eindeutige Karten', () => {
  assert.ok(catalog.cards.length > 20000);
  assert.equal(catalog.byId.size, catalog.cards.length);
});
test('Sammlernummern', () => {
  assert.deepEqual(parseNumbers('G MEW DE 006/165'), [{ key: '6', total: 165, padded: true }]);
  assert.equal(parseNumbers('TG05/TG30')[0].key, 'TG5');
  assert.equal(parseNumbers('O06/l65')[0].total, 165);
  assert.equal(parseNumbers('SWSHo50')[0].key, 'SWSH50');
  assert.deepEqual(parseNumbers('©2023 Pokemon / Nintendo'), []);
});
test('gleiche Nummer, verschiedene Epochen', () => {
  assert.equal(hit('PHASE 2 Glurak-ex KP 330', 'MEW DE 006/165'), 'sv03.5-006');
  assert.equal(hit('PHASE 2 Glurak-ex KP 330', '006/165'), 'sv03.5-006');
  assert.equal(hit('Glurak 100 KP', '6/165'), 'ecard1-6');
});
test('Lesefehler im Namen', () => assert.equal(hit('8ASIS Serpiteu KP 7O', '001/086'), 'sv10.5b-001'));
test('englische Karten', () => assert.equal(hit('Charizard 120 HP', '4/102'), 'base1-4'));
test('ohne Nummer keine sichere Zuordnung', () => assert.equal(hit('Pikachu', ''), undefined));
test('Nummer allein reicht nicht', () => {
  const v = new Vote(catalog);
  assert.equal(v.add({ numberText: '4/102' }).match, null);
});
test('fast richtig gelesene Nummer', () => assert.equal(hit('Knogga KP 90', 'SS\n60/1140W'), hit('Knogga KP 90', '60/114')));
test('Nachdruck mit gleichem Motiv: Nummer oder Set-Code entscheidet', () => {
  const scan = (numberText) => {
    const art = new Float32Array(catalog.cards.length);
    art[catalog.byId.get('sv03-062').index] = 0.95;
    return new Vote(catalog).add({ art, nameText: 'PHASE 1 Delfinator KP 150', numberText });
  };
  assert.equal(scan('M26 DE 003/015').match?.id, 'mcd26-003');
  assert.equal(scan('G M26DE').match?.id, 'mcd26-003');
  assert.equal(scan('G OBF DE 062/197').match?.id, 'sv03-062');
  const open = scan('');
  assert.equal(open.match, null);
  assert.deepEqual(open.ranked.slice(0, 2).map((r) => r.card.id).sort(), ['mcd26-003', 'sv03-062']);
});
test('Suche', () => {
  assert.ok(search(catalog, '006/165').some((c) => c.id === 'sv03.5-006'));
  assert.equal(search(catalog, 'glurak 151')[0].set.id, 'sv03.5');
  assert.ok(search(catalog, 'charizard').length > 20);
});
test('Aehnlichkeit', () => { assert.equal(similarity('glurak', 'phaseglurakkp'), 1); assert.ok(similarity('glurak', 'xgiurakx') > 0.8); });
