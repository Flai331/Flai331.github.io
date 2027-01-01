import as from 'node:assert';
import * as Z from '../js/zaehler.js';
import * as B from '../js/bilanz.js';
import * as SI from '../js/sicherung.js';

const S = Z.neu(8, 40, { namen: ['A'], decks: ['d1', 'd2'] });
as.equal(S.spieler.length, 8); as.equal(S.spieler[7].leben, 40);
as.equal(Z.neu(99, 0).spieler.length, 8); as.equal(Z.neu(0, -5).spieler.length, 1); as.equal(Z.neu(2, 'x').start, 20); as.equal(Z.neu(2, 123).spieler[0].leben, 123);
as.deepEqual(Z.sitze(1), { oben: [], unten: [0] }); as.deepEqual(Z.sitze(5), { oben: [0, 1], unten: [2, 3, 4] }); as.equal(Z.sitze(8).oben.length, 4);
// Commander-Schaden zieht Leben ab, ab 21 verloren, Rücknahme gibt Leben zurück
Z.aendere(S, 0, 'chef', 20, 1); as.equal(S.spieler[0].leben, 20); as.equal(Z.verloren(S.spieler[0]), '');
Z.aendere(S, 0, 'chef', 1, 1); as.equal(Z.verloren(S.spieler[0]), 'chef');
Z.aendere(S, 0, 'chef', -2, 1); as.equal(S.spieler[0].leben, 21); as.equal(Z.verloren(S.spieler[0]), '');
Z.aendere(S, 0, 'chef', -50, 1); as.equal(S.spieler[0].chef[1], 0); as.equal(S.spieler[0].leben, 40);
Z.aendere(S, 0, 'chef', 5, 0); as.equal(S.spieler[0].leben, 40, 'nicht von sich selbst');
const o = Z.neu(2, 40, { abzug: false }); Z.aendere(o, 0, 'chef', 21, 1); as.equal(o.spieler[0].leben, 40); as.equal(Z.verloren(o.spieler[0]), 'chef');
Z.aendere(S, 1, 'gift', 10); as.equal(Z.verloren(S.spieler[1]), 'gift'); Z.aendere(S, 1, 'gift', -99); as.equal(S.spieler[1].gift, 0);
for (const a of ['steuer', 'erfahrung', 'energie']) { Z.aendere(S, 2, a, 3); as.equal(S.spieler[2][a], 3); }
Z.krone(S, 'monarch', 3); Z.krone(S, 'init', 3); Z.krone(S, 'monarch', 4); as.equal(S.monarch, 4); as.equal(S.init, 3); Z.krone(S, 'monarch', 4); as.equal(S.monarch, -1);
const d = Z.neu(3, 20); as.equal(Z.sieger(d), -1); Z.aendere(d, 0, 'leben', -20); Z.aendere(d, 2, 'leben', -25); as.equal(Z.sieger(d), 1); as.equal(Z.sieger(Z.neu(1, 20)), -1);

// Bilanz
let l = B.setze([], 'p1', B.eintraege('p1', 'zaehler', [{ deck: 'd1', sieg: true }, { deck: '', sieg: false }, { deck: 'd2' }]));
as.equal(l.length, 2); as.equal(l[0].spieler, 3); as.deepEqual(B.je(l, 'd1'), { g: 1, v: 0 }); as.deepEqual(B.je(l, 'd2'), { g: 0, v: 1 });
l = B.setze(l, 'p1', B.eintraege('p1', 'zaehler', [{ deck: 'd1', sieg: false }])); as.deepEqual(B.je(l, 'd1'), { g: 0, v: 1 }); as.equal(l.length, 1);
l = B.setze(l, 'p2', B.eintraege('p2', 'computer', [{ deck: 'd1', sieg: true }], 4)); as.deepEqual(B.je(l, 'd1'), { g: 1, v: 1 });
as.equal(B.setze(l, 'p1', []).length, 1);
as.deepEqual(SI.lies(SI.schreibe({ sammlung: [], decks: [], opt: {}, bilanz: l })).bilanz, l, 'passt in die Sicherung');
console.log('Zähler und Bilanz in Ordnung');
