// Oberfläche der Partie: Lobby, Tisch und die Nachrichten zwischen den Handys.
import { hol, leg } from './speicher.js';
import * as SF from './scryfall.js';
import * as D from './deutsch.js';
import * as A from './aktionen.js';
import * as T from './tisch.js';
import * as C from './computer.js';
import * as W from './wirken.js';
import * as CD from './compdecks.js';
import * as Z from './zugregeln.js';
import { formatVon } from './regeln.js';
import * as B from './bilanz.js';
import { effekt } from './effekte.js';
import { tx } from './i18n.js';
import { Netz, neuerCode, codeSauber } from './netz.js';
import { $, esc, melde, zeigBlatt, schliess, kbild, kname, mana, mz, mzk, kopier, wach } from './ui.js';
import { kartentext } from './kartentext.js';

const K = SF.karten; let app, ich = { pid: '', name: '' }, P = null, netz = null, stand = '', standText = '', deckId = null, rueck = [], gegner = null, druecken = null, spaeter = false;
export const waehle = id => { deckId = id; if (P && !P.id) { P.deckId = id; bereit(); } };
export const einladung = () => { const m = location.hash.match(/^#([A-Za-z0-9]{6})$/); return m ? codeSauber(m[1]) : ''; };
const jetztSichern = () => { clearTimeout(sichern.t); sichern.t = 0; leg('partie', P).catch(() => {}); };
const sichern = () => { sichern.t ||= setTimeout(jetztSichern, 150); };
addEventListener('pagehide', () => { if (sichern.t) jetztSichern(); });
export async function start(a) {
  app = a; ich = await hol('ich', null).catch(() => null) || { pid: Math.random().toString(36).slice(2, 12), name: '' }; leg('ich', ich).catch(() => {});
  P = await hol('partie', null).catch(() => null); if (einladung() && P?.code !== einladung()) P = null;   // neue Einladung geht vor, die alte Partie bleibt bis zum Beitreten gespeichert
  addEventListener('hashchange', () => { if (einladung() && P?.code !== einladung()) location.reload(); });
  if (P) { deckId = P.deckId; for (const l of Object.values(P.leute)) l.da = !!P.comp; if (!P.allein) verbinde(); if (P.id && P.S) zeigTisch(); }
  if (P?.comp && P.S) SF.sorgeFuer(Object.values(zustaende()).flatMap(S => ['lib', 'hand', 'bf', 'st', 'gy', 'ex', 'cz'].flatMap(z => S[z].map(c => c.id))).filter(Boolean)).then(n => n && neuZeichnen()).catch(() => {});
}
const deck = () => app.decks().find(d => d.id === deckId), spielbar = d => d?.karten.filter(x => x.zone !== 'side').reduce((a, x) => a + x.n, 0) || 0;
const werIst = pid => pid === ich.pid ? ich.name || tx('Du') : P?.leute[pid]?.name || tx('Mitspieler');
/** Strenge Regeln: nur gegen den Computer, im Menü abschaltbar */
const strikt = () => !!P?.comp && ich.strenge !== false;
const andere = () => Object.keys(P.leute).filter(p => !P.id || P.reihe.includes(p));

// ---- Gegen den Computer ----
let wahl = { n: 1, decks: [], stufen: [] }, takt = 0, gezeigt = new Set(), laedt = false;
const MAX_GEGNER = 7;
const startLeben = d => d && formatVon(d) === 'commander' ? 40 : 20;
function compFeld(ds) {
  const d = deck(); if (!ds.length) return '';
  const opt = (w, t, jetzt) => `<option value="${w}" ${w === jetzt ? 'selected' : ''}>${esc(t)}</option>`;
  const feld = i => {
    const v = wahl.decks[i], w = v === 'z' || CD.DECKS.some(x => 'k:' + x.id === v) || ds.some(x => x.id === v) ? v : deckId, st = wahl.stufen[i] || 2;
    return `<fieldset class="gegwahl"><legend>Computer ${i + 1}</legend><select id="spGeg${i}" data-geg="${i}" aria-label="${tx('Deck von Computer {n}', { n: i + 1 })}"><optgroup label="${tx('Deine Decks')}">${ds.map(x => opt(x.id, x.name, w)).join('')}</optgroup><optgroup label="${tx('Decks des Computers')}">${opt('z', tx('Zufällig'), w)}${CD.DECKS.map(x => opt('k:' + x.id, x.name, w)).join('')}</optgroup></select><select id="spStufe${i}" data-stufe="${i}" aria-label="${tx('Stärke von Computer {n}', { n: i + 1 })}">${Object.entries(C.STUFEN).map(([n, t]) => opt(n, t, String(st))).join('')}</select></fieldset>`;
  };
  return `<div class="feld"><h2>${tx('Gegen den Computer')}</h2><label><span>${tx('Wie viele Computergegner?')}</span><select id="spGegN">${Array.from({ length: MAX_GEGNER }, (_, i) => `<option ${i + 1 === wahl.n ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>${Array.from({ length: wahl.n }, (_, i) => feld(i)).join('')}<button class="haupt" data-a="compStart" style="width:100%">${tx('Spiel starten')}</button><p class="klein" style="margin:10px 0 0">${tx('Jeder startet mit {n} Leben. Der Computer liest die Kartentexte, soweit er sie versteht. Alles andere steht im Verlauf und handelst du ab. Seine eigenen Decks brauchen beim ersten Mal Internet.', { n: startLeben(d) })}</p></div>`;
}
const zufallsDeck = d => { const l = CD.DECKS.filter(x => CD.istCommander(x) === (formatVon(d) === 'commander')); return l[T.zufall(l.length)]; };
/** Wahl -> Deckliste je Gegner; Computerdecks werden bei Bedarf geladen */
async function gegnerDecks(wahlen, d) {
  const decks = [];
  for (const w of wahlen) {
    const fertig = w === 'z' ? zufallsDeck(d) : CD.DECKS.find(x => 'k:' + x.id === w);
    if (!fertig) { const x = app.decks().find(x => x.id === w && spielbar(x)) || d; decks.push({ name: x.name, karten: x.karten }); continue; }
    let r; try { r = await CD.baue(fertig, K, n => { melde(tx('Karten für das Computerdeck werden geladen …'), 30000); return SF.sammelAbruf(n.map(name => ({ name }))); }); }
    catch { throw Error(tx('„{deck}“ braucht beim ersten Mal Internet. Verbinde dich oder wähle eines deiner Decks.', { deck: fertig.name })); }
    decks.push({ name: fertig.name, karten: r.karten });
    melde(r.ersetzt ? tx('{n} aus „{deck}“ nicht gefunden und durch Standardländer ersetzt.', { n: mzk(r.ersetzt), deck: fertig.name }) : tx('{deck} ist bereit.', { deck: fertig.name }), r.ersetzt ? 6000 : 1500);
  }
  return decks;
}
async function compStart() {
  const d = deck(); if (!spielbar(d)) return melde(tx('Wähle zuerst ein Deck.'));
  const w = Array.from({ length: wahl.n }, (_, i) => wahl.decks[i] || d.id), stufen = Array.from({ length: wahl.n }, (_, i) => wahl.stufen[i] || 2);
  if (laedt) return; laedt = true;
  try { const decks = await gegnerDecks(w, d); neueP('', true); P.allein = true; P.comp = { wahl: w, stufen }; await spielLos(decks); } catch (e) { melde(e.message, 8000); } finally { laedt = false; }
}
/** neue Partie mit derselben Wahl */
async function compNeu() {
  const p = P, d = deck(); if (!spielbar(d)) return melde(tx('Wähle zuerst ein Deck.'));
  if (laedt) return; laedt = true;
  try { const decks = await gegnerDecks(p.comp.wahl, d); if (P === p) await spielLos(decks); } catch (e) { melde(e.message, 8000); } finally { laedt = false; }
}
async function spielLos(decks) {
  const p = P, d = deck(), ids = [d, ...decks].flatMap(x => x.karten.map(y => y.id));
  try { await SF.sorgeFuer(ids); } catch { /* ohne Netz reicht, was gespeichert ist */ }
  D.wuensche(ids, true);
  if (P !== p) return;
  if (ids.some(i => !K.has(i))) melde(tx('Für manche Karten fehlen die Daten. Der Computer kann sie nicht ausspielen.'), 6000);
  gezeigt.clear(); p.leben = startLeben(d); p.leute = {}; p.comp = { wahl: p.comp.wahl, stufen: p.comp.stufen, decks: {}, bots: {}, phase: '', ende: '' };
  decks.forEach((x, i) => { const pid = `c${i + 1}`, S = C.neu(pid, x.karten, p.leben, K); S.stufe = p.comp.stufen?.[i] || 2; p.comp.bots[pid] = S; p.comp.decks[pid] = x.name; p.leute[pid] = { name: `Computer ${i + 1}`, da: true, pub: null }; });
  beginn(Math.random().toString(36).slice(2, 10), T.mische([ich.pid, ...Object.keys(p.comp.bots)]), { nr: 0, i: 0 });
  pub(); if (p.reihe[0] !== ich.pid) p.comp.phase = 'anfang'; sichern(); male(); weiter();
}
const zustaende = () => ({ [ich.pid]: P.S, ...P.comp.bots });
const welt = () => ({ alle: zustaende(), K, sag: notiz, name: werIst, wen: p => p === ich.pid && !ich.name ? tx('dich') : werIst(p), stapel: stapel(), mensch: strikt() ? ich.pid : null, zufall: T.zufall });
/** Zauber der Computer und alle Fähigkeiten, oberster zuletzt; eigene Zauber liegen in P.S.st und kommen erst beim Verrechnen dazu; gespeichert mit der Partie. Einträge: siehe wirken.js, dazu ueber, halt, frei */
const stapel = () => { const c = P.comp; if (!Array.isArray(c.stapel)) c.stapel = c.stapel ? [{ id: 'alt', art: 'zauber', ...c.stapel }] : []; return c.stapel; };
const meins = e => e.pid === ich.pid;
/** der Eintrag, der gerade dran ist: ein angefangener geht vor */
const oberster = () => stapel().find(e => e.laeuft) || stapel().at(-1);
/** neue Einträge einordnen: Auslöser in Zugreihenfolge (603.3b); ueber: so viele eigene Zauber liegen darunter */
function ordne() {
  const l = stapel(), neu = l.filter(e => e.ueber === undefined), wann = e => (P.reihe.indexOf(e.pid) - P.zug.i + P.reihe.length) % P.reihe.length;
  if (neu.length) { if (neu.some(e => !meins(e))) rueck = []; for (let i = l.length; i > 0;) { let a = i; while (a && l[a - 1].neu) a--; if (i - a > 1) l.splice(a, i - a, ...l.slice(a, i).sort((x, y) => wann(x) - wann(y))); i = a - (a === i ? 1 : 0); } }
  for (const e of l) { delete e.neu; e.ueber = Math.min(e.ueber ?? Infinity, P.S.st.length); }
}
const rechne = () => {
  if (!P?.comp || !P.S) return; const w = W.welt(welt(), P.S);
  if (stapel().some(e => e.laeuft)) { W.berechne(w); return ordne(); }   // mitten in einer Wirkung gibt es keine zustandsbasierten Aktionen (608.2)
  if (strikt()) {   // zustandsbasierte Aktionen, die wirken.js nicht kennt
    Object.values(zustaende()).forEach(Z.marken);
    for (const c of Z.ohneTreue(P.S)) { W.entferne(w, P.S, c, 'gy'); notiz(tx('{karte} kommt auf den Friedhof.', { karte: wie(c) })); }
    for (const S of Object.values(P.comp.bots)) for (let l; (l = Z.legenden(S, K));) { W.entferne(w, S, l[0], 'gy'); notiz(tx('Legendenregel: {karte} kommt auf den Friedhof.', { karte: wie(l[0]) })); }
  }
  W.aktualisiere(w); ordne();
};
/** was gerade los ist, für die Regelprüfung */
const jetzt = () => ({ dran: dran() === ich.pid, stapel: !!(stapel().length || P.S.st.length), zauber: stapel().filter(e => e.art === 'zauber' && !meins(e)).map(e => K.get(T.karte(P.comp.bots[e.pid], e.u)?.id)).filter(Boolean), ende: P.comp.halt?.art === 'ende' });
/** Ablehnung mit Grund; „Trotzdem“ ist immer möglich, weil die App nicht jeden Karteneffekt kennt */
function ablehne(grund, trotzdem) { zeigBlatt(`<h2>${tx('Das geht gerade nicht')}</h2><p>${esc(grund)}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Zurück')}</button><button data-b="trotzdem">${tx('Trotzdem')}</button></div>`, { trotzdem }); }
const pub = () => { for (const [p, S] of Object.entries(P.comp.bots)) P.leute[p].pub = T.offen(S); };
const AUS = { 'hat keine Leben mehr': tx('{name} hat keine Leben mehr und scheidet aus.'), 'hat 21 Kommandeursschaden': tx('{name} hat 21 Kommandeursschaden und scheidet aus.'), 'hat 10 Giftmarken': tx('{name} hat 10 Giftmarken und scheidet aus.'), 'kann nicht mehr ziehen': tx('{name} kann nicht mehr ziehen und scheidet aus.') };
const NIEDERLAGE = { 'hat keine Leben mehr': tx('Niederlage: Du hast keine Leben mehr.'), 'hat 21 Kommandeursschaden': tx('Niederlage: Du hast 21 Kommandeursschaden.'), 'hat 10 Giftmarken': tx('Niederlage: Du hast 10 Giftmarken.'), 'kann nicht mehr ziehen': tx('Niederlage: Du kannst nicht mehr ziehen.') };
/** wer ist ausgeschieden, ist die Partie vorbei? */
function stand2() {
  if (!P?.comp || !P.S) return;
  for (const [p, S] of Object.entries(P.comp.bots)) { const l = P.leute[p], grund = C.verloren(S); if (grund && !l.aus) notiz(AUS[grund].replace('{name}', l.name)); l.aus = grund; }
  const grund = C.verloren(P.S), remis = tx('Unentschieden: Alle verlieren gleichzeitig.');
  const ende = grund && ['', remis].includes(P.comp.ende) && Object.keys(P.comp.bots).every(p => P.leute[p].aus) ? remis : grund ? NIEDERLAGE[grund] : Object.keys(P.comp.bots).every(p => P.leute[p].aus) ? tx('Sieg: Alle Computergegner sind ausgeschieden.') : '';
  if (ende === P.comp.ende) return;
  const sieg = !grund;
  B.merke(P.id, ende && ende !== remis ? B.eintraege(P.id, 'computer', [{ deck: P.deckId, sieg }], P.reihe.length) : []);   // leeres Ende: Ergebnis zurückgenommen
  if (ende) { const vorher = P.comp.zeig?.length ? aktionHtml(P.comp.zeig, false, 'h3') : ''; notiz(ende); P.comp.kampf = P.comp.halt = null; P.comp.stapel = []; P.comp.zeig = []; setTimeout(() => { zeigBlatt(`<h2>${esc(ende)}</h2>${vorher}<div class="reihe fuss"><button class="haupt" data-b="neu">${tx('Neue Partie')}</button><button data-b="zu">${tx('Tisch ansehen')}</button></div>`, { neu: () => { schliess(); compNeu(); } }); effekt(sieg ? 'sieg' : 'aus'); }); }
  P.comp.ende = ende;
}
const nach = () => { rechne(); pub(); stand2(); sichern(); male(); };
const dran = () => P.reihe[P.zug.i];
function naechster() {
  W.aufraeumen(W.welt(welt(), P.S)); P.comp.halt = null;
  let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.leute[P.reihe[i]]?.aus);
  P.comp.phase = P.reihe[i] === ich.pid ? '' : 'anfang'; neuerZug({ nr: P.zug.nr + 1, i }); nach(); weiter();
}
const weiter = kurz => { clearTimeout(takt); takt = setTimeout(compSchritt, window.COMP_PAUSE ?? (kurz === true ? 350 : P?.reihe.length > 4 ? 450 : 800)); };
/** ein Schritt des Computers; jeder Schritt ist gespeichert, so geht es nach dem Neuladen weiter */
function compSchritt() {
  const c = P?.comp; if (!c || !P.S || c.ende || $('#tisch').hidden) return;
  if (c.angriff) { c.kampf = { von: c.angriff.von, ziel: ich.pid, ids: c.angriff.angreifer, blocks: c.angriff.blocks, s: c.angriff.blocks ? 'geblockt' : 'blocken' }; delete c.angriff; }   // Partie aus einer älteren Version
  const mein = dran() === ich.pid;
  if (mein && !c.zeig?.length && !stapel().length && !c.kampf && !c.zugende && !c.ziehen && !(strikt() && P.S.st.length)) return;
  if ($('#blatt').open) return weiter();
  if (c.zeig?.length && (!stapel().length || meins(oberster()) || obenMein())) { zeigAktionen(); return weiter(); }   // was nacheinander passiert ist, kommt gesammelt
  if (stapel().length || (strikt() && P.S.st.length)) return stapelSchritt();
  if (mein && c.ziehen) { delete c.ziehen; zugZiehen(); return nach(); }
  if (c.kampf) return kampfSchritt();
  if (mein) return zugWeiter(true);
  const pid = dran(), S = c.bots[pid], l = P.leute[pid], sag = t => notiz(`${l.name} ${t}`);
  if (l.aus) return naechster();
  rueck = [];
  if (c.phase === 'anfang') { C.anfang(S, false, welt()); c.phase = 'ziehen'; }
  if (c.phase === 'ziehen') { if (!stapel().length) { if (!(P.zug.nr === 0 && P.reihe.length === 2) && !T.zieh(S)) S.leer = 1; c.phase = 'land'; } }   // erst die Auslöser des Versorgungssegments
  else if (c.phase === 'land') { const r = C.landLegen(S, K, S.stufe, T.zufall, welt()); if (r && !r.gemeldet) sag(r.text); c.laender = r ? (c.laender || 0) + 1 : 0; if (!r || c.laender >= Z.landGrenze(S, K)) { c.laender = 0; c.phase = 'zauber'; } }
  else if (c.phase === 'zauber') mitVorlauf(() => { if (!C.zaubern(S, K, S.stufe, T.zufall, welt())) { const t = C.nebenbei(S, K, S.stufe, welt()); if (t) sag(t); else c.phase = 'angriff'; } });
  else if (c.phase === 'angriff') {
    const alle = zustaende(), gegner = Object.fromEntries(P.reihe.filter(p => p !== pid && !P.leute[p]?.aus).map(p => [p, alle[p]])), a = C.angriff(S, gegner, K, S.stufe);
    c.phase = 'faehig';
    if (a) {
      for (const u of a.angreifer) { const x = T.karte(S, u); if (!C.werte(x, K).wachsam) x.tap = 1; }   // 508.1f
      sag(tx('greift {wen} an: {karten}.', { wen: a.ziel === ich.pid ? tx('dich') : werIst(a.ziel), karten: a.angreifer.map(u => C.name(T.karte(S, u), K)).join(', ') }));
      c.kampf = { von: pid, ziel: a.ziel, ids: a.angreifer, s: 'an' }; C.angriffsAusloeser(W.welt(welt(), S), pid, a.angreifer);
      if (a.ziel === ich.pid) navigator.vibrate?.(60);
    }
  } else if (c.phase === 'faehig') mitVorlauf(() => { if (!C.naechsteFaehigkeit(S, K, S.stufe, welt())) { c.phase = 'schluss'; C.endsegment(S, K, welt()); } });
  else {
    if (halte('ende', tx('Endsegment'), tx('{name} beendet den Zug. Das ist ein guter Moment für schnelle Karten.', { name: esc(l.name) }))) return;
    C.abwerfen(S, K); return naechster();
  }
  nach(); weiter();
}
// ---- Priorität: anhalten, aber nur, wenn der Mensch reagieren kann ----
const kann = mehr => strikt() && Z.kannReagieren(P.S, K, { ...jetzt(), ...mehr }, W.welt(welt(), P.S));
/** ein Blatt nur einmal von selbst öffnen; nach dem Neuladen kommt es wieder */
const zeige = (key, f) => { if (!gezeigt.has(key)) { gezeigt.add(key); f(); } };
/** Stopp im Zug des Computers; true: es wird gewartet. Bleibt bestehen, bis der Mensch „Weiter“ tippt */
function halte(art, titel, text) {
  const c = P.comp;
  if (c.halt?.art !== art || c.halt.nr !== P.zug.nr) { if (!kann({ ende: art === 'ende' })) return false; c.halt = { art, nr: P.zug.nr }; nach(); }
  if (c.halt.frei) return false;
  zeige(`${art}${P.zug.nr}`, () => zeigBlatt(`<h2>${titel}</h2><p>${text}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Erst reagieren')}</button><button data-b="ok">${tx('Weiter')}</button></div>`, { ok: compWeiter }));
  return true;
}
/** liegt ein eigener Zauber zuoberst? */
const obenMein = () => strikt() && P.S.st.length > (stapel().at(-1)?.ueber || 0);
/** der Mensch gibt die Priorität ab: eigene Zauber darüber abhandeln, dann geht es weiter */
function compWeiter() {
  schliess(); const e = oberster(), h = P.comp.halt;
  if (e && meins(e) && e.art === 'hand' && !obenMein()) { stapel().splice(stapel().indexOf(e), 1); nach(); return weiter(true); }
  if (obenMein() || (e && meins(e))) { gezeigt.clear(); return compSchritt(); }
  if (e) { if (e.frei && e.hand) return handFertig(e); if (e.frei) gezeigt.clear(); e.frei = 1; } else if (h) h.frei = 1;
  rueck = []; nach(); compSchritt();
}
/** obersten Eintrag des Stapels behandeln: fragen, ob der Mensch reagiert, sonst verrechnen */
function stapelSchritt() {
  const l = stapel(), e = oberster();
  if (!e?.laeuft && obenMein()) {
    const c = P.S.st.at(-1), m = c.mit; if (!vonSelbst(c)) return zeige(c.u, () => spruchBlatt(c, m?.x));
    return meinSchritt(W.lege({ stapel: l }, { art: 'zauber', pid: ich.pid, u: c.u, ziele: m.ziele || null, x: m.x, an: m.an, offspring: m.offspring, gegner: m.gegen, ausgegeben: m.ausgegeben, neutral: m.neutral, ueber: P.S.st.length }));
  }
  if (meins(e)) return meinSchritt(e);
  const S = P.comp.bots[e.pid], c = e.art === 'zauber' ? S.st.find(c => c.u === e.u) : e.q;
  if (!c || P.leute[e.pid].aus) { l.pop(); nach(); return weiter(); }   // von Hand weggelegt
  if (!e.frei) {
    const k = K.get(c.id); if (!e.halt && !(strikt() ? kann() : e.art === 'zauber' && !e.hand && Z.istSpruch(k))) e.frei = 1;
    else { if (!e.halt) { e.halt = 1; nach(); } return zeige(e.id, () => stapelBlatt(e, c)); }
  }
  if ((e.hand || e.gegen) && P.comp.zeig?.length) { zeigAktionen(); return weiter(); }
  if (e.hand) { nach(); return zeige(`${e.id}w`, () => zeigBlatt(`<h2>${tx('{name} wirkt {karte}', { name: esc(werIst(e.pid)), karte: esc(C.name(c, K)) })}</h2><div class="gross">${kbild(c.id)}</div>${kartentext(c.id)}<p class="klein">${tx('Handle die Wirkung selbst ab. Karten und Leben des Computers änderst du durch Antippen am Tisch.')}</p><div class="reihe"><button class="haupt" data-b="ok">${tx('Erledigt')}</button><button data-b="zu">${tx('Am Tisch abhandeln')}</button></div>`, { ok: () => { schliess(); handFertig(e); } })); }
  if (e.gegen) return gegenWirkt(e, c);
  const t = zeigAn() && { pid: e.pid, art: e.art, q: A.abbild(c), titel: A.titel(welt(), e) }; let zeilen;
  const spaet = sammle(() => { zeilen = loese(e); rechne(); });   // dazu, was danach stirbt
  zeilen = [...(e.vor || []), ...zeilen, ...spaet.filter(x => !zeilen.includes(x))];
  // schon auf dem Blatt mit „Antworten“ angekündigt: nicht noch einmal anhalten
  if (t && !(e.schau && zeilen.every(x => e.schau.includes(x)))) (P.comp.zeig ||= []).push({ ...t, zeilen }); else if (e.halt) melde(t ? zeilen.join(' ') || t.titel : P.log.at(-1));
  nach(); weiter(!!P.comp.zeig?.length);
}
function loese(e) { const l = stapel(), i = l.indexOf(e); if (i >= 0) l.splice(i, 1); rueck = []; return A.verrechne(welt(), e); }
// ---- Gegneraktionen zeigen ----
const zeigAn = () => !!P?.comp && ich.aktionen !== false;
/** Meldungen, die beim Wirken oder Aktivieren anfallen (zum Beispiel Opfern), gehören zum neuen Eintrag */
function mitVorlauf(f) {
  const alt = new Set(stapel()), zeilen = sammle(f), e = stapel().find(x => !alt.has(x) && !meins(x) && !x.ausgeloest); if (!e) return;
  const egal = [`${werIst(e.pid)} ${e.text}`, tx('{name} nutzt {karte}.', { name: werIst(e.pid), karte: C.name(A.karteVon(zustaende(), e) || {}, K) })], l = e.art === 'zauber' || stapel().length ? zeilen.filter(t => !egal.includes(t) && /\S/.test(t)) : []; if (l.length) e.vor = l;
}
const zeilenHtml = l => (l.length ? l : [tx('Keine sichtbare Wirkung.')]).map(t => `<p>${esc(t)}</p>`).join('');
/** nurListe: ohne großes Bild (das Blatt zeigt schon eine andere Karte groß) */
function aktionHtml(liste, nurListe, kopf = 'h2') {
  const g = A.buendle(liste), h = A.haupt(liste), i = b => liste.indexOf(b), eins = g.length === 1, teil = (b, titel) => `${titel ? `<b>${esc(b.titel)}</b>` : ''}${zeilenHtml(b.zeilen)}`;
  const klein = g.map(x => `<div class="zeile aktion"><button data-b="karte" data-i="${i(x.teile[0])}" ${x.q.id ? '' : 'disabled'} aria-label="${esc(wie(x.q))}">${bildVon(x.q, 'small')}</button><div class="txt">${x.teile.map(b => teil(b, true)).join('')}</div></div>`).join('');
  if (nurListe) return klein;
  return `<${kopf}>${esc(h.titel)}</${kopf}><div class="gross mittel">${bildVon(h.q)}</div><div class="folge">${eins ? g[0].teile.map(b => teil(b, b !== h)).join('') : klein}</div>${h.q.id ? kartentext(h.q.id) : ''}`;
}
/** alles seit dem letzten „Weiter“; Schließen auf jede Art heißt Weiter, nach dem Neuladen kommt es wieder */
function zeigAktionen() {
  const c = P.comp, l = c.zeig, fertig = () => { if (P?.comp !== c || c.zeig !== l) return; c.zeig = []; schliess(); sichern(); weiter(true); };
  nichtSofort(); zeigBlatt(`${aktionHtml(l)}<div class="reihe fuss"><button class="haupt" data-b="ok">${tx('Weiter')}</button></div>`, { ok: fertig, karte: b => grossAuf(l[+b.dataset.i].q.id, zeigAktionen) }, fertig);
}
/** ein Tipp, der noch dem Tisch galt, soll das neue Blatt nicht gleich schließen */
const nichtSofort = () => { if (!$('#blatt').open) $('#blatt').dataset.ab = Date.now() + 350; };
function handFertig(e) { const S = P.comp.bots[e.pid], c = T.karte(S, e.u); stapel().splice(stapel().indexOf(e), 1); if (c) T.bewege(S, e.u, c.chef ? 'cz' : 'gy'); rueck = []; nach(); weiter(); }
/** der Mensch kann antworten: Karte, was passieren wird, und was seit dem letzten „Weiter“ schon war */
function stapelBlatt(e, c) {
  const b = P.comp, mehr = stapel().length - 1, davor = b.zeig || [], an = zeigAn(), q = A.abbild(c); let antwort = false;
  const schau = an ? A.vorschau(welt(), e) : null; if (schau) e.schau = [...(e.vor || []), ...schau]; else delete e.schau; sichern();
  const gesehen = () => { b.zeig = []; }, offenNoch = () => P?.comp === b && stapel().includes(e) && oberster() === e && !e.frei && !antwort;
  nichtSofort(); zeigBlatt(`${davor.length ? `<h3>${tx('Davor')}</h3>${aktionHtml(davor, true)}` : ''}<h2>${esc(A.titel(welt(), e))}</h2><div class="gross mittel">${bildVon(q)}</div>${e.schau ? `<div class="folge"><b>${tx('Das passiert, wenn du nicht antwortest:')}</b>${zeilenHtml(e.schau)}</div>` : ''}${c.id ? kartentext(c.id) : ''}${mehr ? `<p class="klein">${tx('Darunter auf dem Stapel: {n}', { n: mehr })}</p>` : ''}<p class="klein">${tx('Mit „Antworten“ kommst du an den Tisch. Tippe danach dort auf „Verrechnen“.')}</p><div class="reihe fuss"><button class="haupt" data-b="ok">${tx('Verrechnen')}</button><button data-b="antw">${tx('Antworten')}</button><button data-b="nein">${tx('Wurde neutralisiert')}</button></div>`, {
    ok: () => { gesehen(); compWeiter(); }, antw: () => { antwort = true; gesehen(); schliess(); sichern(); }, nein: () => { gesehen(); schliess(); neutralisiere(e); nach(); weiter(); },
    karte: x => grossAuf(davor[+x.dataset.i].q.id, () => stapelBlatt(e, c)) }, an ? () => { if (offenNoch()) { gesehen(); compWeiter(); } } : null);
}
/** Eintrag des Computers neutralisieren (701.6) */
function neutralisiere(e) {
  const l = stapel(), i = l.indexOf(e); if (i < 0) return; l.splice(i, 1); rueck = [];
  const S = P.comp.bots[e.pid], c = e.art === 'zauber' ? T.karte(S, e.u) : e.q; if (!c) return;
  if (e.art === 'zauber') T.bewege(S, e.u, c.chef ? 'cz' : 'gy');
  notiz(tx('{karte} wurde neutralisiert.', { karte: C.name(c, K) })); melde(P.log.at(-1));
}
/** der Computer darf auf Gegenzauber prüfen, wenn der Mensch etwas ausspielt; der kommt dann selbst auf den Stapel */
function gegenzauber(u, seite) {
  const c = T.karte(P.S, u), k = c && (seite || K.get(c.id)); if (!k) return;
  for (const [pid, S] of Object.entries(P.comp.bots)) {
    if (P.leute[pid].aus || !C.konter(S, K, k, S.stufe, welt(), T.zufall, u)) continue;
    stapel().findLast(e => e.gegen && e.pid === pid).text = tx('wirkt {karte} auf {ziel}.', { karte: C.name(S.st.at(-1), K), ziel: wie(c) });
    nach(); return weiter();
  }
}
/** Gegenzauber des Computers verrechnen; „es sei denn, du bezahlst“ fragt den Menschen */
function gegenWirkt(e, c) {
  const { id: u, zahlt } = e.gegen, z = T.karte(P.S, u), da = z && ['st', 'bf'].includes(T.wo(P.S, u)[0]), pid = e.pid;
  const text = da ? tx('{karte} neutralisiert {ziel}.', { karte: C.name(c, K), ziel: wie(z) }) : tx('{karte}: kein gültiges Ziel.', { karte: C.name(c, K) });
  const blatt = (html, tun) => zeigBlatt(`<h2>${esc(werIst(pid))}: ${esc(text)}</h2><div class="gross">${kbild(c.id)}</div>${kartentext(c.id)}${html}`, tun);
  const weg = () => { loese(e); if (da) T.bewege(P.S, u, z.chef ? 'cz' : z.flash ? 'ex' : 'gy'); notiz(`${werIst(pid)}: ${text}`); schliess(); zeigMich(); nach(); weiter(); };
  if ((!da || !zahlt) && zeigAn()) {
    if (!e.halt) (P.comp.zeig ||= []).push({ pid, art: e.art, q: A.abbild(c), titel: A.titel(welt(), e), zeilen: [text] });
    weg(); return e.halt && melde(P.log.at(-1));
  }
  if (!da || !zahlt) { weg(); return blatt(`<div class="reihe"><button class="haupt" data-b="zu">${tx('Weiter')}</button></div>`); }
  nach(); zeige(`${e.id}w`, () => blatt(`<p class="klein">${tx('Es sei denn, du bezahlst {n} zusätzliche Mana.', { n: zahlt })}</p><div class="reihe"><button class="haupt" data-b="bez">${strikt() ? tx('Bezahlen') : tx('Ich habe bezahlt')}</button><button data-b="weg">${tx('Neutralisiert')}</button></div>`, { weg, bez: () => {
    if (strikt()) { const g = Z.warumKeinMana(P.S, K, '', zahlt); if (g) return melde(g); Z.zahle(P.S, K, '', zahlt); }
    loese(e); schliess(); zeigMich(); nach(); weiter(); } }));
}
// ---- Kampf: c.kampf = { von, ziel, ids, blocks, s: 'an'|'blocken'|'geblockt'|'antwort'|'schaden' } ----
/** so weit, bis etwas auf dem Stapel liegt oder der Mensch gefragt ist */
function kampfSchritt() {
  const c = P.comp, k = c.kampf, A = zustaende()[k.von], D = zustaende()[k.ziel], w = () => W.welt(welt(), A), namen = l => l.map(u => T.karte(A, u)).filter(Boolean).map(x => esc(C.name(x, K))).join(', ');
  const trick = pid => { if ((k.n ||= 0) >= 5) return false; const r = C.trick(w(), pid, k.von, k.ziel, k.ids, k.blocks); if (!r) return false; k.n = r.mehr ? k.n + 1 : 5; return true; };
  while (c.kampf && !stapel().length) {
    if (!k.s) k.s = 'geblockt';   // Partie aus einer älteren Version
    if (k.s === 'an' || k.s === 'blocken') k.ids = k.ids.filter(u => A.bf.some(x => x.u === u));
    if (!k.ids.length) { c.kampf = null; if (k.von === ich.pid && strikt()) Z.setzePhase(P.S, 'h2'); break; }
    if (k.s === 'an') {
      // wer selbst angegriffen wird, bekommt die Gelegenheit auf dem Blockblatt
      if (k.von !== ich.pid && k.ziel !== ich.pid && halte('an', tx('Kampf'), `${tx('{name} greift {wen} an: {karten}.', { name: esc(werIst(k.von)), wen: esc(werIst(k.ziel)), karten: namen(k.ids) })}<br>${tx('Willst du vor dem Blocken etwas spielen?')}`)) return;
      k.s = 'blocken'; if (D.stufe) { rueck = []; C.antwort(D, K, D.stufe, w(), k.ids); }
    } else if (k.s === 'blocken') {
      if (k.ziel === ich.pid) { nach(); return zeige(`bl${P.zug.nr}`, blockBlatt); }
      const liste = k.ids.map(u => { const x = T.karte(A, u); return { c: x, w: C.werte(x, K) }; }).filter(x => x.w); W.berechne(w());
      k.blocks = C.blocke(D, liste, K, D.stufe, C.bedrohung(D, A, K)); rueck = [];
      for (const u of Object.values(k.blocks).flat()) T.karte(D, u).blockt = 1;
      const t = blockText(); if (t.length) notiz(`${t.join(', ')}.`); k.s = 'geblockt';
    } else if (k.s === 'geblockt') { if (A.stufe && trick(k.von)) break; k.n = 0; k.s = 'antwort'; }
    else if (k.s === 'antwort') {
      if (!k.ausgeloest) {   // Auslöser beim Blocken (509.3)
        k.ausgeloest = 1; for (const [a, l] of Object.entries(k.blocks)) { const x = T.karte(A, a); if (x && l.length) W.ausloese(w(), k.von, x, 'geblockt'); for (const b of l) { const y = T.karte(D, b); if (y) W.ausloese(w(), k.ziel, y, 'block'); } }
        if (stapel().length) break;
      }
      if (halte('geblockt', tx('Kampf'), `${blockText().map(esc).join('<br>') || (k.ziel === ich.pid ? tx('Du blockst nicht.') : tx('{name} blockt nicht.', { name: esc(werIst(k.ziel)) }))}<br>${tx('Die Blocks stehen fest. Willst du vor dem Schaden etwas spielen?')}`)) return;
      if (D.stufe && trick(k.ziel)) break; k.s = 'schaden';
    } else {
      rueck = []; c.kampf = null; const text = ergebnis(C.kampf(A, D, k.ids, k.blocks, K, zustaende(), w()), k.ziel);
      if (k.von === ich.pid) { if (strikt()) Z.setzePhase(P.S, 'h2'); nach(); if (!c.ende) zeigBlatt(`<h2>${tx('Kampf')}</h2><p>${[...blockText(k).map(t => `${t}.`), ...(P.log.slice(P.log.lastIndexOf(k.start) + 1))].filter((t, i, l) => l.indexOf(t) === i).map(esc).join('<br>')}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Weiter')}</button></div>`); } else if (k.ziel === ich.pid) melde(text);
    }
  }
  nach(); weiter();
}
function blockText(k = P.comp.kampf) { const S = zustaende(), nm = (p, u) => { const c = T.karte(S[p], u); return c ? wie(c) : ''; }; return Object.entries(k.blocks || {}).map(([a, l]) => [nm(k.von, a), l.map(b => nm(k.ziel, b)).filter(Boolean).join(', ')]).filter(x => x[0] && x[1]).map(([angreifer, blocker]) => tx('{blocker} blockt {angreifer}', { blocker, angreifer })); }
/** Zug beenden: vorher dürfen die Computer noch Spontanzauber wirken */
function zugWeiter(trotzdem) {
  const c = P.comp; delete c.zugende; if (stapel().length || c.kampf || (strikt() && P.S.st.length)) { gezeigt.clear(); return compSchritt(); }
  if (strikt()) {
    if (legendeBlatt()) return;
    const muss = Z.phase(P.S) === 'h1' && trotzdem !== true ? Z.mussAngreifen(P.S, K) : [];
    if (muss.length) return ablehne(tx('{karten} muss angreifen, wenn möglich.', { karten: muss.map(wie).join(', ') }), () => { schliess(); zugWeiter(true); });
    if (Z.phase(P.S) !== 'ende') Z.setzePhase(P.S, 'ende');
  }
  if (strikt() && c.endsegment !== P.zug.nr) {
    c.endsegment = P.zug.nr; for (const x of [...P.S.bf]) W.ausloese(W.welt(welt(), P.S), ich.pid, x, 'endsegment');
    if (stapel().length) { c.zugende = 1; nach(); return weiter(true); }
  }
  if (c.geprueft?.nr !== P.zug.nr) c.geprueft = { nr: P.zug.nr, pids: [] };
  for (const [pid, S] of Object.entries(c.bots)) {
    if (P.leute[pid].aus || c.geprueft.pids.includes(pid)) continue;
    c.geprueft.pids.push(pid);
    if (!C.antwort(S, K, S.stufe, welt())) continue;
    c.zugende = 1; nach(); return weiter();   // danach endet der Zug von selbst
  }
  const viel = strikt() ? Z.zuVieleKarten(P.S, K) : 0; male();
  if (viel) return waehleKarten(tx('Zugende: Karten abwerfen'), tx('Am Ende deines Zuges darfst du höchstens sieben Karten auf der Hand haben. Wähle {n} zum Abwerfen.', { n: mzk(viel) }), viel, tx('Abwerfen'), us => {
    schliess(); tu(tx('wirft {n} ab.', { n: mzk(us.length) }), S => us.forEach(u => T.bewege(S, u, 'gy'))); naechster(); }, () => { schliess(); naechster(); });
  naechster();
}
/** genau n Handkarten antippen */
function waehleKarten(titel, text, n, knopf, fertig, trotzdem, zu) {
  const us = new Set(), ab = () => { $('#wOk').disabled = us.size !== n; $('#wOk').textContent = `${knopf} (${us.size}/${n})`; };
  zeigBlatt(`<h2>${titel}</h2><p>${text}</p><div class="gitter wahlk">${P.S.hand.map(c => `<button data-b="w" data-u="${esc(c.u)}" aria-pressed="false">${kbild(c.id)}${wieH(c)}</button>`).join('')}</div><div class="reihe fuss"><button class="haupt" id="wOk" data-b="ok"></button><button data-b="trotzdem">${tx('Trotzdem behalten')}</button></div>`, {
    w: e => { const u = e.dataset.u; if (us.has(u)) us.delete(u); else us.add(u); e.classList.toggle('an', us.has(u)); e.setAttribute('aria-pressed', us.has(u)); ab(); }, ok: () => fertig([...us]), trotzdem }, zu);
  ab();
}
/** Legendenregel beim Menschen: eine der gleichnamigen Karten behalten */
function legendeBlatt() {
  const l = strikt() && !$('#blatt').open && Z.legenden(P.S, K); if (!l) return false;
  zeigBlatt(`<h2>${tx('Legendenregel')}</h2><p>${tx('Du darfst nur eine legendäre Karte mit diesem Namen behalten. Welche?')}</p><div class="gitter">${l.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id)}${wieH(c)}${c.tap ? ` (${tx('getappt')})` : ''}</button>`).join('')}</div><div class="reihe"><button data-b="trotzdem">${tx('Trotzdem alle behalten')}</button></div>`, {
    k: e => { schliess(); tu(tx('behält nur eine {karte} (Legendenregel).', { karte: wie(l[0]) }), S => { for (const c of l) if (c.u !== e.dataset.u) W.entferne(W.welt(welt(), S), S, c, 'gy'); }); },
    trotzdem: () => { schliess(); tu('', () => l.forEach(c => { c.legOk = 1; })); } });
  return true;
}
// ---- eigene Zauber und Fähigkeiten: dieselbe Engine wie beim Computer, der Mensch trifft die Entscheidungen ----
const ohneBild = c => `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name || '')}<br>${esc(c.pt || '')}</i></span>`;
const bildVon = (c, art = 'normal') => c.id ? kbild(c.id, art, c.rueck) : ohneBild(c);
/** wickelt die App diesen gewirkten Zauber ab? Bleibende Karten immer, Sprüche nur, wenn der ganze Text verstanden ist */
function vonSelbst(c) {
  const k = Z.seite(K.get(c.id), c.seite || 0); if (!k || !c.mit || c.mit.ziele === 'hand') return false;
  return !Z.istSpruch(k) || !!W.faehigkeiten(c, K)?.spruch.length;
}
/** einen eigenen Eintrag einen Schritt weit abhandeln; jede offene Frage steht im Eintrag und übersteht das Neuladen */
function meinSchritt(e) {
  const S = P.S, w = () => Object.assign(W.welt(welt(), S), { tiefe: e.tiefe || 0 }), q = e.art === 'zauber' ? S.st.find(c => c.u === e.u) : S.bf.find(c => c.u === e.q.u) || e.q;
  const raus = () => { const l = stapel(), i = l.indexOf(e); if (i >= 0) l.splice(i, 1); }, fertig = () => { nach(); melde(P.log.at(-1)); weiter(true); };
  if (!q || e.tiefe > 7) { raus(); nach(); return weiter(true); }
  if (e.art === 'hand') { nach(); return zeige(e.id, () => handZettel(e)); }
  const k = e.art === 'zauber' && Z.seite(K.get(q.id), q.seite || 0), spruch = k && Z.istSpruch(k), f0 = k && W.faehigkeiten(q, K), fx = k ? spruch ? f0.spruch : [] : e.fx;
  const weg = () => { raus(); if (k) W.ablegen(w(), S, q); fertig(); };
  if (!e.ziele) {
    const fr = W.fragen(w(), ich.pid, q, fx), da = W.zieleAus.bind(null, fx), gut = l => { e.ziele = l; nach(); weiter(true); };
    if (fr.some(x => x.liste.length < x.min)) { notiz(tx('{karte}: kein gültiges Ziel.', { karte: wie(q) })); return weg(); }
    const fest = fr.map(x => !x.liste.length ? { i: x.i, wahl: [] } : x.min && x.liste.length === 1 ? { i: x.i, wahl: x.liste } : null);
    const ward = ziele => wardBlatt(ziele, '', 0, zahlt => { if (zahlt) Z.zahle(S, K, zahlt); else if (zahlt === null) e.neutral = 1; schliess(); gut(ziele); });
    if (fest.every(Boolean)) { const z = da(fest); return W.wardSumme(w(), ich.pid, z) ? (nach(), zeige(`${e.id}r`, () => ward(z))) : gut(z); }
    nach(); return zeige(`${e.id}z`, () => waehleZiele(q, fx, fr, e.x, ziele => { if (e.ziele || !stapel().includes(e)) return schliess(); ward(ziele); }, fest));
  }
  if (e.neutral) { notiz(tx('{karte} wurde neutralisiert (Schutzkosten nicht bezahlt).', { karte: wie(q) })); return weg(); }
  if (!spruch && f0?.kopie && e.kopie === undefined) {
    const l = W.kreaturenVon(w(), Object.keys(zustaende())).filter(x => x.c.id && !x.c.zu && (!f0.kopie.ausgegeben || (x.c.marke && x.c.pt ? 0 : K.get(x.c.id)?.mw || 0) <= (e.ausgegeben || 0)));
    if (!l.length) e.kopie = ''; else { e.laeuft = 1; nach(); return zeige(`${e.id}k`, () => zielBlatt(tx('{karte}: welche Kreatur kopieren?', { karte: wie(q) }), '', { liste: l.map(x => ({ pid: x.pid, u: x.c.u })), min: 0, max: 1 }, z => { schliess(); e.kopie = z[0]?.u || ''; nach(); weiter(true); })); }
  }
  if (spruch || !k) {
    if (e.i === undefined) { if (!W.hatZiel(w(), ich.pid, q, fx, e.ziele)) { notiz(tx('{karte}: das Ziel ist nicht mehr gültig.', { karte: wie(q) })); return weg(); } e.i = 0; e.laeuft = 1; }
    for (; e.i < fx.length; e.i++) {
      const f = fx[e.i], n = f.n === 'x' ? e.x || 0 : f.n || 0, frage = (art, blatt) => { nach(); zeige(`${e.id}${art}${e.i}`, blatt); }, wahl = v => { schliess(); e.wahl = v; nach(); weiter(true); };
      if (!W.gilt(w(), ich.pid, f) || (f.darf && e.darf?.[f.darf] === 0)) continue;
      if (f.darf && e.darf?.[f.darf] === undefined) return frage('d', () => jaNein(q, e.text, ja => { schliess(); (e.darf ||= {})[f.darf] = ja ? 1 : 0; nach(); weiter(true); }));
      if (e.wahl === undefined) {
        if (f.t === 'abwurf' && (f.an === 'ich' || f.an === 'jeder' || e.ziele[e.i][0]?.spieler === ich.pid)) { if (S.hand.length <= n) e.wahl = S.hand.map(c => c.u); else return frage('a', () => waehleKarten(tx('{karte}: Karten abwerfen', { karte: esc(wie(q)) }), tx('Wähle {n} zum Abwerfen.', { n: mzk(n) }), n, tx('Abwerfen'), wahl, () => wahl([]))); }
        if (f.t === 'scry' && S.lib.length) return frage('s', () => scryBlatt(q, n, f.gy, wahl));
        if (f.t === 'landsuche') { const l = S.lib.filter(c => W.ist(c, K, 'basic')), je = l.filter((c, i) => l.findIndex(x => x.id === c.id) === i); return frage('l', () => zeigBlatt(`<h2>${esc(wie(q))}</h2><p>${tx('Welches Standardland holst du aus der Bibliothek?')}</p><div class="gitter">${je.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id)}${wieH(c)}</button>`).join('')}</div><div class="reihe"><button data-b="nein">${tx('Keins nehmen')}</button></div>`, { k: b => wahl(b.dataset.u), nein: () => wahl('') })); }
        if (f.t === 'obersteLand' && S.lib[0] && W.ist(S.lib[0], K, 'land')) return frage('o', () => jaNein(q, tx('{karte} liegt oben. Getappt ins Spiel bringen? Sonst kommt die Karte auf die Hand.', { karte: wie(S.lib[0]) }), wahl, S.lib[0].id));
      }
      if (f.t === 'gegen') gegenMein(e.gegner, f.zahlt, q);
      else W.fuehre(w(), ich.pid, q, fx, { ziele: e.ziele, x: e.x, jene: e.jene, zauber: e.zauber, bezahlt: true, nur: e.i, wahl: e.wahl });
      delete e.wahl;
    }
  }
  raus();
  if (spruch) W.ablegen(w(), S, q);
  else if (k) {
    S.extraLand = (S.extraLand || 0) + Z.extraLand(k); W.verrechne(w(), e);
    if (/Aura/.test(k.typ) && !q.an) setTimeout(() => { if (P?.S && !$('#blatt').open && T.wo(P.S, q.u)[0] === 'bf') anlegen(q.u); });
  }
  fertig();
}
/** nacheinander alle Ziele abfragen; fest: schon beantwortete Fragen */
function waehleZiele(q, fx, fr, x, fertig, fest = []) {
  const antw = [], naechste = n => {
    if (n === fr.length) return fertig(W.zieleAus(fx, antw));
    const a = fr[n], f = fx[a.i], los = wahl => { antw[n] = { i: a.i, wahl }; naechste(n + 1); }; if (fest[n]) return los(fest[n].wahl);
    const was = f.t === 'biss' ? a.p ? tx('Welche Kreatur bekommt den Schaden?') : tx('Welche deiner Kreaturen macht den Schaden?') : f.t === 'schaden' ? tx('{n} Schaden: wohin?', { n: f.n === 'x' ? x || 0 : f.n }) : a.max > 1 ? tx('Wähle bis zu {n} Ziele.', { n: a.max }) : a.min ? tx('Wähle ein Ziel.') : tx('Wähle ein Ziel oder keins.');
    zielBlatt(tx('{karte}: Ziel wählen', { karte: wie(q) }), was, a, los, q.id ? kartentext(q.id) : '');
  };
  naechste(0);
}
function zielBlatt(titel, was, a, fertig, unten = '') {
  const S = zustaende(), us = new Set(), viele = a.max > 1, karte = z => z.gy ? S[z.pid].gy.find(c => c.u === z.u) : T.karte(S[z.pid], z.u);
  const knopf = (z, i) => { if (z.spieler) return `<button data-b="w" data-i="${i}" aria-pressed="false" class="spz"><b>${z.spieler === ich.pid ? tx('Du selbst') : esc(werIst(z.spieler))}</b><br>${S[z.spieler].leben} ${tx('Leben')}</button>`; const c = karte(z), w = C.werte(c, K); return `<button data-b="w" data-i="${i}" data-ziel="${esc(z.u)}" aria-pressed="false">${bildVon(c)}${wieH(c)}${w ? ` ${w.st}/${w.wd - (c.dmg || 0)}` : ''}<br><small>${z.pid === ich.pid ? tx('deine') : esc(werIst(z.pid))}</small></button>`; };
  zeigBlatt(`<h2>${esc(titel)}</h2>${was ? `<p>${was}</p>` : ''}<div class="gitter wahlk">${a.liste.map(knopf).join('')}</div><div class="reihe fuss">${viele || !a.min ? `<button class="haupt" data-b="ok">${tx('Kein Ziel')}</button>` : ''}<button data-b="zu">${tx('Zurück zum Tisch')}</button></div>${unten}`, {
    w: b => { const i = +b.dataset.i; if (!viele) return fertig([a.liste[i]]); if (us.has(i)) us.delete(i); else { if (us.size >= a.max) return melde(tx('Höchstens {n}.', { n: a.max })); us.add(i); } b.classList.toggle('an', us.has(i)); b.setAttribute('aria-pressed', us.has(i)); $('#blatt [data-b=ok]').textContent = us.size ? `${tx('Fertig')} (${us.size})` : tx('Kein Ziel'); },
    ok: () => fertig([...us].map(i => a.liste[i])) });
}
/** Schutzkosten (Ward, 702.21): bezahlen oder der Zauber wird neutralisiert. fertig('' = nichts nötig, '{2}' = bezahlen, null = nicht) */
function wardBlatt(ziele, kosten, steuer, fertig, ohne) {
  const k = W.wardSumme(W.welt(welt(), P.S), ich.pid, ziele); if (!k) return fertig('');
  const geht = Z.kannZahlen(P.S, K, kosten + k, steuer, ohne);
  zeigBlatt(`<h2>${tx('Schutzkosten')} ${mana(k)}</h2><p>${tx('Das Ziel ist geschützt. Bezahlst du nicht zusätzlich, wird dein Zauber oder deine Fähigkeit neutralisiert.')}</p><div class="reihe">${geht ? `<button class="haupt" data-b="ja">${tx('Bezahlen')}</button>` : ''}<button data-b="nein">${geht ? tx('Nicht bezahlen') : tx('Nicht genug Mana, trotzdem')}</button><button data-b="zu">${tx('Zurück')}</button></div>`, { ja: () => fertig(k), nein: () => fertig(null) });
}
function jaNein(q, text, fertig, bild = q.id) {
  zeigBlatt(`<h2>${esc(wie(q))}</h2>${bild ? `<div class="gross mittel">${kbild(bild)}</div>` : ''}<p>${esc(satz(q, text) || tx('Möchtest du das tun?'))}</p>${q.id && bild === q.id ? kartentext(q.id) : ''}<div class="reihe fuss"><button class="haupt" data-b="ja">${tx('Ja')}</button><button data-b="nein">${tx('Nein')}</button></div>`, { ja: () => fertig(true), nein: () => fertig(false) });
}
/** Hellsicht und Überwachen: je Karte oben oder weg, Reihenfolge mit dem Pfeil */
function scryBlatt(q, n, gy, fertig) {
  const l = P.S.lib.slice(0, n), weg = new Set(), zeig = () => zeigBlatt(`<h2>${esc(wie(q))}</h2><p>${tx('Die erste Karte liegt danach ganz oben.')}</p>${l.map((c, i) => `<div class="zeile">${kbild(c.id, 'small')}<span class="txt">${wieH(c)}</span>${i ? `<button data-b="hoch" data-i="${i}" aria-label="${tx('nach vorn')}">↑</button>` : ''}<button data-b="um" data-i="${i}" aria-pressed="${weg.has(c.u)}">${weg.has(c.u) ? gy ? tx('Friedhof') : tx('unten') : tx('oben')}</button></div>`).join('')}<div class="reihe fuss"><button class="haupt" data-b="ok">${tx('Fertig')}</button></div>`, {
    hoch: b => { const i = +b.dataset.i; l.splice(i - 1, 0, ...l.splice(i, 1)); zeig(); }, um: b => { const u = l[+b.dataset.i].u; if (!weg.delete(u)) weg.add(u); zeig(); }, ok: () => fertig({ unten: [...weg], oben: l.map(c => c.u) }) });
  zeig();
}
/** was die App nicht versteht, steht hier wörtlich */
function handZettel(e) {
  zeigBlatt(`<h2>${tx('Das musst du selbst ausführen')}</h2><p><b>${esc(wie(e.q))}:</b> ${mana(satz(e.q, e.text))}</p>${e.q.id ? `<div class="gross mittel">${kbild(e.q.id)}</div>` : ''}<p class="klein">${tx('Diesen Teil versteht die App nicht. Alles andere auf der Karte macht sie selbst. Karten am Tisch antippen oder „Mehr …“, danach „Erledigt“.')}</p><div class="reihe fuss"><button class="haupt" data-b="zu">${tx('Am Tisch abhandeln')}</button><button data-b="ok">${tx('Erledigt')}</button><button data-b="mehr">${tx('Mehr …')}</button></div>`, { ok: compWeiter, mehr: handBlatt });
}
/** eigener Gegenzauber: Ziel ist ein Eintrag der Computer */
function gegenMein(id, zahlt, c) {
  const e = id && stapel().find(e => e.id === id), S = e && P.comp.bots[e.pid], z = S && T.karte(S, e.u);
  if (!z) notiz(tx('{karte}: kein gültiges Ziel.', { karte: wie(c) }));
  else if (Z.unkonterbar(K.get(z.id))) notiz(tx('{karte} kann nicht neutralisiert werden.', { karte: C.name(z, K) }));
  else if (zahlt && C.zahle(S, K, `{${zahlt}}`)) notiz(tx('{name} bezahlt {n} Mana, {karte} bleibt auf dem Stapel.', { name: werIst(e.pid), n: zahlt, karte: C.name(z, K) }));
  else neutralisiere(e);
  melde(P.log.at(-1));
}
/** obersten eigenen Zauber, den der Mensch von Hand abgehandelt hat, weglegen */
function spruchFertig() {
  const c = P.S.st.at(-1); if (!c) return; const k = Z.seite(K.get(c.id), c.seite || 0), feld = k && !Z.istSpruch(k), mit = c.mit || {}, g = Z.gegenzauber(k);
  tu(feld ? '' : tx('hat {karte} abgehandelt.', { karte: wie(c) }), S => {
    S.extraLand = (S.extraLand || 0) + Z.extraLand(k); delete c.mit; if (!feld) return W.ablegen(W.welt(welt(), S), S, c);
    const r = T.bewege(S, c.u, 'bf'); Z.kommt(r.karte, K); W.eintritt(W.welt(welt(), S), ich.pid, r.karte);
  });
  if (g && mit.gegen) { gegenMein(mit.gegen, g.zahlt, c); nach(); }
}
function spruchBlatt(c, x) {
  const k = Z.seite(K.get(c.id), c.seite || 0), pflicht = Z.pflichtkosten(k);
  zeigBlatt(`<h2>${tx('Du wirkst {karte}', { karte: esc(c.seite ? D.seitenName(K.get(c.id), 1) : wie(c)) })}${x === undefined ? '' : ` (X = ${x})`}</h2><div class="gross mittel">${kbild(c.id)}</div>${kartentext(c.id)}${pflicht ? `<p class="warn">${tx('Zusatzkosten bitte von Hand zahlen: {text}', { text: esc(pflicht) })}</p>` : ''}<p class="warn">${tx('Das musst du selbst ausführen: {text}', { text: esc(k?.text || '') })}</p><p class="klein">${tx('Karten am Tisch antippen oder „Mehr …“, danach „Erledigt“.')}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Am Tisch abhandeln')}</button><button data-b="ok">${tx('Erledigt')}</button><button data-b="mehr">${tx('Mehr …')}</button></div>`, { ok: fertigEigen, mehr: handBlatt });
}
const fertigEigen = () => { const c = P.S.st.at(-1); schliess(); if (c && vonSelbst(c)) return compWeiter(); spruchFertig(); weiter(true); };
function ergebnis(r, ziel) { const text = tx('{n} Schaden an {wer}.', { n: r.schaden, wer: ziel === ich.pid && !ich.name ? tx('dir') : werIst(ziel) }) + (r.tot.length ? ` ${tx('Gestorben: {karten}.', { karten: r.tot.join(', ') })}` : ''); notiz(text); return text; }
const KAMPFWORTE = { flug: tx('fliegt'), reichweite: tx('Reichweite'), trampel: tx('Trampelschaden'), todes: tx('Todesberührung'), erst: tx('Erstschlag'), doppel: tx('Doppelschlag'), lebens: tx('Lebensverknüpfung'), bedrohlich: tx('bedrohlich'), unzerstoer: tx('unzerstörbar') };
const faehig = w => Object.keys(KAMPFWORTE).filter(k => w[k]).map(k => ` · ${KAMPFWORTE[k]}`).join('');
const kampfKarte = (x, w, i) => `<div class="zeile">${x.id ? kbild(x.id, 'small') : ''}<span class="txt">${i + 1}. ${esc(C.name(x, K))}<small>${w.st}/${w.wd}${faehig(w)}</small></span></div>`;
function blockBlatt() {
  if (P.comp.kampf?.s !== 'blocken' || stapel().length || (strikt() && P.S.st.length)) return compSchritt();
  const { von, ids: angreifer } = P.comp.kampf, schnell = kann(), A = P.comp.bots[von], liste = angreifer.map(u => T.karte(A, u)).filter(Boolean).map(c => ({ c, w: C.werte(c, K) })).filter(x => x.w), meine = C.blocker(P.S, K);
  const wahl = (a, b) => `<label class="wk"><input type="checkbox" data-block="${esc(b.c.u)}" data-gegen="${esc(a.c.u)}">${b.c.marke && !b.c.id ? `<span class="kb"><i>${esc(b.c.name)}</i></span>` : kbild(b.c.id, 'normal', b.c.rueck)}<span class="wn">${esc(C.name(b.c, K))} (${b.w.st}/${b.w.wd})</span></label>`;
  const feld = (a, i) => { const darf = meine.filter(b => C.darfBlocken(a.w, b.w)); return kampfKarte(a.c, a.w, i) + (darf.length ? `<div class="gitter angriff viele">${darf.map(b => wahl(a, b)).join('')}</div>` : meine.length ? `<p class="klein">${tx('Keine deiner Kreaturen kann hier blocken.')}</p>` : ''); };
  zeigBlatt(`<h2>${tx('{name} greift dich an', { name: esc(werIst(von)) })}</h2><p class="klein">${meine.length ? tx('Tippe unter einem Angreifer die Karten an, die ihn blocken sollen.') : tx('Du hast keine ungetappte Kreatur.')}</p><div id="wBlock">${liste.map(feld).join('')}</div><div class="reihe fuss"><button class="haupt" data-b="ok">${schnell ? tx('Blocks festlegen') : tx('Schaden verrechnen')}</button>${schnell ? `<button data-b="zu">${tx('Erst reagieren')}</button>` : ''}</div>`, { ok: () => { if (setze()) { schliess(); nach(); compSchritt(); } } });
  // jede Kreatur blockt nur einen Angreifer: die neue Wahl gilt
  $('#wBlock').onchange = e => { if (e.target.checked) for (const x of $('#wBlock').querySelectorAll('[data-block]')) if (x !== e.target && x.dataset.block === e.target.dataset.block) x.checked = false; };
  function setze() {
      const blocks = {}; for (const s of $('#blatt').querySelectorAll('[data-block]:checked')) (blocks[s.dataset.gegen] ||= []).push(s.dataset.block);
      const nein = Z.warumBlocksNicht(liste, P.S, K, blocks); if (nein) { melde(nein); return false; }
      for (const u of Object.values(blocks).flat()) T.karte(P.S, u).blockt = 1;
      Object.assign(P.comp.kampf, { blocks, s: 'geblockt' }); rueck = []; return true;
  }
}
function angriffBlatt(trotzdem) {
  rechne(); if (P.comp.kampf) return compSchritt();
  const streng = strikt() && trotzdem !== true, alle = W.kreaturenVon(W.welt(welt(), P.S), [ich.pid]), nicht = streng ? alle.map(x => [x, Z.warumNichtAngreifen(x.c, K)]).filter(x => x[1]) : [], frei = () => angriffBlatt(true);
  if (streng) {
    if (Z.phase(P.S) !== 'h1') return ablehne(tx('Angreifen geht einmal pro Zug, zwischen den beiden Hauptphasen.'), frei);
    if (P.S.st.length || stapel().length) return ablehne(tx('Auf dem Stapel liegt noch ein Zauber. Erst abhandeln, dann geht es weiter.'), frei);
    if (!alle.length) return melde(tx('Du hast keine Kreatur, die angreifen kann.'));
    if (nicht.length === alle.length) return ablehne(nicht.map(([x, g]) => `${wie(x.c)} ${g}`).join(' '), frei);
  }
  const meine = streng ? alle.filter(x => !nicht.some(n => n[0] === x)) : C.blocker(P.S, K).filter(x => x.w.st > 0), ziele = Object.keys(P.comp.bots).filter(p => !P.leute[p].aus);
  if (!meine.length) return melde(tx('Du hast keine ungetappte Kreatur mit Stärke.'));
  zeigBlatt(`<h2>${tx('Angreifen')}</h2><p class="klein">${tx('Tippe die Karten an, die angreifen sollen.')}</p><label><span>${tx('Wen?')}</span><select id="wZiel">${ziele.map(p => `<option value="${p}" ${p === gegner ? 'selected' : ''}>${esc(werIst(p))} (${P.comp.bots[p].leben} ${tx('Leben')})</option>`).join('')}</select></label><div class="gitter angriff${meine.length > 4 ? ' viele' : ''}">${meine.map(x => `<label class="wk"><input type="checkbox" data-an="${esc(x.c.u)}" ${streng && x.w.mussAn ? 'checked' : ''}>${x.c.marke && !x.c.id ? `<span class="kb"><i>${esc(x.c.name)}</i></span>` : kbild(x.c.id, 'normal', x.c.rueck)}<span class="wn">${esc(C.name(x.c, K))} (${x.w.st}/${x.w.wd}${x.w.flug ? `, ${tx('fliegt')}` : ''})</span></label>`).join('')}</div>${nicht.map(([x, g]) => `<p class="klein">${esc(wie(x.c))} ${g}</p>`).join('')}<div class="reihe"><button class="haupt" data-b="ok">${tx('Angriff ausführen')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, {
    ok: () => {
      const ids = [...$('#blatt').querySelectorAll('[data-an]:checked')].map(x => x.dataset.an), ziel = $('#wZiel').value, D = P.comp.bots[ziel];
      if (!ids.length) return melde(tx('Wähle mindestens einen Angreifer.'));
      const faul = streng ? meine.find(x => x.w.mussAn && !ids.includes(x.c.u)) : null; if (faul) return melde(tx('{karten} muss angreifen, wenn möglich.', { karten: wie(faul.c) }));
      const liste = ids.map(u => T.karte(P.S, u)), wer = { wen: werIst(ziel), karten: liste.map(x => C.name(x, K)).join(', ') };
      if (strikt()) { Z.setzePhase(P.S, 'kampf'); for (const x of meine) if (ids.includes(x.c.u) && !x.w.wachsam) x.c.tap = 1; }   // 508.1f
      liste.forEach(c => { c.greift = 1; });
      notiz(ich.name ? tx('{name} greift {wen} an: {karten}.', { ...wer, name: ich.name }) : tx('Du greifst {wen} an: {karten}.', wer));
      P.comp.kampf = { von: ich.pid, ziel, ids, s: 'an', start: P.log.at(-1) }; rueck = []; if (strikt()) C.angriffsAusloeser(W.welt(welt(), P.S), ich.pid, ids); schliess(); nach(); compSchritt();
    } });
}
/** Karte eines Computergegners von Hand ändern, z. B. nach deinem Entfernungszauber */
const unterMehr = (html, offen) => !strikt() ? html : `${offen ? '' : `<div class="reihe"><button data-b="mehr">${tx('Mehr …')}</button></div>`}<div id="wMehr" ${offen ? '' : 'hidden'}>${html}</div>`;
const mehrAuf = e => { $('#wMehr').hidden = false; e.remove(); };
function botKarte(pid, u, mehrOffen) {
  const S = P.comp.bots[pid], c = T.karte(S, u); if (!c) return; const [z] = T.wo(S, u), kn = (b, t) => `<button data-b="${b}">${t}</button>`;
  const um = (text, f) => () => { f(); notiz(`${P.leute[pid].name}: ${C.name(c, K)} ${text}.`); schliess(); nach(); };
  zeigBlatt(kopfKarte(c) + unterMehr((z === 'bf' ? zaehler(tx('+1/+1-Marken'), 'plus', c.m.plus) + zaehler(tx('−1/−1-Marken'), 'minus', c.m.minus) : '') + `<div class="reihe">${z === 'gy' ? '' : kn('gy', tx('Friedhof'))}${z === 'ex' ? '' : kn('ex', tx('Exil'))}${kn('hand', tx('Auf die Hand'))}${z === 'bf' ? kn('tap', c.tap ? tx('Enttappen') : tx('Tappen')) : kn('bf', tx('Aufs Spielfeld'))}${c.chef && z !== 'cz' ? kn('cz', tx('Kommandozone')) : ''}</div>`, mehrOffen || P.S.st.length), { mehr: mehrAuf,
    gy: um(tx('auf den Friedhof'), () => { if (z === 'bf' && strikt()) W.stirbt(W.welt(welt(), S), S, c, false, false); else T.bewege(S, u, 'gy'); }), ex: um(tx('ins Exil'), () => T.bewege(S, u, 'ex')), hand: um(tx('auf die Hand'), () => T.bewege(S, u, 'hand')), cz: um(tx('in die Kommandozone'), () => T.bewege(S, u, 'cz')), bf: um(tx('aufs Spielfeld'), () => T.bewege(S, u, 'bf')), tap: um(c.tap ? tx('enttappt') : tx('getappt'), () => { c.tap = c.tap ? 0 : 1; }),
    z: e => { T.marke(S, u, e.dataset.k, +e.dataset.d); nach(); botKarte(pid, u, true); } });
}

// ---- Lobby ----
export const laeuft = () => !!(P?.id && P.S);
export function seite() {
  if (P?.id && P.S) return `<h1>${tx('Spielen')}</h1><div class="feld"><p>${tx('Deine Partie läuft noch.')}</p><div class="reihe"><button class="haupt" data-a="tischAuf">${tx('Zum Spieltisch')}</button><button class="weg" data-a="verlassen">${tx('Partie verlassen')}</button></div></div>`;
  const ds = app.decks().filter(spielbar), d = deck(); if (!d && ds.length) deckId = ds[0].id;
  const deckWahl = ds.length ? `<label><span>${tx('Dein Deck')}</span><select id="spDeck">${ds.map(x => `<option value="${x.id}" ${x.id === deckId ? 'selected' : ''}>${esc(x.name)} (${spielbar(x)})</option>`).join('')}</select></label>` : `<p>${tx('Du hast noch kein Deck. Scanne zuerst eins ein.')}</p><button data-a="geh" data-z="scan">${tx('Deck scannen')}</button>`;
  if (P) {
    const leute = [ich.pid, ...Object.keys(P.leute)], fertig = Object.values(P.leute).some(l => l.da && l.bereit);
    return `<h1>${P.host ? tx('Deine Partie') : tx('Partie beitreten')}</h1><div class="feld">${P.host ? `<p class="klein" style="text-align:center;margin:0">${tx('Code für die anderen')}</p><div class="code">${P.code}</div><div class="reihe"><button class="haupt" data-a="teilen">${tx('Link teilen')}</button></div>` : `<p>Code <b>${P.code}</b></p>`}<p class="klein ${stand === 'fehler' ? 'schlecht' : ''}" style="margin:10px 0 0">${esc(stand === 'offen' ? P.host ? tx('Die Partie ist offen. Lass die App geöffnet.') : tx('Verbunden. Warte, bis die Partie gestartet wird.') : standText || tx('Verbindung wird aufgebaut …'))}</p></div>
    <div class="feld"><h2>${tx('Am Tisch')}</h2>${leute.map(p => `<div class="zeile"><span class="txt">${esc(werIst(p))}${p === ich.pid ? tx(' (du)') : ''}</span><small>${p === ich.pid ? spielbar(deck()) ? tx('bereit') : tx('ohne Deck') : !P.leute[p].da ? tx('getrennt') : P.leute[p].bereit ? tx('bereit') : tx('wählt ein Deck')}</small></div>`).join('')}</div><div class="feld">${deckWahl}${P.host ? `<label><span>${tx('Startleben')}</span><select id="spLeben">${[[20, tx('20, normales Duell')], [40, '40, Commander'], [30, '30']].map(([n, t]) => `<option value="${n}" ${n === P.leben ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<div class="reihe">${P.host ? `<button class="haupt" data-a="los" ${fertig && spielbar(deck()) ? '' : 'disabled'}>${tx('Partie starten')}</button>` : ''}<button class="weg" data-a="verlassen">${tx('Verlassen')}</button></div></div>`;
  }
  return `<h1>${tx('Spielen')}</h1><div class="feld"><label><span>${tx('Dein Name am Tisch')}</span><input id="spName" maxlength="20" autocomplete="nickname" value="${esc(ich.name)}"></label>${deckWahl}</div>
  ${compFeld(ds)}
  <div class="feld"><h2>${tx('Mitspielen')}</h2><label><span>${tx('Code der Partie')}</span><input id="spCode" maxlength="7" autocapitalize="characters" autocomplete="off" value="${einladung()}" placeholder="${tx('z. B. K7M2QX')}"></label><button class="${einladung() ? 'haupt' : ''}" data-a="beitreten" style="width:100%">${tx('Beitreten')}</button></div>
  <div class="feld"><h2>${tx('Selbst eröffnen')}</h2><div class="reihe"><button class="${einladung() ? '' : 'haupt'}" data-a="eroeffnen">${tx('Partie eröffnen')}</button><button data-a="allein" ${ds.length ? '' : 'disabled'}>${tx('Allein ausprobieren')}</button></div><p class="klein" style="margin:10px 0 0">${tx('Zwei bis acht Spieler, jeder am eigenen Handy. Ihr spielt wie am echten Tisch und achtet selbst auf die Regeln.')}</p></div>`;
}
document.addEventListener('change', e => { const t = e.target; if (t.id === 'spDeck') { waehle(t.value); if (!P) app.zeig(); } if (t.id === 'spGegN') { wahl.n = +t.value; app.zeig(); } if (t.dataset?.geg) wahl.decks[+t.dataset.geg] = t.value; if (t.dataset?.stufe) wahl.stufen[+t.dataset.stufe] = +t.value; if (t.id === 'spLeben') { P.leben = +t.value; lage(); sichern(); } if (t.id === 'spName') { ich.name = t.value.trim().slice(0, 20); leg('ich', ich); } });
const neuZeichnen = () => { if (P?.id && P.S && !$('#tisch').hidden) male(); else if (app.sichtbar() && !['spName', 'spCode', 'spDeck', 'spLeben'].includes(document.activeElement?.id)) app.zeig(); };

// ---- Verbindung ----
function neueP(code, host) { P = { code, host, leben: 20, id: null, reihe: [], zug: { nr: 0, i: 0 }, S: null, leute: {}, log: [], deckId, allein: false }; rueck = []; }
function verbinde() {
  netz?.zu(); stand = 'verbindet'; standText = '';
  netz = new Netz(ich.pid, ich.name || tx('Spieler'), P.code, P.host, {
    stand(a, t) { stand = a; standText = t || ''; if (a === 'offen' && P.host === false) { bereit(); zeigMich(); } neuZeichnen(); },
    da(pid, name) { if (!T.istPid(pid)) return; const l = P.leute[pid] ||= { pub: null }; l.name = name; l.da = true; if (P.host) lage(pid); bereit(); zeigMich(); if (P.id) notiz(tx('{name} ist da.', { name })); sichern(); neuZeichnen(); },
    weg(pid) { const l = P.leute[pid]; if (!l) return; l.da = false; if (P.id) notiz(tx('{name} ist getrennt.', { name: l.name })); else delete P.leute[pid]; neuZeichnen(); },
    nachricht,
  });
}
const sende = (m, an) => netz?.sende(m, an) ?? false;
const bereit = () => { if (P && !P.allein) sende({ t: 'bereit', ok: !!spielbar(deck()) }); };
const zeigMich = () => { if (P?.S && !P.allein) sende({ t: 'pub', id: P.id, pub: T.offen(P.S) }); };
const lage = an => { if (P.host) sende({ t: 'lage', id: P.id, leben: P.leben, reihe: P.reihe, zug: P.zug }, an); };
let sammler = null;
/** f ausführen; Rückgabe: alles, was dabei in den Verlauf kam */
function sammle(f) { const alt = sammler, l = sammler = []; try { f(); } finally { sammler = alt; alt?.push(...l); } return l; }
const notiz = t => { sammler?.push(t); P.log.push(t); if (P.log.length > 200) P.log.shift(); };
const sage = t => { notiz(`${ich.name || tx('Du')} ${t}`); if (!P.allein) sende({ t: 'log', text: t }); };
const zugOk = z => z && Number.isInteger(z.nr) && z.nr >= 0 && Number.isInteger(z.i) && z.i >= 0 && z.i < P.reihe.length;

function nachricht(von, m) {
  if (!P || !m || !T.istPid(von)) return; const l = P.leute[von]; if (!l) return; const vomHost = !P.host && von === netz.hostPid;
  if (m.t === 'bereit') l.bereit = !!m.ok;
  else if (m.t === 'lage' && vomHost) {
    P.leben = [20, 30, 40].includes(m.leben) ? m.leben : 20;
    if (m.id && typeof m.id === 'string' && Array.isArray(m.reihe) && m.reihe.every(T.istPid)) {
      if (!m.reihe.includes(ich.pid)) { standText = ''; melde(tx('Die Partie läuft schon. Du bist bei der nächsten dabei.')); }
      else if (P.id !== m.id) beginn(m.id.slice(0, 20), m.reihe.slice(0, 8), m.zug);
      else if (zugOk(m.zug) && m.zug.nr > P.zug.nr) neuerZug(m.zug);
    }
  } else if (m.t === 'pub' && m.id === P.id) { const p = T.sauber(m.pub); if (p) { l.pub = p; nachladen([...p.bf, ...p.gy, ...p.ex, ...p.cz, ...p.st]); } }
  else if (m.t === 'log') notiz(`${l.name} ${String(m.text).slice(0, 200)}`);
  else if (m.t === 'zug' && zugOk(m.zug) && m.zug.nr > P.zug.nr) neuerZug(m.zug);
  else if (m.t === 'gib' && P.S) { const c = T.sauberKarte(m.karte); if (c && !T.karte(P.S, c.u)) { P.S.bf.push(c); rueck = []; nachladen([c]); melde(tx('{name} gibt dir {karte}.', { name: l.name, karte: wie(c) })); zeigMich(); } }
  else if (m.t === 'zurueck' && P.S) { const c = T.sauberKarte(m.karte); if (c && c.own === ich.pid && ['gy', 'ex', 'hand', 'lib', 'cz'].includes(m.zone) && !T.karte(P.S, c.u)) { const n = { u: c.u, id: c.id, foil: c.foil, own: c.own, ...(c.chef ? { chef: 1 } : {}) }; if (m.zone === 'lib' && !m.unten) P.S.lib.unshift(n); else P.S[m.zone].push(n); rueck = []; zeigMich(); } }
  else if (m.t === 'zeig' && Array.isArray(m.ids)) { const ids = m.ids.filter(i => typeof i === 'string' && SF.UUID.test(i)).slice(0, 120); nachladen(ids.map(id => ({ id }))); zeigtBlatt(l.name, ids); }
  sichern(); neuZeichnen();
}
let laden = Promise.resolve(); const versucht = new Set();
function nachladen(l) { const ids = l.map(c => c.id).filter(i => i && !K.has(i) && !versucht.has(i)); if (!ids.length) return; ids.forEach(i => versucht.add(i)); laden = laden.then(() => SF.sorgeFuer(ids)).then(neuZeichnen).catch(() => { ids.forEach(i => versucht.delete(i)); }); }

// ---- Ablauf ----
function beginn(id, reihe, zug) {
  const d = deck(); if (!spielbar(d)) { melde(tx('Wähle zuerst ein Deck.')); return; }
  Object.assign(P, { id, reihe, zug: { nr: 0, i: 0 }, log: [], deckId }); if (zugOk(zug)) P.zug = { nr: zug.nr, i: zug.i }; for (const l of Object.values(P.leute)) l.pub = null;
  P.S = T.neu(ich.pid, d.karten, P.leben); Z.neuerZug(P.S); rueck = []; gegner = null; notiz(reihe.length > 1 ? reihe[0] === ich.pid && !ich.name ? tx('Du beginnst.') : tx('{name} beginnt.', { name: werIst(reihe[0]) }) : tx('Probepartie gestartet.'));
  if (reihe[P.zug.i] === ich.pid && P.zug.nr === 0 && reihe.length > 2) T.zieh(P.S); sichern(); zeigMich(); zeigTisch();
  starthandBlatt();
  effekt('start');
}
// Kartengitter zum Antippen: Karte groß mit Text, danach zurück zum vorherigen Blatt
const gitterGross = ids => `<div class="gitter starthand">${ids.map((i, n) => `<button data-b="gross" data-i="${n}">${kbild(i)}</button>`).join('')}</div>`;
function grossAuf(id, zurueck) { zeigBlatt(`<div class="gross">${kbild(id)}</div><h2>${kname(K.get(id), tx('Karte'))}</h2>${kartentext(id)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Zurück')}</button></div>`, {}, () => { if (P?.S) zurueck(); }); }
function starthandBlatt() {
  const ids = P.S.hand.map(c => c.id);
  zeigBlatt(`<h2>${tx('Deine Starthand')}</h2>${gitterGross(ids)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Behalten')}</button><button data-b="mull">Mulligan</button></div>`, { mull: mulligan, gross: e => grossAuf(ids[+e.dataset.i], starthandBlatt) });
}
function mulligan() { tu(tx('nimmt einen Mulligan.'), T.mulligan); mulliganBlatt(); }
function mulliganBlatt() {
  const ids = P.S.hand.map(c => c.id), streng = strikt(), n = streng ? Z.nachUnten(P.S.mull, P.reihe.length) : P.S.mull;
  zeigBlatt(`<h2>Mulligan ${P.S.mull}</h2>${gitterGross(ids)}<p class="klein">${!streng ? tx('Wenn du behältst, legst du {n} unter die Bibliothek: Karte in der Hand antippen, dann „Unter die Bibliothek“.', { n: mzk(n) }) : n ? tx('Wenn du behältst, legst du {n} unter die Bibliothek.', { n: mzk(n) }) : tx('Ab drei Spielern kostet der erste Mulligan keine Karte.')}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Behalten')}</button><button data-b="mull">${tx('Noch ein Mulligan')}</button></div>`, { mull: mulligan, gross: e => grossAuf(ids[+e.dataset.i], mulliganBlatt) }, () => nachUnten());
}
/** nach Mulligans: Karten unter die Bibliothek legen (103.5) */
function nachUnten() {
  const n = strikt() && P.S?.mull && !P.S.behalten ? Z.nachUnten(P.S.mull, P.reihe.length) : 0; if (!n || $('#blatt').open) return;
  const fertig = us => { P.S.behalten = 1; schliess(); tu(us.length ? tx('legt {n} unter die Bibliothek.', { n: mzk(us.length) }) : '', S => us.forEach(u => T.bewege(S, u, 'lib', true))); rueck = []; };
  waehleKarten(tx('Karten unter die Bibliothek'), tx('Wähle {n} für unter die Bibliothek.', { n: mzk(n) }), n, tx('Unter die Bibliothek'), fertig, () => fertig([]), nachUnten);
}
function zeigtBlatt(name, ids) {
  zeigBlatt(`<h2>${tx('{name} zeigt dir', { name: esc(name) })}</h2>${gitterGross(ids)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Gesehen')}</button></div>`, { gross: e => grossAuf(ids[+e.dataset.i], () => zeigtBlatt(name, ids)) });
}
function neuerZug(z) { P.zug = { nr: z.nr, i: z.i }; if (P.comp && P.S) P.S.vorrat = []; const p = P.reihe[z.i]; notiz(p === ich.pid && !ich.name ? tx('Du bist am Zug.') : tx('{name} ist am Zug.', { name: werIst(p) })); if (p === ich.pid && P.S) {
  if (P.comp) { P.S.bf.forEach(c => { if (!c.eff?.schlaeft) c.tap = 0; }); Z.neuerZug(P.S); P.S.runde = (P.S.runde || 0) + 1; } else T.enttappe(P.S);
  if (strikt()) for (const c of [...P.S.bf]) W.ausloese(W.welt(welt(), P.S), ich.pid, c, 'versorgung');
  if (P.comp && stapel().length) P.comp.ziehen = 1; else zugZiehen();   // erst die Auslöser des Versorgungssegments
} sichern(); }
function zugZiehen() { if (!T.zieh(P.S) && P.comp) P.S.leer = 1; rueck = []; zeigMich(); melde(tx('Du bist dran: enttappt und eine Karte gezogen.')); navigator.vibrate?.(60); }
/** eigene Aktion: merken, ausführen, allen zeigen */
function tu(text, f) { rueck.push(JSON.stringify({ S: P.S, comp: P.comp })); if (rueck.length > 30) rueck.shift(); const r = f(P.S); if (text) sage(text); rechne(); if (P.comp) { pub(); weiter(); } zeigMich(); stand2(); sichern(); male(); if (strikt()) setTimeout(() => P?.S && legendeBlatt()); return r; }
const wie = c => c.zu ? tx('eine verdeckte Karte') : c.name || D.nameDe(c.id) || K.get(c.id)?.name || tx('eine Karte'), OFFEN = ['bf', 'st', 'gy', 'ex', 'cz'];
/** dasselbe als HTML, wird ausgetauscht, sobald der deutsche Name da ist */
const wieH = c => c.zu || c.name || !K.has(c.id) ? esc(wie(c)) : kname(K.get(c.id));
/** Textzeile einer Karte auf Deutsch, wenn sie eindeutig zuzuordnen ist, sonst wie sie ist */
const satz = (c, t) => D.zeileDe(K.get(c.id), t) || t;
const WOHIN = { bf: tx('aufs Spielfeld'), st: tx('auf den Stapel'), hand: tx('auf die Hand'), gy: tx('auf den Friedhof'), ex: tx('ins Exil'), cz: tx('in die Kommandozone'), lib: tx('auf die Bibliothek') };
/** o: { vorher(S), danach(S, karte), text, k: gespielte Kartenseite } */
function schieb(u, zone, unten, o = {}) {
  const c = T.karte(P.S, u), [von] = T.wo(P.S, u); if (!c) return; const fremd = c.own !== ich.pid && !c.marke && zone !== 'bf' && zone !== 'st';
  if (fremd && !P.leute[c.own]?.da) return melde(tx('{name} ist gerade getrennt. Die Karte gehört dorthin zurück.', { name: werIst(c.own) }));
  const nm = OFFEN.includes(von) || OFFEN.includes(zone) ? wie(c) : tx('eine Karte'), ziel = zone === 'lib' && unten ? tx('unter die Bibliothek') : WOHIN[zone];
  if (zone === 'bf' || zone === 'st') delete c.zu;
  const r = tu(o.text || tx('legt {karte} {ziel}.', { karte: nm, ziel }), S => { o.vorher?.(S); if (von === 'cz' && (zone === 'bf' || zone === 'st') && c.chef) S.steuer++; const tot = strikt() && von === 'bf' && zone === 'gy' && C.werte(c, K), r = T.bewege(S, u, zone, unten); if (o.danach) o.danach(S, r.karte); else if (zone === 'bf' && von !== 'bf') frisch(r.karte); else if (tot) W.gestorben(W.welt(welt(), S), ich.pid, c); return r; });
  if (P.comp && (von === 'hand' || von === 'cz' || (o.k && von !== 'bf')) && (zone === 'st' || zone === 'bf')) gegenzauber(u, o.k);
  if (r?.fremd && P.comp) { P.comp.bots[r.fremd]?.[zone].push(r.karte); rueck = []; nach(); }
  else if (r?.fremd) { sende({ t: 'zurueck', karte: { ...r.karte, tap: 0, m: {} }, zone, unten: !!unten }, r.fremd); rueck = []; }
}

// ---- Tisch zeichnen ----
function zeigTisch() { $('#tisch').hidden = false; if (P.comp) { pub(); weiter(); } male(); wach(); if (P.S.mull) nachUnten(); }
export const tischZu = () => { $('#tisch').hidden = true; wach(); };
const typ = c => { if (c.zu) return 'k'; const t = SF.vorn(K.get(c.id)?.typ || ''); return /Creature/.test(t) || (c.marke && !c.id && c.pt) ? 'k' : /Land/.test(t) ? 'l' : 'a'; };
const FARBE = { W: '#b9a863', U: '#3b7cab', B: '#5b4c63', R: '#b04a33', G: '#3d7a4f' };
const aktuell = c => { const w = (c.eff || c.bis || c.dmg) && C.werte(c, K); return w ? `<b class="p">${w.st}/${w.wd - (c.dmg || 0)}</b>` : ''; };
const zeichne = c => `<div class="k ${c.tap ? 't' : ''} ${c.zu ? 'zu' : ''} ${c.foil ? 'foil' : ''}" data-u="${esc(c.u)}" role="button" aria-label="${esc(wie(c))}${c.tap ? `, ${tx('getappt')}` : ''}">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}${c.exil ? `<span class="mk"><b>${tx('Exil')}</b></span>` : ''}${aktuell(c) || (c.m && (Object.keys(c.m).length || c.notiz)) ? `<span class="mk">${aktuell(c)}${c.m?.plus ? `<b class="p">+${c.m.plus}/+${c.m.plus}</b>` : ''}${c.m?.minus ? `<b class="m">−${c.m.minus}/−${c.m.minus}</b>` : ''}${c.m?.treue ? `<b>♦${c.m.treue}</b>` : ''}${c.m?.marke ? `<b>${c.m.marke}</b>` : ''}${c.notiz ? '<b>✎</b>' : ''}</span>` : ''}</div>`;
const brett = (bf, oben) => { const r = { k: '', a: '', l: '' }; for (const c of bf) r[typ(c)] += zeichne(c); const z = ['k', 'a', 'l'].map(t => `<div class="r" data-r="${oben ? 'o' : 'u'}${t}">${r[t]}</div>`); return (oben ? z.reverse() : z).join(''); };
/** Effekte bei großem Schaden und wenn ein Computergegner ausscheidet */
let gesehen = {};
function wirkung() {
  const leben = P.S.leben, aus = Object.keys(P.comp?.bots || {}).filter(p => P.leute[p]?.aus).length;
  if (gesehen.id === P.id && !P.comp?.ende) { if (aus > gesehen.aus) effekt('aus'); else if (gesehen.leben - leben >= 5) effekt('schaden'); }
  gesehen = { id: P.id, leben, aus };
}
function male() {
  if (druecken) { spaeter = true; return; } const el = $('#tisch'); if (!P?.S || el.hidden) return; wirkung(); const S = P.S, dran = P.reihe[P.zug.i], rest = P.reihe.filter(p => p !== ich.pid);
  if (!rest.includes(gegner)) gegner = rest[0] || null; const g = gegner && P.leute[gegner], roll = new Map([...el.querySelectorAll('[data-r]')].map(x => [x.dataset.r, x.scrollLeft]));
  const streng = strikt(), auf = [...S.st, ...rest.flatMap(p => P.leute[p]?.pub?.st || [])], mein = dran === ich.pid, fortDran = !mein && !P.leute[dran]?.da;
  el.innerHTML = `<div class="kopf ${rest.length > 3 ? 'viele' : ''}" data-r="kopf"><button data-a="spMenue" aria-label="${tx('Menü')}">☰</button>${rest.map(p => { const l = P.leute[p] || {}, q = l.pub; return `<button class="sp ${p === gegner ? 'an' : ''} ${p === dran ? 'dran' : ''} ${l.da && !l.aus ? '' : 'aus'}" data-a="${p === gegner ? 'gegInfo' : 'gegWahl'}" data-p="${p}"><span><span class="leb">${q?.leben ?? '–'}</span> <span class="nm">${esc(l.name || '?')}</span></span><small>${q ? `${tx('Hand')} ${q.hand} · ${tx('Bib')} ${q.lib} · ${tx('Fried')} ${q.gy.length}${q.gift ? ` · ${tx('Gift')} ${q.gift}` : ''}` : tx('noch nicht da')}${l.da ? '' : ` · ${tx('getrennt')}`}${l.aus ? ` · ${tx('ausgeschieden')}` : ''}</small></button>`; }).join('') || `<span class="klein">${tx('Probepartie')}</span>`}</div>
  <div class="brett geg">${g?.pub?.bf.length ? brett(g.pub.bf, true) : `<p class="hin">${g ? tx('{name} hat noch nichts auf dem Spielfeld.', { name: esc(g.name) }) : tx('Hier liegt sonst das Feld deines Gegners.')}</p>`}</div>
  <div class="mitte">${streng && !P.comp.ende ? phasenZeile(mein) : ''}${auf.length ? `<div class="stapel">${auf.map(zeichne).join('')}</div>` : ''}<button class="was" data-a="verlauf">${esc(P.log.at(-1) || '')}</button>${stand !== 'offen' && !P.allein ? `<small class="schlecht">${tx('getrennt')}</small>` : ''}${P.comp?.ende ? `<button class="haupt" data-a="compNeu">${tx('Neue Partie')}</button>` : P.comp && obenMein() ? `<button class="haupt" data-a="spruchFertig">${vonSelbst(S.st.at(-1)) ? tx('Verrechnen') : tx('Erledigt')}</button>` : P.comp && stapel().length ? `<button class="haupt" data-a="compWeiter">${meins(oberster()) && oberster().art !== 'hand' ? tx('Weiter') : oberster().art === 'hand' || (oberster().frei && oberster().hand) ? tx('Erledigt') : tx('Verrechnen')}</button>` : P.comp?.kampf?.s === 'blocken' && P.comp.kampf.ziel === ich.pid ? `<button class="haupt" data-a="compBlock">${tx('Blocken')}</button>` : P.comp?.halt && !P.comp.halt.frei ? `<button class="haupt" data-a="compWeiter">${P.comp.halt.art === 'geblockt' ? tx('Schaden verrechnen') : tx('Weiter')}</button>` : P.comp?.kampf ? '' : `${P.comp && mein && (!streng || Z.phase(S) === 'h1') ? `<button data-a="angreifen">${tx('Angreifen')}</button>` : ''}<button class="${mein ? 'haupt' : ''}" data-a="zugEnde" ${mein || fortDran ? '' : 'disabled'}>${mein ? tx('Zug beenden') : fortDran ? tx('Überspringen') : tx('{name} ist dran', { name: esc(werIst(dran)) })}</button>`}</div>
  <div class="brett">${S.bf.length ? brett(S.bf) : `<p class="hin">${tx('Dein Spielfeld. Tippe unten auf eine Karte, um sie auszuspielen.')}</p>`}</div>
  <div class="status" data-r="status"><button class="leb" data-a="leben"><span>${S.leben}</span><small>${tx('Leben')}</small></button>${streng ? `<button data-a="handwerk"><span>${S.lib.length}</span><small>${tx('Biblio.')}</small></button>` : `<button data-a="ziehen"><span>${S.lib.length}</span><small>${tx('Ziehen')}</small></button><button data-a="bib" aria-label="${tx('Bibliothek')}"><span>⋯</span><small>${tx('Biblio.')}</small></button>`}<button data-a="zoneAuf" data-z="gy"><span>${S.gy.length}</span><small>${tx('Friedhof')}</small></button><button data-a="zoneAuf" data-z="ex"><span>${S.ex.length}</span><small>${tx('Exil')}</small></button>${S.cz.length || S.steuer ? `<button data-a="zoneAuf" data-z="cz"><span>${S.cz.length}</span><small>${tx('Komm.')}</small></button>` : ''}${streng ? `<button data-a="handwerk"><span>⋯</span><small>${tx('Mehr …')}</small></button>` : `<button data-a="steine"><span>＋</span><small>${tx('Token')}</small></button>`}</div>
  <div class="hand" data-r="hand">${S.hand.map(zeichne).join('') + (streng ? Z.ausExil(S).map(c => zeichne({ ...c, tap: 0, exil: 1 })).join('') : '') || `<p class="klein" style="margin:auto">${tx('Keine Karten auf der Hand')}</p>`}</div>`;
  el.querySelectorAll('[data-r]').forEach(x => { x.scrollLeft = roll.get(x.dataset.r) || 0; });
}
/** wer dran ist, welche Phase läuft, Mana im Vorrat und gespielte Länder */
function phasenZeile(mein) {
  const S = P.S, p = mein ? Z.phase(S) : { faehig: 'h2', schluss: 'ende', ende: 'ende' }[P.comp.phase] || 'h1', jetzig = P.comp.kampf ? 'kampf' : p, v = S.vorrat || [], arten = [...new Set(v.map(e => e.f))];
  return `<div class="phasen">${mein ? '' : `<b>${esc(werIst(dran()))}</b>`}${Object.entries(Z.PHASEN).map(([k, t]) => `<span class="${k === jetzig ? 'jetzt' : ''}" ${k === jetzig ? 'aria-current="step"' : ''}>${t}</span>`).join('')}${v.length ? `<em>${tx('Mana frei')}: ${arten.map(f => `${v.filter(e => e.f === f).length}×<b class="ma ma-${f.length === 1 ? f : 'x'}">${f.length === 5 ? '★' : f || '◇'}</b>`).join(' ')}</em>` : mein ? `<em>${tx('Land {n}/{m}', { n: S.laender || 0, m: Z.landGrenze(S, K) })}</em>` : ''}</div>`;
}
/** streng: nur Manaquellen lassen sich antippen, alles andere öffnet die Karte */
function antippen(u) {
  const c = T.karte(P.S, u); if (!c) return;
  const gibt = Z.gibtMana(c, K, P.S), los = () => tu(tx('tappt {karte} für Mana.', { karte: wie(c) }), S => Z.tappe(S, K, c));
  if (c.tap && gibt && Z.zuruecktappen(structuredClone(P.S), K, structuredClone(c))) return tu(tx('enttappt {karte}.', { karte: wie(c) }), S => Z.zuruecktappen(S, K, c));
  if (c.tap || !gibt) return setTimeout(() => karteAuf(u));
  const g = Z.warumNichtTappen(c, K); if (g) return setTimeout(() => ablehne(`${wie(c)} ${g}`, () => { schliess(); los(); }));
  los();
}
// kurz tippen: tappen oder Karte öffnen, lange drücken: alle Aktionen
{
  const el = $('#tisch'), frei = () => { clearTimeout(druecken?.t); druecken = null; if (spaeter) { spaeter = false; male(); } };
  el.addEventListener('pointerdown', e => { const k = e.target.closest('.k'); if (!k || druecken) return; const d = druecken = { u: k.dataset.u, x: e.clientX, y: e.clientY }; d.t = setTimeout(() => { if (druecken !== d) return; frei(); navigator.vibrate?.(25); karteAuf(d.u); }, 430); });
  el.addEventListener('pointermove', e => { if (druecken && Math.hypot(e.clientX - druecken.x, e.clientY - druecken.y) > 10) frei(); });
  el.addEventListener('pointerup', () => { const d = druecken; if (!d) return; frei(); const [z] = T.wo(P.S, d.u); if (z === 'bf' && strikt()) antippen(d.u); else if (z === 'bf') { const c = T.karte(P.S, d.u), gibt = Z.gibtMana(c, K, P.S); tu(c.tap ? tx('enttappt {karte}.', { karte: wie(c) }) : tx('tappt {karte}.', { karte: wie(c) }), S => { if (!c.tap && gibt) Z.tappe(S, K, c); else { S.vorrat = (S.vorrat || []).filter(e => e.u !== c.u); c.tap = c.tap ? 0 : 1; } }); } else setTimeout(() => karteAuf(d.u)); });
  el.addEventListener('pointercancel', frei); el.addEventListener('contextmenu', e => e.preventDefault());
}
/** Schlüsselwörter, die die Kreatur gerade hat, auch geliehene */
const kannJetzt = c => { const w = P?.comp && c.m && !c.zu && C.werte(c, K), l = w ? [...w.kw].map(x => W.KW[x]).filter(Boolean) : []; return l.length ? `<p class="klein">${tx('Hat gerade')}: ${l.join(', ')}</p>` : ''; };
/** Text einer eigenen Karte, den die App nicht ausführt */
function selbstZuTun(c) {
  const k = Z.seite(K.get(c.id), c.seite || c.rueck ? 1 : 0) || K.get(c.id); if (!k || c.zu) return ''; const f = W.faehigkeiten(c, K);
  const l = Z.istSpruch(k) ? f.offen : [...Z.vonHand(f, k), ...Z.faehigkeiten(k).filter(a => !a.fx && !a.gibt).map(a => a.text)];
  return l.length ? `<p class="warn">${tx('Das musst du selbst ausführen: {text}', { text: mana(l.map(t => satz(c, t)).join(' ')) })}</p>` : '';
}
const kopfKarte = (c, knoepfe = '') => { const k = K.get(c.id); return `<div class="gross">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}</div>${knoepfe}<h2>${wieH(c)}</h2>${k && !c.zu ? `<p class="klein">${mana(k.kosten)} ${esc(k.pt)}${c.eff || c.bis || c.dmg ? ` → ${esc(aktuell(c).replace(/<[^>]*>/g, ''))}` : ''}</p>` : ''}${kannJetzt(c)}${c.zu ? '' : kartentext(c.id)}${c.notiz ? `<p>${tx('Notiz')}: ${esc(c.notiz)}</p>` : ''}`; };
const zaehler = (n, a, w) => `<div class="zaehl"><span>${n}</span><button data-b="z" data-k="${a}" data-d="-1" aria-label="${n}: ${tx('weniger')}">−</button><b>${w || 0}</b><button data-b="z" data-k="${a}" data-d="1" aria-label="${n}: ${tx('mehr')}">+</button></div>`;
function karteAuf(u, zurueck, mehrOffen) {
  if (!$('#blatt').open) $('#blatt').dataset.ab = Date.now() + 400;   // nur beim Öffnen, sonst gehen schnelle Tipper verloren
  const c = T.karte(P.S, u), [z] = T.wo(P.S, u);
  if (!c && P.comp) { const p = Object.keys(P.comp.bots).find(p => T.karte(P.comp.bots[p], u)); if (p) botKarte(p, u); return; }
  if (!c) { const f = Object.values(P.leute).flatMap(l => l.pub ? OFFEN.flatMap(q => l.pub[q]) : []).find(x => x.u === u); if (f) zeigBlatt(kopfKarte(f)); return; }
  const k = K.get(c.id), zauber = k && /^(Instant|Sorcery)|(Instant|Sorcery)$/.test(SF.vorn(k.typ).split(' — ')[0]), feld = z === 'bf', kn = (b, t, kl = '') => `<button data-b="${b}" class="${kl}">${t}</button>`;
  const nach = (q, unten) => () => { schliess(); schieb(u, q, unten); zurueck?.(); };
  const wahl = []; if (z !== 'bf') { const aus = z === 'hand' || z === 'cz', sp = (ziel, t) => `<button data-b="spiel" data-z="${ziel}" class="haupt">${t}</button>`;
    if (zauber) wahl.push(aus ? sp('st', tx('Ausspielen (Stapel)')) : kn('st', tx('Ausspielen (Stapel)'), 'haupt'), kn('bf', tx('Aufs Spielfeld'))); else wahl.push(aus ? sp('bf', tx('Ausspielen')) : kn('bf', tx('Aufs Spielfeld'), 'haupt')); if (z === 'hand') wahl.push(kn('zu', tx('Verdeckt ausspielen'))); }
  if (z !== 'gy') wahl.push(kn('gy', z === 'st' ? tx('Erledigt, auf den Friedhof') : z === 'hand' ? tx('Abwerfen') : tx('Friedhof'), z === 'st' ? 'haupt' : '')); if (z !== 'hand') wahl.push(kn('hand', tx('Auf die Hand'))); if (z !== 'ex') wahl.push(kn('ex', tx('Exil'))); const mz1 = z === 'hand' && P.S.mull && P.S.hand.length > 7 - P.S.mull, bibKn = kn('oben', tx('Auf die Bibliothek')) + kn('unten', tx('Unter die Bibliothek'));
  if (mz1 || z === 'lib') wahl.push(bibKn); else wahl.push(kn('mehr', tx('Mehr …'))); if (c.chef && z !== 'cz') wahl.push(kn('cz', tx('Kommandozone')));
  if (feld) { wahl.push(kn('kopie', tx('Kopie als Spielstein')), kn('notiz', tx('Notiz'))); if (k?.rueck) wahl.push(kn('dreh', tx('Umdrehen'))); if (c.zu) wahl.push(kn('auf', tx('Aufdecken'), 'haupt')); if (!P.comp) for (const p of andere()) if (P.leute[p].da) wahl.push(`<button data-b="geben" data-p="${p}">${tx('An {name} geben', { name: esc(P.leute[p].name) })}</button>`); }
  if (z === 'hand' && andere().length && !P.comp) wahl.push(kn('zeig', tx('Den anderen zeigen')));
  if (feld && P.comp && /Aura|Equipment/.test(k?.typ)) wahl.unshift(kn('an', tx('Anlegen an …'), 'haupt'));
  const streng = strikt(), akt = streng && feld && !c.zu ? eigeneFaehigkeiten(c, k) : []; let haupt = '';
  if (streng) {
    const sp = (ziel, t, mehr = '') => `<button data-b="spiel" data-z="${ziel}" ${mehr} class="haupt">${t}</button>`, b = Z.andereSeite(k), aus = z === 'hand' || z === 'cz' || (z === 'ex' && Z.ausExil(P.S).includes(c)), ar = feld && Z.ausruesten(k);
    if (aus) haupt += sp(zauber ? 'st' : 'bf', tx('Ausspielen')) + (b ? sp(Z.istSpruch(b) ? 'st' : 'bf', tx('{karte} ausspielen', { karte: esc(D.seitenName(k, 1)) }), 'data-seite="1"') : '');
    if (z === 'hand' && Z.umwandeln(k)) haupt += kn('cyc', `${tx('Umwandeln')} ${mana(Z.umwandeln(k))}`);
    if (z === 'gy' && Z.rueckblende(k)) haupt += sp('st', `${tx('Rückblende')} ${mana(Z.rueckblende(k))}`, 'data-statt="1"');
    if (z === 'st') haupt += kn('erl', tx('Erledigt'), 'haupt');
    if (feld && c.zu) haupt += kn('auf', tx('Aufdecken'), 'haupt');
    if (feld && /Aura/.test(k?.typ) && !c.an) haupt += kn('an', tx('Anlegen an …'), 'haupt');
    if (ar) haupt += kn('ausr', `${tx('Ausrüsten')} ${mana(ar.mana)}`, 'haupt');
    haupt += akt.map((a, i) => `<button data-b="akt" data-i="${i}" class="faeh">${mana(satz(c, a.text))}</button>`).join('');
    for (let i = wahl.length; i--;) if (/data-b="(spiel|mehr)"/.test(wahl[i])) wahl.splice(i, 1);
    if (!mz1 && z !== 'lib') wahl.push(bibKn); if (feld) wahl.push(kn('tap', c.tap ? tx('Enttappen') : tx('Tappen'))); if (aus && !zauber) wahl.push(kn('bf', tx('Aufs Spielfeld'))); if (z === 'ex' || z === 'gy') wahl.push(`<button data-b="spiel" data-z="${zauber ? 'st' : 'bf'}">${tx('Ausspielen und bezahlen')}</button>`);
    for (const i in wahl) wahl[i] = wahl[i].replace(' class="haupt"', ' class=""');
    if (haupt) haupt = `<div class="reihe">${haupt}</div>`;
  }
  zeigBlatt(kopfKarte({ ...c, zu: 0 }, haupt) + (streng ? selbstZuTun(c) : '') + unterMehr((feld ? zaehler(tx('+1/+1-Marken'), 'plus', c.m.plus) + zaehler(tx('−1/−1-Marken'), 'minus', c.m.minus) + (/Planeswalker/.test(k?.typ) ? zaehler(tx('Loyalität'), 'treue', c.m.treue) : '') + zaehler(tx('Andere Marken'), 'marke', c.m.marke) : '') + `<div class="reihe">${wahl.join('')}</div>`, mehrOffen), {
    mehr: streng ? mehrAuf : e => { e.outerHTML = bibKn; },
    spiel: e => spielen(u, e.dataset.z, zurueck, { seite: +e.dataset.seite || 0, ...(e.dataset.statt ? { statt: Z.rueckblende(k) } : {}) }),
    akt: e => nutze(u, akt[+e.dataset.i]), ausr: () => anlegen(u, Z.ausruesten(k)), cyc: () => umwandeln(u), erl: () => { schliess(); if (P.S.st.at(-1)?.u === u) fertigEigen(); else schieb(u, 'gy'); zurueck?.(); },
    tap: () => { schliess(); tu(c.tap ? tx('enttappt {karte}.', { karte: wie(c) }) : tx('tappt {karte}.', { karte: wie(c) }), S => { if (!c.tap && Z.gibtMana(c, K, S)) Z.tappe(S, K, c); else { S.vorrat = (S.vorrat || []).filter(e => e.u !== u); c.tap = c.tap ? 0 : 1; } }); },
    bf: nach('bf'), st: nach('st'), gy: nach('gy'), ex: nach('ex'), hand: nach('hand'), cz: nach('cz'), oben: nach('lib'), unten: nach('lib', true),
    zu: () => { schliess(); tu(tx('spielt eine Karte verdeckt aus.'), S => { T.bewege(S, u, 'bf').karte.zu = 1; }); }, auf: () => { schliess(); delete c.zu; tu(tx('deckt {karte} auf.', { karte: wie(c) }), () => {}); },
    z: e => { const a = e.dataset.k, d = +e.dataset.d; tu(`${wie(c)}: ${{ plus: tx('+1/+1-Marke'), minus: tx('−1/−1-Marke'), treue: tx('Loyalität'), marke: tx('Marke') }[a]} ${d > 0 ? tx('dazu') : tx('weg')}.`, S => T.marke(S, u, a, d)); karteAuf(u, zurueck, true); },
    kopie: () => { schliess(); tu(tx('kopiert {karte}.', { karte: wie(c) }), S => { const n = T.spielstein(S, c); if (c.rueck) n.rueck = 1; frisch(n); }); }, dreh: () => { schliess(); tu(tx('dreht {karte} um.', { karte: wie(c) }), () => { c.rueck = c.rueck ? 0 : 1; }); },
    notiz: () => zeigBlatt(`<h2>${tx('Notiz zu {karte}', { karte: esc(wie(c)) })}</h2><label><span>${tx('Alle sehen sie, zum Beispiel „liegt an Serra Angel“')}</span><input id="wNotiz" maxlength="60" value="${esc(c.notiz || '')}"></label><div class="reihe"><button class="haupt" data-b="ok">${tx('Speichern')}</button></div>`, { ok: () => { const t = $('#wNotiz').value.trim(); schliess(); tu(t ? tx('notiert bei {karte}: {text}', { karte: wie(c), text: t }) : '', () => { if (t) c.notiz = t; else delete c.notiz; }); } }),
    geben: e => { const p = e.dataset.p; schliess(); if (!sende({ t: 'gib', karte: c }, p)) return melde(tx('Gerade keine Verbindung.')); tu(tx('gibt {karte} an {name}.', { karte: wie(c), name: werIst(p) }), S => T.gib(S, u)); rueck = []; },
    an: () => anlegen(u),
    zeig: () => { schliess(); sende({ t: 'zeig', ids: [c.id] }); sage(tx('zeigt {karte}.', { karte: wie(c) })); male(); },
  });
}
/**
 * Ausspielen: Zeitpunkt prüfen (nur streng), X und Zusatzkosten abfragen, Mana bezahlen.
 * Schon angetipptes Mana zählt zuerst. o: { seite: Kartenseite, statt: Alternativkosten }
 */
function spielen(u, ziel, zurueck, o = {}) {
  const c = T.karte(P.S, u), k = Z.seite(K.get(c.id), o.seite || 0), streng = strikt(), land = k && Z.istLand(k), kosten = o.statt || k?.kosten || '', nm = o.seite ? D.seitenName(K.get(c.id), o.seite) : wie(c);
  const fertig = (w, zahlt) => {
    schliess(); gezeigt.delete(u); const p = Z.preis(P.S, K, c, k, w); if (streng && k && !land) ziel = 'st';   // alles außer Ländern geht auf den Stapel (601, 305)
    schieb(u, ziel, false, { k, vorher: S => { if (zahlt) Z.zahle(S, K, p.kosten, p.steuer); }, ...(!streng ? {} : { text: land || !Z.istSpruch(k) ? tx('spielt {karte}.', { karte: nm }) : tx('wirkt {karte}.', { karte: nm }), danach: (S, karte) => {
      const welt_ = W.welt(welt(), S);
      if (o.seite) { if (land) karte.rueck = 1; else if (ziel === 'st') karte.seite = o.seite; }
      if (land) S.laender = (S.laender || 0) + 1; else if (k) W.zauberGewirkt(welt_, ich.pid, k, { u, id: c.id, x: w.x, seite: o.seite });
      if (o.statt) karte.flash = 1;
      if (ziel === 'st') karte.mit = { x: w.x, offspring: w.arten?.includes('offspring'), gegen: o.gegen, ziele: w.ziele, an: w.an, ...(w.neutral ? { neutral: 1 } : {}), ausgegeben: zahlt ? [...p.kosten.matchAll(/\{([^}]+)\}/g)].reduce((a, m) => a + (m[1] === 'X' ? 0 : /^\d+$/.test(m[1]) ? +m[1] : 1), 0) + p.steuer : k.mw || 0 };
      else { Z.kommt(karte, K); W.eintritt(welt_, ich.pid, karte); }
    } }) });
    if (!streng) return zurueck?.(); if (w.x !== undefined && !Z.istSpruch(k)) melde(`${nm}: X = ${w.x}`);
    compSchritt();
  };
  /** Ziele kommen vor dem Bezahlen (601.2c) */
  const zielen = w => {
    const quelle = { ...c, ...(o.seite ? { seite: 1 } : {}) }, f = W.faehigkeiten(quelle, K), aura = /Aura/.test(k.typ) && f.verzaubert, fx = Z.istSpruch(k) ? f.spruch : aura ? [{ t: 'anlegen', ziel: { art: 'creature', ...(f.verzaubertEigen ? { seite: 'eigen' } : {}) } }] : [], fr = W.fragen(W.welt(welt(), P.S), ich.pid, quelle, fx);
    const mit = ziele => { const p = Z.preis(P.S, K, c, k, w); wardBlatt(ziele, p.kosten, p.steuer, z => zahlen({ ...w, ziele: aura ? [] : ziele, ...(aura ? { an: ziele[0][0].u } : {}), ...(z ? { dazu: [...(w.dazu || []), z] } : z === null ? { neutral: 1 } : {}) })); };
    if (fr.some(x => x.liste.length < x.min)) return zahlen({ ...w, ziele: 'hand' });   // „Trotzdem“ ohne erlaubtes Ziel
    if (!fr.length) return zahlen({ ...w, ziele: fx.map(() => []) });
    waehleZiele(c, fx, fr, w.x, mit, fr.map(x => x.liste.length ? null : { i: x.i, wahl: [] }));
  };
  const zahlen = w => {
    if (streng && k && !land && !w.ziele) return zielen(w);
    const p = Z.preis(P.S, K, c, k, w), nein = streng && k && !land && !p.kosten ? tx('Diese Karte hat keine Manakosten und lässt sich nicht normal wirken.') : Z.warumKeinMana(P.S, K, p.kosten, p.steuer);
    if (!nein) return fertig(w, true);
    if (!streng) { fertig(w, false); return melde(tx('Nicht genug Mana')); }   // freier Tisch: nur ein Hinweis
    const plus = p.steuer - (w.x || 0);
    zeigBlatt(`<h2>${tx('Nicht genug Mana')}</h2><p>${mana(p.kosten)}${plus ? ` ${plus > 0 ? '+' : '−'} ${Math.abs(plus)}` : ''}${w.x === undefined ? '' : ` (X = ${w.x})`}</p><p>${esc(nein)}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Zurück')}</button><button data-b="trotzdem">${tx('Trotzdem ausspielen')}</button></div>`, { trotzdem: () => fertig(w, false) });
  };
  const fragen = () => {
    const g = streng && Z.gegenzauber(k), moeglich = g ? stapel().filter(e => e.art === 'zauber').filter(e => { const z = K.get(T.karte(P.comp.bots[e.pid], e.u)?.id); return z && Z.gegenziele(k, [z]).length; }) : [];
    if (moeglich.length > 1 && !o.gegen) return zeigBlatt(`<h2>${tx('Welchen Zauber neutralisieren?')}</h2><div class="reihe">${moeglich.map((e, i) => `<button data-b="k" data-i="${i}">${esc(C.name(T.karte(P.comp.bots[e.pid], e.u), K))}</button>`).join('')}</div>`, { k: e => { o.gegen = moeglich[+e.dataset.i].id; fragen(); } });
    if (moeglich.length) o.gegen ||= moeglich[0].id;
    const basis = o.statt ? { statt: o.statt } : {}, x = kosten.includes('{X}'), extra = Z.zusatz(k).filter(e => { const p = Z.preis(P.S, K, c, k, { ...basis, dazu: [e.kosten] }); return Z.kannZahlen(P.S, K, p.kosten, p.steuer); });
    if (!x && !extra.length) return zahlen(basis);
    zeigBlatt(`<h2>${esc(nm)}</h2><p>${mana(kosten)}</p>${x ? `<label><span>${tx('Wie groß soll X sein?')}</span><input id="wX" type="number" inputmode="numeric" min="0" max="99" value="${Z.maxX(P.S, K, c, k, basis)}"></label>` : ''}${extra.map((e, i) => `<label class="hk"><input type="checkbox" data-zu="${i}"><span>${tx('{name} zusätzlich bezahlen', { name: e.name })} ${mana(e.kosten)}</span></label>`).join('')}<div class="reihe"><button class="haupt" data-b="ok">${tx('Ausspielen')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, {
      ok: () => { const l = [...$('#blatt').querySelectorAll('[data-zu]:checked')].map(e => extra[+e.dataset.zu]); zahlen({ ...basis, dazu: l.map(e => e.kosten), arten: l.map(e => e.art), ...(x ? { x: zahlFeld('#wX') } : {}) }); } });
  };
  const nein = streng ? Z.warumNichtSpielen(P.S, K, k, jetzt(), c, W.welt(welt(), P.S)) : '';
  if (nein) ablehne(nein, fragen); else fragen();
}
const zahlFeld = s => Math.max(0, Math.min(99, parseInt($(s).value, 10) || 0));
/** aktivierte Fähigkeiten, ohne reines „{T}: Add …“ (das geht durch Antippen) */
const eigeneFaehigkeiten = (c, k) => Z.faehigkeiten(Z.seite(k, c.rueck ? 1 : 0)).filter(a => !(a.gibt && a.tappen && !a.mana && !a.opfern && !a.leben && !a.sonst.length && Z.gibtMana(c, K, P.S)));
/** Fähigkeit benutzen: Ziele, Kosten, dann über den Stapel (602.2); was die App nicht versteht, kommt als Zettel dorthin */
function nutze(u, a) {
  const c = T.karte(P.S, u), los = x => {
    const fx = a.fx, fr = fx ? W.fragen(W.welt(welt(), P.S), ich.pid, c, fx) : [], hand = text => W.lege(W.welt(welt(), P.S), { art: 'hand', pid: ich.pid, q: { u: c.u, id: c.id, name: c.name }, text });
    const zahl = (ziele, ward) => { schliess(); tu(tx('nutzt {karte}.', { karte: wie(c) }), S => {
      const w = W.welt(welt(), S); Z.zahleAkt(S, K, c, a, x); if (ward) Z.zahle(S, K, ward);
      if (fx) { W.nutze(w, ich.pid, c, fx, { ziele, x }); if (ward === null) stapel().at(-1).neutral = 1; } else if (!a.gibt) hand(`${a.wirkung}${Z.brauchtX(a) ? ` (X = ${x})` : ''}`);
      if (!a.gibt && a.sonst.length) hand(tx('Zusatzkosten: {text}', { text: a.sonst.join(', ') }));
      if (a.opfern) { const war = C.werte(c, K); W.entferne(w, S, c, 'gy'); W.ausloese(w, ich.pid, c, 'opfer'); if (war) W.gestorben(w, ich.pid, c); }
    }); if (a.gibt === 'frage') return manaBlatt(); if (!a.gibt) compSchritt(); };
    if (fr.some(f => f.liste.length < f.min)) return ablehne(tx('Es gibt gerade kein erlaubtes Ziel.'), () => zahl(fx.map(() => []), ''));
    if (!fr.length) return zahl(fx?.map(() => []), '');
    waehleZiele(c, fx, fr, x, ziele => wardBlatt(ziele, a.mana, 0, ward => zahl(ziele, ward), a.tappen ? c.u : undefined), fr.map(f => f.liste.length ? null : { i: f.i, wahl: [] }));
  };
  const pruefe = x => { const g = Z.warumNichtAkt(P.S, K, c, a, jetzt(), x); if (g) ablehne(g, () => los(x)); else los(x); };
  if (!Z.brauchtX(a)) return pruefe(0);
  let max = a.treue === 'x' ? c.m.treue || 0 : 0; if (a.treue !== 'x') while (max < 99 && !Z.warumNichtAkt(P.S, K, c, { ...a, hexerei: false, einmal: false }, jetzt(), max + 1)) max++;
  zeigBlatt(`<h2>${wieH(c)}</h2><p>${mana(a.text)}</p><label><span>${tx('Wie groß soll X sein?')}</span><input id="wX" type="number" inputmode="numeric" min="0" max="99" value="${max}"></label><div class="reihe"><button class="haupt" data-b="ok">${tx('Benutzen')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => pruefe(zahlFeld('#wX')) });
}
function umwandeln(u) {
  const c = T.karte(P.S, u), preis = Z.umwandeln(K.get(c.id)), los = zahlt => { schliess(); tu(tx('wandelt {karte} um.', { karte: wie(c) }), S => { if (zahlt) Z.zahle(S, K, preis); T.bewege(S, u, 'gy'); W.nutze(W.welt(welt(), S), ich.pid, c, [{ t: 'zieh', n: 1 }], { ziele: [[]] }); }); compSchritt(); };
  const g = Z.warumKeinMana(P.S, K, preis); if (g) ablehne(g, () => los(false)); else los(true);
}
/** Karten ziehen; gegen den Computer verliert, wer aus der leeren Bibliothek zieht (704.5b) */
function zieheSelbst(S, n) { if (T.zieh(S, n) < n && strikt()) S.leer = 1; }
/** Mana von Hand in den Vorrat legen */
function manaBlatt() {
  const v = P.S.vorrat || [], F = { W: tx('Weiß'), U: tx('Blau'), B: tx('Schwarz'), R: tx('Rot'), G: tx('Grün'), '': tx('Farblos') };
  zeigBlatt(`<h2>${tx('Mana im Vorrat')}: ${v.length}</h2><p class="klein">${tx('Jedes Antippen gibt ein Mana. Ungenutztes Mana verfällt am Ende der Phase.')}</p><div class="reihe">${Object.entries(F).map(([f, t]) => `<button data-b="m" data-f="${f}">+ ${t}</button>`).join('')}</div><div class="reihe"><button class="haupt" data-b="zu">${tx('Fertig')}</button></div>`, { m: e => { tu(tx('erzeugt ein Mana.'), S => Z.gibMana(S, [e.dataset.f])); manaBlatt(); } });
}
/** streng: alles, was an den Regeln vorbeigeht, für Karteneffekte, die die App nicht kennt */
function handBlatt() {
  zeigBlatt(`<h2>${tx('Karteneffekte von Hand')}</h2><p class="klein">${tx('Für alles, was deine Karten bewirken und die App nicht selbst ausführt.')}</p><div class="reihe"><button class="haupt" data-b="zieh">${tx('Eine Karte ziehen')}</button><button data-b="leben">${tx('Leben und Marken')}</button><button data-b="bib">${tx('Bibliothek')}</button><button data-b="stein">${tx('Spielstein erzeugen')}</button><button data-b="mana">${tx('Mana erzeugen')}</button><button data-b="ent">${tx('Alles enttappen')}</button></div><div class="reihe"><button data-b="zu">${tx('Schließen')}</button></div>`, {
    zieh: () => { schliess(); tu(tx('zieht eine Karte.'), S => zieheSelbst(S, 1)); }, leben: () => leben(true), bib: bibliothek, stein: steine, mana: manaBlatt, ent: () => { schliess(); tu(tx('enttappt alles.'), T.enttappe); } });
}
/** Aura oder Ausrüstung an eine Kreatur legen, damit der Computer die Werte mitrechnet. a: Ausrüsten als Fähigkeit mit Kosten */
function anlegen(u, a) {
  const c = T.karte(P.S, u), ziele = W.kreaturenVon(W.welt(welt(), P.S), a ? [ich.pid] : [ich.pid, ...Object.keys(P.comp.bots)]), nein = a && (Z.warumNichtAkt(P.S, K, c, a, jetzt()) || (ziele.length ? '' : tx('Es gibt gerade kein erlaubtes Ziel.')));
  if (nein) return ablehne(nein, () => anlegen(u));
  zeigBlatt(`<h2>${tx('Anlegen an …')}</h2><div class="reihe">${ziele.map(x => `<button data-b="k" data-u="${esc(x.c.u)}">${esc(wie(x.c))} (${esc(werIst(x.pid))})</button>`).join('')}<button data-b="los">${tx('Lösen')}</button></div>`, {
    k: e => { const x = ziele.find(x => x.c.u === e.dataset.u); schliess(); tu(tx('legt {karte} an {ziel} an.', { karte: wie(c), ziel: wie(x.c) }), S => { if (!a) { c.an = x.c.u; return; } Z.zahleAkt(S, K, c, a); W.nutze(W.welt(welt(), S), ich.pid, c, [{ t: 'anlegen', ziel: { art: 'creature', seite: 'eigen' } }], { ziele: [[{ pid: x.pid, u: x.c.u }]] }); }); if (a) compSchritt(); },
    los: () => { schliess(); tu(tx('löst {karte}.', { karte: wie(c) }), () => { delete c.an; }); } });
}
function zoneBlatt(titel, liste, extra = '', tun = {}) { const l = liste(); zeigBlatt(`<h2>${titel}</h2>${l.length ? `<div class="gitter">${l.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id)}${wieH(c)}</button>`).join('')}</div>` : `<p>${tx('Leer.')}</p>`}<div class="reihe">${extra}<button data-b="zu">${tx('Schließen')}</button></div>`, { k: e => karteAuf(e.dataset.u, () => zoneBlatt(titel, liste, extra, tun)), ...tun }); }
function bibliothek() {
  const S = P.S, n = () => Math.max(1, Math.min(99, parseInt($('#wN').value, 10) || 1));
  zeigBlatt(`<h2>${tx('Bibliothek')} (${S.lib.length})</h2><label><span>${tx('Wie viele Karten?')}</span><input id="wN" type="number" inputmode="numeric" min="1" max="99" value="1"></label><div class="reihe"><button class="haupt" data-b="zieh">${tx('Ziehen')}</button><button data-b="oben">${tx('Oberste ansehen')}</button><button data-b="muehle">${tx('Auf den Friedhof')}</button></div><h3>${tx('Ganze Bibliothek')}</h3><div class="reihe"><button data-b="such">${tx('Durchsuchen')}</button><button data-b="misch">${tx('Mischen')}</button></div>`, {
    zieh: () => { const a = n(); schliess(); tu(tx('zieht {n}.', { n: mzk(a) }), s => zieheSelbst(s, a)); }, muehle: () => { const a = n(); schliess(); tu(tx('legt {n} von der Bibliothek auf den Friedhof.', { n: mzk(a) }), s => T.muehle(s, a)); },
    oben: () => { const a = n(), us = new Set(P.S.lib.slice(0, a).map(c => c.u)); sage(tx('sieht sich die obersten {n} Karten an.', { n: a })); male(); zoneBlatt(tx('Oberste Karten, links zuerst'), () => P.S.lib.filter(c => us.has(c.u))); },
    such: () => { sage(tx('durchsucht die Bibliothek.')); male(); zoneBlatt(tx('Bibliothek'), () => [...P.S.lib].sort((a, b) => wie(a).localeCompare(wie(b))), `<button class="haupt" data-b="misch">${tx('Fertig und mischen')}</button>`, { misch }); }, misch });
}
const misch = () => { schliess(); tu(tx('mischt die Bibliothek.'), S => T.mische(S.lib)); };
/** von Hand ins Spiel gebracht: kommt ins Spiel wie jede andere Karte, mit Auslösern */
function frisch(c) { if (strikt()) { Z.kommt(c, K); W.eintritt(W.welt(welt(), P.S), ich.pid, c); } return c; }
async function steine() {
  const ids = [...new Set([...P.S.lib, ...P.S.hand, ...P.S.bf, ...P.S.gy, ...P.S.ex, ...P.S.cz].flatMap(c => K.get(c.id)?.marken || []))];
  const mal = l => zeigBlatt(`<h2>${tx('Spielstein erzeugen')}</h2><div class="gitter">${l.map(i => `<button data-b="k" data-i="${i}">${kbild(i, 'small')}${kname(K.get(i))} ${esc(K.get(i)?.pt)}</button>`).join('')}</div><label style="margin-top:12px"><span>${tx('Bei Scryfall suchen')}</span><input id="wSuch" placeholder="${tx('z. B. Soldier')}" autocomplete="off"></label><button data-b="such">${tx('Suchen')}</button><h3>${tx('Eigener Spielstein')}</h3><label><span>${tx('Name')}</span><input id="wName" maxlength="40" value="${tx('Spielstein')}"></label><label><span>${tx('Stärke und Widerstand')}</span><input id="wPt" maxlength="9" value="1/1"></label><label><span>${tx('Farbe')}</span><select id="wF"><option value="">${tx('Farblos')}</option><option value="W">${tx('Weiß')}</option><option value="U">${tx('Blau')}</option><option value="B">${tx('Schwarz')}</option><option value="R">${tx('Rot')}</option><option value="G">${tx('Grün')}</option></select></label><button class="haupt" data-b="eigen">${tx('Erzeugen')}</button>`, {
    k: e => { const k = K.get(e.dataset.i); schliess(); tu(tx('erzeugt {name}.', { name: D.zeigName(k) || tx('einen Spielstein') }), S => frisch(T.spielstein(S, { id: e.dataset.i }))); }, eigen: () => { const x = { name: $('#wName').value.trim() || tx('Spielstein'), pt: $('#wPt').value.trim(), farbe: $('#wF').value }; schliess(); tu(tx('erzeugt {name}.', { name: `${x.name} ${x.pt}` }), S => frisch(T.spielstein(S, x))); },
    such: async () => { const t = $('#wSuch').value.trim(); if (!t) return; try { const r = await SF.sucheMarken(t); if (r.length) mal(r.map(k => k.id)); else melde(tx('Keinen Spielstein gefunden.')); } catch (e) { melde(e.message); } } });
  mal(ids.filter(i => K.has(i))); if (ids.some(i => !K.has(i))) SF.sorgeFuer(ids).then(() => { if ($('#blatt').open && $('#wSuch') && !$('#wSuch').value && !$('#blatt').contains(document.activeElement?.closest('input'))) mal(ids.filter(i => K.has(i))); }).catch(() => {});
}
function leben(offen) {
  const S = P.S, um = (f, t) => { tu(t, f); leben(true); };
  zeigBlatt(`<h2>${tx('Leben')}</h2><div class="code" style="letter-spacing:0">${S.leben}</div>${strikt() && offen !== true ? `<p>${tx('Giftmarken')}: ${S.gift}</p>${Object.entries(S.chef).filter(x => x[1]).map(([v, n]) => `<p>${tx('{n} Kommandeursschaden von {name}', { n, name: esc(werIst(v)) })}</p>`).join('')}` : ''}${unterMehr(`<div class="reihe">${[-10, -5, -1, 1, 5, 10].map(d => `<button data-b="l" data-d="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>${zaehler(tx('Giftmarken'), 'gift', S.gift)}${P.leben === 40 ? andere().map(p => zaehler(tx('Kommandeursschaden von {name}', { name: esc(werIst(p)) }), p, S.chef[p])).join('') + zaehler(tx('Kommandeur gespielt'), 'steuer', S.steuer) : ''}`, offen === true)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Fertig')}</button></div>`, { mehr: mehrAuf,
    l: e => { const d = +e.dataset.d; um(s => { s.leben += d; }, tx('hat jetzt {n} Leben.', { n: S.leben + d })); }, z: e => { const a = e.dataset.k, d = +e.dataset.d; if (a === 'gift' || a === 'steuer') um(s => { s[a] = Math.max(0, s[a] + d); }, a === 'gift' ? tx('hat jetzt {n} Giftmarken.', { n: Math.max(0, S.gift + d) }) : ''); else um(s => { const alt = s.chef[a] || 0, neu = Math.max(0, alt + d); s.chef[a] = neu; s.leben -= neu - alt; }, tx('bekommt Kommandeursschaden von {name}: {n}.', { name: werIst(a), n: Math.max(0, (S.chef[a] || 0) + d) })); } });
}
function gegInfo(p, offen) { const l = P.leute[p], q = l?.pub; if (!q) return; const teil = (n, a) => a.length ? `<h3>${n} (${a.length})</h3><div class="gitter">${a.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id, 'small')}${wieH(c)}</button>`).join('')}</div>` : ''; zeigBlatt(`<h2>${esc(l.name)}</h2><p>${q.leben} ${tx('Leben')} · ${mz(q.hand, tx('Handkarte'), tx('Handkarten'))} · ${tx('{n} in der Bibliothek', { n: q.lib })}${q.gift ? ` · ${q.gift} ${tx('Gift')}` : ''}${q.steuer ? ` · ${tx('Kommandeur {n}× gespielt', { n: q.steuer })}` : ''}</p>${Object.entries(q.chef).filter(x => x[1]).map(([v, n]) => `<p>${tx('{n} Kommandeursschaden von {name}', { n, name: esc(werIst(v)) })}</p>`).join('')}${teil(tx('Kommandozone'), q.cz)}${teil(tx('Friedhof'), q.gy)}${teil(tx('Exil'), q.ex)}${P.comp ? `<p class="klein">${tx('Stärke')}: ${C.STUFEN[P.comp.bots[p].stufe || 2]}${P.comp.decks?.[p] ? ` · Deck: ${esc(P.comp.decks[p])}` : ''}</p>${unterMehr(`${zaehler(tx('Leben'), 'leben', q.leben)}<div class="reihe"><button data-b="zieh">${tx('Zieht eine Karte')}</button><button data-b="ab">${tx('Wirft eine zufällige Karte ab')}</button></div>`, offen || P.S.st.length)}` : ''}<div class="reihe"><button data-b="zu">${tx('Schließen')}</button></div>`, { k: e => karteAuf(e.dataset.u), z: e => { P.comp.bots[p].leben += +e.dataset.d; notiz(`${l.name} ${tx('hat jetzt {n} Leben.', { n: P.comp.bots[p].leben })}`); nach(); gegInfo(p, true); }, mehr: mehrAuf, ab: () => { const S = P.comp.bots[p]; if (S.hand.length) { T.bewege(S, S.hand[T.zufall(S.hand.length)].u, 'gy'); notiz(`${l.name} ${tx('wirft eine Karte ab.')}`); } nach(); gegInfo(p); }, zieh: () => { const S = P.comp.bots[p]; if (!T.zieh(S)) S.leer = 1; notiz(`${l.name} ${tx('zieht eine Karte.')}`); nach(); gegInfo(p); } }); }
function menue() {
  zeigBlatt(`<h2>${tx('Menü')}</h2><div class="reihe"><button data-b="undo" ${rueck.length ? '' : 'disabled'}>${tx('Letzten Schritt zurück')}</button>${strikt() ? '' : `<button data-b="ent">${tx('Alles enttappen')}</button>`}<button data-b="w20">${tx('Würfel W20')}</button><button data-b="w6">${tx('Würfel W6')}</button><button data-b="muenze">${tx('Münze werfen')}</button>${andere().length && !P.comp ? `<button data-b="hand">${tx('Ganze Hand zeigen')}</button>` : ''}${strikt() && (P.zug.nr || P.S.behalten || P.S.bf.length) ? '' : '<button data-b="mull">Mulligan</button>'}${P.comp || P.allein ? '' : `<button data-b="erg">${tx('Ergebnis eintragen')}</button>`}${P.host || P.allein ? `<button data-b="neu">${tx('Neue Partie')}</button>` : ''}<button data-b="raus">${tx('Zur App zurück')}</button><button class="weg" data-b="ende">${tx('Partie verlassen')}</button></div>${P.comp ? `<label class="hk" style="margin-top:14px"><input type="checkbox" data-b="streng" ${strikt() ? 'checked' : ''}><span>${tx('Strenge Regeln')}</span></label><p class="klein">${tx('Die App prüft Zugablauf, Mana, Länder und Kampf und sagt dir, warum etwas nicht geht. Ausgeschaltet spielst du frei wie am echten Tisch.')}</p><label class="hk"><input type="checkbox" data-b="aktionen" ${zeigAn() ? 'checked' : ''}><span>${tx('Gegneraktionen zeigen')}</span></label><p class="klein">${tx('Zauber und Fähigkeiten des Computers erscheinen groß mit ihrer Wirkung, und das Spiel wartet auf „Weiter“.')}</p>` : ''}${P.allein ? '' : `<p class="klein" style="margin-top:12px">${tx('Code der Partie')}: ${P.code}</p>`}`, {
    undo: () => { schliess(); const t = rueck.pop(), a = t && JSON.parse(t); if (!a) return; P.S = a.S; if (P.comp && a.comp) { P.comp = { ...a.comp, ende: P.comp.ende }; gezeigt.clear(); pub(); weiter(true); } sage(tx('nimmt den letzten Schritt zurück.')); zeigMich(); stand2(); sichern(); male(); }, ent: () => { schliess(); tu(tx('enttappt alles.'), T.enttappe); }, mull: mulligan,
    aktionen: e => { ich.aktionen = e.checked; leg('ich', ich).catch(() => {}); if (!e.checked) { P.comp.zeig = []; sichern(); } },
    erg: ergebnisBlatt, streng: e => { ich.strenge = e.checked; leg('ich', ich).catch(() => {}); if (!e.checked) P.S.bf.forEach(c => { delete c.neu; }); menue(); male(); },
    w20: () => wurf(tx('würfelt {n} (W20).', { n: T.zufall(20) + 1 })), w6: () => wurf(tx('würfelt {n} (W6).', { n: T.zufall(6) + 1 })), muenze: () => wurf(tx('wirft eine Münze: {seite}.', { seite: T.zufall(2) ? tx('Kopf') : tx('Zahl') })),
    hand: () => { schliess(); sende({ t: 'zeig', ids: P.S.hand.map(c => c.id) }); sage(tx('zeigt die ganze Hand.')); male(); }, neu: () => zeigBlatt(`<h2>${tx('Neue Partie mit denselben Leuten?')}</h2><p>${tx('Alle bekommen eine neue Starthand.')}</p><div class="reihe"><button class="haupt" data-b="ok">${tx('Neu starten')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => { if (P.comp) { schliess(); compNeu(); } else los(); } }), raus: () => { schliess(); $('#tisch').hidden = true; wach(); app.zeig('spielen'); }, ende: verlassen });
}
/** Kartennamen sind antippbar: alles, was in der Partie ist oder offen liegt */
function verlauf(_, __, oben = 0) {
  const karten = P.comp ? Object.values(zustaende()) : [P.S, ...Object.values(P.leute).map(l => l.pub)], teile = A.namenSucher(karten.filter(Boolean).flatMap(S => Object.keys(T.ZONEN).flatMap(z => Array.isArray(S[z]) ? S[z] : [])), K);
  zeigBlatt(`<h2>${tx('Verlauf')}</h2><div class="verlauf">${[...P.log].reverse().map(t => `<p>${teile(t).map(x => x.id ? `<button class="vk" data-b="karte" data-i="${esc(x.id)}">${esc(x.text)}</button>` : esc(x.text)).join('')}</p>`).join('')}</div>`, { karte: b => { const y = $('#blatt').scrollTop; grossAuf(b.dataset.i, () => verlauf(0, 0, y)); } });
  $('#blatt').scrollTop = oben;
}
/** zwischen Handys erkennt die App das Ende nicht: jeder trägt sein Ergebnis selbst ein */
function ergebnisBlatt() {
  const setz = sieg => { B.merke(P.id, B.eintraege(P.id, 'netz', [{ deck: P.deckId, sieg }], P.reihe.length)); schliess(); if (sieg) effekt('sieg'); melde(tx('Ergebnis in der Bilanz deines Decks gespeichert.')); };
  zeigBlatt(`<h2>${tx('Wie ging es für dich aus?')}</h2><div class="reihe"><button class="haupt" data-b="g">${tx('Gewonnen')}</button><button data-b="v">${tx('Verloren')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { g: () => setz(true), v: () => setz(false) });
}
const wurf = t => { schliess(); sage(t); melde(P.log.at(-1)); sichern(); male(); };
function los() { schliess(); const id = Math.random().toString(36).slice(2, 10), reihe = T.mische([ich.pid, ...Object.keys(P.leute).filter(p => P.leute[p].da && P.leute[p].bereit)]); if (!P.allein && reihe.length < 2) return melde(tx('Es ist noch niemand bereit.')); beginn(id, reihe, { nr: 0, i: 0 }); lage(); zeigMich(); }
function verlassen() { zeigBlatt(`<h2>${tx('Partie verlassen?')}</h2><p>${tx('Dein Spielfeld geht dabei verloren.')}</p><div class="reihe"><button class="weg" data-b="ok">${tx('Verlassen')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => { schliess(); netz?.zu(); netz = null; P = null; jetztSichern(); $('#tisch').hidden = true; wach(); if (location.hash) history.replaceState(null, '', location.pathname); app.zeig('spielen', true); } }); }
const nameDa = () => { const n = $('#spName'); if (n) ich.name = n.value.trim().slice(0, 20); leg('ich', ich); if (!ich.name) { melde(tx('Trag zuerst deinen Namen ein.')); n?.focus(); return false; } return true; };

