import { buildCatalog, search } from './match.js';
import * as store from './store.js';
import { Prices, daily, fits } from './prices.js';
import { flipBook } from './flip.js';
import { fair, pack, unpack } from './swap.js';
import * as pals from './freunde.js';
import { valueChart } from './chart.js';
import { Scanner } from './scanner.js';
import { Looks, SIZE } from './look.js';

const view = document.getElementById('view');
const sheet = document.getElementById('sheet');
const toastBox = document.getElementById('toast');
let catalog;
let looks;
let prices = new Prices();
let scanner;
let refresh = () => {}; // zeichnet die aktuelle Ansicht nach einer Aenderung neu

const VARIANTS = { 1: 'Normal', 2: 'Reverse Holo', 4: 'Holo', 8: '1. Edition' };
const RARITY = {
  Common: 'Häufig', Uncommon: 'Nicht so häufig', Rare: 'Selten', 'Rare Holo': 'Selten, Holo', 'Holo Rare': 'Selten, Holo', 'Double rare': 'Doppelselten',
  'Ultra Rare': 'Ultraselten', 'Illustration rare': 'Selten, Illustration', 'Special illustration rare': 'Selten, besondere Illustration', 'Hyper rare': 'Hyperselten',
  'Secret Rare': 'Geheim, selten', 'Shiny rare': 'Selten, schillernd', 'Shiny Ultra Rare': 'Ultraselten, schillernd', None: '',
};

// ---------- Hilfen ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => n.toLocaleString('de-DE');
const setting = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) === '1'; localStorage.setItem(k, v ? '1' : '0'); } catch { /* privater Modus */ } return v; };
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
// Laut Katalog uebliche Ausfuehrungen zuerst, die uebrigen trotzdem anbieten: der Katalog ist nicht lueckenlos
const variantsOf = (card) => {
  const all = Object.keys(VARIANTS).map(Number).filter((v) => v !== 8 || card.variants & 8 || card.set.date < '2003');
  return [...all.filter((v) => card.variants & v), ...all.filter((v) => !(card.variants & v))];
};
// Gleichnamige Karten, die aehnlichsten Drucke zuerst
const printsOf = (card, ranked = []) => {
  const place = new Map(ranked.map((r, i) => [r.card, i]));
  return catalog.cards.filter((c) => c !== card && c.en === card.en)
    .sort((a, b) => (place.get(a) ?? 99) - (place.get(b) ?? 99) || b.set.date.localeCompare(a.set.date));
};
const label = (card) => (/^\d/.test(card.num) && card.set.total ? `${card.num}/${card.num.length === 3 ? String(card.set.total).padStart(3, '0') : card.set.total}` : card.num);
const ownedIn = (set) => set.cards.reduce((n, c) => n + (store.owned.has(c.id) ? 1 : 0), 0);
const euro = (cent, short) => (cent / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', ...(short && cent % 100 === 0 ? { maximumFractionDigits: 0 } : {}) });
const price = (cent) => (cent ? euro(cent) : 'kein Preis');
// Fehlt der Preis genau dieser Ausfuehrung, gilt der uebliche Kartenpreis als Schaetzung
const priceOf = (card, v) => { const c = prices.of(card, v); return c && !prices.exact(card, v) ? `ca. ${euro(c)}` : price(c); };
const day = (iso) => iso.slice(0, 10).split('-').reverse().slice(0, 2).join('.') + '.';
const worth = (card) => Object.entries(store.owned.get(card.id)?.n || {}).reduce((sum, [v, n]) => sum + n * prices.of(card, Number(v)), 0);
const mine = () => [...store.owned.keys()].map((id) => catalog.byId.get(id)).filter(Boolean);
const sumOf = (cards) => cards.reduce((sum, c) => sum + worth(c), 0);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const setCode = (set) => (set.code && set.code.length < 4 ? `<span class="code">${esc(set.code)}</span>` : '');

let toastTimer;
function toast(text, action, fn) {
  clearTimeout(toastTimer);
  toastBox.replaceChildren(el(`<span>${esc(text)}</span>`));
  if (action) {
    const b = el(`<button type="button">${esc(action)}</button>`);
    b.onclick = () => { toastBox.classList.remove('on'); fn(); };
    toastBox.append(b);
  }
  toastBox.classList.add('on');
  toastTimer = setTimeout(() => toastBox.classList.remove('on'), action ? 6000 : 3200);
}
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.error(e); toast(e?.name === 'QuotaExceededError' ? 'Der Speicher auf dem Handy ist voll. Die Änderung wurde nicht gespeichert.' : `Hat nicht geklappt: ${e?.message || e}`); } };

const originalOf = (card) => (card.like?.length ? catalog.cards[card.like[0]] : card);
function imageUrls(card, big) {
  // Nachdrucke ohne eigenes Bild zeigen den Originaldruck mit demselben Motiv
  const from = originalOf(card);
  const num = encodeURIComponent(from.num);
  const list = ['de', 'en'].map((lang) => `https://assets.tcgdex.net/${lang}/${from.set.serie}/${from.set.id}/${num}/${big ? 'high' : 'low'}.webp`);
  if (from.set.alt) list.push(`https://images.pokemontcg.io/${from.set.alt}/${encodeURIComponent(from.num.replace(/^0+(?=.)/, ''))}${big ? '_hires' : ''}.png`);
  return list;
}

// Bildquellen der Reihe nach probieren, am Ende das eigene Foto
function cardImage(card, big, eager = big) {
  const box = el(`<span class="art"><span class="blank"><b>${esc(card.num)}</b>${esc(card.de)}</span></span>`);
  const list = imageUrls(card, big);
  const img = new Image();
  img.alt = card.de;
  img.loading = eager ? 'eager' : 'lazy';
  img.decoding = 'async';
  const own = async () => {
    const blob = await store.getPhoto(card.id).catch(() => null);
    if (!blob) return false;
    const u = URL.createObjectURL(blob);
    img.onload = () => { URL.revokeObjectURL(u); box.classList.add('ready'); };
    img.src = u;
    return true;
  };
  const next = async () => {
    if (list.length) img.src = list.shift();
    else { img.onerror = null; if (!(await own())) img.remove(); }
  };
  img.onload = () => box.classList.add('ready');
  img.onerror = next;
  box.append(img);
  if (setting('eigeneFotos') || originalOf(card) !== card) own().then((ok) => ok || next()); else next();
  return box;
}

// Seltene Karten schimmern, wenn man sie mit dem Finger kippt
function holo(box, card) {
  const shiny = !['Common', 'Uncommon', 'None'].includes(card.rarity) || card.variants & 4;
  box.classList.add('tilt');
  if (shiny) box.append(el('<i class="shine" aria-hidden="true"></i>'));
  box.onpointermove = (e) => {
    const r = box.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    box.style.cssText = `--x:${x};--y:${y};--on:1`;
  };
  box.onpointerleave = box.onpointercancel = () => { box.style.cssText = ''; };
  return box;
}

// Rotes Geraetegehaeuse mit Linse; der Inhalt steht auf dem Bildschirm darunter
const dex = (title, screen) => `<header class="dex"><div class="shell"><span class="lens" aria-hidden="true"></span><h1>${title}</h1>
  <button class="gear tell-app" type="button" aria-label="App mit Freunden teilen"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5"/></svg></button><button class="gear set-app" type="button" aria-label="Sicherung und Einstellungen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button></div>
  <div class="screen">${screen}</div></header>`;

// ---------- Buch ----------
const logoOf = (set) => (set.logo ? `<img class="logo" src="https://assets.tcgdex.net/${esc(set.logo)}.webp" alt="${esc(set.name)}" loading="lazy">` : '');
function setTile(set) {
  const have = ownedIn(set);
  const all = set.cards.length;
  return `<li><a class="set" href="#/set/${encodeURIComponent(set.id)}">
    <span class="set-art">${logoOf(set) || `<b>${esc(set.code || set.name)}</b>`}</span>
    <span class="set-name">${esc(set.name)}</span>
    <span class="set-count">${have ? `<span><b>${have}</b>/${all}</span>` : `${all} Karten`}${have ? `<em>${euro(sumOf(set.cards))}</em>` : ''}</span>
    ${have ? `<progress max="${all}" value="${have}" aria-label="${have} von ${all} Karten"></progress>` : ''}
  </a></li>`;
}
// Fehlende Logos: auf den Set-Code zurueckfallen
view.addEventListener('error', (e) => { if (e.target.classList?.contains('logo')) e.target.replaceWith(el(`<b>${esc(e.target.alt)}</b>`)); }, true);

// Ab zehn Karten: erinnern, wenn seit zwei Wochen Neues ungesichert ist
async function remindBackup() {
  if (store.owned.size < 10) return false;
  const [saved = 0, later = 0] = await Promise.all([store.getMeta('saved'), store.getMeta('later')]);
  const fresh = [...store.owned.values()].some((c) => c.at > saved);
  return fresh && Date.now() - saved > 14 * 864e5 && Date.now() - later > 7 * 864e5;
}
async function saveBackup() {
  await saveFile(new File([await store.backup()], `holonox-${today()}.json`, { type: 'application/json' }), 'Sicherung gespeichert');
  await store.setMeta('saved', Date.now());
}

const openSeries = new Set();
function showBook() {
  const sets = [...catalog.sets.values()];
  const started = sets.filter(ownedIn).sort((a, b) => ownedIn(b) / b.cards.length - ownedIn(a) / a.cards.length);
  const kinds = store.owned.size;
  const copies = mine().reduce((n, c) => n + store.count(c.id), 0);
  view.innerHTML = `${dex('Holonox', kinds
    ? `<a class="readout" href="#/wert"><span>Wert deiner Sammlung</span><strong>${euro(sumOf(mine()))}</strong></a><dl><div><dt>Verschiedene</dt><dd>${num(kinds)}</dd></div><div><dt>Doppelte</dt><dd>${num(copies - kinds)}</dd></div><div><dt>Sets</dt><dd>${num(started.length)}</dd></div></dl>`
    : '<p>Halte eine Karte vor die Kamera. Sie landet im richtigen Set, und du siehst sofort ihren Wert.</p><a class="btn" href="#/scan">Erste Karte scannen</a>')}
    <div class="page">
      <aside class="remind" hidden><p><b>Sichere deine Sammlung</b>Sie liegt nur auf diesem Handy. Mit einer Sicherung kannst du sie jederzeit wiederherstellen.</p><button type="button" class="btn quiet" id="backup">Jetzt sichern</button><button type="button" class="btn quiet" id="later">Später</button></aside>
      ${started.length ? `<h2>Deine Sets</h2><ul class="sets">${started.map(setTile).join('')}</ul>` : ''}
      <h2>Alle Sets</h2>
      ${catalog.series.map((x) => `<details data-serie="${esc(x.id)}" ${openSeries.has(x.id) ? 'open' : ''}><summary>${esc(x.name)}</summary><ul class="sets"></ul></details>`).join('')}
    </div>`;
  for (const d of view.querySelectorAll('details')) {
    const fill = () => { if (d.open && !d.lastChild.children.length) d.lastChild.innerHTML = sets.filter((x) => x.serie === d.dataset.serie).map(setTile).join(''); };
    fill();
    d.ontoggle = () => { openSeries[d.open ? 'add' : 'delete'](d.dataset.serie); fill(); };
  }
  view.querySelector('.set-app').onclick = showSettings;
  refresh = showBook;
  const note = view.querySelector('.remind');
  remindBackup().then((on) => { note.hidden = !on; }).catch(console.warn);
  note.querySelector('#backup').onclick = guard(async () => { await saveBackup(); note.hidden = true; });
  note.querySelector('#later').onclick = guard(async () => { await store.setMeta('later', Date.now()); note.hidden = true; });
}

