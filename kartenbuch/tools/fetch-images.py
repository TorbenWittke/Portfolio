"""Laedt je Karte ein kleines Vorschaubild, aus dem build-looks.mjs den Bild-Fingerabdruck berechnet.

    python3 tools/fetch-images.py <Zielordner>

Schon vorhandene Bilder werden uebersprungen, ein Abbruch ist also harmlos.
"""
import concurrent.futures as cf, json, os, pathlib, re, sys, time, urllib.error, urllib.parse, urllib.request

target = pathlib.Path(sys.argv[1]); target.mkdir(parents=True, exist_ok=True)
data = json.loads((pathlib.Path(__file__).parent.parent / 'data/cards.json').read_text())

def fetch(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'kartenbuch-build/1'}), timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 404): return None
        except OSError: pass
        time.sleep(2 ** attempt)
    print('aufgegeben', url, flush=True)

def job(item):
    s, num = item
    file = target / f"{s['id']}-{urllib.parse.quote(num, safe='')}"
    if file.exists(): return 'da'
    q = urllib.parse.quote(num, safe='')
    urls = [f"https://assets.tcgdex.net/{l}/{s['serie']}/{s['id']}/{q}/low.webp" for l in ('en', 'de')]
    if s['alt']: urls.append(f"https://images.pokemontcg.io/{s['alt']}/{urllib.parse.quote(re.sub('^0+(?=.)', '', num), safe='')}.png")
    for u in urls:
        body = fetch(u)
        if body:
            tmp = str(file) + '.part'; pathlib.Path(tmp).write_bytes(body); os.replace(tmp, file)
            return 'neu'
    return 'fehlt'

items = [(s, c[0]) for s in data['sets'] for c in s['cards']]
count = {}; start = time.time()
with cf.ThreadPoolExecutor(12) as pool:
    for i, r in enumerate(pool.map(job, items), 1):
        count[r] = count.get(r, 0) + 1
        if i % 1000 == 0: print(i, count, f'{time.time() - start:.0f}s', flush=True)
print('fertig', count)
