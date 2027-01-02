// Gegneraktionen zeigen: Titel, Ergebnis, Vorschau an einer Kopie, Bündeln, Kartennamen im Verlauf
import as from 'node:assert';
import * as A from '../js/aktionen.js';
import * as W from '../js/wirken.js';

const K = new Map(), karte = (id, name, typ, text, x = {}) => K.set(id, { id, name, typ, text, mw: 1, kosten: '{1}', farben: [], ...x });
karte('blitz', 'Blitz', 'Instant', 'Blitz deals 3 damage to any target.');
karte('baer', 'Bär', 'Creature — Bear', '', { pt: '2/2' });
karte('bote', 'Bote', 'Creature — Bird', 'When Bote enters, draw a card.', { pt: '1/1' });
karte('glut', 'Glut', 'Sorcery', 'Exile the top card of your library. Until the end of your next turn, you may play that card.');
karte('bb', 'Bär (Groß)', 'Creature — Bear', '', { pt: '4/4' });
let nr = 0; const c = (id, own = 'b') => ({ u: 'u' + ++nr, id, own, m: {} }), stand = pid => ({ pid, leben: 20, lib: [c('baer', pid), c('baer', pid)], hand: [], bf: [], gy: [], ex: [], st: [], cz: [], m: {} });
function partie() {
  const a = stand('a'), b = { ...stand('b'), stufe: 2 }, log = [], w = { alle: { a, b }, K, sag: t => log.push(t), name: p => p === 'a' ? 'Ich' : 'Computer 1', stapel: [], mensch: 'a', zufall: () => 0 };
  W.berechne(W.welt(w, b)); return { a, b, log, w };
}
const lege = (w, e) => { W.lege(W.welt(w, w.alle[e.pid]), e); return w.stapel.at(-1); };

// Schaden an einer Kreatur: Vorschau sagt den Tod voraus und ändert nichts
{ const { a, b, log, w } = partie(), x = c('baer', 'a'), z = c('blitz'); a.bf.push(x); b.st.push(z);
  const e = lege(w, { art: 'zauber', pid: 'b', u: z.u, text: 'wirkt Blitz auf Bär.', ziele: [[{ pid: 'a', u: x.u }]] });
  as.equal(A.titel(w, e), 'Computer 1 wirkt Blitz auf Bär.');
  const vorher = JSON.stringify([w.alle, w.stapel]), v = A.vorschau(w, e);
  as.equal(JSON.stringify([w.alle, w.stapel]), vorher, 'Vorschau ändert die Partie nicht'); as.equal(log.length, 0, 'und schreibt nichts in den Verlauf');
  as(v.some(t => /3/.test(t)) && v.some(t => /stirbt/.test(t)), v.join('|'));
  w.stapel.pop(); const r = A.verrechne(w, e); as.deepEqual(r, v, 'so kommt es dann auch'); as.deepEqual(log, r); as(a.gy.some(y => y.u === x.u), 'liegt auf dem Friedhof');
}
// Kreatur kommt ins Spiel, ihr Auslöser liegt danach auf dem Stapel; beides wird ein Bündel
{ const { b, w } = partie(), z = c('bote'); b.st.push(z); const e = lege(w, { art: 'zauber', pid: 'b', u: z.u, text: 'wirkt Bote.' });
  w.stapel.pop(); const r = A.verrechne(w, e); as(/Bote kommt als 1\/1 ins Spiel/.test(r[0]), r[0]);
  const t = w.stapel.at(-1); as.equal(A.titel(w, t), 'Computer 1: Bote löst aus.'); as.equal(b.hand.length, 0);
  w.stapel.pop(); const r2 = A.verrechne(w, t); as(r2.some(x => /1 Karte\(n\) gezogen/.test(x))); as.equal(b.hand.length, 1);
  const q = A.abbild(z), l = [{ art: 'zauber', q, zeilen: r }, { art: 'faehig', q, zeilen: r2 }, { art: 'faehig', q: A.abbild(c('baer')), zeilen: [] }], g = A.buendle(l);
  as.deepEqual(g.map(x => x.teile.length), [2, 1]); as.equal(A.haupt([l[2], l[0]]), l[0]); as.equal(A.haupt([l[2]]), l[2]);
}
// verdeckte Karten der Bibliothek verrät die Vorschau nicht
{ const { b, w } = partie(), z = c('glut'); b.st.push(z); as(W.faehigkeiten(z, K).spruch.some(f => f.t === 'impuls'), 'Text verstanden'); as.equal(A.vorschau(w, lege(w, { art: 'zauber', pid: 'b', u: z.u, text: 'wirkt Glut.', ziele: [[]] })), null); }
// Kartennamen: längster zuerst, nur ganze Wörter, Sonderzeichen, verdeckte nicht
{ const t = A.namenSucher([{ id: 'baer' }, { id: 'bb' }, { id: 'blitz', zu: 1 }], K);
  as.deepEqual(t('Bär (Groß) trifft Bär, Bären und Blitz.'), [{ text: 'Bär (Groß)', id: 'bb' }, { text: ' trifft ' }, { text: 'Bär', id: 'baer' }, { text: ', Bären und Blitz.' }]);
  as.deepEqual(A.namenSucher([], K)('Bär'), [{ text: 'Bär' }]); }
console.log('Gegneraktionen in Ordnung');