// ---------- Wert ----------
async function remember() {
  if (!prices.date) return [];
  const list = (await store.getMeta('history')) || [];
  const now = [today(), sumOf(mine()), mine().reduce((n, c) => n + store.count(c.id), 0)];
  const old = list.at(-1);
  if (old?.[0] === now[0]) list.pop();
  if (list.length || now[2]) list.push(now);
  if (String(old) !== String(now)) await store.setMeta('history', list);
  return list;
}

let updating;
// Eigene Karten taeglich auffrischen, die wertvollsten zuerst
function updatePrices(cards = [...mine().sort((a, b) => worth(b) - worth(a)), ...[...store.wishes].map((id) => catalog.byId.get(id)).filter((c) => c && !store.owned.has(c.id))]) {
  updating ??= prices.refresh(cards).then(async (n) => {
    if (n) { await store.setMeta('live', prices.live); await remember(); }
    return n;
  }).catch(console.warn).finally(() => { updating = null; });
  return updating;
}

let sortBy = 'wert';
let shownRows = 60;
function showValue() {
  const cards = mine();
  const items = cards.flatMap((card) => Object.entries(store.owned.get(card.id).n).map(([v, n]) => ({ card, v: Number(v), n, each: prices.of(card, Number(v)) })));
  const sum = items.reduce((x, i) => x + i.n * i.each, 0);
  const without = items.filter((i) => !i.each).length;
  const stand = Math.max(Date.parse(prices.date) || 0, ...cards.map((c) => prices.live[c.id]?.at || 0));
  view.innerHTML = `${dex('Wert', items.length
    ? `<div class="readout"><span>Gesamtwert</span><strong>${euro(sum)}</strong></div><p class="delta"></p><div class="history"></div>`
    : '<p>Sobald Karten in deinem Buch liegen, steht hier ihr Wert.</p><a class="btn" href="#/scan">Karte scannen</a>')}
    ${items.length ? `<div class="page"><div class="head"><h2>Preisliste</h2><label>Sortieren <select>${[['wert', 'Wert'], ['name', 'Name'], ['set', 'Set'], ['neu', 'Zuletzt abgelegt']].map(([k, t]) => `<option value="${k}" ${k === sortBy ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <ul class="rows"></ul><button type="button" class="btn quiet more">Mehr anzeigen</button>
      <button type="button" class="btn quiet csv">Als Tabelle speichern</button>
      <p class="fine">Marktwerte von Cardmarket, Stand ${stand ? new Date(stand).toLocaleDateString('de-DE') : 'unbekannt'}. Mittelwert aus Trend, 7 und 30 Tagen über alle Sprachen und Zustände. Bespielte Karten bringen weniger, bewertete oft mehr.${items.some((i) => i.each && !prices.exact(i.card, i.v)) ? ' „ca.“ heißt: Für diese Ausführung gibt es keinen eigenen Preis, es gilt der übliche Kartenpreis.' : ''}${without ? ` ${without === 1 ? '1 Eintrag hat' : `${without} Einträge haben`} noch keinen Preis und ${without === 1 ? 'zählt' : 'zählen'} nicht mit.` : ''}</p></div>` : ''}`;
  view.querySelector('.set-app').onclick = showSettings;
  refresh = showValue;
  if (!items.length) return;
  const order = { wert: (a, b) => b.n * b.each - a.n * a.each, name: (a, b) => a.card.de.localeCompare(b.card.de, 'de'), set: (a, b) => b.card.set.date.localeCompare(a.card.set.date) || a.card.index - b.card.index, neu: (a, b) => store.owned.get(b.card.id).at - store.owned.get(a.card.id).at };
  const list = view.querySelector('.rows');
  const more = view.querySelector('.more');
  const draw = () => {
    items.sort(order[sortBy]);
    list.replaceChildren(...items.slice(0, shownRows).map(({ card, v, n, each }) => rowFor(card, { note: `${card.set.name}, ${VARIANTS[v]}`, side: `${each && !prices.exact(card, v) ? 'ca. ' : ''}${price(n * each)}`, sub: n > 1 && each ? `${n} × ${euro(each)}` : '' })));
    more.hidden = items.length <= shownRows;
  };
  view.querySelector('select').onchange = (e) => { sortBy = e.target.value; draw(); };
  more.onclick = () => { shownRows += 100; draw(); };
  view.querySelector('.csv').onclick = guard(() => {
    const q = (x) => `"${String(x).replace(/"/g, '""')}"`;
    const cell = (c) => (c / 100).toFixed(2).replace('.', ',');
    const lines = [['Name', 'Set', 'Nummer', 'Ausführung', 'Anzahl', 'Einzelpreis', 'Summe'].join(';'), ...items.map((i) => [q(i.card.de), q(i.card.set.name), q(label(i.card)), q(VARIANTS[i.v]), i.n, cell(i.each), cell(i.n * i.each)].join(';'))];
    return saveFile(new File([`\ufeff${lines.join('\r\n')}`], `kartenwerte-${today()}.csv`, { type: 'text/csv' }), 'Tabelle gespeichert');
  });
  draw();
  const here = view.querySelector('.history');
  remember().then((points) => {
    if (!here.isConnected) return;
    if (points.length < 2) { here.append(el('<p class="note">Der Verlauf beginnt heute. Ab morgen siehst du hier, wie sich der Wert entwickelt.</p>')); return; }
    const diff = points.at(-1)[1] - points.at(-2)[1];
    view.querySelector('.delta').textContent = diff ? `${diff > 0 ? '▲ +' : '▼ −'}${euro(Math.abs(diff))} seit ${day(points.at(-2)[0])}` : `Unverändert seit ${day(points.at(-2)[0])}`;
    here.append(valueChart(points.slice(-365), { euro, day }));
  }).catch(console.warn);
  if (!updating) updatePrices()?.then((n) => { if (n && here.isConnected && !sheet.open) showValue(); });
}

// ---------- Listen: Wunschliste und Doppelte ----------
let listMode = 'wunsch';
const sparesOf = (all) => mine().flatMap((card) => Object.entries(store.owned.get(card.id).n).filter(([, n]) => all || n > 1).map(([v, n]) => ({ card, v: Number(v), n: n - 1, each: prices.of(card, Number(v)) })));
function showLists() {
  const wishes = [...store.wishes].map((id) => catalog.byId.get(id)).filter(Boolean).sort((a, b) => prices.of(a) - prices.of(b));
  // Eine Karte je Ausfuehrung bleibt im Buch, der Rest ist zum Tauschen frei
  const doubles = sparesOf().sort((a, b) => b.n * b.each - a.n * a.each);
  const wish = listMode === 'wunsch';
  const sum = wish ? wishes.reduce((x, c) => x + prices.of(c), 0) : doubles.reduce((x, d) => x + d.n * d.each, 0);
  const any = wish ? wishes.length : doubles.length;
  view.innerHTML = `${dex('Listen', `<div class="readout"><span>${wish ? 'So viel kosten deine Wünsche' : 'So viel sind deine Doppelten wert'}</span><strong>${euro(sum)}</strong></div>`)}
    <a class="friends-link" href="#/freunde"><span><b>Freunde</b><small>${pals.active() ? (pals.waiting() ? `${pals.waiting()} neue ${pals.waiting() === 1 ? 'Anfrage' : 'Anfragen'}` : 'Karten ansehen und Tausch anfragen') : 'Freunde hinzufügen und direkt in der App tauschen'}</small></span>${pals.waiting() ? `<i>${pals.waiting()}</i>` : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7"/></svg>'}</a>
    <div class="filter" role="group" aria-label="Liste wählen"><button type="button" data-mode="wunsch" aria-pressed="${wish}">Wunschliste (${wishes.length})</button><button type="button" data-mode="doppelt" aria-pressed="${!wish}">Doppelte (${doubles.reduce((x, d) => x + d.n, 0)})</button></div>
    <section class="partner"><h2>Tauschen ohne Freunde-Konto</h2><p>Schick einfach einen Tausch-Link. Dein Gegenüber sieht sofort, welche Karten ihr tauschen könnt.</p><button type="button" class="btn link" ${store.owned.size ? '' : 'disabled'}>Tausch-Link schicken</button></section>
    <div class="page">${any ? '<button type="button" class="btn quiet share">Liste teilen</button><ul class="rows"></ul>' : `<p class="note">${wish ? 'Noch keine Wünsche. Öffne eine Karte, die dir fehlt, und tippe auf „Wünschen“.' : 'Keine Doppelten. Ab der zweiten gleichen Karte steht sie hier zum Tauschen.'}</p>`}</div>`;
  view.querySelector('.set-app').onclick = showSettings;
  view.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { listMode = b.dataset.mode; showLists(); }; });
  view.querySelector('.link').onclick = guard(async () => {
    const link = `${location.origin}${location.pathname}#/tausch/${await pack(store.owned, store.wishes)}`;
    await shareText(`Lass uns Pokémon-Karten tauschen! Hier siehst du, was zusammenpasst:\n${link}`, 'Tausch-Link kopiert');
  });
  refresh = showLists;
  if (!any) return;
  view.querySelector('.rows').append(...(wish
    ? wishes.map((card) => rowFor(card, { note: `${card.set.name}, ${label(card)}`, side: price(prices.of(card)) }))
    : doubles.map(({ card, v, n, each }) => rowFor(card, { note: `${card.set.name}, ${VARIANTS[v]}`, side: price(n * each), sub: `${n} übrig` }))));
  view.querySelector('.share').onclick = guard(() => shareText(wish
    ? `Ich suche:\n${wishes.map((c) => `${c.de}, ${c.set.name} ${label(c)}${prices.of(c) ? ` (ca. ${euro(prices.of(c))})` : ''}`).join('\n')}`
    : `Zum Tauschen:\n${doubles.map((d) => `${d.n}× ${d.card.de}, ${d.card.set.name} ${label(d.card)}, ${VARIANTS[d.v]}${d.each ? ` (ca. ${euro(d.each)})` : ''}`).join('\n')}`, 'Liste kopiert'));
}

