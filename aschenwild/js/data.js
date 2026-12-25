// Aschenwild – alle Werte und Texte des Spiels
var GL = globalThis.GL = {};
// Kreis der Elemente: jedes schlägt das nächste (Glut > Wurzel > Eisen > Schatten > Glut)
GL.EL = [
  { n: 'Glut', c: '#f0793f', l: '#3a1d14', w: 'Glut verbrennt Wurzel' }, { n: 'Wurzel', c: '#a3bd58', l: '#232a16', w: 'Wurzel sprengt Eisen' },
  { n: 'Eisen', c: '#a9c0cf', l: '#1d262c', w: 'Eisen bannt Schatten' }, { n: 'Schatten', c: '#b093ec', l: '#251d38', w: 'Schatten erstickt Glut' }
];
GL.RANK = r => r < 11 ? String(r) : { 11: 'J', 12: 'S', 13: 'F', 14: 'A' }[r];
GL.RANKNAME = r => r < 11 ? String(r) : { 11: 'Jäger', 12: 'Seherin', 13: 'Fürst', 14: 'Ass' }[r];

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
  glut: { n: 'Brand', d: '+30 Kraft beim Werten', c: '#c9552b' }, wirbel: { n: 'Sturm', d: '+4 Wucht beim Werten', c: '#4e8fae' },
  gold: { n: 'Silber', d: '+2 Silber beim Werten', c: '#b9b2a2' }, doppel: { n: 'Zwilling', d: 'Wird zweimal gewertet', c: '#8f72c9' },
  treu: { n: 'Schwur', d: '×1,2 Wucht, solange sie auf der Hand bleibt', c: '#7f9a4a' }
};

