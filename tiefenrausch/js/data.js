// Tiefenrausch – Spieldaten (Handarten, Begleiter, Gegner, Zonen, Gegenstände)
var TR = globalThis.TR = {};

TR.SUITS = [
  { n: 'Koralle', c: '#d93a2b' }, { n: 'Perle', c: '#a86f00' },
  { n: 'Tang', c: '#1b7f45' }, { n: 'Tinte', c: '#4a39ad' }
];
TR.RANK = r => r < 11 ? String(r) : { 11: 'M', 12: 'L', 13: 'K', 14: 'A' }[r];
TR.RANKNAME = r => r < 11 ? String(r) : { 11: 'Matrose', 12: 'Lotsin', 13: 'Kapitän', 14: 'Ass' }[r];

// Reihenfolge = Vorrang bei der Erkennung. k/s = Grundwerte, dk/ds = Zuwachs je Stufe
TR.HANDS = {
  fuenfling: { n: 'Fünfling', k: 100, s: 9, dk: 34, ds: 3, d: 'Fünf gleiche Werte' },
  strschwarm: { n: 'Straßenschwarm', k: 90, s: 8, dk: 34, ds: 3, d: 'Straße in einer Farbe' },
  vierling: { n: 'Vierling', k: 60, s: 6, dk: 26, ds: 2, d: 'Vier gleiche Werte' },
  full: { n: 'Volles Haus', k: 45, s: 4, dk: 22, ds: 2, d: 'Drilling und Paar' },
  schwarm: { n: 'Schwarm', k: 40, s: 4, dk: 18, ds: 2, d: 'Fünf Karten einer Farbe' },
  strasse: { n: 'Straße', k: 38, s: 4, dk: 22, ds: 2, d: 'Fünf Werte in Folge' },
  flut: { n: 'Flut', k: 26, s: 3, dk: 18, ds: 2, d: 'Fünf Karten ab 10 aufwärts' },
  ebbe: { n: 'Ebbe', k: 48, s: 3, dk: 24, ds: 2, d: 'Fünf Karten von 2 bis 6' },
  drilling: { n: 'Drilling', k: 30, s: 3, dk: 18, ds: 2, d: 'Drei gleiche Werte' },
  zweipaar: { n: 'Zwei Paare', k: 24, s: 2, dk: 17, ds: 1.5, d: 'Zweimal zwei gleiche Werte' },
  paar: { n: 'Paar', k: 14, s: 2, dk: 14, ds: 1.5, d: 'Zwei gleiche Werte' },
  hoch: { n: 'Einzelkarte', k: 8, s: 1, dk: 11, ds: 1, d: 'Nur die höchste Karte zählt' }
};

TR.MARKS = {
  glut: { n: 'Glut', d: '+30 Kraft beim Werten', c: '#ff6b2c' },
  strudel: { n: 'Strudel', d: '+4 Sog beim Werten', c: '#1597c9' },
  perlmutt: { n: 'Perlmutt', d: '+1 Perle beim Werten', c: '#e79bc4' },
  echo: { n: 'Echo', d: 'Wird zweimal gewertet', c: '#8a63e6' },
  anker: { n: 'Anker', d: '×1,25 Sog, solange sie auf der Hand bleibt', c: '#53707c' }
};

