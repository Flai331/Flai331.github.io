// Erklärungen der Nutzer für Kartentexte, die texte.js nicht versteht. Ohne Oberfläche.
// Erklärung: { oid, name, am, teile: [{ zeile: Originaltext, hand: true } | { zeile, faehigkeiten: [{ wann, zauber?, bedingung?, darf?, wirkungen: [{ was, … }] }] }] }
// Sie gilt nur für genau die Textzeile, die der Leser offen lässt. Versteht er sie später selbst, ruht die Erklärung; nichts wirkt doppelt.
// Dasselbe Format kommt aus Dateien, Sicherungen und von einer KI: fremde Eingabe, deshalb prüft norm() jedes Feld und baut alles neu auf.
import * as Z from './zugregeln.js';
import { basis, kostenVon } from './texte.js';
import { KW } from './wirken.js';
import { UUID } from './scryfall.js';
import { tx } from './i18n.js';

export const MAX_DATEI = 4e6;
const MAX_TEIL = 6, MAX_KARTEN = 20000;

// ---- Bausteine ----
/** Zeitpunkte; t und filter wie in texte.js */
export const WANN = {
  kommt_ins_spiel: { name: tx('Wenn die Karte ins Spiel kommt'), t: 'eintritt' },
  stirbt: { name: tx('Wenn die Karte stirbt'), t: 'tod' },
  greift_an: { name: tx('Wenn die Karte angreift'), t: 'angriff' },
  blockt: { name: tx('Wenn die Karte blockt'), t: 'block' },
  wird_geblockt: { name: tx('Wenn die Karte geblockt wird'), t: 'geblockt' },
  trifft_gegner: { name: tx('Wenn die Karte einem Gegner Kampfschaden zufügt'), t: 'schaden' },
  versorgung: { name: tx('Zu Beginn deines Versorgungssegments'), t: 'versorgung' },
  endsegment: { name: tx('Zu Beginn deines Endsegments'), t: 'endsegment' },
  zauber_gewirkt: { name: tx('Wenn du einen Zauber wirkst'), t: 'zauber' },
  andere_kommt: { name: tx('Wenn eine andere Kreatur unter deiner Kontrolle ins Spiel kommt'), t: 'anderer', filter: { selbstAuch: false } },
  land_kommt: { name: tx('Wenn ein Land unter deiner Kontrolle ins Spiel kommt'), t: 'land' },
  andere_eigene_stirbt: { name: tx('Wenn eine andere Kreatur stirbt, die du kontrollierst'), t: 'andererTod', filter: { selbstAuch: false, nurEigen: true } },
  irgendeine_eigene_stirbt: { name: tx('Wenn diese oder eine andere Kreatur stirbt, die du kontrollierst'), t: 'andererTod', filter: { selbstAuch: true, nurEigen: true } },
  andere_stirbt: { name: tx('Wenn irgendeine andere Kreatur stirbt'), t: 'andererTod', filter: { selbstAuch: false, nurEigen: false } },
  irgendeine_stirbt: { name: tx('Wenn diese oder irgendeine andere Kreatur stirbt'), t: 'andererTod', filter: { selbstAuch: true, nurEigen: false } },
  immer: { name: tx('Dauerhaft, solange die Karte im Spiel ist') },
  beim_verrechnen: { name: tx('Wenn der Zauber verrechnet wird') },
  aktiviert: { name: tx('Wenn du die Kosten davor bezahlst') },
};
const ART = { ziel_kreatur: 'creature', ziel_kreatur_oder_planeswalker: 'creature or planeswalker', ziel_planeswalker: 'planeswalker', ziel_artefakt: 'artifact', ziel_verzauberung: 'enchantment', ziel_artefakt_oder_verzauberung: 'artifact or enchantment', ziel_land: 'land', ziel_nichtland: 'nonland permanent', ziel_bleibende: 'permanent' };
export const AN = {
  du: tx('du'), selbst: tx('diese Karte'), ausloeser: tx('die andere Kreatur'), angelegt: tx('die verzauberte oder ausgerüstete Kreatur'),
  ziel_beliebig: tx('ein beliebiges Ziel'), ziel_spieler: tx('ein Spieler deiner Wahl'), ziel_gegner: tx('ein Gegner deiner Wahl'), jeder_gegner: tx('jeder Gegner'), jeder_spieler: tx('jeder Spieler'),
  ziel_kreatur: tx('Kreatur deiner Wahl'), ziel_kreatur_oder_planeswalker: tx('Kreatur oder Planeswalker deiner Wahl'), ziel_planeswalker: tx('Planeswalker deiner Wahl'), ziel_artefakt: tx('Artefakt deiner Wahl'), ziel_verzauberung: tx('Verzauberung deiner Wahl'),
  ziel_artefakt_oder_verzauberung: tx('Artefakt oder Verzauberung deiner Wahl'), ziel_land: tx('Land deiner Wahl'), ziel_nichtland: tx('bleibende Karte deiner Wahl, kein Land'), ziel_bleibende: tx('bleibende Karte deiner Wahl'),
  alle_eigenen: tx('alle deine Kreaturen'), alle_anderen_eigenen: tx('alle deine anderen Kreaturen'), alle_gegnerischen: tx('alle gegnerischen Kreaturen'), alle_kreaturen: tx('alle Kreaturen'), alle_artefakte: tx('alle Artefakte'), alle_verzauberungen: tx('alle Verzauberungen'), alle_nichtlaender: tx('alle bleibenden Karten außer Ländern'),
};
const BLEIBEND = [...Object.keys(ART), 'alle_kreaturen', 'alle_gegnerischen', 'alle_artefakte', 'alle_verzauberungen', 'alle_nichtlaender'];
/** Wirkungen: f = Felder, an = erlaubte Empfänger */
export const WAS = {
  schaden: { name: tx('Schaden zufügen'), f: ['n'], an: ['ziel_beliebig', 'ziel_kreatur', 'ziel_kreatur_oder_planeswalker', 'ziel_spieler', 'ziel_gegner', 'jeder_gegner', 'jeder_spieler', 'alle_kreaturen', 'du'] },
  zerstoeren: { name: tx('Zerstören'), f: ['bis'], an: BLEIBEND },
  exil: { name: tx('Ins Exil schicken'), f: ['bis'], an: BLEIBEND },
  auf_hand: { name: tx('Zurück auf die Hand schicken'), f: ['bis'], an: BLEIBEND },
  karten_ziehen: { name: tx('Karten ziehen'), f: ['n'], an: ['du', 'ziel_spieler', 'jeder_gegner', 'jeder_spieler'] },
  abwerfen: { name: tx('Karten abwerfen'), f: ['n'], an: ['du', 'ziel_spieler', 'ziel_gegner', 'jeder_gegner', 'jeder_spieler'] },
  muehlen: { name: tx('Karten von der Bibliothek auf den Friedhof'), f: ['n'], an: ['du', 'ziel_spieler', 'ziel_gegner', 'jeder_gegner', 'jeder_spieler'] },
  leben_dazu: { name: tx('Leben dazubekommen'), f: ['n'], an: ['du', 'jeder_spieler'] },
  leben_verlieren: { name: tx('Leben verlieren'), f: ['n'], an: ['du', 'ziel_spieler', 'ziel_gegner', 'jeder_gegner', 'jeder_spieler'] },
  marken: { name: tx('+1/+1-Marken legen'), f: ['n', 'bis'], an: ['selbst', 'ausloeser', 'ziel_kreatur', 'alle_eigenen', 'alle_anderen_eigenen'] },
  staerker: { name: tx('Werte oder Fähigkeiten bis zum Zugende'), f: ['st', 'wd', 'kw', 'bis'], an: ['selbst', 'ausloeser', 'ziel_kreatur', 'alle_eigenen', 'alle_anderen_eigenen', 'alle_gegnerischen', 'alle_kreaturen'] },
  bonus: { name: tx('Werte oder Fähigkeiten dauerhaft'), f: ['st', 'wd', 'kw'], an: ['selbst', 'alle_eigenen', 'alle_anderen_eigenen', 'alle_gegnerischen', 'angelegt'] },
  spielstein: { name: tx('Kreaturen-Spielsteine erzeugen'), f: ['n', 'name', 'st', 'wd', 'farbe', 'kw', 'getappt'] },
  tappen: { name: tx('Tappen'), f: ['bis'], an: Object.keys(ART) },
  enttappen: { name: tx('Enttappen'), f: ['bis'], an: Object.keys(ART) },
  kampf: { name: tx('Deine Kreatur kämpft mit'), f: [], an: ['ziel_kreatur'] },
  biss: { name: tx('Deine Kreatur fügt Schaden in Höhe ihrer Stärke zu'), f: [], an: ['ziel_kreatur', 'ziel_kreatur_oder_planeswalker'] },
  aus_friedhof: { name: tx('Karte aus deinem Friedhof auf die Hand'), f: ['art'] },
  hellsicht: { name: tx('Oberste Karten ansehen, oben oder unten lassen'), f: ['n'] },
  ueberwachen: { name: tx('Oberste Karten ansehen, oben lassen oder in den Friedhof'), f: ['n'] },
  land_suchen: { name: tx('Standardland aus der Bibliothek suchen'), f: ['nach'] },
  neutralisieren: { name: tx('Zauber neutralisieren'), f: ['art', 'zahlt'] },
  exil_spielen: { name: tx('Oberste Karte ins Exil, bis Ende deines nächsten Zuges spielbar'), f: [] },
  regenerieren: { name: tx('Diese Karte regenerieren'), f: [] },
};
export const SEITE = { eigen: tx('nur deine'), fremd: tx('nur gegnerische') };
export const NUR = { andere: tx('nicht diese Karte selbst'), fliegend: tx('mit Flugfähigkeit'), ohne_fliegen: tx('ohne Flugfähigkeit'), getappt: tx('getappt'), angreifend: tx('angreifend'), blockend: tx('blockend'), im_kampf: tx('angreifend oder blockend'), staerke_min: tx('Stärke mindestens'), staerke_max: tx('Stärke höchstens'), widerstand_min: tx('Widerstandskraft mindestens'), widerstand_max: tx('Widerstandskraft höchstens'), manawert_min: tx('Manawert mindestens'), manawert_max: tx('Manawert höchstens') };
const NUR_ALLGEMEIN = ['andere', 'getappt', 'manawert_min', 'manawert_max'];
export const ZAUBER = { nichtkreatur: [tx('kein Kreaturzauber'), 'noncreature'], kreatur: [tx('Kreaturzauber'), 'creature'], spruch: [tx('Spontanzauber oder Hexerei'), 'instant or sorcery'], artefakt: [tx('Artefaktzauber'), 'artifact'], verzauberung: [tx('Verzauberungszauber'), 'enchantment'] };
export const BEDINGUNG = { typ: tx('Du kontrollierst eine Karte vom Typ'), laender: tx('So viele Länder hast du mindestens'), kreaturen: tx('So viele Kreaturen hast du mindestens'), gesamtstaerke: tx('Stärke deiner Kreaturen zusammen mindestens') };
export const FARBEN = { '': tx('farblos'), W: tx('Weiß'), U: tx('Blau'), B: tx('Schwarz'), R: tx('Rot'), G: tx('Grün') };
export const ARTEN = { aus_friedhof: { karte: [tx('beliebige Karte'), 'card'], kreatur: [tx('Kreaturenkarte'), 'creature'], bleibende: [tx('bleibende Karte'), 'permanent'], spruch: [tx('Spontanzauber oder Hexerei'), 'instant or sorcery'] }, neutralisieren: { zauber: [tx('beliebiger Zauber'), ''], ...Object.fromEntries(['kreatur', 'nichtkreatur', 'spruch'].map(a => [a, ZAUBER[a]])) } };
export const NACH = { hand: tx('auf die Hand'), spiel: tx('ins Spiel'), spiel_getappt: tx('getappt ins Spiel') };
export const kws = () => Object.keys(KW);
const eigen = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);

