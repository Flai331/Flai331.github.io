// Computergegner ohne Oberfläche. Er liest keine Kartentexte, nur Kosten, Typ, Stärke/Widerstand und einfache Schlüsselwörter.
// Vier Stufen (1 leicht, 2 mittel, 3 schwer, 4 Experte) unterscheiden sich nur im Spielen: keine Extrakarten, kein Blick in fremde Hände.
import * as T from './tisch.js';
import { tx } from './i18n.js';
import { vorn } from './scryfall.js';

export const STUFEN = { 1: tx('Leicht'), 2: tx('Mittel'), 3: tx('Schwer'), 4: tx('Experte') };
const typ = k => vorn(k?.typ);
const istLand = k => /\bLand\b/.test(typ(k));
const istZauber = k => /\b(Instant|Sorcery)\b/.test(typ(k));
export const name = (c, K) => c.name || K.get(c.id)?.druck || K.get(c.id)?.name || tx('eine Karte');
const schluessel = k => new Set(String(k?.text || '').split('\n\n')[0].replace(k?.name ? vorn(k.name) + ': ' : '', '').split('\n').map(z => z.replace(/\([^)]*\)/g, '').trim())
  .flatMap(z => { const t = z.split(/[,;]\s*/).map(w => w.toLowerCase()); return t.every(w => w.split(' ').length <= 3) ? t : []; }));

