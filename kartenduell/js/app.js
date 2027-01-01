import { hol, leg } from './speicher.js';
import * as S from './scryfall.js';
import * as D from './deutsch.js';
import * as L from './listen.js';
import * as R from './regeln.js';
import * as Lesen from './lesen.js';
import { starte as starteKamera } from './kamera.js';
import * as Spiel from './spiel.js';
import * as V from './ansicht.js';
import * as AU from './autoui.js';
import * as ER from './erklaerui.js';
import * as SA from './sammlung.js';
import * as Leben from './leben.js';
import { tx, ORT, SPRACHE, setzeSprache } from './i18n.js';
import { fachText } from './faecher.js';
import * as B from './bilanz.js';
import * as U from './update.js';
import { an as effekteAn, schalte as schalteEffekte } from './effekte.js';
import { $, esc, melde, zeigBlatt, schliess, blattStart, kbild, kname, mana, mz, mzk, kopier } from './ui.js';
import { kartentext } from './kartentext.js';

const Z = { s: 'scan', deck: null, such: '', teil: 'karten', scan: [], sammlung: [], decks: [], opt: { set: '', auch: true, ziel: 'sammlung' } };
export const decks = () => Z.decks;
const K = S.karten, neueId = () => Math.random().toString(36).slice(2, 10);
const sichere = { scan: () => leg('scan', Z.scan), sammlung: () => { D.wuensche(Z.sammlung.map(x => x.id)); return leg('sammlung', Z.sammlung); }, decks: () => { D.wuensche(Z.decks.flatMap(d => d.karten.map(x => x.id))); return leg('decks', Z.decks); }, opt: () => leg('opt', Z.opt) };
const sichern = (...w) => Promise.all(w.map(x => sichere[x]())).catch(() => melde(tx('Speichern hat nicht geklappt. Ist der Speicher des Handys voll?')));
const zahl = l => l.reduce((a, x) => a + x.n, 0);
const name = k => D.zeigName(k) || tx('Unbekannte Karte'), nameH = k => kname(k, tx('Unbekannte Karte'));
const set = k => k ? `${esc(k.setName)} · ${esc(k.set.toUpperCase())} ${esc(k.nr)}` : '';
const werte = l => { const w = S.wert(l); return `<div class="wert"><div><b>${S.euro(w.summe)}</b>${tx('Wert')}</div><div><b>${zahl(l).toLocaleString(ORT)}</b>${tx('Karten')}</div>${w.ohne ? `<div><b>${w.ohne}</b>${tx('ohne Preis')}</div>` : ''}</div>`; };

// ---- Listen ändern ----
function dazu(liste, x, n = x.n) { const g = liste.find(y => SA.gleich(y, x)); if (g) g.n += n; else liste.push({ ...x, n }); }
const proDeck = (d, x) => dazu(d.karten, { id: x.id, foil: !!x.foil, zone: x.zone || 'main', n: x.n, ...(x.proxy ? { proxy: true } : {}) });
const proSammlung = x => dazu(Z.sammlung, { id: x.id, foil: !!x.foil, lang: x.lang || '', zustand: SA.zustandNorm(x.zustand), n: x.n, ...(x.proxy ? { proxy: true } : {}) });
function neuesDeck(n) { const d = { id: neueId(), name: n || `Deck ${Z.decks.length + 1}`, karten: [], am: Date.now() }; Z.decks.unshift(d); return d; }

