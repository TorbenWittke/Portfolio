// Kartensuche und Zuordnung von erkanntem Text zu Karten. Ohne Browser-Abhaengigkeiten.

export const fold = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const letters = (s) => fold(s).replace(/[^a-z]/g, '');
// "006" -> "6", "TG01" -> "TG1"
export const normNumber = (s) => String(s).toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');

export function buildCatalog(data) {
  const cards = [];
  const byId = new Map();
  const byNumber = new Map();
  const names = new Map();
  const sets = new Map();
  for (const s of data.sets) {
    const set = { ...s, cards: [] };
    sets.set(s.id, set);
    for (const [num, de, en, r, v] of s.cards) {
      const card = { index: cards.length, id: `${s.id}-${num}`, num, key: normNumber(num), de, en: en || de, rarity: data.rarities[r], variants: v, set };
      card.names = [...new Set([letters(card.de), letters(card.en)])].filter((n) => n.length > 1);
      card.hay = fold(`${card.de} ${card.en}`);
      set.cards.push(card);
      cards.push(card);
      byId.set(card.id, card);
      if (!byNumber.has(card.key)) byNumber.set(card.key, []);
      byNumber.get(card.key).push(card);
      for (const n of card.names) {
        if (!names.has(n)) names.set(n, []);
        names.get(n).push(card);
      }
    }
  }
  // Nachdrucke ohne eigene Bilder: Motiv kommt von einer gleichnamigen Karte der letzten Jahre
  for (const set of sets.values()) {
    if (!set.reprint) continue;
    for (const card of set.cards) {
      card.like = cards.filter((c) => c.en === card.en && c.set !== set && ['sv', 'me'].includes(c.set.serie) && c.set.date < set.date
        && Number(c.num) <= c.set.total && c.rarity !== 'Promo' && !c.set.id.startsWith('30th')).map((c) => c.index);
    }
  }
  const reprints = cards.filter((c) => c.like?.length);
  return { reprints, cards, byId, byNumber, names, sets, series: data.series, built: data.built };
}

const digits = (s) => s.replace(/[OoQ]/g, '0').replace(/[lI|!]/g, '1');

// Findet Sammlernummern wie 006/165, TG05/TG30 oder SWSH050
export function parseNumbers(text) {
  const found = [];
  const add = (prefix, num, total, padded = /^0/.test(digits(num))) => {
    const n = Number(digits(num));
    if (!Number.isFinite(n) || n === 0) return;
    const key = prefix + n;
    const t = total ? Number(digits(total)) : 0;
    if (!found.some((f) => f.key === key && f.total === t)) found.push({ key, total: t, padded });
  };
  const D = '[0-9OolI|]';
  for (const m of text.matchAll(new RegExp(`(TG|GG|SV|RC|SH|H|)(${D}{1,3})\\s?[/⁄]\\s?(?:TG|GG|SV|RC|SH|H|)(${D}{2,3})(?!\\d)`, 'g'))) add(m[1], m[2], m[3]);
  // Der Schraegstrich wird gern als 1, 7 oder I gelesen
  for (const m of text.matchAll(/(?<!\d)(\d{3})[17lI|](\d{3})(?!\d)/g)) add('', m[1], m[2]);
  for (const m of text.matchAll(/\b(SWSH|SM|XY|BW|HGSS|DP)\s?([0-9OolI|]{2,3})(?![A-Za-z0-9])/g)) add(m[1], m[2], '');
  for (const m of text.matchAll(/\b(SVP|MEP)\b[^\d\n]{0,8}(\d{3})\b/g)) found.push({ key: String(Number(m[2])), total: 0, code: m[1] });
  return found;
}