const has = (c, f) => c.cards.filter(f).length;
const big = ['full', 'vierling', 'fuenfling'];
// {n} wächst mit den Sternen des Begleiters, {xn} ist ein Faktor. a = Zeichnung
TR.CREW = {
  putzer: { n: 'Putzerfisch', r: 1, p: 4, d: 'Die erste gewertete Karte gibt noch {2}-mal ihren Wert als Kraft.', a: ['fish', '#28b5d9', '#ffe14d'], hand: (c) => c.k(2 * c.val(c.cards[0])) },
  seepferd: { n: 'Seepferdchen', r: 1, p: 5, d: '+{5} Sog, wenn genau zwei Farben gespielt werden.', a: ['seahorse', '#ff9f43', '#ffe0a3'], hand: c => new Set(c.all.map(x => x.s)).size === 2 && c.s(5) },
  einsiedler: { n: 'Einsiedlerkrebs', r: 1, p: 4, d: '+{5} Sog, solange höchstens drei Begleiter an Bord sind.', a: ['hermit', '#ff7657', '#e9c08a'], hand: c => c.S.crew.length <= 3 && c.s(5) },
  anemone: { n: 'Anemonenfisch', r: 1, p: 5, d: 'Gewertete Karten bis 6 geben je +{2} Sog.', a: ['fish', '#c2417c', '#ffd84d', 1], card: (c, x) => x.r <= 6 && c.s(2) },
  kugel: { n: 'Kugelfisch', r: 1, p: 5, d: '+{7} Kraft je Luft, die in diesem Duell verbraucht wurde.', a: ['puffer', '#ffd23f', '#fff3c4'], hand: c => c.D.used && c.k(7 * c.D.used) },
  stern: { n: 'Seestern', r: 1, p: 4, d: 'Bei fünf gespielten Karten +{25} Kraft und +{2} Sog.', a: ['star', '#ff5d7a', '#ffc2cf'], hand: c => { if (c.all.length === 5) { c.k(25); c.s(2); } } },
  sardinen: { n: 'Sardinenschwarm', r: 1, p: 5, d: 'Jede gewertete Karte mit einem Zwilling in der Hand gibt +{14} Kraft.', a: ['swarm', '#9fc6d8', '#e9f6fb'], card: (c, x) => has(c, y => y.r === x.r) > 1 && c.k(14) },
  strandkrabbe: { n: 'Strandkrabbe', r: 1, p: 5, d: '+{3} Sog je direktem Nachbarn in der Crew.', a: ['crab', '#f0533d', '#ffb09f'], hand: (c, m) => { const i = c.S.crew.indexOf(m), n = (i > 0) + (i < c.S.crew.length - 1); n && c.s(3 * n); } },
  auster: { n: 'Auster', r: 1, p: 4, d: 'Nach jedem Duell +{3} Perlen.', a: ['shell', '#a79bd0', '#ffffff'], duelEnd: (S, m, l) => { S.pearls += Math.round(3 * l); } },
  polyp: { n: 'Korallenpolyp', r: 1, p: 5, d: 'Gewertete Korallen geben je +{12} Kraft.', a: ['anemone', '#e8402f', '#ffb199'], card: (c, x) => x.s === 0 && c.k(12) },
  perlboot: { n: 'Perlentaucherin', r: 1, p: 5, d: 'Gewertete Perlen geben je +{2} Sog.', a: ['dolphin', '#e8b84a', '#fff4d1'], card: (c, x) => x.s === 1 && c.s(2) },
  tangschnecke: { n: 'Tangschnecke', r: 1, p: 5, d: 'Tang, der auf der Hand bleibt, gibt je +{2} Sog.', a: ['snail', '#2f9e5b', '#bfe8a5'], held: (c, x) => x.s === 2 && c.s(2) },
  sepia: { n: 'Sepia', r: 2, p: 7, d: 'Ab drei gewerteten Tinten ×{x1.7} Sog.', a: ['octo', '#6a55d6', '#cfc6ff'], hand: c => has(c, x => x.s === 3) >= 3 && c.x(1.7) },
  nautilus: { n: 'Nautilus', r: 2, p: 7, d: 'Wächst um +{1} Sog, wenn du eine andere Handart spielst als zuletzt.', v: 'Sog', a: ['snail', '#e2733d', '#fff0dc'], hand: (c, m) => m.v && c.s(m.v), after: (c, m) => { if (c.D.last && c.D.last !== c.type) m.v++; } },
  aal: { n: 'Zitteraal', r: 2, p: 7, d: 'Jeder dritte Spielzug ×{x2.5} Sog.', v: 'Züge', a: ['eel', '#e5d02d', '#5f6b1f'], hand: (c, m) => m.v % 3 === 2 && c.x(2.5), after: (c, m) => { m.v = (m.v + 1) % 3; } },
  angler: { n: 'Laternenangler', r: 2, p: 7, d: 'Der erste Spielzug jedes Duells ×{x1.9} Sog.', a: ['angler', '#4a5f8c', '#ffe25e'], hand: c => c.D.turn === 0 && c.x(1.9) },
  schildkroete: { n: 'Uralte Schildkröte', r: 2, p: 6, d: 'Mit höchstens 4 Luft im Tank ×{x2} Sog.', a: ['turtle', '#4c9a5f', '#c9b458'], hand: c => c.D.air <= 4 && c.x(2) },
  rochen: { n: 'Adlerrochen', r: 1, p: 5, d: 'Straßen aller Art geben +{50} Kraft und +{4} Sog.', a: ['ray', '#3f7fbf', '#dcecff'], hand: c => { if (/^str/.test(c.type)) { c.k(50); c.s(4); } } },
  hummer: { n: 'Hofhummer', r: 2, p: 6, d: 'Matrosen, Lotsinnen und Kapitäne geben je +{3} Sog.', a: ['shrimp', '#c7362b', '#ff9d85'], card: (c, x) => x.r > 10 && x.r < 14 && c.s(3) },
  igel: { n: 'Seeigel', r: 1, p: 5, d: '×{x1.5} Sog, wenn nur Zahlenkarten gespielt werden.', a: ['urchin', '#5b3d8c', '#b48be8'], hand: c => c.all.every(x => x.r < 11) && c.x(1.5) },
  qualle: { n: 'Ohrenqualle', r: 1, p: 5, d: 'Jede getauschte Karte gibt dem nächsten Zug +{7} Kraft.', v: 'Karten', a: ['jelly', '#f28fc0', '#ffe1f0'], hand: (c, m) => m.v && c.k(7 * m.v), swap: (S, m, n) => { m.v += n; }, after: (c, m) => { m.v = 0; } },
  delfin: { n: 'Delfin', r: 1, p: 5, d: 'Der erste Tausch pro Duell ist gratis. +{12} Kraft.', a: ['dolphin', '#5a9bd4', '#e6f3ff'], hand: c => c.k(12) },
  blauwal: { n: 'Blauwal', r: 2, p: 6, d: '+{1} Sog je vier Karten im Nachziehstapel.', a: ['whale', '#3a6fb0', '#d4e6fa'], hand: c => { const n = Math.floor(c.D.draw.length / 4); n && c.s(n); } },
  hai: { n: 'Riffhai', r: 2, p: 7, d: '×{x1.7} Sog gegen Gegner unter halber Lebenskraft.', a: ['shark', '#7d93a3', '#eef4f7'], hand: c => c.D.hp < c.D.max / 2 && c.x(1.7) },
  barrakuda: { n: 'Barrakuda', r: 1, p: 5, d: '+{70} Kraft gegen unverletzte Gegner.', a: ['eel', '#8fb5c4', '#ff6b57'], hand: c => c.D.hp === c.D.max && c.k(70) },
  krake: { n: 'Taschenkrake', r: 2, p: 6, d: '×{x1.8} Sog bei höchstens drei gespielten Karten.', a: ['octo', '#ff7f50', '#ffd2c2'], hand: c => c.all.length <= 3 && c.x(1.8) },
  schlange: { n: 'Seeschlange', r: 2, p: 7, d: 'Wächst um +{2} Sog je Duell, das du mit mindestens 4 Luft beendest.', v: 'Sog', a: ['serpent', '#24a39a', '#ffd84d'], hand: (c, m) => m.v && c.s(m.v), duelEnd: (S, m) => { if (S.duel.air >= 4) m.v += 2; } },
  laterne: { n: 'Laternenfisch', r: 1, p: 5, d: 'Jedes Paar, das auf der Hand bleibt, gibt +{5} Sog.', a: ['fish', '#3d4f91', '#7dffea'], hand: c => { const m = {}; c.held.forEach(x => m[x.r] = (m[x.r] || 0) + 1); const n = Object.values(m).reduce((a, b) => a + (b >> 1), 0); n && c.s(5 * n); } },
  mondfisch: { n: 'Mondfisch', r: 1, p: 4, d: 'Gespielte Karten, die nicht zählen, geben je +{18} Kraft.', a: ['puffer', '#b9c6d2', '#f4f8fb'], hand: c => { const n = c.all.length - c.cards.length; n && c.k(18 * n); } },
  seekuh: { n: 'Seekuh', r: 2, p: 6, d: '+1 Luft pro Stern zu Beginn jedes Duells.', a: ['whale', '#a18f83', '#e6dbd2'], air: m => m.l },
  knallkrebs: { n: 'Knallkrebs', r: 1, p: 5, d: 'Durchschlägt Panzer. +{30} Kraft.', a: ['shrimp', '#f2a33a', '#fff0c9'], hand: c => c.k(30) },
  axolotl: { n: 'Axolotl', r: 2, p: 6, d: 'Geht dir die Luft aus, opfert er sich für 4 Luft.', a: ['axo', '#ffb3cb', '#e0487b'] },
  vampir: { n: 'Vampirtintenfisch', r: 2, p: 6, d: 'Je gefrorene oder verdeckte Handkarte ×{x1.4} Sog.', a: ['jelly', '#8c1f3f', '#ff8296'], held: (c, x) => (c.D.ice[x.id] || c.D.ink[x.id]) && c.x(1.4) },
  assel: { n: 'Riesenassel', r: 2, p: 6, d: 'Gewertete Karten mit Gravur geben je +{5} Sog.', a: ['isopod', '#b9a7c9', '#6e5a80'], card: (c, x) => x.g && c.s(5) },
  pottwal: { n: 'Pottwal', r: 3, p: 9, d: 'Volles Haus, Vierling und Fünfling ×{x2.2} Sog.', a: ['whale', '#55606e', '#c3ccd6'], hand: c => big.includes(c.type) && c.x(2.2) },
  gezeiten: { n: 'Gezeitenwels', r: 2, p: 6, d: 'Ebbe und Flut ×{x2.2} Sog.', a: ['fish', '#177e89', '#f6d186'], hand: c => /ebbe|flut/.test(c.type) && c.x(2.2) },
  drachen: { n: 'Drachenfisch', r: 3, p: 9, d: '×{x1.3} Sog für jede Farbe unter den gewerteten Karten.', a: ['angler', '#9c2f6b', '#6dffce'], hand: c => new Set(c.cards.map(x => x.s)).forEach(() => c.x(1.3)) },
  leviathan: { n: 'Leviathanküken', r: 3, p: 10, d: '×{x1.3} Sog, dazu ×0,15 für jeden besiegten Wächter.', a: ['serpent', '#d8412f', '#ffd9a0'], hand: c => c.x(1.3 + .15 * c.S.bosses) },
  quasten: { n: 'Quastenflosser', r: 2, p: 7, d: '+{3} Sog je Stufe der gespielten Handart.', a: ['fish', '#5a6f9c', '#d6a94e'], hand: c => c.s(3 * c.S.lv[c.type]) },
  geisterhai: { n: 'Geisterhai', r: 2, p: 6, d: 'Nach jedem Duell verlässt deine niedrigste Karte das Deck. +{4} Sog.', a: ['shark', '#c9d6e8', '#8b9fc0'], hand: c => c.s(4), duelEnd: S => { if (S.deck.length > 24) { const x = S.deck.reduce((a, b) => b.r < a.r ? b : a); S.deck.splice(S.deck.indexOf(x), 1); } } },
  garnele: { n: 'Putzergarnele', r: 2, p: 6, d: 'Die erste gewertete Karte steigt nach dem Zug dauerhaft um einen Wert.', a: ['shrimp', '#ff5f9e', '#ffffff'], after: c => { const x = c.cards[0]; if (x.r < 14) x.r++; } }
};