export const TUN = {
  eroeffnen: () => { if (!nameDa()) return; neueP(neuerCode(), true); verbinde(); sichern(); app.zeig(null, true); },
  beitreten: () => { const c = codeSauber($('#spCode').value); if (c.length !== 6) return melde(tx('Der Code hat sechs Zeichen.')); if (!nameDa()) return; neueP(c, false); verbinde(); sichern(); app.zeig(null, true); },
  allein: () => { if (!spielbar(deck())) return; neueP('', true); P.allein = true; if ($('#spName')) ich.name = $('#spName').value.trim(); los(); },
  teilen: async () => { const url = `${location.origin}${location.pathname}#${P.code}`, text = tx('Spiel mit mir Magic im Kartenduell. Code: {code}', { code: P.code }); if (window.KartenduellApp) return window.KartenduellApp.teilen(`${text}\n${url}`); if (navigator.share) try { return await navigator.share({ title: 'Kartenduell', text, url }); } catch (e) { if (e.name === 'AbortError') return; } melde(await kopier(url) ? tx('Link kopiert.') : url, 6000); },
  los, verlassen, tischAuf: zeigTisch, spMenue: menue, leben, bib: bibliothek, steine, handwerk: handBlatt, spruchFertig: fertigEigen, compWeiter, ziehen: () => { if (P.S.lib.length) tu(tx('zieht eine Karte.'), S => T.zieh(S)); else melde(tx('Die Bibliothek ist leer.')); },
  zoneAuf: e => { const z = e.dataset.z; zoneBlatt(T.ZONEN[z], () => P.S[z]); }, gegWahl: e => { gegner = e.dataset.p; male(); }, gegInfo: e => gegInfo(e.dataset.p),
  verlauf,
  compStart, compNeu, compBlock: blockBlatt, angreifen: angriffBlatt,
  zugEnde: () => { if (P.comp) { if (dran() === ich.pid && !P.comp.ende) zugWeiter(); return; } if (!P.allein && stand !== 'offen') return melde(tx('Gerade keine Verbindung. Ich versuche es weiter.')); let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.reihe[i] !== ich.pid && !P.leute[P.reihe[i]]?.da); const z = { nr: P.zug.nr + 1, i }; if (!P.allein) sende({ t: 'zug', zug: z }); neuerZug(z); male(); },
};
