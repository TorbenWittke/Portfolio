// Glimmlinge – alle Werte und Texte des Spiels
var GL = globalThis.GL = {};
// Kreis der Elemente: jedes schlägt das nächste (Sonne > Moos > Klang > Traum > Sonne)
GL.EL = [
  { n: 'Sonne', c: '#d96a00', l: '#ffd27a', w: 'Sonne dörrt Moos aus' }, { n: 'Moos', c: '#2c7f3b', l: '#b9e39a', w: 'Moos dämpft Klang' },
  { n: 'Klang', c: '#c02a68', l: '#ffb3cf', w: 'Klang weckt aus dem Traum' }, { n: 'Traum', c: '#3f51c0', l: '#b9c4ff', w: 'Traum verdunkelt die Sonne' }
];
GL.RANK = r => r < 11 ? String(r) : { 11: 'B', 12: 'H', 13: 'R', 14: 'A' }[r];
GL.RANKNAME = r => r < 11 ? String(r) : { 11: 'Bote', 12: 'Hexe', 13: 'Riese', 14: 'Ass' }[r];

GL.HANDS = {
  fuenf: { n: 'Fünfling', k: 100, s: 9, dk: 30, ds: 3, d: 'Fünf gleiche Werte' },
  reigen: { n: 'Elementstraße', k: 90, s: 8, dk: 30, ds: 3, d: 'Straße in einem Element' },
  vier: { n: 'Vierling', k: 60, s: 6, dk: 24, ds: 2, d: 'Vier gleiche Werte' },
  haus: { n: 'Volles Haus', k: 45, s: 4, dk: 20, ds: 2, d: 'Drilling und Paar' },
  rein: { n: 'Reine Hand', k: 40, s: 4, dk: 18, ds: 2, d: 'Fünf Karten eines Elements' },
  strasse: { n: 'Straße', k: 38, s: 4, dk: 20, ds: 2, d: 'Fünf Werte in Folge' },
  gipfel: { n: 'Gipfel', k: 26, s: 3, dk: 16, ds: 2, d: 'Fünf Karten ab 10 aufwärts' },
  tal: { n: 'Tal', k: 48, s: 3, dk: 20, ds: 2, d: 'Fünf Karten von 2 bis 6' },
  drei: { n: 'Drilling', k: 30, s: 3, dk: 16, ds: 1.5, d: 'Drei gleiche Werte' },
  zwei: { n: 'Zwei Paare', k: 24, s: 2, dk: 15, ds: 1.5, d: 'Zweimal zwei gleiche Werte' },
  paar: { n: 'Paar', k: 14, s: 2, dk: 12, ds: 1, d: 'Zwei gleiche Werte' },
  hoch: { n: 'Einzelkarte', k: 8, s: 1, dk: 9, ds: 1, d: 'Nur die höchste Karte zählt' }
};
GL.STICKER = {
  glut: { n: 'Glut', d: '+30 Kraft beim Werten', c: '#ff9a4d' }, wirbel: { n: 'Wirbel', d: '+4 Schwung beim Werten', c: '#7fd0f0' },
  gold: { n: 'Gold', d: '+2 Münzen beim Werten', c: '#ffd84d' }, doppel: { n: 'Doppel', d: 'Wird zweimal gewertet', c: '#c7a6ff' },
  treu: { n: 'Treue', d: '×1,2 Schwung, solange sie auf der Hand bleibt', c: '#a6e3bd' }
};

