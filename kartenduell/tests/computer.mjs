import as from 'node:assert';
import * as C from '../js/computer.js';
import * as T from '../js/tisch.js';
import * as CD from '../js/compdecks.js';
import * as R from '../js/regeln.js';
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
D = leer('du'); const E = leer('c2'); E.leben = 3; as.equal(C.angriff(S, { du: D, c2: E }, K, 2, () => 0).ziel, 'c2');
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
// Schlüsselwörter im Kampf
const kr = (pt, text = '', m = {}) => k(`K${nr}`, 'Creature — X', { pt, text, mw: 3, kosten: '{2}{G}', ...m });
const duellFeld = (a, ...b) => { const S = leer(), D = leer('du'), x = leg(S, 'bf', a), y = b.map(i => leg(D, 'bf', i)); return { S, D, x, y, los: (bl = y) => C.kampf(S, D, [x.u], { [x.u]: bl.map(c => c.u) }, K, { c1: S, du: D }) }; };
let f = duellFeld(kr('5/5', 'Trample'), kr('2/2')); r = f.los(); as.equal(r.schaden, 3); as.equal(f.D.leben, 17); as.equal(f.D.bf.length, 0);
f = duellFeld(kr('5/5', 'Trample, deathtouch'), kr('0/4')); as.equal(f.los().schaden, 4);
f = duellFeld(kr('1/1', 'Deathtouch'), kr('5/5')); f.los(); as.equal(f.D.bf.length, 0); as.equal(f.S.bf.length, 0);
f = duellFeld(kr('3/1', 'First strike'), kr('3/3')); f.los(); as.equal(f.S.bf.length, 1); as.equal(f.D.bf.length, 0);
f = duellFeld(kr('3/3'), kr('3/1', 'First strike')); f.los(); as.equal(f.S.bf.length, 0); as.equal(f.D.bf.length, 1);
f = duellFeld(kr('2/2', 'Lifelink')); f.los(); as.equal(f.S.leben, 22); as.equal(f.D.leben, 18);
f = duellFeld(kr('2/2', 'Menace'), kr('4/4')); r = f.los(); as.equal(r.schaden, 2); as.equal(f.D.bf.length, 1);
f = duellFeld(kr('2/2', 'Indestructible'), kr('5/5')); f.los(); as.equal(f.S.bf.length, 1);
f = duellFeld(kr('2/2', 'Double strike')); as.equal(f.los().schaden, 4);
// Stufen: Mana
const zwei = k('Zwei', 'Creature — X', { kosten: '{G}{G}', mw: 2, pt: '2/2' }), drei = k('Drei', 'Creature — X', { kosten: '{2}{G}', mw: 3, pt: '3/3' }), vier = k('Vier', 'Creature — X', { kosten: '{3}{G}', mw: 4, pt: '3/3' });
const handZug = stufe => { const S = leer(); for (let i = 0; i < 5; i++) leg(S, 'bf', forest); for (const h of [vier, drei, zwei]) leg(S, 'hand', h); while (C.zaubern(S, K, stufe, () => 1)); return S.bf.filter(c => c.tap).length; };
as.equal(handZug(2), 4, 'mittel: teuerste Karte'); as.equal(handZug(3), 5, 'schwer: 3 + 2');
S = leer(); leg(S, 'bf', forest); leg(S, 'hand', held); as.equal(C.zaubern(S, K, 1, () => 0), null, 'leicht lässt Mana liegen');
// Stufen: Angriff
const a2 = (stufe, S, geg) => C.angriff(S, geg, K, stufe, () => 0);
S = leer(); leg(S, 'bf', baer); leg(S, 'bf', baer); D = leer('du'); D.leben = 2; leg(D, 'bf', riese);
as.equal(a2(3, S, { du: D }).angreifer.length, 2, 'tödlich erkannt');
S = leer(); leg(S, 'bf', kr('2/2', 'Deathtouch', { mw: 2 })); D = leer('du'); leg(D, 'bf', riese); as.equal(a2(3, S, { du: D }).angreifer.length, 1);
D = leer('du'); const E2 = leer('c2'); D.leben = 10; E2.leben = 20; leg(E2, 'bf', riese); S = leer(); leg(S, 'bf', kr('3/3', 'Flying')); as.equal(a2(3, S, { du: D, c2: E2 }).ziel, 'c2', 'gefährlichstes Ziel');
S = leer(); S.leben = 3; leg(S, 'bf', kr('3/6')); D = leer('du'); leg(D, 'bf', kr('3/3'));
as.equal(a2(3, S, { du: D }).angreifer.length, 1); as.equal(a2(4, S, { du: D }), null, 'Experte hält den Blocker zurück');
// kein Blick in die Hand: nur die Anzahl zählt
const verdeckt = { ...leer('du'), hand: new Proxy([{}, {}], { get: (t, p) => { if (p !== 'length') throw Error('Blick in die Hand'); return 2; } }) };
for (const st of [1, 2, 3, 4]) { S = leer(); leg(S, 'bf', riese); C.angriff(S, { du: verdeckt, c2: leer('c2') }, K, st); }
// Stufen: Blocken
const blockt = (stufe, leben, an, ...meine) => { const A = leer(), D = leer('du'); D.leben = leben; const x = leg(A, 'bf', an), b = meine.map(i => leg(D, 'bf', i)); return { b, l: C.blocke(D, [{ c: x, w: C.werte(x, K) }], K, stufe, 0, () => 0)[x.u] || [] }; };
as.equal(blockt(3, 20, kr('4/4', '', { mw: 5 }), kr('2/3', '', { mw: 2 }), kr('2/3', '', { mw: 2 })).l.length, 2, 'zu zweit erledigen');
as.equal(blockt(2, 20, kr('4/4'), kr('2/3'), kr('2/3')).l.length, 0);
as.equal(blockt(3, 2, kr('4/4', 'Menace'), baer, baer).l.length, 2); as.equal(blockt(3, 20, riese, baer).l.length, 0, 'kein sinnloses Opfer'); as.equal(blockt(3, 5, riese, baer).l.length, 1);
as.equal(blockt(1, 20, riese, baer).l.length, 0);

