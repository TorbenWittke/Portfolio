import { buildCatalog, search } from './match.js';
import * as store from './store.js';
import { Scanner } from './scanner.js';
import { Looks, SIZE } from './look.js';

const view = document.getElementById('view');
const sheet = document.getElementById('sheet');
const toastBox = document.getElementById('toast');
let catalog;
let looks;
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

// Bildquellen der Reihe nach probieren, am Ende das eigene Foto
function cardImage(card, big) {
  const box = el(`<span class="art"><span class="blank"><b>${esc(card.num)}</b>${esc(card.de)}</span></span>`);
  const q = big ? 'high.webp' : 'low.webp';
  const path = `${card.set.serie}/${card.set.id}/${encodeURIComponent(card.num)}/${q}`;
  const list = [`https://assets.tcgdex.net/de/${path}`, `https://assets.tcgdex.net/en/${path}`];
  if (card.set.alt) list.push(`https://images.pokemontcg.io/${card.set.alt}/${encodeURIComponent(card.num.replace(/^0+(?=.)/, ''))}${big ? '_hires' : ''}.png`);
  const img = new Image();
  img.alt = card.de;
  img.loading = big ? 'eager' : 'lazy';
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
  if (setting('eigeneFotos')) own().then((ok) => ok || next()); else next();
  return box;
}

// ---------- Buch ----------
function setRow(set) {
  const have = ownedIn(set);
  const all = set.cards.length;
  return `<li><a class="set" href="#/set/${encodeURIComponent(set.id)}">
    <span class="set-name">${esc(set.name)} ${setCode(set)}</span>
    <span class="set-count">${have ? `<b>${have}</b> von ${all}` : `${all} Karten`}</span>
    ${have ? `<progress max="${all}" value="${have}" aria-label="${have} von ${all} Karten"></progress>` : ''}
  </a></li>`;
}

function showBook() {
  const sets = [...catalog.sets.values()];
  const started = sets.filter(ownedIn).sort((a, b) => ownedIn(b) / b.cards.length - ownedIn(a) / a.cards.length);
  let copies = 0;
  for (const id of store.owned.keys()) copies += store.count(id);
  const kinds = store.owned.size;
  const extra = copies - kinds;
  view.innerHTML = `
    <header class="cover">
      <div class="sticker"><h1>Kartenbuch</h1><p>${kinds ? `${kinds === 1 ? '1 Karte' : `${num(kinds)} verschiedene Karten`}${extra ? ` und ${num(extra)} doppelte` : ''}` : 'Noch leer'}</p></div>
      <button class="gear" type="button" aria-label="Sicherung und Einstellungen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button>
    </header>
    <div class="page">
      ${started.length ? `<h2>Angefangene Sets</h2><ul class="sets">${started.map(setRow).join('')}</ul>` : '<div class="start"><p>Scanne deine erste Karte. Sie landet automatisch im richtigen Set, und du siehst sofort, welche Karten dort noch fehlen.</p><a class="btn" href="#/scan">Erste Karte scannen</a></div>'}
      <h2>Alle Sets</h2>
      ${catalog.series.map((s) => `<details data-serie="${esc(s.id)}"><summary>${esc(s.name)}</summary><ul class="sets"></ul></details>`).join('')}
    </div>`;
  for (const d of view.querySelectorAll('details')) {
    d.ontoggle = () => { if (d.open) d.querySelector('ul').innerHTML = sets.filter((s) => s.serie === d.dataset.serie).map(setRow).join(''); };
  }
  view.querySelector('.gear').onclick = showSettings;
  refresh = showBook;
}

// ---------- Set als Ordnerseiten ----------
function pocket(card) {
  const n = store.count(card.id);
  const b = el(`<button type="button" class="pocket ${n ? 'full' : ''}" aria-label="${esc(card.de)}, Nummer ${esc(card.num)}, ${n ? `${n} vorhanden` : 'fehlt'}"></button>`);
  if (n) {
    b.append(cardImage(card));
    if (n > 1) b.append(el(`<span class="times">${n}×</span>`));
  } else b.append(el(`<span class="empty"><b>${esc(card.num)}</b>${esc(card.de)}</span>`));
  b.onclick = () => showCard(card);
  return b;
}

function rowFor(card) {
  const n = store.count(card.id);
  const li = el(`<li><button type="button" class="row"><span class="row-num">${esc(card.num)}</span><span class="row-name">${esc(card.de)}${card.en !== card.de ? `<small>${esc(card.en)}</small>` : ''}</span><span class="row-side">${n ? `${n}×` : esc(RARITY[card.rarity] ?? card.rarity)}</span></button></li>`);
  li.firstChild.onclick = () => showCard(card);
  return li;
}