const cnt = (c, f) => c.cards.filter(f).length;
// n = Namen der drei Formen, e = Element, fav = Lieblingshand, r = Region des ersten Auftretens.
// {n} wächst mit der Stufe, {xn} ist ein Faktor.
GL.MON = {
  knusp: { n: ['Knuspel', 'Knusperich', 'Ofenknusp'], e: 0, fav: 'paar', r: 0, t: 'Backt sich jeden Morgen selbst. Duftet nach frischem Toast.', d: 'Die erste gewertete Karte gibt {2}-mal ihren Wert als Kraft.', hand: c => c.k(2 * c.val(c.cards[0])) },
  ranki: { n: ['Rankitz', 'Rankbock', 'Hainhorn'], e: 1, fav: 'zwei', r: 0, t: 'Wo es schläft, wachsen am Morgen Bohnen.', d: 'Bei fünf gespielten Karten +{22} Kraft und +{2} Schwung.', hand: c => { if (c.all.length === 5) { c.k(22); c.s(2); } } },
  quabim: { n: ['Quabim', 'Quabam', 'Quabumm'], e: 2, fav: 'drei', r: 0, t: 'Sein Bauch ist eine Glocke. Es erschrickt sich oft selbst.', d: '×{x1.35} Schwung bei höchstens drei gespielten Karten.', hand: c => c.all.length <= 3 && c.x(1.35) },
  muemond: { n: ['Mümond', 'Mondhops', 'Vollmümmel'], e: 3, fav: 'paar', r: 0, t: 'Nimmt mit dem Mond zu und wieder ab.', d: 'Mit höchstens 4 Ausdauer ×{x1.5} Schwung.', hand: c => c.D.sta <= 4 && c.x(1.5) },
  zapfil: { n: ['Zapfil', 'Zapfuhu', 'Zapfgraf'], e: 1, fav: 'strasse', r: 0, t: 'Lässt nachts seine Schuppen klappern, damit niemand einschläft.', d: 'Straßen aller Art geben +{40} Kraft und +{3} Schwung.', hand: c => { if (/strasse|reigen/.test(c.type)) { c.k(40); c.s(3); } } },
  puffmais: { n: ['Puffmais', 'Popkorax', 'Maisgewitter'], e: 0, fav: 'tal', r: 0, t: 'Hüpft, sobald ihm warm wird. Dann hüpfen alle.', d: 'Gewertete Karten bis 6 geben je +{1.5} Schwung.', card: (c, x) => x.r <= 6 && c.s(1.5) },
  huetlin: { n: ['Hütlin', 'Hutmaul', 'Morchelmaul'], e: 1, fav: 'zwei', r: 1, t: 'Gräbt Tunnel, vergisst den Ausgang, gräbt weiter.', d: 'Jedes Paar, das auf der Hand bleibt, gibt +{4} Schwung.', hand: c => { const m = {}; c.held.forEach(x => m[x.r] = (m[x.r] || 0) + 1); const n = Object.values(m).reduce((a, b) => a + (b >> 1), 0); n && c.s(4 * n); } },
  mottel: { n: ['Mottel', 'Mottkiss', 'Daunenfalter'], e: 3, fav: 'drei', r: 1, t: 'Wer auf seinen Flügeln einschläft, träumt vom Fliegen.', d: 'Je verdeckte oder gefesselte Handkarte +{5} Schwung.', held: (c, x) => (c.D.bind[x.id] || c.D.fog[x.id]) && c.s(5) },
  pokkel: { n: ['Pokkel', 'Pokkard', 'Paukolos'], e: 2, fav: 'zwei', r: 1, t: 'Trommelt im Regen genau zwischen die Tropfen.', d: '+{6} Kraft je Ausdauer, die im Kampf verbraucht wurde.', hand: c => c.D.used && c.k(6 * c.D.used) },
  honzel: { n: ['Honzel', 'Honzbär', 'Waberhonz'], e: 0, fav: 'drei', r: 2, t: 'Wohnt in seinem eigenen Pelz aus Waben.', d: 'Gewertete Karten mit einem Zwilling im Zug geben je +{14} Kraft.', card: (c, x) => cnt(c, y => y.r === x.r) > 1 && c.k(14) },
  stachlo: { n: ['Stachlo', 'Stachlock', 'Kaktadon'], e: 0, fav: 'gipfel', r: 2, t: 'Rollt sich ein und wartet, bis es blüht.', d: 'Gespielte Karten, die nicht zählen, geben je +{18} Kraft.', hand: c => { const n = c.all.length - c.cards.length; n && c.k(18 * n); } },
  quetschi: { n: ['Quetschi', 'Faltaupe', 'Akkordrache'], e: 2, fav: 'strasse', r: 2, t: 'Beim Laufen spielt es Walzer. Immer denselben.', d: '+{4} Schwung, wenn du eine andere Handart spielst als zuletzt.', hand: c => c.D.last && c.D.last !== c.type && c.s(4) },
  tickel: { n: ['Tickel', 'Tackerick', 'Glockhahn'], e: 0, fav: 'rein', r: 3, t: 'Kräht auf die Sekunde genau, aber in der falschen Zeitzone.', d: 'Jeder dritte Zug eines Kampfes ×{x1.9} Schwung.', hand: c => c.D.turn % 3 === 2 && c.x(1.9) },
  knopfel: { n: ['Knopfel', 'Knopfkater', 'Flickenluchs'], e: 1, fav: 'zwei', r: 3, t: 'Näht sich selbst zusammen und sammelt dafür fremde Knöpfe.', d: '+{4} Schwung, wenn genau zwei Elemente gespielt werden.', hand: c => new Set(c.all.map(x => x.s)).size === 2 && c.s(4) },
  kriechton: { n: ['Kriechton', 'Schnörkelton', 'Grammolusk'], e: 2, fav: 'gipfel', r: 3, t: 'Merkt sich jedes Lied, spielt es aber sehr langsam ab.', d: '+{2} Schwung je Stufe der gespielten Handart, höchstens 8 Stufen.', hand: c => c.s(2 * Math.min(8, c.S.lv[c.type])) },
  teekel: { n: ['Teekel', 'Kannendachs', 'Samowachs'], e: 1, fav: 'haus', r: 4, t: 'Kocht aus Kräutern einen Tee, der jeden Streit beendet.', d: '+1 Ausdauer je Form zu Beginn des Kampfes. +{12} Kraft.', hand: c => c.k(12), sta: f => f + 1 },
  pfiffik: { n: ['Pfiffik', 'Pfiffalk', 'Orkanpfeif'], e: 2, fav: 'strasse', r: 4, t: 'Der Wind fragt es nach der Richtung.', d: 'Der erste Zug gegen jeden Gegner ×{x1.6} Schwung.', hand: c => c.D.fresh && c.x(1.6) },
  sockel: { n: ['Söckling', 'Sockspuk', 'Strumpfgeist'], e: 3, fav: 'rein', r: 5, t: 'Darum fehlt nach dem Waschen immer eine.', d: 'Jede getauschte Karte gibt dem nächsten Zug +{7} Kraft und +{0.5} Schwung.', hand: c => { if (c.D.traded) { c.k(7 * c.D.traded); c.s(.5 * c.D.traded); } } },
  schirmel: { n: ['Schirmel', 'Schirmaus', 'Regenfürst'], e: 3, fav: 'tal', r: 5, t: 'Hängt kopfüber und bleibt als Einziges trocken.', d: '×{x1.4} Schwung, wenn nur Zahlenkarten gespielt werden.', hand: c => c.all.every(x => x.r < 11) && c.x(1.4) },
  schnuppi: { n: ['Schnuppi', 'Schnuppard', 'Sternenluchs'], e: 3, fav: 'haus', r: 6, t: 'Wer es sieht, darf sich etwas wünschen. Es hört aber nicht zu.', d: '×{x1.14} Schwung für jedes Element unter den gewerteten Karten.', hand: c => new Set(c.cards.map(x => x.s)).forEach(() => c.x(1.14)) },
  urglimm: { n: ['Urglimm', 'Urglimm', 'Urglimm'], e: 0, fav: 'fuenf', r: 9, t: 'Das erste Licht. Aus seinen Funken wurden alle anderen.', d: '×{x1.5} Schwung.', hand: c => c.x(1.5) }
};
GL.STARTER = ['knusp', 'ranki', 'quabim'];

