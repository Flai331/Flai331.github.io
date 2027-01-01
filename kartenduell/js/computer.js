// Computergegner ohne Oberfläche. Er liest keine Kartentexte, nur Kosten, Typ, Stärke/Widerstand und einfache Schlüsselwörter.
import * as T from './tisch.js';
import { vorn } from './scryfall.js';

const typ = k => vorn(k?.typ);
const istLand = k => /\bLand\b/.test(typ(k));
const istZauber = k => /\b(Instant|Sorcery)\b/.test(typ(k));
export const name = (c, K) => c.name || K.get(c.id)?.druck || K.get(c.id)?.name || 'eine Karte';
const schluessel = k => new Set(String(k?.text || '').split('\n\n')[0].replace(k?.name ? vorn(k.name) + ': ' : '', '').split('\n').map(z => z.replace(/\([^)]*\)/g, '').trim())
  .flatMap(z => { const t = z.split(/[,;]\s*/).map(w => w.toLowerCase()); return t.every(w => w.split(' ').length <= 3) ? t : []; }));

/** Kampfwerte einer Karte auf dem Feld; null, wenn sie keine Kreatur ist */
export function werte(c, K) {
  if (c.zu) return null;
  const k = K.get(c.id), pt = String((c.marke && c.pt) || k?.pt || '');
  if (!(k ? /Creature/.test(typ(k)) : c.marke && pt.includes('/'))) return null;
  const [a, b] = pt.split('/').map(x => parseInt(x, 10) || 0), d = (c.m?.plus || 0) - (c.m?.minus || 0), s = schluessel(k);
  return { st: Math.max(0, a + d), wd: (b || 0) + d, flug: s.has('flying'), reichweite: s.has('reach'), eile: s.has('haste'), wachsam: s.has('vigilance'), verteidiger: s.has('defender'), wert: k?.mw ?? a + (b || 0) };
}
export const darfBlocken = (a, b) => !a.flug || b.flug || b.reichweite;

// ---- Mana ----
export function landFarben(k) {
  if (/any (one )?(color|type)/i.test(k.text)) return [...'WUBRG'];
  const arten = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
  return [...new Set([...(k.farben || []), ...Object.keys(arten).filter(a => typ(k).includes(a)).map(a => arten[a])])];
}
/** welche Länder getappt werden müssen, um kosten (+ steuer) zu bezahlen; null, wenn es nicht reicht */
export function bezahle(kosten, steuer, laender) {
  const vorne = vorn(kosten); if (!vorne) return null;
  const pips = []; let frei = steuer;
  for (const [, s] of vorne.matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(s)) frei += +s;
    else if (s === 'X') continue;
    else if (s === 'C') pips.push([]);
    else if (s === 'S') frei++;
    else if (/^2\//.test(s)) frei += 2;
    else pips.push([...'WUBRG'].filter(f => s.includes(f)));
  }
  const belegt = new Map();   // Land -> Pip
  const passt = (l, p) => p.length ? p.some(f => l.farben.includes(f)) : !l.farben.length;
  const suche = (i, gesehen) => laender.some(l => { if (gesehen.has(l) || !passt(l, pips[i])) return false; gesehen.add(l); if (!belegt.has(l) || suche(belegt.get(l), gesehen)) { belegt.set(l, i); return true; } return false; });
  for (let i = 0; i < pips.length; i++) if (!suche(i, new Set())) return null;
  const rest = laender.filter(l => !belegt.has(l)).sort((a, b) => a.farben.length - b.farben.length);
  return rest.length < frei ? null : [...belegt.keys(), ...rest.slice(0, frei)];
}

// ---- Zug ----
const laenderInHand = (S, K) => S.hand.filter(c => istLand(K.get(c.id))).length;
/** Starthand: Mulligan bei 0–1 oder 6–7 Ländern (höchstens dreimal), dafür so viele Karten nach unten */
export function neu(pid, deck, leben, K) {
  const S = T.neu(pid, deck, leben);
  while (S.mull < 3 && (laenderInHand(S, K) < 2 || laenderInHand(S, K) > 5)) T.mulligan(S);
  for (let i = 0; i < S.mull; i++) {
    const viele = laenderInHand(S, K) > 3, c = [...S.hand].filter(c => istLand(K.get(c.id)) === viele).sort((a, b) => (K.get(b.id)?.mw || 0) - (K.get(a.id)?.mw || 0))[0] || S.hand[0];
    T.bewege(S, c.u, 'lib', true);
  }
  return S;
}
/** enttappen und ziehen */
export function anfang(S, zieht = true) {
  T.enttappe(S); S.bf.forEach(c => { delete c.neu; });
  if (zieht && !T.zieh(S)) S.leer = 1;
}
export function landLegen(S, K) {
  const da = new Set(S.bf.flatMap(c => istLand(K.get(c.id)) ? landFarben(K.get(c.id)) : [])), neues = c => landFarben(K.get(c.id)).filter(f => !da.has(f)).length;
  const c = S.hand.filter(c => istLand(K.get(c.id))).sort((a, b) => neues(b) - neues(a))[0];
  if (!c) return null;
  T.bewege(S, c.u, 'bf'); return { karte: c, text: `spielt ${name(c, K)}.` };
}
/** die teuerste bezahlbare Karte ausspielen (Hand oder Kommandozone) */
export function zaubern(S, K) {
  const frei = S.bf.filter(c => !c.tap && istLand(K.get(c.id))).map(c => ({ c, farben: landFarben(K.get(c.id)) }));
  const moeglich = [...S.cz, ...S.hand].map(c => {
    const k = K.get(c.id); if (!k || istLand(k)) return null;
    const steuer = S.cz.includes(c) ? 2 * S.steuer : 0, mit = bezahle(k.kosten, steuer, frei);
    return mit && { c, k, mit, teuer: k.mw + steuer };
  }).filter(Boolean).sort((a, b) => b.teuer - a.teuer || /Creature/.test(typ(b.k)) - /Creature/.test(typ(a.k)));
  const w = moeglich[0]; if (!w) return null;
  w.mit.forEach(l => { l.c.tap = 1; });
  if (S.cz.includes(w.c)) S.steuer++;
  const zauber = istZauber(w.k), r = T.bewege(S, w.c.u, zauber ? 'gy' : 'bf');
  if (!zauber) r.karte.neu = 1;
  return { karte: r.karte, zauber, text: zauber ? `wirkt ${name(r.karte, K)}. Die Wirkung bitte selbst abhandeln.` : `spielt ${name(r.karte, K)}.` };
}
export const abwerfen = (S, K) => { let n = 0; while (S.hand.length > 7) { T.bewege(S, [...S.hand].sort((a, b) => (K.get(b.id)?.mw || 0) - (K.get(a.id)?.mw || 0))[0].u, 'gy'); n++; } return n; };

