// Karten auf Deutsch mit nachgebautem Scryfall: Auswahl des Drucks, Speichern, Ausfälle, und dass die englischen Daten unberührt bleiben
import as from 'node:assert';
import { karten as K, schlank } from '../js/scryfall.js';
import * as D from '../js/deutsch.js';
import { sucht, sortiere } from '../js/sammlung.js';
import { csvSchreiben, deckText } from '../js/listen.js';
import { lies } from '../js/texte.js';

const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const roh = (n, o, name, nr, x = {}) => ({ id: id(n), oracle_id: id(o), name, set: 'tst', collector_number: nr, lang: 'en', type_line: 'Sorcery', oracle_text: 'Draw two cards.', image_status: 'highres_scan', image_uris: {}, ...x });
const dt = (n, o, name, nr, druck, x = {}) => roh(n, o, name, nr, { lang: 'de', printed_name: druck, printed_type_line: 'Hexerei', printed_text: 'Ziehe zwei Karten.', ...x });
const en = [roh(1, 901, 'Pearl', '1'), roh(2, 902, 'Bolt', '2'), roh(3, 903, 'Nur Englisch', '3'), roh(4, 904, 'Alt', '4'), roh(5, 905, 'Front // Back', '5', { image_uris: undefined, oracle_text: undefined, type_line: 'Creature — Otter // Creature — Wolf', card_faces: [{ name: 'Front', type_line: 'Creature — Otter', oracle_text: 'Flying', image_uris: {} }, { name: 'Back', type_line: 'Creature — Wolf', oracle_text: 'Trample', image_uris: {} }] }),
  roh(6, 906, 'Kobold', '6', { type_line: 'Creature — Otter Wizard', oracle_text: 'Flying (Hinweis)\n{2}{U}, {T}: Draw a card.\nProwess' }), roh(7, 907, 'Anders', '7★', { oracle_text: '{1}, {T}: Draw a card.' })];
for (const c of en) K.set(c.id, schlank(c));
const vorher = JSON.stringify([...K.values()]);
const deutsch = [dt(11, 901, 'Pearl', '1', 'Perle'), dt(12, 902, 'Bolt', '88', 'Blitz', { set: 'neu', printed_type_line: undefined, type_line: 'Legendary Creature — Otter' }), dt(14, 904, 'Alt', '4', 'Alte Karte', { image_status: 'placeholder' }), dt(24, 904, 'Alt', '9', 'Alte Karte', { set: 'neu' }),
  dt(15, 905, 'Front // Back', '5', undefined, { image_uris: undefined, printed_text: undefined, printed_type_line: undefined, card_faces: [{ name: 'Front', printed_name: 'Vorne', printed_type_line: 'Kreatur — Otter', printed_text: 'Fliegend', oracle_text: 'Flying', image_uris: {} }, { name: 'Back', type_line: 'Creature — Wolf', oracle_text: 'Trample', image_uris: {} }] }),
  dt(16, 906, 'Kobold', '6', 'Koboldchen', { printed_type_line: 'Kreatur — Otter, Zauberer', printed_text: 'Fliegend (Kann nur …)\n{2}{U}, {T}: Ziehe eine Karte.\nBravour' }), dt(17, 907, 'Anders', '7★', 'Andere', { printed_text: '{3}, {T}: Ziehe eine Karte.' }), dt(19, 999, 'Falsch', '3', 'Falsche Karte')];
const fragen = []; let aus = false;
globalThis.fetch = async u => {
  if (aus) throw Error('kein Netz');
  const q = new URL(u).searchParams.get('q'), art = new URL(u).searchParams.get('unique'); fragen.push(q); as(/^lang:de /.test(q)); as((q.match(/e:|cn:|oracleid:/g) || []).length <= 30);
  let l = deutsch.filter(c => q.includes(`(e:"${c.set}" cn:"${c.collector_number}")`) || (q.includes(`oracleid:${c.oracle_id}`) && !(q.includes('-is:placeholderimage') && c.image_status === 'placeholder')));
  if (art === 'cards') l = [...new Map(l.map(c => [c.oracle_id, c])).values()];
  return l.length ? Response.json({ data: l }) : new Response('{}', { status: 404 });
};
const warte = ms => new Promise(r => setTimeout(r, ms)), fertig = async l => { for (let i = 0; i < 200 && D.stand(l).offen; i++) await warte(50); as.equal(D.stand(l).offen, 0, 'alles geprüft'); };
const ids = en.map(c => c.id);

