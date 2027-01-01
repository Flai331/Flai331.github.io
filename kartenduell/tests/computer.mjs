import as from 'node:assert';
import * as C from '../js/computer.js';
import * as T from '../js/tisch.js';
const K = new Map(), id = n => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
let nr = 0;
function k(name, typ, m = {}) { const i = id(++nr); K.set(i, { id: i, name, typ, kosten: '', mw: 0, farben: [], text: '', pt: '', ...m }); return i; }
const forest = k('Forest', 'Basic Land — Forest', { farben: ['G'] }), plains = k('Plains', 'Basic Land — Plains', { farben: ['W'] });
const baer = k('Bear', 'Creature — Bear', { kosten: '{1}{G}', mw: 2, pt: '2/2' }), riese = k('Giant', 'Creature — Giant', { kosten: '{4}{G}', mw: 5, pt: '5/5' });
const engel = k('Angel', 'Creature — Angel', { kosten: '{3}{W}{W}', mw: 5, pt: '4/4', text: 'Flying, vigilance' }), spinne = k('Spider', 'Creature — Spider', { pt: '1/3', mw: 2, text: 'Reach (This creature can block creatures with flying.)' });
const eiler = k('Goblin', 'Creature — Goblin', { pt: '2/1', mw: 2, text: 'Haste' }), held = k('Held', 'Legendary Creature — Elf', { kosten: '{G}', mw: 1, pt: '2/2' }), regen = k('Growth', 'Instant', { kosten: '{G}', mw: 1 });
const leer = (pid = 'c1') => T.neu(pid, [], 20);
let lfd = 100; const leg = (S, z, i, m = {}) => { const c = { u: `${S.pid}-${++lfd}`, id: i, foil: 0, own: S.pid, tap: 0, m: {}, ...m }; S[z].push(c); return c; };