TR.BOTTLES = {
  glut: { n: 'Glutflasche', d: 'Graviert bis zu 2 Karten mit Glut (+30 Kraft).', t: 2, mark: 'glut' },
  strudel: { n: 'Strudelflasche', d: 'Graviert 1 Karte mit Strudel (+4 Sog).', t: 1, mark: 'strudel' },
  perlmutt: { n: 'Perlmuttflasche', d: 'Graviert bis zu 2 Karten mit Perlmutt (+1 Perle).', t: 2, mark: 'perlmutt' },
  echo: { n: 'Echoflasche', d: 'Graviert 1 Karte mit Echo (zählt zweimal).', t: 1, mark: 'echo' },
  anker: { n: 'Ankerflasche', d: 'Graviert 1 Karte mit Anker (×1,25 Sog auf der Hand).', t: 1, mark: 'anker' },
  rot: { n: 'Korallensaft', d: 'Färbt bis zu 3 Karten zu Koralle.', t: 3, suit: 0 },
  gold: { n: 'Perlenstaub', d: 'Färbt bis zu 3 Karten zu Perle.', t: 3, suit: 1 },
  gruen: { n: 'Tangsud', d: 'Färbt bis zu 3 Karten zu Tang.', t: 3, suit: 2 },
  blau: { n: 'Sepiatinte', d: 'Färbt bis zu 3 Karten zu Tinte.', t: 3, suit: 3 },
  spiegel: { n: 'Gezeitenspiegel', d: 'Spiegelt den Wert von bis zu 3 Karten: 2 wird Ass, 3 wird Kapitän, 4 wird Lotsin …', t: 3 },
  zwilling: { n: 'Zwillingsflasche', d: 'Kopiert 1 Karte dauerhaft auf deine Hand.', t: 1 },
  versenken: { n: 'Bleigewicht', d: 'Versenkt bis zu 2 Karten für immer.', t: 2 },
  atem: { n: 'Atemzug', d: '+3 Luft in diesem Duell.', t: 0 },
  harpune: { n: 'Harpune', d: 'Trifft den Gegner für 20 % seiner vollen Lebenskraft.', t: 0 },
  klar: { n: 'Klares Wasser', d: 'Entfernt Eis und Tinte. Der Gegner setzt eine Aktion aus.', t: 0 }
};