const cnt = (c, f) => c.cards.filter(f).length;
// n = Namen der drei Formen, e = Element, fav = Lieblingshand, r = Region des ersten Auftretens.
// {n} wächst mit der Stufe, {xn} ist ein Faktor.
GL.MON = {
  knusp: { n: ['Aschwelpe', 'Brandwolf', 'Feuerrachen'], e: 0, fav: 'paar', r: 0, t: 'Folgt verbrannten Dörfern. Sein Atem riecht nach kaltem Rauch.', d: 'Die erste gewertete Karte gibt {2}-mal ihren Wert als Kraft.', hand: c => c.k(2 * c.val(c.cards[0])) },
  ranki: { n: ['Dornkitz', 'Dornhirsch', 'Hainwächter'], e: 1, fav: 'zwei', r: 0, t: 'Wo er stirbt, steht im Frühjahr ein Baum.', d: 'Bei fünf gespielten Karten +{22} Kraft und +{2} Wucht.', hand: c => { if (c.all.length === 5) { c.k(22); c.s(2); } } },
  quabim: { n: ['Schartenbock', 'Eisenwidder', 'Sturmbrecher'], e: 2, fav: 'drei', r: 0, t: 'Alte Festungstore tragen noch die Abdrücke seiner Hörner.', d: '×{x1.35} Wucht bei höchstens drei gespielten Karten.', hand: c => c.all.length <= 3 && c.x(1.35) },
  muemond: { n: ['Nachthase', 'Grabhase', 'Mondläufer'], e: 3, fav: 'paar', r: 0, t: 'Sitzt bei Vollmond auf frischen Gräbern und horcht.', d: 'Mit höchstens 4 Ausdauer ×{x1.5} Wucht.', hand: c => c.D.sta <= 4 && c.x(1.5) },
  zapfil: { n: ['Rindenkauz', 'Moorkauz', 'Totholzuhu'], e: 1, fav: 'strasse', r: 0, t: 'Ruft einen Namen. Man sollte hoffen, dass es nicht der eigene ist.', d: 'Straßen aller Art geben +{40} Kraft und +{3} Wucht.', hand: c => { if (/strasse|reigen/.test(c.type)) { c.k(40); c.s(3); } } },
  puffmais: { n: ['Rußkrähe', 'Glutkrähe', 'Brandrabe'], e: 0, fav: 'tal', r: 0, t: 'Trägt glühende Späne von Dach zu Dach.', d: 'Gewertete Karten bis 6 geben je +{1.5} Wucht.', card: (c, x) => x.r <= 6 && c.s(1.5) },
  huetlin: { n: ['Moorfrischling', 'Wurzelkeiler', 'Altborste'], e: 1, fav: 'zwei', r: 1, t: 'Auf seinem Rücken wächst Wald, der älter ist als die Straßen.', d: 'Jedes Paar, das auf der Hand bleibt, gibt +{4} Wucht.', hand: c => { const m = {}; c.held.forEach(x => m[x.r] = (m[x.r] || 0) + 1); const n = Object.values(m).reduce((a, b) => a + (b >> 1), 0); n && c.s(4 * n); } },
  mottel: { n: ['Totenmotte', 'Schleierfalter', 'Grabfalter'], e: 3, fav: 'drei', r: 1, t: 'Kommt durch geschlossene Fenster, wenn jemand Wache hält.', d: 'Je verdeckte oder gefesselte Handkarte +{5} Wucht.', held: (c, x) => (c.D.bind[x.id] || c.D.fog[x.id]) && c.s(5) },
  pokkel: { n: ['Nietenkäfer', 'Panzerkäfer', 'Eisenhirsch'], e: 2, fav: 'zwei', r: 1, t: 'Frisst Rüstungen. Die Träger lässt er liegen.', d: '+{6} Kraft je Ausdauer, die im Kampf verbraucht wurde.', hand: c => c.D.used && c.k(6 * c.D.used) },
  honzel: { n: ['Schwelbär', 'Köhlerbär', 'Meilerkoloss'], e: 0, fav: 'drei', r: 2, t: 'Schläft jahrelang unter der Asche. Der Boden bleibt warm.', d: 'Gewertete Karten mit einem Zwilling im Zug geben je +{14} Kraft.', card: (c, x) => cnt(c, y => y.r === x.r) > 1 && c.k(14) },
  stachlo: { n: ['Schlackenechse', 'Glutwaran', 'Magmawaran'], e: 0, fav: 'gipfel', r: 2, t: 'Die Schmiede sagen, er sei aus einem misslungenen Schwert gekrochen.', d: 'Gespielte Karten, die nicht zählen, geben je +{18} Kraft.', hand: c => { const n = c.all.length - c.cards.length; n && c.k(18 * n); } },
  quetschi: { n: ['Drahtnatter', 'Kettenotter', 'Eisenwyrm'], e: 2, fav: 'strasse', r: 2, t: 'Klingt beim Kriechen wie eine Kette, die über Stein gezogen wird.', d: '+{4} Wucht, wenn du eine andere Handart spielst als zuletzt.', hand: c => c.D.last && c.D.last !== c.type && c.s(4) },
  tickel: { n: ['Rauchkalb', 'Brandstier', 'Essenbulle'], e: 0, fav: 'rein', r: 3, t: 'Hat drei Hütten zum Einsturz gebracht. Nur um hinauszukommen.', d: 'Jeder dritte Zug eines Kampfes ×{x1.9} Wucht.', hand: c => c.D.turn % 3 === 2 && c.x(1.9) },
  knopfel: { n: ['Farnluchs', 'Dickichtluchs', 'Waldrichter'], e: 1, fav: 'zwei', r: 3, t: 'Beobachtet dich seit der letzten Wegbiegung.', d: '+{4} Wucht, wenn genau zwei Elemente gespielt werden.', hand: c => new Set(c.all.map(x => x.s)).size === 2 && c.s(4) },
  kriechton: { n: ['Rostskorpion', 'Klingenskorpion', 'Stahlstachel'], e: 2, fav: 'gipfel', r: 3, t: 'Sein Gift schmeckt nach Eisen, berichten die Überlebenden.', d: '+{2} Wucht je Stufe der gespielten Handart, höchstens 8 Stufen.', hand: c => c.s(2 * Math.min(8, c.S.lv[c.type])) },
  teekel: { n: ['Moordachs', 'Grabdachs', 'Hügelgrimm'], e: 1, fav: 'haus', r: 4, t: 'Bewacht Hügelgräber und duldet keinen zweiten Besuch.', d: '+1 Ausdauer je Form zu Beginn des Kampfes. +{12} Kraft.', hand: c => c.k(12), sta: f => f + 1 },
  pfiffik: { n: ['Klingenfalk', 'Sichelfalk', 'Sturmschneide'], e: 2, fav: 'strasse', r: 4, t: 'Man hört ihn erst, wenn er schon vorbei ist.', d: 'Der erste Zug gegen jeden Gegner ×{x1.6} Wucht.', hand: c => c.D.fresh && c.x(1.6) },
  sockel: { n: ['Irrgeist', 'Klagegeist', 'Knochenabt'], e: 3, fav: 'rein', r: 5, t: 'Trägt den Schädel des Tieres, das ihn einst gejagt hat.', d: 'Jede getauschte Karte gibt dem nächsten Zug +{7} Kraft und +{0.5} Wucht.', hand: c => { if (c.D.traded) { c.k(7 * c.D.traded); c.s(.5 * c.D.traded); } } },
  schirmel: { n: ['Gruftflügler', 'Nachtflügler', 'Blutfürst'], e: 3, fav: 'tal', r: 5, t: 'In der Abtei läuten keine Glocken mehr. Er mag den Lärm nicht.', d: '×{x1.4} Wucht, wenn nur Zahlenkarten gespielt werden.', hand: c => c.all.every(x => x.r < 11) && c.x(1.4) },
  schnuppi: { n: ['Schattenkatze', 'Nachtpanther', 'Finsterpanther'], e: 3, fav: 'haus', r: 6, t: 'In seinem Fell stehen Sterne, die es nicht mehr gibt.', d: '×{x1.14} Wucht für jedes Element unter den gewerteten Karten.', hand: c => new Set(c.cards.map(x => x.s)).forEach(() => c.x(1.14)) },
  urglimm: { n: ['Aschenkönig', 'Aschenkönig', 'Aschenkönig'], e: 0, fav: 'fuenf', r: 9, t: 'Das letzte Feuer, das noch weiß, wie es heißt.', d: '×{x1.5} Wucht.', hand: c => c.x(1.5) }
};
GL.STARTER = ['knusp', 'ranki', 'quabim'];

