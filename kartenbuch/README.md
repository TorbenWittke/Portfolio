# Holonox

(Früher „Kartenbuch“. Ordner, Link, Datenbank und Sicherungsformat behalten den alten Namen, damit vorhandene Sammlungen weiterlaufen.)

Pokémon-Karten mit der Handykamera scannen, in einem virtuellen Sammelordner ablegen und sehen, welche Karten noch fehlen.

- **Scannen:** Foto machen, die App erkennt die Karte an Motiv, Name und Sammlernummer. Wer lieber ohne Knopf scannt, schaltet in den Einstellungen das laufende Erkennen ein. Das passiert komplett auf dem Handy. Die Karte bleibt danach stehen, bis du Set und Ausführung bestätigt hast.
- **Ganze Ordnerseite:** Neun Karten mit einem Foto erkennen, prüfen und zusammen ablegen. Unsichere Treffer sind gelb markiert.
- **Buch:** Alle Sets als Ordnerseiten mit neun Taschen zum Umblättern. Vorhandene Karten leuchten, fehlende sind abgedunkelt zu sehen, mit Nummer und Preis. Im WLAN legt die App die Bilder eines geöffneten Sets gleich offline ab.
- **Wert:** Gesamtwert der Sammlung, Verlauf, Preisliste aller Karten, auch als Tabelle (CSV) zum Speichern.
- **Fehlliste:** Pro Set filtern, nach Preis sortieren und teilen. Oben steht, was die fehlenden Karten zusammen kosten.
- **Listen:** Wunschliste mit Gesamtkosten und Doppelte mit Tauschwert, beide zum Teilen.
- **App teilen:** Das Teilen-Zeichen oben rechts verschickt den Link zur App, zum Beispiel per WhatsApp.
- **Tauschen ohne Konto:** Der Tausch-Link enthält die Kartenliste, die Doppelten und die Wünsche gepackt im Link selbst (hinter dem `#`, das der Browser nicht an den Server schickt). Wer ihn öffnet, sieht die Doppelten beider Seiten, die fehlenden zuerst, und einen fairen Vorschlag.
- **Ausführungen und Doppelte:** Normal, Reverse Holo, Holo und 1. Edition werden getrennt gezählt.
- **Suche:** Deutscher oder englischer Name, Setname oder Nummer.
- **Sicherung:** Sammlung samt eigener Scans als Datei speichern und wieder laden. Die App erinnert daran.

Die Sammlung liegt nur im Speicher des Handys, solange du die Freunde-Funktion nicht einschaltest (siehe unten). Ohne sie gibt es kein Konto und keinen Server. Ins Internet geht die App nur, um Kartenbilder und aktuelle Preise zu laden. Übertragen wird dabei nur die Kartennummer. Einmal geladene Bilder bleiben offline verfügbar.

## Aufs Handy bringen

Der Browser gibt die Kamera nur über `https` frei. Am einfachsten geht das mit GitHub Pages:

1. Im Repository **Settings → Pages** öffnen, bei „Source“ **Deploy from a branch** wählen, dann Branch und Ordner `/ (root)` einstellen und speichern.
2. Nach ein bis zwei Minuten am Handy `https://<benutzername>.github.io/<repository>/kartenbuch/` öffnen.
3. Installieren:
   - **iPhone (Safari):** Teilen → Zum Home-Bildschirm
   - **Android (Chrome):** Menü → App installieren
4. Die App **vom Startbildschirm** öffnen und erst dann scannen. Auf dem iPhone haben Safari und die installierte App getrennte Speicher.

Beim ersten Start lädt die App etwa 10 MB (Katalog und Texterkennung). Danach läuft sie offline.

## Lokal starten

```sh
cd kartenbuch
python3 -m http.server 8000   # http://localhost:8000
node --test test/*.test.mjs
```

## Neue Sets nachtragen