/** Kampfwerte einer Karte auf dem Feld; null, wenn sie keine Kreatur ist */
export function werte(c, K) {
  if (c.zu) return null;
  const k = K.get(c.id), pt = String((c.marke && c.pt) || k?.pt || '');
  if (!(k ? /Creature/.test(typ(k)) : c.marke && pt.includes('/'))) return null;
  const [a, b] = pt.split('/').map(x => parseInt(x, 10) || 0), d = (c.m?.plus || 0) - (c.m?.minus || 0), s = schluessel(k);
  return { st: Math.max(0, a + d), wd: (b || 0) + d, flug: s.has('flying'), reichweite: s.has('reach'), eile: s.has('haste'), wachsam: s.has('vigilance'), verteidiger: s.has('defender'), wert: k?.mw ?? a + (b || 0),
    trampel: s.has('trample'), todes: s.has('deathtouch'), erst: s.has('first strike'), doppel: s.has('double strike'), lebens: s.has('lifelink'), bedrohlich: s.has('menace'), unzerstoer: s.has('indestructible') };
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
export function landLegen(S, K, stufe = 2, zufall = T.zufall) {
  const da = new Set(S.bf.flatMap(c => istLand(K.get(c.id)) ? landFarben(K.get(c.id)) : [])), neues = c => landFarben(K.get(c.id)).filter(f => !da.has(f)).length;
  const l = S.hand.filter(c => istLand(K.get(c.id))), c = stufe === 1 ? l[l.length && zufall(l.length)] : l.sort((a, b) => neues(b) - neues(a))[0];
  if (!c) return null;
  T.bewege(S, c.u, 'bf'); return { karte: c, text: tx('spielt {karte}.', { karte: name(c, K) }) };
}
const istKreatur = k => /Creature/.test(typ(k));
const guete = (x, K) => { const w = werte({ id: x.c.id, m: {} }, K); return 10 * x.teuer + (w ? w.st + w.wd + (w.flug ? 2 : 0) + (w.todes ? 1 : 0) + (w.trampel ? 1 : 0) : 0); };
/** die Kartenkombination, die das Mana am besten nutzt */
function besteWahl(moeglich, frei, K) {
  const l = moeglich.slice(0, 10); let beste = null;
  for (let m = 1; m < 1 << l.length; m++) {
    const teil = l.filter((_, i) => m >> i & 1), g = teil.reduce((a, x) => a + guete(x, K), 0);
    if (beste && g <= beste.g) continue;
    if (bezahle(teil.map(x => vorn(x.k.kosten)).join(''), teil.reduce((a, x) => a + x.steuer, 0), frei)) beste = { g, teil };
  }
  const [erste, ...rest] = beste.teil;
  if (!rest.length) return erste;
  // so tappen, dass die übrigen Karten danach noch bezahlbar sind
  const restKosten = rest.map(x => vorn(x.k.kosten)).join(''), restSteuer = rest.reduce((a, x) => a + x.steuer, 0);
  if (bezahle(restKosten, restSteuer, frei.filter(l => !erste.mit.includes(l)))) return erste;
  const a = bezahle(restKosten, restSteuer, frei), mit = a && bezahle(erste.k.kosten, erste.steuer, frei.filter(l => !a.includes(l)));
  return mit ? { ...erste, mit } : erste;
}
/** eine Karte ausspielen (Hand oder Kommandozone); null, wenn nichts (mehr) geht */
export function zaubern(S, K, stufe = 2, zufall = T.zufall) {
  const frei = S.bf.filter(c => !c.tap && istLand(K.get(c.id))).map(c => ({ c, farben: landFarben(K.get(c.id)) }));
  const moeglich = [...S.cz, ...S.hand].map(c => {
    const k = K.get(c.id); if (!k || istLand(k)) return null;
    const steuer = S.cz.includes(c) ? 2 * S.steuer : 0, mit = bezahle(k.kosten, steuer, frei);
    return mit && { c, k, mit, steuer, teuer: k.mw + steuer };
  }).filter(Boolean).sort((a, b) => b.teuer - a.teuer || istKreatur(b.k) - istKreatur(a.k));
  if (!moeglich.length || (stufe === 1 && !zufall(3))) return null;   // leicht lässt auch mal Mana liegen
  const w = stufe === 1 ? moeglich[zufall(moeglich.length)] : stufe >= 3 ? besteWahl(moeglich, frei, K) : moeglich[0];
  w.mit.forEach(l => { l.c.tap = 1; });
  if (S.cz.includes(w.c)) S.steuer++;
  const zauber = istZauber(w.k), r = T.bewege(S, w.c.u, zauber ? 'gy' : 'bf');
  if (!zauber) r.karte.neu = 1;
  return { karte: r.karte, zauber, text: zauber ? tx('wirkt {karte}. Die Wirkung bitte selbst abhandeln.', { karte: name(r.karte, K) }) : tx('spielt {karte}.', { karte: name(r.karte, K) }) };
}
export const abwerfen = (S, K) => { let n = 0; while (S.hand.length > 7) { T.bewege(S, [...S.hand].sort((a, b) => (K.get(b.id)?.mw || 0) - (K.get(a.id)?.mw || 0))[0].u, 'gy'); n++; } return n; };

// ---- Kampf ----
const kreaturen = (S, K) => S.bf.map(c => ({ c, w: werte(c, K) })).filter(x => x.w);
export const angreifer = (S, K) => kreaturen(S, K).filter(x => !x.c.tap && (!x.c.neu || x.w.eile) && !x.w.verteidiger && x.w.st > 0);
export const blocker = (S, K) => kreaturen(S, K).filter(x => !x.c.tap);
const summe = (l, f) => l.reduce((a, x) => a + f(x), 0);
const schlag = w => w.doppel ? 2 * w.st : w.st;
const toedlich = (von, auf) => von.st > 0 && !auf.unzerstoer && (von.todes || von.st >= auf.wd);
const noetig = (a, b) => a.todes ? Math.min(1, b.wd) : Math.max(0, b.wd);   // Schaden, der für diesen Blocker reicht
/** wer stirbt, wenn a von b allein geblockt wird */
export function duell(a, b) {
  let aTot = toedlich(b, a), bTot = toedlich(a, b); const ae = a.erst || a.doppel, be = b.erst || b.doppel;
  if (ae && !be && bTot) aTot = false; if (be && !ae && aTot) bTot = false;
  return { a: aTot, b: bTot };
}
/** Schaden, der durchkommt, wenn die Verteidigung so viel wie möglich aufhält; Listen von {c, w} */
export function durch(angreifende, blockende) {
  const frei = [...blockende]; let schaden = 0;
  for (const a of [...angreifende].sort((x, y) => y.w.st - x.w.st)) {
    const b = frei.filter(b => darfBlocken(a.w, b.w)).sort((x, y) => y.w.wd - x.w.wd), n = a.w.bedrohlich ? 2 : 1;
    if (b.length < n) { schaden += schlag(a.w); continue; }
    const nimm = b.slice(0, n); for (const x of nimm) frei.splice(frei.indexOf(x), 1);
    if (a.w.trampel) schaden += Math.max(0, schlag(a.w) - summe(nimm, x => noetig(a.w, x.w)));
  }
  return schaden;
}
const chefToedlich = (x, D) => x.c.chef && (D.chef?.[x.c.own] || 0) + schlag(x.w) >= 21;
/** was beim nächsten Zug des Feindes höchstens durchkäme */
export const bedrohung = (ich, feind, K, blockende = kreaturen(ich, K)) => durch(kreaturen(feind, K).filter(x => x.w.st > 0 && !x.w.verteidiger), blockende);
/** {ziel, angreifer: [u]} oder null. gegner: {pid: Zustand} der noch lebenden Gegner; davon zählt nur, was offen liegt */
export function angriff(S, gegner, K, stufe = 2, zufall = T.zufall) {
  const pids = Object.keys(gegner), meine = angreifer(S, K); if (!pids.length || !meine.length) return null;
  const antwort = (ziel, l) => l.length ? { ziel, angreifer: l.map(x => x.c.u) } : null;
  if (stufe === 1) return antwort(pids[zufall(pids.length)], meine.filter(() => zufall(2)));
  const wenig = [...pids].sort((a, b) => gegner[a].leben - gegner[b].leben)[0];
  if (stufe === 2) {
    const ziel = zufall(2) ? pids[zufall(pids.length)] : wenig, D = gegner[ziel], dort = blocker(D, K);
    const alle = meine.length > dort.length && meine.map(x => x.w.st).sort((a, b) => a - b).slice(0, meine.length - dort.length).reduce((a, b) => a + b, 0) >= D.leben;
    return antwort(ziel, alle ? meine : meine.filter(a => dort.filter(b => darfBlocken(a.w, b.w) && b.w.st >= a.w.wd).every(b => a.w.st >= b.w.wd && b.w.wert >= a.w.wert)));
  }
  // schwer und Experte: erst prüfen, ob jemand sicher fällt
  const opfer = [...pids].sort((a, b) => gegner[a].leben - gegner[b].leben).find(p => durch(meine, blocker(gegner[p], K)) >= gegner[p].leben);
  if (opfer && pids.length === 1) return antwort(opfer, meine);
  const gefahr = p => 2 * summe(kreaturen(gegner[p], K), x => x.w.st) + (gegner[p].hand?.length || 0) + gegner[p].bf.length / 2;
  const ziel = opfer || [...pids].sort((a, b) => gefahr(b) - gefahr(a) || gegner[a].leben - gegner[b].leben)[0], D = gegner[ziel], dort = blocker(D, K);
  let gut = opfer || meine.length >= 2 * dort.length + 3 ? meine : meine.filter(a => {
    const b = dort.filter(b => darfBlocken(a.w, b.w)); if (a.w.bedrohlich && b.length < 2) return true;
    return chefToedlich(a, D) || b.every(b => { const r = duell(a.w, b.w); return !r.a || (r.b && b.w.wert >= a.w.wert); });
  });
  if (stufe >= 4) {   // so viele zurückhalten, dass der Gegenangriff nicht tödlich ist
    const sicher = weg => pids.every(p => p === opfer || bedrohung(S, gegner[p], K, kreaturen(S, K).filter(x => x.w.wachsam || !weg.some(y => y.c === x.c))) < S.leben);
    if (!sicher(gut) && sicher([])) for (const x of [...gut].filter(x => !x.w.wachsam).sort((a, b) => b.w.wd - a.w.wd)) { gut = gut.filter(y => y !== x); if (sicher(gut)) break; }
  }
  return antwort(ziel, gut);
}
/** Blocker des Computers: {angreiferU: [blockerU]}; angriffe = [{c, w}]; gefahr: Schaden, der danach noch droht (Experte) */
export function blocke(D, angriffe, K, stufe = 2, gefahr = 0, zufall = T.zufall) {
  const frei = blocker(D, K), blocks = {}, liste = [...angriffe].sort((a, b) => b.w.st - a.w.st);
  const setze = (a, l) => { (blocks[a.c.u] ||= []).push(...l.map(x => x.c.u)); for (const x of l) frei.splice(frei.indexOf(x), 1); };
  const kann = a => frei.filter(b => darfBlocken(a.w, b.w)).sort((x, y) => x.w.wert - y.w.wert);
  if (stufe === 1) { for (const a of liste) { const b = kann(a), n = a.w.bedrohlich ? 2 : 1; if (b.length >= n && zufall(2)) { const i = zufall(b.length - n + 1); setze(a, b.slice(i, i + n)); } } return blocks; }
  if (stufe === 2) {
    const nimm = (a, f) => { const b = kann(a).find(b => f(b.w, a.w)); if (b) setze(a, [b]); };
    for (const a of liste) {
      if (a.w.bedrohlich) continue;
      nimm(a, (b, x) => b.wd > x.st && b.st >= x.wd);
      if (!blocks[a.c.u]) nimm(a, (b, x) => b.wd > x.st);
      if (!blocks[a.c.u]) nimm(a, (b, x) => b.st >= x.wd && x.wert >= b.wert);
    }
    for (const a of liste) if (!blocks[a.c.u] && summe(liste.filter(x => !blocks[x.c.u]), x => x.w.st) >= D.leben) { const b = kann(a), n = a.w.bedrohlich ? 2 : 1; if (b.length >= n) setze(a, b.slice(0, n)); }
    return blocks;
  }
  // schwer und Experte: je Angreifer die beste Wahl aus einem oder zwei Blockern
  for (const a of liste) {
    const b = kann(a), wahl = [...(a.w.bedrohlich ? [] : b.map(x => [x])), ...b.flatMap((x, i) => b.slice(i + 1).map(y => [x, y]))];
    let beste = null;
    for (const l of wahl) {
      let schaden = schlag(a.w), verlust = 0; const tot = [];
      for (const x of [...l].sort((p, q) => noetig(a.w, p.w) - noetig(a.w, q.w))) if (!x.w.unzerstoer && a.w.st > 0 && schaden >= noetig(a.w, x.w)) { schaden -= noetig(a.w, x.w); verlust += x.w.wert + 0.5; tot.push(x); }
      const zurueck = l.filter(x => !((a.w.erst || a.w.doppel) && !(x.w.erst || x.w.doppel) && tot.includes(x)));
      const faellt = !a.w.unzerstoer && (zurueck.some(x => x.w.todes && x.w.st > 0) || summe(zurueck, x => x.w.st) >= a.w.wd);
      const g = (faellt ? a.w.wert + 1 : 0) - verlust;
      if ((g > 0 || (g === 0 && !tot.length)) && (!beste || g > beste.g || (g === beste.g && l.length < beste.l.length))) beste = { g, l };
    }
    if (beste) setze(a, beste.l);
  }
  // reicht das nicht zum Überleben, opfern
  const byU = new Map(blocker(D, K).map(x => [x.c.u, x])), ankommt = a => { const l = (blocks[a.c.u] || []).map(u => byU.get(u)); return !l.length ? schlag(a.w) : a.w.trampel ? Math.max(0, schlag(a.w) - summe(l, x => noetig(a.w, x.w))) : 0; };
  const puffer = stufe >= 4 && gefahr < D.leben ? gefahr : 0, zuViel = () => summe(liste, ankommt) >= D.leben - puffer;
  for (const a of [...liste].sort((x, y) => chefToedlich(y, D) - chefToedlich(x, D) || ankommt(y) - ankommt(x))) {
    while (ankommt(a) > 0 && (zuViel() || (chefToedlich(a, D) && !blocks[a.c.u]))) {
      const n = a.w.bedrohlich && !blocks[a.c.u] ? 2 : 1, b = kann(a); if (b.length < n) break; setze(a, b.slice(0, n));
    }
  }
  return blocks;
}
/** Kampf verrechnen, mit Erstschlag, Trampelschaden, Todesberührung, Lebensverknüpfung, Bedrohlich und Unzerstörbar. alle = {pid: Zustand}. Rückgabe {schaden, tot: [Namen]} */
export function kampf(A, D, ids, blocks, K, alle) {
  let schaden = 0; const tot = [];
  const stirbt = (S, c) => { tot.push(name(c, K)); const r = T.bewege(S, c.u, c.chef ? 'cz' : 'gy'); if (r?.fremd) alle[r.fremd]?.[c.chef ? 'cz' : 'gy'].push(r.karte); };
  const kaempfe = ids.flatMap(u => {
    const c = A.bf.find(c => c.u === u), w = c && werte(c, K); if (!w) return [];
    if (!w.wachsam) c.tap = 1;
    let bl = (blocks[u] || []).map(x => D.bf.find(c => c.u === x)).filter(Boolean).map(c => ({ c, w: werte(c, K), S: D, s: 0 })).filter(x => x.w).sort((x, y) => x.w.wd - y.w.wd);
    if (w.bedrohlich && bl.length === 1) bl = [];
    return [{ a: { c, w, S: A, s: 0 }, bl, geblockt: bl.length > 0 }];
  });
  const tut = (x, erst) => erst ? x.w.erst || x.w.doppel : !x.w.erst || x.w.doppel;
  for (const erst of [true, false]) {
    for (const k of kaempfe) {
      const { a } = k, leben = k.bl.filter(b => !b.weg), triff = (von, auf, n) => { auf.s += n; if (von.w.todes && n > 0) auf.gift = true; if (von.w.lebens) von.S.leben += n; };
      if (!a.weg && tut(a, erst) && a.w.st > 0) {
        let rest = a.w.st;
        for (const [i, b] of leben.entries()) { const n = i === leben.length - 1 && !a.w.trampel ? rest : Math.min(rest, a.w.todes ? Math.max(0, 1 - b.s) : Math.max(0, b.w.wd - b.s)); triff(a, b, n); rest -= n; }
        if (rest > 0 && (!k.geblockt || a.w.trampel)) { schaden += rest; D.leben -= rest; if (a.w.lebens) A.leben += rest; if (a.c.chef) D.chef[a.c.own] = (D.chef[a.c.own] || 0) + rest; }
      }
      for (const b of leben) if (!a.weg && tut(b, erst) && b.w.st > 0) triff(b, a, b.w.st);
    }
    for (const x of kaempfe.flatMap(k => [k.a, ...k.bl])) if (!x.weg && !x.w.unzerstoer && (x.gift || (x.s > 0 && x.s >= x.w.wd) || x.w.wd <= 0)) { x.weg = true; stirbt(x.S, x.c); }
  }
  return { schaden, tot };
}
/** Grund für das Ausscheiden oder '' */
export const verloren = S => S.leben <= 0 ? 'hat keine Leben mehr' : Object.values(S.chef).some(n => n >= 21) ? 'hat 21 Kommandeursschaden' : S.gift >= 10 ? 'hat 10 Giftmarken' : S.leer ? 'kann nicht mehr ziehen' : '';