GL.SNACKS = {
  glut: { n: 'Brandsiegel', d: 'Prägt bis zu 2 Karten: +30 Kraft.', t: 2, st: 'glut', p: 8 }, wirbel: { n: 'Sturmsiegel', d: 'Prägt 1 Karte: +4 Wucht.', t: 1, st: 'wirbel', p: 8 },
  gold: { n: 'Silbersiegel', d: 'Prägt bis zu 2 Karten: +2 Silber.', t: 2, st: 'gold', p: 7 }, doppel: { n: 'Zwillingssiegel', d: 'Prägt 1 Karte: zählt zweimal.', t: 1, st: 'doppel', p: 9 },
  treu: { n: 'Schwursiegel', d: 'Prägt 1 Karte: ×1,2 Wucht auf der Hand.', t: 1, st: 'treu', p: 9 },
  farbe: { n: 'Blutfarbe', d: 'Färbt bis zu 3 Karten im Element deines vordersten Tieres.', t: 3, p: 8 },
  kopie: { n: 'Totenspiegel', d: 'Kopiert 1 Karte dauerhaft auf deine Hand.', t: 1, p: 10 }, wippe: { n: 'Umkehrrune', d: 'Kehrt bis zu 3 Karten um: 2 wird Ass, 3 wird Fürst, 4 wird Seherin …', t: 3, p: 8 },
  beere: { n: 'Bitterwurz', d: '+3 Ausdauer in diesem Kampf.', t: 0, p: 7 }, kuchen: { n: 'Köder', d: 'Der nächste Zug zählt bei wilden Tieren als Bannhand.', t: 0, p: 9 },
  besen: { n: 'Salzkreis', d: 'Entfernt Nebel und Fesseln. Der Gegner setzt eine Aktion aus.', t: 0, p: 6 }
};
GL.GEAR = {
  schuh: { n: 'Nagelstiefel', d: '+1 Ausdauer in jedem Kampf.', p: 30 }, beutel: { n: 'Ledertasche', d: '+1 Handkarte.', p: 40 },
  leine: { n: 'Blutschwur', d: 'Platz für ein sechstes Tier im Rudel.', p: 45 }, lupe: { n: 'Mondstein', d: 'Nebel verdeckt deine Karten nicht mehr.', p: 22 },
  schere: { n: 'Jagdmesser', d: 'Fesseln wirken nicht mehr auf deine Karten.', p: 22 }, heft: { n: 'Kampfbuch', d: 'Handarten steigen einen Einsatz früher auf.', p: 32 },
  dose: { n: 'Satteltasche', d: '+2 Plätze für Vorräte.', p: 18 }, muenze: { n: 'Grabmünze', d: '+3 Silber nach jedem Sieg.', p: 24 }
};
GL.INTENTS = {
  kratz: { n: 'Riss', d: 'kostet dich 1 Ausdauer' }, fessel: { n: 'Fessel', d: 'fesselt 1 Handkarte' }, fessel2: { n: 'Schlinge', d: 'fesselt 2 Handkarten' },
  nebel: { n: 'Nebel', d: 'verdeckt 2 Handkarten' }, schild: { n: 'Schild', d: 'dein nächster Treffer wirkt nur zu 70 %' }, rast: { n: 'Rast', d: 'heilt 8 % Kraft' },
  klau: { n: 'Raub', d: 'stiehlt 3 Silber' }, ruhe: { n: 'Lauern', d: 'tut nichts' }
};
GL.MOVES = [['kratz', 'ruhe', 'schild'], ['rast', 'fessel', 'ruhe'], ['klau', 'kratz', 'ruhe'], ['nebel', 'ruhe', 'fessel']];
GL.RULES = {
  zaeh: 'Tauschen kostet 2 Ausdauer.', blind: 'Nach einem Tausch gezogene Karten sind verdeckt.', kurz: 'Mit weniger als fünf gespielten Karten triffst du nur zu 60 %.',
  wechsel: 'Dieselbe Handart zweimal in Folge trifft nur halb.', bild: 'Jäger, Seherinnen und Fürsten werden nicht gewertet.', schlaf: 'Nach jedem Zug verstummt ein anderes deiner Tiere.'
};
// c = Himmel, g = Boden/Weg/Akzent
GL.REGIONS = [
  { n: 'Nebelmoor', rule: 'Stilles Wasser: keine Sonderregel.', c: ['#2c3a40', '#8d9a8e'], g: ['#2b332a', '#4a4636', '#1f2721'], hp: 420, say: ['Die Tiere hier sind hungrig, nicht böse. Schwäch eines und spiel seine Bannhand, dann folgt es dir.', 'Der Wächter lässt nur durch, wer die drei Jäger des Moors besiegt hat.'],
    boss: { n: 'Marle die Moorwirtin', m: ['puffmais', 'ranki'], rule: 'zaeh', l: 1, q: 'Viele sind hier hineingegangen. Das Moor hat sie alle noch.' } },
  { n: 'Krähenforst', rule: 'Alter Boden: gewertete Wurzel gibt +10 Kraft.', c: ['#171f1c', '#5d6b52'], g: ['#1f2a1c', '#3d3524', '#162015'], hp: 1800, say: ['Glut verbrennt Wurzel. Karten vom starken Element treffen härter.', 'Ab Stufe 10 verändert sich ein Tier. Ab 22 noch einmal. Danach erkennt es nur noch dich.'],
    boss: { n: 'Borko der Köhler', m: ['huetlin', 'mottel', 'huetlin'], rule: 'blind', l: 2, q: 'Ich habe jeden Baum hier gezählt. Es werden mehr, nachts.' } },
  { n: 'Knochensteppe', rule: 'Totenstille: der erste Tausch jedes Kampfes ist gratis.', c: ['#4b2f24', '#c98f56'], g: ['#5a4630', '#7d6644', '#46361f'], hp: 5200, say: ['In den Truhen liegt, was andere nicht mehr brauchen.', 'Beim Händler kannst du schwache Karten loswerden. Ein schlankes Deck überlebt.'],
    boss: { n: 'Ambra Knochenleserin', m: ['stachlo', 'quetschi', 'honzel'], rule: 'kurz', l: 0, q: 'Halbherzige liegen hier überall. Du läufst gerade auf ihnen.' } },
  { n: 'Eisenhütte', rule: 'Hammerwerk: jeder Zug gibt dem nächsten +2 Wucht.', c: ['#1c1a1d', '#8a4a2c'], g: ['#2d2a2a', '#4a4240', '#211f20'], hp: 12500, say: ['Die Öfen brennen noch. Geheizt hat sie seit Jahren niemand.', 'Handarten wachsen, wenn du sie übst. Sieh unter „Hände“ nach.'],
    boss: { n: 'Zacharias der Schmied', m: ['tickel', 'kriechton', 'knopfel'], rule: 'wechsel', l: 3, q: 'Wer zweimal gleich schlägt, bricht das Eisen. Oder sich.' } },
  { n: 'Frostpass', rule: 'Klare Sicht: +1 Handkarte.', c: ['#2a3a4d', '#a9bccb'], g: ['#7d8d99', '#a7b4bc', '#65757f'], hp: 26000, say: ['Hier oben gilt kein Titel. Der Berg kennt keine Fürsten.', 'Ein Köder hilft, wenn die Bannhand nicht kommen will.'],
    boss: { n: 'Selma vom Grat', m: ['pfiffik', 'teekel', 'pfiffik'], rule: 'bild', l: 1, q: 'Dreh um. Das ist kein Rat, sondern ein Geschenk.' } },
  { n: 'Abtei der Stille', rule: 'Schweigegelübde: jeder Kampf beginnt mit einer verdeckten Karte.', c: ['#120f1c', '#4d3f66'], g: ['#26222f', '#403a4c', '#1b1823'], hp: 46000, say: ['Die Mönche haben aufgehört zu beten. Etwas hat geantwortet.', 'Eisen bannt Schatten. Hier hängt dein Leben daran.'],
    boss: { n: 'Der letzte Abt', m: ['sockel', 'schirmel', 'mottel'], rule: 'schlaf', l: 2, q: 'Leise. Du weckst sonst, was unter dem Altar liegt.' } },
  { n: 'Aschekrater', rule: 'Nachhall: die letzte gewertete Karte zählt zweimal.', c: ['#0d0808', '#7a2a17'], g: ['#1f1817', '#3a2a26', '#151010'], hp: 74000, say: ['Der Aschenkönig schläft im Krater. Sieben Kerne halten ihn am Leben. Oder gefangen.', 'Im Turm wird jeder Kampf schwerer. Oben war noch niemand.'],
    boss: { n: 'Der Aschenkönig', m: ['schnuppi', 'muemond', 'urglimm'], rule: 'wechsel', l: 3, q: 'Die Asche hebt sich. Darunter atmet etwas, das deinen Namen kennt.' } }
];
GL.WALKERS = ['Lenz', 'Oriane', 'Tjark', 'Pia', 'Kasimir', 'Wanda', 'Bosse', 'Ylvi', 'Rufus', 'Edda', 'Nilo', 'Hedwig', 'Jorin', 'Smilla', 'Vito', 'Agathe', 'Falk', 'Romy', 'Ansgar', 'Thea', 'Milo'];
GL.TAUNTS = ['Der Weg gehört mir. Spiel um ihn oder kehr um.', 'Dein Rudel sieht müde aus. Meins ist hungrig.', 'Letzte Warnung. Danach reden die Karten.'];
GL.INTRO = ['Vor hundert Wintern ging das letzte große Feuer aus. Sein Herz zerbrach in sieben Kerne, und sieben Wächter nahmen sie an sich.', 'Seitdem werden die Nächte länger. Du hast eine Laterne, ein altes Kartendeck und ein Tier, das dir folgt.'];
