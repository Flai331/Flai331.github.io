import as from 'node:assert';
import * as E from '../js/erklaerung.js';
import { lies, basis } from '../js/texte.js';
import * as Z from '../js/zugregeln.js';
import * as W from '../js/wirken.js';
import * as C from '../js/computer.js';
import * as T from '../js/tisch.js';
import * as SI from '../js/sicherung.js';

const K = new Map(); let nr = 0;
const karte = (name, typ, kosten, text = '', pt = '') => { const n = String(++nr).padStart(12, '0'), k = { id: name, oid: `00000000-0000-4000-8000-${n}`, name, typ, kosten, text, pt, mw: 2, farben: [] }; K.set(name, k); return k; };
const Land = karte('Forest', 'Basic Land — Forest', ''), Baer = karte('Bear', 'Creature — Bear', '{1}{G}', '', '2/2'), Ding = karte('Ding', 'Artifact', '{2}'), Zauberei = karte('Aurawerk', 'Enchantment', '{2}'), Walker = karte('Walker', 'Legendary Planeswalker — X', '{2}');
const Seltsam = karte('Seltsam', 'Creature — Plant', '{G}', 'Flying\nWhen this creature enters, something odd happens.\n{2}, {T}: Something odd. (Reminder.)\n{X}, Sacrifice a creature: Odd X.', '1/1');
const Spruch = karte('Spruchding', 'Instant', '{X}{R}', 'Odd things happen.\nMore odd things.'), Falsch = karte('Anhang', 'Artifact — Equipment', '{1}', 'Equipped creature is odd.\nEquip {1}');

// Lücken: nur, was der Leser offen lässt; ein Zauber ist ein Teil
as.deepEqual(E.luecken(Baer), []); as.deepEqual(E.luecken(Seltsam).map(x => [x.zeile.slice(0, 12), x.lage.aktiv, x.lage.x]), [['When this cr', false, false], ['{2}, {T}: So', true, false], ['{X}, Sacrifi', true, true]]);
as.deepEqual(E.luecken(Spruch).map(x => [x.zeile, x.lage.spruch, x.lage.x]), [['Odd things happen.\nMore odd things.', true, true]]);
const [ein, akt] = E.luecken(Seltsam), sp = E.luecken(Spruch)[0], anl = E.luecken(Falsch)[0], t = (wann, ...wirkungen) => ({ wann, wirkungen });

