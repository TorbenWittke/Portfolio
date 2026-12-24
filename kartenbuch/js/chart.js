// Verlauf des Sammlungswerts: eine Linie, Beruehren zeigt den Tageswert.
const NS = 'http://www.w3.org/2000/svg';
const node = (name, attrs, text) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text) n.textContent = text; return n; };

function niceStep(range) {
  const raw = range / 3; const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((x) => x * p).find((x) => x >= raw);
}

// points: [[JJJJ-MM-TT, Cent, Kartenzahl]], aufsteigend; euro und day formatieren die Beschriftung
export function valueChart(points, { euro, day }) {
  const box = document.createElement('div');
  box.className = 'chart';
  const W = 340; const H = 170; const L = 4; const R = 12; const T = 14; const B = 24;
  const times = points.map((p) => Date.parse(p[0]));
  const values = points.map((p) => p[1]);
  let lo = Math.min(...values); let hi = Math.max(...values);
  if (hi - lo < Math.max(100, hi * 0.04)) { const pad = Math.max(50, hi * 0.05); lo = Math.max(0, lo - pad); hi += pad; }
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = (t) => L + ((t - times[0]) / (times.at(-1) - times[0])) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Wertverlauf von ${euro(values[0])} am ${day(points[0][0])} bis ${euro(values.at(-1))} am ${day(points.at(-1)[0])}` });
  for (let v = lo; v <= hi + 1; v += step) {
    svg.append(node('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), node('text', { x: L, y: y(v) - 4, class: 'tick' }, euro(v, true)));
  }
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(times[i]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
  svg.append(node('path', { d: `${path}L${x(times.at(-1))} ${y(lo)}L${x(times[0])} ${y(lo)}Z`, class: 'area' }), node('path', { d: path, class: 'line' }));
  svg.append(node('text', { x: L, y: H - 6, class: 'tick' }, day(points[0][0])), node('text', { x: W - R, y: H - 6, class: 'tick end' }, day(points.at(-1)[0])));
  const guide = node('line', { y1: T, y2: H - B, class: 'guide' });
  const dot = node('circle', { r: 5, class: 'dot' });
  svg.append(guide, dot);
  const tip = document.createElement('output');
  box.append(tip, svg);
  const show = (i) => {
    const cx = x(times[i]);
    guide.setAttribute('x1', cx); guide.setAttribute('x2', cx);
    dot.setAttribute('cx', cx); dot.setAttribute('cy', y(values[i]));
    tip.textContent = `${day(points[i][0])}: ${euro(values[i])}, ${points[i][2]} Karten`;
  };
  let at = points.length - 1;
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    at = times.reduce((b, t, i) => (Math.abs(x(t) - px) < Math.abs(x(times[b]) - px) ? i : b), 0);
    show(at);
  };
  svg.tabIndex = 0;
  svg.onpointermove = move; svg.onpointerdown = move;
  svg.onkeydown = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); at = Math.max(0, Math.min(points.length - 1, at + d)); show(at); }
  };
  show(at);
  return box;
}
