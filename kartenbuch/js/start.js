// Startanimation: Das Auge oeffnet sich, wird zum Logo und fliegt in den Scan-Knopf.
// Laeuft einmal je App-Start, ein Tipp ueberspringt sie. Klassisches Skript, damit sie vor dem Katalog beginnt.
(() => {
  const box = document.getElementById('start');
  const end = () => box.remove();
  try {
    let seen = false;
    try { seen = sessionStorage.getItem('start'); sessionStorage.setItem('start', '1'); } catch { /* gesperrter Speicher */ }
    if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) return end();
    const OPEN = .4, BOOM = 1, NAME = 1.2, LEAVE = 2.35, LAND = .6, TAU = Math.PI * 2;
    const COLORS = ['#35e6ff', '#8a6bff', '#ff4fa3', '#ffd02e', '#ffffff'];
    const g = box.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    let W, H, X, Y, U; // U: Breite des Logos
    const size = () => {
      W = innerWidth; H = innerHeight; X = W / 2; Y = H * .42; U = Math.min(W * .62, H * .36);
      box.width = W * dpr; box.height = H * dpr;
    };
    size();
    addEventListener('resize', size);
    const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
    const out = (k) => 1 - (1 - k) ** 3;
    const io = (k) => (k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
    const mix = (a, b, k) => a + (b - a) * k;
    const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); draw(c.getContext('2d')); return c; };

    // Logo und Buchstaben einmal vorzeichnen, das haelt die Bilder pro Sekunde hoch
    const svg = new Image();
    let logo, letters;
    svg.onload = () => { const w = U * 1.4 * dpr, h = w * 412 / 388; logo = paint(w, h, (c) => c.drawImage(svg, 0, 0, w, h)); };
    svg.src = 'icons/emblem.svg';
    document.fonts?.load('700 40px Chakra').catch(() => {});
    const word = () => {
      const f = Math.min(W * .155, 84);
      letters = [...'HOLONOX'].map((ch, i) => paint(f * 2 * dpr, f * 2 * dpr, (c) => {
        c.scale(dpr, dpr); c.font = `700 ${f}px Chakra, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
        c.shadowColor = COLORS[i % 4]; c.shadowBlur = f * .4 * dpr; c.fillText(ch, f, f); c.shadowBlur = 0; c.fillText(ch, f, f);
      }));
      letters.f = f;
    };
    const glow = (x, y, r, color, a) => {
      if (a <= 0 || r <= 0) return;
      const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, `${color}00`);
      g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1;
    };
    const ring = (x, y, r, w, color, a) => { if (a <= 0 || r <= 0) return; g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.globalAlpha = 1; };
    const bolt = (an, seed, color) => {
      const far = Math.hypot(W, H) * .6; g.beginPath();
      for (let i = 0; i <= 11; i++) { const r = U * .25 + far * i / 11, o = i ? (rnd(seed * 31 + i) - .5) * 60 : 0; g.lineTo(X + Math.cos(an) * r - Math.sin(an) * o, Y + Math.sin(an) * r * .9 + Math.cos(an) * o); }
      for (const [w, a, c] of [[11, .25, color], [3.5, 1, color], [1.2, 1, '#fff']]) { g.lineWidth = w; g.globalAlpha = a; g.strokeStyle = c; g.stroke(); }
      g.globalAlpha = 1;
    };
    const lens = (w, h) => { g.beginPath(); g.moveTo(X - w, Y); g.quadraticCurveTo(X, Y - h * 2, X + w, Y); g.quadraticCurveTo(X, Y + h * 2, X - w, Y); g.closePath(); };
    const eye = (w, open, slit) => {
      glow(X, Y, w * 2, '#ff6a1f', .6 * open);
      g.save(); lens(w, w * .45 * open); g.clip();
      const q = g.createRadialGradient(X, Y, 0, X, Y, w);
      [[0, '#fffbd0'], [.25, '#ffd02e'], [.65, '#ff6a1f'], [1, '#8d1240']].forEach(([k, c]) => q.addColorStop(k, c));
      g.fillStyle = q; g.fillRect(X - w, Y - w, 2 * w, 2 * w);
      g.lineWidth = w * .013;
      for (let i = 0; i < 70; i++) { const a = i / 70 * TAU, r = w * (.45 + .5 * rnd(i)); g.strokeStyle = i % 3 ? '#ff8a2c88' : '#a8281888'; g.beginPath(); g.moveTo(X + Math.cos(a) * w * .13, Y + Math.sin(a) * w * .13); g.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); g.stroke(); }
      g.fillStyle = '#0a0420'; g.beginPath(); g.moveTo(X, Y - w * .5); g.quadraticCurveTo(X + w * slit * 2, Y, X, Y + w * .5); g.quadraticCurveTo(X - w * slit * 2, Y, X, Y - w * .5); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(X + w * .24, Y - w * .2, w * .07, 0, TAU); g.fill();
      g.restore(); g.strokeStyle = '#ffd9a0'; g.lineWidth = 2; lens(w, w * .45 * open); g.stroke();
    };

    // leave: Zeitpunkt, ab dem das Logo in den Knopf fliegt; vorher wird auf die App gewartet
    let t = 0, last = 0, leave = 0, skip = false, landed = false;
    const frame = (now) => {
      try {
        if (last) t += Math.min(.05, (now - last) / 1000); // Ruckler beim Laden verschlucken keine Szene
        last = now;
        const ready = document.body.dataset.ready;
        if (!leave && ((ready && (skip || t >= LEAVE)) || t > 9)) leave = Math.max(t, BOOM + .05);
        if (skip && t < BOOM) t = BOOM + .05;
        const go = leave ? seg(t, leave, leave + LAND) : 0;
        const shake = t > BOOM ? 13 * Math.exp(-7 * (t - BOOM)) : 0, f = Math.floor(t * 40);
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
        g.fillStyle = '#0b0620'; g.fillRect(0, 0, W, H);
        g.save(); g.translate((rnd(f) - .5) * shake, (rnd(f + 50) - .5) * shake);
        const far = Math.hypot(W, H);
        if (t < BOOM) {
          const line = out(seg(t, 0, OPEN)) * U * .62, open = out(seg(t, OPEN, OPEN + .4));
          if (open) eye(U * .62, .04 + open * .96, mix(.32, .06, seg(t, OPEN + .1, BOOM)));
          else { glow(X, Y, line * 1.3, '#ff6a1f', .35); g.fillStyle = '#ffe2a0'; g.fillRect(X - line, Y - 1.2, line * 2, 2.4); }
          g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
          if (open) for (let i = 0; i < 3; i++) if (rnd(Math.floor(t * 18) * 3 + i) > .4) bolt(rnd(Math.floor(t * 18) + i * 17) * TAU, Math.floor(t * 18) * 5 + i, COLORS[i]);
        } else {
          const a = t - BOOM;
          glow(X, Y, far * .75, '#5a1fa8', .95);
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 18; i++) {
            const an = i / 18 * TAU + t * .15, w = .05 + .07 * rnd(i), q = g.createLinearGradient(X, Y, X + Math.cos(an) * far * .7, Y + Math.sin(an) * far * .7);
            q.addColorStop(0, '#8a6bff'); q.addColorStop(1, '#8a6bff00'); g.globalAlpha = (.1 + .22 * rnd(i + 20)) * (1 + Math.exp(-3 * a)); g.fillStyle = q;
            g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(an - w) * far, Y + Math.sin(an - w) * far); g.lineTo(X + Math.cos(an + w) * far, Y + Math.sin(an + w) * far); g.fill();
          }
          [['#ffffff', 0], ['#ff4fa3', .08], ['#35e6ff', .17]].forEach(([c, d]) => { const k = seg(a, d, d + .75); if (k > 0) ring(X, Y, far * .62 * out(k), 22 * (1 - k) + 1, c, (1 - k) ** 1.4); });
          g.lineCap = 'round';
          for (let i = 0; i < 90; i++) {
            const life = .7 + .8 * rnd(i + 5), k = a / life; if (k >= 1) continue;
            const an = rnd(i) * TAU, sp = far * (.4 + rnd(i + 500)), e = (1 - Math.exp(-3 * a)) / 3, x = X + Math.cos(an) * sp * e, y = Y + Math.sin(an) * sp * e + 120 * a * a, tail = .035 * sp * Math.exp(-3 * a) + 1;
            g.globalAlpha = 1 - k; g.strokeStyle = COLORS[i % 5]; g.lineWidth = 1 + 2.5 * rnd(i + 3); g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(an) * tail, y - Math.sin(an) * tail); g.stroke();
          }
          g.globalAlpha = 1;
        }
        g.restore(); g.globalCompositeOperation = 'source-over';
        // Schriftzug schlaegt Buchstabe fuer Buchstabe ein
        if (t >= NAME && !letters) word();
        if (letters) letters.forEach((c, i) => {
          const k = out(seg(t, NAME + i * .06, NAME + i * .06 + .17)); if (!k || go === 1) return;
          const s = letters.f * 2 * mix(3, 1, k); g.globalAlpha = k * (1 - seg(go, 0, .35));
          g.drawImage(c, X + (i - 3) * letters.f * .82 - s / 2 + (i - 3) * go * 60, Y + U * .82 - s / 2, s, s);
        });
        g.globalAlpha = 1;
        // Abgang: Loch mit Neonrand gibt die App frei, das Logo fliegt in den Knopf
        const spot = document.querySelector('.tabs .eye span')?.getBoundingClientRect();
        const tx = spot ? spot.left + spot.width / 2 : X, ty = spot ? spot.top + spot.height / 2 : H;
        if (go) {
          const r = far * io(go); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
          ring(X, Y, r, 10, '#8a6bff', .5 * (1 - go)); ring(X, Y, r, 3, '#35e6ff', 1 - go * .6);
        }
        if (t >= BOOM && logo) {
          const k = io(go), pop = mix(1.7, 1, out(seg(t, BOOM, BOOM + .3))), w = mix(U * pop * (1 + .015 * Math.sin(t * 6)), (spot?.width || 60) * .9, k), h = w * 412 / 388;
          const x = mix(X, tx, k), y = mix(Y, ty, k) - Math.sin(k * Math.PI) * H * .1;
          if (go) glow(x, y, w, '#ff4fa3', .5 * (1 - go));
          g.globalAlpha = 1 - seg(go, .85, 1); g.drawImage(logo, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1;
        }
        if (t >= BOOM && t < BOOM + .4) { g.fillStyle = `rgba(255,248,235,${.85 * Math.exp(-11 * (t - BOOM))})`; g.fillRect(0, 0, W, H); }
        if (go === 1) {
          if (!landed) { landed = true; box.style.pointerEvents = 'none'; }
          const k = seg(t, leave + LAND, leave + LAND + .45);
          ring(tx, ty, 30 + 90 * out(k), 7 * (1 - k) + .5, '#35e6ff', 1 - k); ring(tx, ty, 30 + 55 * out(k), 4 * (1 - k) + .5, '#ff4fa3', 1 - k);
          if (k === 1) { removeEventListener('resize', size); return end(); }
        }
        requestAnimationFrame(frame);
      } catch (e) { console.warn(e); end(); }
    };
    box.addEventListener('pointerdown', (e) => { e.preventDefault(); skip = true; });
    requestAnimationFrame(frame);
  } catch (e) { console.warn(e); end(); }
})();
