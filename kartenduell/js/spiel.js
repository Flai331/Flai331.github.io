// Oberfläche der Partie: Lobby, Tisch und die Nachrichten zwischen den Handys.
import { hol, leg } from './speicher.js';
import * as SF from './scryfall.js';
import * as T from './tisch.js';
import * as C from './computer.js';
import * as W from './wirken.js';
import * as CD from './compdecks.js';
import { formatVon } from './regeln.js';
import * as B from './bilanz.js';
import { effekt } from './effekte.js';
import { tx } from './i18n.js';
import { Netz, neuerCode, codeSauber } from './netz.js';
import { $, esc, melde, zeigBlatt, schliess, kbild, mana, mz, mzk, kopier, wach } from './ui.js';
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
const andere = () => Object.keys(P.leute).filter(p => !P.id || P.reihe.includes(p));

// ---- Gegen den Computer ----
let wahl = { n: 1, decks: [], stufen: [] }, takt = 0, gezeigt = null, laedt = false;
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
  if (P !== p) return;
  if (ids.some(i => !K.has(i))) melde(tx('Für manche Karten fehlen die Daten. Der Computer kann sie nicht ausspielen.'), 6000);
  p.leben = startLeben(d); p.leute = {}; p.comp = { wahl: p.comp.wahl, stufen: p.comp.stufen, decks: {}, bots: {}, phase: '', angriff: null, ende: '' };
  decks.forEach((x, i) => { const pid = `c${i + 1}`, S = C.neu(pid, x.karten, p.leben, K); S.stufe = p.comp.stufen?.[i] || 2; p.comp.bots[pid] = S; p.comp.decks[pid] = x.name; p.leute[pid] = { name: `Computer ${i + 1}`, da: true, pub: null }; });
  beginn(Math.random().toString(36).slice(2, 10), T.mische([ich.pid, ...Object.keys(p.comp.bots)]), { nr: 0, i: 0 });
  pub(); if (p.reihe[0] !== ich.pid) p.comp.phase = 'anfang'; sichern(); male(); weiter();
}
const zustaende = () => ({ [ich.pid]: P.S, ...P.comp.bots });
const welt = (warte = true) => ({ alle: zustaende(), K, sag: notiz, name: werIst, wen: p => p === ich.pid && !ich.name ? tx('dich') : werIst(p), warte, zufall: T.zufall });
const rechne = () => { if (P?.comp && P.S) W.aktualisiere(W.welt(welt(), P.S)); };
const pub = () => { for (const [p, S] of Object.entries(P.comp.bots)) P.leute[p].pub = T.offen(S); };
const AUS = { 'hat keine Leben mehr': tx('{name} hat keine Leben mehr und scheidet aus.'), 'hat 21 Kommandeursschaden': tx('{name} hat 21 Kommandeursschaden und scheidet aus.'), 'hat 10 Giftmarken': tx('{name} hat 10 Giftmarken und scheidet aus.'), 'kann nicht mehr ziehen': tx('{name} kann nicht mehr ziehen und scheidet aus.') };
const NIEDERLAGE = { 'hat keine Leben mehr': tx('Niederlage: Du hast keine Leben mehr.'), 'hat 21 Kommandeursschaden': tx('Niederlage: Du hast 21 Kommandeursschaden.'), 'hat 10 Giftmarken': tx('Niederlage: Du hast 10 Giftmarken.'), 'kann nicht mehr ziehen': tx('Niederlage: Du kannst nicht mehr ziehen.') };
/** wer ist ausgeschieden, ist die Partie vorbei? */
function stand2() {
  if (!P?.comp || !P.S) return;
  for (const [p, S] of Object.entries(P.comp.bots)) { const l = P.leute[p], grund = C.verloren(S); if (grund && !l.aus) notiz(AUS[grund].replace('{name}', l.name)); l.aus = grund; }
  const grund = C.verloren(P.S), ende = grund ? NIEDERLAGE[grund] : Object.keys(P.comp.bots).every(p => P.leute[p].aus) ? tx('Sieg: Alle Computergegner sind ausgeschieden.') : '';
  if (ende === P.comp.ende) return;
  const sieg = !grund;
  B.merke(P.id, ende ? B.eintraege(P.id, 'computer', [{ deck: P.deckId, sieg }], P.reihe.length) : []);   // leeres Ende: Ergebnis zurückgenommen
  if (ende) { notiz(ende); P.comp.angriff = null; setTimeout(() => { zeigBlatt(`<h2>${esc(ende)}</h2><div class="reihe"><button class="haupt" data-b="neu">${tx('Neue Partie')}</button><button data-b="zu">${tx('Tisch ansehen')}</button></div>`, { neu: () => { schliess(); compNeu(); } }); effekt(sieg ? 'sieg' : 'aus'); }); }
  P.comp.ende = ende;
}
const nach = () => { rechne(); pub(); stand2(); sichern(); male(); };
const dran = () => P.reihe[P.zug.i];
function naechster() {
  W.aufraeumen(W.welt(welt(), P.S));
  let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.leute[P.reihe[i]]?.aus);
  P.comp.phase = P.reihe[i] === ich.pid ? '' : 'anfang'; neuerZug({ nr: P.zug.nr + 1, i }); nach(); weiter();
}
const weiter = () => { clearTimeout(takt); takt = setTimeout(compSchritt, window.COMP_PAUSE ?? (P?.reihe.length > 4 ? 450 : 800)); };
/** ein Schritt des Computers; jeder Schritt ist gespeichert, so geht es nach dem Neuladen weiter */
function compSchritt() {
  const c = P?.comp; if (!c || !P.S || c.ende || $('#tisch').hidden || dran() === ich.pid) return;
  if ($('#blatt').open) return weiter();
  if (c.stapel) return;   // wartet auf „Verrechnen“
  const pid = dran(), S = c.bots[pid], l = P.leute[pid], sag = t => notiz(`${l.name} ${t}`);
  if (c.angriff) { if (gezeigt !== c.angriff) { gezeigt = c.angriff; blockBlatt(); } return; }   // nach dem Schließen geht es über „Blocken“ weiter
  if (l.aus) return naechster();
  rueck = [];
  if (c.phase === 'anfang') { C.anfang(S, !(P.zug.nr === 0 && P.reihe.length === 2), welt()); c.phase = 'land'; }
  else if (c.phase === 'land') { const r = C.landLegen(S, K, S.stufe, T.zufall, welt()); if (r && !r.gemeldet) sag(r.text); c.phase = 'zauber'; }
  else if (c.phase === 'zauber') {
    const r = C.zaubern(S, K, S.stufe, T.zufall, welt());
    if (!r) { const t = C.nebenbei(S, K, S.stufe, welt()); if (t) sag(t); else c.phase = 'angriff'; }
    else if (r.stapel) { sag(r.text); c.stapel = { ...r.stapel, text: r.text }; nach(); return stapelBlatt(); }
    else { if (!r.gemeldet) sag(r.text); if (r.zauber && !r.verrechnet) { zeigBlatt(`<h2>${tx('{name} wirkt {karte}', { name: esc(l.name), karte: esc(C.name(r.karte, K)) })}</h2><div class="gross">${kbild(r.karte.id)}</div>${kartentext(r.karte.id)}<p class="klein">${tx('Handle die Wirkung selbst ab. Karten und Leben des Computers änderst du durch Antippen am Tisch.')}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Erledigt')}</button></div>`); } }
  } else if (c.phase === 'angriff') {
    const alle = zustaende(), gegner = Object.fromEntries(P.reihe.filter(p => p !== pid && !P.leute[p]?.aus).map(p => [p, alle[p]])), a = C.angriff(S, gegner, K, S.stufe);
    c.phase = 'ende';
    if (a) {
      C.angriffsAusloeser(W.welt(welt(false), S), pid, a.angreifer);
      a.angreifer = a.angreifer.filter(u => S.bf.some(c => c.u === u));
      sag(tx('greift {wen} an: {karten}.', { wen: a.ziel === ich.pid ? tx('dich') : werIst(a.ziel), karten: a.angreifer.map(u => C.name(T.karte(S, u), K)).join(', ') }));
      if (a.ziel === ich.pid) { c.angriff = { von: pid, angreifer: a.angreifer }; for (const u of a.angreifer) { const x = T.karte(S, u); if (!C.werte(x, K).wachsam) x.tap = 1; } navigator.vibrate?.(60); }
      else ergebnis(gefecht(pid, a.ziel, a.angreifer), a.ziel);
    }
  } else { C.zugEnde(S, K, S.stufe, welt(false)); C.abwerfen(S, K); return naechster(); }
  nach(); weiter();
}
/** Kampf gegen einen Computer: erst dessen Spontanzauber, dann Blocks, dann Kampftricks */
function gefecht(von, ziel, ids) {
  const alle = zustaende(), A = alle[von], D = alle[ziel], w = W.welt(welt(false), A);
  C.antwort(D, K, D.stufe, w, ids);
  const da = ids.filter(u => A.bf.some(c => c.u === u)), liste = () => da.map(u => { const x = T.karte(A, u); return { c: x, w: C.werte(x, K) }; });
  W.berechne(w);
  const blocks = C.blocke(D, liste(), K, D.stufe, C.bedrohung(D, A, K));
  for (const u of Object.values(blocks).flat()) T.karte(D, u).blockt = 1;
  C.trick(w, ziel, von, ziel, da, blocks); if (A.stufe) C.trick(w, von, von, ziel, da, blocks);
  const text = Object.entries(blocks).map(([a, b]) => tx('{blocker} blockt {angreifer}', { blocker: C.name(T.karte(D, b[0]), K), angreifer: C.name(T.karte(A, a), K) })).join(', ');
  if (text) notiz(`${text}.`);
  return C.kampf(A, D, da, blocks, K, alle, w);
}
// ---- Zauber des Computers, auf die der Mensch noch reagieren kann ----
function stapelBlatt() {
  const s = P.comp?.stapel, S = s && P.comp.bots[s.pid], c = S?.st.find(c => c.u === s.u);
  if (!c) { if (P.comp) P.comp.stapel = null; nach(); return weiter(); }
  const fertig = () => { P.comp.stapel = null; rueck = []; schliess(); nach(); melde(P.log.at(-1)); weiter(); };
  male();
  zeigBlatt(`<h2>${esc(werIst(s.pid))} ${esc(s.text)}</h2><div class="gross">${kbild(c.id)}</div>${kartentext(c.id)}<p class="klein">${tx('Willst du reagieren, dann tu es jetzt am Tisch und tippe danach auf „Verrechnen“.')}</p><div class="reihe"><button class="haupt" data-b="ok">${tx('Durchlassen')}</button><button data-b="zu">${tx('Erst reagieren')}</button><button data-b="nein">${tx('Wurde neutralisiert')}</button></div>`, {
    ok: () => { W.verrechne(W.welt(welt(), S), s); fertig(); },
    nein: () => { T.bewege(S, s.u, c.chef ? 'cz' : 'gy'); notiz(tx('{karte} wurde neutralisiert.', { karte: C.name(c, K) })); fertig(); } });
}
/** der Computer darf auf Gegenzauber prüfen, wenn der Mensch etwas ausspielt */
function gegenzauber(u) {
  const c = T.karte(P.S, u), k = c && K.get(c.id); if (!k) return;
  for (const [pid, S] of Object.entries(P.comp.bots)) {
    if (P.leute[pid].aus) continue;
    const r = C.konter(S, K, k, S.stufe, welt()); if (!r) continue;
    const text = tx('{karte} neutralisiert {ziel}.', { karte: C.name(r.karte, K), ziel: wie(c) });
    const weg = () => { T.bewege(P.S, u, c.chef ? 'cz' : 'gy'); notiz(`${werIst(pid)}: ${text}`); rueck = []; zeigMich(); schliess(); nach(); };
    notiz(`${werIst(pid)} ${tx('wirkt {karte}.', { karte: C.name(r.karte, K) })}`);
    if (!r.zahlt) weg();
    zeigBlatt(`<h2>${esc(werIst(pid))}: ${esc(text)}</h2><div class="gross">${kbild(r.karte.id)}</div>${kartentext(r.karte.id)}${r.zahlt ? `<p class="klein">${tx('Es sei denn, du bezahlst {n} zusätzliche Mana.', { n: r.zahlt })}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Ich habe bezahlt')}</button><button data-b="weg">${tx('Neutralisiert')}</button></div>` : `<div class="reihe"><button class="haupt" data-b="zu">${tx('Weiter')}</button></div>`}`, { weg });
    nach(); return;
  }
}
/** Zug beenden: vorher dürfen die Computer noch Spontanzauber wirken */
function zugWeiter() {
  const c = P.comp; if (c.stapel) return stapelBlatt();
  if (c.geprueft?.nr !== P.zug.nr) c.geprueft = { nr: P.zug.nr, pids: [] };
  for (const [pid, S] of Object.entries(c.bots)) {
    if (P.leute[pid].aus || c.geprueft.pids.includes(pid)) continue;
    c.geprueft.pids.push(pid);
    const r = C.antwort(S, K, S.stufe, welt()); if (!r?.stapel) continue;
    notiz(`${werIst(pid)} ${r.text}`); c.stapel = { ...r.stapel, text: r.text }; rueck = []; nach(); return stapelBlatt();
  }
  naechster();
}
function ergebnis(r, ziel) { const text = tx('{n} Schaden an {wer}.', { n: r.schaden, wer: ziel === ich.pid && !ich.name ? tx('dir') : werIst(ziel) }) + (r.tot.length ? ` ${tx('Gestorben: {karten}.', { karten: r.tot.join(', ') })}` : ''); notiz(text); return text; }
const KAMPFWORTE = { flug: tx('fliegt'), reichweite: tx('Reichweite'), trampel: tx('Trampelschaden'), todes: tx('Todesberührung'), erst: tx('Erstschlag'), doppel: tx('Doppelschlag'), lebens: tx('Lebensverknüpfung'), bedrohlich: tx('bedrohlich'), unzerstoer: tx('unzerstörbar') };
const faehig = w => Object.keys(KAMPFWORTE).filter(k => w[k]).map(k => ` · ${KAMPFWORTE[k]}`).join('');
const kampfKarte = (x, w, i) => `<div class="zeile">${x.id ? kbild(x.id, 'small') : ''}<span class="txt">${i + 1}. ${esc(C.name(x, K))}<small>${w.st}/${w.wd}${faehig(w)}</small></span></div>`;
function blockBlatt() {
  const { von, angreifer } = P.comp.angriff, A = P.comp.bots[von], liste = angreifer.map(u => T.karte(A, u)).filter(Boolean).map(c => ({ c, w: C.werte(c, K) })).filter(x => x.w), meine = C.blocker(P.S, K);
  zeigBlatt(`<h2>${tx('{name} greift dich an', { name: esc(werIst(von)) })}</h2>${liste.map((x, i) => kampfKarte(x.c, x.w, i)).join('')}<h3>${tx('Deine Blocker')}</h3>${meine.map(b => `<label><span>${esc(C.name(b.c, K))} (${b.w.st}/${b.w.wd}) ${tx('blockt')}</span><select data-block="${esc(b.c.u)}"><option value="">${tx('niemanden')}</option>${liste.map((a, i) => C.darfBlocken(a.w, b.w) ? `<option value="${esc(a.c.u)}">${i + 1}. ${esc(C.name(a.c, K))} (${a.w.st}/${a.w.wd})</option>` : '').join('')}</select></label>`).join('') || `<p class="klein">${tx('Du hast keine ungetappte Kreatur.')}</p>`}<div class="reihe"><button class="haupt" data-b="ok">${tx('Schaden verrechnen')}</button></div>`, {
    ok: () => {
      const blocks = {}; for (const s of $('#blatt').querySelectorAll('[data-block]')) if (s.value) (blocks[s.value] ||= []).push(s.dataset.block);
      if (liste.some(a => a.w.bedrohlich && blocks[a.c.u]?.length === 1)) return melde(tx('Bedrohliche Angreifer brauchen mindestens zwei Blocker oder keinen.'));
      if (liste.some(a => blocks[a.c.u]?.length && (C.getarnt(a.w, P.S, K) || (a.w.maxBlocker && blocks[a.c.u].length > a.w.maxBlocker)))) return melde(tx('Diese Blocks sind nicht erlaubt.'));
      for (const u of Object.values(blocks).flat()) T.karte(P.S, u).blockt = 1;
      const w = W.welt(welt(false), A); C.trick(w, von, von, ich.pid, angreifer, blocks);
      // die Angreifer sind schon getappt
      ergebnis(C.kampf(A, P.S, angreifer, blocks, K, zustaende(), w), ich.pid); P.comp.angriff = null; rueck = []; schliess(); nach(); melde(P.log.at(-1)); weiter();
    } });
}
function angriffBlatt() {
  rechne();
  const meine = C.blocker(P.S, K).filter(x => x.w.st > 0), ziele = Object.keys(P.comp.bots).filter(p => !P.leute[p].aus);
  if (!meine.length) return melde(tx('Du hast keine ungetappte Kreatur mit Stärke.'));
  zeigBlatt(`<h2>${tx('Angreifen')}</h2><label><span>${tx('Wen?')}</span><select id="wZiel">${ziele.map(p => `<option value="${p}" ${p === gegner ? 'selected' : ''}>${esc(werIst(p))} (${P.comp.bots[p].leben} ${tx('Leben')})</option>`).join('')}</select></label>${meine.map(x => `<label class="hk"><input type="checkbox" data-an="${esc(x.c.u)}"><span>${esc(C.name(x.c, K))} (${x.w.st}/${x.w.wd}${x.w.flug ? `, ${tx('fliegt')}` : ''})</span></label>`).join('')}<div class="reihe"><button class="haupt" data-b="ok">${tx('Angriff ausführen')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, {
    ok: () => {
      const ids = [...$('#blatt').querySelectorAll('[data-an]:checked')].map(x => x.dataset.an), ziel = $('#wZiel').value, D = P.comp.bots[ziel];
      if (!ids.length) return melde(tx('Wähle mindestens einen Angreifer.'));
      const liste = ids.map(u => T.karte(P.S, u)), wer = { wen: werIst(ziel), karten: liste.map(x => C.name(x, K)).join(', ') };
      liste.forEach(c => { c.greift = 1; });
      notiz(ich.name ? tx('{name} greift {wen} an: {karten}.', { ...wer, name: ich.name }) : tx('Du greifst {wen} an: {karten}.', wer));
      const ab = P.log.length; ergebnis(gefecht(ich.pid, ziel, ids), ziel); rueck = []; schliess(); nach(); zeigBlatt(`<h2>${tx('Kampf')}</h2><p>${P.log.slice(ab).map(esc).join('<br>')}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Weiter')}</button></div>`);
    } });
}
/** Karte eines Computergegners von Hand ändern, z. B. nach deinem Entfernungszauber */
function botKarte(pid, u) {
  const S = P.comp.bots[pid], c = T.karte(S, u); if (!c) return; const [z] = T.wo(S, u), kn = (b, t) => `<button data-b="${b}">${t}</button>`;
  const um = (text, f) => () => { f(); notiz(`${P.leute[pid].name}: ${C.name(c, K)} ${text}.`); schliess(); nach(); };
  zeigBlatt(kopfKarte(c) + (z === 'bf' ? zaehler(tx('+1/+1-Marken'), 'plus', c.m.plus) + zaehler(tx('−1/−1-Marken'), 'minus', c.m.minus) : '') + `<div class="reihe">${z === 'gy' ? '' : kn('gy', tx('Friedhof'))}${z === 'ex' ? '' : kn('ex', tx('Exil'))}${kn('hand', tx('Auf die Hand'))}${z === 'bf' ? kn('tap', c.tap ? tx('Enttappen') : tx('Tappen')) : kn('bf', tx('Aufs Spielfeld'))}${c.chef && z !== 'cz' ? kn('cz', tx('Kommandozone')) : ''}</div>`, {
    gy: um(tx('auf den Friedhof'), () => T.bewege(S, u, 'gy')), ex: um(tx('ins Exil'), () => T.bewege(S, u, 'ex')), hand: um(tx('auf die Hand'), () => T.bewege(S, u, 'hand')), cz: um(tx('in die Kommandozone'), () => T.bewege(S, u, 'cz')), bf: um(tx('aufs Spielfeld'), () => T.bewege(S, u, 'bf')), tap: um(c.tap ? tx('enttappt') : tx('getappt'), () => { c.tap = c.tap ? 0 : 1; }),
    z: e => { T.marke(S, u, e.dataset.k, +e.dataset.d); nach(); botKarte(pid, u); } });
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
const notiz = t => { P.log.push(t); if (P.log.length > 200) P.log.shift(); };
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
  P.S = T.neu(ich.pid, d.karten, P.leben); rueck = []; gegner = null; notiz(reihe.length > 1 ? reihe[0] === ich.pid && !ich.name ? tx('Du beginnst.') : tx('{name} beginnt.', { name: werIst(reihe[0]) }) : tx('Probepartie gestartet.'));
  if (reihe[P.zug.i] === ich.pid && P.zug.nr === 0 && reihe.length > 2) T.zieh(P.S); sichern(); zeigMich(); zeigTisch();
  starthandBlatt();
  effekt('start');
}
// Kartengitter zum Antippen: Karte groß mit Text, danach zurück zum vorherigen Blatt
const gitterGross = ids => `<div class="gitter starthand">${ids.map((i, n) => `<button data-b="gross" data-i="${n}">${kbild(i)}</button>`).join('')}</div>`;
function grossAuf(id, zurueck) { zeigBlatt(`<div class="gross">${kbild(id)}</div><h2>${esc(K.get(id)?.name || tx('Karte'))}</h2>${kartentext(id)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Zurück')}</button></div>`, {}, () => { if (P?.S) zurueck(); }); }
function starthandBlatt() {
  const ids = P.S.hand.map(c => c.id);
  zeigBlatt(`<h2>${tx('Deine Starthand')}</h2>${gitterGross(ids)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Behalten')}</button><button data-b="mull">Mulligan</button></div>`, { mull: mulligan, gross: e => grossAuf(ids[+e.dataset.i], starthandBlatt) });
}
function mulligan() { tu(tx('nimmt einen Mulligan.'), T.mulligan); mulliganBlatt(); }
function mulliganBlatt() {
  const n = P.S.mull, ids = P.S.hand.map(c => c.id);
  zeigBlatt(`<h2>Mulligan ${n}</h2>${gitterGross(ids)}<p class="klein">${tx('Wenn du behältst, legst du {n} unter die Bibliothek: Karte in der Hand antippen, dann „Unter die Bibliothek“.', { n: mzk(n) })}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Behalten')}</button><button data-b="mull">${tx('Noch ein Mulligan')}</button></div>`, { mull: mulligan, gross: e => grossAuf(ids[+e.dataset.i], mulliganBlatt) });
}
function zeigtBlatt(name, ids) {
  zeigBlatt(`<h2>${tx('{name} zeigt dir', { name: esc(name) })}</h2>${gitterGross(ids)}<div class="reihe"><button class="haupt" data-b="zu">${tx('Gesehen')}</button></div>`, { gross: e => grossAuf(ids[+e.dataset.i], () => zeigtBlatt(name, ids)) });
}
function neuerZug(z) { P.zug = { nr: z.nr, i: z.i }; const p = P.reihe[z.i]; notiz(p === ich.pid && !ich.name ? tx('Du bist am Zug.') : tx('{name} ist am Zug.', { name: werIst(p) })); if (p === ich.pid && P.S) { if (P.comp) P.S.bf.forEach(c => { delete c.frei; if (!c.eff?.schlaeft) c.tap = 0; }); else T.enttappe(P.S); if (!T.zieh(P.S) && P.comp) P.S.leer = 1; rueck = []; zeigMich(); melde(tx('Du bist dran: enttappt und eine Karte gezogen.')); navigator.vibrate?.(60); } sichern(); }
/** eigene Aktion: merken, ausführen, allen zeigen */
function tu(text, f) { rueck.push(JSON.stringify(P.S)); if (rueck.length > 30) rueck.shift(); const r = f(P.S); if (text) sage(text); rechne(); if (P.comp) pub(); zeigMich(); stand2(); sichern(); male(); return r; }
const wie = c => c.zu ? tx('eine verdeckte Karte') : c.name || K.get(c.id)?.name || tx('eine Karte'), OFFEN = ['bf', 'st', 'gy', 'ex', 'cz'];
const WOHIN = { bf: tx('aufs Spielfeld'), st: tx('auf den Stapel'), hand: tx('auf die Hand'), gy: tx('auf den Friedhof'), ex: tx('ins Exil'), cz: tx('in die Kommandozone'), lib: tx('auf die Bibliothek') };
function schieb(u, zone, unten, vorher) {
  const c = T.karte(P.S, u), [von] = T.wo(P.S, u); if (!c) return; const fremd = c.own !== ich.pid && !c.marke && zone !== 'bf' && zone !== 'st';
  if (fremd && !P.leute[c.own]?.da) return melde(tx('{name} ist gerade getrennt. Die Karte gehört dorthin zurück.', { name: werIst(c.own) }));
  const nm = OFFEN.includes(von) || OFFEN.includes(zone) ? wie(c) : tx('eine Karte'), ziel = zone === 'lib' && unten ? tx('unter die Bibliothek') : WOHIN[zone];
  if (zone === 'bf' || zone === 'st') delete c.zu;
  const r = tu(tx('legt {karte} {ziel}.', { karte: nm, ziel }), S => { vorher?.(S); if (von === 'cz' && (zone === 'bf' || zone === 'st') && c.chef) S.steuer++; return T.bewege(S, u, zone, unten); });
  if (P.comp && (von === 'hand' || von === 'cz') && (zone === 'st' || zone === 'bf')) gegenzauber(u);
  if (r?.fremd && P.comp) { P.comp.bots[r.fremd]?.[zone].push(r.karte); rueck = []; nach(); }
  else if (r?.fremd) { sende({ t: 'zurueck', karte: { ...r.karte, tap: 0, m: {} }, zone, unten: !!unten }, r.fremd); rueck = []; }
}