GL.SNACKS = {
  glut: { n: 'Glutsticker', d: 'Klebt auf bis zu 2 Karten: +30 Kraft.', t: 2, st: 'glut', p: 8 }, wirbel: { n: 'Wirbelsticker', d: 'Klebt auf 1 Karte: +4 Schwung.', t: 1, st: 'wirbel', p: 8 },
  gold: { n: 'Goldsticker', d: 'Klebt auf bis zu 2 Karten: +2 Münzen.', t: 2, st: 'gold', p: 7 }, doppel: { n: 'Doppelsticker', d: 'Klebt auf 1 Karte: zählt zweimal.', t: 1, st: 'doppel', p: 9 },
  treu: { n: 'Treuesticker', d: 'Klebt auf 1 Karte: ×1,2 Schwung auf der Hand.', t: 1, st: 'treu', p: 9 },
  farbe: { n: 'Farbtopf', d: 'Färbt bis zu 3 Karten im Element deines vordersten Glimmlings.', t: 3, p: 8 },
  kopie: { n: 'Pauspapier', d: 'Kopiert 1 Karte dauerhaft auf deine Hand.', t: 1, p: 10 }, wippe: { n: 'Zahlenwippe', d: 'Kippt bis zu 3 Karten: 2 wird Ass, 3 wird Riese, 4 wird Hexe …', t: 3, p: 8 },
  beere: { n: 'Saftbeere', d: '+3 Ausdauer in diesem Kampf.', t: 0, p: 7 }, kuchen: { n: 'Lockkuchen', d: 'Der nächste Zug zählt bei wilden Glimmlingen als Lieblingshand.', t: 0, p: 9 },
  besen: { n: 'Wirbelbesen', d: 'Entfernt Nebel und Fesseln. Der Gegner setzt eine Aktion aus.', t: 0, p: 6 }
};
GL.GEAR = {
  schuh: { n: 'Wanderschuhe', d: '+1 Ausdauer in jedem Kampf.', p: 30 }, beutel: { n: 'Kartenbeutel', d: '+1 Handkarte.', p: 40 },
  leine: { n: 'Freundschaftsband', d: 'Platz für einen sechsten Glimmling im Team.', p: 45 }, lupe: { n: 'Zahlenlupe', d: 'Nebel verdeckt deine Karten nicht mehr.', p: 22 },
  schere: { n: 'Silberschere', d: 'Fesseln wirken nicht mehr auf deine Karten.', p: 22 }, heft: { n: 'Übungsheft', d: 'Handarten steigen einen Einsatz früher auf.', p: 32 },
  dose: { n: 'Proviantdose', d: '+2 Plätze für Proviant.', p: 18 }, muenze: { n: 'Glücksmünze', d: '+3 Münzen nach jedem Sieg.', p: 24 }
};
GL.INTENTS = {
  kratz: { n: 'Kratzer', d: 'kostet dich 1 Ausdauer' }, fessel: { n: 'Fessel', d: 'fesselt 1 Handkarte' }, fessel2: { n: 'Schlinge', d: 'fesselt 2 Handkarten' },
  nebel: { n: 'Nebel', d: 'verdeckt 2 Handkarten' }, schild: { n: 'Schild', d: 'dein nächster Treffer wirkt nur zu 70 %' }, rast: { n: 'Rast', d: 'heilt 8 % Kraft' },
  klau: { n: 'Mopsen', d: 'stiehlt 3 Münzen' }, ruhe: { n: 'Gähnen', d: 'tut nichts' }
};
GL.MOVES = [['kratz', 'ruhe', 'schild'], ['rast', 'fessel', 'ruhe'], ['klau', 'kratz', 'ruhe'], ['nebel', 'ruhe', 'fessel']];
GL.RULES = {
  zaeh: 'Tauschen kostet 2 Ausdauer.', blind: 'Nach einem Tausch gezogene Karten sind verdeckt.', kurz: 'Mit weniger als fünf gespielten Karten triffst du nur zu 60 %.',
  wechsel: 'Dieselbe Handart zweimal in Folge trifft nur halb.', bild: 'Boten, Hexen und Riesen werden nicht gewertet.', schlaf: 'Nach jedem Zug schläft ein anderer Glimmling ein.'
};
// c = Himmel, g = Boden/Weg/Akzent
GL.REGIONS = [
  { n: 'Butterblumental', rule: 'Sanfter Anfang: keine Sonderregel.', c: ['#bfeaf5', '#fff3c4'], g: ['#a5d65e', '#f2dc9b', '#86bf49'], hp: 420, say: ['Die Glimmlinge hier sind zutraulich. Spiel ihre Lieblingshand, dann kommen sie mit!', 'Der Hüter lässt nur durch, wer alle drei Wanderer des Tals besiegt hat.'],
    boss: { n: 'Hüterin Marle', m: ['puffmais', 'ranki'], rule: 'zaeh', l: ['#ffb84d', '#7a4a2b'], q: 'Mein Tal ist weich, mein Wille nicht. Zeig mir deine Karten!' } },
  { n: 'Pilzdickicht', rule: 'Guter Boden: gewertetes Moos gibt +10 Kraft.', c: ['#f4b6a6', '#8d5a8f'], g: ['#5f7f5a', '#b99a7c', '#4b6a4c'], hp: 1800, say: ['Sonne dörrt Moos aus. Karten vom starken Element treffen härter!', 'Ab Stufe 10 verändert sich ein Glimmling. Und ab 22 noch einmal.'],
    boss: { n: 'Hüter Borko', m: ['huetlin', 'mottel', 'huetlin'], rule: 'blind', l: ['#7a9a55', '#3b2a44'], q: 'Unter jedem Hut ein Geheimnis. Unter meinem gleich drei.' } },
  { n: 'Honigcanyon', rule: 'Zäher Honig: der erste Tausch jedes Kampfes ist gratis.', c: ['#ffd98f', '#f08a4b'], g: ['#e9a94f', '#f8d99a', '#cf8436'], hp: 5200, say: ['In Truhen liegt oft Ausrüstung. Sieh in jede Ecke!', 'Auf dem Markt kannst du schwache Karten loswerden. Ein schlankes Deck gewinnt.'],
    boss: { n: 'Hüterin Ambra', m: ['stachlo', 'quetschi', 'honzel'], rule: 'kurz', l: ['#d9572b', '#f0c06a'], q: 'Halbe Sachen kleben hier fest. Spiel mit voller Hand!' } },
  { n: 'Uhrwerkstadt', rule: 'Schwungrad: jeder Zug gibt dem nächsten +2 Schwung.', c: ['#cfe3dc', '#c58f6a'], g: ['#c9b29a', '#eadfca', '#a88d74'], hp: 12500, say: ['Alle Zahnräder greifen ineinander. Wie deine Glimmlinge: sie wirken von vorn nach hinten.', 'Handarten wachsen, wenn du sie übst. Schau unter „Hände“ nach.'],
    boss: { n: 'Hüter Zacharias', m: ['tickel', 'kriechton', 'knopfel'], rule: 'wechsel', l: ['#4d6f78', '#c79a3a'], q: 'Wer sich wiederholt, geht nach. Tick. Tack.' } },
  { n: 'Wolkeninseln', rule: 'Weiter Blick: +1 Handkarte.', c: ['#8fc7ff', '#fdf2ff'], g: ['#eef6ff', '#ffe3ee', '#c9dcf5'], hp: 26000, say: ['Hier oben zählt niemand die Großen. Achte auf die Regel der Hüterin.', 'Ein Lockkuchen hilft, wenn die Lieblingshand nicht kommen will.'],
    boss: { n: 'Hüterin Selma', m: ['pfiffik', 'teekel', 'pfiffik'], rule: 'bild', l: ['#8fb4e8', '#f7f0ff'], q: 'Titel wiegen zu schwer für die Wolken. Lass deine Riesen unten.' } },
  { n: 'Geisterjahrmarkt', rule: 'Budenzauber: jeder Kampf beginnt mit einer verdeckten Karte.', c: ['#3b2766', '#e0567c'], g: ['#4f3d73', '#8f6fa6', '#3d2d5c'], hp: 46000, say: ['Das Riesenrad dreht sich seit Jahren ohne Fahrgäste. Oder?', 'Klang weckt aus dem Traum. Hier lohnt sich das besonders.'],
    boss: { n: 'Hüter Mirakulus', m: ['sockel', 'schirmel', 'mottel'], rule: 'schlaf', l: ['#c02a68', '#251a3d'], q: 'Treten Sie näher! Heute schläft Ihr Team umsonst.' } },
  { n: 'Sternenkrater', rule: 'Nachhall: die letzte gewertete Karte zählt zweimal.', c: ['#1a1440', '#5a4bb0'], g: ['#6c62a8', '#a99fdb', '#544a8f'], hp: 74000, say: ['Das Urglimm schläft im Krater. Sieben Funken können es wecken.', 'Im Turm der Echos wird jeder Kampf schwerer. Wie weit kommst du?'],
    boss: { n: 'Das Urglimm', m: ['schnuppi', 'muemond', 'urglimm'], rule: 'wechsel', l: ['#fff0b0', '#5a4bb0'], q: 'Ein warmes Licht füllt den Krater. Es prüft, wen du mitgebracht hast.' } }
];
GL.WALKERS = ['Lenz', 'Oriane', 'Tjark', 'Pia', 'Kasimir', 'Wanda', 'Bosse', 'Ylvi', 'Rufus', 'Edda', 'Nilo', 'Hedwig', 'Jorin', 'Smilla', 'Vito', 'Agathe', 'Falk', 'Romy', 'Ansgar', 'Thea', 'Milo'];
GL.TAUNTS = ['Meine Glimmlinge und ich üben seit Tagen. Komm, eine Runde!', 'Halt! Hier entscheidet das bessere Blatt.', 'Ich habe gerade ein neues Deck gemischt. Trau dich!'];
GL.INTRO = ['Als das Urglimm einschlief, zersprang sein Licht in sieben Funken. Sieben Hüter passen seitdem auf sie auf.', 'Tante Oda, die Postbotin, drückt dir ein Kartendeck in die Hand: „Bring die Funken zum Sternenkrater. Und geh nicht allein.“'];
