// Deck-Aufgaben grob aus Kartentyp und englischem Kartentext schätzen. Ohne Oberfläche.
import { vorn } from './scryfall.js';
import { tx } from './i18n.js';

export const AUFGABEN = [['land', tx('Länder'), '35–38', 35], ['ramp', tx('Ramp'), tx('etwa 10'), 8], ['ziehen', tx('Kartenziehen'), tx('etwa 10'), 8], ['removal', tx('Removal'), '8–12', 8]];
const RAMP = [/\badds? (\{[WUBRGCX0-9]|(one|two|three|four|five|x|that much)( additional)? mana|an amount of)/i, /search your library for [^.]*\b(land|forest|plains|island|swamp|mountain)\b[^.]*\.?[^.]*onto the battlefield/i,
  /\bcreates? [^.]*\btreasure tokens?/i, /play (an|one|two) additional lands?/i, /put [^.]*\bland cards? [^.]*onto the battlefield/i];
const ZIEHEN = [/\bdraws? (a|an additional|two|three|four|five|six|seven|x|that many|\d+) (additional )?cards?/i, /\bdraws? cards equal/i];
const REMOVAL = [/\b(destroy|exile) (up to \w+ )?(other |another )?(target|all|each)\b(?![^.]*graveyard)[^.]*\b(creature|permanent|artifact|enchantment|planeswalker)/i,
  /\bdeals? (\d+|x|that much)? ?damage[^.]*\b(any target|target (\w+ )?(creature|planeswalker)|each (\w+ )?creature)/i, /\btarget (creature|permanent) gets -\d+\/-\d+/i, /\ball creatures get -/i,
  /\breturn (up to \w+ )?(target|all|each)\b(?![^.]*graveyard)[^.]*\b(creature|permanent)s?\b[^.]*owner'?s'? hands?/i, /\btarget (player|opponent) sacrifices a (creature|planeswalker)/i];

/** -> Menge aus 'land' | 'ramp' | 'ziehen' | 'removal' */
export function aufgaben(k) {
  const a = new Set(); if (!k) return a;
  if (/\bLand\b/.test(vorn(k.typ))) a.add('land');
  const t = String(k.text || '').replace(/\([^)]*\)/g, '');   // Erklärtexte in Klammern zählen nicht
  if (!a.has('land') && RAMP.some(r => r.test(t))) a.add('ramp');
  if (ZIEHEN.some(r => r.test(t))) a.add('ziehen');
  if (REMOVAL.some(r => r.test(t))) a.add('removal');
  return a;
}
/** Anzahl je Aufgabe in einer Deckliste ohne Sideboard */
export function zaehle(liste, karten) {
  const z = { land: 0, ramp: 0, ziehen: 0, removal: 0 };
  for (const x of liste) if (x.zone !== 'side') for (const a of aufgaben(karten.get(x.id))) z[a] += x.n;
  return z;
}
