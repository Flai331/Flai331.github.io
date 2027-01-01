// Spieltisch ohne Oberfläche. Jeder Spieler verwaltet nur seine eigene Seite und zeigt den anderen nur, was offen liegt.
import { UUID } from './scryfall.js';
import { tx } from './i18n.js';

const wuerfel = n => { const a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= Math.floor(2 ** 32 / n) * n); return a[0] % n; };
export const zufall = wuerfel;
export function mische(a) { for (let i = a.length - 1; i > 0; i--) { const j = wuerfel(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const ZONEN = { lib: tx('Bibliothek'), hand: tx('Hand'), bf: tx('Spielfeld'), st: tx('Stapel'), gy: tx('Friedhof'), ex: tx('Exil'), cz: tx('Kommandozone') };

/** deck: [{id, n, foil, zone}] */
export function neu(pid, deck, leben) {
  let nr = 0; const S = { pid, leben, gift: 0, chef: {}, mull: 0, steuer: 0, lib: [], hand: [], bf: [], st: [], gy: [], ex: [], cz: [], nr: 0 };
  for (const x of deck) if (x.zone !== 'side') for (let i = 0; i < x.n; i++) S[x.zone === 'chef' ? 'cz' : 'lib'].push({ u: `${pid}-${++nr}`, id: x.id, foil: x.foil ? 1 : 0, own: pid, ...(x.zone === 'chef' ? { chef: 1 } : {}) });
  S.nr = nr; mische(S.lib); zieh(S, 7); return S;
}
export function zieh(S, n = 1) { const k = S.lib.splice(0, n); S.hand.push(...k); return k.length; }
export const wo = (S, u) => { for (const z in ZONEN) { const i = S[z].findIndex(c => c.u === u); if (i >= 0) return [z, i]; } return [null, -1]; };
export const karte = (S, u) => { const [z, i] = wo(S, u); return z ? S[z][i] : null; };
const nackt = c => ({ u: c.u, id: c.orig || c.id, foil: c.foil, own: c.own, ...(c.chef ? { chef: 1 } : {}) });
/** verschiebt eine Karte. Spielsteine verschwinden, fremde Karten gehen an ihren Besitzer (Rückgabe {fremd}) */
export function bewege(S, u, zone, unten) {
  const [z, i] = wo(S, u); if (!z || !(zone in ZONEN)) return null;
  const [c] = S[z].splice(i, 1);
  if (zone === 'bf' || zone === 'st') { const n = z === 'bf' || z === 'st' ? c : { ...nackt(c), tap: 0, m: {} }; S[zone].push(n); return { karte: n }; }
  if (c.marke) return { karte: c, weg: true };
  const n = nackt(c);
  if (c.own !== S.pid) return { karte: n, fremd: c.own };
  if (zone === 'lib' && !unten) S.lib.unshift(n); else S[zone].push(n);
  return { karte: n };
}
/** Karte zu einem anderen Spieler geben (Kontrolle wechselt) */
export function gib(S, u) { const [z, i] = wo(S, u); return z === 'bf' ? S.bf.splice(i, 1)[0] : null; }
export function marke(S, u, art, d) { const c = karte(S, u); if (!c?.m) return; const n = Math.max(0, Math.min(999, (c.m[art] || 0) + d)); if (n) c.m[art] = n; else delete c.m[art]; }
export const enttappe = S => { S.bf.forEach(c => { c.tap = 0; }); S.vorrat = []; };
export function mulligan(S) { S.lib.push(...S.hand.splice(0)); mische(S.lib); S.mull++; zieh(S, 7); }
export function spielstein(S, x) { const c = { u: `${S.pid}-${++S.nr}`, id: x.id || '', name: x.name || '', pt: x.pt || '', farbe: x.farbe || '', foil: 0, own: S.pid, marke: 1, tap: 0, m: {} }; S.bf.push(c); return c; }
export const muehle = (S, n) => S.gy.push(...S.lib.splice(0, n)) && n;

/** was die anderen sehen dürfen: Hand und Bibliothek nur als Anzahl, verdeckte Karten ohne Namen */
export const offen = S => ({ leben: S.leben, gift: S.gift, chef: S.chef, mull: S.mull, steuer: S.steuer, hand: S.hand.length, lib: S.lib.length, gy: S.gy, ex: S.ex, cz: S.cz, st: S.st, bf: S.bf.map(c => c.zu ? { u: c.u, id: '', zu: 1, tap: c.tap, m: c.m, own: c.own } : c) });

// ---- alles, was von anderen Handys kommt, wird vor dem Anzeigen neu zusammengesetzt ----
const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = (v, a, b) => Number.isFinite(v) ? Math.max(a, Math.min(b, Math.trunc(v))) : 0;
const KENN = /^[a-z0-9]{1,16}-\d{1,6}$/, PID = /^[a-z0-9]{1,16}$/;
export const istPid = p => typeof p === 'string' && PID.test(p);
export function sauberKarte(c) {
  if (!c || typeof c !== 'object' || !KENN.test(c.u) || !istPid(c.own)) return null;
  const m = {}; for (const a of ['plus', 'minus', 'marke', 'treue']) { const n = num(c.m?.[a], 0, 999); if (n) m[a] = n; }
  return { u: c.u, id: typeof c.id === 'string' && UUID.test(c.id) ? c.id : '', foil: c.foil ? 1 : 0, own: c.own, tap: c.tap ? 1 : 0, m, ...(c.chef ? { chef: 1 } : {}), ...(c.zu ? { zu: 1 } : {}), ...(c.rueck ? { rueck: 1 } : {}),
    ...(c.marke ? { marke: 1, name: txt(c.name, 40), pt: txt(c.pt, 9), farbe: txt(c.farbe, 1) } : {}), ...(c.notiz ? { notiz: txt(c.notiz, 60) } : {}) };
}
export function sauber(p) {
  if (!p || typeof p !== 'object') return null;
  const l = z => (Array.isArray(p[z]) ? p[z] : []).slice(0, 400).map(sauberKarte).filter(Boolean), chef = {};
  for (const [k, v] of Object.entries(p.chef && typeof p.chef === 'object' ? p.chef : {}).slice(0, 8)) if (istPid(k)) chef[k] = num(v, 0, 999);
  return { leben: num(p.leben, -9999, 99999), gift: num(p.gift, 0, 99), chef, mull: num(p.mull, 0, 99), steuer: num(p.steuer, 0, 99), hand: num(p.hand, 0, 9999), lib: num(p.lib, 0, 9999), gy: l('gy'), ex: l('ex'), cz: l('cz'), st: l('st'), bf: l('bf') };
}
