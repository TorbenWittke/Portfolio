// Tiefenrausch – Spielregeln ohne Oberfläche. Der ganze Lauf S ist reines JSON.
{
  const T = TR, E = TR.E = {};
  const rnd = E.rnd = S => { let t = S.rng = (S.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const int = (S, n) => Math.floor(rnd(S) * n);
  const pickOf = E.pickOf = (S, a) => a[int(S, a.length)];
  const shuffle = (S, a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(S, i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; };
  const mk = (S, r, s, g = null) => ({ id: ++S.uid, r, s, g });
  E.card = (S, id) => S.deck.find(c => c.id === id);
  E.zone = S => T.ZONES[S.zone % 7];
  E.val = c => c.r === 14 ? 15 : c.r;
  E.scale = m => 1 + .6 * (m.l - 1);
  const gear = E.gear = (S, k) => S.gear.includes(k);
  E.handSize = S => (T.BOATS[S.boat].hand || 8) + (gear(S, 'tasche') ? 1 : 0);
  E.slots = S => (T.BOATS[S.boat].slots || 5) + (gear(S, 'kajuete') ? 1 : 0);
  E.bottleSlots = S => gear(S, 'gurt') ? 5 : 3;
  E.maxAir = S => (T.BOATS[S.boat].air || 10) + (gear(S, 'flasche') ? 1 : 0) - (S.zone % 7 === 6 ? 1 : 0) + S.crew.reduce((a, m) => a + (T.CREW[m.id].air?.(m) || 0), 0);
  E.base = (S, t) => { const h = T.HANDS[t], l = S.lv[t] - 1; return { k: h.k + h.dk * l, s: h.s + h.ds * l }; };
  E.need = S => gear(S, 'logbuch') ? 2 : 3;

  E.newRun = (seed, boat, diff) => {
    const b = T.BOATS[boat], S = { seed, rng: hash(seed), uid: 0, boat, diff, zone: 0, step: 0, phase: 'map', pearls: b.pearls || 5, crew: [], gear: [], bottles: [], deck: [], lv: {}, played: {}, xp: {}, bosses: 0, debt: 0, removed: 0, st: { duels: 0, best: 0, bestHand: '' } };
    for (const h in T.HANDS) S.lv[h] = 1;
    for (let s = 0; s < 4; s++) for (let r = 2; r < 15; r++) if (!(b.deck === 'hoch' && r < 5)) S.deck.push(mk(S, r, b.deck === 'zwei' ? (s < 2 ? 0 : 3) : s));
    for (let i = 0; i < (b.bottles || 0); i++) E.bottleGift(S);
    makeMap(S); return S;
  };
  const makeMap = S => {
    const z = E.zone(S), en = shuffle(S, [0, 1, 2]);
    const side = shuffle(S, ['event', 'elite', 'markt']).slice(0, 2);
    S.map = [[{ k: 'duel', e: en[0] }], side.map(k => ({ k, e: en[1] })), [{ k: 'duel', e: en[1] }, { k: 'event' }], [{ k: 'markt' }], [{ k: 'boss' }]];
    if (S.map[1].some(n => n.k === 'elite')) S.map[2][0].e = en[2];
    S.step = 0; S.path = []; S.phase = 'map';
  };
  E.enemy = (S, n) => {
    const z = E.zone(S), d = n.k === 'boss' ? z.boss : z.en[n.e], loop = Math.floor(S.zone / 7);
    const f = { duel: S.step ? 1.15 : .85, elite: 1.6, boss: 2 }[n.k], up = [1, 1.15, 1.15, 1.15, 1.45][S.diff];
    const hp = Math.round(z.hp * Math.pow(300, loop) * f * up / 10) * 10;
    return { n: d[0], a: d[1], i: n.k === 'elite' ? ['biss', ...d[2]] : d[2], hp, rule: d[3], text: d[4] };
  };
  E.go = (S, i) => {
    const n = S.map[S.step]?.[i]; if (S.phase !== 'map' || !n) return;
    S.path[S.step] = i;
    if (n.k === 'markt') { S.phase = 'market'; S.roll = 3; stock(S); }
    else if (n.k === 'event') { S.phase = 'event'; let e; do e = int(S, T.EVENTS.length); while (e === S.lastEv); S.event = S.lastEv = e; }
    else startDuel(S, n);
  };
  const startDuel = (S, n) => {
    const e = E.enemy(S, n);
    S.duel = { kind: n.k, ...e, max: e.hp, air: Math.max(4, E.maxAir(S) - S.debt), draw: shuffle(S, S.deck.map(c => c.id)), hand: [], disc: [], turn: 0, used: 0, swaps: 0, ice: {}, ink: {}, armor: false, last: '', skip: 0, sleep: -1, frugal: 0 };
    if (gear(S, 'speer')) S.duel.hp = Math.round(e.hp * .9);
    S.debt = 0; S.phase = 'duel'; S.crew.forEach(m => { if (m.id === 'qualle') m.v = 0; });
    fill(S); if (S.zone % 7 === 4) freeze(S, 1);
  };
  const fill = (S, hide) => {
    const D = S.duel, n = E.handSize(S), got = [];
    while (D.hand.length < n) {
      if (!D.draw.length) { if (!D.disc.length) break; D.draw = shuffle(S, D.disc); D.disc = []; }
      const id = D.draw.pop(); D.hand.push(id); got.push(id); if (hide && !gear(S, 'brille')) D.ink[id] = 1;
    } return got;
  };
  const freeze = (S, n) => { if (gear(S, 'weste')) return; const D = S.duel; shuffle(S, D.hand.filter(i => !D.ice[i])).slice(0, n).forEach(i => D.ice[i] = 1); };

  E.type = cards => {
    const m = {}; cards.forEach(c => (m[c.r] ||= []).push(c));
    const g = Object.values(m).sort((a, b) => b.length - a.length || b[0].r - a[0].r), five = cards.length === 5;
    const flush = five && cards.every(c => c.s === cards[0].s), rs = [...new Set(cards.map(c => c.r))].sort((a, b) => a - b);
    const str = five && rs.length === 5 && (rs[4] - rs[0] === 4 || rs.join() === '2,3,4,5,14');
    const L = g.map(x => x.length), all = cards;
    if (L[0] === 5) return ['fuenfling', all];
    if (flush && str) return ['strschwarm', all];
    if (L[0] === 4) return ['vierling', g[0]];
    if (L[0] === 3 && L[1] === 2) return ['full', all];
    if (flush) return ['schwarm', all];
    if (str) return ['strasse', all];
    if (five && rs[0] >= 10) return ['flut', all];
    if (five && rs.at(-1) <= 6) return ['ebbe', all];
    if (L[0] === 3) return ['drilling', g[0]];
    if (L[0] === 2 && L[1] === 2) return ['zweipaar', cards.filter(c => m[c.r].length === 2)];
    if (L[0] === 2) return ['paar', g[0]];
    return ['hoch', [g[0][0]]];
  };

  // Reine Berechnung: verändert S nicht und liefert jeden Schritt für die Anzeige
  E.score = (S, ids) => {
    const D = S.duel, all = ids.map(i => E.card(S, i)), [type, cards] = E.type(all), b = E.base(S, type), steps = [];
    const held = D.hand.filter(i => !ids.includes(i)).map(i => E.card(S, i)), z = S.zone % 7;
    let k = b.k, s = b.s, pearls = 0, f = 1, who = null;
    const log = (txt, w = who) => steps.push({ w, k, s, txt });
    const r1 = x => Math.round(x * 100) / 100, fm = x => String(r1(x)).replace('.', ',');
    const c = { S, D, type, cards, all, held, val: E.val, f: 1,
      k: v => { v *= c.f; k = r1(k + v); log(`+${fm(v)} Kraft`); }, s: v => { v *= c.f; s = r1(s + v); log(`+${fm(v)} Sog`); },
      x: v => { v = 1 + (v - 1) * c.f; s = r1(s * v); log(`×${fm(v)} Sog`); } };
    const crew = (hook, x) => S.crew.forEach((m, i) => { const h = T.CREW[m.id][hook]; if (!h || i === D.sleep) return; who = { m: i, c: x?.id }; c.f = E.scale(m); hook === 'hand' ? h(c, m) : h(c, x, m); c.f = 1; });
    if (z === 3 && D.turn) { who = { z: 1 }; c.s(3 * D.turn); }
    cards.forEach((x, i) => {
      if ((D.rule === 'keintang' && x.s === 2) || (D.rule === 'keinbild' && x.r > 10 && x.r < 14)) { log('blockiert', { c: x.id }); return; }
      let n = 1 + (x.g === 'echo') + (z === 5 && i === cards.length - 1);
      while (n--) {
        who = { c: x.id }; c.k(E.val(x) + (z === 1 && x.s === 2 ? 10 : 0));
        if (x.g === 'glut') c.k(30); if (x.g === 'strudel') c.s(4); if (x.g === 'perlmutt') { pearls++; log('+1 Perle'); }
        crew('card', x);
      }
    });
    held.forEach(x => { if (x.g === 'anker') { who = { c: x.id }; c.x(1.25); } crew('held', x); });
    crew('hand');
    const pierce = S.crew.some((m, i) => m.id === 'knallkrebs' && i !== D.sleep);
    if (D.armor && !pierce) { f *= .7; log('Panzer: 70 %', { e: 1 }); }
    if (D.rule === 'wechsel' && D.last === type) { f *= .5; log('Wiederholt: 50 %', { e: 1 }); }
    if (D.rule === 'kalt' && all.length < 5) { f *= .6; log('Zu wenige Karten: 60 %', { e: 1 }); }
    return { type, cards, steps, base: b, k, s, pearls, dmg: Math.floor(k * s * f), ctx: c };
  };

  const canGoOn = S => S.duel.air >= 2 || S.bottles.some(b => b === 'atem' || b === 'harpune');
  E.play = (S, ids) => {
    const D = S.duel; if (S.phase !== 'duel' || !ids.length || ids.length > 5 || D.air < 2 || ids.some(i => D.ice[i] || !D.hand.includes(i))) return null;
    ids = D.hand.filter(i => ids.includes(i));
    const R = E.score(S, ids), out = { ...R, ctx: null, ids, scoring: R.cards.map(c => c.id), hp0: D.hp, events: [] };
    S.crew.forEach((m, i) => { if (i !== D.sleep) T.CREW[m.id].after?.(R.ctx, m); });
    S.pearls += R.pearls; D.air -= 2; D.used += 2; D.turn++; D.last = R.type; D.armor = false;
    S.played[R.type] = (S.played[R.type] || 0) + 1; S.xp[R.type] = (S.xp[R.type] || 0) + 1;
    if (S.xp[R.type] >= E.need(S)) { S.xp[R.type] = 0; S.lv[R.type]++; out.events.push(`${T.HANDS[R.type].n} steigt auf Stufe ${S.lv[R.type]}`); }
    if (R.dmg > S.st.best) { S.st.best = R.dmg; S.st.bestHand = T.HANDS[R.type].n; }
    D.hp = Math.max(0, D.hp - R.dmg); D.hand = D.hand.filter(i => !ids.includes(i)); D.disc.push(...ids); D.ice = {}; ids.forEach(i => delete D.ink[i]);
    if (!D.hp) { win(S); return out; }
    fill(S);
    const it = E.intent(S); out.intent = it; D.step = (D.step || 0) + 1;
    if (D.skip) { D.skip--; out.events.push(`${D.n} setzt aus`); }
    else {
      out.events.push(`${D.n}: ${T.INTENTS[it].n}`);
      if (it === 'biss') D.air -= S.diff >= 3 ? 2 : 1;
      if (it === 'frost') freeze(S, 1); if (it === 'frost2') freeze(S, 2);
      if (it === 'raub') S.pearls = Math.max(0, S.pearls - 2);
      if (it === 'heil') D.hp = Math.min(D.max, D.hp + Math.round(D.max * .08));
      if (it === 'panzer') D.armor = true;
      if (it === 'tinte' && !gear(S, 'brille')) shuffle(S, D.hand.slice()).slice(0, 2).forEach(i => D.ink[i] = 1);
    }
    D.air = Math.max(0, D.air);
    if (D.rule === 'schlaf' && S.crew.length) { D.sleep = (D.sleep + 1) % S.crew.length; out.events.push(`${T.CREW[S.crew[D.sleep].id].n} schläft ein`); }
    airCheck(S, out); return out;
  };
  const airCheck = (S, out) => {
    if (S.duel.air >= 2) return; const i = S.crew.findIndex(m => m.id === 'axolotl');
    if (i >= 0) { S.duel.air += 4; S.crew.splice(i, 1); S.duel.sleep = -1; out?.events.push('Dein Axolotl opfert sich: +4 Luft'); }
    else if (!canGoOn(S)) S.phase = 'over';
  };
  E.intent = S => { const D = S.duel; return D.i[(D.step || 0) % D.i.length]; };
  E.swapCost = S => { const D = S.duel, free = (S.zone % 7 === 2 ? 1 : 0) + S.crew.filter(m => m.id === 'delfin').length; return D.swaps < free ? 0 : D.rule === 'zaeh' ? 2 : 1; };
  E.swapMax = S => gear(S, 'netz') ? 12 : 5;
  E.swap = (S, ids) => {
    const D = S.duel, c = E.swapCost(S); if (S.phase !== 'duel' || !ids.length || ids.length > E.swapMax(S) || D.air - c < 2 || ids.some(i => D.ice[i] || !D.hand.includes(i))) return null;
    D.air -= c; D.used += c; D.swaps++; D.hand = D.hand.filter(i => !ids.includes(i)); D.disc.push(...ids); ids.forEach(i => delete D.ink[i]);
    S.crew.forEach(m => T.CREW[m.id].swap?.(S, m, ids.length)); return fill(S, D.rule === 'blind');
  };
  E.useBottle = (S, i, ids) => {
    const key = S.bottles[i], b = T.BOTTLES[key], D = S.duel; if (!b) return 'Keine Flasche';
    if (S.phase !== 'duel') return 'Flaschen öffnest du im Duell.';
    if (b.t && (!ids.length || ids.length > b.t)) return b.t > 1 ? `Wähle zuerst 1 bis ${b.t} Handkarten.` : 'Wähle zuerst genau 1 Handkarte.';
    const cs = b.t ? ids.map(x => E.card(S, x)) : [];
    if (b.mark) cs.forEach(c => c.g = b.mark);
    if (b.suit !== undefined) cs.forEach(c => c.s = b.suit);
    if (key === 'spiegel') cs.forEach(c => c.r = 16 - c.r);
    if (key === 'zwilling') { const n = mk(S, cs[0].r, cs[0].s, cs[0].g); S.deck.push(n); D.hand.push(n.id); }
    if (key === 'versenken') { drop(S, ids); D.hand = D.hand.filter(x => !ids.includes(x)); fill(S); }
    if (key === 'atem') D.air += 3;
    if (key === 'klar') { D.ice = {}; D.ink = {}; D.skip = 1; }
    S.bottles.splice(i, 1);
    if (key === 'harpune') { D.hp = Math.max(0, D.hp - Math.ceil(D.max * .2)); if (!D.hp) win(S); }
    if (S.phase === 'duel') airCheck(S);
    return '';
  };
  E.toss = (S, i) => { S.bottles.splice(i, 1); if (S.phase === 'duel') airCheck(S); };
  const drop = (S, ids) => { S.deck = S.deck.filter(c => !ids.includes(c.id)); S.removed += ids.length; };

  const win = S => {
    const D = S.duel, k = D.kind; S.st.duels++;
    const R = S.reward = { lines: [] }, add = (n, t) => { if (n) { R.lines.push([t, n]); S.pearls += n; } };
    add({ duel: 4, elite: 6, boss: 8 }[k] - (S.diff >= 2 ? 1 : 0), 'Beute'); add(Math.floor(D.air / 2), 'Restluft');
    if (S.zone % 7 === 6) add(3, 'Hochdruck');
    if (gear(S, 'zucht')) add(Math.min(5, Math.floor(S.pearls / 5)), 'Perlenzucht');
    const p = S.pearls; S.crew.slice().forEach(m => T.CREW[m.id].duelEnd?.(S, m, E.scale(m))); if (S.pearls > p) R.lines.push(['Crew', S.pearls - p]);
    if (k === 'boss') S.bosses++;
    if (k === 'boss' && S.zone === 6) { S.phase = 'won'; }
    else S.phase = 'reward';
    const n = 3 + (gear(S, 'kompass') ? 1 : 0); R.items = []; R.kind = k;
    const seen = new Set();
    for (let g = 0; R.items.length < n && g < 60; g++) {
      const it = k === 'boss' ? gearItem(S) : k === 'elite' ? crewItem(S, .35) : loot(S), key = JSON.stringify(it);
      if (it && !seen.has(key)) { seen.add(key); R.items.push(it); }
    }
  };
  const crewItem = (S, up = 0) => {
    const x = rnd(S) - up * .4, r = x < .05 + .012 * S.zone ? 3 : x < .38 ? 2 : 1;
    return { t: 'crew', id: pickOf(S, Object.keys(T.CREW).filter(k => T.CREW[k].r === r)) };
  };
  const gearItem = S => { const a = Object.keys(T.GEAR).filter(k => !gear(S, k)); return a.length ? { t: 'gear', id: pickOf(S, a) } : crewItem(S, 1); };
  const bottle = S => ({ t: 'bottle', id: pickOf(S, Object.keys(T.BOTTLES)) });
  const lesson = S => { const pl = Object.keys(S.played); return { t: 'lesson', id: rnd(S) < .5 && pl.length ? pickOf(S, pl) : pickOf(S, Object.keys(T.HANDS)) }; };
  const loot = S => { const x = rnd(S); return x < .3 ? { t: 'card', r: 2 + int(S, 13), s: int(S, 4), g: pickOf(S, Object.keys(T.MARKS)) } : x < .6 ? bottle(S) : x < .85 ? lesson(S) : crewItem(S); };
  E.has = (S, id) => S.crew.find(m => m.id === id && m.l < 3);
  E.crewGift = (S, up) => give(S, crewItem(S, up)) === '';
  E.bottleGift = S => give(S, bottle(S)); E.gearGift = S => give(S, gearItem(S));
  const give = (S, it) => {
    if (it.t === 'crew') { const m = E.has(S, it.id); if (m) m.l++; else if (S.crew.length < E.slots(S)) S.crew.push({ id: it.id, l: 1, v: 0 }); else return 'Alle Begleiterplätze sind belegt. Verkaufe zuerst jemanden.'; }
    if (it.t === 'bottle') { if (S.bottles.length >= E.bottleSlots(S)) return 'Kein Platz für weitere Flaschen.'; S.bottles.push(it.id); }
    if (it.t === 'lesson') S.lv[it.id]++;
    if (it.t === 'card') S.deck.push(mk(S, it.r, it.s, it.g));
    if (it.t === 'gear') S.gear.push(it.id);
    return '';
  };
  E.take = (S, i) => { if (S.phase !== 'reward') return ''; if (i >= 0) { const e = give(S, S.reward.items[i]); if (e) return e; } else S.pearls += 2; next(S); return ''; };
  const next = E.next = S => { if (S.step >= 4) { S.zone++; makeMap(S); } else { S.step++; S.phase = 'map'; } S.duel = null; };
  E.endless = S => { S.phase = 'reward'; };

  const price = (S, p) => Math.max(1, Math.round(p * (gear(S, 'marke') ? .8 : 1)));
  E.price = price;
  const stock = S => {
    const M = S.market = [], put = (it, p) => { const k = JSON.stringify([it.t, it.id]); if (M.some(m => JSON.stringify([m.t, m.id]) === k)) return false; M.push({ ...it, p }); return true; };
    const till = (n, f) => { let g = 0; while (n && g++ < 40) if (f()) n--; };
    till(3, () => { const i = crewItem(S); return put(i, T.CREW[i.id].p); });
    till(2, () => put(bottle(S), 3)); till(2, () => put(lesson(S), 4));
    const g = gearItem(S); if (g.t === 'gear') put(g, T.GEAR[g.id].p);
  };
  E.buy = (S, i) => { const m = S.market[i]; if (!m || m.sold) return ''; const p = price(S, m.p); if (S.pearls < p) return 'Dafür fehlen dir Perlen.'; const e = give(S, m); if (e) return e; S.pearls -= p; m.sold = 1; return ''; };
  E.reroll = S => { const p = price(S, S.roll); if (S.pearls < p) return 'Dafür fehlen dir Perlen.'; S.pearls -= p; S.roll++; stock(S); return ''; };
  E.removeCost = S => price(S, 3 + (S.sunk || 0));
  E.buyRemove = S => { const p = E.removeCost(S); if (S.pearls < p) return 'Dafür fehlen dir Perlen.'; S.pearls -= p; S.sunk = (S.sunk || 0) + 1; S.pick = { k: 'remove', n: 1 }; return ''; };
  E.sellPrice = m => Math.max(1, Math.floor(T.CREW[m.id].p * m.l / 2));
  E.sell = (S, i) => { const m = S.crew[i]; if (!m) return; S.pearls += E.sellPrice(m); S.crew.splice(i, 1); if (S.duel) S.duel.sleep = -1; };
  E.move = (S, i, d) => { const j = i + d; if (S.crew[i] && S.crew[j]) [S.crew[i], S.crew[j]] = [S.crew[j], S.crew[i]]; };
  E.choose = (S, i) => { const o = T.EVENTS[S.event].o[i]; if (S.phase !== 'event' || (o[2] && !o[2](S))) return; o[1](S, E); if (!S.pick) next(S); };
  E.finishPick = (S, ids) => {
    const P = S.pick; if (!P || ids.length > P.n) return; S.pick = null;
    if (P.k === 'remove') drop(S, ids);
    if (P.k === 'mark') ids.forEach(i => E.card(S, i).g = P.g);
    if (P.k === 'copy') ids.forEach(i => { const c = E.card(S, i); S.deck.push(mk(S, c.r, c.s, c.g), mk(S, c.r, c.s, c.g)); });
    if (S.phase === 'event') next(S);
  };
}