// ---- Ansichten ----
const SEITEN = { scan: seiteScan, sammlung: seiteSammlung, decks: () => Z.deck ? seiteDeck() : seiteDecks(), spielen: () => Spiel.seite() + Leben.feld(), hilfe: seiteHilfe };
export function zeig(s, oben) { if (s && s !== Z.s) { Z.s = s; oben = true; } if (!Z.deck) Z.frisch = null; else if (Z.s === 'decks' && Z.frisch !== Z.deck) { Z.frisch = Z.deck; auffrischen(aktDeck()); } $('#seite').innerHTML = SEITEN[Z.s](); document.querySelectorAll('#leiste button').forEach(b => { const j = b.dataset.s === Z.s; b.classList.toggle('jetzt', j); j ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); if (oben) $('#seite').scrollTop = 0; }

function zielWahl() {
  return `<label><span>${tx('Die Karten kommen in')}</span><select id="ziel"><option value="sammlung">${tx('Meine Sammlung')}</option><option value="neu">${tx('Neues Deck')}</option>${Z.decks.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>`.replace(`value="${Z.opt.ziel}"`, `value="${Z.opt.ziel}" selected`)
    + (Z.opt.ziel === 'sammlung' ? '' : `<label class="hk"><input type="checkbox" id="auch" ${Z.opt.auch ? 'checked' : ''}><span>${tx('Auch in die Sammlung legen')}</span></label>`);
}
function seiteScan() {
  const gut = Z.scan.filter(x => x.id), offen = Z.scan.length - gut.length;
  return `<h1>${tx('Karten scannen')}</h1><div class="feld">${zielWahl()}<div class="reihe"><button class="haupt" data-a="kamAuf">${tx('Kamera starten')}</button></div><p class="klein" style="margin:10px 0 0">${tx('Leg eine Karte nach der anderen in den Rahmen. Die App löst selbst aus, sobald die Karte ruhig liegt.')}</p></div>
  <div class="feld"><label><span>${tx('Oder Kartennamen eintippen')}</span><input id="tippen" autocomplete="off" autocapitalize="words" placeholder="${tx('z. B. Serra Angel')}"></label><div id="vorschlag" class="reihe"></div><button data-a="importAuf">${tx('Liste oder CSV-Datei einlesen')}</button></div>
  ${Z.scan.length ? `<div class="feld"><h2>${tx('Gescannt')}</h2>${werte(gut)}${ER.hinweis(gut, 'scan')}${offen ? `<p class="schlecht">${mz(offen, tx('Karte braucht noch deine Auswahl.'), tx('Karten brauchen noch deine Auswahl.'))}</p>` : ''}<div>${[...Z.scan].reverse().map(scanZeile).join('')}</div><div class="reihe" style="margin-top:12px"><button class="haupt" data-a="uebernehmen" ${gut.length ? '' : 'disabled'}>${tx('{n} übernehmen', { n: mzk(zahl(gut)) })}</button><button class="weg" data-a="scanLeer">${tx('Liste leeren')}</button></div></div>` : ''}`;
}
const scanZeile = x => { const k = K.get(x.id); return `<div class="zeile">${k ? kbild(x.id, 'small') : x.bild ? `<span class="kb"><img alt="" src="${x.bild}"></span>` : kbild('', 'small', 0, '?')}<button class="txt" data-a="scanKarte" data-i="${x.sid}">${k ? nameH(k) : x.stand === 'liest' ? tx('Wird gelesen …') : x.stand === 'fehler' ? tx('Nicht abgeglichen, antippen') : tx('Welche Karte ist das?')}<small>${k ? set(k) + (x.foil ? ' · Foil' : '') + (x.genau === false ? tx(' · Druck bitte prüfen') : '') : esc(x.hinweis || (x.gelesen ? tx('gelesen: {text}', { text: x.gelesen }) : ''))}</small></button><span class="preis">${x.n} × ${k ? S.euro(S.preis(x.id, x.foil)) : ''}</span></div>`; };

const gefiltert = () => SA.sortiere(Z.sammlung.filter(x => SA.sucht(x, K.get(x.id), Z.such) && SA.passt(x, K.get(x.id), Z.opt.filter)), Z.opt.sort, K, x => S.preis(x.id, x.foil));
const kachel = x => `<button data-a="sammelKarte" data-i="${Z.sammlung.indexOf(x)}">${kbild(x.id, 'small')}<b>${x.n}×</b> ${nameH(K.get(x.id))}${x.foil ? ' (Foil)' : ''}${x.proxy ? ' (Proxy)' : ''}<br>${x.proxy ? tx('ohne Wert') : S.euro(S.preis(x.id, x.foil))}${Z.opt.sort === 'fach' ? `<br>${esc(x.fach ? fachText(x.fach) : tx('einsortieren'))}` : ''}</button>`;
const gitter = l => l.slice(0, 300).map(kachel).join('') + (l.length > 300 ? `<p class="klein">${tx('Hier stehen die ersten 300 von {n}. Suche, um den Rest zu sehen.', { n: l.length })}</p>` : l.length ? '' : `<p class="klein">${tx('Nichts gefunden. Prüfe Suche und Filter.')}</p>`);
let geholt = false;
/** Altbestand: Formate und Spielhäufigkeit einmal je Sitzung nachladen */
async function nachladen() {
  if (geholt) return; geholt = true;
  const ids = [...new Set(Z.sammlung.map(x => x.id))].filter(i => S.UUID.test(i) && V.veraltet(i)); if (!ids.length) return;
  try { await S.sammelAbruf(ids.map(id => ({ id }))); if (!$('#blatt').open && !/INPUT|SELECT/.test(document.activeElement?.tagName)) zeig(); } catch { geholt = false; }
}
function seiteSammlung() {
  if (!Z.sammlung.length) return `<h1>${tx('Meine Sammlung')}</h1><div class="feld"><p>${tx('Hier ist noch nichts drin. Scanne deine Karten oder lies eine CSV-Datei aus der Kartenkiste, aus Moxfield oder ManaBox ein.')}</p><div class="reihe"><button class="haupt" data-a="geh" data-z="scan">${tx('Karten scannen')}</button><button data-a="importAuf">${tx('CSV-Datei einlesen')}</button></div></div>`;
  nachladen();
  const reiter = (t, titel) => `<button data-a="teil" data-t="${t}" class="${Z.teil === t ? 'an' : ''}" aria-pressed="${Z.teil === t}">${titel}</button>`, n = V.offen();
  const kopf = `<h1>${tx('Meine Sammlung')}</h1>${werte(Z.sammlung)}<div class="reihe" style="margin-bottom:12px">${reiter('karten', tx('Karten'))}${reiter('ein', `${tx('Einsortieren')}${n ? ` (${n})` : ''}`)}</div>`;
  if (Z.teil === 'ein') return kopf + V.seiteEin();
  return `${kopf}<div class="feld"><label><span>${tx('Suchen')}</span><input id="suche" type="search" value="${esc(Z.such)}" placeholder="${tx('Name, Typ, Set oder Notiz')}"></label><label><span>${tx('Sortieren')}</span><select id="sort">${Object.entries(SA.SORTEN).map(([k, t]) => `<option value="${k}" ${k === Z.opt.sort ? 'selected' : ''}>${t}</option>`).join('')}</select></label><div class="reihe" style="margin-bottom:8px">${V.filterKnopf()}</div><div class="reihe"><button data-a="importAuf">${tx('Einlesen')}</button><button data-a="csvRaus">${tx('Als CSV sichern')}</button><button data-a="preiseNeu">${tx('Preise erneuern')}</button><button data-a="unklarListe" data-w="sammlung">${tx('Unklare Karten')}</button></div></div><div class="gitter" id="gitter">${gitter(gefiltert())}</div>`;
}
function seiteDecks() {
  return `<h1>${tx('Meine Decks')}</h1><div class="reihe" style="margin-bottom:12px"><button class="haupt" data-a="deckNeu">${tx('Neues Deck')}</button><button data-a="importAuf">${tx('Liste einlesen')}</button></div>${Z.decks.map(d => { const erste = d.karten.find(x => x.zone === 'chef') || d.karten.find(x => !/Land/.test(K.get(x.id)?.typ || 'Land')) || d.karten[0]; return `<button class="feld" style="width:100%;text-align:start" data-a="deckAuf" data-i="${d.id}"><span class="zeile" style="padding:0">${erste ? kbild(erste.id, 'small') : kbild('', 'small', 0, tx('leer'))}<span class="txt">${esc(d.name)}<small>${mzk(zahl(d.karten))} · ${regelKurz(d)}${bilanzKurz(d) ? ` · ${bilanzKurz(d)}` : ''}</small></span><span class="preis">${S.euro(S.wert(d.karten).summe)}</span></span></button>`; }).join('') || `<p class="klein">${tx('Noch kein Deck. Leg eins an oder scanne direkt in ein neues Deck.')}</p>`}`;
}
const bilanzKurz = d => { const b = B.je(B.bilanz, d.id); return b.g + b.v ? tx('{g} gewonnen, {v} verloren', b) : ''; };
const formatName = f => R.FORMATE[f].split(' (')[0];
function regelKurz(d) {
  const f = R.formatVon(d), v = R.pruefe(d, K, f, V.verboten(d)), n = v.filter(x => !x.hinweis).length;
  return `${formatName(f)} · ${n ? `<span class="schlecht">${mz(n, tx('Verstoß'), tx('Verstöße'))}</span>` : v.length ? tx('noch nicht geprüft') : tx('regelkonform')}`;
}
function regelFeld(d) {
  const f = R.formatVon(d), v = R.pruefe(d, K, f, V.verboten(d));
  const knopf = (a, i, t) => `<button data-a="${a}" data-v="${i}">${t}</button>`, basis = j => d.karten[j].zone === 'main' && K.has(d.karten[j].id) && R.istBasis(K.get(d.karten[j].id));
  const knoepfe = (x, i) => x.tun === 'laender' ? knopf('regelLand', i, tx('Länder hinzufügen'))
    : x.tun === 'kuerzen' ? (x.idx.some(basis) ? knopf('regelBasis', i, tx('Standardländer entfernen')) : '') + knopf('regelKuerzen', i, tx('Karten auswählen'))
      : x.tun === 'weniger' ? knopf('regelWeniger', i, tx('Auf {n} reduzieren', { n: R.grenze(K.get(d.karten[x.idx[0]].id), f) })) + knopf('regelErsatz', i, tx('Ersatz suchen'))
        : x.tun === 'ersatz' ? knopf('regelErsatz', i, tx('Ersatz suchen')) : x.tun === 'chef' && x.kandidaten.length ? knopf('regelChef', i, tx('Kommandeur wählen')) : x.tun === 'zone' ? knopf('regelZone', i, tx('Ins Hauptdeck')) : '';
  return `<div class="feld"><h2>${tx('Regelprüfung')}</h2><label><span>${tx('Format')}</span><select id="format">${Object.entries(R.FORMATE).map(([k, n]) => `<option value="${k}" ${k === f ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  ${v.some(x => !x.hinweis) ? '' : v.length ? `<p class="klein">${tx('Bisher kein Verstoß gefunden.')}</p>` : `<p class="gut">${tx('Regelkonform')}</p>`}${v.map((x, i) => { const b = knoepfe(x, i); return `<div class="zeile"><div class="txt ${x.hinweis ? 'klein' : ''}">${esc(x.text)}${b ? `<div class="reihe">${b}</div>` : ''}</div></div>`; }).join('')}</div>`;
}
const GRUPPEN = [[tx('Kreaturen'), /Creature/], [tx('Planeswalker'), /Planeswalker/], [tx('Länder'), /Land/], [tx('Artefakte'), /Artifact/], [tx('Verzauberungen'), /Enchantment/], [tx('Spontanzauber'), /Instant/], [tx('Hexereien'), /Sorcery/], [tx('Andere'), /./]];
const aktDeck = () => Z.decks.find(d => d.id === Z.deck);
function seiteDeck() {
  const d = aktDeck(); if (!d) { Z.deck = null; return seiteDecks(); }
  const haupt = d.karten.filter(x => x.zone !== 'side'), chef = d.karten.filter(x => x.zone === 'chef'), side = d.karten.filter(x => x.zone === 'side'), rest = d.karten.filter(x => x.zone === 'main');
  const teile = [[tx('Kommandeur'), chef], ...GRUPPEN.map(([n, r], i) => [n, rest.filter(x => GRUPPEN.findIndex(g => g[1].test(S.vorn(K.get(x.id)?.typ) || 'x')) === i)]), [tx('Sideboard'), side]].filter(t => t[1].length);
  const kurve = Array(8).fill(0); for (const x of haupt) { const k = K.get(x.id); if (k && !/Land/.test(S.vorn(k.typ))) kurve[Math.min(7, Math.floor(k.mw))] += x.n; } const mx = Math.max(1, ...kurve);
  const zeile = x => { const k = K.get(x.id); return `<div class="zeile">${kbild(x.id, 'small')}<button class="txt" data-a="deckKarte" data-i="${d.karten.indexOf(x)}">${nameH(k)} <span>${mana(k?.kosten)}</span><small>${set(k)}${x.foil ? ' · Foil' : ''}${x.proxy ? ' · Proxy' : ''}${V.besitzText(k, felder.bedarf)}</small></button><span class="preis">${x.n} × ${x.proxy ? '–' : S.euro(S.preis(x.id, x.foil))}</span></div>`; };
  const felder = V.deckFelder(d);
  return `<div class="reihe" style="margin-bottom:12px"><button data-a="deckZu" style="flex:none">${tx('Alle Decks')}</button></div><h1>${esc(d.name)}</h1>${werte(d.karten)}<div class="reihe" style="margin-bottom:12px"><button class="haupt" data-a="deckSpielen" ${haupt.length ? '' : 'disabled'}>${tx('Damit spielen')}</button><button data-a="deckScan">${tx('Karten scannen')}</button><button data-a="deckMehr">${tx('Mehr')}</button></div>
  <p class="klein">${tx('Bilanz')}: ${bilanzKurz(d) || tx('noch keine Spiele')}</p>
  ${regelFeld(d)}${(h => h && `<div class="feld">${h}</div>`)(ER.hinweis(d.karten, d.id))}
  ${haupt.length ? `<div class="feld"><h2>${tx('Manakosten')}</h2><div class="kurve">${kurve.map((n, i) => `<div>${n || ''}<i style="height:${n / mx * 46}px"></i></div>`).join('')}</div><div class="kurve" style="height:auto;margin:0">${kurve.map((_, i) => `<div>${i}${i === 7 ? '+' : ''}</div>`).join('')}</div></div>` : ''}
  ${felder.html}
  ${teile.map(([n, l]) => `<div class="feld"><h2>${n} (${zahl(l)})</h2>${l.sort((a, b) => (K.get(a.id)?.mw || 0) - (K.get(b.id)?.mw || 0) || name(K.get(a.id)).localeCompare(name(K.get(b.id)), ORT)).map(zeile).join('')}</div>`).join('') || `<div class="feld">${tx('Noch keine Karten. Tippe auf „Karten scannen“.')}</div>`}`;
}
// ---- Nach Update suchen ----
const huelle = () => window.KartenduellApp?.updateCheck ? window.KartenduellApp : null;
const installiert = () => { try { return JSON.parse(huelle().appVersion()).name || U.VERSION; } catch { return U.VERSION; } };
let updText = '';
const updSag = t => { updText = t; const e = $('#updStand'); if (e) e.textContent = t; };
const updateFeld = () => `<div class="feld"><h2>${tx('Aktualisieren')}</h2><p class="klein">${tx('Installierte Version: {v}', { v: esc(installiert()) })}</p><button data-a="updateSuchen">${tx('Nach Update suchen')}</button><p id="updStand" class="klein" aria-live="polite">${esc(updText)}</p></div>`;
async function aktualisieren(v) {
  updSag(tx('Version {v} wird geladen …', { v }));
  await U.erneuere(window.caches || { keys: async () => [] });
  await navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
  location.reload();
}
async function updateSuchen() {
  updSag(tx('Suche läuft …'));
  if (huelle()) return huelle().updateCheck();
  let v; try { v = await U.hole(); } catch { return updSag(tx('Keine Verbindung. Ohne Internet kann ich nicht nach Updates suchen.')); }
  if (!U.neuer(v, U.VERSION)) return updSag(tx('Du hast die neueste Version ({v}).', { v: U.VERSION }));
  if (!Spiel.laeuft()) return aktualisieren(v);
  updSag(tx('Version {v} ist da.', { v }));
  zeigBlatt(`<h2>${tx('Jetzt aktualisieren?')}</h2><p>${tx('Deine Partie läuft noch. Die App lädt neu und öffnet die Partie danach wieder.')}</p><div class="reihe"><button class="haupt" data-b="ok">${tx('Aktualisieren')}</button><button data-b="zu">${tx('Später')}</button></div>`, { ok: () => { schliess(); aktualisieren(v); } });
}
/** beim Start nur hinweisen, nie selbst neu laden */
const updateHinweis = () => { if (!huelle()) U.hole().then(v => { if (U.neuer(v, U.VERSION) && $('#tisch').hidden) melde(tx('Version {v} ist da. Aktualisieren kannst du unter „Hilfe“.', { v }), 6000); }).catch(() => {}); };

const eigeneIds = () => [...Z.sammlung, ...Z.decks.flatMap(d => d.karten), ...Z.scan].map(x => x.id).filter(i => S.UUID.test(i || ''));
function deStand() {
  if (!D.an()) return ''; const s = D.stand(eigeneIds());
  return [s.de && tx('{n} auf Deutsch', { n: mzk(s.de) }), s.en && tx('{n} nur auf Englisch', { n: mzk(s.en) }), s.offen && tx('{n} noch nicht geprüft', { n: mzk(s.offen) })].filter(Boolean).join(' · ');
}
const deutschFeld = () => `<div class="feld"><label class="hk"><input type="checkbox" id="kartenDe" ${D.an() ? 'checked' : ''}><span>${tx('Karten auf Deutsch')}</span></label><p class="klein">${tx('Bild, Name und Text kommen aus dem deutschen Druck, soweit es einen gibt, notfalls aus einer anderen Ausgabe. Preise, Listen und Regeln richten sich weiter nach deiner Karte und dem englischen Text.')}</p><p class="klein" id="deStand" aria-live="polite">${deStand()}</p></div>`;
function seiteHilfe() {
  return `<h1>${tx('Hilfe')}</h1><div class="reihe" style="margin-bottom:12px">${[['de', 'Deutsch'], ['en', 'English']].map(([k, n]) => `<button data-a="sprache" data-s="${k}" lang="${k}" class="${SPRACHE === k ? 'an' : ''}" aria-pressed="${SPRACHE === k}">${n}</button>`).join('')}</div>${deutschFeld()}<div class="feld"><h2>${tx('Decks einscannen')}</h2><p>${tx('Wähle unter „Scannen“, in welches Deck die Karten sollen, und starte die Kamera. Ein einfarbiger Untergrund und gutes Licht helfen. Liegt eine Karte mehrmals im Deck, tippe auf „Noch eine“.')}</p><p>${tx('Beim Übernehmen kannst du jede Karte prüfen und einen anderen Druck wählen, denn davon hängt der Preis ab.')}</p><p>${tx('Der Rahmen wird grün, sobald die Karte erkannt ist. Die Kamera nimmt dann aus mehreren Bildern das schärfste mit der wenigsten Spiegelung.')}</p></div>
  <div class="feld"><h2>${tx('Deckregeln')}</h2><p>${tx('Jedes Deck wird nach seinem Format geprüft: Commander, Normal, Standard, Pioneer oder Modern. Unter „Regelprüfung“ steht, was nicht passt und was stattdessen hineingehört, von Standardländern bis zum Kartentausch. Spielen kannst du trotzdem. Unter „Budget und Hausregeln“ führst du deine eigene Verbotsliste und setzt ein Budget.')}</p></div>
  <div class="feld"><h2>${tx('Sammlung ordnen')}</h2><p>${tx('Über „Filter“ zeigst du nur bestimmte Farben, Typen, Sets, Foils oder Zustände. Tippe eine Karte an, um Zustand, Notiz oder „Proxy“ zu setzen. Proxys zählen als Karte, aber nicht zum Wert.')}</p><p>${tx('Neue Karten stehen unter „Einsortieren“ mit ihrem Fach. Leg sie hinein, hake sie ab und speichere. Teure Karten gehen in den Ordner, sehr billige und selten gespielte werden als Bulk vorgeschlagen; mit „Behalten“ lehnst du das dauerhaft ab. Wechselst du das System, zeigt die App zuerst, was umzuräumen ist.')}</p></div>
  <div class="feld"><h2>${tx('Besitz und Aufgaben')}</h2><p>${tx('Im Deck steht bei jeder Karte, ob du sie hast, ob sie in einem anderen Deck steckt oder fehlt. Die „Kaufliste“ kannst du bei Cardmarket einfügen. „Aufgaben“ schätzt Länder, Ramp, Kartenziehen und Removal aus dem Kartentext.')}</p></div>
  <div class="feld"><h2>${tx('Aus der Kartenkiste übernehmen')}</h2><p>${tx('Öffne dort in der Sammlung „Import und Export“ und speichere die CSV-Datei. Wähle sie hier unter „Liste oder CSV-Datei einlesen“ aus. Decks holst du dort mit „Deckliste kopieren“ und fügst den Text hier ein. Dateien von Moxfield und ManaBox gehen genauso.')}</p></div>
  <div class="feld"><h2>${tx('Gegeneinander spielen')}</h2><p>${tx('Einer tippt unter „Spielen“ auf „Partie eröffnen“ und gibt den Code oder den Link weiter. Die anderen treten damit bei. Bis zu acht Leute passen an einen Tisch.')}</p><p>${tx('Der Tisch funktioniert wie ein echter: Ihr legt, tappt und zählt selbst und achtet selbst auf die Regeln; am Spieltisch prüft die App nichts. Deshalb gehen alle Karten, die es gibt. Kurz tippen tappt eine Karte, lange drücken zeigt sie groß mit allen Aktionen.')}</p></div>
  <div class="feld"><h2>${tx('Gegen den Computer')}</h2><p>${tx('Unter „Spielen“ wählst du einen bis sieben Computergegner. Jeder bekommt eines deiner Decks oder ein fertiges Deck des Computers (auch „Zufällig“) und eine Stärke. Seine eigenen Decks lädt die App beim ersten Mal aus dem Internet, danach geht alles ohne.')}</p><p>${tx('Deinen Zug prüft die App dabei nach den Spielregeln: Phasen, ein Land pro Zug, Mana, Einsatzverzögerung, Blocks und Handkartenlimit. Geht etwas nicht, steht da, warum; mit „Trotzdem“ machst du es doch. Kurz tippen gibt Mana oder öffnet die Karte. Was deine Karten bewirken, macht die App selbst und fragt dich nach Zielen und Entscheidungen. Versteht sie einen Text nicht, steht da „Das musst du selbst ausführen“; dafür gibt es „Mehr …“. Im Menü am Tisch schaltest du „Strenge Regeln“ aus.')}</p><p>${tx('<b>Leicht</b> spielt nach Zufall und lässt Mana liegen. <b>Mittel</b> spielt die teuerste bezahlbare Karte und greift vorsichtig an. <b>Schwer</b> nutzt sein Mana aus, blockt mit Bedacht und geht auf den gefährlichsten Gegner. <b>Experte</b> denkt zusätzlich an den Gegenangriff. Keine Stufe schummelt: keine Extrakarten, kein Blick in deine Hand.')}</p><p>${tx('Der Computer liest die englischen Kartentexte mit festen Regeln: Schaden, Entfernen, Karten ziehen, Leben, Spielsteine, Marken, Pumps, Auren, Ausrüstung, Auslöser, Gegenzauber und Manaquellen. Seine Zauber kannst du vor dem Verrechnen noch beantworten. Was er nicht versteht, steht im Verlauf; das handelst du selbst ab. Tippe dafür auf seine Karten oder auf seinen Namen oben. Deine eigenen Karten spielst du wie gewohnt selbst; Auren und Ausrüstung legst du über die Karte an, damit er sie mitrechnet. Grenzen: nur ein Teil aller Magic-Karten wird vollständig verstanden, Planeswalker und Wahlmöglichkeiten nicht.')}</p></div>
  <div class="feld"><h2>${tx('Kartentexte übersetzen')}</h2><p>${tx('Wo eine Karte groß zu sehen ist, steht darunter ihr Text, auf Deutsch, wenn es ihn gibt. Im englischen Text tippst du ein Wort an, dann erscheint die deutsche Bedeutung, bei Spielbegriffen mit Erklärung. Das eingebaute Wörterbuch braucht kein Netz. Es übersetzt Wort für Wort, nicht ganze Sätze.')}</p></div>
  <div class="feld"><h2>${tx('Preise und Daten')}</h2><p>${tx('Kartendaten, Bilder und Preise kommen von Scryfall. Die Preise in Euro sind die von Cardmarket und ändern sich einmal am Tag. Sie sind ein Anhaltspunkt, der Zustand deiner Karte zählt nicht mit.')}</p><p>${tx('Sammlung und Decks liegen nur in diesem Browser. Speichere ab und zu eine Sicherung.')}</p></div>
  <div class="feld"><h2>${tx('Lebenszähler und Bilanz')}</h2><p>${tx('Unter „Spielen“ zählt ein Handy in der Tischmitte für bis zu acht Leute. Halte + oder −, dann zählt es schneller. Unter „Zähler“ stehen Commander-Schaden (ab 21 verloren), Gift (ab 10), Steuer, Erfahrung, Energie, Monarch und Initiative. „Startspieler“ lost aus, wer beginnt.')}</p><p>${tx('Wählst du beim Einrichten Decks, zählt das Spielende in deren Bilanz. Partien gegen den Computer zählen von selbst, zwischen Handys trägst du das Ergebnis im Menü am Tisch ein.')}</p><label class="hk"><input type="checkbox" id="effekteAn" ${effekteAn() ? 'checked' : ''}><span>${tx('Effekte (Feuer, Funken, Runen)')}</span></label></div>
  ${ER.feld()}
  ${V.offlineFeld()}
  ${updateFeld()}
  ${V.sicherungFeld()}${AU.feld()}
  <p class="klein">Kartenduell is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. ${tx('Kartenduell gehört nicht zu Scryfall oder zur Kartenkiste.')}</p>`;
}

// ---- Regelverstöße beheben ----
/** fehlende Legalitäten und alte Preise eines Decks nachladen */
async function auffrischen(d) {
  if (!d) return;
  const ids = [...new Set([...S.alt(d.karten), ...d.karten.map(x => x.id).filter(V.veraltet)])].filter(i => S.UUID.test(i)); if (!ids.length) return;
  try { await S.sammelAbruf(ids.map(id => ({ id }))); if (!$('#blatt').open && !/INPUT|SELECT/.test(document.activeElement?.tagName)) zeig(); } catch { /* ohne Netz bleibt der Hinweis „noch nicht geprüft“ */ }
}
const verstoss = el => { const d = aktDeck(), f = R.formatVon(d); return { d, f, v: R.pruefe(d, K, f, V.verboten(d))[+el.dataset.v] }; };
const geaendert = () => { sichern('decks'); zeig(); };
/** n Stück eines Eintrags aus dem Deck nehmen */
function nimmWeg(d, x, n) { x.n -= n; if (x.n <= 0) d.karten.splice(d.karten.indexOf(x), 1); }
function verschiebe(d, x, zone, n = x.n) { nimmWeg(d, x, n); proDeck(d, { ...x, zone, n }); }
async function landKarte(d, name) { return [...d.karten, ...Z.sammlung].find(x => K.get(x.id)?.name === name)?.id || (await S.nachName(name))?.id; }
async function laenderDazu(el) {
  const { d, v } = verstoss(el); if (!v) return; el.disabled = true;
  try {
    const neu = []; for (const [name, n] of Object.entries(v.laender)) { const id = await landKarte(d, name); if (!id) { el.disabled = false; return melde(tx('{name} wurde nicht gefunden.', { name: R.LANDNAME[name] })); } neu.push({ id, n }); }
    for (const x of neu) proDeck(d, x); geaendert(); melde(tx('{n} hinzugefügt.', { n: mz(zahl(neu), tx('Standardland'), tx('Standardländer')) }));
  } catch (e) { melde(e.message); el.disabled = false; }
}
function basisWeg(el) {
  const { d, v } = verstoss(el); if (!v) return; let n = 0;
  while (n < v.n) { const x = d.karten.filter(y => y.zone === 'main' && K.has(y.id) && R.istBasis(K.get(y.id))).sort((a, b) => b.n - a.n)[0]; if (!x) break; nimmWeg(d, x, 1); n++; }
  geaendert(); melde(tx('{n} entfernt.', { n: mz(n, tx('Standardland'), tx('Standardländer')) }));
}
function kuerzen(el) {
  const { d, v } = verstoss(el); if (!v) return; let offen = v.n;
  const rang = x => { const k = K.get(x.id); return k && R.istBasis(k) ? 99 : k?.mw || 0; }, liste = v.idx.map(i => d.karten[i]).sort((a, b) => rang(b) - rang(a));
  const mal = () => zeigBlatt(`<h2>${tx('Noch {n} entfernen', { n: mzk(offen) })}</h2><p class="klein">${tx('Antippen entfernt ein Stück. Vorn stehen Standardländer und teure Karten.')}</p><div class="gitter">${liste.map((x, i) => x.n > 0 ? `<button data-b="w" data-i="${i}">${kbild(x.id, 'small')}<b>${x.n}×</b> ${nameH(K.get(x.id))}</button>` : '').join('')}</div><div class="reihe"><button data-b="zu">${tx('Fertig')}</button></div>`,
    { w: e => { nimmWeg(d, liste[+e.dataset.i], 1); geaendert(); if (--offen > 0) mal(); else schliess(); } });
  mal();
}
function weniger(el) { const { d, v } = verstoss(el); if (!v) return; let offen = v.n; for (const x of v.idx.map(i => d.karten[i])) { const n = Math.min(offen, x.n); if (n) nimmWeg(d, x, n); offen -= n; } geaendert(); }
function kommandeurWahl(el) {
  const { d, v } = verstoss(el); if (!v) return; const l = v.kandidaten.map(i => d.karten[i]);
  zeigBlatt(`<h2>${tx('Wer soll Kommandeur sein?')}</h2><div class="gitter">${l.map((x, i) => `<button data-b="w" data-i="${i}">${kbild(x.id, 'small')}${nameH(K.get(x.id))}</button>`).join('')}</div>`, { w: e => {
    const x = l[+e.dataset.i], neu = { ...x, zone: 'chef', n: 1 };
    nimmWeg(d, x, 1); for (const y of d.karten.filter(y => y.zone === 'chef')) verschiebe(d, y, 'main'); proDeck(d, neu); schliess(); geaendert(); } });
}
function insHaupt(el) { const { d, v } = verstoss(el); if (!v) return; for (const x of v.idx.map(i => d.karten[i])) verschiebe(d, x, 'main'); geaendert(); }
async function ersatz(el) {
  const { d, f, v } = verstoss(el); if (!v) return;
  const ziele = v.idx.map(i => d.karten[i]), alt = K.get(ziele[0].id), farben = R.deckFarben(d, K, f);
  const namen = new Set([...d.karten.map(x => K.get(x.id)?.name), ...(d.ohneHausregeln ? [] : Z.opt.hausregeln)]), opt = { format: f, farben, namen };
  const knopf = (k, foil) => `<button data-b="w" data-i="${k.id}" data-f="${foil ? 1 : ''}">${kbild(k.id, 'small')}${nameH(k)}<br>${S.euro(S.preis(k.id, foil))}</button>`;
  const tausche = e => {
    const k = K.get(e.dataset.i); let offen = Math.min(v.n, R.grenze(k, f));
    for (const x of ziele) { const n = Math.min(offen, x.n); if (!n) continue; nimmWeg(d, x, n); proDeck(d, { id: k.id, foil: !!e.dataset.f, zone: x.zone, n }); offen -= n; }
    schliess(); geaendert(); melde(tx('{alt} gegen {neu} getauscht.', { alt: name(alt), neu: name(k) }));
  };
  const kopf = `<h2>${tx('Ersatz für {name}', { name: esc(name(alt)) })}</h2>`;
  if (R.istBasis(alt)) {   // falsches Standardland: nur passende Standardländer
    const b = zeigBlatt(`${kopf}<p>${tx('Scryfall sucht …')}</p>`);
    try {
      const l = []; for (const n of Object.keys(R.laender(d, K, 5, f))) { const id = await landKarte(d, n); if (id) l.push(K.get(id)); }
      if (b.isConnected && $('#blatt').open) zeigBlatt(`${kopf}<div class="gitter">${l.map(k => knopf(k)).join('') || tx('Nichts Passendes gefunden.')}</div>`, { w: tausche });
    } catch (e) { melde(e.message); schliess(); }
    return;
  }
  const eigene = [...new Map(Z.sammlung.filter(x => K.has(x.id) && R.passend(K.get(x.id), alt, opt)).map(x => [K.get(x.id).name, x])).values()].sort((a, b) => Math.abs(K.get(a.id).mw - alt.mw) - Math.abs(K.get(b.id).mw - alt.mw)).slice(0, 24);
  const b = zeigBlatt(`${kopf}${eigene.length ? `<h3>${tx('Aus deiner Sammlung')}</h3><div class="gitter">${eigene.map(x => knopf(K.get(x.id), x.foil)).join('')}</div>` : `<p class="klein">${tx('In deiner Sammlung ist nichts Passendes.')}</p>`}<h3>${tx('Von Scryfall')}</h3><div id="wSuche"><p class="klein">${tx('Scryfall sucht …')}</p></div>`, { w: tausche });
  const q = [R.haupttyp(alt) && `t:${R.haupttyp(alt).toLowerCase()}`, '-t:basic', `mv>=${Math.max(0, alt.mw - 1)}`, `mv<=${alt.mw + 1}`, f !== 'normal' && `legal:${f}`, farben.size ? `id<=${[...farben].join('').toLowerCase()}` : 'id:c', 'game:paper'].filter(Boolean).join(' ');
  const ort = b.querySelector('#wSuche');
  try {
    const l = (await S.ersatzSuche(q, namen)).filter(k => !eigene.some(x => K.get(x.id).name === k.name));
    if (ort.isConnected) ort.innerHTML = l.length ? `<div class="gitter">${l.map(k => knopf(k)).join('')}</div>` : `<p class="klein">${tx('Nichts Passendes gefunden.')}</p>`;
  } catch (e) { if (ort.isConnected) ort.innerHTML = `<p class="schlecht">${esc(e.message)}</p>`; }
}

// ---- Scannen ----
let kam = null;
async function kamAuf() {
  const el = $('#kamera'); el.hidden = false; kamStand(); $('#kamSagt').textContent = tx('Kamera startet …');
  Lesen.bereit().catch(() => melde(tx('Die Texterkennung ließ sich nicht laden. Prüfe das Internet.'))); Lesen.holeNamen().catch(e => melde(e.message));
  try { const k = await starteKamera(el, { sagt: (t, gruen) => { const p = $('#kamSagt'); if (p.textContent !== t) p.textContent = t; p.classList.toggle('erkannt', !!gruen); }, bild: neuesBild }); if (el.hidden) k.stopp(); else kam = k; } catch (e) { kamZu(); zeigBlatt(`<h2>${tx('Kamera geht nicht')}</h2><p>${esc(e.message)}</p><div class="reihe"><button class="haupt" data-b="zu">${tx('Alles klar')}</button></div>`); }
}
function kamZu() { kam?.stopp(); kam = null; $('#kamera').hidden = true; zeig(); }
function kamStand() {
  $('#kamZahl').textContent = mzk(zahl(Z.scan)); const x = Z.scan.at(-1);
  $('#kamLetzte').innerHTML = x ? scanZeile(x) + `<div class="reihe" style="margin-bottom:8px"><button data-a="noch">${tx('Noch eine')}</button><button data-a="foil" class="${x.foil ? 'an' : ''}">Foil</button><button class="weg" data-a="raus">${tx('Entfernen')}</button></div>` : '';
}
const nachScan = () => { sichern('scan'); if (!$('#kamera').hidden) kamStand(); else if (Z.s === 'scan' && document.activeElement?.id !== 'tippen') zeig(); };
async function neuesBild(bild) {
  const t = document.createElement('canvas'); t.width = 126; t.height = 176; t.getContext('2d').drawImage(bild, 0, 0, 126, 176);
  const x = { sid: neueId(), id: null, foil: false, n: 1, stand: 'liest', bild: t.toDataURL('image/jpeg', .7) }; Z.scan.push(x); nachScan();
  try {
    const r = await Lesen.erkenne(bild, Z.opt.set); if (x.id) return;
    x.gelesen = r.gelesen; x.vorschlaege = r.vorschlaege;
    if (r.karte) { x.id = r.karte.id; x.genau = r.genau; x.stand = 'ok'; if (!r.karte.normalOk) x.foil = true; } else x.stand = 'pruefen';
  } catch (e) { x.stand = 'fehler'; x.hinweis = e.message; }
  nachScan();
}
async function druckWahl(x, fertig) {
  const k = K.get(x.id), b = zeigBlatt(`<h2>${esc(name(k))}</h2><p>${tx('Scryfall sucht die Drucke …')}</p>`);
  try {
    const l = await S.drucke(k.name, Z.opt.set && /Basic Land/.test(k.typ) ? Z.opt.set : ''); if (!b.isConnected || !$('#blatt').open) return;
    zeigBlatt(`<h2>${tx('Welcher Druck ist es?')}</h2><p class="klein">${tx('Set und Nummer stehen unten links auf der Karte.')}</p><div class="gitter">${l.map(p => `<button data-b="w" data-i="${p.id}">${kbild(p.id, 'small', 0, '', true)}${set(p)}<br>${S.euro(S.preis(p.id, x.foil))}</button>`).join('')}</div>`, { w: el => { x.id = el.dataset.i; x.genau = true; schliess(); fertig(); } });
  } catch (e) { melde(e.message); schliess(); }
}
function namenWahl(x) {
  zeigBlatt(`<h2>${tx('Welche Karte ist das?')}</h2>${x.bild ? `<div class="gross"><span class="kb"><img alt="${tx('Gescannte Karte')}" src="${x.bild}"></span></div>` : ''}<div class="reihe">${(x.vorschlaege || []).map(n => `<button data-b="w" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div><label style="margin-top:12px"><span>${tx('Name, auch auf Deutsch')}</span><input id="wName" autocomplete="off"></label><div class="reihe"><button class="haupt" data-b="such">${tx('Suchen')}</button><button class="weg" data-b="raus">${tx('Entfernen')}</button></div>`, {
    w: el => nimm(el.dataset.n), such: async () => { const eingabe = $('#wName').value; if (!eingabe.trim()) return; try { const k = await S.unscharf(eingabe); k ? setz(k) : melde(tx('Dazu kennt Scryfall keine Karte.')); } catch (e) { melde(e.message); } },
    raus: () => { Z.scan.splice(Z.scan.indexOf(x), 1); schliess(); nachScan(); },
  });
  const setz = k => { x.id = k.id; x.genau = !!Z.opt.set && k.set === Z.opt.set; x.stand = 'ok'; schliess(); nachScan(); };
  const nimm = async n => { try { const k = await S.nachName(n, Z.opt.set); k ? setz(k) : melde(tx('Nicht gefunden.')); } catch (e) { melde(e.message); } };
}
function karteBlatt(x, o) {   // gemeinsames Blatt für Scan, Sammlung und Deck
  const mal = () => {
    const k = K.get(x.id); zeigBlatt(`<div class="gross">${kbild(x.id)}</div><h2>${nameH(k)}</h2><p class="klein">${set(k)}<br>${mana(k?.kosten)}</p>${kartentext(x.id)}${k ? ER.karteFeld(k) : ''}${V.formate(x.id)}<div class="zaehl"><span>${tx('Anzahl')}</span><button data-b="minus" aria-label="${tx('Weniger')}">−</button><b>${x.n}</b><button data-b="plus" aria-label="${tx('Mehr')}">+</button></div><p>${tx('Preis je Karte:')} <b>${S.euro(S.preis(x.id, x.foil))}</b>${x.proxy ? tx(' (Proxy, zählt nicht zum Wert)') : ''}</p>${o.exemplar ? exemplarFelder(x) : ''}<div class="reihe"><button data-b="foil" class="${x.foil ? 'an' : ''}">Foil ${x.foil ? 'an' : 'aus'}</button><button data-b="druck">${tx('Anderer Druck')}</button>${o.extra || ''}<button class="weg" data-b="raus">${tx('Entfernen')}</button></div>`, {
      minus: () => { if (x.n > 1) { x.n--; o.neu(); mal(); } }, plus: () => { x.n++; o.neu(); mal(); }, foil: () => { x.foil = !x.foil; o.neu(); mal(); }, druck: () => druckWahl(x, () => { o.neu(); karteBlatt(x, o); }),
      raus: () => { o.raus(); schliess(); }, erklaere: () => ER.karteBlatt(K.get(x.id), mal), proxy: () => { if (x.proxy) delete x.proxy; else x.proxy = true; o.neu(); mal(); }, ...(o.tun || {}) });
    if (!o.exemplar) return;
    $('#wZustand').onchange = e => { x.zustand = e.target.value; o.neu(); };
    $('#wNotiz').oninput = e => { const n = e.target.value; if (n) x.notiz = n; else delete x.notiz; o.neu(); };
  }; mal();
  if (V.veraltet(x.id) && S.UUID.test(x.id)) { const b = $('#blattInhalt').firstElementChild; S.sammelAbruf([{ id: x.id }]).then(() => { if (b.isConnected && $('#blatt').open && !V.veraltet(x.id)) mal(); }).catch(() => {}); }
}
const exemplarFelder = x => `<label><span>${tx('Zustand')}</span><select id="wZustand"><option value="">${tx('ohne Angabe')}</option>${SA.ZUSTAENDE.map(z => `<option ${SA.zustandNorm(x.zustand) === z ? 'selected' : ''}>${z}</option>`).join('')}</select></label><label><span>${tx('Notiz')}</span><input id="wNotiz" maxlength="200" autocomplete="off" value="${esc(x.notiz)}"></label><p class="klein">${tx('Fach')}: ${esc(x.fach ? fachText(x.fach) : tx('noch nicht einsortiert'))}</p><div class="reihe" style="margin-bottom:8px"><button data-b="proxy" class="${x.proxy ? 'an' : ''}" aria-pressed="${!!x.proxy}">Proxy ${x.proxy ? tx('an') : tx('aus')}</button>${x.fach ? `<button data-b="neuEin">${tx('Neu einsortieren')}</button>` : ''}</div>`;
function uebernehmen() {
  const gut = Z.scan.filter(x => x.id); if (!gut.length) return; let d = null;
  if (Z.opt.ziel !== 'sammlung') { d = Z.decks.find(y => y.id === Z.opt.ziel) || neuesDeck(); for (const x of gut) proDeck(d, x); Z.opt.ziel = d.id; }
  if (!d || Z.opt.auch) for (const x of gut) proSammlung(x);
  const sets = {}; for (const x of gut) if (x.genau) sets[K.get(x.id).set] = (sets[K.get(x.id).set] || 0) + 1; const s = Object.entries(sets).sort((a, b) => b[1] - a[1])[0]; if (s) Z.opt.set = s[0];   // nächste unklare Drucke zuerst in diesem Set suchen
  Z.scan = Z.scan.filter(x => !x.id); sichern('scan', 'sammlung', 'decks', 'opt'); melde(d ? tx('{n} in „{deck}“ gelegt.', { n: mzk(zahl(gut)), deck: d.name }) : tx('{n} in die Sammlung gelegt.', { n: mzk(zahl(gut)) }));
  if (d) { Z.deck = d.id; zeig('decks', true); } else zeig('sammlung', true);
}

// ---- Einlesen ----
function importAuf() {
  zeigBlatt(`<h2>${tx('Liste oder CSV-Datei einlesen')}</h2><p class="klein">${tx('Geht mit der Kartenkiste, Moxfield, ManaBox und einfachen Decklisten.')}</p><div class="reihe"><button class="haupt" data-b="datei">${tx('CSV-Datei auswählen')}</button></div><label style="margin-top:14px"><span>${tx('Oder Liste einfügen')}</span><textarea id="wText" rows="6" placeholder="4 Savannah Lions&#10;17 Plains"></textarea></label><div class="reihe"><button data-b="text">${tx('Liste prüfen')}</button></div>`, { datei: () => $('#datei').click(), text: () => importPruefen($('#wText').value, '') });
}
async function importPruefen(text, datei) {
  const { zeilen, schlecht } = L.listeLesen(text); if (!zeilen.length) return melde(tx('Darin habe ich keine Karten gefunden.'));
  if (zeilen.length > 20000) return melde(tx('Die Datei ist zu groß (höchstens 20.000 Zeilen).'));
  zeigBlatt(`<h2>${tx('Scryfall gleicht ab')}</h2><p id="wStand">${mz(zeilen.length, 'Zeile', 'Zeilen')} …</p>`); let treffer;
  try { treffer = await S.gleicheAb(zeilen, (n, g) => { const p = $('#wStand'); if (p) p.textContent = tx('{n} von {g} Karten …', { n, g }); }); } catch (e) { melde(e.message); return schliess(); }
  if (!$('#blatt').open) return;
  const gut = [], fehlt = [...schlecht]; zeilen.forEach((z, i) => treffer[i] ? gut.push({ id: treffer[i].id, n: z.n, foil: z.foil, lang: z.lang, zustand: z.zustand, proxy: z.proxy, zone: z.zone }) : fehlt.push(`${z.n} ${z.name} ${z.set.toUpperCase()} ${z.nr}`.trim()));
  const alsDeck = zahl(gut) <= 130 && !/kartenkiste|collection|sammlung|manabox/i.test(datei), wohin = alsDeck ? 'neu' : 'sammlung';
  zeigBlatt(`<h2>${tx('{n} gefunden', { n: mzk(zahl(gut)) })}</h2>${werte(gut)}${fehlt.length ? `<p class="schlecht">${tx('{n} nicht erkannt:', { n: mz(fehlt.length, tx('Zeile'), tx('Zeilen')) })}</p><p class="klein">${fehlt.slice(0, 20).map(esc).join('<br>')}${fehlt.length > 20 ? `<br>${tx('und {n} weitere', { n: fehlt.length - 20 })}` : ''}</p>` : ''}<label><span>${tx('Hinzufügen zu')}</span><select id="wZiel"><option value="sammlung">${tx('Meine Sammlung')}</option><option value="neu">${tx('Neues Deck')}</option>${Z.decks.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label><label><span>${tx('Name für ein neues Deck')}</span><input id="wName" value="${esc(datei.replace(/\.[a-z]+$/i, '') || `Deck ${Z.decks.length + 1}`)}"></label><div class="reihe"><button class="haupt" data-b="ok" ${gut.length ? '' : 'disabled'}>${tx('Hinzufügen')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`.replace(`value="${wohin}"`, `value="${wohin}" selected`), {
    ok: () => { const w = $('#wZiel').value; if (w === 'sammlung') gut.forEach(proSammlung); else { const d = Z.decks.find(y => y.id === w) || neuesDeck($('#wName').value.trim()); gut.forEach(x => proDeck(d, x)); Z.deck = d.id; } sichern('sammlung', 'decks'); schliess(); melde(tx('{n} hinzugefügt.', { n: mzk(zahl(gut)) })); zeig(w === 'sammlung' ? 'sammlung' : 'decks', true); } });
}
async function preise(liste, still) { const n = S.alt(liste).length; if (!n) return still || melde(tx('Die Preise sind von heute.')); try { if (!still) melde(tx('Preise werden geholt …'), 60000); await S.frischePreise(liste); if (!still) melde(tx('Die Preise sind aktuell.')); if (!$('#blatt').open && !/INPUT|SELECT/.test(document.activeElement?.tagName)) zeig(); } catch (e) { if (!still) melde(e.message); } }
function ladeDatei(t, n, art = 'text/csv') { if (window.KartenduellApp) return window.KartenduellApp.sichern(n, t); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: art })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function frageName(titel, wert, ok) { zeigBlatt(`<h2>${titel}</h2><label><span>${tx('Name')}</span><input id="wName" maxlength="40" value="${esc(wert)}"></label><div class="reihe"><button class="haupt" data-b="ok">${tx('Speichern')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => { const n = $('#wName').value.trim(); if (n) { schliess(); ok(n); } } }); $('#wName').focus(); }
const sicherFrage = (t, knopf, ok) => zeigBlatt(`<h2>${esc(t)}</h2><div class="reihe"><button class="weg" data-b="ok">${knopf}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => { schliess(); ok(); } });

const TUN = {
  ...V.TUN, ...AU.TUN, ...ER.TUN, ...Leben.TUN, sprache: el => setzeSprache(el.dataset.s), updateSuchen, teil: el => { Z.teil = el.dataset.t; zeig(null, true); },
  kamAuf, kamZu, kamJetzt: () => kam?.jetzt(), importAuf, uebernehmen,
  noch: () => { const x = Z.scan.at(-1); if (x) { x.n++; nachScan(); melde(tx('{n} Stück gezählt.', { n: x.n }), 1200); } }, foil: () => { const x = Z.scan.at(-1); if (x) { x.foil = !x.foil; nachScan(); } }, raus: () => { Z.scan.pop(); kam?.nochmal(); nachScan(); },
  scanKarte: el => { const x = Z.scan.find(y => y.sid === el.dataset.i); if (!x || x.stand === 'liest') return; if (!x.id) return namenWahl(x); karteBlatt(x, { neu: nachScan, raus: () => { Z.scan.splice(Z.scan.indexOf(x), 1); nachScan(); }, extra: `<button data-b="falsch">${tx('Falsche Karte')}</button>`, tun: { falsch: () => namenWahl(x) } }); },
  scanLeer: () => sicherFrage(tx('Alle gescannten Karten aus dieser Liste entfernen?'), tx('Liste leeren'), () => { Z.scan = []; nachScan(); zeig(); }),
  vor: async el => { const n = el.dataset.n; $('#tippen').value = ''; $('#vorschlag').innerHTML = ''; try { const k = await S.nachName(n, Z.opt.set); if (!k) return melde(tx('Nicht gefunden.')); Z.scan.push({ sid: neueId(), id: k.id, foil: false, n: 1, stand: 'ok', genau: !!Z.opt.set && k.set === Z.opt.set }); sichern('scan'); zeig(); } catch (e) { melde(e.message); } },
  sammelKarte: el => { const x = Z.sammlung[+el.dataset.i]; if (!x) return; const neu = () => { sichern('sammlung'); zeig(); }; karteBlatt(x, { neu, exemplar: true, raus: () => { Z.sammlung.splice(Z.sammlung.indexOf(x), 1); neu(); }, extra: `<button data-b="inDeck">${tx('In ein Deck')}</button>`, tun: { neuEin: () => { delete x.fach; Z.teil = 'ein'; schliess(); neu(); }, inDeck: () => zeigBlatt(`<h2>${tx('In welches Deck?')}</h2><div class="reihe">${Z.decks.map(d => `<button data-b="w" data-i="${d.id}">${esc(d.name)}</button>`).join('') || tx('Leg zuerst ein Deck an.')}</div>`, { w: e => { const d = Z.decks.find(y => y.id === e.dataset.i); proDeck(d, { ...x, n: 1 }); sichern('decks'); schliess(); melde(tx('In „{deck}“ gelegt.', { deck: d.name })); } }) } }); },
  csvRaus: () => { ladeDatei(L.csvSchreiben(Z.sammlung, K), `kartenduell-${new Date().toLocaleDateString('sv')}.csv`); if (!window.KartenduellApp) melde(tx('CSV-Datei gespeichert.')); }, preiseNeu: () => preise(Z.sammlung),
  geh: el => zeig(el.dataset.z), deckNeu: () => frageName(tx('Neues Deck'), `Deck ${Z.decks.length + 1}`, n => { Z.deck = neuesDeck(n).id; sichern('decks'); zeig(null, true); }),
  deckAuf: el => { Z.deck = el.dataset.i; zeig(null, true); }, deckZu: () => { Z.deck = null; zeig(null, true); },
  deckScan: () => { Z.opt.ziel = Z.deck; sichern('opt'); zeig('scan'); }, deckSpielen: () => { Spiel.waehle(Z.deck); zeig('spielen'); },
  deckKarte: el => { const d = aktDeck(), x = d.karten[+el.dataset.i]; if (!x) return; const neu = () => { sichern('decks'); zeig(); }, nach = z => () => { d.karten.splice(d.karten.indexOf(x), 1); proDeck(d, { ...x, zone: z }); schliess(); neu(); };
    karteBlatt(x, { neu, raus: () => { d.karten.splice(d.karten.indexOf(x), 1); neu(); }, extra: (x.zone !== 'main' ? `<button data-b="main">${tx('Ins Hauptdeck')}</button>` : '') + (x.zone !== 'chef' ? `<button data-b="chef">${tx('Als Kommandeur')}</button>` : '') + (x.zone !== 'side' ? `<button data-b="side">${tx('Ins Sideboard')}</button>` : ''), tun: { main: nach('main'), chef: nach('chef'), side: nach('side') } }); },
  regelLand: laenderDazu, regelBasis: basisWeg, regelKuerzen: kuerzen, regelWeniger: weniger, regelErsatz: ersatz, regelChef: kommandeurWahl, regelZone: insHaupt,
  deckMehr: () => { const d = aktDeck(); zeigBlatt(`<h2>${esc(d.name)}</h2><div class="reihe"><button data-b="name">${tx('Umbenennen')}</button><button data-b="kopie">${tx('Deckliste kopieren')}</button><button data-b="csv">${tx('Als CSV sichern')}</button><button data-b="preis">${tx('Preise erneuern')}</button>${bilanzKurz(d) ? `<button data-b="bilanz">${tx('Bilanz zurücksetzen')}</button>` : ''}<button class="weg" data-b="weg">${tx('Deck löschen')}</button></div>`, { name: () => frageName(tx('Deck umbenennen'), d.name, n => { d.name = n; sichern('decks'); zeig(); }), kopie: async () => { const text = L.deckText(d.karten, K); if (await kopier(text)) { schliess(); melde(tx('Deckliste kopiert.')); } else zeigBlatt(`<h2>${tx('Deckliste')}</h2><textarea rows="12" readonly>${esc(t)}</textarea>`); }, csv: () => { ladeDatei(L.csvSchreiben(d.karten, K), 'deck.csv'); schliess(); }, preis: () => { schliess(); preise(d.karten); }, bilanz: () => sicherFrage(tx('Bilanz von „{deck}“ zurücksetzen?', { deck: d.name }), tx('Zurücksetzen'), () => { B.vergiss(d.id); zeig(); }), weg: () => sicherFrage(tx('„{deck}“ löschen? Die Karten in deiner Sammlung bleiben.', { deck: d.name }), tx('Deck löschen'), () => { Z.decks.splice(Z.decks.indexOf(d), 1); B.vergiss(d.id); Z.deck = null; if (Z.opt.ziel === d.id) Z.opt.ziel = 'sammlung'; sichern('decks', 'opt'); zeig(); }) }); },
};
document.addEventListener('click', e => { const k = e.target.closest('[data-a]'); if (k && !k.disabled) (TUN[k.dataset.a] || Spiel.TUN[k.dataset.a])?.(k, e); });
$('#leiste').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s === 'decks' && Z.s === 'decks') Z.deck = null; zeig(b.dataset.s, true); });
let tz = 0;
$('#seite').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'suche') { Z.such = t.value; clearTimeout(tz); tz = setTimeout(() => { $('#gitter').innerHTML = gitter(gefiltert()); }, 150); }
  if (t.id === 'tippen') { clearTimeout(tz); tz = setTimeout(async () => { try { const N = await Lesen.holeNamen(); $('#vorschlag').innerHTML = D.treffer(t.value).map(x => `<button data-a="vor" data-n="${esc(x.name)}">${esc(x.de)}</button>`).join('') + N.beginnt(t.value).map(n => `<button data-a="vor" data-n="${esc(n)}">${esc(n)}</button>`).join(''); } catch (x) { melde(x.message); } }, 180); }
});
$('#seite').addEventListener('change', e => { const t = e.target; if (t.id === 'ziel') { Z.opt.ziel = t.value; sichern('opt'); zeig(); } if (t.id === 'kartenDe') { D.setze(t.checked); D.wuensche(eigeneIds()); zeig(); } if (t.id === 'effekteAn') schalteEffekte(t.checked); if (t.id === 'auch') { Z.opt.auch = t.checked; sichern('opt'); } if (t.id === 'sort') { Z.opt.sort = t.value; sichern('opt'); zeig(); } V.geaendert(t); if (t.id === 'format') { aktDeck().format = t.value; sichern('decks'); zeig(); } });
$('#datei').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 1e7) return melde(tx('Die Datei ist zu groß (höchstens 10 MB).')); importPruefen(await f.text(), f.name); });
document.addEventListener('visibilitychange', () => { if (document.hidden && kam) kamZu(); });