D.wuensche(ids, true); await warte(150); as.equal(fragen.length, 0, 'ausgeschaltet: keine Anfrage'); as.equal(D.zeigName(K.get(id(1))), 'Pearl');
D.setze(true); let neu = new Set(); D.beiNeu(s => { neu = new Set([...neu, ...s]); });
D.wuensche([...ids, '', null, 'kein', id(77)], true); await fertig(ids);
as.equal(neu.size, ids.length); as.equal(fragen.length, 3, 'gebündelt: eigener Druck, anderer Druck, ohne Bild');
as.deepEqual([D.de(id(1)).b, D.de(id(1)).fremd, D.zeigName(K.get(id(1)))], [id(11), undefined, 'Perle'], 'derselbe Druck');
as.deepEqual([D.de(id(2)).b, D.de(id(2)).fremd, D.de(id(2)).s[0].t], [id(12), 1, 'Legendäre Kreatur — Otter'], 'anderer deutscher Druck');
as.equal(D.de(id(3)), null, 'nur Englisch; eine andere Karte mit dieser Nummer zählt nicht'); as.equal(D.zeigName(K.get(id(3))), 'Nur Englisch');
as.deepEqual([D.de(id(4)).b, D.de(id(4)).fremd, D.nameDe(id(4))], [id(24), 1, 'Alte Karte'], 'Platzhalterbild ersetzt');
as.deepEqual([D.nameDe(id(5)), D.de(id(5)).r, D.de(id(5)).s[1].x, D.seitenName(K.get(id(5)), 0)], ['Vorne // Back', 1, null, 'Vorne'], 'fehlender Text einer Seite ist erkennbar');
as.deepEqual(D.stand(ids), { de: 6, en: 1, offen: 0 });

// Zeilen nur zuordnen, wenn es sicher ist
as.equal(D.zeileDe(K.get(id(6)), '{2}{U}, {T}: Draw a card.'), '{2}{U}, {T}: Ziehe eine Karte.'); as.equal(D.zeileDe(K.get(id(6)), 'Prowess'), 'Bravour');
as.equal(D.zeileDe(K.get(id(6)), 'Steht nicht da'), ''); as.equal(D.zeileDe(K.get(id(7)), '{1}, {T}: Draw a card.'), '', 'alter Druck mit anderen Kosten');
as.deepEqual(D.seitenEn(K.get(id(5))).map(s => s.x), ['Flying', 'Trample']);

// nicht noch einmal fragen, auch nicht bei „gibt es nicht“
const n = fragen.length; D.wuensche(ids, true); await warte(200); as.equal(fragen.length, n);
// ohne Netz bleibt es englisch, später geht es
K.set(id(8), schlank(roh(8, 901, 'Pearl', '80'))); aus = true; D.wuensche([id(8)]); await warte(900); as.equal(D.stand([id(8)]).offen, 1); as.equal(D.zeigName(K.get(id(8))), 'Pearl');

// nur Anzeige: englische Daten, Listen und Textleser bleiben
K.delete(id(8)); as.equal(JSON.stringify([...K.values()]), vorher, 'Kartendaten unverändert');
const l = ids.map(i => ({ id: i, n: 1, foil: false, zone: 'main' }));
as(/Pearl/.test(csvSchreiben(l, K)) && !/Perle/.test(csvSchreiben(l, K))); as(/1 Pearl/.test(deckText(l, K)) && !/Perle/.test(deckText(l, K)));
as(lies(K.get(id(1))).spruch.length === 1, 'Textleser liest Englisch');
const k1 = K.get(id(1)); as(sucht({ id: id(1) }, k1, 'perle') && sucht({ id: id(1) }, k1, 'pearl') && sucht({ id: id(1) }, k1, 'hexerei') && !sucht({ id: id(1) }, k1, 'blitz'));
as.deepEqual(sortiere(l, 'name', K, () => 0).slice(0, 3).map(x => D.zeigName(K.get(x.id))), ['Alte Karte', 'Andere', 'Blitz']);
as.deepEqual(D.treffer('perl'), [{ name: 'Pearl', de: 'Perle' }]);
D.setze(false); as.equal(D.zeigName(k1), 'Pearl'); as.deepEqual(D.treffer('perl'), []); as(!sucht({ id: id(1) }, k1, 'perle'));
console.log('Karten auf Deutsch in Ordnung'); process.exit();
