// KURZSCHLUSS – Regeln ohne Oberfläche. Der Spielstand S ist reines JSON.
{
  const T = KS, E = T.E = {};
  const rnd = S => { let t = S.rng = (S.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const int = (S, n) => Math.floor(rnd(S) * n), pick = (S, a) => a[int(S, a.length)], mix = (S, a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(S, i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const mk = (S, r, s, g = null) => ({ id: ++S.uid, r, s, g }), up = (S, k) => S.ups.includes(k), r2 = x => Math.round(x * 100) / 100;
  E.card = (S, id) => S.deck.find(c => c.id === id); E.val = c => c.r === 14 ? 15 : c.r; E.up = up;
  E.handSize = S => (T.DECKS[S.kind].hand || 8) + up(S, 'hand'); E.slots = S => 5 + up(S, 'slot'); E.chipMax = S => 2 + up(S, 'tasche');
  E.capMax = S => Math.min(T.DECKS[S.kind].cap || 20, up(S, 'kap') ? 15 : 20); E.sect = S => T.SECT[S.sect % 8];
  E.base = (S, t) => { const h = T.HANDS[t], n = S.lv[t] - 1; return { L: h.l + h.dl * n, V: h.v + h.dv * n }; };
  E.newRun = (seed, kind = 'serie', diff = 0) => {
    const b = T.DECKS[kind], S = { rng: seed | 0, uid: 0, kind, diff, sect: 0, stage: 0, phase: 'wahl', cr: b.cr ?? 5, mods: [], chips: [], ups: [], deck: [], lv: {}, played: {}, cap: 0, ks: false, last: '', bosses: 0, sunk: 0, st: { best: 0, hand: '', shots: 0, ks: 0 } };
    for (const h in T.HANDS) S.lv[h] = 1; for (let s = 0; s < 4; s++) for (let r = 2; r < 15; r++) S.deck.push(mk(S, r, b.two ? s % 2 : s));
    for (let i = 0; i < (b.mods || 0); i++) S.mods.push({ id: pick(S, Object.keys(T.MODS).filter(k => T.MODS[k].r === 1 && !S.mods.some(m => m.id === k))), v: 0 });
    E.roll(S); return S;
  };
  E.roll = S => { S.iso = int(S, T.DECKS[S.kind].two ? 2 : 4); };
  E.goal = (S, risk) => { const loop = Math.floor(S.sect / 8), n = E.sect(S).hp * 1200 ** loop * [1, 1.5, 2.1][S.stage] * (T.DECKS[S.kind].hp || 1) * [1, 1.3, 1.75][S.diff] * (risk ? 1.6 : 1), q = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1); return Math.round(n / q) * q; };
  E.rule = S => S.stage === 2 ? E.sect(S).rule : null;
  E.ruleText = S => T.RULES[E.sect(S).rule].d.replace('{s}', T.SUITS[S.iso].n);
  E.begin = (S, risk) => {
    if (S.phase !== 'wahl') return; const rule = E.rule(S);
    S.duel = { goal: E.goal(S, risk && S.stage < 2), risk: !!risk && S.stage < 2, rule, score: 0, shots: (T.DECKS[S.kind].shots || 4) + up(S, 'schuss') - (rule === 'drossel' ? 1 : 0), swaps: 3 + up(S, 'tausch'), turn: 0, draw: mix(S, S.deck.map(c => c.id)), hand: [], fog: {}, used: {}, dead: rule === 'sabot' && S.mods.length ? 0 : -1 };
    S.phase = 'duel'; fill(S);
  };
  const fill = (S, hide) => { const D = S.duel, got = []; while (D.hand.length < E.handSize(S) && D.draw.length) { const id = D.draw.pop(); D.hand.push(id); got.push(id); if (hide) D.fog[id] = 1; } return got; };
  E.type = cards => {
    const m = {}; cards.forEach(c => (m[c.r] ||= []).push(c)); const g = Object.values(m).sort((a, b) => b.length - a.length || b[0].r - a[0].r), L = g.map(x => x.length), five = cards.length === 5, rs = Object.keys(m).map(Number).sort((a, b) => a - b);
    const fl = five && cards.every(c => c.s === cards[0].s), st = five && rs.length === 5 && (rs[4] - rs[0] === 4 || rs.join() === '2,3,4,5,14');
    if (L[0] === 5) return ['fuenf', cards]; if (fl && st) return ['strfl', cards]; if (L[0] === 4) return ['vier', g[0]]; if (L[0] === 3 && L[1] === 2) return ['haus', cards]; if (fl) return ['flush', cards]; if (st) return ['str', cards];
    if (L[0] === 3) return ['drei', g[0]]; if (L[0] === 2 && L[1] === 2) return ['zwei', cards.filter(c => m[c.r].length === 2)]; if (L[0] === 2) return ['paar', g[0]]; return ['hoch', [g[0][0]]];
  };
  // Welche Fähigkeit hat Platz i? Die Rückkopplung zeigt auf ihren Vorgänger.
  E.real = (S, i) => { while (i > 0 && S.mods[i].id === 'schlange') i--; return S.mods[i]; };
  // Reine Berechnung mit allen Schritten für die Anzeige
  E.score = (S, ids) => {
    const D = S.duel, all = ids.map(i => E.card(S, i)), [type, cards] = E.type(all), b = E.base(S, type), held = D.hand.filter(i => !ids.includes(i)).map(i => E.card(S, i)), steps = []; let { L, V } = b, cr = 0, who = {}, f = 1;
    const fm = x => String(r2(x)).replace('.', ','), log = (k, txt) => steps.push({ ...who, k, txt, L, V });
    const c = { S, D, type, cards, all, held, pair: new Set(all.map(x => x.r)).size < all.length, L: n => { L = r2(L + n); log('L', '+' + fm(n)); }, V: n => { V = r2(V + n); log('V', '+' + fm(n)); }, X: n => { V = r2(V * n); log('X', '×' + fm(n)); } };
    const run = (hook, x) => { for (let q = 0; q < (S.ks ? 2 : 1); q++) S.mods.forEach((m, i) => { if (i === D.dead) return; const R = E.real(S, i), h = T.MODS[R.id][hook]; if (!h) return; who = { m: i, c: x?.id }; hook === 'hand' ? h(c, R) : h(c, x, R); }); };
    cards.forEach((x, i) => {
      if (D.rule === 'isol' && x.s === S.iso || D.rule === 'zensur' && x.r > 10 && x.r < 14) { who = { c: x.id }; log('0', 'blockiert'); return; }
      let n = 1 + (x.g === 'holo'); S.mods.forEach((m, j) => { if (j !== D.dead) n += (T.MODS[E.real(S, j).id].again?.(c, x, i) || 0) * (S.ks ? 2 : 1); });
      while (n--) { who = { c: x.id }; c.L(E.val(x)); if (x.g === 'chrom') c.L(40); if (x.g === 'neon') c.V(5); if (x.g === 'magma') c.X(1.4); if (x.g === 'gold') { cr += 2; log('C', '+2 Credits'); } run('card', x); }
    });
    held.forEach(x => run('held', x)); run('hand'); who = { e: 1 };
    if (S.ks) { V = r2(V * 2); log('K', '×2 Kurzschluss'); }
    if (D.rule === 'schmal' && all.length < 5) { f = .5; log('0', 'Vollast: halber Treffer'); } if (D.rule === 'sperre' && D.used[type]) { f = 0; log('0', 'Handart gesperrt'); }
    return { type, cards, steps, base: b, L, V, cr, dmg: Math.floor(L * V * f), ctx: c };
  };
  E.play = (S, ids) => {
    const D = S.duel; if (S.phase !== 'duel' || !ids.length || ids.length > 5 || D.shots < 1 || ids.some(i => !D.hand.includes(i))) return null;
    const R = E.score(S, ids), out = { ...R, ctx: null, ids, scoring: R.cards.map(c => c.id), ks: S.ks, from: D.score, goal: D.goal, dead: D.dead, ev: [] };
    S.mods.forEach((m, i) => { if (i !== D.dead && m.id !== 'schlange') T.MODS[m.id].after?.(R.ctx, m); });
    S.cr += R.cr; D.shots--; D.turn++; D.used[R.type] = 1; S.last = R.type; S.played[R.type] = (S.played[R.type] || 0) + 1; S.st.shots++; if (S.ks) { S.ks = false; S.cap = 0; S.st.ks++; } else S.cap = Math.min(E.capMax(S), S.cap + R.cards.length);
    if (R.dmg > S.st.best) { S.st.best = R.dmg; S.st.hand = T.HANDS[R.type].n; } D.score += R.dmg; D.hand = D.hand.filter(i => !ids.includes(i)); ids.forEach(i => delete D.fog[i]);
    if (D.score >= D.goal) { out.win = true; win(S); return out; }
    if (D.rule === 'drift') { D.goal = Math.round(D.goal * 1.12); out.ev.push('Das Ziel wächst'); } if (D.rule === 'sabot' && S.mods.length) { D.dead = (D.dead + 1) % S.mods.length; }
    fill(S); if (!D.shots || !D.hand.length) { S.phase = 'aus'; out.lost = true; } return out;
  };
  E.fire = S => { if (S.phase !== 'duel' || S.cap < E.capMax(S)) return false; S.ks = !S.ks; return true; };
  E.swap = (S, ids) => { const D = S.duel; if (S.phase !== 'duel' || !ids.length || ids.length > 5 || !D.swaps || !D.draw.length) return null; D.swaps--; D.hand = D.hand.filter(i => !ids.includes(i)); ids.forEach(i => delete D.fog[i]); S.mods.forEach(m => T.MODS[m.id].swap?.(S, m, ids.length)); return fill(S, D.rule === 'dunkel'); };
  E.useChip = (S, i, ids) => {
    const k = S.chips[i], b = T.CHIPS[k], D = S.duel; if (S.phase !== 'duel') return 'Chips benutzt du während einer Runde.'; if (b.t && (!ids.length || ids.length > b.t)) return b.t > 1 ? `Wähle zuerst 1 bis ${b.t} Handkarten.` : 'Wähle zuerst genau 1 Handkarte.';
    const cs = ids.map(x => E.card(S, x)); if (b.g) cs.forEach(c => { c.g = b.g; }); if (k === 'pol') cs.forEach(c => { c.s = cs[0].s; }); if (k === 'hub') cs.forEach(c => { c.r = Math.min(14, c.r + 1); });
    if (k === 'klon') { const n = mk(S, cs[0].r, cs[0].s, cs[0].g); S.deck.push(n); D.hand.push(n.id); } if (k === 'schred') { S.deck = S.deck.filter(c => !ids.includes(c.id)); D.hand = D.hand.filter(x => !ids.includes(x)); fill(S); } if (k === 'akku') S.cap = E.capMax(S);
    S.chips.splice(i, 1); return '';
  };
  const win = S => {
    const D = S.duel, W = S.pay = { lines: [], boss: S.stage === 2 }, add = (t, n) => { if (n > 0) { W.lines.push([t, n]); S.cr += n; } };
    add(T.STAGE[S.stage] + ' zerstört', [4, 5, 8][S.stage]); add('Hochrisiko', D.risk ? 7 : 0); add('Übrige Zündungen', D.shots); add('Überschuss', Math.min(5, Math.floor((D.score / D.goal - 1) * 2)));
    S.mods.slice().forEach(m => { const n = T.MODS[m.id].end?.(S, m); if (n) W.lines.push([T.MODS[m.id].n, n]); }); if (W.boss) S.bosses++;
    W.final = W.boss && S.sect === 7; S.phase = 'lohn';
  };
  E.toShop = S => { if (S.phase !== 'lohn') return; S.phase = 'markt'; S.rr = 3; S.duel = null; stock(S, 1); };
  E.next = S => { if (S.phase !== 'markt') return; if (++S.stage > 2) { S.stage = 0; S.sect++; E.roll(S); } S.phase = 'wahl'; };
  const modItem = S => { const x = rnd(S), r = x < .06 + S.sect * .012 ? 3 : x < .4 ? 2 : 1, a = Object.keys(T.MODS).filter(k => T.MODS[k].r === r && !S.mods.some(m => m.id === k) && !(S.shop || []).some(i => i.id === k)); const id = pick(S, a.length ? a : Object.keys(T.MODS).filter(k => !S.mods.some(m => m.id === k) && !(S.shop || []).some(i => i.id === k))); return { t: 'mod', id, p: T.MODS[id].p }; };
  const stock = (S, full) => {
    const keep = full ? null : S.shop.find(i => i.t === 'up'); S.shop = []; for (let i = 0; i < 3; i++) S.shop.push(modItem(S)); const ch = mix(S, Object.keys(T.CHIPS)); S.shop.push({ t: 'chip', id: ch[0], p: 3 }, { t: 'chip', id: ch[1], p: 3 });
    const pl = Object.keys(S.played); S.shop.push({ t: 'plan', id: rnd(S) < .55 && pl.length ? pick(S, pl) : pick(S, Object.keys(T.HANDS)), p: 4 }); if (keep) S.shop.push(keep); else { const u = Object.keys(T.UPS).filter(k => !up(S, k)); if (u.length) { const id = pick(S, u); S.shop.push({ t: 'up', id, p: T.UPS[id].p }); } }
  };
  E.price = (S, p) => Math.max(1, Math.round(p * (up(S, 'rabatt') ? .8 : 1)));
  E.buy = (S, i) => { const m = S.shop[i]; if (!m || m.sold) return 'Schon verkauft.'; const p = E.price(S, m.p); if (S.cr < p) return 'Dafür fehlen dir Credits.'; if (m.t === 'mod') { if (S.mods.length >= E.slots(S)) return 'Dein Rack ist voll. Verkaufe zuerst ein Modul.'; S.mods.push({ id: m.id, v: 0 }); } if (m.t === 'chip') { if (S.chips.length >= E.chipMax(S)) return 'Kein Platz für weitere Chips.'; S.chips.push(m.id); } if (m.t === 'plan') S.lv[m.id]++; if (m.t === 'up') S.ups.push(m.id); S.cr -= p; m.sold = 1; return ''; };
  E.reroll = S => { const p = E.price(S, S.rr); if (S.cr < p) return 'Dafür fehlen dir Credits.'; S.cr -= p; S.rr++; stock(S); return ''; };
  E.sinkCost = S => E.price(S, 3 + S.sunk); E.sink = (S, id) => { const p = E.sinkCost(S); if (S.cr < p) return 'Dafür fehlen dir Credits.'; if (S.deck.length <= 12) return 'Dein Deck ist schon sehr klein.'; S.cr -= p; S.sunk++; S.deck = S.deck.filter(c => c.id !== id); return ''; };
  E.sellPrice = m => Math.max(1, Math.floor(T.MODS[m.id].p / 2)); E.sell = (S, i) => { S.cr += E.sellPrice(S.mods[i]); S.mods.splice(i, 1); if (S.duel?.dead >= S.mods.length) S.duel.dead = S.mods.length - 1; }; E.move = (S, i, d) => { const j = i + d; if (S.mods[i] && S.mods[j]) [S.mods[i], S.mods[j]] = [S.mods[j], S.mods[i]]; };
}
