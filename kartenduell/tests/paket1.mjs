import as from 'node:assert';
import * as SA from '../js/sammlung.js';
import * as F from '../js/faecher.js';
import * as A from '../js/aufgaben.js';
import * as B from '../js/bedarf.js';
import * as SI from '../js/sicherung.js';
import * as R from '../js/regeln.js';
import { listeLesen, csvSchreiben } from '../js/listen.js';
import { wert, karten as alle, schlank } from '../js/scryfall.js';

const K = new Map(), L = { commander: 'legal', modern: 'legal' };
const k = (id, typ, m = {}) => { K.set(id, { id, name: id, typ, farben: [], text: '', set: 'fdn', nr: '1', rang: 100, legalities: L, ...m }); return id; };
const x = (id, n = 1, m = {}) => ({ id, n, foil: false, lang: '', zustand: '', ...m });
k('Bear', 'Creature — Bear', { farben: ['G'] }); k('Gold', 'Artifact Creature', { farben: ['W', 'U'], set: 'abc' }); k('Forest', 'Basic Land — Forest', { farben: ['G'], rang: null }); k('Muell', 'Sorcery', { farben: ['R'], rang: 20000 });

// Filter, Suche, Sortierung, Zustand
const f = m => ({ ...SA.leererFilter(), ...m }), geht = (id, m, ex = {}) => SA.passt(x(id, 1, ex), K.get(id), f(m));
as(geht('Bear', { farben: ['G', 'R'] })); as(!geht('Bear', { farben: ['R'] })); as(geht('Gold', { farben: ['M'] })); as(!geht('Gold', { farben: ['C'] }));
as(geht('Bear', { passt: ['G', 'W'] })); as(!geht('Gold', { passt: ['W'] }));
as(geht('Gold', { typen: ['Land', 'Creature'], sets: ['abc'] })); as(!geht('Bear', { typen: ['Creature'], sets: ['abc'] }));
as(geht('Bear', { foil: ['foil'] }, { foil: true })); as(geht('Bear', { zustand: ['Excellent'] }, { zustand: 'Lightly Played' })); as(geht('Bear', { zustand: ['ohne'] }));
as(SA.sucht(x('Bear', 1, { notiz: 'vom Opa' }), K.get('Bear'), 'opa'));
as.deepEqual(SA.sortiere([x('Muell'), x('Bear'), x('Gold')], 'farbe', K, () => 0).map(y => y.id), ['Muell', 'Bear', 'Gold']);
as.deepEqual(['nm', 'Light Played', 'Damaged', 'quatsch', 'constructor'].map(SA.zustandNorm), ['Near Mint', 'Light Played', 'Poor', '', '']);
// CSV mit Zustand und Proxy
const csv = csvSchreiben([x('Bear', 2, { zustand: 'Poor', proxy: true }), x('Bear', 1, { zustand: 'Light Played' })], K);
as.deepEqual(listeLesen(csv).zeilen.map(z => [z.zustand, !!z.proxy]), [['Poor', true], ['Light Played', false]]);
alle.set('p', { eur: 2 }); as.equal(wert([{ id: 'p', n: 3 }, { id: 'p', n: 5, proxy: true }]).summe, 6);
as.equal(schlank({ id: 'a', name: 'A', set: 's', edhrec_rank: 7, legalities: { vintage: 'restricted' } }).rang, 7);

// Fächer, Ordner, Bulk
const preise = { Bear: 1, Gold: 5, Forest: 0.05, Muell: 0.05 }, preis = y => preise[y.id], cfg = { ...F.standard(), proFach: 10 };
const S = [x('Bear', 25), x('Gold'), x('Muell'), x('Forest', 3), x('Gold', 1, { proxy: true })];
const p = F.plane(S, K, cfg, preis);
as.deepEqual(p.map(t => [t.i, t.fach, t.n]), [[0, 'Grün', 10], [0, 'Grün 2', 10], [0, 'Grün 3', 5], [1, 'Ordner', 1], [2, 'Bulk', 1], [3, 'Länder', 3], [4, 'Mehrfarbig', 1]]);
as.equal(F.plane(S, K, { ...cfg, behalten: ['Muell'] }, preis).find(t => t.i === 2).fach, 'Rot');
as.equal(F.plane(S, K, { ...cfg, ordner: false }, preis).find(t => t.i === 1).fach, 'Mehrfarbig');
const T = F.ablegen(S, p); as.equal(T.length, 7); as.equal(T.reduce((a, y) => a + y.n, 0), 31); as.equal(F.plane(T, K, cfg, preis).length, 0);
// neue Karten füllen das letzte Fach auf
as.deepEqual(F.plane([...T, x('Bear', 7)], K, cfg, preis).map(t => [t.fach, t.n]), [['Grün 3', 5], ['Grün 4', 2]]);
// ablegen legt gleiche zusammen
as.deepEqual(F.ablegen([x('Bear', 1, { fach: 'Grün' }), x('Bear', 2)], [{ i: 1, fach: 'Grün', n: 2 }]), [x('Bear', 3, { fach: 'Grün' })]);
const u = F.umraeumen(T, K, { ...cfg, system: 'typ' }); as(u.some(t => t.von === 'Grün' && t.fach === 'Kreaturen')); as(u.some(t => t.von === 'Ordner' && t.fach === 'Ordner'));
as.equal(F.ablegen(T, u).reduce((a, y) => a + y.n, 0), 31);
as(F.umraeumen(T, K, { ...cfg, ordner: false }).some(t => t.von === 'Ordner' && t.fach === 'Mehrfarbig'));
as.deepEqual(F.besserWoanders([x('Gold', 1, { fach: 'Mehrfarbig' })], K, cfg, preis).map(t => t.fach), ['Ordner']);

