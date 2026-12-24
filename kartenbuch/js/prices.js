// Marktwerte aus den Cardmarket-Preisen. Alle Betraege in Cent.
// Preistabelle je Karte: [normal, reverse holo, holo, 1. Edition], 0 = unbekannt.
const SLOT = { 1: 0, 2: 1, 4: 2, 8: 3 };

// Mittlerer Wert aus Trend, 7- und 30-Tage-Schnitt: einzelne Ausreisser schlagen so nicht durch
function market(guide, foil) {
  if (!guide) return 0;
  const end = foil ? '-holo' : '';
  const v = [guide[`trend${end}`], guide[`avg7${end}`], guide[`avg30${end}`]].filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return 0;
  const mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return Math.max(1, Math.round(mid * 100));
}

// kinds: [[Art, Preisdaten]] mit Art n, r, h oder f. Cardmarket fuehrt Reverse Holo als "-holo"-Preis desselben Produkts.
export function table(kinds) {
  const t = [0, 0, 0, 0];
  for (const [kind, g] of kinds) {
    const i = 'nrhf'.indexOf(kind);
    if (t[i]) continue;
    t[i] = kind === 'r' ? market(g, true) || (kinds.some(([k, o]) => k !== 'r' && o?.idProduct === g?.idProduct) ? 0 : market(g, false)) : market(g, false) || market(g, true);
  }
  return t;
}

// Welche Ausfuehrungen eines Datensatzes zaehlen: Sonderstempel und Musterfolien haben eigene Preise und bleiben aussen vor
export function kindsOf(variants) {
  const out = [];
  for (const v of variants) {
    const stamps = [].concat(v.stamp || []);
    const first = stamps.includes('1st-edition');
    if (v.foil || (stamps.length && !first) || (v.size && v.size.toLowerCase() !== 'standard')) continue;
    const kind = first ? 'f' : { normal: 'n', reverse: 'r', holo: 'h' }[v.type?.toLowerCase()];
    if (kind && !out.some((o) => o[0] === kind)) out.push([kind, v]);
  }
  return out;
}

const DAY = 86400000;
// Taeglich von .github/workflows/preise.yml erneuert
const DAILY = 'https://raw.githubusercontent.com/TorbenWittke/Portfolio/preise/prices.json';

// Passt eine Preisdatei zum Katalog? Sonst stuenden Preise bei falschen Karten.
export const fits = (file, catalog) => Array.isArray(file?.p) && file.p.length === catalog.cards.length && file.catalog === catalog.built && Date.parse(file.date) > 0;

// Neuere Tagespreise holen, sonst null
export async function daily(date, catalog) {
  if (Date.now() - Date.parse(date || 0) < 1.1 * DAY) return null;
  const r = await fetch(DAILY, { signal: AbortSignal.timeout?.(30000) });
  if (!r.ok) return null;
  const file = await r.json();
  return fits(file, catalog) && Date.parse(file.date) > Date.parse(date || 0) ? file : null;
}

const fromApi = (card) => {
  const own = kindsOf(card.variants_detailed || []).filter(([, v]) => v.pricing?.cardmarket).map(([k, v]) => [k, v.pricing.cardmarket]);
  if (own.some(([, g]) => g.idProduct)) return table(own);
  const g = card.pricing?.cardmarket;
  return g ? table([['n', g], ['r', g], ['h', g]]) : null;
};

export class Prices {
  constructor(file, live = {}) {
    this.base = file?.p || [];
    this.date = file?.date || '';
    this.live = live; // Karten-ID -> { t, at }
  }

  tableFor(card) {
    const l = this.live[card.id];
    const b = this.base[card.index];
    const known = l && l.at > Date.parse(this.date || 0) && l.t.some(Boolean);
    if (known) return l.t;
    return b || (l?.t ?? null);
  }

  // Hat genau diese Ausfuehrung einen eigenen Preis?
  exact(card, variant) { return Boolean(this.tableFor(card)?.[SLOT[variant]]); }

  // Preis einer Ausfuehrung; fehlt er, der uebliche Preis der Karte
  of(card, variant) {
    const t = this.tableFor(card);
    if (!t) return 0;
    return (variant && t[SLOT[variant]]) || t[0] || t[2] || t[1] || t[3] || 0;
  }

  // Oeffentliche Suche: Links mit idProduct verlangen bei Cardmarket eine Anmeldung
  link(card) { return `https://www.cardmarket.com/de/Pokemon/Products/Search?searchString=${encodeURIComponent(card.en)}`; }

  stale(card) { return Math.max(this.live[card.id]?.at || 0, Date.parse(this.date || 0)) < Date.now() - DAY; }

  // Laedt aktuelle Preise nach. Liefert die Zahl der aktualisierten Karten.
  async refresh(cards, limit = 120) {
    const todo = cards.filter((c) => !c.set.reprint && this.stale(c)).slice(0, limit);
    let fresh = 0; let failed = 0;
    const work = async () => {
      while (todo.length && failed < 4) {
        const card = todo.shift();
        try {
          const r = await fetch(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(card.id)}`, { signal: AbortSignal.timeout?.(12000) });
          if (!r.ok) { if (r.status !== 404) failed++; continue; }
          const t = fromApi(await r.json());
          this.live[card.id] = { t: t || [0, 0, 0, 0], at: Date.now() };
          if (t) fresh++;
        } catch { failed++; }
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    return fresh;
  }
}
