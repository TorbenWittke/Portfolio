// Aschenwild – Musik und Geräusche, live erzeugt: tiefe Flächen, einzelne Saitentöne mit Hall, Trommeln im Kampf.
{
  const U = GL.U = { music: .5, sfx: .7, zone: 0, fight: false }; let ac, mus, sfx, noise, next = 0, beat = 0, mel = 5;
  const M = [[50, 46, [0, 2, 3, 7, 8]], [48, 42, [0, 1, 3, 7, 8]], [52, 48, [0, 2, 3, 7, 10]], [45, 54, [0, 1, 3, 6, 7]], [54, 40, [0, 2, 3, 7, 10]], [47, 38, [0, 1, 4, 7, 8]], [44, 44, [0, 1, 3, 6, 8]]];
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const tone = (out, m, t, d, v, type = 'triangle', to = 0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(hz(m), t); if (to) o.frequency.exponentialRampToValueAtTime(hz(m + to), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); };
  const pad = (m, t, d, v) => [-6, 5].forEach(c => { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = c; f.type = 'lowpass'; f.frequency.setValueAtTime(140, t); f.frequency.linearRampToValueAtTime(420, t + d * .5); f.frequency.linearRampToValueAtTime(140, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .35); g.gain.linearRampToValueAtTime(0, t + d); o.connect(f).connect(g).connect(mus); o.start(t); o.stop(t + d + .1); });
  const drum = (out, t, v, hi) => { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = hi ? 'bandpass' : 'lowpass'; f.frequency.value = hi ? 1800 : 260; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + (hi ? .09 : .3)); n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + .35); if (!hi) tone(out, 38, t, .4, v, 'sine', -14); };
  const tick = () => {
    if (ac.state !== 'running') return; const [root, bpm, sc] = M[U.zone], q = 30 / (bpm * (U.fight ? 1.9 : 1)); if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .4) {
      const n = i => root + 12 * Math.floor(i / 5) + sc[((i % 5) + 5) % 5], b = beat % 16, bar = Math.floor(beat / 16), ch = [0, 3, 0, 4, 0, 1, 3, 0][bar % 8];
      if (b === 0) { pad(n(ch) - 12, next, q * 17, .09); pad(n(ch + 2), next, q * 17, .035); pad(n(ch + 3), next, q * 17, .03); }
      if ([0, 3, 6, 10, 11].includes(b) && Math.random() < .72) { mel = Math.max(3, Math.min(10, mel + [-2, -1, 1, 2][Math.random() * 4 | 0])); const m = n(b ? mel : ch + 5) + 12; [0, 1, 2, 3].forEach(i => tone(mus, m, next + i * q * .75, 2.2 - i * .3, .07 * .42 ** i)); }
      if (U.fight && [0, 3, 6, 8, 11, 14].includes(b)) drum(mus, next, b % 8 ? .22 : .5); if (U.fight && b % 4 === 2) drum(mus, next, .07, 1);
      beat++; next += q;
    }
  };
  U.start = () => { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { return; } noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } mus = ac.createGain(); sfx = ac.createGain(); mus.connect(ac.destination); sfx.connect(ac.destination); U.apply(); setInterval(tick, 120); };
  U.apply = () => { if (ac) { mus.gain.value = U.music; sfx.gain.value = U.sfx; } };
  const seq = (t, a, d, v = .16) => a.forEach((m, i) => tone(sfx, m, t + i * d, d * 2.2, v));
  const FX = { pick: t => drum(sfx, t, .12, 1), card: (t, i) => { tone(sfx, 43 + Math.min(i, 24), t, .22, .26); drum(sfx, t, .06, 1); }, mult: (t, i) => { tone(sfx, 48 + Math.min(i, 22), t, .4, .1, 'sawtooth'); tone(sfx, 55 + Math.min(i, 22), t, .4, .16); }, hit: t => { drum(sfx, t, .9); drum(sfx, t, .35, 1); tone(sfx, 45, t, .5, .4, 'triangle', -20); }, buy: t => seq(t, [67, 74], .06, .1), win: t => seq(t, [45, 52, 57, 60, 64], .16, .2), tame: t => seq(t, [45, 57, 52, 60, 64, 69], .2, .18), evo: t => { drum(sfx, t, .6); seq(t, [40, 47, 52, 55, 59, 64], .2, .2); }, lose: t => seq(t, [52, 51, 45, 40], .35, .22), swap: t => drum(sfx, t, .2, 1), bad: t => { tone(sfx, 34, t, .5, .2, 'sawtooth', -7); drum(sfx, t, .3); }, start: t => { drum(sfx, t, .7); drum(sfx, t + .22, .8); tone(sfx, 38, t, 1, .3); } };
  U.play = (k, i = 0) => { if (ac?.state === 'running') FX[k](ac.currentTime, i); };
  document.addEventListener('visibilitychange', () => ac && (document.hidden ? ac.suspend() : ac.resume()));
}
