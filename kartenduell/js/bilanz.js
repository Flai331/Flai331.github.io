// Gewonnen und verloren je Deck. Flache Einträge {partie, deck, sieg, art, spieler, am}, so wie die Sicherung sie prüft.
import { hol, leg } from './speicher.js';

export const MAX = 10000;
/** teilnehmer: [{deck, sieg}] -> Einträge; ohne Deck wird nichts gezählt, gleiches Deck zählt je Sitz */
export const eintraege = (partie, art, teilnehmer, spieler = teilnehmer.length, am = Date.now()) => teilnehmer.filter(x => x.deck).map(x => ({ partie, deck: x.deck, sieg: !!x.sieg, art, spieler, am }));
/** ersetzt alles zu dieser Partie; leere Liste nimmt das Ergebnis zurück */
export const setze = (liste, partie, neu) => [...liste.filter(e => e.partie !== partie), ...neu].slice(-MAX);
export const je = (liste, deck) => liste.reduce((a, e) => { if (e.deck === deck) a[e.sieg ? 'g' : 'v']++; return a; }, { g: 0, v: 0 });

export let bilanz = [];
export const lade = async () => { bilanz = await hol('bilanz', []); };
export function merke(partie, neu) {
  if (!neu.length && !bilanz.some(e => e.partie === partie)) return;
  bilanz = setze(bilanz, partie, neu); leg('bilanz', bilanz).catch(() => {});
}
export function vergiss(deck) { bilanz = bilanz.filter(e => e.deck !== deck); leg('bilanz', bilanz).catch(() => {}); }