TR.GEAR = {
  flasche: { n: 'Zweitflasche', d: '+1 Luft pro Duell.', p: 10 },
  tasche: { n: 'Große Tasche', d: '+1 Handkarte.', p: 11 },
  kajuete: { n: 'Zusatzkajüte', d: '+1 Platz für Begleiter.', p: 12 },
  zucht: { n: 'Perlenzucht', d: 'Nach jedem Duell +1 Perle je 5 Perlen, höchstens +5.', p: 8 },
  marke: { n: 'Hafenrabatt', d: 'Alles auf dem Markt kostet 20 % weniger.', p: 9 },
  kompass: { n: 'Messingkompass', d: 'Eine Option mehr bei jeder Beute.', p: 8 },
  weste: { n: 'Wärmeweste', d: 'Deine Karten können nicht mehr einfrieren.', p: 7 },
  brille: { n: 'Klarsichtbrille', d: 'Tinte kann deine Karten nicht mehr verdecken.', p: 7 },
  logbuch: { n: 'Logbuch', d: 'Handarten steigen schon nach 2 statt 3 Einsätzen auf.', p: 10 },
  speer: { n: 'Speerspitze', d: 'Gegner beginnen jedes Duell mit 10 % weniger Lebenskraft.', p: 9 },
  gurt: { n: 'Flaschengurt', d: '+2 Plätze für Flaschenpost.', p: 6 },
  netz: { n: 'Schleppnetz', d: 'Du kannst beliebig viele Karten auf einmal tauschen.', p: 6 }
};

