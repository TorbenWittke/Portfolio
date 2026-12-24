// Baut data/cards.json aus den offenen Quelldaten von TCGdex und pokemon-tcg-data.
//
//   npm install --no-save typescript
//   node tools/build-data.mjs <Pfad cards-database> <Pfad pokemon-tcg-data>
//
// Die TypeScript-Dateien werden nur geparst, nie ausgefuehrt.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { kindsOf } from '../js/prices.js';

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
// Sets, die in den Quelldaten noch fehlen. Sobald TCGdex sie fuehrt: hier entfernen und die dortige
// Set-ID auf diese ID umschreiben, sonst verlieren vorhandene Sammlungen ihre Eintraege.
// `reprint`: Motive stammen aus frueheren Sets, eigene Bilder gibt es noch nicht.
// Eintrag: deutscher Name, englischer Name, Ausfuehrung, Cardmarket-Produkt, Karten mit demselben Motiv
const holo = 4; const normal = 1;
const EXTRA = [{
  id: 'mcd26', name: "McDonald's Kollektion 2026", en: "McDonald's Collection 2026", code: 'M26', date: '2026-11-03', total: 15, serie: 'mc', alt: 0,
  list: [['Silvarro', 'Decidueye', normal, 920953, ['sv06.5-005']], ['Skelabra', 'Chandelure', holo, 920956, ['sv03-038']], ['Delfinator', 'Palafin', holo, 920958, ['sv03-062']], ['Pikachu', 'Pikachu', holo, 920960, ['sv05-051']], ['Mimigma', 'Mimikyu', holo, 920961, ['me02-042']],
    ['Lucario', 'Lucario', holo, 920964, ['sv01-114']], ['Resladero', 'Hawlucha', normal, 920967, ['sv01-118']], ['Despotar', 'Tyranitar', holo, 920976, ['sv02-135']], ['Absol', 'Absol', normal, 920980, ['sv06.5-030']], ['Zoroark', 'Zoroark', normal, 920954, ['sv10.5w-062']],
    ['Metagross', 'Metagross', normal, 920986, ['sv05-115']], ['Jirachi', 'Jirachi', holo, 920990, ['sv07-098']], ['Evoli', 'Eevee', normal, 920993, ['sv06.5-050']], ['Relaxo', 'Snorlax', normal, 920996, ['sv06-136']], ['Wolly', 'Wooloo', normal, 920999, ['sv07-124']]],
}];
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

// Cardmarket-Produkte je Karte fuer build-prices.mjs
const products = {};
function market(card, id) {
  const all = card.thirdParty?.cardmarket;
  const list = Array.isArray(card.variants) ? card.variants : [];
  let kinds = kindsOf(list).map(([k, v]) => [k, v.thirdParty?.cardmarket || all]).filter(([, p]) => p);
  if (!kinds.length && list.length) kinds = list.filter((v) => v.thirdParty?.cardmarket).slice(0, 1).map((v) => [v.type === 'reverse' ? 'r' : v.type === 'holo' ? 'h' : 'n', v.thirdParty.cardmarket]);
  if (!kinds.length && all) kinds = [['n', all], ['r', all], ['h', all]];
  if (kinds.length) products[id] = kinds;
}

// Welche Sets ein Logo haben, steht nur in der Schnittstelle von TCGdex
async function logos() {
  const found = {};
  for (const lang of ['en', 'de']) for (const s of await (await fetch(`https://api.tcgdex.net/v2/${lang}/sets`)).json()) if (s.logo) found[s.id] = new URL(s.logo).pathname.slice(1);
  return found;
}
const logo = await logos();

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
      .map((c) => ({ id: c.id, de: pick(c.name), en: c.name?.en || pick(c.name), r: c.rarity || 'None', v: variantMask(c.variants || set.variants), variants: c.variants, thirdParty: c.thirdParty }));
    if (!cards.length) continue;
    total += cards.length;
    for (const c of cards) market(c, `${set.id}-${c.id}`);
    const date = typeof set.releaseDate === 'string' ? set.releaseDate : pick(set.releaseDate) || '';
    mine.push({
      id: set.id, name: SET_NAMES[set.id] || pick(set.name), en: set.name.en, code: set.abbreviations?.official || '', date,
      total: set.cardCount?.official || cards.length, serie: serie.id, alt: altImages(set, cards), logo: logo[set.id] || 0,
      // [Nummer, deutscher Name, englischer Name oder 0 wenn gleich, Seltenheit, Varianten]
      cards: cards.map((c) => {
        let r = rarities.indexOf(c.r);
        if (r < 0) r = rarities.push(c.r) - 1;
        return [c.id, c.de, c.en === c.de ? 0 : c.en, r, c.v];
      }),
    });
  }
  for (const { list, ...set } of EXTRA.filter((s) => s.serie === serie.id)) {
    if (mine.some((s) => s.code === set.code)) throw new Error(`${set.code} steht jetzt in den Quelldaten, bitte EXTRA anpassen`);
    if (!rarities.includes('Promo')) rarities.push('Promo');
    mine.push({ ...set, reprint: list.map((x) => x[4]), cards: list.map(([de, en, v], i) => [String(i + 1).padStart(3, '0'), de, de === en ? 0 : en, rarities.indexOf('Promo'), v]) });
    list.forEach((x, i) => { products[`${set.id}-${String(i + 1).padStart(3, '0')}`] = [[x[2] === holo ? 'h' : 'n', x[3]]]; });
    total += list.length;
  }
  mine.sort((a, b) => b.date.localeCompare(a.date));
  if (mine.length) { series.push({ id: serie.id, name: pick(serie.name), date: mine[0].date }); sets.push(...mine); }
}
series.sort((a, b) => b.date.localeCompare(a.date));
fs.writeFileSync(out, JSON.stringify({ built: new Date().toISOString().slice(0, 10), rarities, series: series.map(({ id, name }) => ({ id, name })), sets }));
fs.writeFileSync(new URL('products.json', import.meta.url), JSON.stringify(products));
console.log(`${total} Karten, ${sets.length} Sets, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
