// Welche Karten eines Decks sind da, stecken in anderen Decks oder fehlen? Ohne Oberfläche.
import { vorn } from './scryfall.js';
import { istBasis } from './regeln.js';

const schluessel = k => vorn(k.name).toLowerCase();
const zaehle = (liste, karten) => { const m = new Map(); for (const x of liste) { const k = karten.get(x.id); if (k) m.set(schluessel(k), (m.get(schluessel(k)) || 0) + x.n); } return m; };
/** Map schlüssel -> {k, braucht, da, anderswo, fehlt, decks}; jeder Druck zählt, Standardländer bleiben außen vor */
export function bedarf(deck, decks, sammlung, karten) {
  const habe = zaehle(sammlung, karten), braucht = zaehle(deck.karten, karten), andere = decks.filter(d => d !== deck && d.id !== deck.id).map(d => [d.name, zaehle(d.karten, karten)]);
  const erg = new Map();
  for (const x of deck.karten) {
    const k = karten.get(x.id); if (!k || istBasis(k) || erg.has(schluessel(k))) continue;
    const s = schluessel(k), n = braucht.get(s), h = habe.get(s) || 0, in_ = andere.filter(a => a[1].has(s)), belegt = in_.reduce((a, d) => a + d[1].get(s), 0);
    const da = Math.min(n, Math.max(0, h - belegt)), anderswo = Math.min(n - da, h - da);
    erg.set(s, { k, braucht: n, da, anderswo, fehlt: n - da - anderswo, decks: anderswo ? in_.map(a => a[0]) : [] });
  }
  return erg;
}
export const stand = (k, b) => b.get(schluessel(k));
/** Name, wie Cardmarket ihn in Wunschlisten erwartet */
export const kaufName = k => k.rueck ? vorn(k.name) : k.name;
export const kaufliste = b => [...b.values()].filter(e => e.fehlt).map(e => `${e.fehlt} ${kaufName(e.k)}`).join('\n');