// ---------- Tauschen mit dem Link eines anderen Sammlers ----------
async function showSwap(data) {
  const here = location.hash;
  let you;
  try { you = await unpack(data, (id) => catalog.byId.has(id)); } catch (e) {
    view.innerHTML = `${dex('Tauschen', `<p>${esc(e.message)}</p><a class="btn" href="#/listen">Zu den Listen</a>`)}`;
    view.querySelector('.set-app').onclick = showSettings;
    return;
  }
  if (location.hash === here) swapView(you);
}

// Beide Sammlungen nebeneinander. friend: { id, name, want } schickt die Anfrage in der App, sonst als Text.
function swapView(you, friend) {
  const singles = Boolean(friend?.singles);
  const who = friend ? esc(friend.name) : 'dein Gegenüber';
  const key = (x) => `${x.theirs ? 'get' : 'give'}/${x.card.id}/${x.v}`; // dieselbe Karte kann auf beiden Seiten liegen
  const byWorth = (wishes) => (a, b) => wishes.has(b.card.id) - wishes.has(a.card.id) || b.each - a.each;
  // Alle Doppelten zeigen: zuerst, was der anderen Seite fehlt, danach, was sie schon hat
  const youHave = ({ card, v }) => you.owned.has(card.id) && (!you.owned.get(card.id) || Boolean(you.owned.get(card.id) & v));
  const split = (list, has, wishes) => { list.sort(byWorth(wishes)); return [list.filter((x) => !has(x)), list.filter(has)]; };
  const offered = you.spare.filter((x) => singles || x.n).map(({ id, v, n }) => { const card = catalog.byId.get(id); return { card, v, n, each: prices.of(card, v), theirs: true }; });
  const [getNew, getMore] = split(offered, (x) => store.countOf(x.card.id, x.v) > 0, store.wishes);
  const [giveNew, giveMore] = split(sparesOf(singles), youHave, you.wishes);
  const get = [...getNew, ...getMore]; const give = [...giveNew, ...giveMore];
  const picked = new Set(friend?.picked);
  const chosen = (l) => l.filter((x) => picked.has(key(x)));
  const total = (l) => l.reduce((s, x) => s + x.each, 0);
  const part = (id, title, list) => (list.length ? `<h3>${title} (${list.length})</h3><ul class="rows" id="${id}"></ul>` : '');
  const side = (id, title, fresh, more, had, empty) => `<h2>${title}</h2>${part(id, had[0], fresh)}${part(`${id}-more`, had[1], more)}${fresh.length || more.length ? '' : `<p class="note">${empty}</p>`}`;
  const both = get.length && give.length;
  view.innerHTML = `${dex(friend ? `Tausch mit ${who}` : 'Tauschen', `<div class="scale"><div><span>Du gibst</span><strong id="out"></strong></div><div><span>Du bekommst</span><strong id="in"></strong></div></div><p class="verdict" role="status"></p><button type="button" class="btn" id="fair" ${both ? '' : 'hidden'}>Fairen Tausch vorschlagen</button>`)}
    <div class="page">${friend ? '<label class="check"><input type="checkbox" id="singles"> Auch Karten zeigen, die nur einmal da sind</label>' : ''}
      ${side('get', friend ? `Karten von ${who}` : 'Doppelte von deinem Gegenüber', getNew, getMore, ['Fehlt dir noch', 'Hast du schon'], friend ? `${who} hat gerade keine Karte doppelt.` : 'In diesem Link stehen keine doppelten Karten.')}
      ${side('give', singles ? 'Deine Karten' : 'Deine Doppelten', giveNew, giveMore, friend ? [`Fehlt ${who}`, `Hat ${who} schon`] : ['Fehlt deinem Gegenüber', 'Hat dein Gegenüber schon'], store.owned.size ? 'Du hast gerade keine Karte doppelt. Ab der zweiten gleichen Karte kannst du sie hier anbieten.' : friend ? 'Dein Buch ist noch leer. Scanne zuerst deine eigenen Karten.' : 'Scanne zuerst deine eigenen Karten. Öffne danach diesen Link noch einmal, dann siehst du, was du anbieten kannst.')}
      <p class="fine" ${friend ? 'hidden' : ''}>${you.at ? `Der Link zeigt den Stand vom ${new Date(you.at).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} Uhr. ` : ''}Kommen neue Karten dazu, muss dein Gegenüber einen neuen Link schicken.</p>
      <div class="actions" id="deal" hidden><button type="button" class="btn quiet" id="send">${friend ? 'Anfrage schicken' : 'Vorschlag schicken'}</button><button type="button" class="btn quiet" id="book" ${friend ? 'hidden' : ''}>Tausch ist erledigt</button></div></div>`;
  view.querySelector('.set-app').onclick = showSettings;
  refresh = () => {};
  const update = () => {
    const a = total(chosen(give)); const b = total(chosen(get));
    view.querySelector('#out').textContent = euro(a);
    view.querySelector('#in').textContent = euro(b);
    const gap = Math.abs(a - b);
    view.querySelector('.verdict').textContent = !picked.size ? (both ? 'Tippe Karten an oder lass dir einen Tausch vorschlagen.' : get.length || give.length ? 'Tippe die Karten an, die ihr tauschen wollt.' : 'Hier gibt es gerade nichts zu tauschen.')
      : gap <= Math.max(50, Math.max(a, b) * 0.1) ? '✓ Fairer Tausch' : a > b ? `Du gibst ${euro(gap)} mehr, als du bekommst.` : `Du bekommst ${euro(gap)} mehr, als du gibst.`;
    view.querySelector('#deal').hidden = !picked.size;
    view.querySelectorAll('.rows [aria-pressed]').forEach((x) => x.setAttribute('aria-pressed', picked.has(x.dataset.key)));
  };
  const draw = (x, wishes) => {
    const li = rowFor(x.card, { note: `${x.card.set.name}, ${VARIANTS[x.v]}${wishes.has(x.card.id) ? ', auf der Wunschliste' : ''}`, side: price(x.each), sub: x.n ? `${x.n} übrig` : 'einzige' });
    const b = li.firstChild;
    b.dataset.key = key(x);
    b.classList.add('select');
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => { if (!picked.delete(key(x))) picked.add(key(x)); update(); };
    return li;
  };
  const fill = (id, list, wishes, from = 0) => {
    const ul = view.querySelector(id);
    if (!ul) return;
    ul.append(...list.slice(from, from + 80).map((x) => draw(x, wishes)));
    update();
    if (list.length <= from + 80) return;
    const more = el('<li><button type="button" class="btn quiet more">Mehr anzeigen</button></li>');
    more.firstChild.onclick = () => { more.remove(); fill(id, list, wishes, from + 80); };
    ul.append(more);
  };
  fill('#get', getNew, store.wishes);
  fill('#get-more', getMore, store.wishes);
  fill('#give', giveNew, you.wishes);
  fill('#give-more', giveMore, you.wishes);
  view.querySelector('#fair').onclick = () => {
    picked.clear();
    // Moeglichst nur Karten, die der anderen Seite wirklich fehlen
    const free = (l) => l.filter((x) => x.n);
    let [a, b] = fair(free(giveNew), free(getNew));
    if (!a.length) [a, b] = fair(free(give), free(get));
    for (const x of [...a, ...b]) picked.add(key(x));
    update();
    if (!picked.size) toast('Dafür passen die Werte zu schlecht zusammen. Wähle selbst aus.');
  };
  const lines = (l) => l.map((x) => `${x.card.de}, ${x.card.set.name} ${label(x.card)}, ${VARIANTS[x.v]}`).join('\n') || 'nichts';
  if (friend) {
    const box = view.querySelector('#singles');
    box.checked = singles;
    box.onchange = () => swapView(you, { ...friend, singles: box.checked, picked: [...picked] });
    const send = view.querySelector('#send');
    send.classList.remove('quiet');
    send.onclick = guard(async () => {
      send.disabled = true;
      const items = (l) => chosen(l).map((x) => [x.card.id, x.v, 1]);
      try { await pals.ask(friend.id, items(give), items(get)); } finally { send.disabled = false; }
      location.hash = '#/freunde';
      toast(`Anfrage an ${friend.name} ist raus`, 'Bescheid sagen', () => shareText(`Ich habe dir in Holonox einen Tausch angefragt. Schau mal rein:\n${location.origin}${location.pathname}#/freunde`, 'Nachricht kopiert').catch(console.warn));
    });
  } else view.querySelector('#send').onclick = guard(() => shareText(`Mein Tauschvorschlag:\n\nDu bekommst (${euro(total(chosen(give)))}):\n${lines(chosen(give))}\n\nIch bekomme (${euro(total(chosen(get)))}):\n${lines(chosen(get))}`, 'Vorschlag kopiert'));
  view.querySelector('#book').onclick = guard(async () => {
    const out = chosen(give); const back = chosen(get);
    const run = async (sign) => {
      for (const x of out) await store.change(x.card.id, x.v, -sign);
      for (const x of back) await store.change(x.card.id, x.v, sign);
      await remember();
    };
    await run(1);
    location.hash = '#/listen';
    toast(`Tausch eingetragen: ${out.length} abgegeben, ${back.length} bekommen`, 'Rückgängig', guard(async () => { await run(-1); toast('Tausch zurückgenommen'); refresh(); }));
  });
  update();
}

// ---------- Freunde ----------
const when = (iso) => { const d = new Date(iso); return `${d.toDateString() === new Date().toDateString() ? 'heute' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`; };
const amount = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
const itemsOf = (list) => list.map(([id, v, n]) => { const card = catalog.byId.get(id); return card && { card, v, n, each: prices.of(card, v) }; }).filter(Boolean);
const valueOf = (list) => itemsOf(list).reduce((s, x) => s + x.n * x.each, 0);
const tradeState = (t) => (t.state === 'offen' ? (t.mine ? 'Wartet auf Antwort' : 'Neu, bitte antworten') : t.state === 'ja' ? 'Getauscht' : t.state === 'nein' ? 'Abgelehnt' : 'Zurückgezogen');
const backBar = (href, title, sub) => `<header class="bar"><a class="back" href="${href}" aria-label="Zurück"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></a><div><h1>${title}</h1><p>${sub}</p></div></header>`;

function badge() {
  const n = pals.waiting();
  const tab = document.querySelector('.tabs a[href="#/listen"]');
  tab.querySelector('i')?.remove();
  if (n) tab.append(el(`<i aria-label="${amount(n, 'neue Anfrage', 'neue Anfragen')}">${n}</i>`));
}

