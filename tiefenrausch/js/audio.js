// Tiefenrausch – Musik und Geräusche, live erzeugt. Jede Zone hat Tonart, Tempo und Klang.
{
  const U = TR.U = { music: .5, sfx: .7, zone: 0 }; let ac, mus, sfx, next = 0, beat = 0, timer, mel = 4;
  const MODE = [[52, 88, [0, 2, 4, 7, 9]], [50, 76, [0, 2, 3, 7, 9]], [47, 66, [0, 3, 5, 7, 10]], [45, 104, [0, 1, 5, 7, 8]], [54, 60, [0, 2, 7, 9, 11]], [49, 92, [0, 2, 6, 7, 11]], [40, 72, [0, 1, 3, 7, 8]]];
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const tone = (out, m, t, d, v, type = 'sine', f = 0) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(hz(m), t); if (f) o.frequency.exponentialRampToValueAtTime(hz(m + f), t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.03, d / 4)); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05);
  };
  const tick = () => {
    if (ac.state !== 'running') return; const [root, bpm, sc] = MODE[U.zone], q = 30 / bpm; if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .4) {
      const n = i => root + 12 * Math.floor(i / 5) + sc[((i % 5) + 5) % 5], bar = Math.floor(beat / 16), ch = [0, 3, 1, 2][bar % 4];
      if (beat % 16 === 0) [0, 2, 4].forEach(i => tone(mus, n(ch + i), next, q * 17, .055, 'triangle'));
      if (beat % 8 === 0 || beat % 16 === 11) tone(mus, n(ch) - 12, next, q * 3, .16);
      if ((beat * 5 + bar) % 8 < 4) { mel = Math.max(3, Math.min(13, mel + Math.floor(Math.random() * 5) - 2)); tone(mus, n(mel) + 12, next, q * 2.5, .045, U.zone % 2 ? 'triangle' : 'sine'); }
      if (beat % 4 === 2) tone(mus, 100, next, .03, .012, 'square');
      beat++; next += q;
    }
  };
  U.start = () => { if (ac) { ac.resume(); return; } try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { return; } mus = ac.createGain(); sfx = ac.createGain(); mus.connect(ac.destination); sfx.connect(ac.destination); U.apply(); timer = setInterval(tick, 120); };
  U.apply = () => { if (ac) { mus.gain.value = U.music; sfx.gain.value = U.sfx; } };
  const FX = { pick: t => tone(sfx, 72, t, .07, .12, 'triangle'), card: (t, i) => tone(sfx, 62 + Math.min(i, 22), t, .16, .2, 'triangle'), mult: (t, i) => { tone(sfx, 67 + Math.min(i, 20), t, .2, .16, 'square'); tone(sfx, 74 + Math.min(i, 20), t, .22, .1); }, hit: t => { tone(sfx, 45, t, .4, .6, 'triangle', -20); tone(sfx, 57, t, .15, .2, 'sawtooth', -24); }, buy: t => { tone(sfx, 79, t, .1, .15); tone(sfx, 86, t + .07, .2, .15); }, win: t => [60, 64, 67, 72, 76].forEach((m, i) => tone(sfx, m, t + i * .09, .4, .16, 'triangle')), lose: t => [57, 53, 50, 45].forEach((m, i) => tone(sfx, m, t + i * .2, .5, .18, 'triangle')), swap: t => tone(sfx, 55, t, .16, .14, 'triangle', 12), bad: t => tone(sfx, 46, t, .16, .14, 'square') };
  U.play = (k, i = 0) => { if (ac && ac.state === 'running') FX[k](ac.currentTime, i); };
  document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : ac.resume()));
}
