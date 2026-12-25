// Glimmlinge – begehbare Welt auf Canvas: Karte zeichnen, laufen, Wege suchen, Wesen umherstreifen lassen
{
  const T = GL, E = T.E, A = T.A, W = T.W = { on: false }, cv = document.querySelector('#world'), g = cv.getContext('2d'), Z = 48;
  const cache = {}, img = s => cache[s] ||= Object.assign(new Image(), { src: A.obsrc(s) }), dirs = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
  let S, M, ground, held = null, path = [], goal = null, hero = { x: 0, y: 0, fx: 0, fy: 0, t: 1, flip: 1 }, wild = [], zoom = 1, last = 0, sig = '';
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  W.load = s => {
    S = s; const k = S.region + ':' + S.mapSeed; if (k !== sig) { sig = k; M = E.map(S, S.region); paint(); }
    Object.assign(hero, { x: S.pos.x, y: S.pos.y, fx: S.pos.x, fy: S.pos.y, t: 1 }); path = []; goal = null; held = null; W.wilds();
  };
  W.wilds = () => { wild = S.wild.map((w, i) => ({ x: w.x, y: w.y, fx: w.x, fy: w.y, t: 1, w, i, next: performance.now() + 500 + i * 300, flip: 1 })); };
  const paint = () => {
    ground = document.createElement('canvas'); ground.width = E.W * Z; ground.height = E.H * Z; const c = ground.getContext('2d'), z = S.region, [a, b, d] = T.REGIONS[z].g; c.fillStyle = a; c.fillRect(0, 0, ground.width, ground.height);
    for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) { const h = hash(x, y); c.fillStyle = d; if (h > .45 && M.g[y][x] !== 2) { c.globalAlpha = .55; for (let i = 0; i < 3; i++) { c.beginPath(); if (z === 3) c.rect(x * Z + 4 + i * 14, y * Z + 10 + h * 20, 11, 7); else c.ellipse(x * Z + 10 + i * 13, y * Z + 14 + ((h * 97 * (i + 1)) % 1) * 24, z === 4 ? 9 : 3, z === 0 || z === 1 ? 7 : 3, .3, 0, 7); c.fill(); } c.globalAlpha = 1; } }
    for (const [f, grow] of [[d, 5], [b, 0]]) { c.fillStyle = f; for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) if (M.g[y][x] === 2) { c.beginPath(); c.roundRect(x * Z - 7 - grow, y * Z - 7 - grow, Z + 14 + grow * 2, Z + 14 + grow * 2, 17 + grow); c.fill(); } }
    const pond = [['#6cc5e8', '#b9ecf7'], ['#7a5a9c', '#a986c4'], ['#f0a51e', '#ffd05a'], ['#6e8f94', '#93b5b8'], ['#8fc7ff', '#c4e2ff'], ['#2a1c45', '#5e3d7c'], ['#2b2160', '#8a7ae8']][z];
    for (const [f, o, r] of [[d, 6, 24], [pond[0], 0, 20]]) { c.fillStyle = f; for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) if (M.g[y][x] === 3) { c.beginPath(); c.roundRect(x * Z - 3 - o, y * Z - 3 - o, Z + 6 + o * 2, Z + 6 + o * 2, r); c.fill(); } }
    c.strokeStyle = pond[1]; c.lineWidth = 4; c.lineCap = 'round'; for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) if (M.g[y][x] === 3 && hash(x, y) > .35) { c.beginPath(); c.moveTo(x * Z + 12, y * Z + 22); c.quadraticCurveTo(x * Z + 20, y * Z + 15, x * Z + 30, y * Z + 22); c.stroke(); }
  };
  const ent = (x, y) => M.ents.find(e => e.x === x && e.y === y), wi = (x, y) => wild.find(w => w.x === x && w.y === y), open = (x, y) => [0, 2].includes(M.g[y]?.[x]);
  const entSprite = e => { const z = S.region, d = S.done; if (e.k === 'walker') return A.person(['#e0574f', '#5a6be0', '#2f9e6b'][e.i], ['#ffd27a', '#c7e39a', '#ffb3cf'][e.i], (e.i + z) % 4); if (e.k === 'folk') return A.person(['#a06fd0', '#8a5a35'][e.i], ['#fff3dc', '#8fd0e8'][e.i], 1 + (e.i + z) % 3); if (e.k === 'boss') return z === 6 ? A.mon('urglimm', 40) : A.person(...E.region(S).boss.l, 2 + z % 2); if (e.k === 'chest') return A.thing('chest', d[`c${z}${e.i}`]); if (e.k === 'gate') return A.thing('gate', d['b' + z]); return A.thing(e.k); };
  const route = (tx, ty) => {
    const key = (x, y) => y * E.W + x, from = {}, q = [[hero.x, hero.y]]; from[key(hero.x, hero.y)] = -1; let best = null, bd = 1e9;
    while (q.length) { const [x, y] = q.shift(), di = Math.abs(x - tx) + Math.abs(y - ty); if (di < bd) { bd = di; best = [x, y]; } if (!di) break; if ((ent(x, y) || wi(x, y)) && !(x === hero.x && y === hero.y)) continue; for (const [i, j] of Object.values(dirs)) { const nx = x + i, ny = y + j; if (from[key(nx, ny)] !== undefined || !open(nx, ny) || ((ent(nx, ny) || wi(nx, ny)) && !(nx === tx && ny === ty))) continue; from[key(nx, ny)] = key(x, y); q.push([nx, ny]); } }
    const p = []; let k = key(...best); while (from[k] !== -1) { p.unshift([k % E.W, Math.floor(k / E.W)]); k = from[k]; } return p;
  };
  const step = (dx, dy) => {
    const x = hero.x + dx, y = hero.y + dy; if (dx) hero.flip = dx; const e = ent(x, y), w = wi(x, y);
    if (e || w) { path = []; goal = null; held = null; W.hit(e, w); return; }
    if (!open(x, y)) { path = []; goal = null; return; } Object.assign(hero, { fx: hero.x, fy: hero.y, x, y, t: 0 }); S.pos = { x, y }; S.steps++;
  };
  const pt = (o, z) => { const e = o.t < 1 ? o.t : 1; return [(o.fx + (o.x - o.fx) * e) * z, (o.fy + (o.y - o.fy) * e) * z]; };
  let cam = [0, 0];
  const frame = now => {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!W.on || !S) return;
    if (!W.block) {
      if (hero.t < 1) hero.t += dt * 6.2; if (hero.t >= 1) { const o = Math.min(hero.t - 1, .5); hero.t = 1; if (held) { step(...dirs[held]); } else if (path.length) { const [x, y] = path.shift(); step(x - hero.x, y - hero.y); } if (hero.t === 0) hero.t = o; }
      if (W.on && !W.block) for (const w of wild) { if (w.t < 1) w.t = Math.min(1, w.t + dt * 2.4); else if (now > w.next) { w.next = now + 900 + Math.random() * 1700; const [i, j] = Object.values(dirs)[Math.random() * 4 | 0], x = w.x + i, y = w.y + j; if (M.g[y]?.[x] === 0 && !ent(x, y) && !wi(x, y) && !(x === hero.x && y === hero.y) && !(goal && goal[0] === w.x && goal[1] === w.y)) { Object.assign(w, { fx: w.x, fy: w.y, x, y, t: 0 }); w.w.x = x; w.w.y = y; if (i) w.flip = -i; } } }
    }
    const dpr = Math.min(2, devicePixelRatio || 1), vw = innerWidth, vh = innerHeight; if (cv.width !== vw * dpr | 0 || cv.height !== vh * dpr | 0) { cv.width = vw * dpr | 0; cv.height = vh * dpr | 0; }
    zoom = Math.max(vw / (E.W * Z), vh / (E.H * Z), vw < 760 ? 1.05 : 1.35); const [hx, hy] = pt(hero, Z), wv = vw / zoom, hv = vh / zoom;
    cam = [Math.max(0, Math.min(E.W * Z - wv, hx + Z / 2 - wv / 2)), Math.max(-(vw < 760 ? 100 : 80) / zoom, Math.min(E.H * Z - hv + 60 / zoom, hy + Z / 2 - hv / 2))]; g.setTransform(dpr * zoom, 0, 0, dpr * zoom, -cam[0] * zoom * dpr, -cam[1] * zoom * dpr); g.fillStyle = T.REGIONS[S.region].g[2]; g.fillRect(cam[0], cam[1], wv, hv); g.drawImage(ground, 0, 0);
    const list = [], z = S.region;
    for (let y = Math.max(0, cam[1] / Z - 1 | 0); y < Math.min(E.H, (cam[1] + hv) / Z + 2); y++) for (let x = Math.max(0, cam[0] / Z - 1 | 0); x < Math.min(E.W, (cam[0] + wv) / Z + 1); x++) if (M.g[y][x] === 1) { const h = hash(x, y), edge = x < 2 || y < 2 || x > E.W - 3 || y > E.H - 3; list.push([y * Z, () => { const s = edge ? 1.25 : 1.1; g.drawImage(img(A.block(z, h > (edge ? .15 : .45) ? 0 : 1)), x * Z + Z / 2 - 30 * s + (h - .5) * 10, y * Z + Z - 76 * s, 60 * s, 80 * s); }]); }
    const shadow = (x, y, r = 17) => { g.fillStyle = 'rgba(51,32,58,.24)'; g.beginPath(); g.ellipse(x + Z / 2, y + Z - 4, r, 6, 0, 0, 7); g.fill(); };
    const bubble = (x, y, t, c) => { g.font = '800 13px Figtree,sans-serif'; const w = g.measureText(t).width + 14; g.fillStyle = c; g.beginPath(); g.roundRect(x + Z / 2 - w / 2, y, w, 19, 9); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(t, x + Z / 2, y + 14); };
    M.ents.forEach(e => list.push([e.y * Z + 1, () => { const x = e.x * Z, y = e.y * Z, big = ['shop', 'gate', 'tower'].includes(e.k), s = big ? 1.35 : e.k === 'boss' ? 1.15 : .95, bob = ['walker', 'folk', 'boss'].includes(e.k) ? Math.sin(now / 420 + e.x) * 1.5 : 0; shadow(x, y, big ? 30 : 17); if (e.k === 'boss' && z === 6) g.drawImage(img(entSprite(e)), x - 22, y - 44 + bob * 2, 92, 90); else g.drawImage(img(entSprite(e)), x + Z / 2 - 30 * s, y + Z - 77 * s + bob, 60 * s, 80 * s);
      const done = S.done[`w${z}${e.i}`]; if (e.k === 'walker') bubble(x, y - 46, done ? 'Besiegt' : 'Kampf', done ? '#4d7a5a' : '#b83248'); if (e.k === 'boss') bubble(x, y - 58, z === 6 ? 'Urglimm' : 'Hüter', S.done['b' + z] ? '#4d7a5a' : '#8a4b00'); if (e.k === 'shop') bubble(x, y - 74, 'Markt', '#33203a'); if (e.k === 'folk') bubble(x, y - 46, '…', '#33203a'); if (e.k === 'gate') bubble(x, y - 74, T.REGIONS[z + 1].n, '#33203a'); if (e.k === 'tower') bubble(x, y - 76, 'Turm der Echos', '#33203a'); if (e.k === 'back') bubble(x, y - 40, 'Zurück', '#33203a'); }]));
    wild.forEach(w => { const [x, y] = pt(w, Z); list.push([y, () => { const hop = w.t < 1 ? Math.abs(Math.sin(w.t * 6.28)) * 8 : 0, q = 58; shadow(x, y, 16); g.save(); g.translate(x + Z / 2, y + Z - hop); g.scale(w.flip, 1); g.drawImage(img(A.mon(w.w.f, w.w.lv)), -q / 2, -q + 3, q, q * .97); g.restore(); if (!S.got[w.w.f + E.form(w.w.lv)]) bubble(x, y - 24, 'Neu', '#2c7f3b'); }]); });
    { const [x, y] = pt(hero, Z), hop = hero.t < 1 ? Math.abs(Math.sin(hero.t * 3.14)) * 5 : 0; list.push([y + 2, () => { shadow(x, y); g.save(); g.translate(x + Z / 2, y + Z - hop); g.scale(hero.flip, 1); g.rotate(hero.t < 1 ? Math.sin(hero.t * 6.28) * .06 : 0); g.drawImage(img(A.hero()), -29, -74, 58, 77); g.restore(); }]); }
    list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]());
    if (z === 5) { g.fillStyle = 'rgba(35,18,70,.2)'; g.fillRect(cam[0], cam[1], wv, hv); }
    if (path.length) { const [x, y] = path.at(-1); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.ellipse(x * Z + Z / 2, y * Z + Z - 6, 14 + Math.sin(now / 150) * 2, 7, 0, 0, 7); g.stroke(); }
  };
  cv.addEventListener('pointerdown', e => { T.U.start(); if (W.block) return; const px = e.clientX / zoom + cam[0], py = e.clientY / zoom + cam[1]; let x = Math.floor(px / Z), y = Math.floor(py / Z); const near = [...wild, ...M.ents].filter(o => Math.abs(o.x * Z + 24 - px) < 27 && py > o.y * Z - 32 && py < o.y * Z + 52).sort((a, b) => b.y - a.y)[0]; if (near) ({ x, y } = near); goal = [x, y]; held = null; path = route(x, y); });
  const K = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'u', w: 'u', ArrowDown: 'd', s: 'd' };
  addEventListener('keydown', e => { const k = K[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k || !W.on || W.block || e.ctrlKey || e.metaKey) return; e.preventDefault(); T.U.start(); path = []; goal = null; held = k; });
  addEventListener('keyup', e => { if (K[e.key.length === 1 ? e.key.toLowerCase() : e.key] === held) held = null; }); addEventListener('blur', () => { held = null; });
  W.first = () => wild[0];
  W.hold = k => { path = []; goal = null; held = k; };
  requestAnimationFrame(frame);
}