// Aufgaben
const a = (text, typ = 'Instant') => [...A.aufgaben({ typ, text })].sort().join();
as.equal(a('{T}: Add {G}.', 'Artifact'), 'ramp'); as.equal(a('Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'), 'ramp');
as.equal(a('Draw two cards.'), 'ziehen'); as.equal(a('Destroy target creature.'), 'removal'); as.equal(a('Exile target card from a graveyard.'), ''); as.equal(a('Destroy target land.'), '');
as.equal(a('Lightning Bolt deals 3 damage to any target.'), 'removal'); as.equal(a("Return target creature to its owner's hand."), 'removal'); as.equal(a('({T}: Add {G}.)', 'Basic Land — Forest'), 'land');
as.equal(a('Target creature gets +3/+3.'), '');
as.equal(F.gruppe({ typ: 'Instant', text: 'Draw a card.', farben: [] }, 'aufgabe'), 'Kartenziehen');

// Besitz und Kaufliste
const d1 = { id: 'a', name: 'A', karten: [x('Bear', 4), x('Forest', 20), x('Gold', 2)] }, d2 = { id: 'b', name: 'B', karten: [x('Gold')] };
const b = B.bedarf(d1, [d1, d2], [x('Bear', 1), x('Gold', 2)], K);
as.deepEqual([...b.values()].map(e => [e.k.name, e.da, e.anderswo, e.fehlt]), [['Bear', 1, 0, 3], ['Gold', 1, 1, 0]]); as.equal(B.kaufliste(b), '3 Bear');

// Hausregeln
const deck = { karten: [x('Bear', 1, { zone: 'main' }), x('Forest', 59, { zone: 'main' })] };
const v = R.pruefe(deck, K, 'modern', new Set(['bear'])); as.equal(v.length, 1); as.equal(v[0].tun, 'ersatz'); as(v[0].text.includes('Hausregel')); as.equal(R.pruefe(deck, K, 'modern').length, 0);

// Sicherung
const id = '00000001-0000-4000-8000-000000000000';
const gut = { sammlung: [x(id, 2, { notiz: 'n', proxy: true, fach: 'Rot', zustand: 'Mint' })], decks: [{ id: 'abc', name: 'D', karten: [{ id, n: 1, foil: true, zone: 'chef' }], am: 5, format: 'commander', budget: 20 }],
  opt: { set: 'fdn', auch: true, ziel: 'abc', sort: 'fach', filter: SA.leererFilter(), ablage: F.standard(), hausregeln: ['Sol Ring'] }, bilanz: [{ sieg: true, deck: 'D' }], name: 'Ich' };
const r = SI.lies(SI.schreibe(gut)); as.deepStrictEqual(JSON.parse(JSON.stringify(r.sammlung)), gut.sammlung); as.deepEqual(r.decks, gut.decks); as.deepEqual(r.opt, gut.opt); as.deepEqual(r.bilanz, gut.bilanz); as.equal(r.name, 'Ich');
const kaputt = f => { const d = JSON.parse(SI.schreibe(gut)); f(d); as.throws(() => SI.lies(JSON.stringify(d)), /ungültig/, f.toString()); };
as.throws(() => SI.lies('nein'), /JSON/); as.throws(() => SI.lies('[]'));
for (const f of [d => { d.app = 'x'; }, d => { d.sammlung = {}; }, d => { d.sammlung[0].id = '<img>'; }, d => { d.sammlung[0].n = '2'; }, d => { d.sammlung[0].n = 1.5; }, d => { d.sammlung[0].notiz = 'x'.repeat(501); },
  d => { d.decks[0].id = '"><x'; }, d => { d.decks[0].karten[0].zone = 'weg'; }, d => { d.decks[0].format = 'toString'; }, d => { d.decks.push(d.decks[0]); }, d => { d.opt.sort = 'constructor'; }, d => { d.opt.ablage.system = '__proto__'; },
  d => { d.opt.hausregeln = [1]; }, d => { d.bilanz = [{ a: {} }]; }]) kaputt(f);
console.log('Paket 1 in Ordnung');