// Mana
const L = (...f) => f.map(farben => ({ farben }));
as.equal(C.bezahle('{1}{G}', 0, L(['G'], ['W'])).length, 2); as.equal(C.bezahle('{G}{G}', 0, L(['G'], ['W'])), null);
as.equal(C.bezahle('{W}{G}', 0, L(['G', 'W'], ['G'])).length, 2); as.equal(C.bezahle('{1}', 2, L(['G'], ['G'])), null); as.equal(C.bezahle('', 0, L(['G'])), null);
as.equal(C.bezahle('{W/U}', 0, L(['U'])).length, 1);
as.deepEqual(C.landFarben({ typ: 'Land', text: '{T}: Add one mana of any color.', farben: [] }).length, 5);
// Mulligan: nur Länder oder keine
for (const deck of [[{ id: forest, n: 40 }], [{ id: baer, n: 40 }]]) { const S = C.neu('c1', deck, 20, K); as.equal(S.mull, 3); as.equal(S.hand.length, 4); as.equal(S.hand.length + S.lib.length, 40); }
// Zug: Land, teuerste bezahlbare Karte, Kommandeurssteuer
let S = leer(); for (let i = 0; i < 4; i++) leg(S, 'bf', forest); leg(S, 'hand', forest); leg(S, 'hand', riese); leg(S, 'hand', baer);
as(C.landLegen(S, K)); as.equal(C.zaubern(S, K).karte.id, riese); as.equal(C.zaubern(S, K), null); as.equal(S.bf.filter(c => c.tap).length, 5); as(S.bf.find(c => c.id === riese).neu);
as.equal(C.angriff(S, { du: leer('du') }, K), null, 'neu gespielt greift nicht an'); C.anfang(S, false); as.equal(C.angriff(S, { du: leer('du') }, K).angreifer.length, 1);
S = leer(); leg(S, 'bf', forest); leg(S, 'cz', held, { chef: 1 }); C.zaubern(S, K); as.equal(S.steuer, 1); T.bewege(S, S.bf[1].u, 'cz'); C.anfang(S, false); as.equal(C.zaubern(S, K), null, 'Steuer +2'); leg(S, 'bf', forest); leg(S, 'bf', forest); as(C.zaubern(S, K)); as.equal(S.steuer, 2);
S = leer(); leg(S, 'bf', forest); leg(S, 'hand', regen); let r = C.zaubern(S, K); as(r.zauber); as(r.text.includes('Growth')); as.equal(S.gy.length, 1);
S = leer(); C.anfang(S); as.equal(C.verloren(S), 'kann nicht mehr ziehen');
// Werte, Marken, Eile
as.equal(C.werte({ id: baer, m: { plus: 2, minus: 1 } }, K).st, 3); as.equal(C.werte({ id: forest, m: {} }, K), null); as(C.werte({ id: '', marke: 1, pt: '1/1', m: {} }, K));
S = leer(); leg(S, 'bf', eiler, { neu: 1 }); leg(S, 'bf', baer, { neu: 1 }); as.equal(C.angreifer(S, K).length, 1);
// Angriff sinnvoll: nicht in den stärkeren Blocker
S = leer(); let D = leer('du'); leg(S, 'bf', baer); leg(D, 'bf', riese); as.equal(C.angriff(S, { du: D }, K), null);
// wenigste Leben
D = leer('du'); const E = leer('c2'); E.leben = 3; as.equal(C.angriff(S, { du: D, c2: E }, K, () => 0).ziel, 'c2');
// Blocken: Fliegen nur mit Fliegen/Reichweite
S = leer(); D = leer('du'); const a = leg(S, 'bf', engel); leg(D, 'bf', riese); as.deepEqual(C.blocke(D, [{ c: a, w: C.werte(a, K) }], K), {});
const sp = leg(D, 'bf', spinne); D.leben = 4; as.deepEqual(C.blocke(D, [{ c: a, w: C.werte(a, K) }], K), { [a.u]: [sp.u] });
// Verrechnen: Schaden, Tote, Wachsamkeit, Kommandeursschaden
S = leer(); D = leer('du'); const x = leg(S, 'bf', engel), y = leg(S, 'bf', riese), z = leg(S, 'bf', held, { chef: 1 }), b1 = leg(D, 'bf', baer), b2 = leg(D, 'bf', baer);
r = C.kampf(S, D, [x.u, y.u, z.u], { [y.u]: [b1.u, b2.u] }, K, { c1: S, du: D });
as.equal(r.schaden, 6); as.equal(D.leben, 14); as.deepEqual(D.chef, { c1: 2 }); as.equal(D.gy.length, 2); as.equal(x.tap, 0); as.equal(y.tap, 1); as.equal(S.bf.length, 3);
// Kommandeur stirbt: zurück in die Kommandozone
const b3 = leg(D, 'bf', riese); C.kampf(S, D, [z.u], { [z.u]: [b3.u] }, K, { c1: S, du: D }); as.equal(S.cz.length, 1);
D.chef.c1 = 21; as.equal(C.verloren(D), 'hat 21 Kommandeursschaden');
// ganze Partie Computer gegen Computer läuft zu Ende
const deck = [{ id: forest, n: 24 }, { id: baer, n: 20 }, { id: riese, n: 16 }], alle = { c1: C.neu('c1', deck, 20, K), c2: C.neu('c2', deck, 20, K) };
let zug = 0; for (; zug < 300 && !Object.values(alle).some(C.verloren); zug++) {
  const me = zug % 2 ? 'c2' : 'c1', du = zug % 2 ? 'c1' : 'c2', M = alle[me], O = alle[du];
  C.anfang(M, zug > 0); C.landLegen(M, K); while (C.zaubern(M, K)); const an = C.angriff(M, { [du]: O }, K);
  if (an) C.kampf(M, O, an.angreifer, C.blocke(O, an.angreifer.map(u => { const c = T.karte(M, u); return { c, w: C.werte(c, K) }; }), K), K, alle);
  C.abwerfen(M, K); for (const s of Object.values(alle)) as.equal(['lib', 'hand', 'bf', 'gy', 'ex', 'cz', 'st'].reduce((n, q) => n + s[q].length, 0), 60);
}
as(Object.values(alle).some(C.verloren), 'Partie endet');
console.log('Computergegner in Ordnung');