TR.INTENTS = {
  biss: { n: 'Biss', d: 'kostet dich 1 Luft' }, frost: { n: 'Frost', d: 'friert 1 Handkarte ein' },
  frost2: { n: 'Eiswelle', d: 'friert 2 Handkarten ein' }, raub: { n: 'Raub', d: 'stiehlt 2 Perlen' },
  heil: { n: 'Heilung', d: 'heilt 8 % Lebenskraft' }, panzer: { n: 'Panzer', d: 'dein nächster Treffer wirkt nur zu 70 %' },
  tinte: { n: 'Tinte', d: 'verdeckt 2 Handkarten' }, lauern: { n: 'Lauern', d: 'tut nichts' }
};

// Jede Zone ist ein Level mit eigener Regel, Farbwelt, Gegnern und Wächter
TR.ZONES = [
  { n: 'Sonnenriff', m: 0, rule: 'Ruhiges Wasser: keine Sonderregel.', c: ['#5fe0e6', '#18a7c2', '#0b6f95'], g: ['#ff7d6b', '#ffb84d', '#0d5a7a'], hp: 210,
    en: [['Zankbarsch', ['fish', '#ff9d2e', '#2d3f8f', 1], ['lauern', 'biss']], ['Dornkugel', ['puffer', '#f7d046', '#fff6cf'], ['lauern', 'panzer']], ['Muscheldieb', ['hermit', '#e8603c', '#d9b27a'], ['raub', 'lauern']]],
    boss: ['Die Alte Muräne', ['eel', '#7c8f2a', '#f1e36b'], ['lauern', 'biss'], 'zaeh', 'Tauschen kostet 2 Luft.'] },
  { n: 'Tangwald', m: 60, rule: 'Üppiges Grün: gewerteter Tang gibt +10 Kraft.', c: ['#a8dc7a', '#3f9e63', '#0f4f45'], g: ['#1f6b3f', '#2f8a4a', '#0a3a33'], hp: 580,
    en: [['Blattschleicher', ['seahorse', '#6fae3d', '#d7ef9a'], ['tinte', 'lauern']], ['Schlingaal', ['eel', '#3f7f4f', '#c8e06a'], ['biss', 'lauern', 'lauern']], ['Moosrücken', ['turtle', '#6b8f3a', '#e2cf7a'], ['panzer', 'heil']]],
    boss: ['Die Tangkönigin', ['anemone', '#2b8c50', '#f5e663'], ['heil', 'tinte', 'biss'], 'keintang', 'Tang wird nicht gewertet.'] },
  { n: 'Wrackfriedhof', m: 180, rule: 'Treibgut: der erste Tausch jedes Duells ist gratis.', c: ['#e8a48c', '#8c5a78', '#33264d'], g: ['#4a2f4f', '#6b3f52', '#241a3a'], hp: 1600,
    en: [['Nietenkrabbe', ['crab', '#a85a3c', '#e8b88a'], ['panzer', 'raub']], ['Kajütengeist', ['jelly', '#b7d6cf', '#f4fffb'], ['tinte', 'lauern', 'biss']], ['Ankerhai', ['shark', '#6e6a86', '#e3dcef'], ['biss', 'panzer', 'lauern']]],
    boss: ['Der Kapitän ohne Gesicht', ['captain', '#2f3f5f', '#e6c36a'], ['raub', 'biss', 'panzer'], 'keinbild', 'Matrosen, Lotsinnen und Kapitäne werden nicht gewertet.'] },
  { n: 'Qualmschlote', m: 900, rule: 'Hitze: jeder Zug im Duell gibt dem nächsten +3 Sog.', c: ['#ffb03b', '#d9452b', '#4a1220'], g: ['#3a0f1c', '#6b1d22', '#22080f'], hp: 4400,
    en: [['Glutgarnele', ['shrimp', '#ff5a2b', '#ffd36b'], ['biss', 'lauern']], ['Schlackenassel', ['isopod', '#7a4a4a', '#ff9a5a'], ['panzer', 'panzer', 'heil']], ['Rußkrake', ['octo', '#5a3344', '#ff8d5c'], ['tinte', 'raub']]],
    boss: ['Der Schlotwurm', ['serpent', '#ffcf4a', '#a3201f'], ['heil', 'biss', 'lauern'], 'wechsel', 'Dieselbe Handart zweimal in Folge trifft nur halb.'] },
  { n: 'Eisgrotte', m: 2100, rule: 'Kälte: jedes Duell beginnt mit einer gefrorenen Karte.', c: ['#e6fbff', '#8fc9ea', '#3a6ea8'], g: ['#c4ebf7', '#79b5dc', '#2a5488'], hp: 11500,
    en: [['Eisnadel', ['urchin', '#6fb7e0', '#f0fbff'], ['frost', 'biss']], ['Gletscherwal', ['whale', '#5d86b8', '#eaf6ff'], ['heil', 'frost', 'panzer']], ['Frostfächer', ['ray', '#a6d8ec', '#4c7fb5'], ['frost2', 'lauern']]],
    boss: ['Die Frostmutter', ['crab', '#bfe9f7', '#4a78b0'], ['frost2', 'frost2', 'biss'], 'kalt', 'Mit weniger als fünf gespielten Karten triffst du nur zu 60 %.'] },
  { n: 'Leuchtebene', m: 4300, rule: 'Nachglimmen: die letzte gewertete Karte zählt zweimal.', c: ['#7a3fc9', '#3a1f86', '#140c3f'], g: ['#ff5fd2', '#37f0d0', '#0c0730'], hp: 29000,
    en: [['Irrlicht', ['jelly', '#38e8d0', '#eafffb'], ['tinte', 'heil']], ['Neonschnapper', ['angler', '#5b2fa8', '#ff6fe0'], ['biss', 'tinte', 'lauern']], ['Funkenschwarm', ['swarm', '#ffe45c', '#ff7ad9'], ['raub', 'raub', 'biss']]],
    boss: ['Tausendauge', ['octo', '#c93fa8', '#5cffe0', 1], ['tinte', 'heil', 'biss'], 'blind', 'Nach einem Tausch gezogene Karten sind verdeckt.'] },
  { n: 'Der Graben', m: 10900, rule: 'Hochdruck: 1 Luft weniger, dafür +3 Perlen je Duell.', c: ['#7c1f3a', '#2d0c26', '#07040d'], g: ['#1a0a1c', '#3a0f2a', '#040208'], hp: 70000,
    en: [['Druckfresser', ['angler', '#8a2436', '#ffcf5a'], ['biss', 'panzer', 'lauern']], ['Knochengräte', ['fish', '#e9dfcf', '#8a2436'], ['frost', 'tinte', 'raub']], ['Schwarzer Rochen', ['ray', '#3a2a4f', '#ff4a5e'], ['panzer', 'heil', 'biss']]],
    boss: ['Der Leviathan', ['serpent', '#c4283a', '#ffd35c'], ['tinte', 'panzer', 'frost2', 'biss'], 'schlaf', 'Nach jedem Zug schläft ein anderer Begleiter ein.'] }
];

