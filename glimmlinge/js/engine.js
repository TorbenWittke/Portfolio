// Glimmlinge – Spielregeln ohne Oberfläche. Der Spielstand S ist reines JSON.
{
  const T = GL, E = GL.E = {};
  const rnd = E.rnd = S => { let t = S.rng = (S.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const int = E.int = (S, n) => Math.floor(rnd(S) * n), pickOf = (S, a) => a[int(S, a.length)];
  const shuffle = (S, a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(S, i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const mk = (S, r, s, g = null) => ({ id: ++S.uid, r, s, g }), gear = E.gear = (S, k) => S.gear.includes(k);
  E.card = (S, id) => S.deck.find(c => c.id === id);
  E.val = c => c.r === 14 ? 15 : c.r;
  E.region = S => T.REGIONS[S.region];
  E.form = lv => lv >= 22 ? 3 : lv >= 10 ? 2 : 1;
  E.name = m => T.MON[m.f].n[E.form(m.lv) - 1];
  E.scale = m => 1 + .05 * (m.lv - 1) + .3 * (E.form(m.lv) - 1);
  E.cap = S => 8 + 5 * S.sparks;
  E.xpNeed = m => 3 + Math.floor(m.lv / 2);
  E.teamMax = S => gear(S, 'leine') ? 6 : 5;
  E.snackMax = S => gear(S, 'dose') ? 6 : 4;
  E.handSize = S => 8 + gear(S, 'beutel') + (S.region === 4);
  E.maxSta = S => 10 + gear(S, 'schuh') + S.team.reduce((a, m) => a + (T.MON[m.f].sta?.(E.form(m.lv) - 1) || 0), 0);
  E.base = (S, t) => { const h = T.HANDS[t], l = S.lv[t] - 1; return { k: h.k + h.dk * l, s: h.s + h.ds * l }; };
  E.need = (S, t) => 3 + S.lv[t] - gear(S, 'heft');
  E.beats = (a, b) => (a + 1) % 4 === b;

  E.newGame = (seed, starter) => {
    const S = { v: 1, rng: seed | 0, uid: 0, region: 0, sparks: 0, coins: 10, team: [{ f: starter, lv: 3, xp: 0 }], box: [], deck: [], gear: [], snacks: ['kuchen', 'beere'], lv: {}, xp: {}, played: {}, done: {}, seen: {}, got: {}, best: 0, bestHand: '', wins: 0, steps: 0, tower: 0, mapSeed: seed | 0 };
    for (const h in T.HANDS) S.lv[h] = 1;
    for (let s = 0; s < 4; s++) for (let r = 2; r < 15; r++) S.deck.push(mk(S, r, s));
    note(S, starter, 3, 1); E.enter(S, 0); return S;
  };
  const note = (S, f, lv, got) => { const k = f + E.form(lv); S.seen[k] = 1; if (got) S.got[k] = 1; };

  // ---------- Landkarte ----------
  E.W = 26; E.H = 18;
  E.map = (S, z) => {
    const W = E.W, H = E.H, R = { rng: S.mapSeed * 31 + z * 7919 + 5 }, g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => x < 2 || y < 2 || x > W - 3 || y > H - 3 ? 1 : 0)), ents = [];
    for (let i = 0; i < 22; i++) { const cx = 2 + int(R, W - 4), cy = 2 + int(R, H - 4), n = 3 + int(R, 7); for (let j = 0; j < n; j++) { const x = cx + int(R, 4) - 1, y = cy + int(R, 3) - 1; if (g[y]?.[x] === 0) g[y][x] = 1; } }
    for (let i = 0; i < 3; i++) { const cx = 5 + int(R, W - 10), cy = 4 + int(R, H - 8); for (let y = -1; y < 2; y++) for (let x = -2; x < 3; x++) if (Math.abs(x) + Math.abs(y) < 3) g[cy + y][cx + x] = 3; }
    const clear = (x, y, r = 1, v = 0) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (y + j > 1 && y + j < H - 2 && x + i > 1 && x + i < W - 2 && (v === 2 || g[y + j][x + i] !== 2)) g[y + j][x + i] = v; };
    const carve = (a, b, v) => { let [x, y] = a; let hor = rnd(R) < .5; for (let n = 0; n < 90 && (x !== b[0] || y !== b[1]); n++) { if (rnd(R) < .3) hor = !hor; if (hor && x !== b[0]) x += Math.sign(b[0] - x); else if (y !== b[1]) y += Math.sign(b[1] - y); else x += Math.sign(b[0] - x); for (const [i, j] of [[0, 0], [1, 0], [0, 1]]) if (y + j < H - 2 && x + i < W - 2 && (v || g[y + j][x + i] !== 2)) g[y + j][x + i] = v; } };
    const A = [3, H - 4], way = [A, [8, 4 + int(R, 3)], [13, 11 + int(R, 3)], [18, 6 + int(R, 4)], [W - 5, 4]];
    way.forEach(p => clear(...p)); for (let i = 1; i < way.length; i++) carve(way[i - 1], way[i], 2);
    const put = (k, x, y, o = {}) => { clear(x, y); ents.push({ k, x, y, ...o }); };
    [1, 2, 3].forEach(i => put('walker', way[i][0], way[i][1], { i: i - 1 }));
    put('boss', way[4][0], way[4][1]); put('shop', 6, H - 4); carve([5, H - 4], A, 2);
    const free = () => { for (let n = 0; n < 400; n++) { const x = 3 + int(R, W - 6), y = 3 + int(R, H - 6); if (ents.every(e => Math.abs(e.x - x) + Math.abs(e.y - y) > 3) && Math.abs(x - 3) + Math.abs(y - A[1]) > 3) return [x, y]; } return [12, 8]; };
    for (let i = 0; i < 3; i++) { const p = free(); clear(...p); carve(p, way[1 + i], 0); put('chest', ...p, { i }); }
    for (let i = 0; i < 2; i++) { const p = i ? free() : [4, H - 7]; clear(...p); carve(p, way[i ? 2 : 0], 0); put('folk', ...p, { i }); }
    if (z) put('back', 2, H - 4); if (z < 6) put('gate', W - 3, 4); else put('tower', 13, 4);
    if (z === 6) { carve([13, 5], way[3], 0); clear(13, 4); }
    ents.forEach(e => g[e.y][e.x] = 0); g[A[1]][A[0]] = 2;
    return { g, ents, start: A };
  };
  E.reach = (M, from) => { const s = new Set([from.join()]), q = [from]; while (q.length) { const [x, y] = q.pop(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = [x + i, y + j]; if (!s.has(k.join()) && [0, 2].includes(M.g[k[1]]?.[k[0]])) { s.add(k.join()); if (!M.ents.some(e => e.x === k[0] && e.y === k[1])) q.push(k); } } } return s; };
  E.enter = (S, z, end) => { S.region = z; const M = E.map(S, z); S.pos = end ? { x: E.W - 5, y: 5 } : { x: M.start[0], y: M.start[1] }; E.spawn(S); };
  E.spawn = S => {
    const M = E.map(S, S.region), z = S.region, R = E.reach(M, M.start), cells = shuffle(S, [...R].map(k => k.split(',').map(Number)).filter(([x, y]) => M.ents.every(e => Math.abs(e.x - x) + Math.abs(e.y - y) > 1) && Math.abs(x - S.pos.x) + Math.abs(y - S.pos.y) > 3));
    const local = Object.keys(T.MON).filter(f => T.MON[f].r <= z && T.MON[f].r >= z - 2), own = Object.keys(T.MON).filter(f => T.MON[f].r === z), used = new Set();
    S.wild = cells.slice(0, 7).map(([x, y], i) => { let f; for (let n = 0; n < 9; n++) { f = i < 4 ? pickOf(S, own) : pickOf(S, local); if (!used.has(f)) break; } used.add(f); return { x, y, f, lv: 2 + z * 5 + int(S, 4) }; });
  };

  // ---------- Kampf ----------
  const foe = (S, f, lv, hp, rule = '') => { note(S, f, lv); return { f, lv, n: T.MON[f].n[E.form(lv) - 1], e: T.MON[f].e, hp, max: hp, rule }; };
  const r10 = n => Math.round(n / 10) * 10;
  E.startWild = (S, i) => { const w = S.wild[i]; begin(S, { kind: 'wild', i, who: '' }, [foe(S, w.f, w.lv, r10(E.region(S).hp * (.75 + .3 * rnd(S))))]); };
  E.startWalker = (S, i) => {
    const z = S.region, hp = E.region(S).hp, lv = 4 + z * 5, pool = Object.keys(T.MON).filter(f => T.MON[f].r <= z && T.MON[f].r >= z - 3), R = { rng: S.mapSeed + z * 97 + i * 13 };
    begin(S, { kind: 'walker', i, who: T.WALKERS[z * 3 + i] }, Array.from({ length: i ? 2 : 1 + (z > 0) }, (_, j) => foe(S, pickOf(R, pool), lv + i + j, r10(hp * (.85 + .1 * i + .1 * j)))));
  };
  E.startBoss = S => { const z = S.region, b = E.region(S).boss, n = b.m.length; begin(S, { kind: 'boss', who: b.n }, b.m.map((f, j) => foe(S, f, 7 + z * 5 + j, r10(E.region(S).hp * (j === n - 1 ? 1.7 : 1)), z === 6 ? ['bild', 'schlaf', 'wechsel'][j] : j === n - 1 ? b.rule : ''))); };
  E.startTower = S => { const n = S.tower, hp = T.REGIONS[6].hp * 1.1 * Math.pow(1.22, n), fs = Object.keys(T.MON).filter(f => T.MON[f].r < 9), rs = Object.keys(T.RULES); begin(S, { kind: 'tower', who: `Echo ${n + 1}` }, [0, 1].map(j => foe(S, pickOf(S, fs), 35 + n, r10(hp * (1 + j * .5)), j ? pickOf(S, rs) : ''))); };
  const begin = (S, o, foes) => {
    S.duel = { ...o, foes, at: 0, sta: E.maxSta(S), draw: shuffle(S, S.deck.map(c => c.id)), hand: [], disc: [], turn: 0, used: 0, swaps: 0, traded: 0, bind: {}, fog: {}, shield: false, last: '', skip: 0, sleep: -1, step: 0, fresh: true, cake: false };
    fill(S); if (S.region === 5 && !gear(S, 'lupe')) S.duel.fog[S.duel.hand[0]] = 1; S.won = null;
  };
  E.foe = S => S.duel.foes[S.duel.at];
  const fill = (S, hide) => {
    const D = S.duel, n = E.handSize(S);
    while (D.hand.length < n) { if (!D.draw.length) { if (!D.disc.length) break; D.draw = shuffle(S, D.disc); D.disc = []; } const id = D.draw.pop(); D.hand.push(id); if (hide && !gear(S, 'lupe')) D.fog[id] = 1; }
  };
  const bind = (S, n) => { if (gear(S, 'schere')) return; const D = S.duel; shuffle(S, D.hand.filter(i => !D.bind[i])).slice(0, n).forEach(i => D.bind[i] = 1); };
  E.type = cards => {
    const m = {}; cards.forEach(c => (m[c.r] ||= []).push(c));
    const g = Object.values(m).sort((a, b) => b.length - a.length || b[0].r - a[0].r), five = cards.length === 5, rs = [...new Set(cards.map(c => c.r))].sort((a, b) => a - b), L = g.map(x => x.length);
    const pure = five && cards.every(c => c.s === cards[0].s), str = five && rs.length === 5 && (rs[4] - rs[0] === 4 || rs.join() === '2,3,4,5,14');
    if (L[0] === 5) return ['fuenf', cards]; if (pure && str) return ['reigen', cards]; if (L[0] === 4) return ['vier', g[0]];
    if (L[0] === 3 && L[1] === 2) return ['haus', cards]; if (pure) return ['rein', cards]; if (str) return ['strasse', cards];
    if (five && rs[0] >= 10) return ['gipfel', cards]; if (five && rs.at(-1) <= 6) return ['tal', cards];
    if (L[0] === 3) return ['drei', g[0]]; if (L[0] === 2 && L[1] === 2) return ['zwei', cards.filter(c => m[c.r].length === 2)];
    if (L[0] === 2) return ['paar', g[0]]; return ['hoch', [g[0][0]]];
  };
  // Reine Berechnung: verändert S nicht, liefert jeden Schritt für die Animation
  E.score = (S, ids) => {
    const D = S.duel, F = E.foe(S), all = ids.map(i => E.card(S, i)), [type, cards] = E.type(all), b = E.base(S, type), held = D.hand.filter(i => !ids.includes(i)).map(i => E.card(S, i)), steps = [], z = S.region;
    let k = b.k, s = b.s, f = 1, coins = 0, who = {}; const r = x => Math.round(x * 100) / 100, fm = x => String(r(x)).replace('.', ',');
    const log = (txt, w = who) => steps.push({ w, k, s, txt });
    const c = { S, D, type, cards, all, held, val: E.val, f: 1, k: v => { v *= c.f; k = r(k + v); log(`+${fm(v)} Kraft`); }, s: v => { v *= c.f; s = r(s + v); log(`+${fm(v)} Schwung`); }, x: v => { v = 1 + (v - 1) * c.f; s = r(s * v); log(`×${fm(v)} Schwung`); } };
    const team = (hook, x) => S.team.forEach((m, i) => { const h = T.MON[m.f][hook]; if (!h || i === D.sleep) return; who = { m: i, c: x?.id }; const e = T.MON[m.f].e; c.f = E.scale(m) * (E.beats(e, F.e) ? 1.25 : E.beats(F.e, e) ? .8 : 1); h(c, x); c.f = 1; });
    if (z === 3 && D.turn) { who = { z: 1 }; c.s(2 * D.turn); }
    cards.forEach((x, i) => {
      if (F.rule === 'bild' && x.r > 10 && x.r < 14) return log('blockiert', { c: x.id });
      let n = 1 + (x.g === 'doppel') + (z === 6 && i === cards.length - 1); const weak = E.beats(F.e, x.s);
      while (n--) {
        who = { c: x.id }; c.k(E.val(x) * (weak ? .5 : 1) + (z === 1 && x.s === 1 ? 10 : 0)); if (E.beats(x.s, F.e)) { c.k(10); c.s(1); }
        if (x.g === 'glut') c.k(30); if (x.g === 'wirbel') c.s(4); if (x.g === 'gold') { coins += 2; log('+2 Münzen'); } team('card', x);
      }
    });
    held.forEach(x => { if (x.g === 'treu') { who = { c: x.id }; c.x(1.2); } team('held', x); });
    team('hand');
    if (D.shield) { f *= .7; log('Schild: 70 %', { e: 1 }); }
    if (F.rule === 'wechsel' && D.last === type) { f *= .5; log('Wiederholt: 50 %', { e: 1 }); }
    if (F.rule === 'kurz' && all.length < 5) { f *= .6; log('Zu wenige Karten: 60 %', { e: 1 }); }
    return { type, cards, steps, base: b, k, s, coins, dmg: Math.floor(k * s * f) };
  };
  E.play = (S, ids) => {
    const D = S.duel; if (!D || !ids.length || ids.length > 5 || D.sta < 2 || ids.some(i => D.bind[i] || !D.hand.includes(i))) return null;
    ids = D.hand.filter(i => ids.includes(i)); const F = E.foe(S), R = E.score(S, ids), out = { ...R, ids, scoring: R.cards.map(c => c.id), hp0: F.hp, max: F.max, events: [] }, t = R.type;
    S.coins += R.coins; D.sta -= 2; D.used += 2; D.turn++; D.last = t; D.shield = false; D.traded = 0; D.fresh = false;
    S.played[t] = (S.played[t] || 0) + 1; S.xp[t] = (S.xp[t] || 0) + 1; if (S.xp[t] >= E.need(S, t)) { S.xp[t] = 0; S.lv[t]++; out.events.push(`${T.HANDS[t].n} steigt auf Stufe ${S.lv[t]}`); }
    if (R.dmg > S.best) { S.best = R.dmg; S.bestHand = T.HANDS[t].n; }
    F.hp = Math.max(0, F.hp - R.dmg); D.hand = D.hand.filter(i => !ids.includes(i)); D.disc.push(...ids); D.bind = {}; ids.forEach(i => delete D.fog[i]);
    const like = t === T.MON[F.f].fav || D.cake; if (D.cake) D.cake = false;
    if (D.kind === 'wild' && like && F.hp <= F.max / 2) { out.tame = true; win(S, true); return out; }
    if (!F.hp) { if (D.at === D.foes.length - 1) { win(S); return out; } D.at++; D.sta = Math.min(E.maxSta(S), D.sta + 5); D.fresh = true; D.step = 0; D.sleep = -1; D.last = ''; fill(S); out.next = true; out.events.push(`${E.foe(S).n} tritt an. Du verschnaufst: +5 Ausdauer`); return out; }
    fill(S); const it = E.intent(S); D.step++; out.intent = it;
    if (D.skip) { D.skip--; out.events.push(`${F.n} setzt aus`); }
    else {
      out.events.push(`${F.n}: ${T.INTENTS[it].n}`);
      if (it === 'kratz') D.sta--; if (it === 'fessel') bind(S, 1); if (it === 'fessel2') bind(S, 2); if (it === 'klau') S.coins = Math.max(0, S.coins - 3);
      if (it === 'rast') F.hp = Math.min(F.max, F.hp + Math.round(F.max * .08)); if (it === 'schild') D.shield = true; if (it === 'nebel' && !gear(S, 'lupe')) shuffle(S, D.hand.slice()).slice(0, 2).forEach(i => D.fog[i] = 1);
    }
    if (F.rule === 'schlaf') { D.sleep = (D.sleep + 1) % S.team.length; out.events.push(`${E.name(S.team[D.sleep])} schläft ein`); }
    D.sta = Math.max(0, D.sta); check(S); return out;
  };
  const check = S => { if (S.duel && S.duel.sta < 2 && !S.snacks.includes('beere')) E.lose(S); };
  E.intent = S => { const D = S.duel, F = E.foe(S), a = T.MOVES[F.e]; return a[(D.step + F.lv) % a.length]; };
  E.swapCost = S => { const D = S.duel; return !D.swaps && S.region === 2 ? 0 : E.foe(S).rule === 'zaeh' ? 2 : 1; };
  E.swap = (S, ids) => { const D = S.duel, c = E.swapCost(S); if (!ids.length || ids.length > 5 || D.sta - c < 2 || ids.some(i => D.bind[i] || !D.hand.includes(i))) return false; D.sta -= c; D.used += c; D.swaps++; D.traded += ids.length; D.hand = D.hand.filter(i => !ids.includes(i)); D.disc.push(...ids); ids.forEach(i => delete D.fog[i]); fill(S, E.foe(S).rule === 'blind'); return true; };
  E.useSnack = (S, i, ids) => {
    const key = S.snacks[i], b = T.SNACKS[key], D = S.duel; if (!b) return ''; if (!D) return 'Proviant benutzt du im Kampf.';
    if (b.t && (!ids.length || ids.length > b.t)) return b.t > 1 ? `Wähle zuerst 1 bis ${b.t} Handkarten.` : 'Wähle zuerst genau 1 Handkarte.'; if (key === 'kuchen' && D.kind !== 'wild') return 'Der Kuchen lockt nur wilde Glimmlinge.';
    const cs = b.t ? ids.map(x => E.card(S, x)) : []; if (b.st) cs.forEach(c => c.g = b.st);
    if (key === 'farbe') cs.forEach(c => c.s = T.MON[S.team[0].f].e); if (key === 'wippe') cs.forEach(c => c.r = 16 - c.r); if (key === 'kopie') { const n = mk(S, cs[0].r, cs[0].s, cs[0].g); S.deck.push(n); D.hand.push(n.id); }
    if (key === 'beere') D.sta += 3; if (key === 'kuchen') D.cake = true; if (key === 'besen') { D.bind = {}; D.fog = {}; D.skip = 1; }
    S.snacks.splice(i, 1); check(S); return '';
  };
  E.toss = (S, i) => { S.snacks.splice(i, 1); check(S); };
  E.lose = S => { const n = Math.floor(S.coins * .2); S.coins -= n; S.duel = null; S.lost = n; const M = E.map(S, S.region); S.pos = { x: M.start[0], y: M.start[1] }; };
  E.flee = S => { if (S.duel.kind !== 'wild') return false; S.wild.splice(S.duel.i, 1); S.duel = null; if (S.wild.length < 3) E.spawn(S); return true; };
  E.gain = (S, m, n) => { const a = E.name(m); m.xp += n; let up = 0; while (m.lv < E.cap(S) && m.xp >= E.xpNeed(m)) { m.xp -= E.xpNeed(m); m.lv++; up++; } if (m.lv >= E.cap(S)) m.xp = 0; note(S, m.f, m.lv, 1); return { up, from: a, to: E.name(m) }; };
  const win = (S, tame) => {
    const D = S.duel, k = D.kind, z = S.region, W = S.won = { kind: k, who: D.who, lines: [], evo: [], items: [] }, F = E.foe(S); S.wins++;
    const c = { wild: 3, walker: 9, boss: 20, tower: 14 }[k] + z + Math.floor(D.sta / 2) + (gear(S, 'muenze') ? 3 : 0); S.coins += c; W.lines.push(`+${c} Münzen`);
    if (k === 'boss' && !S.done['b' + z]) { S.done['b' + z] = 1; S.sparks++; W.spark = 1; }
    const xp = { wild: 5, walker: 11, boss: 20, tower: 20 }[k] + z * 2, all = [...S.team];
    all.forEach(m => { const g = E.gain(S, m, xp); if (g.up) W.lines.push(`${g.to} erreicht Stufe ${m.lv}`); if (g.from !== g.to) W.evo.push({ f: m.f, lv: m.lv, from: g.from, to: g.to }); });
    if (tame || (k === 'boss' && z === 6 && W.spark)) {
      const old = [...S.team, ...S.box].find(m => m.f === F.f); W.tame = { f: F.f, lv: F.lv, n: F.n };
      if (old) { E.gain(S, old, 30); W.tame.dup = E.name(old); } else { const m = { f: F.f, lv: Math.min(F.lv, E.cap(S)), xp: 0 }; note(S, m.f, m.lv, 1); if (S.team.length < E.teamMax(S)) S.team.push(m); else { S.box.push(m); W.tame.box = 1; } }
    }
    if (k === 'walker') S.done[`w${z}${D.i}`] = 1; if (k === 'tower') S.tower++; if (k === 'wild') { S.wild.splice(D.i, 1); if (S.wild.length < 3) E.spawn(S); }
    const seen = new Set(), n = k === 'wild' ? 0 : 3; for (let g = 0; W.items.length < n && g < 50; g++) { const it = k === 'boss' && !W.items.length ? gearItem(S) : loot(S), key = it.t + it.id + it.r + it.s; if (!seen.has(key)) { seen.add(key); W.items.push(it); } }
    if (k !== 'wild' || S.wins % 3 === 0) S.shop = null; S.duel = null;
  };
  const snack = S => ({ t: 'snack', id: pickOf(S, Object.keys(T.SNACKS)) }), lesson = S => ({ t: 'lesson', id: rnd(S) < .5 && Object.keys(S.played).length ? pickOf(S, Object.keys(S.played)) : pickOf(S, Object.keys(T.HANDS)) });
  const cardItem = S => ({ t: 'card', r: 2 + int(S, 13), s: int(S, 4), g: pickOf(S, Object.keys(T.STICKER)) }), gearItem = S => { const a = Object.keys(T.GEAR).filter(k => !gear(S, k)); return a.length ? { t: 'gear', id: pickOf(S, a) } : lesson(S); };
  const loot = S => { const x = rnd(S); return x < .38 ? cardItem(S) : x < .65 ? snack(S) : lesson(S); };
  const give = (S, it) => { if (it.t === 'snack') { if (S.snacks.length >= E.snackMax(S)) return 'Deine Proviantdose ist voll.'; S.snacks.push(it.id); } if (it.t === 'lesson') S.lv[it.id]++; if (it.t === 'card') S.deck.push(mk(S, it.r, it.s, it.g)); if (it.t === 'gear') S.gear.push(it.id); return ''; };
  E.take = (S, i) => { if (i >= 0) { const e = give(S, S.won.items[i]); if (e) return e; } S.won = null; return ''; };
  E.chest = (S, i) => { const k = `c${S.region}${i}`; if (S.done[k]) return null; let it = i === 0 ? gearItem(S) : i === 1 ? cardItem(S) : { t: 'coins', id: 8 + S.region * 4 }; if (it.t === 'coins') S.coins += it.id; else give(S, it); S.done[k] = 1; return it; };
  E.canBoss = S => [0, 1, 2].every(i => S.done[`w${S.region}${i}`]);
  E.stock = S => { if (S.shop) return S.shop; const M = S.shop = [], z = S.region, put = (it, p) => { if (!M.some(m => m.t === it.t && m.id === it.id && m.r === it.r && m.s === it.s)) M.push({ ...it, p }); }; for (let g = 0; M.length < 3 && g < 30; g++) { const s = snack(S); put(s, T.SNACKS[s.id].p); } for (let i = 0; i < 2; i++) put(cardItem(S), 8); for (let g = 0; M.length < 7 && g < 30; g++) { const l = lesson(S); put(l, 10 + S.lv[l.id] * 3); } const a = gearItem(S); if (a.t === 'gear') put(a, T.GEAR[a.id].p); return M; };
  E.buy = (S, i) => { const m = S.shop[i]; if (!m || m.sold) return ''; if (S.coins < m.p) return 'Dafür fehlen dir Münzen.'; const e = give(S, m); if (e) return e; S.coins -= m.p; m.sold = 1; return ''; };
  E.sinkCost = S => 6 + (S.sunk || 0) * 2;
  E.sink = (S, id) => { const p = E.sinkCost(S); if (S.coins < p) return 'Dafür fehlen dir Münzen.'; if (S.deck.length <= 24) return 'Dein Deck ist schon sehr klein.'; S.coins -= p; S.sunk = (S.sunk || 0) + 1; S.deck = S.deck.filter(c => c.id !== id); return ''; };
  E.toBox = (S, i) => { if (S.team.length < 2) return 'Einer muss bei dir bleiben.'; S.box.push(...S.team.splice(i, 1)); return ''; };
  E.toTeam = (S, i) => { if (S.team.length >= E.teamMax(S)) return 'Dein Team ist voll.'; S.team.push(...S.box.splice(i, 1)); return ''; };
  E.move = (S, i, d) => { const j = i + d; if (S.team[i] && S.team[j]) [S.team[i], S.team[j]] = [S.team[j], S.team[i]]; };
}