function palsChanged({ before, changed, done }) {
  badge();
  const now = pals.state;
  const old = (list, x) => before?.[list].find((y) => y.id === x.id);
  const news = !now ? null : done.length ? `Tausch mit ${done[0].name} ist in deinem Buch eingetragen`
    : before && (now.trades.filter((t) => !t.mine && t.state === 'offen' && !old('trades', t)).map((t) => `${t.name} möchte mit dir tauschen`)[0]
      || now.trades.filter((t) => t.mine && t.state === 'nein' && old('trades', t)?.state === 'offen').map((t) => `${t.name} hat deine Anfrage abgelehnt`)[0]
      || now.friends.filter((f) => f.state === 'rein' && !old('friends', f)).map((f) => `${f.name} möchte dein Freund sein`)[0]
      || now.friends.filter((f) => f.state === 'ja' && old('friends', f)?.state === 'raus').map((f) => `${f.name} und du seid jetzt Freunde`)[0]);
  const page = location.hash.split('/')[1];
  if (news) toast(news, ...(page === 'freunde' ? [] : ['Ansehen', () => { location.hash = '#/freunde'; }]));
  if (done.length) remember().catch(console.warn);
  const typing = document.activeElement?.matches('input:not([type=checkbox])') && document.activeElement.value;
  if (!sheet.open && !typing && (done.length || (changed && ['freunde', 'anfrage', 'listen'].includes(page)))) { const y = scrollY; refresh(); scrollTo(0, y); }
}

function showFriends(code = '') {
  refresh = () => showFriends(code);
  const me = pals.state;
  if (!pals.active()) {
    view.innerHTML = `${dex('Freunde', '<p>Seht gegenseitig eure Karten und fragt Tausche direkt in der App an.</p>')}
      <div class="page"><form class="field"><label for="nick">Dein Spitzname</label><input id="nick" type="text" maxlength="20" autocomplete="off" required minlength="2"><button class="btn">Freunde einschalten</button></form>
        <p class="fine">Du brauchst keine E-Mail und kein Passwort. Damit deine Freunde deine Karten sehen, werden Spitzname, Kartenliste, Wunschliste und Tauschanfragen auf einem Server in Frankfurt gespeichert (Anbieter: Supabase). Nur bestätigte Freunde sehen deine Karten. Deine Fotos bleiben auf dem Handy. Nimm am besten nicht deinen echten Namen. In den Einstellungen kannst du alles wieder löschen.</p></div>`;
    view.querySelector('.set-app').onclick = showSettings;
    const form = view.querySelector('form');
    form.onsubmit = (e) => { e.preventDefault(); guard(async () => {
      const b = form.querySelector('button');
      b.disabled = true;
      try { await pals.join(form.querySelector('input').value); showFriends(code); } finally { b.disabled = false; }
    })(); };
    return;
  }
  if (!me) {
    view.innerHTML = `${dex('Freunde', '<p>Deine Freunde werden geladen …</p><button type="button" class="btn quiet">Noch einmal versuchen</button>')}`;
    view.querySelector('.set-app').onclick = showSettings;
    view.querySelector('.screen .btn').onclick = guard(() => pals.sync());
    return;
  }
  const asks = me.friends.filter((f) => f.state === 'rein');
  const friends = me.friends.filter((f) => f.state === 'ja');
  const out = me.friends.filter((f) => f.state === 'raus');
  const open = me.trades.filter((t) => t.state === 'offen').sort((a, b) => a.mine - b.mine);
  const past = me.trades.filter((t) => t.state !== 'offen');
  view.innerHTML = `${dex('Freunde', `<span>Dein Freundescode, ${esc(me.name)}</span><strong class="mycode">${me.code.slice(0, 4)} ${me.code.slice(4)}</strong><button type="button" class="btn" id="tell">Code verschicken</button>`)}
    <div class="page">
      <form class="field"><label for="code">Code von deinem Freund</label><input id="code" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" required value="${esc(code)}"><button class="btn quiet">Freund hinzufügen</button></form>
      ${asks.length ? '<h2>Möchte dein Freund sein</h2><ul class="pals" id="asks"></ul>' : ''}
      ${open.length ? '<h2>Tauschanfragen</h2><ul class="rows" id="open"></ul>' : ''}
      <h2>Deine Freunde</h2>${friends.length || out.length ? '<ul class="pals" id="friends"></ul>' : '<p class="note">Noch keine. Verschicke deinen Code oder gib den Code von deinem Freund ein.</p>'}
      ${past.length ? '<h2>Letzte Tausche</h2><ul class="rows" id="past"></ul>' : ''}</div>`;
  view.querySelector('.set-app').onclick = showSettings;
  view.querySelector('#tell').onclick = guard(() => shareText(`Lass uns in Holonox Freunde werden! Mein Freundescode: ${me.code}\n${location.origin}${location.pathname}#/freunde/${me.code}`, 'Freundescode kopiert'));
  const form = view.querySelector('form');
  form.onsubmit = (e) => { e.preventDefault(); guard(async () => {
    const b = form.querySelector('button'); const input = form.querySelector('input');
    b.disabled = true;
    const was = new Set(friends.map((f) => f.id));
    try { await pals.addFriend(input.value); } finally { b.disabled = false; }
    if (location.hash.startsWith('#/freunde/')) history.replaceState(null, '', '#/freunde');
    if (!location.hash.startsWith('#/freunde')) return;
    showFriends();
    if (!pals.state.friends.some((f) => f.state === 'ja' && !was.has(f.id))) toast('Anfrage ist raus. Dein Freund muss sie noch bestätigen.');
  })(); };
  view.querySelector('#asks')?.append(...asks.map((f) => {
    const li = el(`<li><span><b>${esc(f.name)}</b></span><button type="button" class="btn">Annehmen</button><button type="button" class="btn quiet">Ablehnen</button></li>`);
    const [yes, no] = li.querySelectorAll('button');
    yes.onclick = guard(async () => { yes.disabled = no.disabled = true; try { await pals.answerFriend(f.id, true); } finally { yes.disabled = no.disabled = false; } });
    no.onclick = guard(async () => { yes.disabled = no.disabled = true; try { await pals.answerFriend(f.id, false); } finally { yes.disabled = no.disabled = false; } });
    return li;
  }));
  view.querySelector('#friends')?.append(...friends.map((f) => el(`<li><a href="#/freund/${f.id}"><span><b>${esc(f.name)}</b><small>${f.at ? `${amount(f.cards, 'Karte', 'Karten')}, Stand ${when(f.at)}` : 'Noch keine Karten'}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7"/></svg></a></li>`)),
    ...out.map((f) => {
      const li = el(`<li><span><b>${esc(f.name)}</b><small>Hat noch nicht bestätigt</small></span><button type="button" class="btn quiet">Zurückziehen</button></li>`);
      li.querySelector('button').onclick = guard(() => pals.answerFriend(f.id, false));
      return li;
    }));
  const tradeRow = (t) => {
    const first = itemsOf(t.get)[0] || itemsOf(t.give)[0];
    const li = el(`<li><a class="row" href="#/anfrage/${t.id}"><span class="row-name">${esc(t.name)}<small>Du bekommst ${amount(t.get.length, 'Karte', 'Karten')}, gibst ${amount(t.give.length, 'Karte', 'Karten')}</small></span><span class="row-side state-${t.state}${t.mine ? '' : ' theirs'}">${tradeState(t)}<small>${when(t.decided || t.at)}</small></span></a></li>`);
    if (first) li.firstChild.prepend(cardImage(first.card));
    return li;
  };
  view.querySelector('#open')?.append(...open.map(tradeRow));
  view.querySelector('#past')?.append(...past.map(tradeRow));
}

// Karten eines Freundes laden; liefert dieselbe Form wie ein Tausch-Link, dazu alle Karten
async function loadFriend(id) {
  const f = await pals.cardsOf(id);
  const all = Object.entries(f.cards).filter(([c]) => catalog.byId.has(c)).flatMap(([c, n]) => Object.entries(n).map(([v, k]) => ({ id: c, v: Number(v), n: k - 1 })));
  const owned = new Map();
  for (const x of all) owned.set(x.id, (owned.get(x.id) || 0) | x.v);
  return { id: f.id, name: f.name, at: f.at, owned, spare: all, wishes: new Set(f.wishes.filter((c) => catalog.byId.has(c))) };
}
async function withFriend(id, fn) {
  const here = location.hash;
  refresh = () => {};
  view.innerHTML = `${backBar('#/freunde', 'Karten werden geladen …', '')}`;
  try {
    const f = await loadFriend(id);
    if (location.hash === here) fn(f);
  } catch (e) {
    if (location.hash !== here) return;
    view.innerHTML = `${backBar('#/freunde', 'Hat nicht geklappt', '')}<div class="page"><p class="note">${esc(e.message)}</p><button type="button" class="btn">Noch einmal versuchen</button></div>`;
    view.querySelector('.btn').onclick = () => withFriend(id, fn);
  }
}

let palMode = 'alle';
function showFriend(f) {
  const all = f.spare.map((x) => { const card = catalog.byId.get(x.id); return { ...x, card, each: prices.of(card, x.v) }; }).sort((a, b) => b.each - a.each);
  const lists = { alle: all, doppelt: all.filter((x) => x.n), fehlt: all.filter((x) => !store.owned.has(x.id)) };
  let shown = 60;
  view.innerHTML = `${backBar('#/freunde', esc(f.name), f.at ? `Stand ${when(f.at)}` : 'Noch keine Karten')}
    <dl class="stats"><div><dt>Verschiedene Karten</dt><dd>${num(f.owned.size)}</dd></div><div><dt>Wert</dt><dd>${euro(all.reduce((s, x) => s + (x.n + 1) * x.each, 0))}</dd></div></dl>
    <div class="page tight"><a class="btn" href="#/tauschen/${f.id}">Tausch anfragen</a></div>
    <div class="filter" role="group" aria-label="Karten filtern">${[['alle', 'Alle'], ['doppelt', `Doppelte (${lists.doppelt.length})`], ['fehlt', `Fehlt mir (${lists.fehlt.length})`]].map(([k, t]) => `<button type="button" data-mode="${k}">${t}</button>`).join('')}</div>
    <div class="page"><p class="fine" id="hint"></p><ul class="rows"></ul><button type="button" class="btn quiet more">Mehr anzeigen</button><button type="button" class="btn quiet danger" id="end">Freundschaft beenden</button></div>`;
  const draw = () => {
    const list = lists[palMode];
    view.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === palMode));
    view.querySelector('#hint').textContent = list.length ? 'Tippe auf eine Karte, die du haben möchtest.' : 'Hier ist gerade keine Karte.';
    view.querySelector('.rows').replaceChildren(...list.slice(0, shown).map((x) => {
      const li = rowFor(x.card, { note: `${x.card.set.name}, ${VARIANTS[x.v]}${store.owned.has(x.id) ? '' : ', fehlt dir'}`, side: price(x.each), sub: x.n ? `${x.n + 1}× da` : '' });
      li.firstChild.onclick = () => { location.hash = `#/tauschen/${f.id}/${encodeURIComponent(x.id)}/${x.v}`; };
      return li;
    }));
    view.querySelector('.more').hidden = list.length <= shown;
  };
  view.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { palMode = b.dataset.mode; shown = 60; draw(); }; });
  view.querySelector('.more').onclick = () => { shown += 100; draw(); };
  view.querySelector('#end').onclick = guard(async () => {
    if (!confirm(`Freundschaft mit ${f.name} beenden? Ihr seht eure Karten dann nicht mehr, und offene Anfragen werden gelöscht.`)) return;
    await pals.answerFriend(f.id, false);
    location.hash = '#/freunde';
  });
  draw();
}

