// Kamera und Texterkennung. Laeuft komplett auf dem Geraet.
import Tesseract from '../vendor/tesseract.esm.min.js';
import { Vote } from './match.js';
import { look } from './look.js';

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const url = (p) => new URL(`../vendor/${p}`, import.meta.url).href;
let workerPromise;
function getWorker() {
  workerPromise ??= (async () => {
    const w = await Tesseract.createWorker('deu', 1, {
      workerPath: url('worker.min.js'), corePath: url('tesseract-core-simd-lstm.wasm.js'), langPath: url('').replace(/\/$/, ''),
      workerBlobURL: false, cacheMethod: 'none', gzip: true,
    });
    await w.setParameters({ user_defined_dpi: '300' });
    return w;
  })();
  workerPromise.catch(() => { workerPromise = null; });
  return workerPromise;
}

// Bereiche relativ zur Karte [x, y, Breite, Hoehe]. Der Name steht oben, die Nummer ab Sonne & Mond
// unten links, davor unten rechts. Jeder Durchgang schneidet etwas anders zu, damit ein
// ungluecklicher Ausschnitt nicht immer wieder am selben Zeichen scheitert.
const NAME = [[0.03, 0.02, 0.8, 0.1], [0.03, 0.03, 0.8, 0.07]];
const LEFT = [0.1, 0.93, 0.24, 0.05];
const RIGHT = [0.74, 0.93, 0.18, 0.055];
const PASSES = [
  { grow: 0, psm: '6', px: 70, invert: false },
  { grow: 0.012, psm: '11', px: 100, invert: true },
  { grow: -0.006, psm: '7', px: 60, invert: false },
  { grow: 0.02, psm: '11', px: 130, invert: false },
];
// Ausgangslagen fuer die Suche nach der Karte [Versatz x, Versatz y, Groesse, Drehung in rad]
const STARTS = [[0, 0, 1, 0], [0.03, 0, 1, 0], [-0.03, 0, 1, 0], [0, 0.025, 1, 0], [0, -0.025, 1, 0], [0, 0, 0.94, 0], [0, 0, 1.05, 0], [0, 0, 1, 0.025], [0, 0, 1, -0.025]];
// Ordnerseite: Karten sitzen locker in den Taschen, deshalb weiter suchen
const PAGE_STARTS = [-0.06, 0, 0.06].flatMap((x) => [-0.05, 0, 0.05].map((y) => [x, y, 1, 0])).concat([[0, 0, 0.92, 0], [0, 0, 1.08, 0], [0, 0, 1, 0.03], [0, 0, 1, -0.03]]);
const PAGE_MARGIN = 1.3;
// Foto einer einzelnen Karte: sie darf auch kleiner im Bild liegen oder etwas daneben
const PHOTO_STARTS = [0.7, 0.78, 0.86, 0.95, 1.04].flatMap((size) => [-0.06, 0, 0.06].flatMap((x) => [-0.05, 0, 0.05].map((y) => [x, y, size, 0])))
  .concat([0.74, 0.84, 0.95].flatMap((size) => [[0, 0, size, 0.035], [0, 0, size, -0.035]]));
// Seite mit 3 x 3 Karten zu 63 x 88 mm und 4 mm Abstand
export const PAGE = { w: 3 * 63 + 2 * 4, h: 3 * 88 + 2 * 4 };
const MARGIN = 1.14; // etwas mehr als den Rahmen aufnehmen