TR.BOATS = {
  moewe: { n: 'Kutter Möwe', d: 'Das klassische Deck mit 52 Karten. 10 Luft, 8 Handkarten.', c: '#e8402f' },
  glocke: { n: 'Taucherglocke', d: '13 Luft pro Duell, aber nur 7 Handkarten.', c: '#d9a01f', air: 13, hand: 7 },
  kahn: { n: 'Zweifarbkahn', d: 'Nur Koralle und Tinte im Deck, jede Karte doppelt. 9 Luft.', c: '#4a39ad', air: 9, deck: 'zwei' },
  schmuggel: { n: 'Schmugglerin', d: 'Startet mit 16 Perlen und 2 Flaschen, hat aber nur 4 Plätze für Begleiter.', c: '#1b7f45', pearls: 16, slots: 4, bottles: 2 },
  schnell: { n: 'Schnellboot', d: 'Deck ohne 2, 3 und 4. Nur 9 Luft.', c: '#177e89', air: 9, deck: 'hoch' }
};

TR.LEVELS = ['Druckstufe 1: der normale Tauchgang', 'Druckstufe 2: Gegner haben 15 % mehr Lebenskraft', 'Druckstufe 3: zusätzlich 1 Perle weniger je Duell', 'Druckstufe 4: zusätzlich kostet ein Biss 2 Luft', 'Druckstufe 5: zusätzlich nochmals 25 % mehr Lebenskraft'];

