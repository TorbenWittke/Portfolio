// KURZSCHLUSS – Werte und Texte
var KS = globalThis.KS = {};
KS.SUITS = [
  { n: 'Blitz', c: [.16, .82, 1], h: '#4fe0ff' }, { n: 'Plasma', c: [1, .13, .46], h: '#ff4f92' },
  { n: 'Säure', c: [.58, 1, .12], h: '#b4ff45' }, { n: 'Kern', c: [1, .58, .08], h: '#ffb13d' }
];
KS.RANK = r => r < 11 ? String(r) : { 11: 'B', 12: 'D', 13: 'K', 14: 'A' }[r];
KS.RANKNAME = r => r < 11 ? String(r) : { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' }[r];
KS.HANDS = {
  fuenf: { n: 'Fünfling', l: 110, v: 11, dl: 36, dv: 4, d: 'Fünf gleiche Werte' },
  strfl: { n: 'Straßenflush', l: 95, v: 9, dl: 38, dv: 4, d: 'Straße in einer Farbe' },
  vier: { n: 'Vierling', l: 65, v: 7, dl: 30, dv: 3, d: 'Vier gleiche Werte' },
  haus: { n: 'Volles Haus', l: 44, v: 4, dl: 26, dv: 2.5, d: 'Drilling und Paar' },
  flush: { n: 'Flush', l: 38, v: 4, dl: 20, dv: 2, d: 'Fünf Karten einer Farbe' },
  str: { n: 'Straße', l: 34, v: 4, dl: 28, dv: 2.5, d: 'Fünf Werte in Folge' },
  drei: { n: 'Drilling', l: 28, v: 3, dl: 20, dv: 2, d: 'Drei gleiche Werte' },
  zwei: { n: 'Zwei Paare', l: 22, v: 2, dl: 18, dv: 1.5, d: 'Zweimal zwei gleiche Werte' },
  paar: { n: 'Paar', l: 12, v: 2, dl: 15, dv: 1.5, d: 'Zwei gleiche Werte' },
  hoch: { n: 'Höchste Karte', l: 6, v: 1, dl: 12, dv: 1, d: 'Nur die höchste Karte zählt' }
};
KS.COATS = {
  chrom: { n: 'Chrom', d: '+40 Ladung', k: 1, h: '#dfe9f5' }, neon: { n: 'Neon', d: '+5 Spannung', k: 2, h: '#66f0ff' },
  magma: { n: 'Magma', d: '×1,4 Spannung', k: 3, h: '#ff7a33' }, holo: { n: 'Holo', d: 'zählt doppelt', k: 4, h: '#c79bff' }, gold: { n: 'Gold', d: '+2 Credits', k: 5, h: '#ffd06a' }
};
const has = (c, f) => c.cards.filter(f).length, pic = x => x.r > 10 && x.r < 14;
// L = Ladung, V = Spannung, X = Spannung mal. c = [Hauptfarbe, Zweitfarbe], a = Zeichnung
KS.MODS = {
  zuender: { n: 'Zünder', r: 1, p: 4, d: '+7 Spannung.', c: ['#ff5a2a', '#ffd27a'], a: 'bolt', hand: c => c.V(7) },
  dynamo: { n: 'Dynamo', r: 1, p: 5, d: '+6 Spannung je Zündung, die in dieser Runde schon gefallen ist.', c: ['#ffa62a', '#fff0b0'], a: 'dynamo', hand: c => c.D.turn && c.V(6 * c.D.turn) },
  ableiter: { n: 'Blitzableiter', r: 1, p: 5, d: 'Gewertete Blitz-Karten geben je +3 Spannung.', c: ['#2ad4ff', '#e8fbff'], a: 'rod', card: (c, x) => x.s === 0 && c.V(3) },
  brenner: { n: 'Plasmabrenner', r: 1, p: 5, d: 'Gewertete Plasma-Karten geben je +24 Ladung.', c: ['#ff2a78', '#ffc4da'], a: 'torch', card: (c, x) => x.s === 1 && c.L(24) },
  bad: { n: 'Säurebad', r: 1, p: 5, d: 'Säure-Karten, die auf der Hand bleiben, geben je +4 Spannung.', c: ['#9cff1f', '#efffc8'], a: 'flask', held: (c, x) => x.s === 2 && c.V(4) },
  spalter: { n: 'Kernspalter', r: 2, p: 7, d: 'Gewertete Kern-Karten: je ×1,18 Spannung.', c: ['#ff9a16', '#fff1c9'], a: 'atom', card: (c, x) => x.s === 3 && c.X(1.18) },
  zwilling: { n: 'Zwillingsspule', r: 1, p: 5, d: '+12 Spannung, wenn die Hand ein Paar enthält.', c: ['#ff7ad0', '#8ef0ff'], a: 'coils', hand: c => c.pair && c.V(12) },
  band: { n: 'Förderband', r: 1, p: 5, d: 'Straßen: +80 Ladung und +10 Spannung.', c: ['#7fd0ff', '#ffb04a'], a: 'belt', hand: c => { if (/^str/.test(c.type)) { c.L(80); c.V(10); } } },
  presse: { n: 'Hydraulikpresse', r: 1, p: 5, d: '+15 Spannung bei höchstens drei gespielten Karten.', c: ['#c9d6e8', '#ff6a3a'], a: 'press', hand: c => c.all.length <= 3 && c.V(15) },
  klein: { n: 'Kleinteilelager', r: 1, p: 5, d: 'Gewertete Karten bis 6 geben je +4 Spannung.', c: ['#8affc9', '#f4fff9'], a: 'bits', card: (c, x) => x.r <= 6 && c.V(4) },
  thron: { n: 'Thronsaal', r: 1, p: 5, d: 'Gewertete Bildkarten geben je +25 Ladung.', c: ['#c58bff', '#ffd98a'], a: 'crown', card: (c, x) => pic(x) && c.L(25) },
  schrott: { n: 'Schrottwert', r: 1, p: 4, d: 'Gespielte Karten, die nicht zählen, geben je +35 Ladung.', c: ['#b58a5a', '#ffd7a0'], a: 'scrap', hand: c => { const n = c.all.length - c.cards.length; n && c.L(35 * n); } },
  praege: { n: 'Münzpresse', r: 1, p: 4, d: '+3 Credits nach jeder Runde.', c: ['#ffcf4a', '#fff4c9'], a: 'coin', end: S => { S.cr += 3; return 3; } },
  recycler: { n: 'Recycler', r: 1, p: 5, d: 'Wächst um +5 Ladung je getauschter Karte.', v: 'Ladung', c: ['#4affa0', '#d6ffe9'], a: 'cycle', hand: (c, m) => m.v && c.L(m.v), swap: (S, m, n) => { m.v += 5 * n; } },
  rest: { n: 'Reststrom', r: 1, p: 5, d: '+1 Spannung je 3 Karten im Stapel.', c: ['#5a9bff', '#d9e8ff'], a: 'stack', hand: c => { const n = Math.floor(c.D.draw.length / 3); n && c.V(n); } },
  funke: { n: 'Letzter Funke', r: 2, p: 7, d: 'Die letzte Zündung der Runde: ×3 Spannung.', c: ['#ff3a2a', '#ffe0a0'], a: 'fuse', hand: c => c.D.shots === 1 && c.X(3) },
  start: { n: 'Kaltstart', r: 2, p: 7, d: 'Die erste Zündung der Runde: ×2,2 Spannung.', c: ['#8fe6ff', '#ffffff'], a: 'frost', hand: c => c.D.turn === 0 && c.X(2.2) },
  takt: { n: 'Taktgeber', r: 2, p: 7, d: 'Jede dritte Zündung: ×3 Spannung.', v: 'Takt', c: ['#ffe14a', '#ff5a8a'], a: 'clock', hand: (c, m) => m.v % 3 === 2 && c.X(3), after: (c, m) => { m.v = (m.v + 1) % 3; } },
  wandler: { n: 'Wandler', r: 2, p: 6, d: 'Wächst um +3 Spannung, wenn du eine andere Handart zündest als zuletzt.', v: 'Spannung', c: ['#a06bff', '#6affe6'], a: 'prism', hand: (c, m) => m.v && c.V(m.v), after: (c, m) => { if (c.S.last && c.S.last !== c.type) m.v += 3; } },
  mono: { n: 'Monolith', r: 2, p: 7, d: 'Wächst um ×0,2, solange du dieselbe Handart zündest. Ein Wechsel setzt ihn zurück.', v: '×', c: ['#dfe6f2', '#ff2f5e'], a: 'mono', hand: (c, m) => m.v && c.X(1 + m.v), after: (c, m) => { m.v = c.S.last === c.type ? Math.round((m.v + .2) * 10) / 10 : 0; } },
  spiegel: { n: 'Spiegelkammer', r: 2, p: 6, d: 'Die erste gewertete Karte zählt zwei weitere Male.', c: ['#c9f4ff', '#ff9af0'], a: 'mirror', again: (c, x, i) => i === 0 ? 2 : 0 },
  plan: { n: 'Blaupause', r: 2, p: 6, d: '+5 Spannung je Stufe der gezündeten Handart.', c: ['#3f8cff', '#e4f0ff'], a: 'plan', hand: c => c.V(5 * c.S.lv[c.type]) },
  rein: { n: 'Reinraum', r: 2, p: 6, d: '×0,08 Spannung zusätzlich je Karte, die deinem Deck auf 52 fehlt.', c: ['#eafcff', '#4affd0'], a: 'filter', hand: c => { const n = 52 - c.S.deck.length; n > 0 && c.X(1 + .08 * n); } },
  lack: { n: 'Lackiererei', r: 2, p: 6, d: 'Gewertete Karten mit Beschichtung: je ×1,25 Spannung.', c: ['#ff8af0', '#8affea'], a: 'spray', card: (c, x) => x.g && c.X(1.25) },
  ader: { n: 'Goldader', r: 2, p: 6, d: '+1 Spannung je Credit, höchstens +40.', c: ['#ffc12e', '#fff6d6'], a: 'vein', hand: c => { const n = Math.min(40, c.S.cr); n > 0 && c.V(n); } },
  vier: { n: 'Vierphasennetz', r: 2, p: 7, d: '×2,8 Spannung, wenn alle vier Farben gespielt werden.', c: ['#4ae0ff', '#ff4a9a'], a: 'quad', hand: c => new Set(c.all.map(x => x.s)).size === 4 && c.X(2.8) },
  nacht: { n: 'Nachtschicht', r: 2, p: 7, d: 'Bildkarten, die auf der Hand bleiben: je ×1,25 Spannung.', c: ['#6a5aff', '#ffe08a'], a: 'moon', held: (c, x) => pic(x) && c.X(1.25) },
  puffer: { n: 'Pufferbank', r: 2, p: 6, d: '+2 Spannung je Einheit im Kondensator.', c: ['#2affc0', '#ffffff'], a: 'bank', hand: c => c.S.cap && c.V(2 * c.S.cap) },
  fusion: { n: 'Fusionskern', r: 3, p: 10, d: '×1,3 Spannung für jedes andere Modul.', c: ['#ff4a1a', '#fff3b0'], a: 'fusion', hand: c => { for (let i = 1; i < c.S.mods.length; i++) c.X(1.3); } },
  schlange: { n: 'Rückkopplung', r: 3, p: 10, d: 'Kopiert das Modul direkt davor.', c: ['#3affb0', '#ff3ad0'], a: 'loop' },
  loch: { n: 'Ereignishorizont', r: 3, p: 10, d: 'Flush und Straßenflush: ×4 Spannung.', c: ['#ff7a2a', '#7a4aff'], a: 'hole', hand: c => /fl/.test(c.type) && c.X(4) },
  anti: { n: 'Antimaterie', r: 3, p: 10, d: '×1,5 Spannung, dazu ×0,4 je zerstörtem Hauptreaktor.', c: ['#ffffff', '#b04aff'], a: 'anti', hand: c => c.X(1.5 + .4 * c.S.bosses) },
  parasit: { n: 'Parasit', r: 3, p: 9, d: 'Frisst nach jeder Runde deine niedrigste Karte und wächst um ×0,2.', v: '×', c: ['#ff1f3f', '#c8ff4a'], a: 'para', hand: (c, m) => m.v && c.X(1 + m.v), end: (S, m) => { if (S.deck.length > 20) { const x = S.deck.reduce((a, b) => b.r < a.r ? b : a); S.deck.splice(S.deck.indexOf(x), 1); m.v = Math.round((m.v + .2) * 10) / 10; } } }
};
KS.CHIPS = {
  chrom: { n: 'Chrombad', d: 'Beschichtet bis zu 2 Handkarten mit Chrom: +40 Ladung.', t: 2, g: 'chrom', c: ['#dfe9f5', '#8fb4dd'] }, neon: { n: 'Neonröhre', d: 'Beschichtet bis zu 2 Handkarten mit Neon: +5 Spannung.', t: 2, g: 'neon', c: ['#40e8ff', '#ffffff'] },
  magma: { n: 'Magmakern', d: 'Beschichtet 1 Handkarte mit Magma: ×1,4 Spannung.', t: 1, g: 'magma', c: ['#ff5a1f', '#ffd070'] }, holo: { n: 'Hologramm', d: 'Beschichtet 1 Handkarte mit Holo: zählt doppelt.', t: 1, g: 'holo', c: ['#c07aff', '#7affea'] },
  gold: { n: 'Goldbad', d: 'Beschichtet bis zu 2 Handkarten mit Gold: +2 Credits.', t: 2, g: 'gold', c: ['#ffc83a', '#fff3c0'] }, pol: { n: 'Umpoler', d: 'Bis zu 4 Handkarten nehmen die Farbe der zuerst gewählten an.', t: 4, c: ['#ff4a9a', '#4ae0ff'] },
  klon: { n: 'Klonkammer', d: 'Kopiert 1 Handkarte dauerhaft auf deine Hand.', t: 1, c: ['#7affb0', '#ffffff'] }, schred: { n: 'Schredder', d: 'Vernichtet bis zu 2 Handkarten für immer.', t: 2, c: ['#ff3a3a', '#ffc0a0'] },
  hub: { n: 'Hubmagnet', d: 'Erhöht bis zu 3 Handkarten um einen Wert.', t: 3, c: ['#ffe04a', '#ff7a3a'] }, akku: { n: 'Akkupack', d: 'Lädt den Kondensator sofort voll auf.', t: 0, c: ['#2affc0', '#eafff8'] }
};
KS.UPS = {
  schuss: { n: 'Zweite Zündkerze', d: '+1 Zündung pro Runde.', p: 12, a: 'bolt' }, tausch: { n: 'Schnellwechsler', d: '+1 Tausch pro Runde.', p: 8, a: 'cycle' },
  hand: { n: 'Breiter Einschub', d: '+1 Handkarte.', p: 11, a: 'stack' }, slot: { n: 'Zusatzrack', d: '+1 Platz für Module.', p: 14, a: 'quad' },
  kap: { n: 'Kurze Leitung', d: 'Der Kondensator ist schon mit 15 Einheiten voll.', p: 9, a: 'bank' }, rabatt: { n: 'Hehlerkontakt', d: 'Alles auf dem Schwarzmarkt kostet 20 % weniger.', p: 9, a: 'coin' },
  tasche: { n: 'Bleikoffer', d: '+1 Platz für Chips.', p: 6, a: 'press' }
};
KS.RULES = {
  drossel: { n: 'Drossel', d: 'Eine Zündung weniger.' }, isol: { n: 'Isolator', d: 'Karten der Farbe {s} werden nicht gewertet.' }, dunkel: { n: 'Blackout', d: 'Nach einem Tausch gezogene Karten sind verdeckt.' },
  zensur: { n: 'Zensur', d: 'Bildkarten werden nicht gewertet.' }, sperre: { n: 'Wiederholsperre', d: 'Jede Handart zündet nur einmal pro Runde.' }, sabot: { n: 'Sabotage', d: 'Bei jeder Zündung fällt ein anderes Modul aus.' },
  schmal: { n: 'Vollast', d: 'Mit weniger als fünf Karten triffst du nur halb.' }, drift: { n: 'Kernschmelze', d: 'Nach jeder Zündung wächst das Ziel um 12 %.' }
};
// a/b = Lichtfarben von Kern und Halle
KS.SECT = [
  { n: 'Hafenkraftwerk', b: [.1, .75, 1], a: [.05, .28, .9], hp: 240, boss: 'Alter Leviathan', rule: 'drossel' },
  { n: 'Neonviertel', b: [1, .16, .62], a: [.4, .06, .95], hp: 700, boss: 'Madame Volt', rule: 'isol' },
  { n: 'Raffinerie', b: [.62, 1, .1], a: [.02, .5, .36], hp: 2100, boss: 'Der Destillateur', rule: 'dunkel' },
  { n: 'Stahlwerk', b: [1, .42, .06], a: [.8, .05, .04], hp: 5600, boss: 'Hammer Neun', rule: 'zensur' },
  { n: 'Bankenturm', b: [1, .76, .24], a: [.12, .3, .75], hp: 14000, boss: 'Das Konsortium', rule: 'sperre' },
  { n: 'Eislabor', b: [.72, .93, 1], a: [.3, .3, 1], hp: 34000, boss: 'Subjekt Null', rule: 'sabot' },
  { n: 'Sperrzone', b: [1, .1, .1], a: [.35, .02, .12], hp: 82000, boss: 'Die Aufsicht', rule: 'schmal' },
  { n: 'Der Kern', b: [1, .95, .9], a: [.65, .1, 1], hp: 190000, boss: 'Singularität', rule: 'drift' }
];
KS.STAGE = ['Relais', 'Transformator', 'Hauptreaktor'];
KS.DECKS = {
  serie: { n: 'Serienmodell', d: '52 Karten, 4 Zündungen, 3 Tausche. Ohne Besonderheiten.' }, zwei: { n: 'Zweiphasen', d: 'Nur Blitz und Plasma, jede Karte doppelt. Dafür eine Zündung weniger.', two: 1, shots: 3 },
  kurz: { n: 'Überbrückt', d: 'Der Kondensator füllt sich mit 12 Einheiten. Dafür eine Handkarte weniger.', cap: 12, hand: 7 }, schwarz: { n: 'Schwarzbau', d: 'Startet mit zwei Modulen, aber ohne Credits. Ziele sind 15 % höher.', mods: 2, cr: 0, hp: 1.15 }
};
KS.DIFF = ['Normal', 'Hart: Ziele 30 % höher', 'Irrsinn: Ziele 75 % höher'];
