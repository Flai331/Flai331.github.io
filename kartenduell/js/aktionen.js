// Gegneraktionen zeigen: was ein Eintrag des Computers auf dem Stapel bewirkt, als Klartext, und Kartennamen im Verlauf finden. Ohne Oberfläche.
// Bericht: { pid, art, q: Karte zum Zeigen, titel, zeilen: [Text] }, gesammelt in P.comp.zeig, bis der Mensch „Weiter“ tippt
import * as W from './wirken.js';
import * as C from './computer.js';
import { zeigName } from './deutsch.js';
import { tx } from './i18n.js';

/** Karte eines Eintrags, solange er auf dem Stapel liegt */
export const karteVon = (alle, e) => e.art === 'zauber' ? alle[e.pid]?.st.find(c => c.u === e.u) : e.q;
/** Karte zum Zeigen, unabhängig davon, was später mit ihr passiert */
export const abbild = c => ({ u: c.u, id: c.id, ...(c.rueck || c.seite ? { rueck: 1 } : {}), ...(c.marke ? { marke: 1, name: c.name, pt: c.pt, farbe: c.farbe } : {}) });
export function titel(w, e) {
  const c = karteVon(w.alle, e), name = w.name(e.pid), karte = W.kartenName(c, w.K);
  if (e.art === 'zauber') return `${name} ${e.text}`;
  const ziel = W.zielText(W.welt(e.ausgeloest ? { ...w, wen: w.name } : w, w.alle[e.pid]), e.ziele || []);
  if (e.ausgeloest) return ziel ? tx('{name}: {karte} löst aus. Ziel: {ziel}.', { name, karte, ziel }) : tx('{name}: {karte} löst aus.', { name, karte });
  return `${name} ${ziel ? tx('benutzt eine Fähigkeit von {karte} auf {ziel}.', { karte, ziel }) : tx('benutzt eine Fähigkeit von {karte}.', { karte })}`;
}
/** Eintrag verrechnen (er ist schon vom Stapel); Rückgabe: was passiert ist. w.sag bekommt dieselben Meldungen */
export function verrechne(w, e) {
  const zeilen = [], S = w.alle[e.pid], ww = W.welt({ ...w, sag: t => { zeilen.push(t); w.sag?.(t); } }, S); W.verrechne(ww, e);
  const c = e.art === 'zauber' && S.bf.find(c => c.u === e.u), x = c && C.werte(c, w.K);
  if (c) zeilen.unshift(x ? tx('{karte} kommt als {pt} ins Spiel.', { karte: W.kartenName(c, w.K), pt: `${x.st}/${x.wd}` }) : tx('{karte} kommt ins Spiel.', { karte: W.kartenName(c, w.K) }));
  return zeilen;
}
const GEHEIM = ['impuls', 'obersteLand'];   // deckt Karten der Bibliothek auf, das darf der Mensch nicht vorher wissen
/** was passieren wird, wenn niemand antwortet: an einer Kopie ausprobiert. null, wenn es sich nicht vorhersagen lässt */
export function vorschau(w, e) {
  const c = karteVon(w.alle, e); if (!c || e.hand || e.gegen) return null;
  const fx = e.art === 'faehig' ? e.fx : W.faehigkeiten(c, w.K)?.spruch || []; if (fx.some(f => GEHEIM.includes(f.t))) return null;
  const k = JSON.parse(JSON.stringify({ alle: w.alle, stapel: w.stapel.filter(x => x !== e), e }));
  return verrechne({ ...w, alle: k.alle, stapel: k.stapel, sag: null }, k.e);
}
/** aufeinanderfolgende Berichte zur selben Karte zusammenlegen */
export function buendle(liste) {
  const g = []; for (const b of liste) { const l = g.at(-1); if (l && l.q.u === b.q.u) l.teile.push(b); else g.push({ q: b.q, teile: [b] }); } return g;
}
/** groß zu sehen ist der erste Zauber, sonst das Erste */
export const haupt = liste => liste.find(b => b.art === 'zauber') || liste[0];

/** Kartennamen in einem Text finden: [{ text, id? }]. karten: [{ id, name? }] */
export function namenSucher(karten, K) {
  const nach = new Map(); for (const c of karten) { const k = c.id && !c.zu && K.get(c.id); if (k) for (const n of [zeigName(k), k.name, k.druck, c.name]) if (n && !nach.has(n)) nach.set(n, c.id); }
  const re = nach.size && new RegExp(`(?<!\\p{L})(${[...nach.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\/-]/g, m => `\\u{${m.charCodeAt(0).toString(16)}}`)).join('|')})(?!\\p{L})`, 'gu');
  return text => re ? text.split(re).map((t, i) => i % 2 ? { text: t, id: nach.get(t) } : { text: t }).filter(x => x.text) : [{ text }];
}
