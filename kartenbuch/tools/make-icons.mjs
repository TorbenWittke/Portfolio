// Erzeugt die PNG-Symbole aus icons/icon.svg (braucht Playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('../icons/', import.meta.url);
const svg = fs.readFileSync(new URL('icon.svg', dir), 'utf8');
const b = await chromium.launch();
for (const s of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px}</style>${svg}`);
  await p.screenshot({ path: new URL(`icon-${s}.png`, dir).pathname });
}
await b.close();