// ---- Kampf ----
const kreaturen = (S, K) => S.bf.map(c => ({ c, w: werte(c, K) })).filter(x => x.w);
export const angreifer = (S, K) => kreaturen(S, K).filter(x => !x.c.tap && (!x.c.neu || x.w.eile) && !x.w.verteidiger && x.w.st > 0);
export const blocker = (S, K) => kreaturen(S, K).filter(x => !x.c.tap);
/** {ziel, angreifer: [u]} oder null. gegner: {pid: Zustand} der noch lebenden Gegner */
export function angriff(S, gegner, K, zufall = T.zufall) {
  const pids = Object.keys(gegner), meine = angreifer(S, K); if (!pids.length || !meine.length) return null;
  const ziel = zufall(2) ? pids[zufall(pids.length)] : [...pids].sort((a, b) => gegner[a].leben - gegner[b].leben)[0], D = gegner[ziel], dort = blocker(D, K);
  const alle = meine.length > dort.length && meine.map(x => x.w.st).sort((a, b) => a - b).slice(0, meine.length - dort.length).reduce((a, b) => a + b, 0) >= D.leben;
  const gut = alle ? meine : meine.filter(a => dort.filter(b => darfBlocken(a.w, b.w) && b.w.st >= a.w.wd).every(b => a.w.st >= b.w.wd && b.w.wert >= a.w.wert));
  return gut.length ? { ziel, angreifer: gut.map(x => x.c.u) } : null;
}
/** Blocker des Computers: {angreiferU: [blockerU]}; angriffe = [{c, w}] */
export function blocke(D, angriffe, K) {
  const frei = blocker(D, K), blocks = {}, liste = [...angriffe].sort((a, b) => b.w.st - a.w.st);
  const nimm = (a, f) => { const b = frei.filter(b => darfBlocken(a.w, b.w) && f(b.w, a.w)).sort((x, y) => x.w.wert - y.w.wert)[0]; if (b) { blocks[a.c.u] = [b.c.u]; frei.splice(frei.indexOf(b), 1); } };
  for (const a of liste) {
    nimm(a, (b, x) => b.wd > x.st && b.st >= x.wd);
    if (!blocks[a.c.u]) nimm(a, (b, x) => b.wd > x.st);
    if (!blocks[a.c.u]) nimm(a, (b, x) => b.st >= x.wd && x.wert >= b.wert);
  }
  for (const a of liste) if (!blocks[a.c.u] && liste.filter(x => !blocks[x.c.u]).reduce((s, x) => s + x.w.st, 0) >= D.leben) nimm(a, () => true);
  return blocks;
}
/** Kampf verrechnen. alle = {pid: Zustand}. Rückgabe {schaden, tot: [Namen]} */
export function kampf(A, D, ids, blocks, K, alle) {
  let schaden = 0; const tot = [];
  const stirbt = (S, c) => { tot.push(name(c, K)); const r = T.bewege(S, c.u, c.chef ? 'cz' : 'gy'); if (r?.fremd) alle[r.fremd]?.[c.chef ? 'cz' : 'gy'].push(r.karte); };
  for (const u of ids) {
    const a = A.bf.find(c => c.u === u), w = a && werte(a, K); if (!w) continue;
    if (!w.wachsam) a.tap = 1;
    const bl = (blocks[u] || []).map(x => D.bf.find(c => c.u === x)).filter(Boolean).map(c => ({ c, w: werte(c, K) })).filter(x => x.w).sort((x, y) => x.w.wd - y.w.wd);
    if (!bl.length) { schaden += w.st; D.leben -= w.st; if (a.chef && w.st) D.chef[a.own] = (D.chef[a.own] || 0) + w.st; continue; }
    let rest = w.st; const zurueck = bl.reduce((s, x) => s + x.w.st, 0);
    for (const b of bl) if (rest > 0 && rest >= b.w.wd) { rest -= Math.max(0, b.w.wd); stirbt(D, b.c); }
    if (zurueck > 0 && zurueck >= w.wd) stirbt(A, a);
  }
  return { schaden, tot };
}
/** Grund für das Ausscheiden oder '' */
export const verloren = S => S.leben <= 0 ? 'hat keine Leben mehr' : Object.values(S.chef).some(n => n >= 21) ? 'hat 21 Kommandeursschaden' : S.gift >= 10 ? 'hat 10 Giftmarken' : S.leer ? 'kann nicht mehr ziehen' : '';
