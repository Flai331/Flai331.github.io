import as from 'node:assert';
import * as R from '../js/regeln.js';
const K = new Map(), L = { commander: 'legal', standard: 'legal', pioneer: 'legal', modern: 'legal' };
function k(name, typ = 'Creature — Elf', m = {}) { K.set(name, { id: name, name, typ, farben: [], kosten: '', mw: 2, text: '', pt: '', legalities: L, ...m }); return name; }
const x = (id, n = 1, zone = 'main') => ({ id, n, zone });
const deck = (...karten) => ({ karten });
const v = (d, f) => R.pruefe(d, K, f);
const tun = (d, f) => v(d, f).map(y => y.tun);
const held = k('Held', 'Legendary Creature — Human', { farben: ['W', 'G'], kosten: '{1}{W}{G}' });
k('Plains', 'Basic Land — Plains', { farben: ['W'] }); k('Forest', 'Basic Snow Land — Forest', { farben: ['G'] }); k('Wastes', 'Basic Land');
k('Bear', 'Creature — Bear', { farben: ['G'], kosten: '{G}{G}' }); k('Bolt', 'Instant', { farben: ['R'] });
k('Ban', 'Artifact', { legalities: { ...L, commander: 'banned', modern: 'not_legal' } });
k('Ratten', 'Creature — Rat', { text: 'A deck can have any number of cards named Ratten.' });
k('Zwerge', 'Creature — Dwarf', { text: 'A deck can have up to seven cards named Zwerge.' });

// Format raten und gutes Commander-Deck
as.equal(R.standardFormat(deck(x('Plains', 100))), 'commander'); as.equal(R.standardFormat(deck(x('Plains', 60))), 'normal'); as.equal(R.standardFormat(deck(x(held, 1, 'chef'))), 'commander');
as.deepEqual(v(deck(x(held, 1, 'chef'), x('Bear'), x('Plains', 50), x('Forest', 48), x('Bolt', 9, 'side')), 'commander'), []);
// zu wenig: Länder nach Symbolen (Held W+G, Bär GG)
let f = v(deck(x(held, 1, 'chef'), x('Bear')), 'commander'); as.equal(f.length, 1); as.equal(f[0].n, 98); as.deepEqual(f[0].laender, { Plains: 25, Forest: 73 }); as(f[0].text.includes('73× Wald'));
as.deepEqual(R.laender(deck(x(k('Golem', 'Legendary Artifact Creature — Golem'), 1, 'chef')), K, 3, 'commander'), { Wastes: 3 });
as.deepEqual(R.laender(deck(), K, 3, 'normal'), {});
// zu viele, Dublette, falsche Farbe, verboten
f = v(deck(x(held, 1, 'chef'), x('Bear', 2), x('Bolt'), x('Ban'), x('Plains', 98)), 'commander'); as.deepEqual(f.map(y => [y.tun, y.n]), [['kuerzen', 3], ['weniger', 1], ['ersatz', 1], ['ersatz', 1]]);
// gleicher Name aus zwei Drucken zählt zusammen
K.set('Bear2', { ...K.get('Bear'), id: 'Bear2' });
f = v(deck(x(held, 1, 'chef'), x('Bear'), x('Bear2'), x('Plains', 97)), 'commander'); as.deepEqual([f[0].tun, f[0].n, f[0].idx], ['weniger', 1, [2, 1]]);
// Ausnahmen
as.deepEqual(v(deck(x(held, 1, 'chef'), x('Ratten', 30), x('Zwerge', 7), x('Plains', 62)), 'commander'), []);
as.equal(v(deck(x(held, 1, 'chef'), x('Zwerge', 8), x('Plains', 91)), 'commander')[0].n, 1);
as.deepEqual(v(deck(x('Ratten', 40), x('Zwerge', 7), x('Wastes', 13)), 'normal'), []);

