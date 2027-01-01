// Ablage in Fächern, Ordner und Bulk. Ohne Oberfläche.
// cfg = {system, proFach, ordner, bulk, ordnerAb, behalten: [Kartenname]}; preis(x) -> Euro oder null
import { vorn } from './scryfall.js';
import { istBasis } from './regeln.js';
import { gleich } from './sammlung.js';
import { tx } from './i18n.js';
import { aufgaben } from './aufgaben.js';

export const SYSTEME = { farbe: tx('Nach Farbe'), typ: tx('Nach Kartentyp'), aufgabe: tx('Nach Aufgabe') };
export const BULK_UNTER = 0.2, SELTEN_AB = 10000;
export const standard = () => ({ system: 'farbe', proFach: 100, ordner: true, bulk: true, ordnerAb: 3, behalten: [] });
const TYPFACH = [['Creature', 'Kreaturen'], ['Planeswalker', 'Planeswalker'], ['Land', 'Länder'], ['Artifact', 'Artefakte'], ['Enchantment', 'Verzauberungen'], ['Instant', 'Spontanzauber'], ['Sorcery', 'Hexereien']];
// Fachnamen bleiben in den Daten deutsch (sie stehen an den Karten); nur die Anzeige wird übersetzt
const ANZEIGE = { Kreaturen: tx('Kreaturen'), Planeswalker: tx('Planeswalker'), 'Länder': tx('Länder'), Artefakte: tx('Artefakte'), Verzauberungen: tx('Verzauberungen'), Spontanzauber: tx('Spontanzauber'), Hexereien: tx('Hexereien'), Andere: tx('Andere'), Ramp: tx('Ramp'), Kartenziehen: tx('Kartenziehen'), Removal: tx('Removal'), Sonstige: tx('Sonstige'), Mehrfarbig: tx('Mehrfarbig'), Farblos: tx('Farblos'), 'Weiß': tx('Weiß'), Blau: tx('Blau'), Schwarz: tx('Schwarz'), Rot: tx('Rot'), 'Grün': tx('Grün'), Ordner: tx('Ordner'), Bulk: tx('Bulk') };
export const fachText = fach => String(fach || '').replace(/^(.+?)( \d+)?$/, (_, g, n) => (ANZEIGE[g] || g) + (n || ''));
export function gruppe(k, system) {
  const typ = vorn(k.typ);
  if (system === 'typ') return TYPFACH.find(t => typ.includes(t[0]))?.[1] || 'Andere';
  if (system === 'aufgabe') { const a = aufgaben(k); return a.has('land') ? 'Länder' : a.has('ramp') ? 'Ramp' : a.has('ziehen') ? 'Kartenziehen' : a.has('removal') ? 'Removal' : 'Sonstige'; }
  if (/\bLand\b/.test(typ)) return 'Länder';
  return k.farben.length > 1 ? 'Mehrfarbig' : FARBFACH[k.farben[0]] || 'Farblos';
}
export const ohneNummer = fach => String(fach || '').replace(/ \d+$/, '');
/** 'Ordner', 'Bulk' oder '' */
export function vorschlag(x, k, cfg, preis) {
  if (!k || x.proxy || cfg.behalten.includes(k.name)) return '';
  const p = preis(x); if (p == null) return '';
  if (cfg.ordner && p >= cfg.ordnerAb) return 'Ordner';
  // selten gespielt: Rang bei EDHREC weit hinten oder gar keiner; ohne geladene Daten kein Vorschlag
  return cfg.bulk && p < BULK_UNTER && k.rang !== undefined && (k.rang === null || k.rang > SELTEN_AB) && !istBasis(k) ? 'Bulk' : '';
}
/** n Karten auf die Fächer einer Gruppe verteilen */
function fuelle(belegt, g, n, proFach) {
  const teile = [];
  for (let i = 1; n > 0; i++) {
    const fach = i === 1 ? g : `${g} ${i}`, frei = proFach - (belegt.get(fach) || 0);
    if (frei <= 0) continue;
    const m = Math.min(frei, n); belegt.set(fach, (belegt.get(fach) || 0) + m); teile.push({ fach, n: m }); n -= m;
  }
  return teile;
}
const FARBFACH = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' };
const OHNE_GRENZE = ['Ordner', 'Bulk'];
/** noch nicht einsortierte Exemplare -> [{i, fach, n, vorschlag}] */
export function plane(sammlung, karten, cfg, preis) {
  const belegt = new Map(); for (const x of sammlung) if (x.fach) belegt.set(x.fach, (belegt.get(x.fach) || 0) + x.n);
  return sammlung.flatMap((x, i) => {
    const k = karten.get(x.id); if (x.fach || !k) return [];
    const v = vorschlag(x, k, cfg, preis);
    return v ? [{ i, fach: v, n: x.n, vorschlag: v }] : fuelle(belegt, gruppe(k, cfg.system), x.n, cfg.proFach).map(t => ({ i, ...t, vorschlag: '' }));
  });
}
/** alle einsortierten Exemplare nach cfg neu verteilen -> [{i, von, fach, n}] */
export function umraeumen(sammlung, karten, cfg) {
  const belegt = new Map(), txt = (a, b) => a.localeCompare(b, 'de', { numeric: true });
  return sammlung.map((x, i) => ({ x, i })).filter(e => e.x.fach && karten.has(e.x.id)).sort((a, b) => txt(a.x.fach, b.x.fach) || a.i - b.i).flatMap(({ x, i }) => {
    const bleibt = OHNE_GRENZE.includes(x.fach) && cfg[x.fach.toLowerCase()];
    return bleibt ? [{ i, von: x.fach, fach: x.fach, n: x.n }] : fuelle(belegt, gruppe(karten.get(x.id), cfg.system), x.n, cfg.proFach).map(t => ({ i, von: x.fach, ...t }));
  });
}
/** schon einsortiert, gehört aber jetzt in Ordner oder Bulk */
export const besserWoanders = (sammlung, karten, cfg, preis) => sammlung.flatMap((x, i) => { const v = x.fach ? vorschlag(x, karten.get(x.id), cfg, preis) : ''; return v && x.fach !== v ? [{ i, von: x.fach, fach: v, n: x.n }] : []; });
/** Teile [{i, fach, n}] ablegen; Einträge werden bei Bedarf geteilt und gleiche zusammengelegt. Neue Liste. */
export function ablegen(sammlung, teile) {
  const rest = sammlung.map(x => x.n), neu = [];
  for (const t of teile) { const n = Math.min(t.n, rest[t.i] || 0); if (!n) continue; rest[t.i] -= n; neu.push({ ...sammlung[t.i], n, fach: t.fach, i: t.i }); }
  const alle = [...sammlung.map((x, i) => ({ ...x, n: rest[i], i })).filter(x => x.n > 0), ...neu].sort((a, b) => a.i - b.i), fertig = [];
  for (const { i, ...x } of alle) { const g = fertig.find(y => gleich(y, x)); if (g) g.n += x.n; else fertig.push(x); }
  return fertig;
}
