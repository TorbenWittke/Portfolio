// Baut data/cards.json aus den offenen Quelldaten von TCGdex und pokemon-tcg-data.
//
//   npm install --no-save typescript
//   node tools/build-data.mjs <Pfad cards-database> <Pfad pokemon-tcg-data>
//
// Die TypeScript-Dateien werden nur geparst, nie ausgefuehrt.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const [tcgdex, ptcg] = process.argv.slice(2);
if (!tcgdex || !ptcg) {
  console.error('Aufruf: node tools/build-data.mjs <cards-database> <pokemon-tcg-data>');
  process.exit(1);
}
const out = new URL('../data/cards.json', import.meta.url);
const SKIP_SERIES = new Set(['tcgp']); // TCG Pocket gibt es nur digital

function literal(n) {
  if (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n)) return literal(n.expression);
  if (ts.isStringLiteralLike(n)) return n.text;
  if (ts.isNumericLiteral(n)) return Number(n.text);
  if (n.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (n.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrayLiteralExpression(n)) return n.elements.map(literal);
  if (ts.isObjectLiteralExpression(n)) {
    const o = {};
    for (const p of n.properties) if (ts.isPropertyAssignment(p)) o[p.name.text] = literal(p.initializer);
    return o;
  }
  return undefined; // Verweise auf andere Dateien werden ueber den Pfad aufgeloest
}

function readObject(file) {
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  for (const s of src.statements) {
    if (!ts.isVariableStatement(s)) continue;
    const init = s.declarationList.declarations[0].initializer;
    if (init && ts.isObjectLiteralExpression(init)) return literal(init);
  }
  throw new Error('Kein Objekt gefunden: ' + file);
}

const tsFiles = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.ts')) : [];
// Tippfehler in den Quelldaten
const SET_NAMES = { swshp: 'SWSH Promokarten' };
const natural = new Intl.Collator('en', { numeric: true }).compare;
const pick = (n) => (typeof n === 'string' ? n : n?.de || n?.en || Object.values(n || {})[0]);

// Varianten als Bitmaske: 1 normal, 2 reverse holo, 4 holo, 8 erste Edition
function variantMask(v) {
  if (!v) return 0;
  let m = 0;
  if (Array.isArray(v)) {
    for (const x of v) {
      if (x.type === 'normal') m |= 1;
      if (x.type === 'reverse') m |= 2;
      if (x.type === 'holo') m |= 4;
      if (x.stamp?.includes('1st-edition')) m |= 8;
    }
  } else {
    if (v.normal) m |= 1;
    if (v.reverse) m |= 2;
    if (v.holo) m |= 4;
    if (v.firstEdition) m |= 8;
  }
  return m;
}

// Zweite Bildquelle: Sets von pokemontcg.io ueber ID oder Name + Kartenanzahl zuordnen
const ptcgSets = JSON.parse(fs.readFileSync(path.join(ptcg, 'sets/en.json'), 'utf8'));
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const ptcgId = (id) => id.replace(/^(\D+)0+(?=\d)/, '$1').replace('.5', 'pt5');
function altImages(set, cards) {
  const hit = ptcgSets.find((s) => s.id === ptcgId(set.id)) || ptcgSets.find((s) => plain(s.name) === plain(set.name.en) && Math.abs(s.total - cards.length) < 40);
  if (!hit) return 0;
  // Nur uebernehmen, wenn die Kartennamen wirklich zusammenpassen
  const theirs = new Map(JSON.parse(fs.readFileSync(path.join(ptcg, `cards/en/${hit.id}.json`), 'utf8')).map((c) => [c.number.replace(/^0+(?=.)/, ''), plain(c.name)]));
  let same = 0;
  for (const c of cards) if (theirs.get(c.id.replace(/^0+(?=.)/, '')) === plain(c.en)) same++;
  return same / Math.min(cards.length, theirs.size) > 0.8 ? hit.id : 0;
}

const rarities = [];
const series = [];
const sets = [];
let total = 0;
for (const serieFile of tsFiles(path.join(tcgdex, 'data'))) {
  const serie = readObject(path.join(tcgdex, 'data', serieFile));
  if (SKIP_SERIES.has(serie.id)) continue;
  const dir = path.join(tcgdex, 'data', serieFile.slice(0, -3));
  const mine = [];
  for (const setFile of tsFiles(dir)) {
    const set = readObject(path.join(dir, setFile));
    const cardDir = path.join(dir, setFile.slice(0, -3));
    const cards = tsFiles(cardDir).map((f) => ({ ...readObject(path.join(cardDir, f)), id: f.slice(0, -3) }))
      .sort((a, b) => natural(a.id, b.id))
      .map((c) => ({ id: c.id, de: pick(c.name), en: c.name?.en || pick(c.name), r: c.rarity || 'None', v: variantMask(c.variants || set.variants) }));
    if (!cards.length) continue;
    total += cards.length;
    const date = typeof set.releaseDate === 'string' ? set.releaseDate : pick(set.releaseDate) || '';
    mine.push({
      id: set.id, name: SET_NAMES[set.id] || pick(set.name), en: set.name.en, code: set.abbreviations?.official || '', date,
      total: set.cardCount?.official || cards.length, serie: serie.id, alt: altImages(set, cards),
      // [Nummer, deutscher Name, englischer Name oder 0 wenn gleich, Seltenheit, Varianten]
      cards: cards.map((c) => {
        let r = rarities.indexOf(c.r);
        if (r < 0) r = rarities.push(c.r) - 1;
        return [c.id, c.de, c.en === c.de ? 0 : c.en, r, c.v];
      }),
    });
  }
  mine.sort((a, b) => b.date.localeCompare(a.date));
  if (mine.length) { series.push({ id: serie.id, name: pick(serie.name), date: mine[0].date }); sets.push(...mine); }
}
series.sort((a, b) => b.date.localeCompare(a.date));
fs.writeFileSync(out, JSON.stringify({ built: new Date().toISOString().slice(0, 10), rarities, series: series.map(({ id, name }) => ({ id, name })), sets }));
console.log(`${total} Karten, ${sets.length} Sets, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