function showOffer(id) {
  refresh = () => showOffer(id);
  const t = pals.state?.trades.find((x) => x.id === id);
  if (!t) { location.hash = '#/freunde'; return; }
  const [a, b] = [valueOf(t.give), valueOf(t.get)];
  const open = t.state === 'offen';
  const gap = Math.abs(a - b);
  view.innerHTML = `${dex(`Tausch mit ${esc(t.name)}`, `<div class="scale"><div><span>Du gibst</span><strong>${euro(a)}</strong></div><div><span>Du bekommst</span><strong>${euro(b)}</strong></div></div><p class="verdict">${open ? (gap <= Math.max(50, Math.max(a, b) * 0.1) ? '✓ Fairer Tausch' : a > b ? `Du gibst ${euro(gap)} mehr, als du bekommst.` : `Du bekommst ${euro(gap)} mehr, als du gibst.`) : `${tradeState(t)}, ${when(t.decided || t.at)}`}</p>`)}
    <div class="page"><h2>Du bekommst</h2><ul class="rows" id="get"></ul><h2>Du gibst</h2><ul class="rows" id="give"></ul>
      ${open ? (t.mine ? `<p class="fine">${esc(t.name)} muss noch antworten.</p><div class="actions"><button type="button" class="btn quiet" id="no">Anfrage zurückziehen</button></div>`
        : '<p class="fine">Nimm an, wenn ihr die Karten wirklich tauscht. Die App trägt den Tausch dann in beide Bücher ein.</p><div class="actions"><button type="button" class="btn" id="yes">Annehmen</button><button type="button" class="btn quiet" id="no">Ablehnen</button></div>') : ''}
      <a class="btn quiet wide-btn" href="#/freunde">Zurück zu den Freunden</a></div>`;
  view.querySelector('.set-app').onclick = showSettings;
  for (const [side, list] of [['#get', t.get], ['#give', t.give]]) {
    const items = itemsOf(list);
    view.querySelector(side).append(...items.map((x) => rowFor(x.card, { note: `${x.card.set.name} ${label(x.card)}, ${VARIANTS[x.v]}`, side: price(x.each), sub: x.n > 1 ? `${x.n}×` : !open || side === '#give' ? '' : store.countOf(x.card.id, x.v) ? 'hast du schon' : 'neu für dich' })));
    if (!list.length) view.querySelector(side).append(el('<li class="note">Nichts</li>'));
    else if (items.length < list.length) view.querySelector(side).append(el('<li class="note">Weitere Karten kennt deine App noch nicht. Lade sie neu.</li>'));
  }
  const buttons = view.querySelectorAll('#yes, #no');
  const reply = (yes) => guard(async () => {
    buttons.forEach((x) => { x.disabled = true; });
    try { await pals.answer(id, yes); } finally { buttons.forEach((x) => { x.disabled = false; }); }
    if (location.hash === `#/anfrage/${id}`) location.hash = '#/freunde';
    if (!yes) toast(t.mine ? 'Anfrage zurückgezogen' : 'Anfrage abgelehnt');
  });
  if (open) view.querySelector('#no').onclick = reply(false);
  if (open && !t.mine) view.querySelector('#yes').onclick = reply(true);
}

// Regelmaessig nachsehen, solange die App offen ist
let ticks = 0;
const look4news = () => { if (!document.hidden && navigator.onLine && pals.active()) pals.sync().catch((e) => { if (e.gone) lostAccount(e); else console.warn(e); }); };
const lostAccount = guard(async (e) => { await pals.reset(); toast(e.message); });
setInterval(() => { if (++ticks % 4 === 0 || ['freunde', 'anfrage', 'freund'].includes(location.hash.split('/')[1])) look4news(); }, 15000);
document.addEventListener('visibilitychange', look4news);
window.addEventListener('online', look4news);

// ---------- Set als Ordnerseiten ----------
function pocket(card) {
  const n = store.count(card.id);
  const b = el(`<button type="button" class="pocket ${n ? 'full' : ''}" aria-label="${esc(card.de)}, Nummer ${esc(card.num)}, ${n ? `${n} vorhanden` : 'fehlt'}"></button>`);
  b.append(cardImage(card, false, true));
  if (n) {
    if (n > 1) b.append(el(`<span class="times">${n}×</span>`));
  } else b.append(el(`<span class="tag"><b>${esc(card.num)}</b>${prices.of(card) ? euro(prices.of(card)) : ''}</span>`));
  b.onclick = () => showCard(card);
  return b;
}

function rowFor(card, { note, side, sub = '' }) {
  const li = el(`<li><button type="button" class="row"><span class="row-name">${esc(card.de)}<small>${esc(note)}</small></span><span class="row-side">${esc(side)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button></li>`);
  li.firstChild.prepend(cardImage(card));
  li.firstChild.onclick = () => showCard(card);
  return li;
}

// Kartenbilder eines Sets im Hintergrund aufs Handy legen. Mobile Daten bleiben unangetastet.
async function stock(cards, wanted) {
  const net = navigator.connection;
  if (net?.saveData || net?.type === 'cellular' || !navigator.onLine || !navigator.serviceWorker?.controller) return;
  const cache = await caches.open('kartenbilder');
  const todo = [...cards];
  const work = async () => {
    while (todo.length && wanted()) {
      const urls = imageUrls(todo.shift());
      if ((await Promise.all(urls.map((u) => cache.match(u)))).some(Boolean)) continue;
      // Der Service Worker legt jedes geladene Bild ab
      for (const url of urls) if ((await fetch(url).catch(() => null))?.ok) break;
    }
  };
  await Promise.all([work(), work(), work()]);
}

const openPage = new Map(); // Set -> zuletzt aufgeschlagene Seite
let missingSort = 'nummer';
let setMode = 'alle';
function showSet(id) {
  const set = catalog.sets.get(id);
  if (!set) { location.hash = '#/buch'; return; }
  const here = location.hash;
  let stocked = false;
  const draw = (keep) => {
    if (!keep) openPage.delete(id);
    const have = ownedIn(set);
    const missing = set.cards.length - have;
    const main = set.cards.filter((c) => /^\d+$/.test(c.num) && Number(c.num) <= set.total);
    view.innerHTML = `
      <header class="bar"><a class="back" href="#/buch" aria-label="Zurück zum Buch"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></a>
        <div><h1>${esc(set.name)} ${setCode(set)}</h1><p>${have} von ${set.cards.length} Karten${main.length && main.length < set.cards.length ? `, ${main.filter((c) => store.owned.has(c.id)).length} von ${main.length} ohne Geheimkarten` : ''}${set.date ? `, erschienen ${set.date.slice(0, 4)}` : ''}</p></div>${logoOf(set)}</header>
      <dl class="stats"><div><dt>Deine Karten</dt><dd>${euro(sumOf(set.cards))}</dd></div><div><dt>Fehlende kosten</dt><dd>${euro(set.cards.reduce((x, c) => x + (store.owned.has(c.id) ? 0 : prices.of(c)), 0))}</dd></div></dl>
      <progress class="wide" max="${set.cards.length}" value="${have}" aria-label="Fortschritt"></progress>
      <div class="filter" role="group" aria-label="Karten filtern">
        ${[['alle', 'Alle'], ['habe', `Habe ich (${have})`], ['fehlt', `Fehlt (${missing})`]].map(([k, t]) => `<button type="button" data-mode="${k}" aria-pressed="${k === setMode}">${t}</button>`).join('')}
      </div>`;
    view.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { setMode = b.dataset.mode; draw(); }; });
    if (setMode === 'fehlt') {
      const list = set.cards.filter((c) => !store.owned.has(c.id));
      const box = el('<div class="page"></div>');
      if (!list.length) box.append(el('<p class="note">Komplett. Aus diesem Set fehlt dir keine Karte.</p>'));
      else {
        const share = el('<button type="button" class="btn quiet">Fehlliste teilen</button>');
        share.onclick = guard(() => shareText(`Mir fehlen aus ${set.name}${set.code ? ` (${set.code})` : ''}:\n${list.map((c) => `${c.num} ${c.de}`).join('\n')}`));
        const ul = el('<ul class="rows"></ul>');
        const pick = el(`<div class="head"><label>Sortieren <select><option value="nummer">Nummer</option><option value="billig">Günstigste zuerst</option><option value="teuer">Teuerste zuerst</option></select></label></div>`);
        const select = pick.querySelector('select');
        const fill = () => {
          const by = { nummer: (a, b) => a.index - b.index, billig: (a, b) => (prices.of(a) || Infinity) - (prices.of(b) || Infinity), teuer: (a, b) => prices.of(b) - prices.of(a) }[missingSort];
          ul.replaceChildren(...[...list].sort(by).map((c) => rowFor(c, { note: [c.num, RARITY[c.rarity] ?? c.rarity].filter(Boolean).join(', '), side: price(prices.of(c)) })));
        };
        select.value = missingSort;
        select.onchange = () => { missingSort = select.value; fill(); };
        fill();
        pick.prepend(share);
        box.append(pick, ul);
      }
      view.append(box);
      return;
    }
    const cards = setMode === 'habe' ? set.cards.filter((c) => store.owned.has(c.id)) : set.cards;
    if (!cards.length) { view.append(el('<p class="note">Aus diesem Set hast du noch keine Karte abgelegt.</p>')); return; }
    const total = Math.ceil(cards.length / 9);
    const turner = el('<div class="turner"><button type="button" aria-label="Seite zurück"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></button><output></output><button type="button" aria-label="Seite vor"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7"/></svg></button></div>');
    const update = (i) => {
      openPage.set(id, i);
      turner.querySelector('output').textContent = `Seite ${i + 1} von ${total}`;
      turner.firstChild.disabled = i === 0;
      turner.lastChild.disabled = i === total - 1;
    };
    const flip = flipBook({
      total,
      start: openPage.get(id) || 0,
      make: (i) => {
        const sleeve = el(`<section class="sleeve" aria-label="Seite ${i + 1} von ${total}"><div class="holes" aria-hidden="true"><i></i><i></i><i></i></div><div class="pockets"></div></section>`);
        sleeve.lastChild.append(...cards.slice(i * 9, i * 9 + 9).map(pocket));
        return sleeve;
      },
      onturn: update,
    });
    view.append(flip.book, turner);
    turner.firstChild.onclick = () => flip.go(flip.at - 1);
    turner.lastChild.onclick = () => flip.go(flip.at + 1);
    update(flip.at);
    if (!stocked) { stocked = true; setTimeout(() => stock(set.cards, () => location.hash === here).catch(console.warn), 2500); }
  };
  draw(true);
  refresh = () => draw(true);
}

