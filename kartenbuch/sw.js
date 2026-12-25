// Haelt App, Katalog und Texterkennung offline bereit und merkt sich geladene Kartenbilder.
const VERSION = 'v14'; // bei jeder Aenderung an den Dateien erhoehen
const APP = `app-${VERSION}`;
const IMAGES = 'kartenbilder';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'data/cards.json', 'data/looks.bin', 'data/prices.json', 'icons/holonox.svg', 'icons/emblem.svg', 'icons/scan.svg', 'icons/holonox-192.png',
  'js/start.js', 'js/app.js', 'js/match.js', 'js/look.js', 'js/store.js', 'js/prices.js', 'js/chart.js', 'js/flip.js', 'js/swap.js', 'js/freunde.js', 'js/scanner.js',
  'vendor/chakra-600.woff2', 'vendor/chakra-700.woff2', 'vendor/barlow-400.woff2', 'vendor/barlow-600.woff2', 'vendor/tesseract.esm.min.js', 'vendor/worker.min.js', 'vendor/tesseract-core-simd-lstm.wasm.js', 'vendor/deu.traineddata.gz',
];
const IMAGE_HOSTS = ['assets.tcgdex.net', 'images.pokemontcg.io'];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()),
));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('app-') && k !== APP) await caches.delete(k);
  await self.clients.claim();
})()));

async function image(req) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  let res;
  try { res = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); } catch { return fetch(req); }
  if (res.ok) cache.put(req.url, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (IMAGE_HOSTS.includes(url.hostname)) e.respondWith(image(e.request));
  else if (url.origin === location.origin) {
    e.respondWith(caches.open(APP).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
  }
});