// Kommandeur
const chefs = (...n) => v(deck(...n.map(a => x(a, 1, 'chef')), x('Wastes', 100 - n.length)), 'commander').filter(y => y.tun === 'chef').length;
f = v(deck(x(held), x('Plains', 99)), 'commander'); as.deepEqual([f[0].tun, f[0].kandidaten], ['chef', [0]]);
as.equal(chefs('Bear'), 1); as.equal(chefs(k('Wagen', 'Legendary Artifact — Vehicle', { pt: '4/4' })), 0); as.equal(chefs(k('Schiff', 'Legendary Artifact — Spacecraft')), 1);
as.equal(chefs(k('Walker', 'Legendary Planeswalker — X', { text: 'Walker can be your commander.' })), 0);
as.equal(chefs(k('Vorn // Hinten', 'Artifact // Legendary Creature — X', { text: 'Vorn: Draw.\n\nHinten: Vorn can be your commander.' })), 1);
const leg = (n, text, typ = 'Legendary Creature — Human') => k(n, typ, { text });
const p1 = leg('P1', 'Partner (You can have two commanders if both have partner.)'), p2 = leg('P2', 'Flying\nPartner'), w1 = leg('W1', 'Partner with W2 (When this creature enters…)'), w2 = leg('W2', 'Partner with W1 (…)');
const f1 = leg('F1', 'Friends forever (…)'), f2 = leg('F2', 'Partner—Friends forever (…)'), s1 = leg('S1', 'Partner—Survivors (…)'), s2 = leg('S2', 'Partner—Survivors'), s3 = leg('S3', 'Partner—Father & son');
const c = leg('C', 'Choose a Background'), bg = leg('BG', 'Commander creatures you own get +1/+1.', 'Legendary Enchantment — Background');
const dc = leg('DC', "Doctor's companion (…)"), doc = leg('Doc', '', 'Legendary Creature — Time Lord Doctor');
for (const [a, b] of [[p1, p2], [w1, w2], [f1, f2], [s1, s2], [c, bg], [bg, c], [dc, doc]]) as.equal(chefs(a, b), 0, `${a}+${b}`);
for (const [a, b] of [[p1, held], [p1, w1], [s1, s3], [s1, p1], [f1, p1], [bg, p1], [dc, p1]]) as.equal(chefs(a, b), 1, `${a}+${b}`);
as.equal(chefs(bg), 1); as.equal(chefs(p1, p2, held), 1);

// Normal und Formate
f = v(deck(x('Bear', 3), x('Bear', 2, 'side'), x('Bolt', 16, 'side'), x('Plains', 50)), 'normal');
as.deepEqual(f.map(y => [y.tun, y.n]), [['laender', 7], ['kuerzen', 3], ['weniger', 1], ['weniger', 12]]); as.deepEqual(f[2].idx, [1, 0]);
as.deepEqual(tun(deck(x(held, 1, 'chef'), x('Plains', 59)), 'normal'), ['zone']);
as.deepEqual(v(deck(x('Ban', 4), x('Plains', 56)), 'normal'), []); as.deepEqual(tun(deck(x('Ban', 4), x('Plains', 56)), 'modern'), ['ersatz']); as.deepEqual(v(deck(x('Ban', 4), x('Plains', 56)), 'pioneer'), []);
// unbekannt / ohne Legalitäten: nur Hinweis
k('Alt', 'Artifact', { legalities: undefined });
f = v(deck(x('Alt'), x('fehlt'), x('Plains', 58)), 'modern'); as.equal(f.length, 1); as(f[0].hinweis); as.equal(f[0].n, 2);
as.deepEqual(v(deck(x('fehlt', 1, 'chef'), x('Bolt'), x('Wastes', 98)), 'commander').map(y => !!y.hinweis), [true]);
// Ersatz
const o = { format: 'commander', farben: new Set(['G']), namen: new Set(['Held']) };
as(R.passend(K.get('Bear'), { typ: 'Creature', mw: 3 }, o)); as(!R.passend(K.get('Bolt'), { typ: 'Instant', mw: 2 }, o)); as(!R.passend(K.get('Ban'), K.get('Ban'), o));
console.log('Deckregeln in Ordnung');