async function shareText(text, done = 'Fehlliste kopiert') {
  if (navigator.share) { try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; }
  await navigator.clipboard.writeText(text);
  toast(done);
}

// Verschickt die App selbst. Mit Freunde-Konto steht der eigene Code gleich dabei.
const shareApp = guard(() => {
  const code = pals.state?.code;
  return shareText(`Schau mal, mit Holonox kannst du deine Pokémon-Karten scannen, sammeln und mit mir tauschen:\n${location.origin}${location.pathname}\n\nÖffne den Link am Handy und wähle im Browser-Menü „Zum Startbildschirm hinzufügen“.${code ? `\n\nMein Freundescode: ${code}\nEingeben unter „Listen“, dann „Freunde“.` : ''}`, 'Link zur App kopiert');
});
view.addEventListener('click', (e) => { if (e.target.closest('.tell-app')) shareApp(); });

// ---------- Suche ----------
let lastQuery = '';
let onlyMine = false;
function showSearch() {
  view.innerHTML = `<header class="bar"><h1>Karte suchen</h1></header>
    <div class="page"><input type="search" id="q" placeholder="Glurak oder 6/165" aria-label="Name oder Nummer" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
    <label class="check"><input type="checkbox" id="mine"> Nur Karten, die ich habe</label>
    <p class="note" id="hits"></p><div class="results"></div></div>`;
  const input = view.querySelector('#q');
  const mine = view.querySelector('#mine');
  input.value = lastQuery;
  mine.checked = onlyMine;
  const draw = () => {
    lastQuery = input.value;
    onlyMine = mine.checked;
    const limit = 60;
    const found = search(catalog, lastQuery, limit, onlyMine ? (c) => store.owned.has(c.id) : undefined);
    view.querySelector('#hits').textContent = !lastQuery.trim() ? 'Suche nach deutschem oder englischem Namen, Setname oder der Nummer unten auf der Karte.'
      : !found.length ? 'Keine Karte gefunden. Prüfe die Schreibweise oder suche nach der Nummer.'
        : found.length === limit ? `Die ersten ${limit} Treffer. Mit dem Setnamen grenzt du weiter ein.` : `${found.length} Treffer`;
    view.querySelector('.results').replaceChildren(...found.map((card) => {
      const n = store.count(card.id);
      const b = el(`<button type="button" class="hit ${n ? 'mine' : ''}"><span class="hit-text"><b>${esc(card.de)}</b>${esc(card.set.name)}<br>${esc(label(card))}<strong>${price(prices.of(card))}</strong>${n ? `<em>${n}× im Buch</em>` : ''}</span></button>`);
      b.prepend(cardImage(card));
      b.onclick = () => showCard(card);
      return b;
    }));
  };
  let t;
  input.oninput = () => { clearTimeout(t); t = setTimeout(draw, 180); };
  mine.onchange = draw;
  draw();
  refresh = draw;
}

