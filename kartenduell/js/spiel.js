// Oberfläche der Partie: Lobby, Tisch und die Nachrichten zwischen den Handys.
import { hol, leg } from './speicher.js';
import * as SF from './scryfall.js';
import * as T from './tisch.js';
import * as C from './computer.js';
import * as CD from './compdecks.js';
import { formatVon } from './regeln.js';
import { Netz, neuerCode, codeSauber } from './netz.js';
import { $, esc, melde, zeigBlatt, schliess, kbild, mana, mz, kopier } from './ui.js';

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
}
const deck = () => app.decks().find(d => d.id === deckId), spielbar = d => d?.karten.filter(x => x.zone !== 'side').reduce((a, x) => a + x.n, 0) || 0;
const werIst = pid => pid === ich.pid ? ich.name || 'Du' : P?.leute[pid]?.name || 'Mitspieler';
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
    return `<fieldset class="gegwahl"><legend>Computer ${i + 1}</legend><select id="spGeg${i}" data-geg="${i}" aria-label="Deck von Computer ${i + 1}"><optgroup label="Deine Decks">${ds.map(x => opt(x.id, x.name, w)).join('')}</optgroup><optgroup label="Decks des Computers">${opt('z', 'Zufällig', w)}${CD.DECKS.map(x => opt('k:' + x.id, x.name, w)).join('')}</optgroup></select><select id="spStufe${i}" data-stufe="${i}" aria-label="Stärke von Computer ${i + 1}">${Object.entries(C.STUFEN).map(([n, t]) => opt(n, t, String(st))).join('')}</select></fieldset>`;
  };
  return `<div class="feld"><h2>Gegen den Computer</h2><label><span>Wie viele Computergegner?</span><select id="spGegN">${Array.from({ length: MAX_GEGNER }, (_, i) => `<option ${i + 1 === wahl.n ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>${Array.from({ length: wahl.n }, (_, i) => feld(i)).join('')}<button class="haupt" data-a="compStart" style="width:100%">Spiel starten</button><p class="klein" style="margin:10px 0 0">Jeder startet mit ${startLeben(d)} Leben. Der Computer versteht keine Kartentexte, Wirkungen handelst du ab. Seine eigenen Decks brauchen beim ersten Mal Internet.</p></div>`;
}
const zufallsDeck = d => { const l = CD.DECKS.filter(x => CD.istCommander(x) === (formatVon(d) === 'commander')); return l[T.zufall(l.length)]; };
/** Wahl -> Deckliste je Gegner; Computerdecks werden bei Bedarf geladen */
async function gegnerDecks(wahlen, d) {
  const decks = [];
  for (const w of wahlen) {
    const fertig = w === 'z' ? zufallsDeck(d) : CD.DECKS.find(x => 'k:' + x.id === w);
    if (!fertig) { const x = app.decks().find(x => x.id === w && spielbar(x)) || d; decks.push({ name: x.name, karten: x.karten }); continue; }
    let r; try { r = await CD.baue(fertig, K, n => { melde('Karten für das Computerdeck werden geladen …', 30000); return SF.sammelAbruf(n.map(name => ({ name }))); }); }
    catch { throw Error(`„${fertig.name}“ braucht beim ersten Mal Internet. Verbinde dich oder wähle eines deiner Decks.`); }
    decks.push({ name: fertig.name, karten: r.karten });
    melde(r.ersetzt ? `${mz(r.ersetzt, 'Karte', 'Karten')} aus „${fertig.name}“ nicht gefunden und durch Standardländer ersetzt.` : `${fertig.name} ist bereit.`, r.ersetzt ? 6000 : 1500);
  }
  return decks;
}
async function compStart() {
  const d = deck(); if (!spielbar(d)) return melde('Wähle zuerst ein Deck.');
  const w = Array.from({ length: wahl.n }, (_, i) => wahl.decks[i] || d.id), stufen = Array.from({ length: wahl.n }, (_, i) => wahl.stufen[i] || 2);
  if (laedt) return; laedt = true;
  try { const decks = await gegnerDecks(w, d); neueP('', true); P.allein = true; P.comp = { wahl: w, stufen }; await spielLos(decks); } catch (e) { melde(e.message, 8000); } finally { laedt = false; }
}
/** neue Partie mit derselben Wahl */
async function compNeu() {
  const p = P, d = deck(); if (!spielbar(d)) return melde('Wähle zuerst ein Deck.');
  if (laedt) return; laedt = true;
  try { const decks = await gegnerDecks(p.comp.wahl, d); if (P === p) await spielLos(decks); } catch (e) { melde(e.message, 8000); } finally { laedt = false; }
}
async function spielLos(decks) {
  const p = P, d = deck(), ids = [d, ...decks].flatMap(x => x.karten.map(y => y.id));
  try { await SF.sorgeFuer(ids); } catch { /* ohne Netz reicht, was gespeichert ist */ }
  if (P !== p) return;
  if (ids.some(i => !K.has(i))) melde('Für manche Karten fehlen die Daten. Der Computer kann sie nicht ausspielen.', 6000);
  p.leben = startLeben(d); p.leute = {}; p.comp = { wahl: p.comp.wahl, stufen: p.comp.stufen, decks: {}, bots: {}, phase: '', angriff: null, ende: '' };
  decks.forEach((x, i) => { const pid = `c${i + 1}`, S = C.neu(pid, x.karten, p.leben, K); S.stufe = p.comp.stufen?.[i] || 2; p.comp.bots[pid] = S; p.comp.decks[pid] = x.name; p.leute[pid] = { name: `Computer ${i + 1}`, da: true, pub: null }; });
  beginn(Math.random().toString(36).slice(2, 10), T.mische([ich.pid, ...Object.keys(p.comp.bots)]), { nr: 0, i: 0 });
  pub(); if (p.reihe[0] !== ich.pid) p.comp.phase = 'anfang'; sichern(); male(); weiter();
}
const zustaende = () => ({ [ich.pid]: P.S, ...P.comp.bots });
const pub = () => { for (const [p, S] of Object.entries(P.comp.bots)) P.leute[p].pub = T.offen(S); };
/** wer ist ausgeschieden, ist die Partie vorbei? */
function stand2() {
  if (!P?.comp || !P.S) return;
  for (const [p, S] of Object.entries(P.comp.bots)) { const l = P.leute[p], grund = C.verloren(S); if (grund && !l.aus) notiz(`${l.name} ${grund} und scheidet aus.`); l.aus = grund; }
  const grund = C.verloren(P.S), ende = grund ? `Niederlage: Du ${{ 'hat keine Leben mehr': 'hast keine Leben mehr', 'hat 21 Kommandeursschaden': 'hast 21 Kommandeursschaden', 'hat 10 Giftmarken': 'hast 10 Giftmarken', 'kann nicht mehr ziehen': 'kannst nicht mehr ziehen' }[grund]}.` : Object.keys(P.comp.bots).every(p => P.leute[p].aus) ? 'Sieg: Alle Computergegner sind ausgeschieden.' : '';
  if (ende && ende !== P.comp.ende) { notiz(ende); P.comp.angriff = null; setTimeout(() => zeigBlatt(`<h2>${esc(ende)}</h2><div class="reihe"><button class="haupt" data-b="neu">Neue Partie</button><button data-b="zu">Tisch ansehen</button></div>`, { neu: () => { schliess(); compNeu(); } })); }
  P.comp.ende = ende;
}
const nach = () => { pub(); stand2(); sichern(); male(); };
const dran = () => P.reihe[P.zug.i];
function naechster() {
  let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.leute[P.reihe[i]]?.aus);
  P.comp.phase = P.reihe[i] === ich.pid ? '' : 'anfang'; neuerZug({ nr: P.zug.nr + 1, i }); nach(); weiter();
}
const weiter = () => { clearTimeout(takt); takt = setTimeout(compSchritt, window.COMP_PAUSE ?? (P?.reihe.length > 4 ? 450 : 800)); };
/** ein Schritt des Computers; jeder Schritt ist gespeichert, so geht es nach dem Neuladen weiter */
function compSchritt() {
  const c = P?.comp; if (!c || !P.S || c.ende || $('#tisch').hidden || dran() === ich.pid) return;
  if ($('#blatt').open) return weiter();
  const pid = dran(), S = c.bots[pid], l = P.leute[pid], sag = t => notiz(`${l.name} ${t}`);
  if (c.angriff) { if (gezeigt !== c.angriff) { gezeigt = c.angriff; blockBlatt(); } return; }   // nach dem Schließen geht es über „Blocken“ weiter
  if (l.aus) return naechster();
  rueck = [];
  if (c.phase === 'anfang') { C.anfang(S, !(P.zug.nr === 0 && P.reihe.length === 2)); c.phase = 'land'; }
  else if (c.phase === 'land') { const r = C.landLegen(S, K, S.stufe); if (r) sag(r.text); c.phase = 'zauber'; }
  else if (c.phase === 'zauber') {
    const r = C.zaubern(S, K, S.stufe); if (!r) c.phase = 'angriff';
    else { sag(r.text); if (r.zauber) { const k = K.get(r.karte.id); zeigBlatt(`<h2>${esc(l.name)} wirkt ${esc(C.name(r.karte, K))}</h2><div class="gross">${kbild(r.karte.id)}</div><p class="regel">${mana(k?.text)}</p><p class="klein">Handle die Wirkung selbst ab. Karten und Leben des Computers änderst du durch Antippen am Tisch.</p><div class="reihe"><button class="haupt" data-b="zu">Erledigt</button></div>`); } }
  } else if (c.phase === 'angriff') {
    const alle = zustaende(), gegner = Object.fromEntries(P.reihe.filter(p => p !== pid && !P.leute[p]?.aus).map(p => [p, alle[p]])), a = C.angriff(S, gegner, K, S.stufe);
    c.phase = 'ende';
    if (a) {
      sag(`greift ${a.ziel === ich.pid ? 'dich' : werIst(a.ziel)} an: ${a.angreifer.map(u => C.name(T.karte(S, u), K)).join(', ')}.`);
      if (a.ziel === ich.pid) { c.angriff = { von: pid, angreifer: a.angreifer }; for (const u of a.angreifer) { const x = T.karte(S, u); if (!C.werte(x, K).wachsam) x.tap = 1; } navigator.vibrate?.(60); }
      else { const D = alle[a.ziel], liste = a.angreifer.map(u => { const x = T.karte(S, u); return { c: x, w: C.werte(x, K) }; }); ergebnis(C.kampf(S, D, a.angreifer, C.blocke(D, liste, K, D.stufe, C.bedrohung(D, S, K)), K, alle), a.ziel); }
    }
  } else { C.abwerfen(S, K); return naechster(); }
  nach(); weiter();
}
function ergebnis(r, ziel) { notiz(`${r.schaden} Schaden an ${ziel === ich.pid && !ich.name ? 'dir' : werIst(ziel)}.${r.tot.length ? ` Gestorben: ${r.tot.join(', ')}.` : ''}`); }
const KAMPFWORTE = { flug: 'fliegt', reichweite: 'Reichweite', trampel: 'Trampelschaden', todes: 'Todesberührung', erst: 'Erstschlag', doppel: 'Doppelschlag', lebens: 'Lebensverknüpfung', bedrohlich: 'bedrohlich', unzerstoer: 'unzerstörbar' };
const faehig = w => Object.keys(KAMPFWORTE).filter(k => w[k]).map(k => ` · ${KAMPFWORTE[k]}`).join('');
const kampfKarte = (x, w, i) => `<div class="zeile">${x.id ? kbild(x.id, 'small') : ''}<span class="txt">${i + 1}. ${esc(C.name(x, K))}<small>${w.st}/${w.wd}${faehig(w)}</small></span></div>`;
function blockBlatt() {
  const { von, angreifer } = P.comp.angriff, A = P.comp.bots[von], liste = angreifer.map(u => T.karte(A, u)).filter(Boolean).map(c => ({ c, w: C.werte(c, K) })).filter(x => x.w), meine = C.blocker(P.S, K);
  zeigBlatt(`<h2>${esc(werIst(von))} greift dich an</h2>${liste.map((x, i) => kampfKarte(x.c, x.w, i)).join('')}<h3>Deine Blocker</h3>${meine.map(b => `<label><span>${esc(C.name(b.c, K))} (${b.w.st}/${b.w.wd}) blockt</span><select data-block="${esc(b.c.u)}"><option value="">niemanden</option>${liste.map((a, i) => C.darfBlocken(a.w, b.w) ? `<option value="${esc(a.c.u)}">${i + 1}. ${esc(C.name(a.c, K))} (${a.w.st}/${a.w.wd})</option>` : '').join('')}</select></label>`).join('') || '<p class="klein">Du hast keine ungetappte Kreatur.</p>'}<div class="reihe"><button class="haupt" data-b="ok">Schaden verrechnen</button></div>`, {
    ok: () => {
      const blocks = {}; for (const s of $('#blatt').querySelectorAll('[data-block]')) if (s.value) (blocks[s.value] ||= []).push(s.dataset.block);
      if (liste.some(a => a.w.bedrohlich && blocks[a.c.u]?.length === 1)) return melde('Bedrohliche Angreifer brauchen mindestens zwei Blocker oder keinen.');
      // die Angreifer sind schon getappt
      ergebnis(C.kampf(A, P.S, angreifer, blocks, K, zustaende()), ich.pid); P.comp.angriff = null; rueck = []; schliess(); nach(); melde(P.log.at(-1)); weiter();
    } });
}
function angriffBlatt() {
  const meine = C.blocker(P.S, K).filter(x => x.w.st > 0), ziele = Object.keys(P.comp.bots).filter(p => !P.leute[p].aus);
  if (!meine.length) return melde('Du hast keine ungetappte Kreatur mit Stärke.');
  zeigBlatt(`<h2>Angreifen</h2><label><span>Wen?</span><select id="wZiel">${ziele.map(p => `<option value="${p}" ${p === gegner ? 'selected' : ''}>${esc(werIst(p))} (${P.comp.bots[p].leben} Leben)</option>`).join('')}</select></label>${meine.map(x => `<label class="hk"><input type="checkbox" data-an="${esc(x.c.u)}"><span>${esc(C.name(x.c, K))} (${x.w.st}/${x.w.wd}${x.w.flug ? ', fliegt' : ''})</span></label>`).join('')}<div class="reihe"><button class="haupt" data-b="ok">Angriff ausführen</button><button data-b="zu">Abbrechen</button></div>`, {
    ok: () => {
      const ids = [...$('#blatt').querySelectorAll('[data-an]:checked')].map(x => x.dataset.an), ziel = $('#wZiel').value, D = P.comp.bots[ziel];
      if (!ids.length) return melde('Wähle mindestens einen Angreifer.');
      const liste = ids.map(u => { const c = T.karte(P.S, u); return { c, w: C.werte(c, K) }; }), blocks = C.blocke(D, liste, K, D.stufe, C.bedrohung(D, P.S, K));
      const text = Object.entries(blocks).map(([a, b]) => `${C.name(T.karte(D, b[0]), K)} blockt ${C.name(T.karte(P.S, a), K)}`).join(', ');
      notiz(`${ich.name || 'Du'} ${ich.name ? 'greift' : 'greifst'} ${werIst(ziel)} an: ${liste.map(x => C.name(x.c, K)).join(', ')}.${text ? ` ${text}.` : ''}`);
      ergebnis(C.kampf(P.S, D, ids, blocks, K, zustaende()), ziel); rueck = []; schliess(); nach(); zeigBlatt(`<h2>Kampf</h2><p>${esc(text || 'Keine Blocker.')}</p><p>${esc(P.log.findLast(t => /Schaden an/.test(t)))}</p><div class="reihe"><button class="haupt" data-b="zu">Weiter</button></div>`);
    } });
}
/** Karte eines Computergegners von Hand ändern, z. B. nach deinem Entfernungszauber */
function botKarte(pid, u) {
  const S = P.comp.bots[pid], c = T.karte(S, u); if (!c) return; const [z] = T.wo(S, u), kn = (b, t) => `<button data-b="${b}">${t}</button>`;
  const um = (text, f) => () => { f(); notiz(`${P.leute[pid].name}: ${C.name(c, K)} ${text}.`); schliess(); nach(); };
  zeigBlatt(kopfKarte(c) + (z === 'bf' ? zaehler('+1/+1-Marken', 'plus', c.m.plus) + zaehler('−1/−1-Marken', 'minus', c.m.minus) : '') + `<div class="reihe">${z === 'gy' ? '' : kn('gy', 'Friedhof')}${z === 'ex' ? '' : kn('ex', 'Exil')}${kn('hand', 'Auf die Hand')}${z === 'bf' ? kn('tap', c.tap ? 'Enttappen' : 'Tappen') : kn('bf', 'Aufs Spielfeld')}${c.chef && z !== 'cz' ? kn('cz', 'Kommandozone') : ''}</div>`, {
    gy: um('auf den Friedhof', () => T.bewege(S, u, 'gy')), ex: um('ins Exil', () => T.bewege(S, u, 'ex')), hand: um('auf die Hand', () => T.bewege(S, u, 'hand')), cz: um('in die Kommandozone', () => T.bewege(S, u, 'cz')), bf: um('aufs Spielfeld', () => T.bewege(S, u, 'bf')), tap: um(c.tap ? 'enttappt' : 'getappt', () => { c.tap = c.tap ? 0 : 1; }),
    z: e => { T.marke(S, u, e.dataset.k, +e.dataset.d); nach(); botKarte(pid, u); } });
}

// ---- Lobby ----
export function seite() {
  if (P?.id && P.S) return `<h1>Spielen</h1><div class="feld"><p>Deine Partie läuft noch.</p><div class="reihe"><button class="haupt" data-a="tischAuf">Zum Spieltisch</button><button class="weg" data-a="verlassen">Partie verlassen</button></div></div>`;
  const ds = app.decks().filter(spielbar), d = deck(); if (!d && ds.length) deckId = ds[0].id;
  const deckWahl = ds.length ? `<label><span>Dein Deck</span><select id="spDeck">${ds.map(x => `<option value="${x.id}" ${x.id === deckId ? 'selected' : ''}>${esc(x.name)} (${spielbar(x)})</option>`).join('')}</select></label>` : '<p>Du hast noch kein Deck. Scanne zuerst eins ein.</p><button data-a="geh" data-z="scan">Deck scannen</button>';
  if (P) {
    const leute = [ich.pid, ...Object.keys(P.leute)], fertig = Object.values(P.leute).some(l => l.da && l.bereit);
    return `<h1>${P.host ? 'Deine Partie' : 'Partie beitreten'}</h1><div class="feld">${P.host ? `<p class="klein" style="text-align:center;margin:0">Code für die anderen</p><div class="code">${P.code}</div><div class="reihe"><button class="haupt" data-a="teilen">Link teilen</button></div>` : `<p>Code <b>${P.code}</b></p>`}<p class="klein ${stand === 'fehler' ? 'schlecht' : ''}" style="margin:10px 0 0">${esc(stand === 'offen' ? P.host ? 'Die Partie ist offen. Lass die App geöffnet.' : 'Verbunden. Warte, bis die Partie gestartet wird.' : standText || 'Verbindung wird aufgebaut …')}</p></div>
    <div class="feld"><h2>Am Tisch</h2>${leute.map(p => `<div class="zeile"><span class="txt">${esc(werIst(p))}${p === ich.pid ? ' (du)' : ''}</span><small>${p === ich.pid ? spielbar(deck()) ? 'bereit' : 'ohne Deck' : !P.leute[p].da ? 'getrennt' : P.leute[p].bereit ? 'bereit' : 'wählt ein Deck'}</small></div>`).join('')}</div><div class="feld">${deckWahl}${P.host ? `<label><span>Startleben</span><select id="spLeben">${[[20, '20, normales Duell'], [40, '40, Commander'], [30, '30']].map(([n, t]) => `<option value="${n}" ${n === P.leben ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<div class="reihe">${P.host ? `<button class="haupt" data-a="los" ${fertig && spielbar(deck()) ? '' : 'disabled'}>Partie starten</button>` : ''}<button class="weg" data-a="verlassen">Verlassen</button></div></div>`;
  }
  return `<h1>Spielen</h1><div class="feld"><label><span>Dein Name am Tisch</span><input id="spName" maxlength="20" autocomplete="nickname" value="${esc(ich.name)}"></label>${deckWahl}</div>
  ${compFeld(ds)}
  <div class="feld"><h2>Mitspielen</h2><label><span>Code der Partie</span><input id="spCode" maxlength="7" autocapitalize="characters" autocomplete="off" value="${einladung()}" placeholder="z. B. K7M2QX"></label><button class="${einladung() ? 'haupt' : ''}" data-a="beitreten" style="width:100%">Beitreten</button></div>
  <div class="feld"><h2>Selbst eröffnen</h2><div class="reihe"><button class="${einladung() ? '' : 'haupt'}" data-a="eroeffnen">Partie eröffnen</button><button data-a="allein" ${ds.length ? '' : 'disabled'}>Allein ausprobieren</button></div><p class="klein" style="margin:10px 0 0">Zwei bis acht Spieler, jeder am eigenen Handy. Ihr spielt wie am echten Tisch und achtet selbst auf die Regeln.</p></div>`;
}
document.addEventListener('change', e => { const t = e.target; if (t.id === 'spDeck') { waehle(t.value); if (!P) app.zeig(); } if (t.id === 'spGegN') { wahl.n = +t.value; app.zeig(); } if (t.dataset?.geg) wahl.decks[+t.dataset.geg] = t.value; if (t.dataset?.stufe) wahl.stufen[+t.dataset.stufe] = +t.value; if (t.id === 'spLeben') { P.leben = +t.value; lage(); sichern(); } if (t.id === 'spName') { ich.name = t.value.trim().slice(0, 20); leg('ich', ich); } });
const neuZeichnen = () => { if (P?.id && P.S && !$('#tisch').hidden) male(); else if (app.sichtbar() && !['spName', 'spCode', 'spDeck', 'spLeben'].includes(document.activeElement?.id)) app.zeig(); };

// ---- Verbindung ----
function neueP(code, host) { P = { code, host, leben: 20, id: null, reihe: [], zug: { nr: 0, i: 0 }, S: null, leute: {}, log: [], deckId, allein: false }; rueck = []; }
function verbinde() {
  netz?.zu(); stand = 'verbindet'; standText = '';
  netz = new Netz(ich.pid, ich.name || 'Spieler', P.code, P.host, {
    stand(a, t) { stand = a; standText = t || ''; if (a === 'offen' && P.host === false) { bereit(); zeigMich(); } neuZeichnen(); },
    da(pid, name) { if (!T.istPid(pid)) return; const l = P.leute[pid] ||= { pub: null }; l.name = name; l.da = true; if (P.host) lage(pid); bereit(); zeigMich(); if (P.id) notiz(`${name} ist da.`); sichern(); neuZeichnen(); },
    weg(pid) { const l = P.leute[pid]; if (!l) return; l.da = false; if (P.id) notiz(`${l.name} ist getrennt.`); else delete P.leute[pid]; neuZeichnen(); },
    nachricht,
  });
}
const sende = (m, an) => netz?.sende(m, an) ?? false;
const bereit = () => { if (P && !P.allein) sende({ t: 'bereit', ok: !!spielbar(deck()) }); };
const zeigMich = () => { if (P?.S && !P.allein) sende({ t: 'pub', id: P.id, pub: T.offen(P.S) }); };
const lage = an => { if (P.host) sende({ t: 'lage', id: P.id, leben: P.leben, reihe: P.reihe, zug: P.zug }, an); };
const notiz = t => { P.log.push(t); if (P.log.length > 200) P.log.shift(); };
const sage = t => { notiz(`${ich.name || 'Du'} ${t}`); if (!P.allein) sende({ t: 'log', text: t }); };
const zugOk = z => z && Number.isInteger(z.nr) && z.nr >= 0 && Number.isInteger(z.i) && z.i >= 0 && z.i < P.reihe.length;

function nachricht(von, m) {
  if (!P || !m || !T.istPid(von)) return; const l = P.leute[von]; if (!l) return; const vomHost = !P.host && von === netz.hostPid;
  if (m.t === 'bereit') l.bereit = !!m.ok;
  else if (m.t === 'lage' && vomHost) {
    P.leben = [20, 30, 40].includes(m.leben) ? m.leben : 20;
    if (m.id && typeof m.id === 'string' && Array.isArray(m.reihe) && m.reihe.every(T.istPid)) {
      if (!m.reihe.includes(ich.pid)) { standText = ''; melde('Die Partie läuft schon. Du bist bei der nächsten dabei.'); }
      else if (P.id !== m.id) beginn(m.id.slice(0, 20), m.reihe.slice(0, 8), m.zug);
      else if (zugOk(m.zug) && m.zug.nr > P.zug.nr) neuerZug(m.zug);
    }
  } else if (m.t === 'pub' && m.id === P.id) { const p = T.sauber(m.pub); if (p) { l.pub = p; nachladen([...p.bf, ...p.gy, ...p.ex, ...p.cz, ...p.st]); } }
  else if (m.t === 'log') notiz(`${l.name} ${String(m.text).slice(0, 200)}`);
  else if (m.t === 'zug' && zugOk(m.zug) && m.zug.nr > P.zug.nr) neuerZug(m.zug);
  else if (m.t === 'gib' && P.S) { const c = T.sauberKarte(m.karte); if (c && !T.karte(P.S, c.u)) { P.S.bf.push(c); rueck = []; nachladen([c]); melde(`${l.name} gibt dir ${wie(c)}.`); zeigMich(); } }
  else if (m.t === 'zurueck' && P.S) { const c = T.sauberKarte(m.karte); if (c && c.own === ich.pid && ['gy', 'ex', 'hand', 'lib', 'cz'].includes(m.zone) && !T.karte(P.S, c.u)) { const n = { u: c.u, id: c.id, foil: c.foil, own: c.own, ...(c.chef ? { chef: 1 } : {}) }; if (m.zone === 'lib' && !m.unten) P.S.lib.unshift(n); else P.S[m.zone].push(n); rueck = []; zeigMich(); } }
  else if (m.t === 'zeig' && Array.isArray(m.ids)) { const ids = m.ids.filter(i => typeof i === 'string' && SF.UUID.test(i)).slice(0, 120); nachladen(ids.map(id => ({ id }))); zeigBlatt(`<h2>${esc(l.name)} zeigt dir</h2><div class="gitter">${ids.map(i => `<div>${kbild(i)}</div>`).join('')}</div><div class="reihe"><button class="haupt" data-b="zu">Gesehen</button></div>`); }
  sichern(); neuZeichnen();
}
let laden = Promise.resolve(); const versucht = new Set();
function nachladen(l) { const ids = l.map(c => c.id).filter(i => i && !K.has(i) && !versucht.has(i)); if (!ids.length) return; ids.forEach(i => versucht.add(i)); laden = laden.then(() => SF.sorgeFuer(ids)).then(neuZeichnen).catch(() => { ids.forEach(i => versucht.delete(i)); }); }

// ---- Ablauf ----
function beginn(id, reihe, zug) {
  const d = deck(); if (!spielbar(d)) { melde('Wähle zuerst ein Deck.'); return; }
  Object.assign(P, { id, reihe, zug: { nr: 0, i: 0 }, log: [], deckId }); if (zugOk(zug)) P.zug = { nr: zug.nr, i: zug.i }; for (const l of Object.values(P.leute)) l.pub = null;
  P.S = T.neu(ich.pid, d.karten, P.leben); rueck = []; gegner = null; notiz(reihe.length > 1 ? `${werIst(reihe[0])} beginnt.` : 'Probepartie gestartet.');
  if (reihe[P.zug.i] === ich.pid && P.zug.nr === 0 && reihe.length > 2) T.zieh(P.S); sichern(); zeigMich(); zeigTisch();
  zeigBlatt(`<h2>Deine Starthand</h2><div class="gitter">${P.S.hand.map(c => `<div>${kbild(c.id)}</div>`).join('')}</div><div class="reihe"><button class="haupt" data-b="zu">Behalten</button><button data-b="mull">Mulligan</button></div>`, { mull: mulligan });
}
function mulligan() { tu('nimmt einen Mulligan.', T.mulligan); const n = P.S.mull; zeigBlatt(`<h2>Mulligan ${n}</h2><div class="gitter">${P.S.hand.map(c => `<div>${kbild(c.id)}</div>`).join('')}</div><p class="klein">Wenn du behältst, legst du ${mz(n, 'Karte', 'Karten')} unter die Bibliothek: Karte in der Hand antippen, dann „Unter die Bibliothek“.</p><div class="reihe"><button class="haupt" data-b="zu">Behalten</button><button data-b="mull">Noch ein Mulligan</button></div>`, { mull: mulligan }); }
function neuerZug(z) { P.zug = { nr: z.nr, i: z.i }; const p = P.reihe[z.i]; notiz(`${werIst(p)} ${p === ich.pid && !ich.name ? 'bist' : 'ist'} am Zug.`); if (p === ich.pid && P.S) { T.enttappe(P.S); if (!T.zieh(P.S) && P.comp) P.S.leer = 1; rueck = []; zeigMich(); melde('Du bist dran: enttappt und eine Karte gezogen.'); navigator.vibrate?.(60); } sichern(); }
/** eigene Aktion: merken, ausführen, allen zeigen */
function tu(text, f) { rueck.push(JSON.stringify(P.S)); if (rueck.length > 30) rueck.shift(); const r = f(P.S); if (text) sage(text); zeigMich(); stand2(); sichern(); male(); return r; }
const wie = c => c.zu ? 'eine verdeckte Karte' : c.name || K.get(c.id)?.name || 'eine Karte', OFFEN = ['bf', 'st', 'gy', 'ex', 'cz'];
const WOHIN = { bf: 'aufs Spielfeld', st: 'auf den Stapel', hand: 'auf die Hand', gy: 'auf den Friedhof', ex: 'ins Exil', cz: 'in die Kommandozone', lib: 'auf die Bibliothek' };
function schieb(u, zone, unten) {
  const c = T.karte(P.S, u), [von] = T.wo(P.S, u); if (!c) return; const fremd = c.own !== ich.pid && !c.marke && zone !== 'bf' && zone !== 'st';
  if (fremd && !P.leute[c.own]?.da) return melde(`${werIst(c.own)} ist gerade getrennt. Die Karte gehört dorthin zurück.`);
  const nm = OFFEN.includes(von) || OFFEN.includes(zone) ? wie(c) : 'eine Karte', ziel = zone === 'lib' && unten ? 'unter die Bibliothek' : WOHIN[zone];
  if (zone === 'bf' || zone === 'st') delete c.zu;
  const r = tu(`legt ${nm} ${ziel}.`, S => { if (von === 'cz' && (zone === 'bf' || zone === 'st') && c.chef) S.steuer++; return T.bewege(S, u, zone, unten); });
  if (r?.fremd) { sende({ t: 'zurueck', karte: { ...r.karte, tap: 0, m: {} }, zone, unten: !!unten }, r.fremd); rueck = []; }
}

// ---- Tisch zeichnen ----
function zeigTisch() { $('#tisch').hidden = false; if (P.comp) { pub(); weiter(); } male(); wachBleiben(); }
const schlafen = () => { wach?.release?.(); window.KartenduellApp?.wach(false); };
export const tischZu = () => { $('#tisch').hidden = true; schlafen(); };
let wach; async function wachBleiben() { window.KartenduellApp?.wach(true); try { wach = await navigator.wakeLock?.request('screen'); } catch { /* nicht überall möglich */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#tisch').hidden) wachBleiben(); });
const typ = c => { if (c.zu) return 'k'; const t = SF.vorn(K.get(c.id)?.typ || ''); return /Creature/.test(t) || (c.marke && !c.id && c.pt) ? 'k' : /Land/.test(t) ? 'l' : 'a'; };
const FARBE = { W: '#b9a863', U: '#3b7cab', B: '#5b4c63', R: '#b04a33', G: '#3d7a4f' };
const zeichne = c => `<div class="k ${c.tap ? 't' : ''} ${c.zu ? 'zu' : ''} ${c.foil ? 'foil' : ''}" data-u="${esc(c.u)}" role="button" aria-label="${esc(wie(c))}${c.tap ? ', getappt' : ''}">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}${c.m && (Object.keys(c.m).length || c.notiz) ? `<span class="mk">${c.m.plus ? `<b class="p">+${c.m.plus}/+${c.m.plus}</b>` : ''}${c.m.minus ? `<b class="m">−${c.m.minus}/−${c.m.minus}</b>` : ''}${c.m.treue ? `<b>♦${c.m.treue}</b>` : ''}${c.m.marke ? `<b>${c.m.marke}</b>` : ''}${c.notiz ? '<b>✎</b>' : ''}</span>` : ''}</div>`;
const brett = (bf, oben) => { const r = { k: '', a: '', l: '' }; for (const c of bf) r[typ(c)] += zeichne(c); const z = ['k', 'a', 'l'].map(t => `<div class="r" data-r="${oben ? 'o' : 'u'}${t}">${r[t]}</div>`); return (oben ? z.reverse() : z).join(''); };
function male() {
  if (druecken) { spaeter = true; return; } const el = $('#tisch'); if (!P?.S || el.hidden) return; const S = P.S, dran = P.reihe[P.zug.i], rest = P.reihe.filter(p => p !== ich.pid);
  if (!rest.includes(gegner)) gegner = rest[0] || null; const g = gegner && P.leute[gegner], roll = new Map([...el.querySelectorAll('[data-r]')].map(x => [x.dataset.r, x.scrollLeft]));
  const stapel = [...S.st, ...rest.flatMap(p => P.leute[p]?.pub?.st || [])], mein = dran === ich.pid, fortDran = !mein && !P.leute[dran]?.da;
  el.innerHTML = `<div class="kopf ${rest.length > 3 ? 'viele' : ''}" data-r="kopf"><button data-a="spMenue" aria-label="Menü">☰</button>${rest.map(p => { const l = P.leute[p] || {}, q = l.pub; return `<button class="sp ${p === gegner ? 'an' : ''} ${p === dran ? 'dran' : ''} ${l.da && !l.aus ? '' : 'aus'}" data-a="${p === gegner ? 'gegInfo' : 'gegWahl'}" data-p="${p}"><span><span class="leb">${q?.leben ?? '–'}</span> <span class="nm">${esc(l.name || '?')}</span></span><small>${q ? `Hand ${q.hand} · Bib ${q.lib} · Fried ${q.gy.length}${q.gift ? ` · Gift ${q.gift}` : ''}` : 'noch nicht da'}${l.da ? '' : ' · getrennt'}${l.aus ? ' · ausgeschieden' : ''}</small></button>`; }).join('') || '<span class="klein">Probepartie</span>'}</div>
  <div class="brett geg">${g?.pub?.bf.length ? brett(g.pub.bf, true) : `<p class="hin">${g ? `${esc(g.name)} hat noch nichts auf dem Spielfeld.` : 'Hier liegt sonst das Feld deines Gegners.'}</p>`}</div>
  <div class="mitte">${stapel.length ? `<div class="stapel">${stapel.map(zeichne).join('')}</div>` : ''}<button class="was" data-a="verlauf">${esc(P.log.at(-1) || '')}</button>${stand !== 'offen' && !P.allein ? '<small class="schlecht">getrennt</small>' : ''}${P.comp?.ende ? '<button class="haupt" data-a="compNeu">Neue Partie</button>' : P.comp?.angriff ? '<button class="haupt" data-a="compBlock">Blocken</button>' : `${P.comp && mein ? '<button data-a="angreifen">Angreifen</button>' : ''}<button class="${mein ? 'haupt' : ''}" data-a="zugEnde" ${mein || fortDran ? '' : 'disabled'}>${mein ? 'Zug beenden' : fortDran ? 'Überspringen' : `${esc(werIst(dran))} ist dran`}</button>`}</div>
  <div class="brett">${S.bf.length ? brett(S.bf) : '<p class="hin">Dein Spielfeld. Tippe unten auf eine Karte, um sie auszuspielen.</p>'}</div>
  <div class="status" data-r="status"><button class="leb" data-a="leben"><span>${S.leben}</span><small>Leben</small></button><button data-a="ziehen"><span>${S.lib.length}</span><small>Ziehen</small></button><button data-a="bib" aria-label="Bibliothek"><span>⋯</span><small>Biblio.</small></button><button data-a="zoneAuf" data-z="gy"><span>${S.gy.length}</span><small>Friedhof</small></button><button data-a="zoneAuf" data-z="ex"><span>${S.ex.length}</span><small>Exil</small></button>${S.cz.length || S.steuer ? `<button data-a="zoneAuf" data-z="cz"><span>${S.cz.length}</span><small>Komm.</small></button>` : ''}<button data-a="steine"><span>＋</span><small>Token</small></button></div>
  <div class="hand" data-r="hand">${S.hand.map(zeichne).join('') || '<p class="klein" style="margin:auto">Keine Karten auf der Hand</p>'}</div>`;
  el.querySelectorAll('[data-r]').forEach(x => { x.scrollLeft = roll.get(x.dataset.r) || 0; });
}
// kurz tippen: tappen oder Karte öffnen, lange drücken: alle Aktionen
{
  const el = $('#tisch'), frei = () => { clearTimeout(druecken?.t); druecken = null; if (spaeter) { spaeter = false; male(); } };
  el.addEventListener('pointerdown', e => { const k = e.target.closest('.k'); if (!k || druecken) return; const d = druecken = { u: k.dataset.u, x: e.clientX, y: e.clientY }; d.t = setTimeout(() => { if (druecken !== d) return; frei(); navigator.vibrate?.(25); karteAuf(d.u); }, 430); });
  el.addEventListener('pointermove', e => { if (druecken && Math.hypot(e.clientX - druecken.x, e.clientY - druecken.y) > 10) frei(); });
  el.addEventListener('pointerup', () => { const d = druecken; if (!d) return; frei(); const [z] = T.wo(P.S, d.u); if (z === 'bf') { const c = T.karte(P.S, d.u); tu(`${c.tap ? 'enttappt' : 'tappt'} ${wie(c)}.`, () => { c.tap = c.tap ? 0 : 1; }); } else setTimeout(() => karteAuf(d.u)); });
  el.addEventListener('pointercancel', frei); el.addEventListener('contextmenu', e => e.preventDefault());
}
const kopfKarte = c => { const k = K.get(c.id); return `<div class="gross">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}</div><h2>${esc(wie(c))}</h2>${k && !c.zu ? `<p class="klein">${esc(k.typ)} ${mana(k.kosten)} ${esc(k.pt)}</p><p class="regel">${mana(k.text)}</p>` : ''}${c.notiz ? `<p>Notiz: ${esc(c.notiz)}</p>` : ''}`; };
const zaehler = (n, a, w) => `<div class="zaehl"><span>${n}</span><button data-b="z" data-k="${a}" data-d="-1" aria-label="${n} weniger">−</button><b>${w || 0}</b><button data-b="z" data-k="${a}" data-d="1" aria-label="${n} mehr">+</button></div>`;
function karteAuf(u, zurueck) {
  const c = T.karte(P.S, u), [z] = T.wo(P.S, u);
  if (!c && P.comp) { const p = Object.keys(P.comp.bots).find(p => T.karte(P.comp.bots[p], u)); if (p) botKarte(p, u); return; }
  if (!c) { const f = Object.values(P.leute).flatMap(l => l.pub ? OFFEN.flatMap(q => l.pub[q]) : []).find(x => x.u === u); if (f) zeigBlatt(kopfKarte(f)); return; }
  const k = K.get(c.id), zauber = k && /^(Instant|Sorcery)|(Instant|Sorcery)$/.test(SF.vorn(k.typ).split(' — ')[0]), feld = z === 'bf', kn = (b, t, kl = '') => `<button data-b="${b}" class="${kl}">${t}</button>`;
  const nach = (q, unten) => () => { schliess(); schieb(u, q, unten); zurueck?.(); };
  const wahl = []; if (z !== 'bf') { if (zauber) wahl.push(kn('st', 'Ausspielen (Stapel)', 'haupt'), kn('bf', 'Aufs Spielfeld')); else wahl.push(kn('bf', z === 'hand' || z === 'cz' ? 'Ausspielen' : 'Aufs Spielfeld', 'haupt')); if (z === 'hand') wahl.push(kn('zu', 'Verdeckt ausspielen')); }
  if (z !== 'gy') wahl.push(kn('gy', z === 'st' ? 'Erledigt, auf den Friedhof' : z === 'hand' ? 'Abwerfen' : 'Friedhof', z === 'st' ? 'haupt' : '')); if (z !== 'hand') wahl.push(kn('hand', 'Auf die Hand')); if (z !== 'ex') wahl.push(kn('ex', 'Exil')); wahl.push(kn('oben', 'Auf die Bibliothek'), kn('unten', 'Unter die Bibliothek')); if (c.chef && z !== 'cz') wahl.push(kn('cz', 'Kommandozone'));
  if (feld) { wahl.push(kn('kopie', 'Kopie als Spielstein'), kn('notiz', 'Notiz')); if (k?.rueck) wahl.push(kn('dreh', 'Umdrehen')); if (c.zu) wahl.push(kn('auf', 'Aufdecken', 'haupt')); if (!P.comp) for (const p of andere()) if (P.leute[p].da) wahl.push(`<button data-b="geben" data-p="${p}">An ${esc(P.leute[p].name)} geben</button>`); }
  if (z === 'hand' && andere().length && !P.comp) wahl.push(kn('zeig', 'Den anderen zeigen'));
  zeigBlatt(kopfKarte({ ...c, zu: 0 }) + (feld ? zaehler('+1/+1-Marken', 'plus', c.m.plus) + zaehler('−1/−1-Marken', 'minus', c.m.minus) + (/Planeswalker/.test(k?.typ) ? zaehler('Loyalität', 'treue', c.m.treue) : '') + zaehler('Andere Marken', 'marke', c.m.marke) : '') + `<div class="reihe">${wahl.join('')}</div>`, {
    bf: nach('bf'), st: nach('st'), gy: nach('gy'), ex: nach('ex'), hand: nach('hand'), cz: nach('cz'), oben: nach('lib'), unten: nach('lib', true),
    zu: () => { schliess(); tu('spielt eine Karte verdeckt aus.', S => { T.bewege(S, u, 'bf').karte.zu = 1; }); }, auf: () => { schliess(); delete c.zu; tu(`deckt ${wie(c)} auf.`, () => {}); },
    z: e => { const a = e.dataset.k, d = +e.dataset.d; tu(`${wie(c)}: ${{ plus: '+1/+1-Marke', minus: '−1/−1-Marke', treue: 'Loyalität', marke: 'Marke' }[a]} ${d > 0 ? 'dazu' : 'weg'}.`, S => T.marke(S, u, a, d)); karteAuf(u, zurueck); },
    kopie: () => { schliess(); tu(`kopiert ${wie(c)}.`, S => { const n = T.spielstein(S, c); if (c.rueck) n.rueck = 1; }); }, dreh: () => { schliess(); tu(`dreht ${wie(c)} um.`, () => { c.rueck = c.rueck ? 0 : 1; }); },
    notiz: () => zeigBlatt(`<h2>Notiz zu ${esc(wie(c))}</h2><label><span>Alle sehen sie, zum Beispiel „liegt an Serra Angel“</span><input id="wNotiz" maxlength="60" value="${esc(c.notiz || '')}"></label><div class="reihe"><button class="haupt" data-b="ok">Speichern</button></div>`, { ok: () => { const t = $('#wNotiz').value.trim(); schliess(); tu(t ? `notiert bei ${wie(c)}: ${t}` : '', () => { if (t) c.notiz = t; else delete c.notiz; }); } }),
    geben: e => { const p = e.dataset.p; schliess(); if (!sende({ t: 'gib', karte: c }, p)) return melde('Gerade keine Verbindung.'); tu(`gibt ${wie(c)} an ${werIst(p)}.`, S => T.gib(S, u)); rueck = []; },
    zeig: () => { schliess(); sende({ t: 'zeig', ids: [c.id] }); sage(`zeigt ${wie(c)}.`); male(); },
  });
}
function zoneBlatt(titel, liste, extra = '', tun = {}) { const l = liste(); zeigBlatt(`<h2>${titel}</h2>${l.length ? `<div class="gitter">${l.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id)}${esc(wie(c))}</button>`).join('')}</div>` : '<p>Leer.</p>'}<div class="reihe">${extra}<button data-b="zu">Schließen</button></div>`, { k: e => karteAuf(e.dataset.u, () => zoneBlatt(titel, liste, extra, tun)), ...tun }); }
function bibliothek() {
  const S = P.S, n = () => Math.max(1, Math.min(99, parseInt($('#wN').value, 10) || 1));
  zeigBlatt(`<h2>Bibliothek (${S.lib.length})</h2><label><span>Wie viele Karten?</span><input id="wN" type="number" inputmode="numeric" min="1" max="99" value="1"></label><div class="reihe"><button class="haupt" data-b="zieh">Ziehen</button><button data-b="oben">Oberste ansehen</button><button data-b="muehle">Auf den Friedhof</button></div><h3>Ganze Bibliothek</h3><div class="reihe"><button data-b="such">Durchsuchen</button><button data-b="misch">Mischen</button></div>`, {
    zieh: () => { const a = n(); schliess(); tu(`zieht ${mz(a, 'Karte', 'Karten')}.`, s => T.zieh(s, a)); }, muehle: () => { const a = n(); schliess(); tu(`legt ${mz(a, 'Karte', 'Karten')} von der Bibliothek auf den Friedhof.`, s => T.muehle(s, a)); },
    oben: () => { const a = n(), us = new Set(P.S.lib.slice(0, a).map(c => c.u)); sage(`sieht sich die obersten ${a} Karten an.`); male(); zoneBlatt('Oberste Karten, links zuerst', () => P.S.lib.filter(c => us.has(c.u))); },
    such: () => { sage('durchsucht die Bibliothek.'); male(); zoneBlatt('Bibliothek', () => [...P.S.lib].sort((a, b) => wie(a).localeCompare(wie(b))), '<button class="haupt" data-b="misch">Fertig und mischen</button>', { misch }); }, misch });
}
const misch = () => { schliess(); tu('mischt die Bibliothek.', S => T.mische(S.lib)); };
async function steine() {
  const ids = [...new Set([...P.S.lib, ...P.S.hand, ...P.S.bf, ...P.S.gy, ...P.S.ex, ...P.S.cz].flatMap(c => K.get(c.id)?.marken || []))];
  const mal = l => zeigBlatt(`<h2>Spielstein erzeugen</h2><div class="gitter">${l.map(i => `<button data-b="k" data-i="${i}">${kbild(i, 'small')}${esc(K.get(i)?.name)} ${esc(K.get(i)?.pt)}</button>`).join('')}</div><label style="margin-top:12px"><span>Bei Scryfall suchen</span><input id="wSuch" placeholder="z. B. Soldier" autocomplete="off"></label><button data-b="such">Suchen</button><h3>Eigener Spielstein</h3><label><span>Name</span><input id="wName" maxlength="40" value="Spielstein"></label><label><span>Stärke und Widerstand</span><input id="wPt" maxlength="9" value="1/1"></label><label><span>Farbe</span><select id="wF"><option value="">Farblos</option><option value="W">Weiß</option><option value="U">Blau</option><option value="B">Schwarz</option><option value="R">Rot</option><option value="G">Grün</option></select></label><button class="haupt" data-b="eigen">Erzeugen</button>`, {
    k: e => { const k = K.get(e.dataset.i); schliess(); tu(`erzeugt ${k?.name || 'einen Spielstein'}.`, S => T.spielstein(S, { id: e.dataset.i })); }, eigen: () => { const x = { name: $('#wName').value.trim() || 'Spielstein', pt: $('#wPt').value.trim(), farbe: $('#wF').value }; schliess(); tu(`erzeugt ${x.name} ${x.pt}.`, S => T.spielstein(S, x)); },
    such: async () => { const t = $('#wSuch').value.trim(); if (!t) return; try { const r = await SF.sucheMarken(t); if (r.length) mal(r.map(k => k.id)); else melde('Keinen Spielstein gefunden.'); } catch (e) { melde(e.message); } } });
  mal(ids.filter(i => K.has(i))); if (ids.some(i => !K.has(i))) SF.sorgeFuer(ids).then(() => { if ($('#blatt').open && $('#wSuch') && !$('#wSuch').value && !$('#blatt').contains(document.activeElement?.closest('input'))) mal(ids.filter(i => K.has(i))); }).catch(() => {});
}
function leben() {
  const S = P.S, um = (f, t) => { tu(t, f); leben(); };
  zeigBlatt(`<h2>Leben</h2><div class="code" style="letter-spacing:0">${S.leben}</div><div class="reihe">${[-10, -5, -1, 1, 5, 10].map(d => `<button data-b="l" data-d="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>${zaehler('Giftmarken', 'gift', S.gift)}${P.leben === 40 ? andere().map(p => zaehler(`Kommandeursschaden von ${esc(werIst(p))}`, p, S.chef[p])).join('') + zaehler('Kommandeur gespielt', 'steuer', S.steuer) : ''}<div class="reihe"><button class="haupt" data-b="zu">Fertig</button></div>`, {
    l: e => { const d = +e.dataset.d; um(s => { s.leben += d; }, `hat jetzt ${S.leben + d} Leben.`); }, z: e => { const a = e.dataset.k, d = +e.dataset.d; if (a === 'gift' || a === 'steuer') um(s => { s[a] = Math.max(0, s[a] + d); }, a === 'gift' ? `hat jetzt ${Math.max(0, S.gift + d)} Giftmarken.` : ''); else um(s => { const alt = s.chef[a] || 0, neu = Math.max(0, alt + d); s.chef[a] = neu; s.leben -= neu - alt; }, `bekommt Kommandeursschaden von ${werIst(a)}: ${Math.max(0, (S.chef[a] || 0) + d)}.`); } });
}
function gegInfo(p) { const l = P.leute[p], q = l?.pub; if (!q) return; const teil = (n, a) => a.length ? `<h3>${n} (${a.length})</h3><div class="gitter">${a.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id, 'small')}${esc(wie(c))}</button>`).join('')}</div>` : ''; zeigBlatt(`<h2>${esc(l.name)}</h2><p>${q.leben} Leben · ${mz(q.hand, 'Handkarte', 'Handkarten')} · ${q.lib} in der Bibliothek${q.gift ? ` · ${q.gift} Gift` : ''}${q.steuer ? ` · Kommandeur ${q.steuer}× gespielt` : ''}</p>${Object.entries(q.chef).filter(x => x[1]).map(([v, n]) => `<p>${n} Kommandeursschaden von ${esc(werIst(v))}</p>`).join('')}${teil('Kommandozone', q.cz)}${teil('Friedhof', q.gy)}${teil('Exil', q.ex)}${P.comp ? `<p class="klein">Stärke: ${C.STUFEN[P.comp.bots[p].stufe || 2]}${P.comp.decks?.[p] ? ` · Deck: ${esc(P.comp.decks[p])}` : ''}</p>${zaehler('Leben', 'leben', q.leben)}<div class="reihe"><button data-b="zieh">Zieht eine Karte</button></div>` : ''}<div class="reihe"><button data-b="zu">Schließen</button></div>`, { k: e => karteAuf(e.dataset.u), z: e => { P.comp.bots[p].leben += +e.dataset.d; notiz(`${l.name} hat jetzt ${P.comp.bots[p].leben} Leben.`); nach(); gegInfo(p); }, zieh: () => { const S = P.comp.bots[p]; if (!T.zieh(S)) S.leer = 1; notiz(`${l.name} zieht eine Karte.`); nach(); gegInfo(p); } }); }
function menue() {
  zeigBlatt(`<h2>Menü</h2><div class="reihe"><button data-b="undo" ${rueck.length ? '' : 'disabled'}>Letzten Schritt zurück</button><button data-b="ent">Alles enttappen</button><button data-b="w20">Würfel W20</button><button data-b="w6">Würfel W6</button><button data-b="muenze">Münze werfen</button>${andere().length && !P.comp ? '<button data-b="hand">Ganze Hand zeigen</button>' : ''}<button data-b="mull">Mulligan</button>${P.host || P.allein ? '<button data-b="neu">Neue Partie</button>' : ''}<button data-b="raus">Zur App zurück</button><button class="weg" data-b="ende">Partie verlassen</button></div>${P.allein ? '' : `<p class="klein" style="margin-top:12px">Code der Partie: ${P.code}</p>`}`, {
    undo: () => { schliess(); const a = rueck.pop(); if (a) { P.S = JSON.parse(a); sage('nimmt den letzten Schritt zurück.'); zeigMich(); sichern(); male(); } }, ent: () => { schliess(); tu('enttappt alles.', T.enttappe); }, mull: mulligan,
    w20: () => wurf(`würfelt ${T.zufall(20) + 1} (W20).`), w6: () => wurf(`würfelt ${T.zufall(6) + 1} (W6).`), muenze: () => wurf(`wirft eine Münze: ${T.zufall(2) ? 'Kopf' : 'Zahl'}.`),
    hand: () => { schliess(); sende({ t: 'zeig', ids: P.S.hand.map(c => c.id) }); sage('zeigt die ganze Hand.'); male(); }, neu: () => zeigBlatt('<h2>Neue Partie mit denselben Leuten?</h2><p>Alle bekommen eine neue Starthand.</p><div class="reihe"><button class="haupt" data-b="ok">Neu starten</button><button data-b="zu">Abbrechen</button></div>', { ok: () => { if (P.comp) { schliess(); compNeu(); } else los(); } }), raus: () => { schliess(); $('#tisch').hidden = true; schlafen(); app.zeig('spielen'); }, ende: verlassen });
}
const wurf = t => { schliess(); sage(t); melde(P.log.at(-1)); sichern(); male(); };
function los() { schliess(); const id = Math.random().toString(36).slice(2, 10), reihe = T.mische([ich.pid, ...Object.keys(P.leute).filter(p => P.leute[p].da && P.leute[p].bereit)]); if (!P.allein && reihe.length < 2) return melde('Es ist noch niemand bereit.'); beginn(id, reihe, { nr: 0, i: 0 }); lage(); zeigMich(); }
function verlassen() { zeigBlatt('<h2>Partie verlassen?</h2><p>Dein Spielfeld geht dabei verloren.</p><div class="reihe"><button class="weg" data-b="ok">Verlassen</button><button data-b="zu">Abbrechen</button></div>', { ok: () => { schliess(); netz?.zu(); netz = null; P = null; jetztSichern(); $('#tisch').hidden = true; schlafen(); if (location.hash) history.replaceState(null, '', location.pathname); app.zeig('spielen', true); } }); }
const nameDa = () => { const n = $('#spName'); if (n) ich.name = n.value.trim().slice(0, 20); leg('ich', ich); if (!ich.name) { melde('Trag zuerst deinen Namen ein.'); n?.focus(); return false; } return true; };

export const TUN = {
  eroeffnen: () => { if (!nameDa()) return; neueP(neuerCode(), true); verbinde(); sichern(); app.zeig(null, true); },
  beitreten: () => { const c = codeSauber($('#spCode').value); if (c.length !== 6) return melde('Der Code hat sechs Zeichen.'); if (!nameDa()) return; neueP(c, false); verbinde(); sichern(); app.zeig(null, true); },
  allein: () => { if (!spielbar(deck())) return; neueP('', true); P.allein = true; if ($('#spName')) ich.name = $('#spName').value.trim(); los(); },
  teilen: async () => { const url = `${location.origin}${location.pathname}#${P.code}`, text = `Spiel mit mir Magic im Kartenduell. Code: ${P.code}`; if (window.KartenduellApp) return window.KartenduellApp.teilen(`${text}\n${url}`); if (navigator.share) try { return await navigator.share({ title: 'Kartenduell', text, url }); } catch (e) { if (e.name === 'AbortError') return; } melde(await kopier(url) ? 'Link kopiert.' : url, 6000); },
  los, verlassen, tischAuf: zeigTisch, spMenue: menue, leben, bib: bibliothek, steine, ziehen: () => { if (P.S.lib.length) tu('zieht eine Karte.', S => T.zieh(S)); else melde('Die Bibliothek ist leer.'); },
  zoneAuf: e => { const z = e.dataset.z; zoneBlatt(T.ZONEN[z], () => P.S[z]); }, gegWahl: e => { gegner = e.dataset.p; male(); }, gegInfo: e => gegInfo(e.dataset.p),
  verlauf: () => zeigBlatt(`<h2>Verlauf</h2><div class="verlauf">${[...P.log].reverse().map(t => `<p>${esc(t)}</p>`).join('')}</div>`),
  compStart, compNeu, compBlock: blockBlatt, angreifen: angriffBlatt,
  zugEnde: () => { if (P.comp) { if (dran() === ich.pid && !P.comp.ende) naechster(); return; } if (!P.allein && stand !== 'offen') return melde('Gerade keine Verbindung. Ich versuche es weiter.'); let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.reihe[i] !== ich.pid && !P.leute[P.reihe[i]]?.da); const z = { nr: P.zug.nr + 1, i }; if (!P.allein) sende({ t: 'zug', zug: z }); neuerZug(z); male(); },
};