// Wie gut steckt `name` irgendwo in `text`? 1 = exakt, 0 = gar nicht
export function similarity(name, text) {
  const n = name.length;
  if (!n || !text) return 0;
  if (text.includes(name)) return 1;
  let prev = new Uint8Array(text.length + 1);
  let cur = new Uint8Array(text.length + 1);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    for (let j = 1; j <= text.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (name[i - 1] === text[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return Math.max(0, 1 - Math.min(...prev) / n);
}
// Laengere Treffer sind aussagekraeftiger: "Mewtu" schlaegt "Mew"
const weigh = (sim, len) => sim * Math.min(1, 0.8 + len * 0.025);

// Aufgedruckte Ziffernfolge ohne Schraegstrich, z. B. 006165. Seit Schwert & Schild mit fuehrenden Nullen.
function printed(card) {
  const n = card.key.replace(/\D/g, '');
  if (/^[A-Z]/.test(card.key)) return card.num.replace(/\D/g, '') + (/^(TG|GG|SV|RC)/.test(card.key) ? String(card.set.total) : '');
  const pad = card.set.date >= '2020-02' ? 3 : 0;
  return n.padStart(pad, '0') + String(card.set.total).padStart(pad, '0');
}

// Fuehrt Motiv, Name und Nummer ueber mehrere Kamerabilder zusammen, bis eine Karte eindeutig vorne liegt
export class Vote {
  constructor(catalog) {
    this.catalog = catalog;
    this.reset();
  }

  reset() {
    const n = this.catalog.cards.length;
    this.frames = 0;
    this.art = new Float32Array(n); // Motiv, 0 bis 1
    this.name = new Float32Array(n);
    this.number = new Float32Array(n);
  }

  // art: Aehnlichkeit je Karte aus look.js; nameText und numberText: roher Text der Texterkennung
  add({ art, nameText = '', numberText = '' }) {
    const { cards, names, byNumber } = this.catalog;
    this.frames++;
    if (art) for (const c of this.catalog.reprints) art[c.index] = Math.max(...c.like.map((i) => art[i]));
    const codes = new Set(numberText.toUpperCase().match(/[A-Z][A-Z0-9]{2}(?=\s?(?:DE|EN)?\b)/g) || []);
    for (let i = 0; i < cards.length; i++) {
      this.art[i] = Math.max(this.art[i] * 0.85, art ? art[i] : 0);
      this.name[i] *= 0.85;
      this.number[i] *= 0.85;
    }
    const text = letters(nameText).slice(0, 90);
    if (text.length > 2) {
      for (const [name, list] of names) {
        if (name.length < 3) continue;
        const v = weigh(similarity(name, text), name.length);
        if (v >= 0.6) for (const c of list) if (v > this.name[c.index]) this.name[c.index] = v;
      }
    }
    const hits = parseNumbers(numberText);
    const trust = hits.length ? 0.6 : 0.9; // unscharfer Vergleich zaehlt wenig, wenn eine Nummer sauber lesbar war
    for (const hit of hits) {
      for (const c of byNumber.get(hit.key) || []) {
        const prefixed = /^[A-Z]/.test(hit.key);
        const same = hit.code ? c.set.code === hit.code : prefixed || (c.set.total === hit.total && (Number(c.key) > 99 || (c.set.date >= '2020-02') === hit.padded));
        if (same) this.number[c.index] = 1;
      }
    }

    // Nur Karten mit irgendeinem Hinweis genauer ansehen
    const floor = [...this.art].sort((a, b) => b - a)[60];
    const lines = numberText.split('\n').map((l) => digits(l).replace(/[^0-9]/g, '')).filter((l) => l.length > 2);
    const ranked = [];
    for (let i = 0; i < cards.length; i++) {
      if (!(this.name[i] || this.number[i] || (this.art[i] > floor && this.art[i] > 0.4))) continue;
      const card = cards[i];
      const p = printed(card);
      if (p.length > 3) for (const l of lines) { const v = similarity(p, l); if (v >= 0.8 && v * trust > this.number[i]) this.number[i] = v * trust; }
      // Aufgedruckter Set-Code wie M26 oder OBF, falls die Nummer nicht lesbar war
      if (!hits.length && card.set.date >= '2023' && codes.has(card.set.code) && this.number[i] < 0.75) this.number[i] = 0.75;
      ranked.push({ card, art: this.art[i], name: this.name[i], number: this.number[i], score: 2 * this.art[i] + 0.7 * this.name[i] + 0.7 * this.number[i] });
    }
    ranked.sort((a, b) => b.score - a.score || b.card.set.date.localeCompare(a.card.set.date));
    const [first, second] = ranked;
    const lead = first ? first.score - (second?.score || 0) : 0;
    const hints = first ? (first.art >= 0.7) + (first.name >= 0.65) + (first.number >= 0.7) : 0;
    // certain: zwei unabhaengige Hinweise und deutlicher Abstand
    const certain = hints >= 2 && lead >= 0.3;
    const sure = certain || (this.frames >= 3 && hints >= 2 && lead >= 0.18) 
      || (this.frames >= 3 && first?.art >= 0.72 && lead >= 0.25);
    // Passt das Motiv deutlich besser zu einer anderen Karte, lieber nachfragen
    let bestArt = 0;
    for (const v of this.art) if (v > bestArt) bestArt = v;
    const clash = first && bestArt > 0.6 && bestArt - first.art > 0.08;
    return { ranked: ranked.slice(0, 6), match: sure && !clash ? first.card : null, certain: certain && !clash };
  }
}

export function search(catalog, query, limit = 90, only = () => true) {
  const q = query.trim();
  if (!q) return [];
  const pair = q.match(/^([a-z]*\d+)\s*\/\s*[a-z]*(\d+)$/i);
  const out = [];
  if (pair) {
    const total = Number(pair[2]);
    return (catalog.byNumber.get(normNumber(pair[1])) || []).filter((c) => c.set.total === total && only(c)).slice(0, limit);
  }
  const words = fold(q).split(/\s+/);
  for (const card of catalog.cards) {
    let rank = 0;
    const ok = words.every((w) => {
      if (/\d/.test(w) && normNumber(w) === card.key) return true;
      if (card.hay.startsWith(w)) { rank += 2; return true; }
      if (card.hay.includes(w)) { rank += 1; return true; }
      return fold(card.set.name).includes(w) || fold(card.set.code) === w;
    });
    if (ok && only(card)) out.push([rank, card]);
  }
  return out.sort((a, b) => b[0] - a[0] || b[1].set.date.localeCompare(a[1].set.date)).slice(0, limit).map((x) => x[1]);
}