// ---------- Einzelne Karte ----------
function openSheet() { if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
sheet.addEventListener('click', (e) => { if (e.target === sheet && !sheet.classList.contains('scanned')) sheet.close(); });

// Zuerst die Ausfuehrungen mit eigenem Marktpreis, die gibt es sicher
const bestVariants = (card) => variantsOf(card).sort((a, b) => prices.exact(card, b) - prices.exact(card, a));
function variantPick(options, chosen) {
  const pick = el('<fieldset class="pick"><legend>Welche Ausführung?</legend></fieldset>');
  options.forEach((v) => pick.append(el(`<label><input type="radio" name="variant" value="${v}" ${v === chosen ? 'checked' : ''}><span>${VARIANTS[v]}</span></label>`)));
  return pick;
}
function printTile(c, on, named) {
  const b = el(`<button type="button" class="print" aria-pressed="${on}"><span><b>${named ? `${esc(c.de)}, ` : ''}${esc(c.set.name)}</b>${setCode(c.set)} ${esc(label(c))}<strong>${price(prices.of(c))}</strong></span></button>`);
  b.append(cardImage(c));
  return b;
}

// scan: { photo } wenn die Karte gerade gescannt wurde
function showCard(card, scan) {
  const info = [RARITY[card.rarity] ?? card.rarity, card.en !== card.de ? `englisch ${card.en}` : '', card.like?.length ? `Motiv aus ${catalog.cards[card.like[0]].set.name}` : ''].filter(Boolean).join(', ');
  sheet.onclose = null;
  sheet.classList.toggle('scanned', Boolean(scan));
  sheet.innerHTML = `<div class="card-top"></div>
    <h2 tabindex="-1" autofocus>${esc(card.de)}</h2><p class="meta">${esc(card.set.name)} ${setCode(card.set)} ${esc(label(card))}${info ? `<br>${esc(info)}` : ''}</p>
    <a class="price" href="${prices.link(card)}" target="_blank" rel="noopener"><span>Marktwert</span><strong></strong><small>Bei Cardmarket suchen</small></a>
    <div class="variants"></div><div class="actions"></div>`;
  sheet.querySelector('.card-top').append(holo(cardImage(card, true), card));
  const options = bestVariants(card);
  let shownVariant;
  const top = sheet.querySelector('.card-top');
  const showPrice = (v) => {
    shownVariant = v;
    sheet.querySelector('.price strong').textContent = priceOf(card, v);
    sheet.querySelectorAll('[data-price]').forEach((t) => { t.textContent = priceOf(card, Number(t.dataset.price)); });
  };
  if (prices.stale(card)) {
    prices.refresh([card]).then(async (n) => {
      if (!n) return;
      await store.setMeta('live', prices.live);
      if (top.isConnected) showPrice(shownVariant);
      if (!scan) refresh();
    }).catch(console.warn);
  }
  showPrice(scan ? options[0] : Number(Object.keys(store.owned.get(card.id)?.n || {})[0]) || options[0]);
  if (scan?.photo) {
    const u = URL.createObjectURL(scan.photo);
    const shot = el('<figure><img alt="Dein Scan"><figcaption>Dein Scan</figcaption></figure>');
    shot.firstChild.onload = () => URL.revokeObjectURL(u);
    shot.firstChild.src = u;
    sheet.querySelector('.card-top').append(shot);
  }
  const box = sheet.querySelector('.variants');
  const actions = sheet.querySelector('.actions');
  if (scan) {
    const n = store.count(card.id);
    box.append(el(`<p class="${n ? 'dupe' : 'new'}">${n ? `Hast du schon ${n}×` : 'Fehlt dir noch'}</p>`));
    const pick = variantPick(options, options[0]);
    pick.onchange = (e) => showPrice(Number(e.target.value));
    box.append(pick);
    const add = el('<button type="button" class="btn">Ins Buch legen</button>');
    add.onclick = guard(async () => {
      add.disabled = true;
      try {
        await fileCard(card, Number(sheet.querySelector('[name=variant]:checked')?.value || options[0]), scan.photo);
        sheet.close();
      } finally { add.disabled = false; }
    });
    const wrong = el('<button type="button" class="btn quiet">Falsche Karte</button>');
    wrong.onclick = () => { scan.wrong = true; sheet.close(); };
    actions.append(add, wrong);
    // Reihenfolge merken, damit beim Wechseln nichts springt
    scan.prints ??= [...new Set([card, ...printsOf(card, scan.ranked), ...(scan.sure ? [] : scan.ranked.filter((x) => x.art > 0.5).map((x) => x.card))])];
    if (!scan.prints.includes(card)) scan.prints = [card, ...printsOf(card, scan.ranked)];
    if (scan.prints.length > 1) {
      const choose = el(`<section class="sets-pick ${scan.sure ? '' : 'check-set'}"><h3>${scan.sure ? 'Aus welchem Set?' : 'Bitte prüfe das Set'}</h3><p>${scan.sure ? '' : 'Die Nummer war nicht sicher lesbar. '}Kürzel und Nummer stehen unten auf der Karte.</p><div class="strip" role="group" aria-label="Set wählen"></div></section>`);
      const strip = choose.lastChild;
      strip.append(...scan.prints.map((c) => {
        const b = printTile(c, c === card, c.en !== card.en);
        b.onclick = () => {
          if (c === card) return;
          const at = [strip.scrollLeft, sheet.scrollTop];
          scan.sure = true;
          showCard(c, scan);
          sheet.querySelector('.strip').scrollLeft = at[0];
          sheet.scrollTop = at[1];
        };
        return b;
      }));
      sheet.querySelector('.price').before(choose);
    }
    sheet.onclose = () => scan.resume(!scan.wrong);
  } else {
    sheet.onclose = null;
    const known = variantsOf(card);
    const shown = Object.keys(VARIANTS).map(Number).filter((v) => known.includes(v) || store.countOf(card.id, v));
    for (const v of shown) {
      const row = el(`<div class="stepper"><span>${VARIANTS[v]}<small data-price="${v}">${priceOf(card, v)}</small></span><button type="button" aria-label="${VARIANTS[v]} entfernen">−</button><output>${store.countOf(card.id, v)}</output><button type="button" aria-label="${VARIANTS[v]} hinzufügen">+</button></div>`);
      const [minus, plus] = row.querySelectorAll('button');
      const step = (by) => guard(async () => {
        await store.change(card.id, v, by);
        row.querySelector('output').textContent = store.countOf(card.id, v);
        minus.disabled = !store.countOf(card.id, v);
        refresh();
      });
      minus.disabled = !store.countOf(card.id, v);
      minus.onclick = step(-1);
      plus.onclick = step(1);
      box.append(row);
    }
    store.getPhoto(card.id).then((blob) => {
      if (!blob) return;
      const u = URL.createObjectURL(blob);
      const shot = el('<figure><img alt="Dein Scan"><figcaption>Dein Scan</figcaption></figure>');
      shot.firstChild.onload = () => URL.revokeObjectURL(u);
      shot.firstChild.src = u;
      top.append(shot);
    }).catch(() => {});
    if (!location.hash.startsWith('#/set/')) actions.append(el(`<a class="btn quiet" href="#/set/${encodeURIComponent(card.set.id)}">Set im Buch öffnen</a>`));
    const heart = el('<button type="button" class="btn quiet"></button>');
    const paint = () => { const on = store.wishes.has(card.id); heart.textContent = on ? 'Von der Wunschliste nehmen' : 'Wünschen'; };
    heart.onclick = guard(async () => { await store.wish(card.id, !store.wishes.has(card.id)); paint(); refresh(); });
    paint();
    actions.append(heart);
    const close = el('<button type="button" class="btn quiet">Schließen</button>');
    close.onclick = () => sheet.close();
    actions.append(close);
  }
  openSheet();
}

async function fileCard(card, variant, photo) {
  await store.change(card.id, variant, 1);
  if (store.wishes.has(card.id)) await store.wish(card.id, false);
  if (photo) await store.setPhoto(card.id, photo).catch(console.warn); // Foto ist nur Beigabe
  navigator.vibrate?.(40);
  remember().catch(console.warn);
  const each = prices.of(card, variant);
  toast(`${card.de} liegt im Buch${each ? `, ${euro(each)}` : ''}. Set: ${ownedIn(card.set)} von ${card.set.cards.length}`, 'Rückgängig', guard(async () => {
    await store.change(card.id, variant, -1);
    if (!store.owned.has(card.id)) await store.setPhoto(card.id, null);
    toast(`${card.de} wieder entfernt`);
    if (!location.hash.startsWith('#/scan')) refresh();
  }));
}

// ---------- Scannen ----------
function showScan() {
  view.innerHTML = `<div class="camera"><video playsinline muted></video>
    <div class="aim"><div class="frame"><i></i><span class="hint-name">Name</span><span class="hint-num">Nummer</span></div></div>
    <button type="button" class="torch" hidden aria-pressed="false">Licht</button>
    <div class="scan-panel"><p class="status" role="status">Kamera startet …</p><div class="guesses"></div>
      <button type="button" class="btn shoot" disabled>Foto machen</button>
      <div class="switch" role="group" aria-label="Was scannst du?"><button type="button" data-kind="karte">Einzelne Karte</button><button type="button" data-kind="seite">Ganze Seite (9 Karten)</button></div></div></div>`;
  refresh = () => {};
  const status = view.querySelector('.status');
  const guesses = view.querySelector('.guesses');
  const say = (t) => { if (status.textContent !== t) status.textContent = t; };
  let shown = '';
  const frame = view.querySelector('.frame');
  const shoot = view.querySelector('.shoot');
  let page = setting('seite');
  const auto = setting('laufend');
  const working = (on) => view.querySelector('.camera')?.classList.toggle('reading', on);
  const mode = (on) => {
    page = on;
    setting('seite', on);
    frame.classList.toggle('sheet9', on);
    shoot.hidden = !on && auto;
    shoot.textContent = on ? 'Seite aufnehmen' : 'Foto machen';
    guesses.replaceChildren();
    shown = '';
    view.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.kind === 'seite') === on)));
    working(false);
    if (on) { mine.paused = true; say('Lege die Ordnerseite so hin, dass jede Karte in ihrem Feld liegt.'); } else { mine.next({ waitForChange: false }); if (!auto) say('Lege die Karte in den Rahmen und mach ein Foto.'); }
  };
  // Zurueck zur Kamera; hat das Handy sie inzwischen beendet, neu starten
  const resume = (waitForChange) => {
    if (scanner !== mine) return;
    if (!mine.alive) { stopScan(); showScan(); return; }
    mine.next({ waitForChange });
    if (page || !auto) { mine.video.play().catch(() => {}); mode(page); }
  };
  view.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { if (!shoot.disabled) mode(b.dataset.kind === 'seite'); }; });
  frame.append(...Array.from({ length: 9 }, () => el('<u></u>')));
  shoot.onclick = guard(async () => {
    shoot.disabled = true;
    try {
      if (!page) {
        working(true);
        say('Ruhig halten …');
        const found = await mine.readCard(say);
        if (!found || scanner !== mine) return;
        working(false);
        navigator.vibrate?.(20);
        if (found.card) showCard(found.card, { ...found, resume });
        else { resume(false); say('Keine Karte erkannt. Geh näher heran, vermeide Spiegelungen und versuche es noch einmal.'); }
        return;
      }
      say('Karte 1 von 9 …');
      const cells = await mine.readPage((done) => {
        if (scanner !== mine) return;
        frame.querySelectorAll('u')[done.length - 1].className = done.at(-1).card ? 'ok' : 'none';
        say(done.length < 9 ? `Karte ${done.length + 1} von 9 …` : 'Fertig');
      });
      if (!cells || scanner !== mine) return;
      navigator.vibrate?.(20);
      showPage(cells, () => resume(false));
    } catch (e) { resume(false); throw e; } finally {
      shoot.disabled = false;
      frame.querySelectorAll('u').forEach((u) => { u.className = ''; });
    }
  });
  const mine = scanner = new Scanner({
    video: view.querySelector('video'), frame: view.querySelector('.frame'), catalog, looks,
    onProgress({ state, ranked = [], frames = 0 }) {
      if (page || !auto) return;
      view.querySelector('.camera')?.classList.toggle('reading', state === 'reading');
      if (state === 'loading') say('Texterkennung wird geladen …');
      if (state === 'broken') say('Die Texterkennung konnte nicht geladen werden. Prüfe die Verbindung und öffne die App neu.');
      if (state === 'swap') say('Lege die nächste Karte in den Rahmen.');
      if (state === 'reading') {
        const top = ranked.filter((r) => r.score > 1.3 && (r.art > 0.7 || r.name > 0.8 || r.number > 0.8)).slice(0, 4);
        say(top.length ? 'Ist es eine davon? Antippen oder weiter ruhig halten.'
          : frames > 6 ? 'Noch nichts erkannt. Fülle den Rahmen genau aus und vermeide Spiegelungen.' : 'Karte in den Rahmen halten. Name und Nummer müssen scharf sein.');
        const key = top.map((r) => r.card.id).join();
        if (!key || key === shown) return; // Vorschlaege stehen lassen, bis es bessere gibt
        shown = key;
        guesses.replaceChildren(...top.map(({ card }) => {
          const b = el(`<button type="button"><b>${esc(card.de)}</b>${esc(card.set.name)} ${esc(label(card))}<strong>${price(prices.of(card))}</strong></button>`);
          b.onclick = async () => { mine.paused = true; mine.seen = mine.signature(); hit({ card, ranked, photo: await mine.photo() }); };
          return b;
        }));
      }
    },
    onMatch: (m) => hit(m),
  });
  const hit = guard(({ card, photo, ranked }) => {
    guesses.replaceChildren();
    shown = '';
    if (scanner !== mine) return;
    // Die Karte bleibt stehen, bis Set und Ausfuehrung bestaetigt sind
    navigator.vibrate?.(20);
    showCard(card, { photo, ranked, sure: true, resume });
  });
  mine.auto = auto;
  mode(Boolean(page));
  mine.start().then(() => {
    shoot.disabled = false;
    const torch = view.querySelector('.torch');
    if (scanner !== mine || !mine.hasTorch) return;
    torch.hidden = false;
    torch.onclick = guard(async () => { const on = torch.getAttribute('aria-pressed') !== 'true'; await mine.torch(on); torch.setAttribute('aria-pressed', on); });
  }).catch((e) => {
    if (scanner !== mine) return;
    console.warn(e);
    const why = {
      NotAllowedError: 'Die App darf die Kamera nicht benutzen. Erlaube den Zugriff in den Einstellungen deines Browsers und öffne „Scannen“ erneut.',
      NotFoundError: 'Dieses Gerät hat keine Kamera. Du kannst Karten über die Suche eintragen.',
      NotReadableError: 'Die Kamera wird gerade von einer anderen App benutzt. Schließe sie und öffne „Scannen“ erneut.',
      Insecure: 'Der Browser gibt die Kamera nur über eine sichere Adresse (https) frei.',
    }[e.name] || 'Die Kamera lässt sich nicht starten. Du kannst Karten über die Suche eintragen.';
    say(why);
  });
}
// Ergebnis einer Ordnerseite: neun Felder pruefen, dann alle zusammen ablegen
function showPage(cells, done) {
  for (const c of cells) if (c.card) c.v = bestVariants(c.card)[0];
  const overview = () => {
    const found = cells.filter((c) => c.card);
    const sum = found.reduce((x, c) => x + prices.of(c.card, c.v), 0);
    const open = found.filter((c) => !c.sure).length;
    sheet.onclose = done;
    sheet.classList.add('scanned');
    sheet.innerHTML = `<h2 tabindex="-1" autofocus>${found.length ? `${found.length} ${found.length === 1 ? 'Karte' : 'Karten'} erkannt` : 'Keine Karte erkannt'}</h2>
      <p class="meta">${found.length ? `Zusammen ${euro(sum)}. ${open ? `Bitte prüfe ${open === 1 ? 'das gelbe Feld' : `die ${open} gelben Felder`}.` : 'Tippe auf ein Feld, um es zu ändern.'}` : 'Halte das Handy gerade über die Seite und vermeide Spiegelungen.'}</p>
      <div class="nine"></div><div class="actions">${found.length ? `<button type="button" class="btn" id="all">${found.length === 1 ? 'Karte' : `${found.length} Karten`} ins Buch legen</button>` : ''}<button type="button" class="btn quiet" id="again">${found.length ? 'Verwerfen' : 'Nochmal versuchen'}</button></div>`;
    sheet.querySelector('.nine').append(...cells.map((c, i) => {
      const n = c.card ? store.count(c.card.id) : 0;
      const b = el(`<button type="button" class="${c.card ? (c.sure ? 'sure' : 'ask') : 'none'}" aria-label="Feld ${i + 1}: ${c.card ? `${esc(c.card.de)}${c.sure ? '' : ', bitte prüfen'}` : 'leer'}"></button>`);
      if (c.card) b.append(cardImage(c.card), el(`<span class="tag"><b>${c.sure ? (n ? `${n}× da` : 'Neu') : 'Prüfen'}</b>${prices.of(c.card, c.v) ? euro(prices.of(c.card, c.v)) : ''}</span>`));
      else b.append(el('<span class="blank">Leer</span>'));
      b.onclick = () => pickCell(c);
      return b;
    }));
    sheet.querySelector('#again').onclick = () => sheet.close();
    const all = sheet.querySelector('#all');
    if (all) all.onclick = guard(async () => {
      all.disabled = true;
      const filed = [];
      try {
        for (const c of found) {
          await store.change(c.card.id, c.v, 1);
          filed.push(c);
          if (store.wishes.has(c.card.id)) await store.wish(c.card.id, false);
          await store.setPhoto(c.card.id, c.photo).catch(console.warn);
        }
      } finally {
        if (filed.length) {
          remember().catch(console.warn);
          toast(`${filed.length} ${filed.length === 1 ? 'Karte liegt' : 'Karten liegen'} im Buch, ${euro(sum)}`, 'Rückgängig', guard(async () => {
            for (const c of filed) { await store.change(c.card.id, c.v, -1); if (!store.owned.has(c.card.id)) await store.setPhoto(c.card.id, null); }
            toast('Seite wieder entfernt');
          }));
          sheet.close();
        }
      }
    });
    openSheet();
  };
  const pickCell = (cell) => {
    const u = URL.createObjectURL(cell.photo);
    const options = [...new Set([cell.card, ...cell.ranked.map((x) => x.card), ...(cell.card ? printsOf(cell.card) : [])].filter(Boolean))].slice(0, 60);
    sheet.innerHTML = `<div class="card-top"><figure><img src="${u}" alt="Dein Scan"><figcaption>Dein Scan</figcaption></figure></div>
      <h2 tabindex="-1" autofocus>${cell.card ? esc(cell.card.de) : 'Welche Karte ist das?'}</h2>${cell.card ? `<p class="meta">${esc(cell.card.set.name)} ${setCode(cell.card.set)} ${esc(label(cell.card))}</p>` : ''}
      <section class="sets-pick"><h3>Passende Karten</h3><div class="strip" role="group" aria-label="Karte wählen"></div></section>
      <div class="variants"></div><div class="actions"><button type="button" class="btn" id="ok">Übernehmen</button><button type="button" class="btn quiet" id="skip">Feld leer lassen</button></div>`;
    sheet.querySelector('img').onload = () => URL.revokeObjectURL(u);
    if (cell.card) sheet.querySelector('.card-top').prepend(cardImage(cell.card, true));
    const strip = sheet.querySelector('.strip');
    strip.append(...options.map((c) => {
      const b = printTile(c, c === cell.card, c.en !== cell.card?.en);
      b.onclick = () => { const x = strip.scrollLeft; cell.card = c; cell.v = bestVariants(c)[0]; pickCell(cell); sheet.querySelector('.strip').scrollLeft = x; };
      return b;
    }));
    if (cell.card) {
      const pick = variantPick(bestVariants(cell.card), cell.v);
      pick.onchange = (e) => { cell.v = Number(e.target.value); };
      sheet.querySelector('.variants').append(pick);
    }
    sheet.querySelector('#ok').onclick = () => { cell.sure = Boolean(cell.card); overview(); };
    sheet.querySelector('#skip').onclick = () => { cell.card = null; cell.sure = false; overview(); };
    sheet.scrollTop = 0;
  };
  overview();
}