let setMode = 'alle';
function showSet(id) {
  const set = catalog.sets.get(id);
  if (!set) { location.hash = '#/buch'; return; }
  const draw = (keep) => {
    const oldScroll = keep ? view.querySelector('.pages')?.scrollLeft || 0 : 0;
    const have = ownedIn(set);
    const missing = set.cards.length - have;
    view.innerHTML = `
      <header class="bar"><a class="back" href="#/buch" aria-label="Zurück zum Buch"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></a>
        <div><h1>${esc(set.name)} ${setCode(set)}</h1><p>${have} von ${set.cards.length} Karten${set.date ? `, erschienen ${set.date.slice(0, 4)}` : ''}</p></div></header>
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
        ul.append(...list.map(rowFor));
        box.append(share, ul);
      }
      view.append(box);
      return;
    }
    const cards = setMode === 'habe' ? set.cards.filter((c) => store.owned.has(c.id)) : set.cards;
    if (!cards.length) { view.append(el('<p class="note">Aus diesem Set hast du noch keine Karte abgelegt.</p>')); return; }
    const pages = el('<div class="pages" tabindex="0" aria-label="Ordnerseiten"></div>');
    const total = Math.ceil(cards.length / 9);
    for (let i = 0; i < total; i++) {
      const sleeve = el(`<section class="sleeve" aria-label="Seite ${i + 1} von ${total}"><div class="holes" aria-hidden="true"><i></i><i></i><i></i></div><div class="pockets"></div></section>`);
      sleeve.lastChild.append(...cards.slice(i * 9, i * 9 + 9).map(pocket));
      pages.append(sleeve);
    }
    const turner = el('<div class="turner"><button type="button" aria-label="Seite zurück"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></button><output></output><button type="button" aria-label="Seite vor"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7"/></svg></button></div>');
    view.append(pages, turner);
    pages.scrollLeft = oldScroll;
    const step = () => (pages.children[1] ? pages.children[1].offsetLeft - pages.children[0].offsetLeft : pages.clientWidth);
    const update = () => {
      const atEnd = pages.scrollLeft + pages.clientWidth >= pages.scrollWidth - 4;
      turner.querySelector('output').textContent = `Seite ${atEnd ? total : Math.min(total, Math.round(pages.scrollLeft / step()) + 1)} von ${total}`;
      turner.firstChild.disabled = pages.scrollLeft < 4;
      turner.lastChild.disabled = atEnd;
    };
    pages.onscroll = update;
    turner.firstChild.onclick = () => pages.scrollBy({ left: -step() });
    turner.lastChild.onclick = () => pages.scrollBy({ left: step() });
    update();
  };
  draw();
  refresh = () => draw(true);
}

async function shareText(text) {
  if (navigator.share) { try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; }
  await navigator.clipboard.writeText(text);
  toast('Fehlliste kopiert');
}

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
      const b = el(`<button type="button" class="hit ${n ? 'mine' : ''}"><span class="hit-text"><b>${esc(card.de)}</b>${esc(card.set.name)}<br>${esc(label(card))}${n ? `<em>${n}× im Buch</em>` : ''}</span></button>`);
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
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

// scan: { photo } wenn die Karte gerade gescannt wurde
function showCard(card, scan) {
  const info = [RARITY[card.rarity] ?? card.rarity, card.en !== card.de ? `englisch ${card.en}` : ''].filter(Boolean).join(', ');
  sheet.onclose = null;
  sheet.innerHTML = `<div class="card-top"></div>
    <h2>${esc(card.de)}</h2><p class="meta">${esc(card.set.name)} ${setCode(card.set)} ${esc(label(card))}${info ? `<br>${esc(info)}` : ''}</p>
    <div class="variants"></div><div class="actions"></div>`;
  sheet.querySelector('.card-top').append(cardImage(card, true));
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
    const options = variantsOf(card);
    box.append(el(`<p class="${n ? 'dupe' : 'new'}">${n ? `Hast du schon ${n}×` : 'Fehlt dir noch'}</p>`));
    {
      const pick = el('<fieldset class="pick"><legend>Welche Ausführung?</legend></fieldset>');
      options.forEach((v, i) => pick.append(el(`<label><input type="radio" name="variant" value="${v}" ${i ? '' : 'checked'}><span>${VARIANTS[v]}</span></label>`)));
      box.append(pick);
    }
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
    const others = printsOf(card, scan.ranked);
    if (others.length) {
      const box2 = el(`<details class="prints"><summary>Anderes Set? ${others.length === 1 ? '1 weiterer Druck' : `${others.length} weitere Drucke`}</summary><ul class="rows"></ul></details>`);
      box2.ontoggle = () => {
        if (!box2.open || box2.lastChild.children.length) return;
        box2.lastChild.append(...others.map((c) => {
          const li = el(`<li><button type="button" class="row print"><span class="row-name">${esc(c.set.name)} ${setCode(c.set)}</span><span class="row-side">${esc(label(c))}</span></button></li>`);
          li.firstChild.onclick = () => showCard(c, scan);
          return li;
        }));
      };
      actions.before(box2);
    }
    sheet.onclose = () => scanner?.next({ waitForChange: !scan.wrong });
  } else {
    sheet.onclose = null;
    const known = variantsOf(card);
    const shown = Object.keys(VARIANTS).map(Number).filter((v) => known.includes(v) || store.countOf(card.id, v));
    for (const v of shown) {
      const row = el(`<div class="stepper"><span>${VARIANTS[v]}</span><button type="button" aria-label="${VARIANTS[v]} entfernen">−</button><output>${store.countOf(card.id, v)}</output><button type="button" aria-label="${VARIANTS[v]} hinzufügen">+</button></div>`);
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
    const top = sheet.querySelector('.card-top');
    store.getPhoto(card.id).then((blob) => {
      if (!blob) return;
      const u = URL.createObjectURL(blob);
      const shot = el('<figure><img alt="Dein Scan"><figcaption>Dein Scan</figcaption></figure>');
      shot.firstChild.onload = () => URL.revokeObjectURL(u);
      shot.firstChild.src = u;
      top.append(shot);
    }).catch(() => {});
    if (!location.hash.startsWith('#/set/')) actions.append(el(`<a class="btn quiet" href="#/set/${encodeURIComponent(card.set.id)}">Set im Buch öffnen</a>`));
    const close = el('<button type="button" class="btn quiet">Schließen</button>');
    close.onclick = () => sheet.close();
    actions.append(close);
  }
  openSheet();
}

async function fileCard(card, variant, photo) {
  await store.change(card.id, variant, 1);
  if (photo) await store.setPhoto(card.id, photo).catch(console.warn); // Foto ist nur Beigabe
  navigator.vibrate?.(40);
  toast(`${card.de} liegt im Buch: ${ownedIn(card.set)} von ${card.set.cards.length}`, 'Rückgängig', guard(async () => {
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
      <label class="check"><input type="checkbox" id="auto"> Eindeutige Treffer sofort ablegen</label></div></div>`;
  refresh = () => {};
  const status = view.querySelector('.status');
  const guesses = view.querySelector('.guesses');
  const auto = view.querySelector('#auto');
  auto.checked = setting('auto');
  auto.onchange = () => setting('auto', auto.checked);
  const say = (t) => { if (status.textContent !== t) status.textContent = t; };
  let shown = '';
  const mine = scanner = new Scanner({
    video: view.querySelector('video'), frame: view.querySelector('.frame'), catalog, looks,
    onProgress({ state, ranked = [], frames = 0 }) {
      view.querySelector('.camera')?.classList.toggle('reading', state === 'reading');
      if (state === 'loading') say('Texterkennung wird geladen …');
      if (state === 'broken') say('Die Texterkennung konnte nicht geladen werden. Prüfe die Verbindung und öffne die App neu.');
      if (state === 'swap') say('Lege die nächste Karte in den Rahmen.');
      if (state === 'reading') {
        const top = ranked.filter((r) => r.score > 1.3 && (r.art > 0.7 || r.name > 0.8 || r.number > 0.8)).slice(0, 4);
        say(top.length ? 'Ist es eine davon? Antippen oder weiter ruhig halten.'
          : frames > 6 ? 'Noch nichts erkannt. Fülle den Rahmen genau aus und vermeide Spiegelungen.' : 'Karte in den Rahmen halten. Name und Nummer müssen scharf sein.');
        const key = top.map((r) => r.card.id).join();
        if (key === shown) return;
        shown = key;
        guesses.replaceChildren(...top.map(({ card }) => {
          const b = el(`<button type="button"><b>${esc(card.de)}</b>${esc(card.set.name)} ${esc(label(card))}</button>`);
          b.onclick = async () => { mine.paused = true; mine.seen = mine.signature(); hit({ card, certain: false, ranked, photo: await mine.photo() }); };
          return b;
        }));
      }
    },
    onMatch: (m) => hit(m),
  });
  const hit = guard(async ({ card, certain, photo, ranked }) => {
    guesses.replaceChildren();
    shown = '';
    if (scanner !== mine) return;
    if (certain && auto.checked) {
      try { await fileCard(card, variantsOf(card)[0], photo); } finally { mine.next(); }
    } else { navigator.vibrate?.(20); showCard(card, { photo, ranked }); }
  });
  mine.start().then(() => {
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
const stopScan = () => { scanner?.stop(); scanner = null; };
document.addEventListener('visibilitychange', () => {
  if (!location.hash.startsWith('#/scan') || sheet.open) return;
  if (document.hidden) stopScan(); else if (!scanner) showScan();
});

// ---------- Einstellungen ----------
function showSettings() {
  sheet.onclose = null;
  sheet.innerHTML = `<h2>Sicherung und Einstellungen</h2>
    <p>Deine Sammlung liegt nur auf diesem Handy. Sichere sie ab und zu als Datei, damit sie ein neues Handy oder gelöschte Browserdaten übersteht.</p>
    <div class="actions"><button type="button" class="btn" id="save">Sicherung speichern</button>
    <label class="btn quiet">Sicherung laden<input type="file" accept="application/json,.json" id="load"></label></div>
    <label class="check"><input type="checkbox" id="own"> Eigene Scans statt der Kartenbilder zeigen</label>
    <p class="fine">Kartendaten von TCGdex und pokemon-tcg-data, Stand ${esc(catalog.built.split('-').reverse().join('.'))}. Kartenbilder werden bei Bedarf von tcgdex.net und pokemontcg.io geladen. Inoffizielles Fanprojekt, nicht mit Nintendo oder The Pokémon Company verbunden.</p>
    <div class="actions"><button type="button" class="btn quiet" id="close">Schließen</button></div>`;
  const own = sheet.querySelector('#own');
  own.checked = setting('eigeneFotos');
  own.onchange = () => setting('eigeneFotos', own.checked);
  sheet.querySelector('#close').onclick = () => sheet.close();
  sheet.querySelector('#save').onclick = guard(async () => {
    const name = `kartenbuch-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([await store.backup()], name, { type: 'application/json' });
    // Installierte iPhone-Apps koennen nicht direkt herunterladen, dort hilft "Teilen"
    if (/iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast('Sicherung gespeichert');
  });
  sheet.querySelector('#load').onchange = guard(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || (store.owned.size && !confirm('Die Sicherung ersetzt alle Karten, die jetzt im Buch liegen. Fortfahren?'))) return;
    let r;
    try { r = await store.restore(await file.text(), (id) => catalog.byId.has(id)); } catch (err) {
      if (err instanceof SyntaxError) throw new Error('Die Datei ist keine Kartenbuch-Sicherung.');
      throw err;
    }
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
  const [, name = 'buch', arg] = location.hash.split('/');
  document.body.classList.toggle('scanning', name === 'scan');
  document.querySelectorAll('.tabs a').forEach((a) => {
    const on = a.hash === `#/${name === 'set' ? 'buch' : name}`;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (name === 'set') { setMode = 'alle'; showSet(decodeURIComponent(arg || '')); } else if (name === 'scan') showScan(); else if (name === 'suche') showSearch(); else showBook();
}

try {
  // Ohne Fingerabdruecke erkennt der Scanner weiter ueber Name und Nummer
  const looksFile = fetch('data/looks.bin').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  const [data] = await Promise.all([fetch('data/cards.json').then((r) => { if (!r.ok) throw new Error(`Katalog: ${r.status}`); return r.json(); }), store.open()]);
  catalog = buildCatalog(data);
  looksFile.then((b) => { if (b?.byteLength === catalog.cards.length * SIZE) { looks = new Looks(b); if (scanner) scanner.looks = looks; } });
  window.addEventListener('hashchange', route);
  if (!location.hash) history.replaceState(null, '', '#/buch');
  route();
} catch (e) {
  console.error(e);
  view.innerHTML = '<p class="note">Das Kartenbuch lässt sich nicht öffnen. Falls du im privaten Modus bist, öffne die App in einem normalen Fenster. Sonst prüfe die Verbindung und lade neu.</p>';
}
if ('serviceWorker' in navigator) {
  const update = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (update) toast('Neue Version ist da', 'Neu laden', () => location.reload()); });
  navigator.serviceWorker.register('sw.js').catch(console.warn);
}
