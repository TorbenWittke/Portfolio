// Kamera und Texterkennung. Laeuft komplett auf dem Geraet.
import Tesseract from '../vendor/tesseract.esm.min.js';
import { Vote } from './match.js';
import { look } from './look.js';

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
// Leicht verschobene und skalierte Zuschnitte fuer den Motivvergleich [dx, dy, Skalierung]
const VIEWS = [[0, 0, 1], [0.02, 0, 1], [-0.02, 0, 1], [0, 0.015, 1], [0, -0.015, 1], [0, 0, 0.96], [0, 0, 1.03]];

export class Scanner {
  constructor({ video, frame, catalog, looks, onProgress, onMatch }) {
    Object.assign(this, { video, frame, looks, onProgress, onMatch });
    this.vote = new Vote(catalog);
    this.canvas = document.createElement('canvas');
    this.running = false;
    this.busy = document.createElement('canvas');
    this.tick = 0;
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
    this.busy.width = Math.min(1400, Math.round(r.w)); this.busy.height = Math.round((this.busy.width * r.h) / r.w);
    this.busy.getContext('2d').drawImage(this.video, r.x, r.y, r.w, r.h, 0, 0, this.busy.width, this.busy.height);
  }

  view([dx, dy, scale]) {
    const { width, height } = this.busy;
    const w = width * scale; const h = height * scale;
    return look((g, W, H) => g.drawImage(this.busy, (width - w) / 2 + dx * width, (height - h) / 2 + dy * height, w, h, 0, 0, W, H));
  }

  async read(worker, part, { px: height, psm, invert }) {
    const shot = this.busy;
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
  changed() {
    if (!this.seen) return true;
    const now = this.signature();
    let sum = 0;
    for (let i = 0; i < now.length; i += 4) sum += Math.abs(now[i] - this.seen[i]) + Math.abs(now[i + 1] - this.seen[i + 1]) + Math.abs(now[i + 2] - this.seen[i + 2]);
    return sum / (now.length / 4 * 3) > 22;
  }

  photo() {
    const r = this.region();
    const c = document.createElement('canvas');
    c.width = 480; c.height = Math.round(480 * r.h / r.w);
    c.getContext('2d').drawImage(this.video, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
  }

  // Nach einem Treffer: weiter erst, wenn eine andere Karte im Rahmen liegt
  next({ waitForChange = true } = {}) {
    this.vote.reset();
    if (!waitForChange) this.seen = null;
    this.paused = false;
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
      try {
        const pass = PASSES[this.tick % PASSES.length];
        this.grab();
        const g = pass.grow;
        const wide = ([x, y, w, h]) => [x - g, y - g / 2, w + 2 * g, h + g];
        const art = this.looks?.compare(VIEWS.map((v) => this.view(v)));
        const nameText = await this.read(worker, NAME[this.tick % 2], { px: this.tick % 2 ? 60 : 130, psm: this.tick % 2 ? '6' : '11', invert: pass.invert });
        const left = await this.read(worker, wide(LEFT), pass);
        const right = await this.read(worker, wide(RIGHT), pass);
        if (!this.running || this.stream !== session) return;
        if (this.paused) continue;
        const result = this.vote.add({ art, nameText, numberText: `${left}\n${right}` });
        if (result.match) {
          this.paused = true;
          this.seen = this.signature();
          this.onMatch({ card: result.match, certain: result.certain, photo: await this.photo() });
        } else this.onProgress({ state: 'reading', ranked: result.ranked, frames: this.vote.frames });
      } catch (e) { console.error(e); await pause(500); }
      await pause(30);
    }
  }
}
