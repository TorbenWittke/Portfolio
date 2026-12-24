// Baut data/prices.json aus der taeglichen Preisliste von Cardmarket.
//
//   curl -o /tmp/price_guide.json https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json
//   node tools/build-prices.mjs /tmp/price_guide.json [Zieldatei]
import fs from 'node:fs';
import { table } from '../js/prices.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const guide = read(process.argv[2]);
if (guide.version !== 1) throw new Error(`Unbekanntes Format: ${guide.version}`);
const byId = new Map(guide.priceGuides.map((g) => [g.idProduct, g]));
const products = read(new URL('tools/products.json', root));
const catalog = read(new URL('data/cards.json', root));
const p = [];
let known = 0;
for (const set of catalog.sets) for (const [num] of set.cards) {
  const kinds = products[`${set.id}-${num}`] || [];
  const t = table(kinds.map(([k, id]) => [k, byId.get(id)]));
  if (t.some(Boolean)) known++;
  while (t.length && !t.at(-1)) t.pop();
  p.push(t.length ? t : 0);
}
// Lieber die alten Preise behalten als eine halbleere Liste ausliefern
if (known < p.length * 0.85) throw new Error(`Nur ${known} von ${p.length} Karten haben einen Preis`);
// catalog: Die Preise stehen in der Reihenfolge genau dieses Katalogs
fs.writeFileSync(process.argv[3] || new URL('data/prices.json', root), JSON.stringify({ date: new Date(guide.createdAt).toISOString(), catalog: catalog.built, p }));
console.log(`${known} von ${p.length} Karten mit Preis, Stand ${guide.createdAt}`);