/** was für eine Zeile passt. lage: { spruch, aktiv, x, ausruestung } */
export const wannListe = l => l.spruch ? ['beim_verrechnen'] : l.aktiv ? ['aktiviert'] : Object.keys(WANN).filter(w => w !== 'beim_verrechnen' && w !== 'aktiviert');
export const wasListe = (l, wann) => wann === 'immer' ? ['bonus'] : Object.keys(WAS).filter(w => w !== 'bonus' && (w !== 'neutralisieren' || l.spruch) && (w !== 'regenerieren' || l.aktiv));
export const anListe = (l, wann, was) => (WAS[was].an || []).filter(a => (a !== 'selbst' || !l.spruch) && (a !== 'ausloeser' || wann === 'andere_kommt') && (a !== 'angelegt' || l.anlage));
export const nurListe = an => !ART[an] ? [] : an === 'ziel_kreatur' ? Object.keys(NUR) : NUR_ALLGEMEIN;

// ---- strenge Prüfung ----
const halt = t => { throw Error(t); };
const objekt = (v, was) => v && typeof v === 'object' && !Array.isArray(v) ? v : halt(tx('{was}: ein Objekt fehlt.', { was }));
const liste = (v, max, was) => Array.isArray(v) && v.length >= 1 && v.length <= max ? v : halt(tx('{was}: erlaubt sind 1 bis {max} Einträge.', { was, max }));
const ganz = (v, a, b, was) => Number.isInteger(v) && v >= a && v <= b ? v : halt(tx('{was}: erlaubt ist eine ganze Zahl von {a} bis {b}.', { was, a, b }));
const wahl = (v, l, was) => typeof v === 'string' && l.includes(v) ? v : halt(tx('{was}: „{wert}“ ist nicht erlaubt.', { was, wert: String(v).slice(0, 40) }));
const da = v => v !== undefined && v !== null && v !== false;
const nurFelder = (o, l, was) => { for (const k of Object.keys(o)) if (!l.includes(k) && da(o[k])) halt(tx('{was}: das Feld „{wert}“ gibt es nicht.', { was, wert: k.slice(0, 40) })); };
const wort = (v, was) => typeof v === 'string' && /^[A-Za-z][A-Za-z' -]{0,29}$/.test(v) ? v : halt(tx('{was}: nur englische Buchstaben, höchstens 30.', { was }));

function normWirkung(w, l, wann) {
  objekt(w, 'wirkung'); const was = wahl(w.was, wasListe(l, wann), 'was'), B = WAS[was], n = { was };
  nurFelder(w, ['was', ...B.f, ...(B.an ? ['an', 'seite', 'nur', 'nur_n'] : [])], was);
  for (const f of B.f) {
    if (f === 'n') n.n = w.n === 'x' && l.x ? 'x' : ganz(w.n, 1, 20, 'n');
    else if (f === 'st' || f === 'wd') n[f] = ganz(w[f] ?? 0, was === 'spielstein' ? 0 : -20, 20, f);
    else if (f === 'kw') n.kw = !da(w.kw) || !w.kw.length ? [] : [...new Set(liste(w.kw, MAX_TEIL, 'kw').map(k => wahl(k, kws(), 'kw')))];
    else if (f === 'bis') { if (da(w.bis)) n.bis = ganz(w.bis, 1, 3, 'bis'); }
    else if (f === 'name') n.name = wort(w.name, 'name');
    else if (f === 'farbe') n.farbe = wahl(w.farbe ?? '', Object.keys(FARBEN), 'farbe');
    else if (f === 'getappt') { if (w.getappt === true) n.getappt = true; else if (da(w.getappt)) halt(tx('{was}: „{wert}“ ist nicht erlaubt.', { was: 'getappt', wert: String(w.getappt).slice(0, 40) })); }
    else if (f === 'art') n.art = wahl(w.art, Object.keys(ARTEN[was]), 'art');
    else if (f === 'zahlt') n.zahlt = ganz(w.zahlt ?? 0, 0, 20, 'zahlt');
    else if (f === 'nach') n.nach = wahl(w.nach, Object.keys(NACH), 'nach');
  }
  if ((was === 'staerker' || was === 'bonus') && !n.st && !n.wd && !n.kw.length) halt(tx('Werte und Fähigkeiten sind leer.'));
  if (was === 'spielstein' && !n.wd) halt(tx('Ein Spielstein braucht mindestens 1 Widerstandskraft.'));
  if (!B.an) return n;
  n.an = wahl(w.an, anListe(l, wann, was), 'an');
  if (n.bis && !ART[n.an]) halt(tx('„Bis zu“ geht nur bei Zielen.'));
  if (da(w.seite)) { if (!ART[n.an]) halt(tx('Diese Einschränkung geht nur bei Zielen.')); n.seite = wahl(w.seite, Object.keys(SEITE), 'seite'); }
  if (da(w.nur)) { n.nur = wahl(w.nur, nurListe(n.an), 'nur'); if (/_(min|max)$/.test(n.nur)) n.nur_n = ganz(w.nur_n, 0, 20, 'nur_n'); else if (da(w.nur_n)) halt(tx('{was}: das Feld „{wert}“ gibt es nicht.', { was, wert: 'nur_n' })); } else if (da(w.nur_n)) halt(tx('{was}: das Feld „{wert}“ gibt es nicht.', { was, wert: 'nur_n' }));
  return n;
}
/** eine Fähigkeit prüfen und sauber neu aufbauen; wirft mit Grund. lage wie oben */
export function norm(t, l) {
  objekt(t, 'faehigkeit'); nurFelder(t, ['wann', 'zauber', 'bedingung', 'darf', 'wirkungen'], 'faehigkeit');
  const wann = wahl(t.wann, wannListe(l), 'wann'), n = { wann };
  if (da(t.zauber)) { if (wann !== 'zauber_gewirkt') halt(tx('{was}: das Feld „{wert}“ gibt es nicht.', { was: wann, wert: 'zauber' })); n.zauber = wahl(t.zauber, Object.keys(ZAUBER), 'zauber'); }
  if (da(t.bedingung)) {
    const b = objekt(t.bedingung, 'bedingung'), art = wahl(b.art, Object.keys(BEDINGUNG).filter(a => a !== 'gesamtstaerke' || wann !== 'immer'), 'bedingung'); nurFelder(b, ['art', art === 'typ' ? 'typ' : 'n'], 'bedingung');
    n.bedingung = art === 'typ' ? { art, typ: typeof b.typ === 'string' && /^[A-Za-z]{2,20}$/.test(b.typ) ? b.typ.toLowerCase() : halt(tx('{was}: nur englische Buchstaben, höchstens 30.', { was: 'typ' })) } : { art, n: ganz(b.n, 1, 100, 'bedingung n') };
  }
  if (t.darf === true) { if (wann === 'immer') halt(tx('Dauerhafte Wirkungen sind nie freiwillig.')); n.darf = true; } else if (da(t.darf)) halt(tx('{was}: „{wert}“ ist nicht erlaubt.', { was: 'darf', wert: String(t.darf).slice(0, 40) }));
  n.wirkungen = liste(t.wirkungen, MAX_TEIL, 'wirkungen').map(w => normWirkung(w, l, wann));
  if (n.bedingung && n.wirkungen.some(w => w.an === 'angelegt')) halt(tx('Bei ausgerüsteten oder verzauberten Kreaturen geht keine Bedingung.'));
  return n;
}
// Ohne Karte (Datei, Sicherung) gilt die weiteste Lage je Zeitpunkt; ob es zur Karte passt, prüft anwenden() noch einmal.
const weit = t => ({ x: true, anlage: true, spruch: t?.wann === 'beim_verrechnen', aktiv: t?.wann === 'aktiviert' });
const text = (v, max) => typeof v === 'string' && v.length && v.length <= max ? v : halt(tx('Ein Text fehlt oder ist zu lang.'));
/** ganze Erklärung einer Karte prüfen; wirft mit Grund */
export function normKarte(e) {
  objekt(e, tx('Erklärung')); const n = { oid: typeof e.oid === 'string' && UUID.test(e.oid) ? e.oid : halt(tx('Eine Kartennummer stimmt nicht')), name: text(e.name, 300), am: Number.isFinite(e.am) && e.am >= 0 && e.am < 1e14 ? e.am : 0 };
  n.teile = liste(e.teile, 30, tx('Erklärung')).map(t => { objekt(t, tx('Erklärung')); const zeile = text(t.zeile, 3000); return t.hand === true ? { zeile, hand: true } : { zeile, faehigkeiten: liste(t.faehigkeiten, MAX_TEIL, 'faehigkeiten').map(f => norm(f, weit(f))) }; });
  return n;
}
export const normListe = l => { if (!Array.isArray(l) || l.length > MAX_KARTEN) halt(tx('Die Liste der Erklärungen fehlt oder ist zu lang.')); return [...new Map(l.map(normKarte).map(e => [e.oid, e])).values()]; };

// ---- Bausteine -> Engine ----
function zielAus(w) {
  const z = { art: ART[w.an] }; if (w.seite) z.seite = w.seite; if (w.bis) { z.bis = true; z.anzahl = w.bis; }
  const m = w.nur?.match(/^(.+)_(min|max)$/);
  if (m) z.bed = { was: { staerke: 'st', widerstand: 'wd', manawert: 'mw' }[m[1]], n: w.nur_n, min: m[2] === 'min' };
  else if (w.nur === 'andere') z.andere = true;
  else if (w.nur === 'fliegend' || w.nur === 'ohne_fliegen') z.flug = w.nur === 'fliegend';
  else if (w.nur) z.lage = { getappt: 'getappt', angreifend: 'an', blockend: 'block', im_kampf: 'kampf' }[w.nur];
  return z;
}
const WEN = { selbst: { selbst: true }, ausloeser: { jene: true }, alle_eigenen: { alle: 'eigen' }, alle_anderen_eigenen: { alle: 'eigen', andere: true }, alle_gegnerischen: { alle: 'fremd' }, alle_kreaturen: { alle: 'alle' } };
const LEUTE = { du: { an: 'ich' }, jeder_gegner: { an: 'gegner' }, jeder_spieler: { an: 'jeder' }, ziel_spieler: { an: 'einer' }, ziel_gegner: { an: 'einer', nurGegner: true } };
function fxAus(w) {
  const { was, an, n } = w, wen = WEN[an] || { ziel: zielAus(w) };
  if (was === 'schaden') return { t: 'schaden', n, ...(an === 'ziel_beliebig' ? { ziel: { art: 'alles' } } : an === 'ziel_spieler' ? { ziel: { art: 'spieler' } } : an === 'ziel_gegner' ? { ziel: { art: 'spieler', seite: 'fremd' } } : an === 'alle_kreaturen' ? { an: 'kreaturen' } : LEUTE[an] || wen) };
  if (['zerstoeren', 'exil', 'auf_hand'].includes(was)) {
    const wie = { zerstoeren: 'gy', exil: 'ex', auf_hand: 'hand' }[was], alle = { alle_kreaturen: { art: 'creature' }, alle_gegnerischen: { art: 'creature', seite: 'fremd' }, alle_artefakte: { art: 'artifact' }, alle_verzauberungen: { art: 'enchantment' }, alle_nichtlaender: { art: 'nonland permanent' } }[an];
    return alle ? { t: 'alle', wie, ...alle } : { t: 'weg', wie, ziel: zielAus(w) };
  }
  if (was === 'karten_ziehen') return { t: 'zieh', n, ...(an === 'ziel_spieler' ? { wahlSpieler: true } : LEUTE[an]) };
  if (was === 'abwerfen') return { t: 'abwurf', n, ...LEUTE[an] };
  if (was === 'muehlen') return { t: 'muehle', n, ...LEUTE[an] };
  if (was === 'leben_dazu') return { t: 'leben', n, ...LEUTE[an] };
  if (was === 'leben_verlieren') return { t: 'leben', n, minus: true, ...LEUTE[an] };
  if (was === 'marken') return { t: 'marken', n, ...wen };
  if (was === 'staerker') return { t: 'pump', st: w.st, wd: w.wd, kw: w.kw, ...wen };
  if (was === 'spielstein') return { t: 'stein', n, name: w.name, pt: `${w.st}/${w.wd}`, farbe: w.farbe, kw: w.kw, getappt: !!w.getappt };
  if (was === 'tappen' || was === 'enttappen') return { t: was, ziel: zielAus(w) };
  if (was === 'kampf' || was === 'biss') return { t: 'biss', ...(was === 'kampf' ? { kampf: true } : {}), von: { art: 'creature', seite: 'eigen' }, ziel: zielAus(w) };
  if (was === 'aus_friedhof') return { t: 'zurueck', art: ARTEN.aus_friedhof[w.art][1] };
  if (was === 'hellsicht' || was === 'ueberwachen') return { t: 'scry', n, ...(was === 'ueberwachen' ? { gy: true } : {}) };
  if (was === 'land_suchen') return { t: 'landsuche', nach: w.nach === 'hand' ? 'hand' : 'bf', getappt: w.nach === 'spiel_getappt' };
  if (was === 'neutralisieren') return { t: 'gegen', art: ARTEN.neutralisieren[w.art][1], zahlt: w.zahlt };
  return { t: was === 'exil_spielen' ? 'impuls' : 'regenerieren' };
}
const wennAus = b => b.art === 'typ' ? { kontrolliert: b.typ } : b.art === 'gesamtstaerke' ? { gesamtStaerke: b.n } : { mindestens: b.n, von: b.art === 'laender' ? 'land' : 'creature' };
const bonusAus = (w, b) => ({ st: w.st, wd: w.wd, kw: w.kw, ...(w.an === 'selbst' ? { t: 'selbst' } : w.an === 'angelegt' ? { t: 'anlage' } : { t: 'bonus', wen: w.an === 'alle_gegnerischen' ? 'fremd' : 'eigen', andere: w.an === 'alle_anderen_eigenen' }), ...(b ? { wenn: wennAus(b) } : {}) });
const wirkungenAus = t => t.wirkungen.map(w => ({ ...fxAus(w), ...(t.bedingung ? { wenn: wennAus(t.bedingung) } : {}), ...(t.darf ? { darf: 1 } : {}) }));

// ---- Speicher der bestätigten Erklärungen ----
const alle = new Map(); let stand = 0;
export const setze = l => { alle.clear(); for (const e of l) alle.set(e.oid, e); stand++; };
export const alleErklaerungen = () => [...alle.values()];
export const fuer = k => k?.oid && alle.get(k.oid) || null;
export const nummer = k => fuer(k) ? stand : 0;
/** einen Teil setzen (teil = null löscht ihn) */
export function merke(k, zeile, teil) {
  const e = fuer(k) || { oid: k.oid, name: k.name, teile: [] }, teile = e.teile.filter(t => t.zeile !== zeile); if (teil) teile.push({ zeile, ...teil });
  if (teile.length) alle.set(k.oid, normKarte({ ...e, am: Date.now(), teile })); else alle.delete(k.oid); stand++;
}
/** fremde Erklärungen dazu; ersetzen: auch vorhandene. Zahl der übernommenen */
export function dazu(l, ersetzen) { let n = 0; for (const e of l) if (ersetzen || !alle.has(e.oid)) { alle.set(e.oid, e); n++; } stand++; return n; }

// ---- Lücken einer Karte ----
/** { spruch, aktiv, x, anlage } zu einer offenen Zeile dieser Kartenseite */
export function lage(k, zeile) {
  const spruch = Z.istSpruch(k), a = !spruch && Z.faehigkeiten({ ...k, text: zeile })[0];
  return { spruch, aktiv: !!a, x: spruch ? /\{X\}/.test(k.kosten || '') : !!a && (/\{X\}/.test(a.mana) || a.treue === 'x'), anlage: /\b(Aura|Equipment)\b/.test(k.typ || '') };
}
/** offene Zeilen einer Kartenseite, so wie die Erklärung sie ersetzt; ein Zauber wirkt als Ganzes und ist ein einziger Teil */
const zeilen = (k, f) => { const l = f.offen.slice(0, f.offen.length - f.nebenan); return Z.istSpruch(k) ? l.length ? [l.join('\n')] : [] : l; };
const seiten = k => [Z.seite(k, 0), Z.seite(k, 1)].filter(Boolean);
/** alle Teile, die die App nicht von selbst versteht: { k: Kartenseite, zeile, lage, teil: Erklärung dazu oder null } */
export function luecken(k) {
  if (!k?.oid) return []; const e = fuer(k);
  return seiten(k).flatMap(s => { const f = basis(s), l = zeilen(s, f), sagt = new Set(Z.vonHand({ offen: l }, s)); return (Z.istSpruch(s) ? l : l.filter(z => sagt.has(z) || Z.faehigkeiten({ ...s, text: z }).some(a => !a.gibt && !a.verstanden))).map(zeile => ({ k: s, zeile, lage: lage(s, zeile), teil: e?.teile.find(t => t.zeile === zeile) || null })); });
}
export const offen = k => luecken(k).filter(x => !x.teil);
const gilt = (k, zeile) => { const t = fuer(k)?.teile.find(t => t.zeile === zeile); if (!t || t.hand) return null; try { return t.faehigkeiten.map(f => norm(f, lage(k, zeile))); } catch { return null; } };
/** Erklärungen in das Ergebnis des Lesers einsetzen: nur für Zeilen, die er offen lässt */
export function anwenden(f, k) {
  const neu = { ...f, ausloeser: [...f.ausloeser], statisch: [...f.statisch], aktiv: [...f.aktiv], offen: [...f.offen] }; let n = 0;
  for (const zeile of zeilen(k, f)) {
    const t = gilt(k, zeile); if (!t) continue; n++;
    if (Z.istSpruch(k)) { neu.spruch = t.flatMap(wirkungenAusNr); neu.offen = f.offen.slice(f.offen.length - f.nebenan); break; }
    neu.offen.splice(neu.offen.indexOf(zeile), 1);
    for (const x of t) {
      if (x.wann === 'immer') neu.statisch.push(...x.wirkungen.map(w => bonusAus(w, x.bedingung)));
      else if (x.wann === 'aktiviert') { const kosten = kostenVon(k, zeile); if (kosten && !lage(k, zeile).x) neu.aktiv.push({ ...kosten, fx: wirkungenAus(x) }); }   // Kosten, die der Computer nicht kennt, nutzt er nicht
      else { const W = WANN[x.wann], filter = x.zauber ? { zauber: ZAUBER[x.zauber][1] } : W.filter; neu.ausloeser.push({ t: W.t, fx: wirkungenAus(x), ...(filter ? { filter } : {}) }); }
    }
  }
  if (!n) return f;
  neu.stufe = !neu.offen.length ? 'voll' : 'teil'; return neu;
}
/** mehrere Fähigkeiten eines Zaubers: jede „darf“-Frage für sich */
const wirkungenAusNr = (t, i) => wirkungenAus(t).map(f => f.darf ? { ...f, darf: i + 1 } : f);
/** Wirkung einer erklärten aktivierten Fähigkeit oder null */
export const aktivFx = (k, zeile) => { const t = fuer(k) && gilt(k, zeile); return t ? t.flatMap(wirkungenAusNr) : null; };

// ---- Kontrollsatz ----
const mitVorzeichen = n => (n >= 0 ? '+' : '') + n;
function empfaenger(w) {
  const zus = [w.seite && SEITE[w.seite], w.nur && NUR[w.nur] + (w.nur_n !== undefined ? ` ${w.nur_n}` : '')].filter(Boolean);
  return (w.bis ? tx('bis zu {n}-mal', { n: w.bis }) + ' ' : '') + AN[w.an] + (zus.length ? ` (${zus.join(', ')})` : '');
}
function wirkungSatz(w) {
  const kw = (w.kw || []).map(k => KW[k]).join(', '), werte = [...(w.st || w.wd ? [`${mitVorzeichen(w.st)}/${mitVorzeichen(w.wd)}`] : []), ...(kw ? [kw] : [])].join(', '), p = { n: w.n === 'x' ? 'X' : w.n, an: w.an ? empfaenger(w) : '', werte };
  switch (w.was) {
    case 'schaden': return tx('{n} Schaden an: {an}', p);
    case 'karten_ziehen': return tx('{n} Karte(n) ziehen: {an}', p);
    case 'abwerfen': return tx('{n} Karte(n) abwerfen: {an}', p);
    case 'muehlen': return tx('{n} Karte(n) von der Bibliothek auf den Friedhof: {an}', p);
    case 'leben_dazu': return tx('{n} Leben dazu: {an}', p);
    case 'leben_verlieren': return tx('{n} Leben weniger: {an}', p);
    case 'marken': return tx('{n} +1/+1-Marke(n) auf: {an}', p);
    case 'staerker': return tx('{werte} bis zum Zugende für: {an}', p);
    case 'bonus': return tx('{werte} für: {an}', p);
    case 'spielstein': return tx('{n} Spielstein(e) {name} {pt} ({farbe}){mehr}', { n: p.n, name: w.name, pt: `${w.st}/${w.wd}`, farbe: FARBEN[w.farbe], mehr: [kw && `, ${kw}`, w.getappt && `, ${tx('getappt')}`].filter(Boolean).join('') });
    case 'hellsicht': case 'ueberwachen': return `${WAS[w.was].name} (${p.n})`;
    case 'aus_friedhof': return `${WAS[w.was].name}: ${ARTEN.aus_friedhof[w.art][0]}`;
    case 'land_suchen': return `${WAS[w.was].name}: ${NACH[w.nach]}`;
    case 'neutralisieren': return `${WAS[w.was].name}: ${ARTEN.neutralisieren[w.art][0]}${w.zahlt ? `, ${tx('außer er bezahlt {n} Mana', { n: w.zahlt })}` : ''}`;
    default: return WAS[w.was].name + (w.an ? `: ${empfaenger(w)}` : '');
  }
}
/** Erklärung in Klartext; t muss geprüft sein */
export function satz(t) {
  const b = t.bedingung, wenn = b ? `${BEDINGUNG[b.art]} ${b.typ || b.n}` : '';
  return `${WANN[t.wann].name}${t.zauber ? ` (${ZAUBER[t.zauber][0]})` : ''}${wenn ? `, ${tx('falls')}: ${wenn}` : ''} – ${t.darf ? `${tx('du darfst')}: ` : ''}${t.wirkungen.map(wirkungSatz).join(`; ${tx('danach')} `)}.`;
}

// ---- KI-Anfrage und Antwort ----
// Die Anfrage ist englisch wie die Kartentexte. Die App ruft keinen Dienst auf, der Nutzer kopiert sie selbst.
export function anfrage(k) {
  const l = luecken(k), werte = o => Object.keys(o).filter(Boolean).join(', ');
  const wer = w => { const a = WAS[w].an; return !a ? '' : a === BLEIBEND ? `"an" (any ziel_... of a permanent, ${a.filter(x => !ART[x]).join(', ')})` : a.every(x => ART[x]) && a.length > 2 ? '"an" (any ziel_... of a permanent)' : `"an" (${a.join(', ')})`; };
  const bausteine = Object.keys(WAS).filter(w => !['bonus', 'neutralisieren', 'regenerieren'].includes(w) || l.some(x => wannListe(x.lage).some(z => wasListe(x.lage, z).includes(w))))
    .map(w => `- "${w}": ${[...WAS[w].f.map(f => f === 'art' ? `"art" (${werte(ARTEN[w])})` : `"${f}"`), wer(w)].filter(Boolean).join(', ') || 'no fields'}${{ bonus: ' - only and always with "wann":"immer"', neutralisieren: ' - only on spells', regenerieren: ' - only on activated abilities' }[w] || ''}`);
  const teile = l.map((x, i) => `Line ${i + 1} (${x.k.name}, ${x.k.typ}): ${JSON.stringify(x.zeile)}\n  allowed "wann": ${wannListe(x.lage).join(', ')}${x.lage.x ? '\n  "n" may also be "x" (the X in the cost)' : ''}`);
  return `Translate rules text of a Magic: The Gathering card into building blocks for my card game app.

Card: ${k.name}
Type: ${k.typ}
Cost: ${k.kosten || '-'}${k.pt ? `\nPower/toughness: ${k.pt}` : ''}
Full rules text:
${k.text}

My app does not understand these lines:
${teile.join('\n')}

Allowed "was" with their fields (ziel_... of a permanent: ${werte(ART)}):
${bausteine.join('\n')}
"selbst" is not possible on instants and sorceries, "ausloeser" only with "andere_kommt", "angelegt" only on Auras and Equipment.

Meaning of the values:
wann (when): kommt_ins_spiel = enters, stirbt = dies, greift_an = attacks, blockt = blocks, wird_geblockt = becomes blocked, trifft_gegner = deals combat damage to a player, versorgung = your upkeep, endsegment = your end step, zauber_gewirkt = you cast a spell (optional "zauber": ${werte(ZAUBER)}), andere_kommt = another creature you control enters, land_kommt = a land you control enters, andere_eigene_stirbt = another creature you control dies, irgendeine_eigene_stirbt = this or another creature you control dies, andere_stirbt = another creature dies, irgendeine_stirbt = this or another creature dies, immer = static ability, beim_verrechnen = spell resolves, aktiviert = activated ability, the cost is already known.
was (what): schaden = damage, zerstoeren = destroy, exil = exile, auf_hand = return to owner's hand, karten_ziehen = draw, abwerfen = discard, muehlen = mill, leben_dazu = gain life, leben_verlieren = lose life, marken = +1/+1 counters, staerker = st/wd and keywords until end of turn, bonus = permanent st/wd and keywords, spielstein = create creature tokens, tappen = tap, enttappen = untap, kampf = your creature fights, biss = your creature deals damage equal to its power, aus_friedhof = return a card from your graveyard to your hand, hellsicht = scry, ueberwachen = surveil, land_suchen = search for a basic land, neutralisieren = counter target spell, exil_spielen = exile top card, play it until the end of your next turn, regenerieren = regenerate this.
an (who): du = you, selbst = this card, ausloeser = the creature that entered, angelegt = enchanted or equipped creature, ziel_... = target ..., jeder_gegner = each opponent, jeder_spieler = each player, alle_eigenen = creatures you control, alle_anderen_eigenen = other creatures you control, alle_gegnerischen = creatures your opponents control, alle_... = all ...
Fields: "n" 1 to 20. "st"/"wd" power/toughness, -20 to 20. "kw" list out of: ${kws().join(', ')} (unblockbar = can't be blocked). "bis" 1 to 3, only for "up to N targets". "farbe" W, U, B, R, G or "". "name" creature type of the token. "getappt" true = enters tapped. "zahlt" = "unless its controller pays N", otherwise 0. "nach" ${werte(NACH)}.
Optional for ziel_... on permanents: "seite" eigen (you control) or fremd (you don't control); "nur" ${werte(NUR)} (with a number in "nur_n" for ..._min and ..._max). Only ziel_kreatur allows every "nur", all others only ${NUR_ALLGEMEIN.join(', ')}.
Optional per ability: "darf" true for "you may"; "bedingung" {"art":"typ","typ":"elf"} = if you control an Elf, or {"art":"laender"|"kreaturen"|"gesamtstaerke","n":3} = at least that many lands, creatures, or total power.

Rules:
- Use only the values above. Never invent values or fields.
- The blocks must match the line exactly and completely. If anything of it cannot be expressed (other conditions, other costs, choices between modes, durations, amounts that depend on something), answer "geht_nicht": true for that line. Do not guess or simplify.
- Several effects in order go into one "wirkungen" list, separate abilities into separate entries.
- Answer with JSON only, no explanation, in this format:
{"zeilen":[{"zeile":1,"faehigkeiten":[{"wann":"kommt_ins_spiel","wirkungen":[{"was":"schaden","n":2,"an":"ziel_kreatur","seite":"fremd"}]}]},{"zeile":2,"geht_nicht":true}]}`;
}
/** Antwort der KI prüfen: [{ zeile (Originaltext), faehigkeiten } | { zeile, hand: true }]; wirft mit Grund */
export function antwort(k, roh) {
  const s = String(roh ?? ''); if (s.length > 50000) halt(tx('Die Antwort ist zu lang.'));
  const a = s.indexOf('{'), b = s.lastIndexOf('}'); let d; try { d = JSON.parse(s.slice(a, b + 1)); } catch { halt(tx('Darin steht keine gültige Antwort. Kopiere die ganze Antwort der KI.')); }
  const l = luecken(k), da_ = new Set(); objekt(d, tx('Antwort')); nurFelder(d, ['zeilen'], tx('Antwort'));
  return liste(d.zeilen, 30, 'zeilen').map(z => {
    objekt(z, 'zeile'); nurFelder(z, ['zeile', 'faehigkeiten', 'geht_nicht'], 'zeile'); const x = l[ganz(z.zeile, 1, l.length, 'zeile') - 1];
    if (da_.has(x)) halt(tx('Eine Zeile kommt doppelt vor.')); da_.add(x);
    if (z.geht_nicht === true) return { zeile: x.zeile, hand: true };
    return { zeile: x.zeile, faehigkeiten: liste(z.faehigkeiten, MAX_TEIL, 'faehigkeiten').map(f => norm(f, x.lage)) };
  });
}

// ---- Datei zum Weitergeben ----
export const schreibe = l => JSON.stringify({ app: 'kartenduell-erklaerungen', version: 1, erklaerungen: l });
export function lies(inhalt) {
  if (inhalt.length > MAX_DATEI) halt(tx('Die Datei ist zu groß'));
  let d; try { d = JSON.parse(inhalt); } catch { halt(tx('Das ist keine JSON-Datei')); }
  objekt(d, tx('Der Inhalt')); if (d.app !== 'kartenduell-erklaerungen' || d.version !== 1) halt(tx('Das ist keine Datei mit Kartenerklärungen.'));
  return normListe(d.erklaerungen);
}
