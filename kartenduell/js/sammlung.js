// Sammlung: Zustand, Suche, Filter und Sortierung. Ohne Oberfläche.
// Exemplar = {id, n, foil, lang, zustand, notiz?, proxy?, fach?}
import { vorn } from './scryfall.js';

export const ZUSTAENDE = ['Mint', 'Near Mint', 'Excellent', 'Good', 'Light Played', 'Played', 'Poor'];
const FREMD = { m: 'Mint', nm: 'Near Mint', ex: 'Excellent', gd: 'Good', lp: 'Light Played', pl: 'Played', po: 'Poor',
  'lightly played': 'Excellent', 'good (lightly played)': 'Good', 'moderately played': 'Good', mp: 'Good', 'heavily played': 'Played', hp: 'Played', damaged: 'Poor' };
export const zustandNorm = z => { const s = String(z || '').trim().toLowerCase().replace(/[_-]+/g, ' '); return ZUSTAENDE.find(x => x.toLowerCase() === s) || (Object.hasOwn(FREMD, s) ? FREMD[s] : ''); };
/** zwei Einträge, die sich nur in der Anzahl unterscheiden */
export const gleich = (a, b) => a.id === b.id && !!a.foil === !!b.foil && !!a.proxy === !!b.proxy && ['zone', 'lang', 'zustand', 'notiz', 'fach'].every(f => (a[f] || '') === (b[f] || ''));

export const FARBEN = [['W', 'Weiß'], ['U', 'Blau'], ['B', 'Schwarz'], ['R', 'Rot'], ['G', 'Grün']];
export const TYPEN = [['Creature', 'Kreatur'], ['Land', 'Land'], ['Planeswalker', 'Planeswalker'], ['Artifact', 'Artefakt'], ['Enchantment', 'Verzauberung'], ['Instant', 'Spontanzauber'], ['Sorcery', 'Hexerei'], ['Battle', 'Schlacht']];
export const leererFilter = () => ({ farben: [], passt: [], typen: [], sets: [], foil: [], zustand: [] });
export const anzahlFilter = f => Object.keys(leererFilter()).reduce((a, g) => a + (f?.[g]?.length || 0), 0);
/** innerhalb einer Gruppe ODER, zwischen den Gruppen UND */
export function passt(x, k, f) {
  const farben = k?.farben || [], typ = vorn(k?.typ), g = (n, t) => !f?.[n]?.length || f[n].some(t);
  if (!k && (f?.farben?.length || f?.passt?.length || f?.typen?.length || f?.sets?.length)) return false;
  return g('farben', w => w === 'M' ? farben.length > 1 : w === 'C' ? !farben.length : farben.includes(w))
    && (!f?.passt?.length || farben.every(c => f.passt.includes(c)))   // Farbidentität muss in die gewählten Farben passen, farblos passt immer
    && g('typen', t => typ.includes(t)) && g('sets', s => k.set === s)
    && g('foil', w => (w === 'foil') === !!x.foil) && g('zustand', z => zustandNorm(x.zustand) === (z === 'ohne' ? '' : z));
}
export const sucht = (x, k, text) => { const s = text.trim().toLowerCase(); return !s || [k?.name, k?.druck, k?.typ, k?.set, k?.setName, x.notiz].some(t => t?.toLowerCase().includes(s)); };

export const SORTEN = { name: 'Nach Name', preis: 'Teuerste zuerst', neu: 'Neueste zuerst', farbe: 'Nach Farbe', anzahl: 'Nach Anzahl', set: 'Nach Set und Nummer', fach: 'Nach Fach' };
const farbRang = k => { const f = k?.farben || []; return !k ? 8 : f.length > 1 ? 5 : f.length ? 'WUBRG'.indexOf(f[0]) : 6; };
/** preis(x) -> Euro oder null */
export function sortiere(l, sorte, karten, preis) {
  if (sorte === 'neu') return [...l].reverse();
  const k = x => karten.get(x.id), name = x => k(x)?.druck || k(x)?.name || '', txt = (a, b) => a.localeCompare(b, 'de', { numeric: true });
  const nachName = (a, b) => txt(name(a), name(b));
  const f = { preis: (a, b) => (b.proxy ? 0 : preis(b) || 0) - (a.proxy ? 0 : preis(a) || 0), farbe: (a, b) => farbRang(k(a)) - farbRang(k(b)), anzahl: (a, b) => b.n - a.n,
    set: (a, b) => txt(k(a)?.set || '', k(b)?.set || '') || txt(k(a)?.nr || '', k(b)?.nr || ''), fach: (a, b) => !a.fach - !b.fach || txt(a.fach || '', b.fach || '') }[sorte];
  return [...l].sort((a, b) => f?.(a, b) || nachName(a, b));
}