// Android-App: Zurück-Taste (true = hier erledigt) und Kamera aus, wenn die App in den Hintergrund geht
window.appZurueck = () => { if ($('#blatt').open) schliess(); else if (!$('#zaehler').hidden) { Leben.zu(); zeig('spielen'); } else if (!$('#kamera').hidden) kamZu(); else if (!$('#tisch').hidden) { Spiel.tischZu(); zeig('spielen'); } else if (Z.s === 'decks' && Z.deck) { Z.deck = null; zeig(null, true); } else if (Z.s !== 'scan') zeig('scan'); else return false; return true; };
$('#erklaerDatei').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) ER.ladeDatei(f); });
$('#sicherung').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) V.ladeSicherung(f); });
window.appWeg = () => { if (!$('#kamera').hidden) kamZu(); AU.weg(); };
blattStart();
if (SPRACHE !== 'de') { document.documentElement.lang = SPRACHE; for (const e of document.querySelectorAll('[data-tx]')) e.textContent = tx(e.dataset.tx); }
const ansicht = { Z, sichern, zeig: () => zeig(), aktDeck, ladeDatei, format: R.formatVon, woher: w => w === 'scan' ? Z.scan.filter(x => x.id) : w === 'sammlung' ? Z.sammlung : Z.decks.find(d => d.id === w)?.karten || [] };
try {
  await S.ladeKarten(); await D.lade(); [Z.scan, Z.sammlung, Z.decks] = await Promise.all([hol('scan', []), hol('sammlung', []), hol('decks', [])]); Object.assign(Z.opt, await hol('opt', {}));
  for (const x of Z.scan) if (x.stand === 'liest') x.stand = 'pruefen';
  if (Z.opt.ziel !== 'neu' && Z.opt.ziel !== 'sammlung' && !Z.decks.some(d => d.id === Z.opt.ziel)) Z.opt.ziel = 'sammlung';
} catch { melde(tx('Der Speicher dieses Browsers ist gesperrt, zum Beispiel im privaten Modus. Deine Karten bleiben dann nicht erhalten.'), 8000); }
V.start(ansicht);
await ER.start(ansicht).catch(() => {});
await B.lade().catch(() => {});
await V.offlineStart().catch(() => {});
await AU.start(ansicht).catch(() => {});
await Spiel.start({ zeig, decks, sichtbar: () => Z.s === 'spielen' });
await Leben.start({ zeig: () => zeig(), decks });
updateHinweis();
zeig(Spiel.einladung() ? 'spielen' : 'scan', true);
S.sorgeFuer([...Z.sammlung, ...Z.decks.flatMap(d => d.karten), ...Z.scan].map(x => x.id).filter(Boolean)).then(n => n && zeig()).catch(() => {}).then(() => D.wuensche(eigeneIds()));
D.beiNeu(() => { const p = $('#deStand'); if (p) p.textContent = deStand(); });
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && !window.PEER_TEST) navigator.serviceWorker.register('sw.js').catch(() => {});
