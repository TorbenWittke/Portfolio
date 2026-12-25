// Aschenwild – begehbare Welt auf Canvas: Karte zeichnen, laufen, Wege suchen, Wesen umherstreifen lassen
{
  const T = GL, E = T.E, A = T.A, W = T.W = { on: false }, cv = document.querySelector('#world'), g = cv.getContext('2d'), Z = 48;
  const cache = {}, img = s => { let c = cache[s]; if (!c) { c = cache[s] = document.createElement('canvas'); c.width = c.height = 1; const i = new Image(); i.onload = () => { const k = 230 / i.height; c.width = i.width * k; c.height = 230; c.getContext('2d').drawImage(i, 0, 0, c.width, 230); }; i.src = A.obsrc(s); } return c; }, dirs = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
  let S, M, ground, held = null, path = [], goal = null, hero = { x: 0, y: 0, fx: 0, fy: 0, t: 1, flip: 1 }, wild = [], zoom = 1, last = 0, sig = '';
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  W.load = s => {
    S = s; const k = S.region + ':' + S.mapSeed; if (k !== sig) { sig = k; M = E.map(S, S.region); paint(); }
    Object.assign(hero, { x: S.pos.x, y: S.pos.y, fx: S.pos.x, fy: S.pos.y, t: 1 }); path = []; goal = null; held = null; W.wilds();
  };
  W.wilds = () => { wild = S.wild.map((w, i) => ({ x: w.x, y: w.y, fx: w.x, fy: w.y, t: 1, w, i, next: performance.now() + 500 + i * 300, flip: 1 })); };
  const POND = [['#0f1a1c', '#54706f'], ['#0b100c', '#4d5f45'], ['#2c2016', '#8a6a42'], ['#3a1408', '#ff7a2e'], ['#8fb0c4', '#e4f1f8'], ['#0b0814', '#5d4a86'], ['#4a1206', '#ff6a26']];
  const paint = () => {
    ground = document.createElement('canvas'); ground.width = E.W * Z; ground.height = E.H * Z; const c = ground.getContext('2d'), z = S.region, [a, b, d] = T.REGIONS[z].g, GW = ground.width, GH = ground.height; let n = 1; const r = (p = 1) => hash(n++, 7.3) * p;
    const blot = (x, y, w, f, o) => { c.globalAlpha = o; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, w, w * (.45 + r(.4)), r(3), 0, 7); c.fill(); }, each = (v, f) => { for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) if (M.g[y][x] === v) f(x * Z + Z / 2, y * Z + Z / 2, x, y); };
    c.fillStyle = a; c.fillRect(0, 0, GW, GH); for (let i = 0; i < 420; i++) blot(r(GW), r(GH), 14 + r(50), i % 3 ? d : b, .1);
    const strokes = (k, f, o, up) => { c.strokeStyle = f; c.lineWidth = 1.1; for (let i = 0; i < k; i++) { const x = r(GW), y = r(GH); c.globalAlpha = o * (.4 + r(.6)); c.beginPath(); c.moveTo(x, y); c.lineTo(x + r(6) - 3, y - (up ? 4 + r(7) : r(3) - 1.5)); c.stroke(); } }; strokes(5200, d, .8, z < 2); strokes(3200, b, .55, z < 2);
    const blob = (v, R, f, k = 7) => each(v, (x, y) => { c.globalAlpha = 1; c.fillStyle = f; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); for (let i = 0; i < k; i++) { c.beginPath(); c.arc(x + r(30) - 15, y + r(30) - 15, R * (.55 + r(.35)), 0, 7); c.fill(); } });
    blob(2, 32, d); blob(2, 27, b); each(2, (x, y) => { for (let i = 0; i < 9; i++) blot(x + r(50) - 25, y + r(50) - 25, 1.5 + r(5), i % 3 ? a : d, .4); });
    blob(3, 33, d); n = 9000; blob(3, 29, POND[z][0]); each(3, (x, y) => { c.strokeStyle = POND[z][1]; c.lineWidth = z === 3 || z === 6 ? 2 : 1.1; for (let i = 0; i < 3; i++) { const u = x + r(34) - 17, v = y + r(34) - 17; c.globalAlpha = .25 + r(.45); c.beginPath(); c.moveTo(u - 9, v); c.quadraticCurveTo(u, v - 3 + r(6), u + 9 + r(8), v + r(3)); c.stroke(); } }); c.globalAlpha = 1;
  };
  const ent = (x, y) => M.ents.find(e => e.x === x && e.y === y), wi = (x, y) => wild.find(w => w.x === x && w.y === y), open = (x, y) => [0, 2].includes(M.g[y]?.[x]);
  const entSprite = e => { const z = S.region, d = S.done; return e.k === 'walker' ? A.walker(e.i, z) : e.k === 'folk' ? A.folk(e.i, z) : e.k === 'boss' ? A.keeper(z) : e.k === 'chest' ? A.thing('chest', d[`c${z}${e.i}`]) : e.k === 'gate' ? A.thing('gate', d['b' + z]) : A.thing(e.k); };
  const dark = document.createElement('canvas'), dg = dark.getContext('2d');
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
    for (let y = Math.max(0, cam[1] / Z - 1 | 0); y < Math.min(E.H, (cam[1] + hv) / Z + 2); y++) for (let x = Math.max(0, cam[0] / Z - 1 | 0); x < Math.min(E.W, (cam[0] + wv) / Z + 1); x++) if (M.g[y][x] === 1) { const h = hash(x, y), edge = x < 2 || y < 2 || x > E.W - 3 || y > E.H - 3; list.push([y * Z, () => { const s = edge ? .86 : .74, k = h > (edge ? .12 : .4) ? 0 : 1; g.drawImage(img(A.block(z, k, h * 40 % 4 | 0)), x * Z + Z / 2 - 60 * s + (h - .5) * 14, y * Z + Z - 172 * s, 120 * s, 196 * s); }]); }
    const L = [], glow = (x, y, r, w = 1) => L.push([x + Z / 2, y + Z / 2, r, w]);
    const shadow = (x, y, r = 17) => { g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(x + Z / 2, y + Z - 3, r, 5.5, 0, 0, 7); g.fill(); };
    const tags = [], bubble = (x, y, t, c) => tags.push([x + Z / 2, y, t, c]);
    M.ents.forEach(e => { const x = e.x * Z, y = e.y * Z, big = ['shop', 'gate', 'tower'].includes(e.k), man = ['walker', 'folk', 'boss'].includes(e.k), king = e.k === 'boss' && z === 6; glow(x, y, { shop: 130, tower: 110, boss: 120, gate: 100, folk: 78, walker: 78 }[e.k] || 60, big || e.k === 'boss' ? .85 : .6);
      list.push([y + 1, () => { shadow(x, y, big ? 30 : 15); const im = img(entSprite(e)); if (king) g.drawImage(im, x - 40, y - 72, 128, 117); else if (man) { const h = e.k === 'boss' ? 92 : 78; g.drawImage(im, x + Z / 2 - h * .287, y + Z - h * .97, h * .575, h); } else { const h = { shop: 104, gate: 112, tower: 150, chest: 66, back: 72 }[e.k]; g.drawImage(im, x + Z / 2 - h * .341, y + Z - h * .966, h * .682, h); } }]);
      const done = S.done[`w${z}${e.i}`]; if (e.k === 'walker') bubble(x, y - 50, done ? 'Besiegt' : T.WALKERS[z * 3 + e.i], done ? '#8b857a' : '#ff8d6b'); if (e.k === 'boss') bubble(x, y - (king ? 72 : 64), king ? 'Aschenkönig' : 'Wächter', S.done['b' + z] ? '#8b857a' : '#f2c46d'); if (e.k === 'shop') bubble(x, y - 62, 'Händler', '#e9dfcb'); if (e.k === 'gate') bubble(x, y - 82, T.REGIONS[z + 1].n, '#e9dfcb'); if (e.k === 'tower') bubble(x, y - 116, 'Turm der Echos', '#e9dfcb'); if (e.k === 'back') bubble(x, y - 34, 'Zurück', '#e9dfcb'); });
    wild.forEach(w => { const [x, y] = pt(w, Z), nu = !S.got[w.w.f + E.form(w.w.lv)]; glow(x, y, 74, .62); list.push([y, () => { const sway = w.t < 1 ? Math.sin(w.t * 12.6) * 1.2 : 0; shadow(x, y, 20); g.save(); g.translate(x + Z / 2, y + Z - Math.abs(sway)); g.scale(w.flip, 1); const im = img(A.mon(w.w.f, w.w.lv)), h = [66, 76, 88][E.form(w.w.lv) - 1], wd = h * im.width / im.height; g.drawImage(im, -wd / 2, -h * .95, wd, h); g.restore(); }]); if (nu) bubble(x, y - 36, 'Neu', '#c6de5e'); });
    { const [x, y] = pt(hero, Z), sway = hero.t < 1 ? Math.abs(Math.sin(hero.t * 3.14)) * 2 : 0; glow(x + hero.flip * 14, y, 205 + Math.sin(now / 130) * 3 + Math.sin(now / 47) * 2, 1); list.push([y + 2, () => { shadow(x, y); g.save(); g.translate(x + Z / 2, y + Z - sway); g.scale(hero.flip, 1); g.drawImage(img(A.hero()), -23, -76, 46, 80); g.restore(); }]); }
    list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]());
    // Nebel, dann Dunkelheit mit ausgestanzten Lichtern
    for (let i = 0; i < 7; i++) { const R = 210 + i * 26, x = (i * 397 + now * (.006 + i * .0013)) % (E.W * Z + 600) - 300, y = (i * 211) % (E.H * Z), f = g.createRadialGradient(x, y, 0, x, y, R); f.addColorStop(0, T.REGIONS[z].c[1] + '3d'); f.addColorStop(1, T.REGIONS[z].c[1] + '00'); g.fillStyle = f; g.fillRect(x - R, y - R, R * 2, R * 2); }
    const q = .3, dw = Math.ceil(vw * q), dh = Math.ceil(vh * q); if (dark.width !== dw || dark.height !== dh) { dark.width = dw; dark.height = dh; } dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, dw, dh); dg.fillStyle = `rgba(5,6,10,${[.4, .42, .26, .4, .24, .46, .42][z]})`; dg.fillRect(0, 0, dw, dh); dg.globalCompositeOperation = 'destination-out';
    if (z === 3 || z === 6) for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) if (M.g[y][x] === 3) glow(x * Z, y * Z, 80, .5);
    for (const [x, y, r, w] of L) { const u = (x - cam[0]) * zoom * q, v = (y - cam[1]) * zoom * q, R = r * zoom * q; if (u < -R || v < -R || u > dw + R || v > dh + R) continue; const f = dg.createRadialGradient(u, v, 0, u, v, R); f.addColorStop(0, `rgba(0,0,0,${w})`); f.addColorStop(.45, `rgba(0,0,0,${w * .7})`); f.addColorStop(1, 'rgba(0,0,0,0)'); dg.fillStyle = f; dg.fillRect(u - R, v - R, R * 2, R * 2); }
    g.drawImage(dark, cam[0], cam[1], wv, hv); { const [x, y] = pt(hero, Z), u = x + Z / 2 + hero.flip * 16, v = y + 22, f = g.createRadialGradient(u, v, 0, u, v, 170); f.addColorStop(0, 'rgba(255,170,80,.26)'); f.addColorStop(1, 'rgba(255,140,50,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = f; g.fillRect(u - 170, v - 170, 340, 340); g.globalCompositeOperation = 'source-over'; }
    g.font = '700 13px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; for (const [x, y, t, c] of tags) { const w = g.measureText(t).width + 12; g.fillStyle = 'rgba(12,11,12,.82)'; g.fillRect(x - w / 2, y, w, 18); g.fillStyle = c; g.fillText(t, x, y + 13); }
    if (path.length) { const [x, y] = path.at(-1); g.strokeStyle = '#f2c46d'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x * Z + Z / 2, y * Z + Z - 6, 14 + Math.sin(now / 150) * 2, 7, 0, 0, 7); g.stroke(); }
  };
  cv.addEventListener('pointerdown', e => { T.U.start(); if (W.block) return; const px = e.clientX / zoom + cam[0], py = e.clientY / zoom + cam[1]; let x = Math.floor(px / Z), y = Math.floor(py / Z); const near = [...wild, ...M.ents].filter(o => Math.abs(o.x * Z + 24 - px) < 27 && py > o.y * Z - 32 && py < o.y * Z + 52).sort((a, b) => b.y - a.y)[0]; if (near) ({ x, y } = near); goal = [x, y]; held = null; path = route(x, y); });
  const K = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'u', w: 'u', ArrowDown: 'd', s: 'd' };
  addEventListener('keydown', e => { const k = K[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k || !W.on || W.block || e.ctrlKey || e.metaKey) return; e.preventDefault(); T.U.start(); path = []; goal = null; held = k; });
  addEventListener('keyup', e => { if (K[e.key.length === 1 ? e.key.toLowerCase() : e.key] === held) held = null; }); addEventListener('blur', () => { held = null; });
  W.first = () => wild[0];
  W.hold = k => { path = []; goal = null; held = k; };
  requestAnimationFrame(frame);
}