// ---- Tisch zeichnen ----
function zeigTisch() { $('#tisch').hidden = false; if (P.comp) { pub(); weiter(); } male(); wach(); }
export const tischZu = () => { $('#tisch').hidden = true; wach(); };
const typ = c => { if (c.zu) return 'k'; const t = SF.vorn(K.get(c.id)?.typ || ''); return /Creature/.test(t) || (c.marke && !c.id && c.pt) ? 'k' : /Land/.test(t) ? 'l' : 'a'; };
const FARBE = { W: '#b9a863', U: '#3b7cab', B: '#5b4c63', R: '#b04a33', G: '#3d7a4f' };
const aktuell = c => { const w = (c.eff || c.bis || c.dmg) && C.werte(c, K); return w ? `<b class="p">${w.st}/${w.wd - (c.dmg || 0)}</b>` : ''; };
const zeichne = c => `<div class="k ${c.tap ? 't' : ''} ${c.zu ? 'zu' : ''} ${c.foil ? 'foil' : ''}" data-u="${esc(c.u)}" role="button" aria-label="${esc(wie(c))}${c.tap ? `, ${tx('getappt')}` : ''}">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}${aktuell(c) || (c.m && (Object.keys(c.m).length || c.notiz)) ? `<span class="mk">${aktuell(c)}${c.m?.plus ? `<b class="p">+${c.m.plus}/+${c.m.plus}</b>` : ''}${c.m?.minus ? `<b class="m">−${c.m.minus}/−${c.m.minus}</b>` : ''}${c.m?.treue ? `<b>♦${c.m.treue}</b>` : ''}${c.m?.marke ? `<b>${c.m.marke}</b>` : ''}${c.notiz ? '<b>✎</b>' : ''}</span>` : ''}</div>`;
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
  const stapel = [...S.st, ...rest.flatMap(p => P.leute[p]?.pub?.st || [])], mein = dran === ich.pid, fortDran = !mein && !P.leute[dran]?.da;
  el.innerHTML = `<div class="kopf ${rest.length > 3 ? 'viele' : ''}" data-r="kopf"><button data-a="spMenue" aria-label="${tx('Menü')}">☰</button>${rest.map(p => { const l = P.leute[p] || {}, q = l.pub; return `<button class="sp ${p === gegner ? 'an' : ''} ${p === dran ? 'dran' : ''} ${l.da && !l.aus ? '' : 'aus'}" data-a="${p === gegner ? 'gegInfo' : 'gegWahl'}" data-p="${p}"><span><span class="leb">${q?.leben ?? '–'}</span> <span class="nm">${esc(l.name || '?')}</span></span><small>${q ? `${tx('Hand')} ${q.hand} · ${tx('Bib')} ${q.lib} · ${tx('Fried')} ${q.gy.length}${q.gift ? ` · ${tx('Gift')} ${q.gift}` : ''}` : tx('noch nicht da')}${l.da ? '' : ` · ${tx('getrennt')}`}${l.aus ? ` · ${tx('ausgeschieden')}` : ''}</small></button>`; }).join('') || `<span class="klein">${tx('Probepartie')}</span>`}</div>
  <div class="brett geg">${g?.pub?.bf.length ? brett(g.pub.bf, true) : `<p class="hin">${g ? tx('{name} hat noch nichts auf dem Spielfeld.', { name: esc(g.name) }) : tx('Hier liegt sonst das Feld deines Gegners.')}</p>`}</div>
  <div class="mitte">${stapel.length ? `<div class="stapel">${stapel.map(zeichne).join('')}</div>` : ''}<button class="was" data-a="verlauf">${esc(P.log.at(-1) || '')}</button>${stand !== 'offen' && !P.allein ? `<small class="schlecht">${tx('getrennt')}</small>` : ''}${P.comp?.ende ? `<button class="haupt" data-a="compNeu">${tx('Neue Partie')}</button>` : P.comp?.stapel ? `<button class="haupt" data-a="compStapel">${tx('Verrechnen')}</button>` : P.comp?.angriff ? `<button class="haupt" data-a="compBlock">${tx('Blocken')}</button>` : `${P.comp && mein ? `<button data-a="angreifen">${tx('Angreifen')}</button>` : ''}<button class="${mein ? 'haupt' : ''}" data-a="zugEnde" ${mein || fortDran ? '' : 'disabled'}>${mein ? tx('Zug beenden') : fortDran ? tx('Überspringen') : tx('{name} ist dran', { name: esc(werIst(dran)) })}</button>`}</div>
  <div class="brett">${S.bf.length ? brett(S.bf) : `<p class="hin">${tx('Dein Spielfeld. Tippe unten auf eine Karte, um sie auszuspielen.')}</p>`}</div>
  <div class="status" data-r="status"><button class="leb" data-a="leben"><span>${S.leben}</span><small>${tx('Leben')}</small></button><button data-a="ziehen"><span>${S.lib.length}</span><small>${tx('Ziehen')}</small></button><button data-a="bib" aria-label="${tx('Bibliothek')}"><span>⋯</span><small>${tx('Biblio.')}</small></button><button data-a="zoneAuf" data-z="gy"><span>${S.gy.length}</span><small>${tx('Friedhof')}</small></button><button data-a="zoneAuf" data-z="ex"><span>${S.ex.length}</span><small>${tx('Exil')}</small></button>${S.cz.length || S.steuer ? `<button data-a="zoneAuf" data-z="cz"><span>${S.cz.length}</span><small>${tx('Komm.')}</small></button>` : ''}<button data-a="steine"><span>＋</span><small>${tx('Token')}</small></button></div>
  <div class="hand" data-r="hand">${S.hand.map(zeichne).join('') || `<p class="klein" style="margin:auto">${tx('Keine Karten auf der Hand')}</p>`}</div>`;
  el.querySelectorAll('[data-r]').forEach(x => { x.scrollLeft = roll.get(x.dataset.r) || 0; });
}
// kurz tippen: tappen oder Karte öffnen, lange drücken: alle Aktionen
{
  const el = $('#tisch'), frei = () => { clearTimeout(druecken?.t); druecken = null; if (spaeter) { spaeter = false; male(); } };
  el.addEventListener('pointerdown', e => { const k = e.target.closest('.k'); if (!k || druecken) return; const d = druecken = { u: k.dataset.u, x: e.clientX, y: e.clientY }; d.t = setTimeout(() => { if (druecken !== d) return; frei(); navigator.vibrate?.(25); karteAuf(d.u); }, 430); });
  el.addEventListener('pointermove', e => { if (druecken && Math.hypot(e.clientX - druecken.x, e.clientY - druecken.y) > 10) frei(); });
  el.addEventListener('pointerup', () => { const d = druecken; if (!d) return; frei(); const [z] = T.wo(P.S, d.u); if (z === 'bf') { const c = T.karte(P.S, d.u); tu(c.tap ? tx('enttappt {karte}.', { karte: wie(c) }) : tx('tappt {karte}.', { karte: wie(c) }), () => { c.tap = c.tap ? 0 : 1; if (c.tap) c.frei = 1; else delete c.frei; }); } else setTimeout(() => karteAuf(d.u)); });
  el.addEventListener('pointercancel', frei); el.addEventListener('contextmenu', e => e.preventDefault());
}
const kopfKarte = c => { const k = K.get(c.id); return `<div class="gross">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}</div><h2>${esc(wie(c))}</h2>${k && !c.zu ? `<p class="klein">${mana(k.kosten)} ${esc(k.pt)}${c.eff || c.bis || c.dmg ? ` → ${esc(aktuell(c).replace(/<[^>]*>/g, ''))}` : ''}</p>` : ''}${c.zu ? '' : kartentext(c.id)}${c.notiz ? `<p>${tx('Notiz')}: ${esc(c.notiz)}</p>` : ''}`; };
const zaehler = (n, a, w) => `<div class="zaehl"><span>${n}</span><button data-b="z" data-k="${a}" data-d="-1" aria-label="${n}: ${tx('weniger')}">−</button><b>${w || 0}</b><button data-b="z" data-k="${a}" data-d="1" aria-label="${n}: ${tx('mehr')}">+</button></div>`;
function karteAuf(u, zurueck) {
  $('#blatt').dataset.ab = Date.now() + 400;
  const c = T.karte(P.S, u), [z] = T.wo(P.S, u);
  if (!c && P.comp) { const p = Object.keys(P.comp.bots).find(p => T.karte(P.comp.bots[p], u)); if (p) botKarte(p, u); return; }
  if (!c) { const f = Object.values(P.leute).flatMap(l => l.pub ? OFFEN.flatMap(q => l.pub[q]) : []).find(x => x.u === u); if (f) zeigBlatt(kopfKarte(f)); return; }
  const k = K.get(c.id), zauber = k && /^(Instant|Sorcery)|(Instant|Sorcery)$/.test(SF.vorn(k.typ).split(' — ')[0]), feld = z === 'bf', kn = (b, t, kl = '') => `<button data-b="${b}" class="${kl}">${t}</button>`;
  const nach = (q, unten) => () => { schliess(); schieb(u, q, unten); zurueck?.(); };
  const wahl = []; if (z !== 'bf') { const aus = z === 'hand' || z === 'cz', sp = (ziel, t) => `<button data-b="spiel" data-z="${ziel}" class="haupt">${t}</button>`;
    if (zauber) wahl.push(aus ? sp('st', tx('Ausspielen (Stapel)')) : kn('st', tx('Ausspielen (Stapel)'), 'haupt'), kn('bf', tx('Aufs Spielfeld'))); else wahl.push(aus ? sp('bf', tx('Ausspielen')) : kn('bf', tx('Aufs Spielfeld'), 'haupt')); if (z === 'hand') wahl.push(kn('zu', tx('Verdeckt ausspielen'))); }
  if (z !== 'gy') wahl.push(kn('gy', z === 'st' ? tx('Erledigt, auf den Friedhof') : z === 'hand' ? tx('Abwerfen') : tx('Friedhof'), z === 'st' ? 'haupt' : '')); if (z !== 'hand') wahl.push(kn('hand', tx('Auf die Hand'))); if (z !== 'ex') wahl.push(kn('ex', tx('Exil'))); const mz1 = z === 'hand' && P.S.mull && P.S.hand.length > 7 - P.S.mull, bibKn = kn('oben', tx('Auf die Bibliothek')) + kn('unten', tx('Unter die Bibliothek'));
  if (mz1) wahl.push(bibKn); else wahl.push(kn('mehr', tx('Mehr …'))); if (c.chef && z !== 'cz') wahl.push(kn('cz', tx('Kommandozone')));
  if (feld) { wahl.push(kn('kopie', tx('Kopie als Spielstein')), kn('notiz', tx('Notiz'))); if (k?.rueck) wahl.push(kn('dreh', tx('Umdrehen'))); if (c.zu) wahl.push(kn('auf', tx('Aufdecken'), 'haupt')); if (!P.comp) for (const p of andere()) if (P.leute[p].da) wahl.push(`<button data-b="geben" data-p="${p}">${tx('An {name} geben', { name: esc(P.leute[p].name) })}</button>`); }
  if (z === 'hand' && andere().length && !P.comp) wahl.push(kn('zeig', tx('Den anderen zeigen')));
  if (feld && P.comp && /Aura|Equipment/.test(k?.typ)) wahl.unshift(kn('an', tx('Anlegen an …'), 'haupt'));
  zeigBlatt(kopfKarte({ ...c, zu: 0 }) + (feld ? zaehler(tx('+1/+1-Marken'), 'plus', c.m.plus) + zaehler(tx('−1/−1-Marken'), 'minus', c.m.minus) + (/Planeswalker/.test(k?.typ) ? zaehler(tx('Loyalität'), 'treue', c.m.treue) : '') + zaehler(tx('Andere Marken'), 'marke', c.m.marke) : '') + `<div class="reihe">${wahl.join('')}</div>`, {
    mehr: e => { e.outerHTML = bibKn; },
    spiel: e => spielen(u, e.dataset.z, zurueck),
    bf: nach('bf'), st: nach('st'), gy: nach('gy'), ex: nach('ex'), hand: nach('hand'), cz: nach('cz'), oben: nach('lib'), unten: nach('lib', true),
    zu: () => { schliess(); tu(tx('spielt eine Karte verdeckt aus.'), S => { T.bewege(S, u, 'bf').karte.zu = 1; }); }, auf: () => { schliess(); delete c.zu; tu(tx('deckt {karte} auf.', { karte: wie(c) }), () => {}); },
    z: e => { const a = e.dataset.k, d = +e.dataset.d; tu(`${wie(c)}: ${{ plus: tx('+1/+1-Marke'), minus: tx('−1/−1-Marke'), treue: tx('Loyalität'), marke: tx('Marke') }[a]} ${d > 0 ? tx('dazu') : tx('weg')}.`, S => T.marke(S, u, a, d)); karteAuf(u, zurueck); },
    kopie: () => { schliess(); tu(tx('kopiert {karte}.', { karte: wie(c) }), S => { const n = T.spielstein(S, c); if (c.rueck) n.rueck = 1; }); }, dreh: () => { schliess(); tu(tx('dreht {karte} um.', { karte: wie(c) }), () => { c.rueck = c.rueck ? 0 : 1; }); },
    notiz: () => zeigBlatt(`<h2>${tx('Notiz zu {karte}', { karte: esc(wie(c)) })}</h2><label><span>${tx('Alle sehen sie, zum Beispiel „liegt an Serra Angel“')}</span><input id="wNotiz" maxlength="60" value="${esc(c.notiz || '')}"></label><div class="reihe"><button class="haupt" data-b="ok">${tx('Speichern')}</button></div>`, { ok: () => { const t = $('#wNotiz').value.trim(); schliess(); tu(t ? tx('notiert bei {karte}: {text}', { karte: wie(c), text: t }) : '', () => { if (t) c.notiz = t; else delete c.notiz; }); } }),
    geben: e => { const p = e.dataset.p; schliess(); if (!sende({ t: 'gib', karte: c }, p)) return melde(tx('Gerade keine Verbindung.')); tu(tx('gibt {karte} an {name}.', { karte: wie(c), name: werIst(p) }), S => T.gib(S, u)); rueck = []; },
    an: () => anlegen(u),
    zeig: () => { schliess(); sende({ t: 'zeig', ids: [c.id] }); sage(tx('zeigt {karte}.', { karte: wie(c) })); male(); },
  });
}
/** Aus Hand oder Kommandozone ausspielen: Mana bezahlen. Selbst getappte Länder zählen zuerst. */
function spielen(u, ziel, zurueck) {
  const c = T.karte(P.S, u), [von] = T.wo(P.S, u), k = K.get(c.id), steuer = von === 'cz' && c.chef ? 2 * P.S.steuer : 0;
  const fertig = vorher => { schliess(); schieb(u, ziel, false, vorher); zurueck?.(); };
  const zahle = S => { const frei = S.bf.filter(x => x.frei && x.tap); frei.forEach(x => { x.tap = 0; });
    const ok = C.zahle(S, K, k?.kosten || '', steuer); frei.forEach(x => { if (ok && x.tap) delete x.frei; else x.tap = 1; }); return ok; };
  if (zahle(structuredClone(P.S))) return fertig(zahle);
  zeigBlatt(`<h2>${tx('Nicht genug Mana')}</h2><p>${mana(k?.kosten || '')}${steuer ? ` + ${steuer}` : ''}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Zurück')}</button><button data-b="trotzdem">${tx('Trotzdem ausspielen')}</button></div>`, { trotzdem: () => fertig() });
}
/** Aura oder Ausrüstung an eine Kreatur legen, damit der Computer die Werte mitrechnet */
function anlegen(u) {
  const c = T.karte(P.S, u), ziele = W.kreaturenVon(W.welt(welt(), P.S), [ich.pid, ...Object.keys(P.comp.bots)]);
  zeigBlatt(`<h2>${tx('Anlegen an …')}</h2><div class="reihe">${ziele.map(x => `<button data-b="k" data-u="${esc(x.c.u)}">${esc(wie(x.c))} (${esc(werIst(x.pid))})</button>`).join('')}<button data-b="los">${tx('Lösen')}</button></div>`, {
    k: e => { const x = ziele.find(x => x.c.u === e.dataset.u); schliess(); tu(tx('legt {karte} an {ziel} an.', { karte: wie(c), ziel: wie(x.c) }), () => { c.an = x.c.u; }); },
    los: () => { schliess(); tu(tx('löst {karte}.', { karte: wie(c) }), () => { delete c.an; }); } });
}
function zoneBlatt(titel, liste, extra = '', tun = {}) { const l = liste(); zeigBlatt(`<h2>${titel}</h2>${l.length ? `<div class="gitter">${l.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id)}${esc(wie(c))}</button>`).join('')}</div>` : `<p>${tx('Leer.')}</p>`}<div class="reihe">${extra}<button data-b="zu">${tx('Schließen')}</button></div>`, { k: e => karteAuf(e.dataset.u, () => zoneBlatt(titel, liste, extra, tun)), ...tun }); }
function bibliothek() {
  const S = P.S, n = () => Math.max(1, Math.min(99, parseInt($('#wN').value, 10) || 1));
  zeigBlatt(`<h2>${tx('Bibliothek')} (${S.lib.length})</h2><label><span>${tx('Wie viele Karten?')}</span><input id="wN" type="number" inputmode="numeric" min="1" max="99" value="1"></label><div class="reihe"><button class="haupt" data-b="zieh">${tx('Ziehen')}</button><button data-b="oben">${tx('Oberste ansehen')}</button><button data-b="muehle">${tx('Auf den Friedhof')}</button></div><h3>${tx('Ganze Bibliothek')}</h3><div class="reihe"><button data-b="such">${tx('Durchsuchen')}</button><button data-b="misch">${tx('Mischen')}</button></div>`, {
    zieh: () => { const a = n(); schliess(); tu(tx('zieht {n}.', { n: mzk(a) }), s => T.zieh(s, a)); }, muehle: () => { const a = n(); schliess(); tu(tx('legt {n} von der Bibliothek auf den Friedhof.', { n: mzk(a) }), s => T.muehle(s, a)); },
    oben: () => { const a = n(), us = new Set(P.S.lib.slice(0, a).map(c => c.u)); sage(tx('sieht sich die obersten {n} Karten an.', { n: a })); male(); zoneBlatt(tx('Oberste Karten, links zuerst'), () => P.S.lib.filter(c => us.has(c.u))); },
    such: () => { sage(tx('durchsucht die Bibliothek.')); male(); zoneBlatt(tx('Bibliothek'), () => [...P.S.lib].sort((a, b) => wie(a).localeCompare(wie(b))), `<button class="haupt" data-b="misch">${tx('Fertig und mischen')}</button>`, { misch }); }, misch });
}
const misch = () => { schliess(); tu(tx('mischt die Bibliothek.'), S => T.mische(S.lib)); };
async function steine() {
  const ids = [...new Set([...P.S.lib, ...P.S.hand, ...P.S.bf, ...P.S.gy, ...P.S.ex, ...P.S.cz].flatMap(c => K.get(c.id)?.marken || []))];
  const mal = l => zeigBlatt(`<h2>${tx('Spielstein erzeugen')}</h2><div class="gitter">${l.map(i => `<button data-b="k" data-i="${i}">${kbild(i, 'small')}${esc(K.get(i)?.name)} ${esc(K.get(i)?.pt)}</button>`).join('')}</div><label style="margin-top:12px"><span>${tx('Bei Scryfall suchen')}</span><input id="wSuch" placeholder="${tx('z. B. Soldier')}" autocomplete="off"></label><button data-b="such">${tx('Suchen')}</button><h3>${tx('Eigener Spielstein')}</h3><label><span>${tx('Name')}</span><input id="wName" maxlength="40" value="${tx('Spielstein')}"></label><label><span>${tx('Stärke und Widerstand')}</span><input id="wPt" maxlength="9" value="1/1"></label><label><span>${tx('Farbe')}</span><select id="wF"><option value="">${tx('Farblos')}</option><option value="W">${tx('Weiß')}</option><option value="U">${tx('Blau')}</option><option value="B">${tx('Schwarz')}</option><option value="R">${tx('Rot')}</option><option value="G">${tx('Grün')}</option></select></label><button class="haupt" data-b="eigen">${tx('Erzeugen')}</button>`, {
    k: e => { const k = K.get(e.dataset.i); schliess(); tu(tx('erzeugt {name}.', { name: k?.name || tx('einen Spielstein') }), S => T.spielstein(S, { id: e.dataset.i })); }, eigen: () => { const x = { name: $('#wName').value.trim() || tx('Spielstein'), pt: $('#wPt').value.trim(), farbe: $('#wF').value }; schliess(); tu(tx('erzeugt {name}.', { name: `${x.name} ${x.pt}` }), S => T.spielstein(S, x)); },
    such: async () => { const t = $('#wSuch').value.trim(); if (!t) return; try { const r = await SF.sucheMarken(t); if (r.length) mal(r.map(k => k.id)); else melde(tx('Keinen Spielstein gefunden.')); } catch (e) { melde(e.message); } } });
  mal(ids.filter(i => K.has(i))); if (ids.some(i => !K.has(i))) SF.sorgeFuer(ids).then(() => { if ($('#blatt').open && $('#wSuch') && !$('#wSuch').value && !$('#blatt').contains(document.activeElement?.closest('input'))) mal(ids.filter(i => K.has(i))); }).catch(() => {});
}
function leben() {
  const S = P.S, um = (f, t) => { tu(t, f); leben(); };
  zeigBlatt(`<h2>${tx('Leben')}</h2><div class="code" style="letter-spacing:0">${S.leben}</div><div class="reihe">${[-10, -5, -1, 1, 5, 10].map(d => `<button data-b="l" data-d="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>${zaehler(tx('Giftmarken'), 'gift', S.gift)}${P.leben === 40 ? andere().map(p => zaehler(tx('Kommandeursschaden von {name}', { name: esc(werIst(p)) }), p, S.chef[p])).join('') + zaehler(tx('Kommandeur gespielt'), 'steuer', S.steuer) : ''}<div class="reihe"><button class="haupt" data-b="zu">${tx('Fertig')}</button></div>`, {
    l: e => { const d = +e.dataset.d; um(s => { s.leben += d; }, tx('hat jetzt {n} Leben.', { n: S.leben + d })); }, z: e => { const a = e.dataset.k, d = +e.dataset.d; if (a === 'gift' || a === 'steuer') um(s => { s[a] = Math.max(0, s[a] + d); }, a === 'gift' ? tx('hat jetzt {n} Giftmarken.', { n: Math.max(0, S.gift + d) }) : ''); else um(s => { const alt = s.chef[a] || 0, neu = Math.max(0, alt + d); s.chef[a] = neu; s.leben -= neu - alt; }, tx('bekommt Kommandeursschaden von {name}: {n}.', { name: werIst(a), n: Math.max(0, (S.chef[a] || 0) + d) })); } });
}
function gegInfo(p) { const l = P.leute[p], q = l?.pub; if (!q) return; const teil = (n, a) => a.length ? `<h3>${n} (${a.length})</h3><div class="gitter">${a.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id, 'small')}${esc(wie(c))}</button>`).join('')}</div>` : ''; zeigBlatt(`<h2>${esc(l.name)}</h2><p>${q.leben} ${tx('Leben')} · ${mz(q.hand, tx('Handkarte'), tx('Handkarten'))} · ${tx('{n} in der Bibliothek', { n: q.lib })}${q.gift ? ` · ${q.gift} ${tx('Gift')}` : ''}${q.steuer ? ` · ${tx('Kommandeur {n}× gespielt', { n: q.steuer })}` : ''}</p>${Object.entries(q.chef).filter(x => x[1]).map(([v, n]) => `<p>${tx('{n} Kommandeursschaden von {name}', { n, name: esc(werIst(v)) })}</p>`).join('')}${teil(tx('Kommandozone'), q.cz)}${teil(tx('Friedhof'), q.gy)}${teil(tx('Exil'), q.ex)}${P.comp ? `<p class="klein">${tx('Stärke')}: ${C.STUFEN[P.comp.bots[p].stufe || 2]}${P.comp.decks?.[p] ? ` · Deck: ${esc(P.comp.decks[p])}` : ''}</p>${zaehler(tx('Leben'), 'leben', q.leben)}<div class="reihe"><button data-b="zieh">${tx('Zieht eine Karte')}</button><button data-b="ab">${tx('Wirft eine zufällige Karte ab')}</button></div>` : ''}<div class="reihe"><button data-b="zu">${tx('Schließen')}</button></div>`, { k: e => karteAuf(e.dataset.u), z: e => { P.comp.bots[p].leben += +e.dataset.d; notiz(`${l.name} ${tx('hat jetzt {n} Leben.', { n: P.comp.bots[p].leben })}`); nach(); gegInfo(p); }, ab: () => { const S = P.comp.bots[p]; if (S.hand.length) { T.bewege(S, S.hand[T.zufall(S.hand.length)].u, 'gy'); notiz(`${l.name} ${tx('wirft eine Karte ab.')}`); } nach(); gegInfo(p); }, zieh: () => { const S = P.comp.bots[p]; if (!T.zieh(S)) S.leer = 1; notiz(`${l.name} ${tx('zieht eine Karte.')}`); nach(); gegInfo(p); } }); }
function menue() {
  zeigBlatt(`<h2>${tx('Menü')}</h2><div class="reihe"><button data-b="undo" ${rueck.length ? '' : 'disabled'}>${tx('Letzten Schritt zurück')}</button><button data-b="ent">${tx('Alles enttappen')}</button><button data-b="w20">${tx('Würfel W20')}</button><button data-b="w6">${tx('Würfel W6')}</button><button data-b="muenze">${tx('Münze werfen')}</button>${andere().length && !P.comp ? `<button data-b="hand">${tx('Ganze Hand zeigen')}</button>` : ''}<button data-b="mull">Mulligan</button>${P.comp || P.allein ? '' : `<button data-b="erg">${tx('Ergebnis eintragen')}</button>`}${P.host || P.allein ? `<button data-b="neu">${tx('Neue Partie')}</button>` : ''}<button data-b="raus">${tx('Zur App zurück')}</button><button class="weg" data-b="ende">${tx('Partie verlassen')}</button></div>${P.allein ? '' : `<p class="klein" style="margin-top:12px">${tx('Code der Partie')}: ${P.code}</p>`}`, {
    undo: () => { schliess(); const a = rueck.pop(); if (a) { P.S = JSON.parse(a); sage(tx('nimmt den letzten Schritt zurück.')); zeigMich(); stand2(); sichern(); male(); } }, ent: () => { schliess(); tu(tx('enttappt alles.'), T.enttappe); }, mull: mulligan,
    erg: ergebnisBlatt,
    w20: () => wurf(tx('würfelt {n} (W20).', { n: T.zufall(20) + 1 })), w6: () => wurf(tx('würfelt {n} (W6).', { n: T.zufall(6) + 1 })), muenze: () => wurf(tx('wirft eine Münze: {seite}.', { seite: T.zufall(2) ? tx('Kopf') : tx('Zahl') })),
    hand: () => { schliess(); sende({ t: 'zeig', ids: P.S.hand.map(c => c.id) }); sage(tx('zeigt die ganze Hand.')); male(); }, neu: () => zeigBlatt(`<h2>${tx('Neue Partie mit denselben Leuten?')}</h2><p>${tx('Alle bekommen eine neue Starthand.')}</p><div class="reihe"><button class="haupt" data-b="ok">${tx('Neu starten')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => { if (P.comp) { schliess(); compNeu(); } else los(); } }), raus: () => { schliess(); $('#tisch').hidden = true; wach(); app.zeig('spielen'); }, ende: verlassen });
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
  los, verlassen, tischAuf: zeigTisch, spMenue: menue, leben, bib: bibliothek, steine, ziehen: () => { if (P.S.lib.length) tu(tx('zieht eine Karte.'), S => T.zieh(S)); else melde(tx('Die Bibliothek ist leer.')); },
  zoneAuf: e => { const z = e.dataset.z; zoneBlatt(T.ZONEN[z], () => P.S[z]); }, gegWahl: e => { gegner = e.dataset.p; male(); }, gegInfo: e => gegInfo(e.dataset.p),
  verlauf: () => zeigBlatt(`<h2>${tx('Verlauf')}</h2><div class="verlauf">${[...P.log].reverse().map(t => `<p>${esc(t)}</p>`).join('')}</div>`),
  compStart, compNeu, compBlock: blockBlatt, angreifen: angriffBlatt,
  compStapel: stapelBlatt, zugEnde: () => { if (P.comp) { if (dran() === ich.pid && !P.comp.ende) zugWeiter(); return; } if (!P.allein && stand !== 'offen') return melde(tx('Gerade keine Verbindung. Ich versuche es weiter.')); let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.reihe[i] !== ich.pid && !P.leute[P.reihe[i]]?.da); const z = { nr: P.zug.nr + 1, i }; if (!P.allein) sende({ t: 'zug', zug: z }); neuerZug(z); male(); },
};