export class Scanner {
  constructor({ video, frame, catalog, looks, onProgress, onMatch }) {
    Object.assign(this, { video, frame, looks, onProgress, onMatch });
    this.vote = new Vote(catalog);
    this.canvas = document.createElement('canvas');
    this.running = false;
    this.paused = true;
    for (const k of ['raw', 'small', 'shot']) this[k] = document.createElement('canvas');
    this.tick = 0;
    this.auto = false; // true: laufend erkennen, sonst nur auf Knopfdruck
    getWorker().catch(() => {});
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('Kamera nicht verfügbar'), { name: 'Insecure' });
    this.running = true;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
    });
    if (!this.running) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();
    this.track = stream.getVideoTracks()[0];
    const caps = this.track.getCapabilities?.() || {};
    if (caps.focusMode?.includes('continuous')) this.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    this.hasTorch = !!caps.torch;
    this.loop();
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  torch(on) { return this.track?.applyConstraints({ advanced: [{ torch: on }] }); }

  // Rahmen auf dem Bildschirm in Videopixel umrechnen (object-fit: cover)
  region() {
    const v = this.video.getBoundingClientRect();
    const f = this.frame.getBoundingClientRect();
    const { videoWidth: w, videoHeight: h } = this.video;
    const scale = Math.max(v.width / w, v.height / h);
    return {
      x: (f.left - v.left - v.width / 2) / scale + w / 2, y: (f.top - v.top - v.height / 2) / scale + h / 2,
      w: f.width / scale, h: f.height / scale,
    };
  }

  // Karte aus dem laufenden Bild festhalten, damit alle Schritte dasselbe Bild auswerten
  grab() {
    const r = this.region();
    const full = this.raw; const small = this.small;
    full.width = Math.min(1500, Math.round(r.w * MARGIN)); full.height = Math.round((full.width * r.h) / r.w);
    full.getContext('2d').drawImage(this.video, r.x - (r.w * (MARGIN - 1)) / 2, r.y - (r.h * (MARGIN - 1)) / 2, r.w * MARGIN, r.h * MARGIN, 0, 0, full.width, full.height);
    small.width = 330; small.height = 461;
    const g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, 0, 0, 330, 461);
  }

  // Zeichnet die Karte in der angegebenen Lage gerade und formatfuellend
  place(g, w, h, source, [x, y, size, turn], margin = MARGIN) {
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(1 / size, 1 / size);
    g.rotate(-turn);
    g.translate(-x * w, -y * h);
    g.drawImage(source, (-w * margin) / 2, (-h * margin) / 2, w * margin, h * margin);
    g.restore();
  }

  // Motiv vergleichen und das Bild danach gerade ruecken
  align() {
    const found = this.looks?.locate((p) => look((g, w, h) => this.place(g, w, h, this.small, p)), STARTS);
    const place = found?.best > 0.5 ? found.place : STARTS[0];
    this.shot.width = Math.round(this.raw.width / MARGIN); this.shot.height = Math.round(this.raw.height / MARGIN);
    const g = this.shot.getContext('2d');
    g.imageSmoothingQuality = 'high';
    this.place(g, this.shot.width, this.shot.height, this.raw, place);
    return found?.art;
  }

  async read(worker, part, { px: height, psm, invert }) {
    const { shot } = this;
    const [x, y, w, h] = part;
    const width = Math.round((height * w * shot.width) / (h * shot.height));
    const c = this.canvas;
    c.width = width; c.height = height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(shot, x * shot.width, y * shot.height, w * shot.width, h * shot.height, 0, 0, width, height);
    const img = g.getImageData(0, 0, width, height);
    const d = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { d[i] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; hist[d[i]]++; }
    // Kontrast spreizen; manche Durchgänge umkehren, weil helle Schrift auf dunklem Grund sonst untergeht
    const cut = (width * height) / 50;
    let lo = 0; let hi = 255;
    for (let s = 0; lo < 255 && (s += hist[lo]) < cut;) lo++;
    for (let s = 0; hi > 0 && (s += hist[hi]) < cut;) hi--;
    const k = 255 / Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) {
      let p = Math.max(0, Math.min(255, (d[i] - lo) * k));
      if (invert) p = 255 - p;
      d[i] = d[i + 1] = d[i + 2] = p;
    }
    g.putImageData(img, 0, 0);
    if (this.psm !== psm) { await worker.setParameters({ tessedit_pageseg_mode: psm }); this.psm = psm; }
    return (await worker.recognize(c)).data.text;
  }

  // Grober Fingerabdruck des Bildes, um einen Kartenwechsel zu bemerken
  signature() {
    const r = this.region();
    const c = document.createElement('canvas');
    c.width = 12; c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(this.video, r.x, r.y, r.w, r.h, 0, 0, 12, 16);
    return g.getImageData(0, 0, 12, 16).data;
  }
  changed(before = this.seen) {
    const now = this.signature();
    let sum = 0;
    for (let i = 0; i < now.length; i += 4) sum += Math.abs(now[i] - before[i]) + Math.abs(now[i + 1] - before[i + 1]) + Math.abs(now[i + 2] - before[i + 2]);
    return sum / (now.length / 4 * 3) > 22;
  }

  // Die gerade ausgerichtete Karte als kleines Bild
  photo() {
    const c = document.createElement('canvas');
    c.width = 480; c.height = 670;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.shot, 0, 0, 480, 670);
    return new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.8); });
  }

  get alive() { return this.running && this.track?.readyState === 'live'; }

  // Haelt das schaerfste von mehreren kurz aufeinanderfolgenden Bildern fest
  async still() {
    this.paused = true;
    while (this.busy) await wait(30);
    const { videoWidth: w, videoHeight: h } = this.video;
    if (!w) throw new Error('Die Kamera ist noch nicht bereit.');
    const best = document.createElement('canvas');
    best.width = w; best.height = h;
    const g = best.getContext('2d');
    const probe = document.createElement('canvas');
    probe.width = 160; probe.height = 220;
    const p = probe.getContext('2d', { willReadFrequently: true });
    const r = this.region();
    let top = -1;
    for (let k = 0; k < 4; k++) {
      if (k) await wait(90);
      if (!this.running) return null;
      // Mitte der Karte in Originalgroesse pruefen, verwackelte Bilder haben dort kaum Kanten
      p.drawImage(this.video, r.x + r.w / 2 - 80, r.y + r.h * 0.6 - 110, 160, 220, 0, 0, 160, 220);
      const d = p.getImageData(0, 0, 160, 220).data;
      let edge = 0;
      for (let i = 4; i < d.length; i += 4) edge += (d[i + 1] - d[i - 3]) ** 2;
      if (edge > top) { top = edge; g.drawImage(this.video, 0, 0); }
    }
    this.video.pause();
    return best;
  }

  // Schneidet eine Karte mit Rand aus dem Standbild: gross fuer Text, klein fuer den Motivvergleich
  cut(still, cx, cy, w, h, margin) {
    const { raw, small } = this;
    const scale = Math.min(1, 1500 / (w * margin));
    raw.width = Math.round(w * margin * scale); raw.height = Math.round(h * margin * scale);
    raw.getContext('2d').drawImage(still, cx - (w * margin) / 2, cy - (h * margin) / 2, w * margin, h * margin, 0, 0, raw.width, raw.height);
    small.width = 330; small.height = 461;
    const g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(raw, 0, 0, 330, 461);
  }

  // Foto einer Karte auswerten. Liefert { card, sure, ranked, photo }, card ist null, wenn nichts passt.
  async readCard(onStep) {
    const still = await this.still();
    if (!still) return null;
    onStep('Karte wird erkannt …');
    await wait(30);
    const r = this.region();
    this.cut(still, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, MARGIN);
    const found = this.looks?.locate((p) => look((g, w, h) => this.place(g, w, h, this.small, p)), PHOTO_STARTS);
    const place = found?.best > 0.5 ? found.place : STARTS[0];
    const { shot } = this;
    shot.width = Math.round((this.raw.width / MARGIN) * Math.min(1, place[2])); shot.height = Math.round((shot.width * 88) / 63);
    const s = shot.getContext('2d');
    s.imageSmoothingQuality = 'high';
    this.place(s, shot.width, shot.height, this.raw, place);
    this.vote.reset();
    onStep('Name und Nummer werden gelesen …');
    // Das Motiv allein reicht meist; auf die Texterkennung nicht ewig warten
    const worker = await Promise.race([getWorker().catch(() => null), wait(found ? 12000 : 60000)]);
    if (!this.running) return null;
    let result = null;
    for (const [i, pass] of (worker ? PASSES : [null]).entries()) {
      let nameText = ''; let numberText = '';
      if (worker) {
        const g = pass.grow;
        const wide = ([x, y, w, h]) => [x - g, y - g / 2, w + 2 * g, h + g];
        nameText = await this.read(worker, NAME[i % 2], { px: i % 2 ? 60 : 130, psm: i % 2 ? '6' : '11', invert: pass.invert });
        numberText = `${await this.read(worker, wide(LEFT), pass)}\n${await this.read(worker, wide(RIGHT), pass)}`;
      }
      if (!this.running) return null;
      result = this.vote.add({ art: found?.art, nameText, numberText });
      if (result.certain) break;
    }
    const [first] = result.ranked;
    const plausible = first && (first.art > 0.66 || (first.art > 0.45 && first.name > 0.6) || (first.name > 0.6 && first.number > 0.7));
    const photo = await this.photo();
    this.vote.reset();
    return { card: result.match || (plausible ? first.card : null), sure: Boolean(result.match), ranked: result.ranked, photo };
  }

  // Nimmt eine Ordnerseite auf und erkennt ihre neun Taschen nacheinander
  async readPage(onCell) {
    if (!this.looks) throw new Error('Die Bilderkennung lädt noch. Versuche es gleich noch einmal.');
    const still = await this.still();
    if (!still) return null;
    const session = this.stream;
    const r = this.region();
    const worker = await Promise.race([getWorker().catch(() => null), wait(12000)]);
    const [w, h] = [(r.w * 63) / PAGE.w, (r.h * 88) / PAGE.h];
    const { raw, small, shot } = this;
    const cells = [];
    for (let i = 0; i < 9; i++) {
      if (!this.running || this.stream !== session) return null;
      const cx = r.x + (r.w * ((i % 3) * 67 + 31.5)) / PAGE.w;
      const cy = r.y + (r.h * (Math.floor(i / 3) * 92 + 44)) / PAGE.h;
      this.cut(still, cx, cy, w, h, PAGE_MARGIN);
      const found = this.looks.locate((p) => look((c, a, b) => this.place(c, a, b, small, p, PAGE_MARGIN)), PAGE_STARTS);
      shot.width = 480; shot.height = 670;
      const s = shot.getContext('2d');
      s.imageSmoothingQuality = 'high';
      this.place(s, 480, 670, raw, found.best > 0.45 ? found.place : PAGE_STARTS[4], PAGE_MARGIN);
      this.vote.reset();
      const nameText = worker && await this.read(worker, NAME[1], { px: 60, psm: '6', invert: false });
      // Aus der Entfernung ist das Motiv verlaesslicher als der gelesene Name
      const weight = (x) => x.art + 0.2 * x.name;
      const ranked = this.vote.add({ art: found.art, nameText: nameText || '' }).ranked.sort((a, b) => weight(b) - weight(a));
      const [first, second] = ranked;
      const cell = {
        ranked, photo: await new Promise((ok) => { shot.toBlob(ok, 'image/jpeg', 0.8); }),
        // Unterscheidet sich keine Karte deutlich, soll der Mensch entscheiden
        card: first && (first.art > 0.73 || (first.art > 0.52 && first.name > 0.65)) ? first.card : null,
        sure: Boolean(first && weight(first) - (second ? weight(second) : 0) > 0.05 && (first.art > 0.75 || (first.art > 0.6 && first.name > 0.65))),
      };
      cells.push(cell);
      onCell(cells);
      await new Promise((ok) => { setTimeout(ok, 0); });
    }
    this.vote.reset();
    return cells;
  }

  // Nach einem Treffer: weiter erst, wenn eine andere Karte im Rahmen liegt
  next({ waitForChange = true } = {}) {
    this.vote.reset();
    if (!waitForChange) this.seen = null;
    this.paused = !this.auto;
    if (this.running && this.video.paused) this.video.play().catch(() => {});
  }

  async loop() {
    const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
    let worker;
    try {
      this.onProgress({ state: 'loading' });
      worker = await getWorker();
    } catch (e) {
      console.error(e);
      if (this.running) this.onProgress({ state: 'broken' });
      return;
    }
    const session = this.stream;
    while (this.running && this.stream === session) {
      if (this.paused || !this.video.videoWidth) { await pause(150); continue; }
      if (this.seen) {
        if (!this.changed()) { this.onProgress({ state: 'swap' }); await pause(200); continue; }
        this.seen = null;
        await pause(500); // Karte zur Ruhe kommen lassen
      }
      this.tick++;
      this.busy = true;
      try {
        const pass = PASSES[this.tick % PASSES.length];
        // Neue Karte im Rahmen? Dann nichts vom vorherigen Stand uebernehmen
        if (this.last && this.changed(this.last)) this.vote.reset();
        this.last = this.signature();
        this.grab();
        const g = pass.grow;
        const wide = ([x, y, w, h]) => [x - g, y - g / 2, w + 2 * g, h + g];
        const art = this.align();
        const nameText = await this.read(worker, NAME[this.tick % 2], { px: this.tick % 2 ? 60 : 130, psm: this.tick % 2 ? '6' : '11', invert: pass.invert });
        const left = await this.read(worker, wide(LEFT), pass);
        const right = await this.read(worker, wide(RIGHT), pass);
        if (!this.running || this.stream !== session) return;
        if (this.paused || this.changed(this.last)) continue; // inzwischen bewegt oder gewechselt
        const result = this.vote.add({ art, nameText, numberText: `${left}\n${right}` });
        if (result.match) {
          this.paused = true;
          this.seen = this.signature();
          this.onMatch({ card: result.match, certain: result.certain, ranked: result.ranked, photo: await this.photo() });
        } else this.onProgress({ state: 'reading', ranked: result.ranked, frames: this.vote.frames });
      } catch (e) { console.error(e); await pause(500); } finally { this.busy = false; }
      await pause(30);
    }
  }
}
