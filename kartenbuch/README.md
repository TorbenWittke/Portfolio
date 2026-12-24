# Kartenbuch

Pokémon-Karten mit der Handykamera scannen, in einem virtuellen Sammelordner ablegen und sehen, welche Karten noch fehlen.

- **Scannen:** Die App erkennt Karten an Motiv, Name und Sammlernummer. Das passiert komplett auf dem Handy.
- **Buch:** Alle Sets als Ordnerseiten mit neun Taschen. Vorhandene Karten zeigen ihr Bild, leere Taschen Nummer und Name.
- **Fehlliste:** Pro Set filtern und als Text teilen, zum Beispiel zum Tauschen.
- **Ausführungen und Doppelte:** Normal, Reverse Holo, Holo und 1. Edition werden getrennt gezählt.
- **Suche:** Deutscher oder englischer Name, Setname oder Nummer.
- **Sicherung:** Sammlung samt eigener Scans als Datei speichern und wieder laden.

Die Sammlung liegt nur im Speicher des Handys. Es gibt kein Konto und keinen Server. Ins Internet geht die App nur, um Kartenbilder zu laden. Einmal geladene Bilder bleiben offline verfügbar.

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

## Grenzen

- Enthalten sind internationale Karten (deutsch und englisch), keine japanischen Sets und nicht Pokémon TCG Pocket.
- Ob eine Karte Normal, Reverse Holo oder 1. Edition ist, erkennt die Kamera nicht. Das wählst du beim Ablegen.

## Quellen

Kartendaten: [TCGdex](https://github.com/tcgdex/cards-database) (MIT) und [pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data). Kartenbilder: tcgdex.net und pokemontcg.io. Texterkennung: [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0). Schrift: Cabin (OFL).

Inoffizielles Fanprojekt, nicht mit Nintendo, Game Freak oder The Pokémon Company verbunden.

## Hinweis zu McDonald's 2026 (M26)

Das Set fehlt in den Quelldaten noch und ist in `tools/build-data.mjs` unter `EXTRA` von Hand eingetragen (Liste und Holo-Angaben aus Presse- und Sammlerseiten). Kartenbilder gibt es dafür noch nicht, die App zeigt stattdessen den eigenen Scan.
