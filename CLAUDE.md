# Golftraining – Arbeitsregeln für Claude

Golf-Trainings-PWA (Single-File `index.html`, GitHub Pages) plus Wear-OS-Uhren-App
(`MainActivity.kt`, OnePlus Watch 2R). Sync über Cloudflare Worker (`worker.js`).
Branch: `main` – ein Push geht direkt live.

## Vor jeder Änderung (Pflicht, in jedem neuen Chat)
Zuerst die gesamte Doku lesen, erst dann ändern:
1. Kopfkommentar und Block `<script type="text/markdown" id="devdocs">` in `index.html`
2. Changelog in `index.html`
3. Changelog-Kopf in `MainActivity.kt`
4. Kopf von `tests.js`

## Bei jeder Code-Änderung (ausnahmslos)
- `tests.js` passend erweitern/anpassen.
- Doku aktuell halten: devdocs-Kapitel in `index.html`, Changelog in **beiden** Dateien.
- Versionskennungen hochzählen: `APP_VERSION` in `index.html` (nicht `SEED.version`),
  `WATCH_APP` in `MainActivity.kt`, wenn die Uhr betroffen ist.
- **Commit-Gate:** `node tests.js` muss mit Exitcode 0 enden. Ohne grüne Tests kein Commit, kein Push.
- **Bei Änderungen am Caddy** (STRAT, SPIELWEISE, LEITPLANKEN, Zielkette, Lageraster) zusätzlich
  `node caddy-pruefung.js` und `node caddy-pruefung.js --turnier` (beide Exitcode 0), Unterschiede
  durchsehen, dann `node caddy-pruefung.js --merken`. Näheres: devdocs Kapitel 7c.
- Die Prüfstand-Sperrklinken (Abdeckung, „keine Funktion ohne Doku“, Fassungs-Gates) nicht aushebeln.

## Fachliche Grundregeln Handy ↔ Uhr
- Das Handy (index.html) ist führend. Die Uhr gehorcht bedingungslos.
- Runde anlegen, sichern/abschließen und verwerfen nur am Handy. Keine Runde nur mit Uhr.
- Die Uhr erfasst nur Rohdaten: Lochdaten, Start/Ende beim Schlagtracking (GPS), Schwunglänge manuell.
  Keine Entfernungen, kein „spielt wie“, kein Wetter, kein Caddy auf der Uhr.
  Die gesamte Rechenlogik liegt im Handy.
- Ein auf der Uhr eingeleitetes Schlagtracking wird auch am Handy angezeigt.
- Mitspieler: bis zu 3, je Loch nur der Endscore. Namen und Liste kommen nur vom Handy,
  die Uhr zeigt nur die für die Runde hinterlegten Spieler.
- Schwunglängen kommen auf der Uhr aus `DB.swingTypes` über `watch.json`
  (Chip, Flop und Bunker auf beiden Geräten, kein „Viertel“).

## Aktive Baustellen
Tee/Grün-Vertauschung, Normalisierung von `holeRef()`, Streuungsmodell `sigmaLage`.

## Git
- Kleine, beschreibende Commits auf Deutsch.
- Vor dem Push mit `origin/main` abgleichen, damit am Handy/über den Worker
  gemachte Änderungen nicht überschrieben werden.
