# Kartenduell
Magic-Karten scannen, Decks mit Preisen (Scryfall) verwalten und mit den eigenen Decks von Handy zu Handy spielen. Reines HTML/CSS/JavaScript, kein Build-Schritt.

- `js/scryfall.js` Kartendaten und Preise, `js/listen.js` CSV und Decklisten, `js/namen.js` unscharfe Namenssuche, `js/kamera.js` Karte finden und geradeziehen, `js/lesen.js` Texterkennung am Gerät, `js/tisch.js` Spieltisch ohne Oberfläche, `js/netz.js` Verbindung (PeerJS), `js/spiel.js` und `js/app.js` Oberfläche.
- Die App prüft keine Spielregeln. Jeder verwaltet seine Seite selbst, Hand und Bibliothek verlassen das Handy nicht.
- Der Code der „Kartenkiste“ steht unter keiner freien Lizenz und wurde nicht übernommen, nur ihr CSV-Format (Moxfield) wird gelesen.
- Tests: `node tests/listen.mjs`, `node tests/tisch.mjs`. `tests/spiel.mjs` und `tests/scan.mjs` steuern simulierte Handys mit nachgebautem Scryfall und brauchen Playwright, `peer` und den Testfilm aus `tests/film.py`.
- Fremde Bibliotheken in `lib/`: PeerJS 1.5.5 (MIT), Tesseract.js 7.0.0 (Apache 2.0).