const stopScan = () => { scanner?.stop(); scanner = null; };
document.addEventListener('visibilitychange', () => {
  if (!location.hash.startsWith('#/scan') || sheet.open) return;
  if (document.hidden) stopScan(); else if (!scanner) showScan();
});

async function saveFile(file, done) {
  // Installierte iPhone-Apps koennen nicht direkt herunterladen, dort hilft "Teilen"
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(done);
}

// ---------- Einstellungen ----------
function showSettings() {
  sheet.onclose = null;
  sheet.classList.remove('scanned');
  sheet.innerHTML = `<h2>Sicherung und Einstellungen</h2>
    <div class="actions"><button type="button" class="btn quiet" id="app">App mit Freunden teilen</button></div>
    <p>${pals.active() ? 'Deine Fotos liegen nur auf diesem Handy, die Kartenliste sehen auch deine Freunde.' : 'Deine Sammlung liegt nur auf diesem Handy.'} Sichere sie ab und zu als Datei, damit sie ein neues Handy oder gelöschte Browserdaten übersteht.${pals.active() ? ' In der Sicherung steckt auch dein Freunde-Konto, gib sie deshalb nicht weiter.' : ''}</p>
    <div class="actions"><button type="button" class="btn" id="save">Sicherung speichern</button>
    <label class="btn quiet">Sicherung laden<input type="file" accept="application/json,.json" id="load"></label></div>
    <label class="check"><input type="checkbox" id="own"> Eigene Scans statt der Kartenbilder zeigen</label>
    <label class="check"><input type="checkbox" id="live"> Einzelne Karten laufend erkennen, ohne Foto-Knopf</label>
    ${pals.active() ? '<h3>Freunde</h3><div class="actions"><button type="button" class="btn quiet" id="rename">Spitznamen ändern</button><button type="button" class="btn quiet danger" id="leave">Freunde-Konto löschen</button></div>' : ''}
    <p class="fine">Kartendaten von TCGdex und pokemon-tcg-data, Stand ${esc(catalog.built.split('-').reverse().join('.'))}. Preise von Cardmarket. Kartenbilder und aktuelle Preise werden bei Bedarf von tcgdex.net und pokemontcg.io geladen, dabei wird nur die Kartennummer übertragen. Inoffizielles Fanprojekt, nicht mit Nintendo oder The Pokémon Company verbunden.</p>
    <div class="actions"><button type="button" class="btn quiet" id="close">Schließen</button></div>`;
  const own = sheet.querySelector('#own');
  own.checked = setting('eigeneFotos');
  const live = sheet.querySelector('#live');
  live.checked = setting('laufend');
  live.onchange = () => setting('laufend', live.checked);
  own.onchange = () => setting('eigeneFotos', own.checked);
  sheet.querySelector('#close').onclick = () => sheet.close();
  if (pals.active()) {
    sheet.querySelector('#rename').onclick = guard(async () => {
      const name = prompt('Neuer Spitzname', pals.state?.name || '');
      if (name === null) return;
      await pals.rename(name);
      sheet.close(); refresh(); toast('Spitzname geändert');
    });
    sheet.querySelector('#leave').onclick = guard(async () => {
      if (!confirm('Freunde-Konto löschen? Spitzname, Kartenliste, Freunde und Anfragen werden vom Server gelöscht. Deine Karten auf dem Handy bleiben.')) return;
      await pals.leave();
      sheet.close(); refresh(); toast('Freunde-Konto gelöscht');
    });
  }
  sheet.querySelector('#app').onclick = shareApp;
  sheet.querySelector('#save').onclick = guard(saveBackup);
  sheet.querySelector('#load').onchange = guard(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || (store.owned.size && !confirm('Die Sicherung ersetzt alle Karten, die jetzt im Buch liegen. Fortfahren?'))) return;
    let r;
    try { r = await store.restore(await file.text(), (id) => catalog.byId.has(id)); } catch (err) {
      if (err instanceof SyntaxError) throw new Error('Die Datei ist keine Holonox-Sicherung.');
      throw err;
    }
    await pals.load();
    pals.sync().catch(console.warn);
    badge();
    sheet.close();
    refresh();
    toast(`${r.cards === 1 ? '1 Karte' : `${r.cards} Karten`} geladen${r.skipped ? `, ${r.skipped} unbekannte ausgelassen` : ''}`);
  });
  openSheet();
}

// ---------- Start ----------
function route() {
  stopScan();
  sheet.onclose = null;
  if (sheet.open) sheet.close();
  const [, name = 'buch', arg, card, v] = location.hash.split('/');
  document.body.classList.toggle('scanning', name === 'scan');
  document.querySelectorAll('.tabs a').forEach((a) => {
    const on = a.hash === `#/${{ set: 'buch', tausch: 'listen', freunde: 'listen', freund: 'listen', tauschen: 'listen', anfrage: 'listen' }[name] || name}`;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (name === 'set') { setMode = 'alle'; showSet(decodeURIComponent(arg || '')); } else if (name === 'scan') showScan(); else if (name === 'suche') showSearch(); else if (name === 'wert') showValue(); else if (name === 'listen') showLists(); else if (name === 'tausch') showSwap(arg || ''); else if (name === 'freunde') showFriends(arg || ''); else if (name === 'freund') withFriend(arg, showFriend); else if (name === 'anfrage') showOffer(arg); else if (name === 'tauschen') {
    const want = card && `${decodeURIComponent(card)}/${v}`;
    withFriend(arg, (f) => swapView(f, { id: f.id, name: f.name, picked: want ? [`get/${want}`] : [], singles: Boolean(want) && !f.spare.some((x) => x.n && `${x.id}/${x.v}` === want) }));
  } else showBook();
}

try {
  // Ohne Fingerabdruecke erkennt der Scanner weiter ueber Name und Nummer
  const looksFile = fetch('data/looks.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  const priceFile = fetch('data/prices.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [data] = await Promise.all([fetch('data/cards.json').then((r) => { if (!r.ok) throw new Error(`Katalog: ${r.status}`); return r.json(); }), store.open()]);
  catalog = buildCatalog(data);
  looksFile.then((b) => { if (b?.byteLength === catalog.cards.length * SIZE) { looks = new Looks(b); if (scanner) scanner.looks = looks; } });
  const [file, live, stored] = await Promise.all([priceFile, store.getMeta('live'), store.getMeta('preise')]);
  const newest = [file, stored].filter((f) => fits(f, catalog)).sort((a, b) => b.date.localeCompare(a.date))[0];
  prices = new Prices(newest, live);
  daily(prices.date, catalog).then(async (fresh) => {
    if (!fresh) return;
    prices = new Prices(fresh, prices.live);
    await store.setMeta('preise', fresh);
    await remember();
    if (!sheet.open && !location.hash.startsWith('#/tausch')) refresh();
  }).catch(console.warn);
  remember().catch(console.warn);
  window.addEventListener('hashchange', route);
  if (!location.hash) history.replaceState(null, '', '#/buch');
  route();
  document.body.dataset.ready = '1'; // js/start.js gibt die App frei
  await pals.start(palsChanged);
  badge();
  if (/^#\/(freund|anfrage|tauschen|listen)/.test(location.hash)) route(); // das Konto war beim ersten Zeichnen noch nicht geladen
} catch (e) {
  console.error(e);
  document.body.dataset.ready = '1';
  view.innerHTML = '<p class="note">Holonox lässt sich nicht öffnen. Falls du im privaten Modus bist, öffne die App in einem normalen Fenster. Sonst prüfe die Verbindung und lade neu.</p>';
}
if ('serviceWorker' in navigator) {
  const update = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (update) toast('Neue Version ist da', 'Neu laden', () => location.reload()); });
  navigator.serviceWorker.register('sw.js').catch(console.warn);
}
