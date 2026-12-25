// Tiefenrausch – Oberfläche: zeichnet den Zustand S und spielt Züge animiert ab
{
  const T = TR, E = T.E, A = T.A, U = T.U, $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ohne Speicher spielbar */ } };
  const meta = Object.assign({ wins: 0, runs: 0, deep: 0, best: 0, maxDiff: 0, seen: {}, music: .5, sfx: .7, speed: 1, boat: 'moewe', diff: 0, sort: 'r' }, load('tr-meta', {}));
  let S = load('tr-run', null), sel = [], busy = false, shown = new Set(), sceneNow = -1, home = true;
  const save = () => { store('tr-run', S && !S.counted ? S : null); store('tr-meta', meta); };
  const num = n => n >= 1e9 ? n.toExponential(2).replace('.', ',') : (Math.round(n * 10) / 10).toLocaleString('de-DE');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); };
  const desc = (d, m) => d.d.replace(/\{(x?)([\d.]+)\}/g, (_, x, n) => { const f = m ? E.scale(m) : 1; return num2(x ? 1 + (n - 1) * f : n * f); });
  const num2 = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const seen = () => { S?.crew.forEach(m => meta.seen[m.id] = 1); };

  const cardHTML = (c, cls = '', at = '', o = {}) => `<button class="card ${cls} ${o.ink ? 'back' : ''} ${o.ice ? 'ice' : ''}" ${at} aria-label="${o.ink ? 'Verdeckte Karte' : `${T.SUITS[c.s].n} ${T.RANKNAME(c.r)}${c.g ? ', ' + T.MARKS[c.g].n : ''}`}${o.ice ? ', gefroren' : ''}">${o.ink ? '' : A.card(c) + (c.g ? `<span class="g" style="background:${T.MARKS[c.g].c};${c.g === 'anker' ? 'color:#fff' : ''}">${T.MARKS[c.g].n}</span>` : '')}</button>`;
  const info = it => {
    if (it.t === 'crew') { const d = T.CREW[it.id], m = S && E.has(S, it.id); return { im: A.wesen(d.a), n: d.n, d: desc(d, m ? { l: m.l + 1 } : null), k: m ? `Begleiter, steigt auf ${m.l + 1} Sterne` : ['', 'Begleiter', 'Seltener Begleiter', 'Legendärer Begleiter'][d.r], c: 'r' + d.r }; }
    if (it.t === 'bottle') return { im: A.bottle(it.id), ...T.BOTTLES[it.id], k: 'Flaschenpost' };
    if (it.t === 'gear') return { im: A.gear(it.id), ...T.GEAR[it.id], k: 'Ausrüstung' };
    if (it.t === 'lesson') { const h = T.HANDS[it.id]; return { im: A.lesson(it.id), n: h.n, d: `Stufe ${S.lv[it.id]} auf ${S.lv[it.id] + 1}: +${h.dk} Kraft, +${num2(h.ds)} Sog`, k: 'Lehrstunde' }; }
    return { im: cardHTML(it).replace(/button/g, 'span'), n: `${T.SUITS[it.s].n} ${T.RANKNAME(it.r)}`, d: it.g ? T.MARKS[it.g].d : 'Kommt in dein Deck', k: 'Neue Karte' };
  };
  const good = (it, act, foot = '', off) => { const i = info(it); return `<button class="panel good ${i.c || ''}" data-act="${act}" ${off ? 'disabled' : ''}><span class="im">${i.im}</span><b>${i.n}</b><span class="kind">${i.k}</span><span>${i.d}</span>${foot ? `<span class="cost">${foot}</span>` : ''}</button>`; };

  const setScene = z => { if (z !== sceneNow) { sceneNow = z; $('#scene').innerHTML = A.scene(z); } U.zone = z; };
  const head = () => { const z = E.zone(S); return `<header><div class="z"><h2>${z.n}${S.zone > 6 ? ` ${Math.floor(S.zone / 7) + 1}` : ''}</h2><p>${z.rule}</p></div><div class="stat num">${A.pearl}<span id="pearls">${S.pearls}</span></div><button data-act="deck">Deck ${S.deck.length}</button><button data-act="hands">Hände</button><button data-act="menu">Menü</button></header>`; };
  const strip = () => `<div id="strip"><div class="crew">${Array.from({ length: Math.max(E.slots(S), S.crew.length) }, (_, i) => { const m = S.crew[i]; if (!m) return '<div class="mate leer"></div>'; const d = T.CREW[m.id]; return `<button class="mate r${d.r} ${S.duel?.sleep === i ? 'zzz' : ''}" data-act="crew:${i}" aria-label="${d.n}">${A.wesen(d.a)}${m.l > 1 ? `<b>${'★'.repeat(m.l)}</b>` : ''}${d.v ? `<i>${m.v}</i>` : ''}</button>`; }).join('')}</div><div class="bott">${Array.from({ length: E.bottleSlots(S) }, (_, i) => S.bottles[i] ? `<button class="mate" data-act="bottle:${i}" aria-label="${T.BOTTLES[S.bottles[i]].n}">${A.bottle(S.bottles[i])}</button>` : '<div class="mate leer"></div>').join('')}</div></div>`;

  const V = {
    map() {
      const z = E.zone(S), nm = { duel: 'Duell', elite: 'Starkes Duell', event: 'Begegnung', markt: 'Schwarzmarkt', boss: 'Wächter' };
      return `<main class="view"><div class="sign"><h2>${z.n}</h2><p>Zone ${S.zone + 1}${S.zone < 7 ? ' von 7' : ''}, ab ${z.m.toLocaleString('de-DE')} Meter</p></div><div class="map">${S.map.map((r, y) => `<div class="row">${r.map((n, i) => {
        const f = /duel|elite|boss/.test(n.k) ? E.enemy({ ...S, step: y }, n) : null;
        return `<button class="node k-${n.k} ${y === S.step ? 'now' : ''} ${S.path[y] === i ? 'done' : ''}" data-act="go:${i}" ${y !== S.step ? 'disabled' : ''}>${A.node(n.k)}<span>${f ? f.n : nm[n.k]}<small>${f ? `${nm[n.k]}, ${num(f.hp)} Leben${n.k === 'elite' ? ', Beute: Begleiter' : n.k === 'boss' ? `. ${f.text}` : ''}` : n.k === 'markt' ? 'Kaufen und verkaufen' : 'Etwas Unerwartetes'}</small></span></button>`; }).join('')}</div>`).join('')}</div></main>`;
    },
    duel() {
      const D = S.duel, it = T.INTENTS[E.intent(S)], c = E.swapCost(S);
      const ord = D.hand.map(i => E.card(S, i)).sort((a, b) => (D.ink[a.id] || 0) - (D.ink[b.id] || 0) || (meta.sort === 'r' ? b.r - a.r || a.s - b.s : a.s - b.s || b.r - a.r)), n = ord.length;
      const h = `<main class="duel"><section class="panel score"><h3 id="hn"></h3><p class="lv" id="hl"></p><div class="calc"><div class="num"><span id="k">0</span><small>Kraft</small></div><span class="mal">×</span><div class="num"><span id="s">0</span><small>Sog</small></div></div><div class="num" id="total"></div></section>
      <section class="foe ${D.kind}"><div class="fig">${A.wesen(D.a)}</div><div class="panel hp"><h3>${D.n}</h3><div class="bar"><div id="hpb" style="width:${D.hp / D.max * 100}%"></div><span id="hpt">${num(D.hp)} / ${num(D.max)}</span></div>${D.text ? `<p>${D.text}</p>` : ''}${D.armor ? '<p>Gepanzert: dein nächster Treffer wirkt nur zu 70 %.</p>' : ''}</div></section>
      <section class="side"><div class="panel next">${D.skip ? '<b>Setzt aus</b>Nach deinem Zug passiert nichts.' : `<b>Danach: ${it.n}</b>${it.n === 'Biss' && S.diff >= 3 ? 'kostet dich 2 Luft' : it.d}`}</div><div class="panel air"><span class="num">Luft ${D.air}</span><div class="dots">${Array.from({ length: Math.max(D.air, E.maxAir(S)) }, (_, i) => `<i class="${i >= D.air ? 'off' : i >= D.air - 2 ? 'use' : ''}"></i>`).join('')}</div></div></section></main>
      <div class="hand">${ord.map((c, i) => { const t = i - (n - 1) / 2; return `<div class="slot ${shown.has(c.id) ? '' : 'neu'}" style="--a:${(t * 1.6).toFixed(1)}deg;--y:${(t * t * 1.1).toFixed(1)}px">${cardHTML(c, '', `data-act="card:${c.id}" data-c="${c.id}" style="animation-delay:${i * 35}ms"`, { ice: D.ice[c.id], ink: D.ink[c.id] })}</div>`; }).join('')}</div>
      <div class="acts"><button class="btn red" data-act="play">Spielen<small>2 Luft</small></button><button class="btn blue" data-act="swap">Tauschen<small>${c ? c + ' Luft' : 'gratis'}</small></button><button class="btn pale" data-act="sort">Sortieren<small>${meta.sort === 'r' ? 'nach Wert' : 'nach Farbe'}</small></button></div>`;
      shown = new Set(D.hand); return h;
    },
    reward() {
      const R = S.reward; return `<main class="view"><div class="sign"><h2>${R.kind === 'boss' ? 'Wächter bezwungen' : 'Gewonnen'}</h2><p>Nimm eine Sache mit.</p></div><div class="panel lines">${R.lines.map(([t, n]) => `<span>${t} +${n} ${A.pearl}</span>`).join('')}</div><div class="goods">${R.items.map((it, i) => good(it, 'take:' + i)).join('')}</div><div class="bar2"><button class="btn pale" data-act="take:-1">Nichts nehmen, +2 ${A.pearl}</button></div></main>`;
    },
    market() {
      return `<main class="view"><div class="sign"><h2>Schwarzmarkt</h2><p>Gleiche Begleiter verschmelzen und werden stärker.</p></div><div class="goods">${S.market.map((m, i) => { const p = E.price(S, m.p); return good(m, 'buy:' + i, m.sold ? 'Verkauft' : `${p} ${A.pearl}`, m.sold || S.pearls < p); }).join('')}</div><div class="bar2 fest"><button class="btn blue" data-act="reroll" ${S.pearls < E.price(S, S.roll) ? 'disabled' : ''}>Neue Ware, ${E.price(S, S.roll)} ${A.pearl}</button><button class="btn pale" data-act="sink" ${S.pearls < E.removeCost(S) ? 'disabled' : ''}>Karte versenken, ${E.removeCost(S)} ${A.pearl}</button><button class="btn red" data-act="next">Weitertauchen</button></div></main>`;
    },
    event() { const e = T.EVENTS[S.event]; return `<main class="view"><div class="panel event"><div>${A.wesen(e.a)}</div><div><h2>${e.n}</h2><p>${e.t}</p></div><div class="o">${e.o.map((o, i) => `<button class="btn" data-act="opt:${i}" ${o[2] && !o[2](S) ? 'disabled' : ''}>${o[0]}</button>`).join('')}</div></div></main>`; },
    over() { return V.end('Die Luft ist aus', `${S.duel.n} in der Zone ${E.zone(S).n} war stärker.`); },
    won() { return V.end('Der Leviathan schläft', 'Du hast den Grund des Grabens erreicht.', '<button class="btn blue" data-act="endless">Noch tiefer tauchen</button>'); },
    end(t, p, x = '') { return `<main class="view"><div class="sign"><h2>${t}</h2><p>${p}</p></div><div class="panel lines"><span>Zone ${S.zone + 1}</span><span>${S.st.duels} Duelle gewonnen</span><span>Bester Treffer ${num(S.st.best)}${S.st.bestHand ? ` (${S.st.bestHand})` : ''}</span><span>Kennwort ${esc(S.seed)}</span></div><div class="bar2">${x}<button class="btn" data-act="home">Zum Hafen</button></div></main>`; }
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const boatArt = c => `<svg viewBox="0 0 90 60" aria-hidden="true"><g stroke="#10212b" stroke-width="3" stroke-linejoin="round"><path d="M44 36V4L74 34Z" fill="#fff3dc"/><path d="M40 36V12L20 34Z" fill="#ffc933"/><path d="M8 38H84Q78 56 62 56H28Q12 56 8 38Z" fill="${c}"/></g></svg>`;
  const title = () => {
    setScene(0); const go = S && !S.counted;
    app.innerHTML = `<main class="title"><div class="logo"><h1>Tiefenrausch</h1><p>Sieben Zonen, ein Kartendeck, ein Atemzug.</p></div><div class="parade">${['anemone', 'kugel', 'krake', 'schildkroete', 'qualle', 'strandkrabbe', 'schlange'].map(k => `<span>${A.wesen(T.CREW[k].a)}</span>`).join('')}</div>
    <div class="panel start"><div class="boats">${Object.entries(T.BOATS).map(([k, b]) => `<button class="boat" data-act="boat:${k}" aria-pressed="${meta.boat === k}"><span class="im">${boatArt(b.c)}</span><b>${b.n}</b><span>${b.d}</span></button>`).join('')}</div>
    <div class="opts"><div class="lvl"><button data-act="diff:-1" aria-label="Leichter" ${meta.diff ? '' : 'disabled'}>−</button><button data-act="diff:1" aria-label="Schwerer" ${meta.diff < meta.maxDiff ? '' : 'disabled'}>+</button><span>${T.LEVELS[meta.diff]}${meta.maxDiff < 4 && meta.diff === meta.maxDiff ? '. Ein Sieg schaltet die nächste frei.' : ''}</span></div><label>Kennwort (optional) <input type="text" id="seed" maxlength="20" autocomplete="off"></label></div>
    <div class="bar2">${go ? `<button class="btn red" data-act="resume">Weiterspielen, Zone ${S.zone + 1}</button>` : ''}<button class="btn ${go ? '' : 'red'}" data-act="new">Neuer Tauchgang</button><button class="btn pale" data-act="help">So geht’s</button><button class="btn pale" data-act="coll">Sammlung</button><button class="btn pale" data-act="sets">Ton und Tempo</button></div></div></main>`;
  };
  const render = () => {
    if (home) return title();
    if (!V[S.phase]) return; seen(); setScene(S.zone % 7);
    if (/over|won/.test(S.phase) && !S.counted) { if (S.phase === 'won') { meta.wins++; meta.maxDiff = Math.max(meta.maxDiff, Math.min(4, S.diff + 1)); U.play('win'); } else U.play('lose'); meta.deep = Math.max(meta.deep, S.zone + 1); meta.best = Math.max(meta.best, S.st.best); S.counted = 1; }
    if (S.phase !== 'duel') shown = new Set();
    sel = sel.filter(i => S.duel?.hand.includes(i));
    app.innerHTML = head() + strip() + V[S.phase](); save();
    if (S.phase === 'duel') mark(); if (S.pick && !dlg.open) pickDlg();
  };
  const mark = () => {
    const D = S.duel; document.querySelectorAll('.hand .card').forEach(b => b.classList.toggle('sel', sel.includes(+b.dataset.c)));
    const hid = sel.some(i => D.ink[i]), ok = sel.length && sel.length < 6;
    if (ok && !hid) { const t = E.type(D.hand.filter(i => sel.includes(i)).map(i => E.card(S, i)))[0], b = E.base(S, t); $('#hn').textContent = T.HANDS[t].n; $('#hl').textContent = `Stufe ${S.lv[t]}, Übung ${S.xp[t] || 0} von ${E.need(S)}`; $('#k').textContent = num(b.k); $('#s').textContent = num(b.s); }
    else { $('#hn').textContent = hid ? 'Verdeckt' : 'Wähle Karten'; $('#hl').textContent = sel.length > 5 ? 'Höchstens 5 Karten spielen' : 'Bis zu 5 Karten'; $('#k').textContent = $('#s').textContent = hid ? '?' : '0'; }
    $('[data-act=play]').disabled = !ok || D.air < 2; $('[data-act=swap]').disabled = !sel.length || sel.length > E.swapMax(S) || D.air - E.swapCost(S) < 2;
  };
  const pop = (el, t, cls = '') => { if (!el) return; const r = el.getBoundingClientRect(), p = document.createElement('div'); p.className = 'pop ' + cls; p.textContent = t; p.style.left = Math.max(60, Math.min(innerWidth - 60, r.x + r.width / 2)) + 'px'; p.style.top = Math.max(70, r.y + (cls.includes('big') ? r.height / 2 : 4)) + 'px'; document.body.append(p); setTimeout(() => p.remove(), 1200); };
  const bump = el => { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };

  const play = async () => {
    const out = E.play(S, sel); if (!out) return; busy = true; save(); const sp = meta.speed;
    document.querySelectorAll('.acts .btn').forEach(b => b.disabled = true);
    out.ids.filter(i => !out.scoring.includes(i)).forEach(i => $(`[data-c="${i}"]`)?.classList.add('dim'));
    $('#hn').textContent = T.HANDS[out.type].n; $('#k').textContent = num(out.base.k); $('#s').textContent = num(out.base.s); await wait(260 / sp);
    let n = 0; for (const q of out.steps) {
      const w = q.w || {}, el = w.m !== undefined ? document.querySelectorAll('.crew .mate')[w.m] : w.c ? $(`[data-c="${w.c}"]`) : w.e ? $('.hp') : $('header .z');
      if (w.c && w.m !== undefined) bump($(`[data-c="${w.c}"]`)); bump(el); const x = q.txt[0] === '×' || w.e; pop(el, q.txt, x ? 'x' : '');
      $('#k').textContent = num(q.k); $('#s').textContent = num(q.s); U.play(x ? 'mult' : 'card', n); n++; await wait(Math.max(70, 330 - n * 9) / sp);
    }
    $('#total').textContent = num(out.dmg); await wait(300 / sp);
    out.ids.forEach(i => $(`[data-c="${i}"]`)?.parentElement.classList.add('weg'));
    const foe = $('.foe'); foe.classList.add('hit'); U.play('hit'); pop($('.fig'), num(out.dmg), 'big');
    const left = Math.max(0, out.hp0 - out.dmg); $('#hpb').style.width = left / S.duel.max * 100 + '%'; $('#hpt').textContent = `${num(left)} / ${num(S.duel.max)}`; await wait(850 / sp);
    if (out.intent) { foe.classList.remove('hit'); foe.classList.add('act'); if (out.intent !== 'lauern') U.play('bad'); } else U.play('win');
    if (out.events.length) toast(out.events.join('. ')); await wait((out.events.length ? 650 : 300) / sp);
    sel = []; busy = false; render();
  };
  const swap = async () => { const ids = sel.slice(), r = E.swap(S, ids); if (!r) return; busy = true; save(); U.play('swap'); ids.forEach(i => $(`[data-c="${i}"]`)?.parentElement.classList.add('weg')); await wait(240 / meta.speed); sel = []; busy = false; render(); };

  const open = h => { dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
  const close = '<button class="btn pale" data-act="close">Schließen</button>';
  let pk = [];
  const pickDlg = () => { const P = S.pick; pk = []; const cs = S.deck.slice().sort((a, b) => a.s - b.s || a.r - b.r); open(`<h2>${{ remove: 'Karten versenken', mark: `Mit ${T.MARKS[P.g]?.n} gravieren`, copy: 'Karte zweimal kopieren' }[P.k]}</h2><p>Wähle bis zu ${P.n}.</p><div class="bar2" style="margin:12px 0"><button class="btn red" data-act="pickok">Fertig</button></div><div class="deck">${cs.map(c => cardHTML(c, '', `data-act="pick:${c.id}"`)).join('')}</div>`); };
  dlg.addEventListener('cancel', e => { if (S?.pick) e.preventDefault(); });
  dlg.addEventListener('click', e => { if (e.target === dlg && !S?.pick) dlg.close(); });

  const X = {
    boat: k => { meta.boat = k; title(); }, diff: d => { meta.diff = Math.max(0, Math.min(meta.maxDiff, meta.diff + +d)); title(); },
    new: () => { if (S && !S.counted && !X.sure) { open(`<h2>Neu anfangen?</h2><p>Dein laufender Tauchgang in Zone ${S.zone + 1} geht dabei verloren.</p><div class="bar2"><button class="btn red" data-act="fresh">Neu anfangen</button>${close}</div>`); return; } X.fresh(); },
    fresh: () => { const s = $('#seed')?.value.trim() || Math.random().toString(36).slice(2, 8).toUpperCase(); dlg.close(); S = E.newRun(s, meta.boat, meta.diff); meta.runs++; home = false; render(); if (meta.runs === 1) X.help(); },
    resume: () => { home = false; render(); }, home: () => { dlg.close(); if (S?.counted) S = null; home = true; save(); title(); },
    go: i => { E.go(S, +i); sel = []; render(); }, opt: i => { E.choose(S, +i); render(); }, next: () => { E.next(S); render(); },
    endless: () => { S.counted = 0; E.endless(S); render(); },
    take: i => { const e = E.take(S, +i); if (e) return toast(e); U.play('buy'); render(); },
    buy: i => { const e = E.buy(S, +i); if (e) return toast(e); U.play('buy'); render(); }, reroll: () => { const e = E.reroll(S); e ? toast(e) : render(); }, sink: () => { const e = E.buyRemove(S); e ? toast(e) : render(); },
    card: id => { id = +id; if (S.duel.ice[id]) return toast('Diese Karte ist bis nach deinem nächsten Zug gefroren.'); const i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else if (sel.length < Math.max(5, E.swapMax(S))) sel.push(id); else return toast('Mehr als 5 Karten gehen nicht.'); U.play('pick'); mark(); },
    play, swap, sort: () => { meta.sort = meta.sort === 'r' ? 's' : 'r'; render(); },
    crew: i => { i = +i; const m = S.crew[i], d = T.CREW[m.id]; open(`<div class="im">${A.wesen(d.a)}</div><h2>${d.n} ${'★'.repeat(m.l)}</h2><p>${desc(d, m)}</p>${d.v ? `<p>Zähler: ${m.v} ${d.v}</p>` : ''}<p>Die Crew wirkt von links nach rechts.</p><div class="bar2"><button class="btn blue" data-act="mv:${i}:-1" ${i ? '' : 'disabled'}>Nach links</button><button class="btn blue" data-act="mv:${i}:1" ${i < S.crew.length - 1 ? '' : 'disabled'}>Nach rechts</button><button class="btn red" data-act="sell:${i}">Verkaufen, +${E.sellPrice(m)} ${A.pearl}</button>${close}</div>`); },
    mv: (i, d) => { E.move(S, +i, +d); if (S.duel) S.duel.sleep = S.duel.sleep === +i ? +i + +d : S.duel.sleep === +i + +d ? +i : S.duel.sleep; render(); X.crew(+i + +d); }, sell: i => { E.sell(S, +i); dlg.close(); U.play('buy'); render(); },
    bottle: i => { const k = S.bottles[+i], b = T.BOTTLES[k]; open(`<div class="im">${A.bottle(k)}</div><h2>${b.n}</h2><p>${b.d}</p><p>${S.phase === 'duel' ? b.t ? `Ausgewählt: ${sel.length} von höchstens ${b.t} Handkarten.` : '' : 'Flaschen öffnest du im Duell.'}</p><div class="bar2"><button class="btn red" data-act="use:${i}" ${S.phase === 'duel' ? '' : 'disabled'}>Öffnen</button><button class="btn blue" data-act="toss:${i}">Wegwerfen</button>${close}</div>`); },
    use: i => { const e = E.useBottle(S, +i, sel); dlg.close(); if (e) return toast(e); sel = []; U.play('buy'); render(); }, toss: i => { E.toss(S, +i); dlg.close(); render(); },
    pick: id => { id = +id; const i = pk.indexOf(id); if (i >= 0) pk.splice(i, 1); else if (pk.length < S.pick.n) pk.push(id); dlg.querySelectorAll('.card').forEach(b => b.classList.toggle('sel', pk.includes(+b.dataset.act.slice(5)))); },
    pickok: () => { E.finishPick(S, pk); dlg.close(); render(); },
    deck: () => { const D = S.phase === 'duel' && S.duel, cs = S.deck.slice().sort((a, b) => a.s - b.s || b.r - a.r), hid = D ? c => !D.draw.includes(c.id) && !D.ink[c.id] : () => false; open(`<h2>Dein Deck</h2><p>${S.deck.length} Karten${D ? `, davon ${D.draw.length} noch im Stapel. Blasse Karten sind schon gezogen.` : '.'}</p>${S.gear.length ? `<p>Ausrüstung: ${S.gear.map(g => `${T.GEAR[g].n} (${T.GEAR[g].d.replace(/\.$/, '')})`).join(', ')}</p>` : ''}<div class="deck" style="margin:12px 0">${cs.map(c => cardHTML(c, hid(c) ? 'out' : '')).join('')}</div>${close}`); },
    hands: () => open(`<h2>Handarten</h2><p>Jeder ${E.need(S)}. Einsatz hebt eine Handart um eine Stufe.</p><table class="hands">${Object.entries(T.HANDS).map(([k, h]) => { const b = E.base(S, k); return `<tr><td>${h.n}<small>${h.d}</small></td><td>Stufe ${S.lv[k]}<small>Übung ${S.xp[k] || 0} von ${E.need(S)}</small></td><td class="v">${num(b.k)} × ${num(b.s)}</td></tr>`; }).join('')}</table><div class="bar2">${close}</div>`),
    help: () => open(`<h2>So geht’s</h2><div class="sets"><p>Spiele Pokerhände, um Meereswesen zu besiegen. Der Schaden ist Kraft mal Sog. Jede gewertete Karte gibt ihren Wert als Kraft, Bildkarten 11 bis 13, das Ass 15.</p><p>Luft ist dein Vorrat: Spielen kostet 2, Tauschen meist 1. Unter 2 Luft ist der Tauchgang vorbei. Restluft bringt Perlen.</p><p>Nach jedem Zug handelt der Gegner. Neben ihm steht vorher, was er tun wird.</p><p>Begleiter verstärken deine Hände und wirken von links nach rechts. Holst du denselben noch einmal, steigt er bis auf drei Sterne.</p><p>Flaschenpost verändert Karten im Duell: erst Handkarten wählen, dann die Flasche öffnen.</p><p>Tasten: 1 bis 9 wählen Karten, Eingabe spielt, T tauscht, S sortiert.</p></div><div class="bar2"><button class="btn red" data-act="close">Abtauchen</button></div>`),
    coll: () => open(`<h2>Sammlung</h2><p>${Object.keys(meta.seen).length} von ${Object.keys(T.CREW).length} Begleitern entdeckt. ${meta.runs} Tauchgänge, ${meta.wins} Siege, tiefste Zone ${meta.deep}, bester Treffer ${num(meta.best)}.</p><div class="coll" style="margin:12px 0">${Object.entries(T.CREW).map(([k, d]) => meta.seen[k] ? `<div>${A.wesen(d.a)}<b>${d.n}</b>${desc(d)}</div>` : `<div class="no">${A.wesen(d.a)}<b>Unentdeckt</b></div>`).join('')}</div>${close}`),
    sets: () => open(`<h2>Ton und Tempo</h2><div class="sets"><label>Musik<input type="range" id="music" min="0" max="1" step=".05" value="${meta.music}"></label><label>Geräusche<input type="range" id="sfx" min="0" max="1" step=".05" value="${meta.sfx}"></label><label>Tempo<input type="range" id="speed" min="1" max="4" step="1" value="${meta.speed}"></label></div><div class="bar2">${close}</div>`),
    menu: () => open(`<h2>Pause</h2><p>Dein Tauchgang wird automatisch gespeichert.</p><div class="bar2"><button class="btn red" data-act="close">Weiter</button><button class="btn pale" data-act="help">So geht’s</button><button class="btn pale" data-act="sets">Ton und Tempo</button><button class="btn pale" data-act="coll">Sammlung</button><button class="btn blue" data-act="home">Zum Hafen</button></div>`),
    close: () => dlg.close()
  };
  document.addEventListener('click', e => { U.start(); const b = e.target.closest('[data-act]'); if (!b || b.disabled || busy) return; const [a, ...p] = b.dataset.act.split(':'); X[a](...p); });
  document.addEventListener('input', e => { const k = e.target.id; if (/^(music|sfx|speed)$/.test(k)) { meta[k] = +e.target.value; U.music = meta.music; U.sfx = meta.sfx; U.apply(); store('tr-meta', meta); } });
  document.addEventListener('keydown', e => {
    if (home || busy || dlg.open || S.phase !== 'duel' || e.ctrlKey || e.metaKey) return; const c = document.querySelectorAll('.hand .card')[e.key - 1], a = { Enter: 'play', t: 'swap', T: 'swap', s: 'sort', S: 'sort' }[e.key];
    if (c) c.click(); else if (a && !(e.key === 'Enter' && e.target.closest?.('button:not(.card)'))) { e.preventDefault(); $(`[data-act=${a}]`).click(); }
  });

  // Aufsteigende Blasen; in tiefen Zonen als leuchtendes Plankton
  const cv = $('#bubbles'), g = cv.getContext('2d'), size = () => { cv.width = innerWidth; cv.height = innerHeight; }; size(); addEventListener('resize', size);
  const B = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), r: 2 + Math.random() * 7, v: .0004 + Math.random() * .0011 }));
  const draw = () => { g.clearRect(0, 0, cv.width, cv.height); const glow = ['', '', '', '#ffb03b', '', '#7dffea', '#ff6a5a'][U.zone]; B.forEach(b => { b.y -= b.v; if (b.y < -.03) { b.y = 1.03; b.x = Math.random(); } g.beginPath(); g.arc((b.x + Math.sin(b.y * 14 + b.r) * .008) * cv.width, b.y * cv.height, glow ? b.r * .5 : b.r, 0, 7); if (glow) { g.fillStyle = glow; g.globalAlpha = .75; g.fill(); } else { g.strokeStyle = '#fff'; g.globalAlpha = .6; g.lineWidth = 2; g.stroke(); } }); g.globalAlpha = 1; };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) draw(); else (function loop() { draw(); requestAnimationFrame(loop); })();
  U.music = meta.music; U.sfx = meta.sfx;
  window.claude?.hot?.snapshot?.(() => ({ home })); if (window.claude?.hot?.data && S && !S.counted) home = window.claude.hot.data.home ?? true;
  render();
}
