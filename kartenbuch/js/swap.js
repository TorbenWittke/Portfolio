// Tausch-Link: Die Sammlung steckt gepackt im Link selbst, es gibt keinen Server dazwischen.
const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const LIMIT = 2e6; // entpackt; ein fremder Link darf das Handy nicht volllaufen lassen

async function pipe(bytes, stream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT) { reader.cancel().catch(() => {}); throw new Error('Der Tausch-Link ist zu groß.'); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

// owned: Karten-ID -> { n: { Ausfuehrung: Anzahl } }
export async function pack(owned, wishes) {
  const o = {}; const d = [];
  for (const [id, { n }] of owned) {
    const cut = id.lastIndexOf('-');
    (o[id.slice(0, cut)] ??= []).push(id.slice(cut + 1));
    for (const [v, k] of Object.entries(n)) if (k > 1) d.push([id, Number(v), k - 1]);
  }
  for (const set in o) o[set] = o[set].join();
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, o, d, w: [...wishes] }));
  return b64(await pipe(json, new CompressionStream('deflate-raw')));
}

// Liefert { owned: Set, spare: [{ id, v, n }], wishes: Set }; Unbekanntes faellt weg
export async function unpack(text, knownId) {
  let data;
  try { data = JSON.parse(new TextDecoder().decode(await pipe(unb64(text), new DecompressionStream('deflate-raw')))); } catch (e) {
    throw /zu groß/.test(e.message) ? e : new Error('Der Tausch-Link ist unvollständig. Lass ihn dir noch einmal schicken.');
  }
  if (data?.v !== 1 || typeof data.o !== 'object' || !data.o) throw new Error('Diesen Tausch-Link kennt die App nicht.');
  const owned = new Set(Object.entries(data.o).flatMap(([set, nums]) => String(nums).split(',').map((x) => `${set}-${x}`)).filter(knownId));
  const spare = (Array.isArray(data.d) ? data.d : []).filter((x) => Array.isArray(x) && knownId(x[0]) && [1, 2, 4, 8].includes(x[1]) && Number.isInteger(x[2]) && x[2] > 0)
    .map(([id, v, n]) => ({ id, v, n: Math.min(n, 999) }));
  return { owned, spare, wishes: new Set((Array.isArray(data.w) ? data.w : []).filter(knownId)) };
}

// Sucht zwei moeglichst gleich teure Stapel. Eintraege haben { each } in Cent; liefert je Seite die gewaehlten.
export function fair(mine, yours) {
  const sum = (l) => l.reduce((s, x) => s + x.each, 0);
  const [a, b] = [mine, yours].map((l) => l.filter((x) => x.each).sort((p, q) => q.each - p.each));
  const swap = sum(a) > sum(b);
  const [small, large] = swap ? [b, a] : [a, b];
  let best = [[], []]; let bestScore = 0;
  // Von der kleineren Seite schrittweise die teuersten weglassen, falls sich dafuer nichts Gleichwertiges findet
  for (let from = 0; from < Math.min(small.length, 60); from++) {
    const left = small.slice(from);
    const goal = sum(left);
    const right = []; let got = 0;
    for (const x of large) if (got + x.each <= goal * 1.03) { right.push(x); got += x.each; }
    if (!got) continue;
    // Kleinteile auf der ersten Seite wieder herausnehmen, solange sie zu schwer ist
    const keep = []; let have = 0;
    for (const x of left) if (have + x.each <= got * 1.05) { keep.push(x); have += x.each; }
    const score = Math.min(have, got) - Math.abs(have - got) * 2;
    if (keep.length && score > bestScore) { bestScore = score; best = [keep, right]; }
  }
  return swap ? [best[1], best[0]] : best;
}
