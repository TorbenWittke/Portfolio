// Bild-Fingerabdruck: grobe Helligkeits- und Farbverteilung einer Karte (DCT) in SIZE Byte.
// Wird beim Bauen des Katalogs und in der App mit demselben Code berechnet.
const W = 24; const H = 32; const STEP = 6;
const LU = 8; const LV = 9; // Helligkeit: waagerechte und senkrechte Frequenzen
const CU = 4; const CV = 5; // Farbe
export const SIZE = LU * LV - 1 + 2 * CU * CV;

const table = (n, k) => Array.from({ length: k }, (_, f) => Float32Array.from({ length: n }, (_, x) => Math.cos(((2 * x + 1) * f * Math.PI) / (2 * n)) * Math.sqrt((f ? 2 : 1) / n)));
const TX = table(W, LU); const TY = table(H, LV);

function dct(p, nu, nv) {
  const out = [];
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
    let s = 0;
    for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) r += p[y * W + x] * TX[u][x]; s += r * TY[v][y]; }
    out.push(s);
  }
  return out;
}

let canvas;
// draw(ctx, w, h) zeichnet die Karte formatfuellend
export function look(draw) {
  canvas ??= document.createElement('canvas');
  canvas.width = W * STEP; canvas.height = H * STEP;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#808080';
  g.fillRect(0, 0, canvas.width, canvas.height);
  draw(g, canvas.width, canvas.height);
  const d = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const Y = new Float32Array(W * H); const B = new Float32Array(W * H); const R = new Float32Array(W * H);
  for (let y = 0; y < H * STEP; y++) for (let x = 0; x < W * STEP; x++) {
    const i = (y * W * STEP + x) * 4; const o = ((y / STEP) | 0) * W + ((x / STEP) | 0);
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    Y[o] += l; B[o] += d[i + 2] - l; R[o] += d[i] - l;
  }
  const lum = dct(Y, LU, LV).slice(1); // ohne Gesamthelligkeit
  const norm = Math.hypot(...lum) || 1; // Kontrast herausrechnen
  const out = new Int8Array(SIZE);
  [...lum, ...dct(B, CU, CV), ...dct(R, CU, CV)].forEach((c, i) => { out[i] = Math.max(-127, Math.min(127, Math.round((c / norm) * 200))); });
  return out;
}

export class Looks {
  constructor(buffer) {
    this.data = new Int8Array(buffer);
    this.n = this.data.length / SIZE;
    // Merkmale, die ueberall stark schwanken, zaehlen weniger
    this.weight = new Float32Array(SIZE);
    for (let k = 0; k < SIZE; k++) {
      let s = 0; let q = 0;
      for (let i = k; i < this.data.length; i += SIZE) { s += this.data[i]; q += this.data[i] ** 2; }
      this.weight[k] = 1 / (Math.sqrt(Math.max(0, q / this.n - (s / this.n) ** 2)) + 4);
    }
    // Gesamte Farbstimmung haengt vom Licht im Raum ab
    const c = LU * LV - 1;
    this.weight[c] *= 0.3; this.weight[c + CU * CV] *= 0.3;
    this.known = new Uint8Array(this.n);
    for (let i = 0; i < this.n; i++) for (let k = 0; k < SIZE; k++) if (this.data[i * SIZE + k]) { this.known[i] = 1; break; }
  }

  // Aehnlichkeit aller Karten zu mehreren Zuschnitten desselben Bildes, je Karte der beste Wert (-1 bis 1)
  compare(views) {
    const best = new Float32Array(this.n).fill(-1);
    this.unit ??= this.normalise();
    for (const view of views) {
      const q = Float32Array.from(view, (x, k) => x * this.weight[k]);
      const len = Math.hypot(...q) || 1;
      for (let i = 0, p = 0; i < this.n; i++) {
        let s = 0;
        for (let k = 0; k < SIZE; k++) s += q[k] * this.unit[p++];
        s /= len;
        if (this.known[i] && s > best[i]) best[i] = s;
      }
    }
    return best;
  }
  normalise() {
    const u = new Float32Array(this.data.length);
    for (let i = 0; i < this.n; i++) {
      let q = 0;
      for (let k = 0; k < SIZE; k++) { const v = this.data[i * SIZE + k] * this.weight[k]; u[i * SIZE + k] = v; q += v * v; }
      const len = Math.sqrt(q) || 1;
      for (let k = 0; k < SIZE; k++) u[i * SIZE + k] /= len;
    }
    return u;
  }
}
