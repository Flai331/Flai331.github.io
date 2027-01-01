// Sicherungsdatei schreiben und streng geprüft lesen. Ohne Oberfläche.
import { UUID } from './scryfall.js';
import { FORMATE } from './regeln.js';
import { zustandNorm, leererFilter, SORTEN } from './sammlung.js';
import { SYSTEME, standard } from './faecher.js';

export const MAX_BYTES = 2e7;
const fehler = t => { throw Error(`Die Sicherung ist ungültig: ${t}.`); };
const objekt = (v, was) => v && typeof v === 'object' && !Array.isArray(v) ? v : fehler(`${was} ist kein Objekt`);
const liste = (v, max, was) => Array.isArray(v) && v.length <= max ? v : fehler(`${was} ist keine Liste oder zu lang`);
const text = (v, max, was) => v == null ? '' : typeof v === 'string' && v.length <= max ? v : fehler(`${was} ist kein Text oder zu lang`);
const zahl = (v, a, b, was) => typeof v === 'number' && v >= a && v <= b ? v : fehler(`${was} ist keine gültige Zahl`);
const ganz = (v, a, b, was) => Number.isInteger(zahl(v, a, b, was)) ? v : fehler(`${was} ist keine ganze Zahl`);
const ja = (v, was) => v == null ? false : typeof v === 'boolean' || v === 0 || v === 1 ? !!v : fehler(`${was} ist weder ja noch nein`);
const texte = (v, max, lang, was) => liste(v ?? [], max, was).map(s => text(s, lang, was));

function karte(x, deck) {
  objekt(x, 'Eine Karte');
  const k = { id: typeof x.id === 'string' && UUID.test(x.id) ? x.id : fehler('Eine Kartennummer stimmt nicht'), n: ganz(x.n, 1, 1e6, 'Die Anzahl'), foil: ja(x.foil, 'Foil') };
  if (ja(x.proxy, 'Proxy')) k.proxy = true;
  if (deck) k.zone = ['main', 'side', 'chef'].includes(x.zone ?? 'main') ? x.zone ?? 'main' : fehler('Ein Deckbereich ist unbekannt');
  else {
    k.lang = text(x.lang, 8, 'Die Sprache'); k.zustand = zustandNorm(text(x.zustand, 40, 'Der Zustand'));
    const notiz = text(x.notiz, 500, 'Eine Notiz'), fach = text(x.fach, 60, 'Ein Fach'); if (notiz) k.notiz = notiz; if (fach) k.fach = fach;
  }
  return k;
}
function deck(d) {
  objekt(d, 'Ein Deck');
  const n = { id: typeof d.id === 'string' && /^[a-z0-9]{1,16}$/.test(d.id) ? d.id : fehler('Eine Decknummer stimmt nicht'), name: text(d.name, 200, 'Ein Deckname') || 'Deck', karten: liste(d.karten, 5000, 'Ein Deck').map(x => karte(x, true)), am: d.am == null ? 0 : zahl(d.am, 0, 1e14, 'Ein Datum') };
  if (d.format != null) n.format = Object.hasOwn(FORMATE, d.format) ? d.format : fehler('Ein Format ist unbekannt');
  if (d.budget != null) n.budget = zahl(d.budget, 0, 1e7, 'Ein Budget');
  if (ja(d.ohneHausregeln, 'Hausregeln')) n.ohneHausregeln = true;
  return n;
}
function einstellungen(o) {
  objekt(o, 'Die Einstellungen');
  const e = {}, f = objekt(o.filter ?? {}, 'Der Filter'), a = { ...standard(), ...objekt(o.ablage ?? {}, 'Die Ablage') };
  if (o.set != null) e.set = text(o.set, 10, 'Das Set');
  if (o.auch != null) e.auch = ja(o.auch, 'Auch in die Sammlung');
  if (o.ziel != null) e.ziel = text(o.ziel, 20, 'Das Ziel');
  e.sort = Object.hasOwn(SORTEN, o.sort ?? 'name') ? o.sort ?? 'name' : fehler('Die Sortierung ist unbekannt');
  e.filter = Object.fromEntries(Object.keys(leererFilter()).map(g => [g, texte(f[g], 500, 20, 'Der Filter')]));
  e.ablage = { system: Object.hasOwn(SYSTEME, a.system) ? a.system : fehler('Das Ablage-System ist unbekannt'), proFach: ganz(a.proFach, 1, 100000, 'Karten pro Fach'),
    ordner: ja(a.ordner, 'Ordner'), bulk: ja(a.bulk, 'Bulk'), ordnerAb: zahl(a.ordnerAb, 0, 1e6, 'Die Ordnergrenze'), behalten: texte(a.behalten, 20000, 200, 'Die Behalten-Liste') };
  e.hausregeln = texte(o.hausregeln, 2000, 200, 'Die Hausregeln').filter(Boolean);
  return e;
}
/** Spielbilanz: flache Einträge */
const bilanz = v => liste(v ?? [], 10000, 'Die Spielbilanz').map(e => {
  const paare = Object.entries(objekt(e, 'Ein Bilanzeintrag'));
  if (paare.length > 20 || paare.some(([k, w]) => !/^[a-zA-Z]{1,20}$/.test(k) || !(typeof w === 'boolean' || Number.isFinite(w) || (typeof w === 'string' && w.length <= 200)))) fehler('Ein Bilanzeintrag ist zu groß oder hat falsche Werte');
  return Object.fromEntries(paare);
});

export const schreibe = d => JSON.stringify({ app: 'kartenduell', version: 1, am: new Date().toISOString(), name: d.name || '', sammlung: d.sammlung, decks: d.decks.map(x => ({ ...x, name: String(x.name).slice(0, 200) })), opt: d.opt, bilanz: d.bilanz || [] });
/** Text -> {name, sammlung, decks, opt, bilanz}; wirft bei allem, was nicht passt */
export function lies(inhalt) {
  if (inhalt.length > MAX_BYTES) fehler('Die Datei ist zu groß');
  let d; try { d = JSON.parse(inhalt); } catch { fehler('Das ist keine JSON-Datei'); }
  objekt(d, 'Der Inhalt');
  if (d.app !== 'kartenduell' || d.version !== 1) fehler('Das ist keine Kartenduell-Sicherung dieser Version');
  const decks = liste(d.decks, 2000, 'Die Deckliste').map(deck);
  if (new Set(decks.map(x => x.id)).size !== decks.length) fehler('Zwei Decks haben dieselbe Nummer');
  return { name: text(d.name, 20, 'Der Name'), sammlung: liste(d.sammlung, 100000, 'Die Sammlung').map(x => karte(x)), decks, opt: einstellungen(d.opt ?? {}), bilanz: bilanz(d.bilanz) };
}
