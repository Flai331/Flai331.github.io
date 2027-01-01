# Kartenduell
Magic-Karten scannen, Decks mit Preisen (Scryfall) verwalten und mit den eigenen Decks von Handy zu Handy oder gegen den Computer spielen. Reines HTML/CSS/JavaScript, kein Build-Schritt.

- `js/scryfall.js` Kartendaten und Preise, `js/listen.js` CSV und Decklisten, `js/namen.js` unscharfe Namenssuche, `js/kamera.js` Karte finden und geradeziehen, `js/lesen.js` Texterkennung am Gerät, `js/tisch.js` Spieltisch ohne Oberfläche, `js/regeln.js` Deckbauregeln, `js/computer.js` Computergegner ohne Oberfläche, `js/netz.js` Verbindung (PeerJS), `js/spiel.js` und `js/app.js` Oberfläche.
- Die App prüft keine Spielregeln. Jeder verwaltet seine Seite selbst, Hand und Bibliothek verlassen das Handy nicht.
- Der Computergegner (1 bis 3, ohne Netz) versteht keine Kartentexte. Er spielt nach Mana und Farben und kämpft nach Stärke und Widerstand; Wirkungen (auch Trampelschaden, Todesberührung, Erstschlag, Lebensverknüpfung, Manasteine) handelt der Mensch ab.
- Der Code der „Kartenkiste“ steht unter keiner freien Lizenz und wurde nicht übernommen, nur ihr CSV-Format (Moxfield) wird gelesen.
- Tests: `node tests/listen.mjs`, `node tests/tisch.mjs`, `node tests/regeln.mjs`, `node tests/computer.mjs`. `tests/spiel.mjs` und `tests/scan.mjs` steuern simulierte Handys mit nachgebautem Scryfall und brauchen Playwright, `peer` und den Testfilm aus `tests/film.py`.
- Fremde Bibliotheken in `lib/`: PeerJS 1.5.5 (MIT), Tesseract.js 7.0.0 (Apache 2.0).
