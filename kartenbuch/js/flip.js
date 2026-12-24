// Blaetterbuch: Jede Seite haengt links am Ruecken und wird mit dem Finger umgeschlagen.
// make(i) baut Seite i. onturn(i) meldet die aufgeschlagene Seite.
export function flipBook({ total, start = 0, make, onturn }) {
  const book = document.createElement('div');
  book.className = 'book';
  book.tabIndex = 0;
  book.setAttribute('role', 'group');
  book.setAttribute('aria-label', 'Ordnerseiten, mit Wischen oder Pfeiltasten blättern');
  const leaves = new Map();
  let at = Math.max(0, Math.min(total - 1, start));

  // p: 0 = liegt auf, 1 = ganz umgeschlagen
  const place = (leaf, p, ms = 0) => {
    leaf.p = p;
    leaf.style.transitionDuration = `${ms}ms`;
    leaf.style.transform = `rotateY(${-180 * p}deg)`;
    leaf.shade.style.transitionDuration = `${ms}ms`;
    leaf.shade.style.opacity = Math.min(1, p * 1.6);
  };
  const leafOf = (i) => {
    if (leaves.has(i)) return leaves.get(i);
    const leaf = document.createElement('div');
    leaf.className = 'leaf';
    leaf.style.zIndex = total - i;
    const back = document.createElement('div');
    back.className = 'leaf-back';
    leaf.shade = document.createElement('i');
    leaf.shade.className = 'shade';
    leaf.append(make(i), leaf.shade, back);
    place(leaf, i < at ? 1 : 0);
    leaves.set(i, leaf);
    book.append(leaf);
    return leaf;
  };
  // Nachbarseiten bereithalten, damit beim Blaettern sofort Bilder da sind
  const settle = () => {
    for (let i = Math.max(0, at - 2); i <= Math.min(total - 1, at + 2); i++) leafOf(i);
    for (const [i, leaf] of leaves) {
      if (Math.abs(i - at) > 3) { leaf.remove(); leaves.delete(i); continue; }
      leaf.inert = i !== at;
    }
  };
  const go = (to) => {
    const next = Math.max(0, Math.min(total - 1, to));
    const moved = next !== at;
    at = next;
    settle();
    for (const [i, leaf] of leaves) {
      const p = i < at ? 1 : 0;
      if (leaf.p !== p) { leaf.getBoundingClientRect(); place(leaf, p, 180 + 420 * Math.abs(leaf.p - p)); }
    }
    if (moved) onturn(at);
  };

  let drag = null;
  let swallow = false;
  book.addEventListener('pointerdown', (e) => {
    swallow = false;
    if (e.isPrimary && e.button === 0) drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
  });
  book.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.dir) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.dir = dx < 0 ? 1 : -1;
      drag.leaf = drag.dir > 0 ? (at < total - 1 ? leafOf(at) : null) : (at > 0 ? leafOf(at - 1) : null);
      book.setPointerCapture(drag.id);
    }
    const way = Math.min(1, Math.max(0, -dx * drag.dir) / (book.clientWidth * 0.95));
    // Am Anfang und Ende gibt die Seite nur ein wenig nach
    if (!drag.leaf) { if (drag.dir > 0) place(leafOf(at), Math.min(0.06, way * 0.15)); return; }
    drag.way = way;
    place(drag.leaf, drag.dir > 0 ? way : 1 - way);
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { dir, leaf, way = 0, t } = drag;
    drag = null;
    if (!dir) return;
    swallow = true;
    const quick = way > 0.06 && way / Math.max(1, e.timeStamp - t) > 0.0006;
    go(leaf && e.type === 'pointerup' && (way > 0.35 || quick) ? at + dir : at);
  };
  book.addEventListener('pointerup', release);
  book.addEventListener('pointercancel', release);
  book.addEventListener('click', (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } }, true);
  book.addEventListener('dragstart', (e) => e.preventDefault());
  book.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); go(at + d); }
  });
  settle();
  return { book, go, get at() { return at; } };
}
