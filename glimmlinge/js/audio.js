// Glimmlinge – Musik und Geräusche, live erzeugt. Jedes Land hat Tonart, Tempo und Takt, Kämpfe klingen schneller.
{
  const U = GL.U = { music: .5, sfx: .7, zone: 0, fight: false }; let ac, mus, sfx, next = 0, beat = 0, mel = 5;
  const M = [[60, 104, [0, 2, 4, 7, 9], 12], [57, 84, [0, 2, 3, 7, 8], 16], [62, 96, [0, 2, 5, 7, 10], 16], [59, 120, [0, 3, 4, 7, 11], 12], [65, 78, [0, 2, 4, 7, 11], 12], [56, 108, [0, 1, 4, 7, 8], 12], [61, 70, [0, 2, 6, 7, 9], 16]];
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const tone = (out, m, t, d, v, type = 'triangle', to = 0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(hz(m), t); if (to) o.frequency.exponentialRampToValueAtTime(hz(m + to), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); };
  const tick = () => {
    if (ac.state !== 'running') return; const [root, bpm, sc, len] = M[U.zone], q = 30 / (bpm * (U.fight ? 1.3 : 1)); if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .4) {
      const n = i => root + 12 * Math.floor(i / 5) + sc[((i % 5) + 5) % 5], bar = Math.floor(beat / len), b = beat % len, ch = [0, 2, 3, 1, 0, 3, 2, 4][bar % 8];
      if (b % (len === 12 ? 6 : 8) === 0) tone(mus, n(ch) - 24, next, q * 3, .2);
      if (b % (len === 12 ? 3 : 4) === 2) { tone(mus, n(ch + 2) - 12, next, q * 1.4, .05); tone(mus, n(ch + 4) - 12, next, q * 1.4, .05); }
      if ([0, 2, 3, 5, 6, 8, 11, 14].includes(b) && (bar % 4 < 3 || b < 6)) { mel = Math.max(2, Math.min(11, mel + [-2, -1, 1, 2, 1, -1][Math.floor(Math.random() * 6)])); tone(mus, n(b ? mel : ch + 5), next, q * 1.8, .075, 'sine'); tone(mus, n(b ? mel : ch + 5) + 12, next, q * .8, .018, 'square'); }
      if (U.fight && b % 2 === 0) tone(mus, b % 4 ? 96 : 40, next, .05, b % 4 ? .02 : .2, b % 4 ? 'square' : 'triangle');
      beat++; next += q;
    }
  };
  U.start = () => { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { return; } mus = ac.createGain(); sfx = ac.createGain(); mus.connect(ac.destination); sfx.connect(ac.destination); U.apply(); setInterval(tick, 120); };
  U.apply = () => { if (ac) { mus.gain.value = U.music; sfx.gain.value = U.sfx; } };
  const seq = (t, a, d, v = .16) => a.forEach((m, i) => tone(sfx, m, t + i * d, d * 2.2, v));
  const FX = { pick: t => tone(sfx, 76, t, .06, .12), card: (t, i) => tone(sfx, 60 + Math.min(i, 24), t, .15, .2), mult: (t, i) => { tone(sfx, 65 + Math.min(i, 22), t, .22, .12, 'square'); tone(sfx, 72 + Math.min(i, 22), t, .22, .12); }, hit: t => { tone(sfx, 50, t, .35, .55, 'triangle', -24); tone(sfx, 62, t, .12, .15, 'sawtooth', -20); }, buy: t => seq(t, [79, 84], .07), win: t => seq(t, [64, 67, 71, 76, 79], .09), tame: t => seq(t, [72, 76, 79, 84, 81, 88], .11), evo: t => seq(t, [60, 62, 64, 66, 68, 70, 72, 84], .13), lose: t => seq(t, [60, 56, 53, 48], .2), swap: t => tone(sfx, 58, t, .15, .14, 'triangle', 12), bad: t => tone(sfx, 48, t, .16, .12, 'square', -5), start: t => seq(t, [60, 67, 60, 72], .07) };
  U.play = (k, i = 0) => { if (ac?.state === 'running') FX[k](ac.currentTime, i); };
  document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : ac.resume()));
}
