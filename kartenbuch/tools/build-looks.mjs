// Berechnet data/looks.bin aus den Vorschaubildern (braucht Playwright).
//
//   node tools/build-looks.mjs <Ordner von fetch-images.py>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const dir = process.argv[2];
const root = new URL('../', import.meta.url);
const data = JSON.parse(fs.readFileSync(new URL('data/cards.json', root), 'utf8'));
const quote = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const files = data.sets.flatMap((s) => s.cards.map((c) => path.join(dir, `${s.id}-${quote(c[0])}`)));

const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('http://build/**', (r) => {
  const p = new URL(r.request().url()).pathname;
  if (p === '/look.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(new URL('js/look.js', root)) });
  if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<p>' });
  const file = files[Number(p.slice(1))];
  return fs.existsSync(file) ? r.fulfill({ body: fs.readFileSync(file) }) : r.fulfill({ status: 404 });
});
await page.goto('http://build/');
const size = await page.evaluate(async () => { window.L = await import('/look.js'); return window.L.SIZE; });
const out = Buffer.alloc(files.length * size);
let missing = 0;
for (let i = 0; i < files.length; i += 300) {
  const part = await page.evaluate(async ([from, to]) => {
    const one = async (n) => {
      const r = await fetch(`/${n}`);
      if (!r.ok) return null;
      try { const b = await createImageBitmap(await r.blob()); return [...window.L.look((g, w, h) => g.drawImage(b, 0, 0, w, h))]; } catch { return null; }
    };
    return Promise.all(Array.from({ length: to - from }, (_, k) => one(from + k)));
  }, [i, Math.min(files.length, i + 300)]);
  part.forEach((v, k) => { if (v) Buffer.from(Int8Array.from(v).buffer).copy(out, (i + k) * size); else missing++; });
}
await browser.close();
fs.writeFileSync(new URL('data/looks.bin', root), out);
console.log(`${files.length - missing} Fingerabdrücke, ${missing} Karten ohne Bild, ${(out.length / 1e6).toFixed(1)} MB`);