const pay = (S, n) => S.pearls >= n;
TR.EVENTS = [
  { n: 'Rostige Truhe', t: 'Zwischen zwei Spanten klemmt eine Truhe. Das Schloss tickt leise.', a: ['shell', '#b8763a', '#ffe08a'], o: [
    ['Aufbrechen: +9 Perlen, aber 1 Luft weniger im nächsten Duell', S => { S.pearls += 9; S.debt++; }], ['Vorsichtig hebeln: +4 Perlen', S => { S.pearls += 4; }]] },
  { n: 'Der Tätowierer', t: 'Ein Krake mit acht Nadeln bietet dir seine Kunst an.', a: ['octo', '#d96c9f', '#ffe1ee'], o: [
    ['5 Perlen zahlen: 2 Karten mit Echo gravieren', S => { S.pearls -= 5; S.pick = { k: 'mark', g: 'echo', n: 2 }; }, S => pay(S, 5)], ['3 Perlen zahlen: 3 Karten mit Glut gravieren', S => { S.pearls -= 3; S.pick = { k: 'mark', g: 'glut', n: 3 }; }, S => pay(S, 3)], ['Weiterschwimmen', () => 0]] },
  { n: 'Stille Strömung', t: 'Das Wasser zieht sanft nach unten. Ballast wäre hier leicht loszuwerden.', a: ['ray', '#6aa6c9', '#e9f7ff'], o: [
    ['Bis zu 3 Karten aus dem Deck versenken', S => { S.pick = { k: 'remove', n: 3 }; }], ['Treiben lassen: +2 Luft im nächsten Duell', S => { S.debt -= 2; }]] },
  { n: 'Gestrandeter Gefährte', t: 'Ein Meereswesen hat sich in einem Netz verfangen und schaut dich an.', a: ['turtle', '#5b9b7a', '#e4cf83'], o: [
    ['Befreien: ein zufälliger Begleiter kommt an Bord', (S, E) => { E.crewGift(S, 1) || (S.pearls += 5); }], ['Netz verkaufen: +5 Perlen', S => { S.pearls += 5; }]] },
  { n: 'Lehrerin der Schwärme', t: 'Tausend Fische drehen sich wie einer. Sie wiederholen deine letzte Bewegung.', a: ['swarm', '#7fd0e8', '#ffffff'], o: [
    ['Üben: deine meistgespielte Handart steigt um 2 Stufen', S => { const k = Object.keys(S.played).sort((a, b) => S.played[b] - S.played[a])[0] || 'paar'; S.lv[k] += 2; }], ['Zuschauen: 3 zufällige Handarten steigen um 1 Stufe', (S, E) => { for (let i = 0; i < 3; i++) S.lv[E.pickOf(S, Object.keys(TR.HANDS))]++; }]] },
  { n: 'Flaschenbank', t: 'Hier sammelt die Strömung alles, was je ins Meer geworfen wurde.', a: ['snail', '#74b88f', '#f4f0c8'], o: [
    ['2 zufällige Flaschen mitnehmen', (S, E) => { E.bottleGift(S); E.bottleGift(S); }], ['Glas sammeln: +4 Perlen', S => { S.pearls += 4; }]] },
  { n: 'Der Handel des Anglers', t: 'Ein Licht im Dunkeln verspricht viel und fragt nach wenig.', a: ['angler', '#46528a', '#ffe45c'], o: [
    ['Alle Perlen geben (mindestens 6): eine Ausrüstung', (S, E) => { S.pearls = 0; E.gearGift(S); }, S => pay(S, 6)], ['Ablehnen: +2 Perlen aus Anstand', S => { S.pearls += 2; }]] },
  { n: 'Spiegelgrotte', t: 'Jede Karte in deiner Tasche hat hier ein Spiegelbild. Manche bleiben.', a: ['jelly', '#b9e6f2', '#ffffff'], o: [
    ['1 Karte aus dem Deck zweimal kopieren', S => { S.pick = { k: 'copy', n: 1 }; }], ['2 Karten mit Anker gravieren', S => { S.pick = { k: 'mark', g: 'anker', n: 2 }; }]] }
];
