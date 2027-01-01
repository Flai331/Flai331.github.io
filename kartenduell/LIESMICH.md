# Kartenduell
Magic-Karten scannen, Decks mit Preisen (Scryfall) verwalten und mit den eigenen Decks von Handy zu Handy oder gegen den Computer spielen. Reines HTML/CSS/JavaScript, kein Build-Schritt.

- `js/scryfall.js` Kartendaten und Preise, `js/listen.js` CSV und Decklisten, `js/namen.js` unscharfe Namenssuche, `js/kamera.js` Karte finden und geradeziehen, `js/lesen.js` Texterkennung am Gerät, `js/tisch.js` Spieltisch ohne Oberfläche, `js/regeln.js` Deckbauregeln (mit Hausregeln), `js/sammlung.js` Zustand, Filter und Sortierung, `js/faecher.js` Fächer, Ordner und Bulk, `js/aufgaben.js` Ramp, Kartenziehen, Removal und Länder, `js/bedarf.js` Besitz und Kaufliste, `js/sicherung.js` Sicherungsdatei, `js/ansicht.js` deren Oberfläche, `js/computer.js` Computergegner ohne Oberfläche, `js/compdecks.js` fertige Decks für den Computer (nur Kartennamen, selbst zusammengestellt), `js/netz.js` Verbindung (PeerJS), `js/spiel.js` und `js/app.js` Oberfläche.
- Sammlung: Filter (in einer Gruppe ODER, zwischen Gruppen UND), Zustand (Cardmarket-Stufen), Notiz, Proxy (zählt nicht zum Wert). „Einsortieren“ nennt je Karte das Fach; Ordner ab 3 € (einstellbar), Bulk unter 0,20 € bei EDHREC-Rang hinter 10.000 oder ohne Rang.
- Decks: Besitz über alle Drucke (Standardländer nicht mitgerechnet), Kaufliste für Cardmarket, Budget, eigene Verbotsliste, Aufgaben als Schätzung aus dem englischen Kartentext.
- Sicherung: alles als JSON unter „Hilfe“; beim Laden streng geprüft und erst nach Rückfrage übernommen.
- Die App prüft keine Spielregeln. Jeder verwaltet seine Seite selbst, Hand und Bibliothek verlassen das Handy nicht.
- An einem Tisch sitzen bis zu acht: von Handy zu Handy acht Menschen, sonst du und 1 bis 7 Computergegner, jeder mit eigenem Deck und Stufe (Leicht, Mittel, Schwer, Experte). Die Stufen unterscheiden sich nur im Spielen.
- Der Computer versteht keine Kartentexte. Er spielt nach Mana und Farben; im Kampf zählen Stärke, Widerstand und die Schlüsselwörter auf der Karte. Sonstige Wirkungen (auch Manakreaturen) handelt der Mensch ab.
- Der Code der „Kartenkiste“ steht unter keiner freien Lizenz und wurde nicht übernommen, nur ihr CSV-Format (Moxfield) wird gelesen.
- Tests: `node tests/listen.mjs`, `node tests/tisch.mjs`, `node tests/regeln.mjs`, `node tests/computer.mjs`, `node tests/paket1.mjs`. `tests/spiel.mjs` und `tests/scan.mjs` steuern simulierte Handys mit nachgebautem Scryfall und brauchen Playwright, `peer` und den Testfilm aus `tests/film.py`.
- Fremde Bibliotheken in `lib/`: PeerJS 1.5.5 (MIT), Tesseract.js 7.0.0 (Apache 2.0).