// jeder angebotene Baustein mit jedem Empfänger wirkt in der Engine
const feld = B => ({ n: 2, st: 1, wd: 1, kw: ['flying'], name: 'Rabbit', farbe: 'W', getappt: true, zahlt: 0, nach: 'spiel' });
let proben = 0;
for (const [x, wann] of [[ein, 'kommt_ins_spiel'], [ein, 'andere_kommt'], [akt, 'aktiviert'], [sp, 'beim_verrechnen']]) for (const was of E.wasListe(x.lage, wann)) {
  const B = E.WAS[was], an = E.anListe(x.lage, wann, was);
  for (const a of an.length ? an : [null]) for (const art of B.f.includes('art') ? Object.keys(E.ARTEN[was]) : [null]) {
    const w = { was, ...Object.fromEntries(Object.entries(feld()).filter(([f]) => B.f.includes(f))), ...(a ? { an: a } : {}), ...(art ? { art } : {}) }, n = E.norm(t(wann, w), x.lage);
    as(E.satz(n).length > 20 && !/undefined|\{/.test(E.satz(n)), E.satz(n)); if (was === 'neutralisieren') continue;   // wirkt über den Stapel der Oberfläche, siehe unten
    E.setze([]); E.merke(x.k, x.zeile, { faehigkeiten: [n] }); const f = lies(x.k), fx = wann === 'beim_verrechnen' ? f.spruch : wann === 'aktiviert' ? Z.faehigkeiten(x.k).find(a => a.text === x.zeile).fx : f.ausloeser.at(-1).fx;
    for (const mensch of [true, false]) {
      const M = T.neu('a', [], 20), G = T.neu('b', [], 20), leg = (S, z, id) => { const c = { u: `${S.pid}${++nr}`, id, own: S.pid, tap: was === 'enttappen' ? 1 : 0, m: id === 'Walker' ? { treue: 9 } : {}, ...(id === 'Walker' ? { pw: 1 } : {}) }; S[z].push(c); return c; };
      M.pid = 'a'; G.pid = 'b'; for (const S of [M, G]) for (const id of ['Forest', 'Bear', 'Ding', 'Aurawerk', 'Walker']) { leg(S, 'bf', id); leg(S, 'lib', id); leg(S, 'lib', 'Forest'); leg(S, 'hand', id); } for (const id of ['Bear', 'Spruchding']) leg(M, 'gy', id); G.stufe = 2; if (!mensch) M.stufe = 2;
      const q = leg(M, 'bf', x.k.id), jene = M.bf.find(c => c.id === 'Bear').u, w_ = W.welt({ alle: { a: M, b: G }, K, stapel: [], mensch: mensch ? 'a' : null, zufall: () => 0 }, M); W.berechne(w_);
      const ziele = mensch ? W.zieleAus(fx, W.fragen(w_, 'a', q, fx).map(f => ({ i: f.i, wahl: f.liste.filter((z, i, l) => f.max > 1 ? i < f.max : i === l.length - 1) }))) : W.plane(w_, 'a', q, fx, { jene }); if (!ziele) { as(!mensch); continue; }
      const vor = JSON.stringify([M, G]), lib = M.lib.map(c => c.u); W.fuehre(w_, 'a', q, fx, { ziele, bezahlt: true, jene, ...(/hellsicht|ueberwachen/.test(was) ? { nur: 0, wahl: { unten: [lib[0]], oben: lib.slice(0, 2) } } : was === 'abwerfen' && mensch ? { nur: 0 } : {}) }); proben++;
      if (was !== 'regenerieren' && !(/hellsicht|ueberwachen/.test(was) && !mensch)) as(JSON.stringify([M, G]) !== vor, `${was} ${a} ${art} ohne Wirkung (${mensch ? 'Mensch' : 'Computer'})`);
    }
  }
}
// dauerhafte Wirkungen
for (const [x, a] of [[ein, 'selbst'], [ein, 'alle_eigenen'], [ein, 'alle_anderen_eigenen'], [ein, 'alle_gegnerischen'], [anl, 'angelegt']]) {
  E.setze([]); E.merke(x.k, x.zeile, { faehigkeiten: [E.norm(t('immer', { was: 'bonus', st: 1, wd: 2, kw: ['reach'], an: a }), x.lage)] });
  const M = T.neu('a', [], 20), G = T.neu('b', [], 20), leg = (S, id) => { const c = { u: `c${++nr}`, id, own: 'a', tap: 0, m: {} }; S.bf.push(c); return c; }, q = leg(M, x.k.id), b = leg(M, 'Bear'), g = leg(G, 'Bear'); if (a === 'angelegt') q.an = b.u; W.berechne(W.welt({ alle: { a: M, b: G }, K }, M));
  as.deepEqual([q, b, g].map(c => C.werte(c, K)?.st ?? null), { selbst: [2, 2, 2], alle_eigenen: [2, 3, 2], alle_anderen_eigenen: [1, 3, 2], alle_gegnerischen: [1, 2, 3], angelegt: [null, 3, 2] }[a], a);
}
as(proben > 200, String(proben));

// nur die offene Zeile wird ersetzt, der Rest bleibt; löschen stellt den alten Stand her
E.setze([]); const vorher = lies(Seltsam); as.equal(vorher.offen.length, 3); as(Z.vonHand(vorher, Seltsam).length === 1);
E.merke(Seltsam, ein.zeile, { faehigkeiten: [{ wann: 'kommt_ins_spiel', darf: true, bedingung: { art: 'typ', typ: 'Elf' }, wirkungen: [{ was: 'karten_ziehen', n: 1, an: 'du' }] }] });
{ const f = lies(Seltsam); as.deepEqual(f.offen.length, 2); as.deepEqual(Z.vonHand(f, Seltsam), []); as.deepEqual(f.ausloeser, [{ t: 'eintritt', fx: [{ t: 'zieh', n: 1, an: 'ich', wenn: { kontrolliert: 'elf' }, darf: 1 }] }]); as(f.kw.has('flying')); as.equal(basis(Seltsam).ausloeser.length, 0, 'Leser unverändert'); as.equal(E.offen(Seltsam).length, 2); }
E.merke(Seltsam, ein.zeile, { hand: true }); as.equal(lies(Seltsam).offen.length, 3, 'Geht nicht bleibt Handarbeit'); as.equal(E.offen(Seltsam).length, 2, 'wird aber nicht mehr angemahnt'); E.merke(Seltsam, ein.zeile, null); as.deepEqual(lies(Seltsam), vorher); as.equal(E.alleErklaerungen().length, 0);
// eine Erklärung für eine Zeile, die der Leser selbst versteht, wirkt nicht
E.merke(Seltsam, 'Flying', { faehigkeiten: [{ wann: 'kommt_ins_spiel', wirkungen: [{ was: 'karten_ziehen', n: 1, an: 'du' }] }] }); as.deepEqual(lies(Seltsam).ausloeser, []);
// eine Erklärung, die nicht zur Zeile passt (Datei), wird ignoriert
E.setze(E.normListe([{ oid: Seltsam.oid, name: 'Seltsam', teile: [{ zeile: ein.zeile, faehigkeiten: [t('beim_verrechnen', { was: 'schaden', n: 3, an: 'ziel_beliebig' })] }] }])); as.deepEqual(lies(Seltsam).offen.length, 3);
// Zauber: Gegenzauber, Computer und Mensch verstehen ihn danach
E.setze([]); E.merke(Spruch, sp.zeile, { faehigkeiten: [t('beim_verrechnen', { was: 'neutralisieren', art: 'kreatur', zahlt: 2 })] }); as.equal(lies(Spruch).stufe, 'voll'); as.deepEqual(Z.gegenzauber(Spruch), { art: 'creature', zahlt: 2, ganz: true });
// aktivierte Fähigkeit: Kosten aus dem Text; unbekannte Kosten nutzt nur der Mensch
E.setze([]); for (const x of E.luecken(Seltsam).filter(x => x.lage.aktiv)) E.merke(Seltsam, x.zeile, { faehigkeiten: [t('aktiviert', { was: 'schaden', n: x.lage.x ? 'x' : 1, an: 'jeder_gegner' })] });
as.deepEqual(lies(Seltsam).aktiv, [{ mana: '{2}', tappen: true, fx: [{ t: 'schaden', n: 1, an: 'gegner' }] }]); as.deepEqual(Z.faehigkeiten(Seltsam).map(a => a.fx[0].n), [1, 'x']);

// strenge Prüfung: fremde Eingabe
const gut = { zeilen: [{ zeile: 1, faehigkeiten: [{ wann: 'kommt_ins_spiel', zauber: null, darf: false, wirkungen: [{ was: 'zerstoeren', an: 'ziel_kreatur', seite: 'fremd', nur: 'staerke_max', nur_n: 3, bis: 2 }] }] }, { zeile: 2, geht_nicht: true }] };
E.setze([]); const a = E.antwort(Seltsam, `Gern:\n\`\`\`json\n${JSON.stringify(gut)}\n\`\`\`\nFertig.`); as.deepEqual(a[1], { zeile: akt.zeile, hand: true }); as.deepEqual(a[0].faehigkeiten[0].wirkungen, [{ was: 'zerstoeren', an: 'ziel_kreatur', bis: 2, seite: 'fremd', nur: 'staerke_max', nur_n: 3 }]); as.equal(E.alleErklaerungen().length, 0, 'erst nach der Bestätigung');
const mit = f => { const d = structuredClone(gut); f(d.zeilen[0].faehigkeiten[0], d); return () => E.antwort(Seltsam, JSON.stringify(d)); };
for (const f of [(x) => { x.wann = 'beim_verrechnen'; }, x => { x.wann = 'constructor'; }, x => { x.wirkungen[0].was = '__proto__'; }, x => { x.wirkungen[0].was = 'bonus'; }, x => { x.wirkungen[0].an = 'toString'; }, x => { x.wirkungen[0].an = 'selbst'; }, x => { x.wirkungen[0].bis = 99; }, x => { x.wirkungen[0].nur_n = '3'; }, x => { x.wirkungen[0].html = '<img src=x onerror=alert(1)>'; }, x => { x.wirkungen = []; }, x => { x.wirkungen = Array(9).fill(x.wirkungen[0]); }, x => { x.darf = 'ja'; },
  x => { x.wirkungen[0] = { was: 'schaden', n: 1e9, an: 'jeder_gegner' }; }, x => { x.wirkungen[0] = { was: 'schaden', n: 'x', an: 'jeder_gegner' }; }, x => { x.wirkungen[0] = { was: 'schaden', n: 1.5, an: 'jeder_gegner' }; }, x => { x.wirkungen[0] = { was: 'spielstein', n: 1, name: '<b>x</b>', st: 1, wd: 1 }; }, x => { x.wirkungen[0] = { was: 'staerker', st: 1, wd: 1, kw: ['fly'], an: 'selbst' }; }, x => { x.bedingung = { art: 'typ', typ: '.*' }; }, x => { x.extra = 1; }, (x, d) => { d.zeilen[0].zeile = 9; }, (x, d) => { d.zeilen[1].zeile = 1; }, (x, d) => { d.zeilen = {}; }]) as.throws(mit(f), Error, f.toString());
for (const s of ['', 'keine Ahnung', '{', '[]', 'null', '{"zeilen":[]}', 'x'.repeat(60000)]) as.throws(() => E.antwort(Seltsam, s), Error, s.slice(0, 20));
// die Anfrage nennt alle Lücken und nur Erlaubtes; ihr eigenes Beispiel ist gültig
{ const s = E.anfrage(Seltsam); for (const x of E.luecken(Seltsam)) as(s.includes(JSON.stringify(x.zeile))); as(!s.includes('"neutralisieren"') && s.includes('"regenerieren"') && !/undefined|\[object/.test(s)); as(s.length < 9000, String(s.length)); as.equal(E.antwort(Seltsam, s.split('\n').at(-1)).length, 2); for (const w of Object.keys(E.WAS)) as(E.anfrage(Spruch).includes(`${w} = `), w); for (const w of Object.keys(E.WANN)) as(s.includes(`${w} = `), w); }

// Datei zum Weitergeben und Sicherung
E.merke(Seltsam, ein.zeile, { faehigkeiten: a[0].faehigkeiten }); E.merke(Spruch, sp.zeile, { hand: true }); const l = E.alleErklaerungen(), datei = E.schreibe(l); as.deepEqual(E.lies(datei), l);
for (const s of ['x', '{}', '{"app":"kartenduell","version":1,"erklaerungen":[]}', datei.replace('fremd', 'alle'), datei.replace(Seltsam.oid, 'kaputt'), datei.replace('"hand":true', '"hand":1')]) as.throws(() => E.lies(s), Error, s.slice(0, 40));
E.merke(Seltsam, ein.zeile, { hand: true }); as.equal(E.dazu(E.lies(datei), false), 0); as(E.fuer(Seltsam).teile[0].hand, 'eigene bleiben'); as.equal(E.dazu(E.lies(datei), true), 2); as(!E.fuer(Seltsam).teile[0].hand);
const leer = { sammlung: [], decks: [], opt: {}, name: '' }; as.deepEqual(SI.lies(SI.schreibe({ ...leer, erklaerungen: l })).erklaerungen, l); as.deepEqual(SI.lies(SI.schreibe(leer)).erklaerungen, []);
{ const alt = JSON.parse(SI.schreibe(leer)); delete alt.erklaerungen; as.equal(SI.lies(JSON.stringify(alt)).erklaerungen, null, 'ältere Sicherung'); alt.erklaerungen = [{ oid: 'x' }]; as.throws(() => SI.lies(JSON.stringify(alt))); }

// Endloskette aus einer schlechten Erklärung bleibt begrenzt
E.setze([]); E.merke(Seltsam, ein.zeile, { faehigkeiten: [t('andere_kommt', { was: 'spielstein', n: 20, name: 'Elf', st: 1, wd: 1, farbe: 'G' })] });
{ const B = T.neu('b', [], 20), stapel = []; B.pid = 'b'; B.stufe = 2; B.bf.push({ u: 'q', id: 'Seltsam', own: 'b', tap: 0, m: {} }); const w = W.welt({ alle: { b: B }, K, stapel }, B); W.eintritt(w, 'b', (B.bf.push({ u: 'z', id: 'Bear', own: 'b', tap: 0, m: {} }), B.bf.at(-1))); let n = 0; while (stapel.length && n++ < 5000) W.verrechne(w, stapel.pop()); as(n < 5000); as(B.bf.length <= 302); }
// Auslöser mit „a creature you control“ liest der Leser selbst
for (const [text, filter] of [['Whenever a creature you control enters, you gain 1 life.', { selbstAuch: true }], ['Whenever another creature you control enters, you gain 1 life.', { selbstAuch: false }], ['Whenever this creature or another creature you control dies, you gain 1 life.', { selbstAuch: true, nurEigen: true }]]) as.deepEqual(lies({ name: 'Y', typ: 'Creature', text }).ausloeser[0]?.filter, filter, text);
console.log(`Kartenerklärungen in Ordnung (${proben} Proben)`);
