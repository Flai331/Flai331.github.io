// Sicherungsdatei schreiben und streng geprüft lesen. Ohne Oberfläche.
import { UUID } from './scryfall.js';
import { tx } from './i18n.js';
import { FORMATE } from './regeln.js';
import { zustandNorm, leererFilter, SORTEN } from './sammlung.js';
import { SYSTEME, standard } from './faecher.js';
import { normListe } from './erklaerung.js';

export const MAX_BYTES = 2e7;
const fehler = grund => { throw Error(tx('Die Sicherung ist ungültig: {grund}.', { grund })); };
const mit = (satz, was) => fehler(tx(satz, { was }));
const objekt = (v, was) => v && typeof v === 'object' && !Array.isArray(v) ? v : mit('{was} ist kein Objekt', was);
const liste = (v, max, was) => Array.isArray(v) && v.length <= max ? v : mit('{was} ist keine Liste oder zu lang', was);
const text = (v, max, was) => v == null ? '' : typeof v === 'string' && v.length <= max ? v : mit('{was} ist kein Text oder zu lang', was);
const zahl = (v, a, b, was) => typeof v === 'number' && v >= a && v <= b ? v : mit('{was} ist keine gültige Zahl', was);
const ganz = (v, a, b, was) => Number.isInteger(zahl(v, a, b, was)) ? v : mit('{was} ist keine ganze Zahl', was);
const ja = (v, was) => v == null ? false : typeof v === 'boolean' || v === 0 || v === 1 ? !!v : mit('{was} ist weder ja noch nein', was);
const texte = (v, max, lang, was) => liste(v ?? [], max, was).map(s => text(s, lang, was));

function karte(x, deck) {
  objekt(x, tx('Eine Karte'));
  const k = { id: typeof x.id === 'string' && UUID.test(x.id) ? x.id : fehler(tx('Eine Kartennummer stimmt nicht')), n: ganz(x.n, 1, 1e6, tx('Die Anzahl')), foil: ja(x.foil, tx('Foil')) };
  if (ja(x.proxy, tx('Proxy'))) k.proxy = true;
  if (deck) k.zone = ['main', 'side', 'chef'].includes(x.zone ?? 'main') ? x.zone ?? 'main' : fehler(tx('Ein Deckbereich ist unbekannt'));
  else {
    k.lang = text(x.lang, 8, tx('Die Sprache')); k.zustand = zustandNorm(text(x.zustand, 40, tx('Der Zustand')));
    const notiz = text(x.notiz, 500, tx('Eine Notiz')), fach = text(x.fach, 60, tx('Ein Fach')); if (notiz) k.notiz = notiz; if (fach) k.fach = fach;
  }
  return k;
}
function deck(d) {
  objekt(d, tx('Ein Deck'));
  const n = { id: typeof d.id === 'string' && /^[a-z0-9]{1,16}$/.test(d.id) ? d.id : fehler(tx('Eine Decknummer stimmt nicht')), name: text(d.name, 200, tx('Ein Deckname')) || 'Deck', karten: liste(d.karten, 5000, tx('Ein Deck')).map(x => karte(x, true)), am: d.am == null ? 0 : zahl(d.am, 0, 1e14, tx('Ein Datum')) };
  if (d.format != null) n.format = Object.hasOwn(FORMATE, d.format) ? d.format : fehler(tx('Ein Format ist unbekannt'));
  if (d.budget != null) n.budget = zahl(d.budget, 0, 1e7, tx('Ein Budget'));
  if (ja(d.ohneHausregeln, tx('Hausregeln'))) n.ohneHausregeln = true;
  return n;
}
function einstellungen(o) {
  objekt(o, tx('Die Einstellungen'));
  const e = {}, f = objekt(o.filter ?? {}, tx('Der Filter')), a = { ...standard(), ...objekt(o.ablage ?? {}, tx('Die Ablage')) };
  if (o.set != null) e.set = text(o.set, 10, tx('Das Set'));
  if (o.auch != null) e.auch = ja(o.auch, tx('Auch in die Sammlung'));
  if (o.ziel != null) e.ziel = text(o.ziel, 20, tx('Das Ziel'));
  e.sort = Object.hasOwn(SORTEN, o.sort ?? 'name') ? o.sort ?? 'name' : fehler(tx('Die Sortierung ist unbekannt'));
  e.filter = Object.fromEntries(Object.keys(leererFilter()).map(g => [g, texte(f[g], 500, 20, tx('Der Filter'))]));
  e.ablage = { system: Object.hasOwn(SYSTEME, a.system) ? a.system : fehler(tx('Das Ablage-System ist unbekannt')), proFach: ganz(a.proFach, 1, 100000, tx('Karten pro Fach')),
    ordner: ja(a.ordner, tx('Ordner')), bulk: ja(a.bulk, tx('Bulk')), ordnerAb: zahl(a.ordnerAb, 0, 1e6, tx('Die Ordnergrenze')), behalten: texte(a.behalten, 20000, 200, tx('Die Behalten-Liste')) };
  e.hausregeln = texte(o.hausregeln, 2000, 200, tx('Die Hausregeln')).filter(Boolean);
  return e;
}
/** Spielbilanz: flache Einträge */
const bilanz = v => liste(v ?? [], 10000, tx('Die Spielbilanz')).map(e => {
  const paare = Object.entries(objekt(e, tx('Ein Bilanzeintrag')));
  if (paare.length > 20 || paare.some(([k, w]) => !/^[a-zA-Z]{1,20}$/.test(k) || !(typeof w === 'boolean' || Number.isFinite(w) || (typeof w === 'string' && w.length <= 200)))) fehler(tx('Ein Bilanzeintrag ist zu groß oder hat falsche Werte'));
  return Object.fromEntries(paare);
});

export const schreibe = d => JSON.stringify({ app: 'kartenduell', version: 1, am: new Date().toISOString(), name: d.name || '', sammlung: d.sammlung, decks: d.decks.map(x => ({ ...x, name: String(x.name).slice(0, 200) })), opt: d.opt, bilanz: d.bilanz || [], erklaerungen: d.erklaerungen || [] });
/** erklärte Karten; null, wenn die Datei noch keine kennt */
const erklaerungen = l => { if (l == null) return null; try { return normListe(l); } catch (e) { fehler(e.message.replace(/\.$/, '')); } };
/** Text -> {name, sammlung, decks, opt, bilanz, erklaerungen}; wirft bei allem, was nicht passt */
export function lies(inhalt) {
  if (inhalt.length > MAX_BYTES) fehler(tx('Die Datei ist zu groß'));
  let d; try { d = JSON.parse(inhalt); } catch { fehler(tx('Das ist keine JSON-Datei')); }
  objekt(d, tx('Der Inhalt'));
  if (d.app !== 'kartenduell' || d.version !== 1) fehler(tx('Das ist keine Kartenduell-Sicherung dieser Version'));
  const decks = liste(d.decks, 2000, tx('Die Deckliste')).map(deck);
  if (new Set(decks.map(x => x.id)).size !== decks.length) fehler(tx('Zwei Decks haben dieselbe Nummer'));
  return { name: text(d.name, 20, tx('Der Name')), sammlung: liste(d.sammlung, 100000, tx('Die Sammlung')).map(x => karte(x)), decks, opt: einstellungen(d.opt ?? {}), bilanz: bilanz(d.bilanz), erklaerungen: erklaerungen(d.erklaerungen) };
}