```sh
git clone --depth 1 https://github.com/tcgdex/cards-database /tmp/cards-database
git clone --depth 1 https://github.com/PokemonTCG/pokemon-tcg-data /tmp/pokemon-tcg-data
npm install --no-save typescript playwright && npx playwright install chromium
node tools/build-data.mjs /tmp/cards-database /tmp/pokemon-tcg-data
python3 tools/fetch-images.py /tmp/kartenbilder      # rund 21.000 kleine Bilder, etwa 10 Minuten
node tools/build-looks.mjs /tmp/kartenbilder
```

Danach in `sw.js` die `VERSION` erhöhen, damit installierte Apps die neuen Dateien holen. `cards.json` und `looks.bin` gehören zusammen und müssen immer gemeinsam gebaut werden.

## Preise

Grundlage ist die öffentliche Preisliste von Cardmarket als Momentaufnahme in `data/prices.json`. `.github/workflows/preise.yml` baut sie jeden Morgen neu und legt sie im Zweig `preise` ab, von dort holt die App sie beim Start. Fehlen die Tagespreise, frischt die App eigene und gewünschte Karten höchstens einmal am Tag über TCGdex auf (120 Karten je Durchgang), jede andere Karte beim Öffnen. Angezeigt wird der mittlere Wert aus Trend, 7-Tage- und 30-Tage-Schnitt. Neue Momentaufnahme bauen:

```sh
curl -o /tmp/price_guide.json https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json
node tools/build-prices.mjs /tmp/price_guide.json
```

Nach jedem `build-data.mjs` muss auch `build-prices.mjs` laufen, danach in `sw.js` die `VERSION` erhöhen.

## Grenzen

- Preise sind Richtwerte über alle Sprachen und Zustände, kein Ankaufspreis.
- Enthalten sind internationale Karten (deutsch und englisch), keine japanischen Sets und nicht Pokémon TCG Pocket.
- Ob eine Karte Normal, Reverse Holo oder 1. Edition ist, erkennt die Kamera nicht. Das wählst du beim Ablegen.

## Freunde und Tauschanfragen

Freiwillig. Wer die Funktion einschaltet, bekommt einen Freundescode. Bestätigte Freunde sehen gegenseitig Kartenliste und Wunschliste und können Tausche anfragen. Nimmt der Empfänger an, tragen beide Handys den Tausch genau einmal ein.

- Server: Supabase-Projekt „Kartenbuch“ in Frankfurt, Aufbau in `server/freunde.sql`. Die Tabellen sind von außen nicht erreichbar, die App ruft nur die `kb_`-Funktionen auf (`js/freunde.js`).
- Anmeldung: ein zufälliges Geheimnis je Handy, der Server kennt nur dessen Prüfwert. Es steckt auch in der Sicherungsdatei, damit das Konto auf ein neues Handy umziehen kann.
- Gespeichert werden Spitzname, Karten- und Wunschliste, Freunde und Anfragen. Fotos bleiben auf dem Handy. „Freunde-Konto löschen“ in den Einstellungen entfernt alles wieder.
- Datenbank prüfen: `psql -f server/test.sql` endet absichtlich mit der Meldung „ALLES OK“ und hinterlässt nichts.
- Der Sicherheitscheck von Supabase meldet die `kb_`-Funktionen als öffentlich aufrufbar. Das ist Absicht, jede prüft zuerst das Geheimnis.

## Quellen

Kartendaten: [TCGdex](https://github.com/tcgdex/cards-database) (MIT) und [pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data). Kartenbilder: tcgdex.net und pokemontcg.io. Texterkennung: [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0). Schriften: Chakra Petch und Barlow (OFL). Preise: [Cardmarket](https://www.cardmarket.com), teils über TCGdex.

Inoffizielles Fanprojekt, nicht mit Nintendo, Game Freak oder The Pokémon Company verbunden.

## Hinweis zu McDonald's 2026 (M26)

Das Set fehlt in den Quelldaten noch und ist in `tools/build-data.mjs` unter `EXTRA` von Hand eingetragen (Liste und Holo-Angaben aus Presse- und Sammlerseiten). Kartenbilder gibt es dafür noch nicht, die App zeigt stattdessen den eigenen Scan.