// fertige Decks: regelkonform, mit nachgebauten Kartendaten
const alleNamen = new Set(CD.DECKS.flatMap(CD.namen)), N = new Map();
const weiss = new Set(CD.namen(CD.DECKS.find(d => d.id === 'weiss'))), basis = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
const farbe = n => { if (n === 'Jasmine Boreal') return ['G', 'W']; const d = CD.DECKS.filter(d => d.id !== 'jasmine' && CD.namen(d).includes(n))[0]; return basis[n] ? [basis[n]] : [d ? { weiss: 'W', blau: 'U', schwarz: 'B', rot: 'R', gruen: 'G', thrun: 'G' }[d.id] : 'W']; };
for (const n of alleNamen) N.set(n, { id: n, name: n, typ: basis[n] ? `Basic Land — ${n}` : /^(Thrun|Jasmine|Isamaru)/.test(n) ? 'Legendary Creature — X' : 'Creature — X', farben: farbe(n), text: '', pt: '2/2', kosten: '{1}', mw: 1, legalities: { commander: 'legal' } });
as.equal(CD.DECKS.filter(d => !d.chef).length, 5); as(CD.DECKS.filter(d => d.chef).length >= 2);
for (const d of CD.DECKS) {
  const { karten, ersetzt } = await CD.baue(d, N, () => { throw Error('nichts fehlt'); });
  as.equal(ersetzt, 0); as.equal(karten.reduce((a, x) => a + x.n, 0), d.chef ? 100 : 60, d.name);
  as.deepEqual(R.pruefe({ karten }, N, d.chef ? 'commander' : 'normal'), [], d.name);
  if (d.chef) { const l = karten.filter(x => x.id === 'Forest' || x.id === 'Plains').reduce((a, x) => a + x.n, 0); as(l >= 36 && l <= 43, `${d.name}: ${l} Länder`); }
}
// unbekannter Name wird zum Standardland; ohne Daten klare Meldung
const ohneEinen = new Map([...N].filter(([n]) => n !== 'Serra Angel'));
as.equal((await CD.baue(CD.DECKS[0], ohneEinen, async () => {})).ersetzt, 4);
await as.rejects(CD.baue(CD.DECKS[0], new Map(), async () => {}));

// ganze Partien mit allen Stufen laufen zu Ende, auch zu acht, ohne Karten zu verlieren
const deck = [{ id: forest, n: 24 }, { id: baer, n: 12 }, { id: riese, n: 8 }, { id: kr('2/2', 'Trample, lifelink'), n: 8 }, { id: kr('1/1', 'Deathtouch'), n: 4 }, { id: kr('3/2', 'Menace'), n: 4 }];
function partie(stufen) {
  const alle = Object.fromEntries(stufen.map((s, i) => [`c${i + 1}`, Object.assign(C.neu(`c${i + 1}`, deck, 20, K), { stufe: s })])), ids = Object.keys(alle), lebt = p => !C.verloren(alle[p]);
  for (let zug = 0; zug < 1500 && ids.filter(lebt).length > 1; zug++) {
    const me = ids[zug % ids.length]; if (!lebt(me)) continue; const M = alle[me], st = M.stufe;
    C.anfang(M, zug > 0); C.landLegen(M, K, st); while (C.zaubern(M, K, st));
    const an = C.angriff(M, Object.fromEntries(ids.filter(p => p !== me && lebt(p)).map(p => [p, alle[p]])), K, st);
    if (an) { const O = alle[an.ziel]; C.kampf(M, O, an.angreifer, C.blocke(O, an.angreifer.map(u => { const c = T.karte(M, u); return { c, w: C.werte(c, K) }; }), K, O.stufe, C.bedrohung(O, M, K)), K, alle); }
    C.abwerfen(M, K); for (const s of Object.values(alle)) as.equal(['lib', 'hand', 'bf', 'gy', 'ex', 'cz', 'st'].reduce((n, q) => n + s[q].length, 0), 60);
  }
  return ids.filter(lebt);
}
for (const s of [[1, 1], [2, 2], [3, 3], [4, 4]]) as(partie(s).length <= 1, `Stufe ${s[0]} endet`);
as(partie([1, 2, 3, 4, 1, 2, 3, 4]).length <= 1, 'zu acht');
// höhere Stufe gewinnt öfter
const gewinne = (x, y) => { let n = 0; for (let i = 0; i < 300; i++) { const vorn = i % 2 ? [x, y] : [y, x]; n += partie(vorn)[0] === `c${vorn.indexOf(x) + 1}`; } return n; };
const g = [gewinne(2, 1), gewinne(3, 2), gewinne(4, 2)]; console.log('Siege von 300 (2 gegen 1, 3 gegen 2, 4 gegen 2):', g.join(', '));
as(g[0] > 180 && g[1] > 150 && g[2] > 150, String(g));
console.log('Computergegner in Ordnung');
