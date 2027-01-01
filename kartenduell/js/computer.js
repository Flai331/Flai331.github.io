// Computergegner ohne Oberfläche. Kartentexte liest er über texte.js, ausgeführt werden sie in wirken.js; was dort nicht erkannt wird, handelt der Mensch ab.
// Vier Stufen (1 leicht, 2 mittel, 3 schwer, 4 Experte) unterscheiden sich nur im Spielen: keine Extrakarten, kein Blick in fremde Hände.
import * as T from './tisch.js';
import * as W_ from './wirken.js';
import { lies } from './texte.js';
import { tx } from './i18n.js';
import { vorn } from './scryfall.js';
import { zeigName } from './deutsch.js';

export const STUFEN = { 1: tx('Leicht'), 2: tx('Mittel'), 3: tx('Schwer'), 4: tx('Experte') };
const typ = k => vorn(k?.typ);
const istLand = k => /\bLand\b/.test(typ(k));
const istZauber = k => /\b(Instant|Sorcery)\b/.test(typ(k));
export const name = (c, K) => c.name || zeigName(K.get(c.id)) || tx('eine Karte');
const schluessel = k => new Set(String(k?.text || '').split('\n\n')[0].replace(k?.name ? vorn(k.name) + ': ' : '', '').split('\n').map(z => z.replace(/\([^)]*\)/g, '').trim())
  .flatMap(z => { const t = z.split(/[,;]\s*/).map(w => w.toLowerCase()); return t.every(w => w.split(' ').length <= 3) ? t : []; }));

/** Kampfwerte einer Karte auf dem Feld; null, wenn sie keine Kreatur ist. Boni kommen aus c.eff (statisch, Anlagen) und c.bis (bis Zugende) */
export function werte(c, K) {
  if (c.zu) return null;
  const k = K.get(c.id), pt = String((c.marke && c.pt) || k?.pt || '');
  if (!(k ? /Creature/.test(typ(k)) : c.marke && pt.includes('/'))) return null;
  const f = k && lies(k), s = new Set([...schluessel(k), ...(f?.kw || []), ...(c.kw || []), ...(c.eff?.kw || []), ...(c.bis?.kw || [])]);
  let [a, b] = pt.split('/').map(x => parseInt(x, 10) || 0);
  if (c.eff?.basis !== undefined) a = b = c.eff.basis;
  const d = (c.m?.plus || 0) - (c.m?.minus || 0), st = d + (c.eff?.st || 0) + (c.bis?.st || 0), wd = d + (c.eff?.wd || 0) + (c.bis?.wd || 0);
  return { st: Math.max(0, a + st), wd: b + wd, kw: s, flug: s.has('flying'), reichweite: s.has('reach'), eile: s.has('haste'), wachsam: s.has('vigilance'), verteidiger: s.has('defender') || !!c.eff?.nichtAn, wert: k?.mw ?? a + b,
    trampel: s.has('trample'), todes: s.has('deathtouch'), erst: s.has('first strike'), doppel: s.has('double strike'), lebens: s.has('lifelink'), bedrohlich: s.has('menace'), unzerstoer: s.has('indestructible'),
    unblockbar: s.has('unblockbar'), nichtBlock: !!(c.eff?.nichtBlock || f?.nichtBlock), maxBlocker: f?.maxBlocker || 0, schutz: f?.schutz || [], farbe: k?.farben || [], landwandel: f?.landwandel || '', mussAn: !!f?.mussAn };
}
export const darfBlocken = (a, b) => !a.unblockbar && !b.nichtBlock && !a.schutz?.some(s => b.farbe?.includes(s)) && (!a.flug || b.flug || b.reichweite);
/** Landtarnung: der Verteidiger hat das passende Land */
export const getarnt = (a, D, K) => !!a.landwandel && D.bf.some(c => new RegExp(a.landwandel, 'i').test(typ(K.get(c.id))));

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
  const passt = (l, p) => p.length ? p.some(f => l.farben.includes(f)) : !l.farben.length || l.auchFarblos;
  const suche = (i, gesehen) => laender.some(l => { if (gesehen.has(l) || !passt(l, pips[i])) return false; gesehen.add(l); if (!belegt.has(l) || suche(belegt.get(l), gesehen)) { belegt.set(l, i); return true; } return false; });
  for (let i = 0; i < pips.length; i++) if (!suche(i, new Set())) return null;
  const rest = laender.filter(l => !belegt.has(l)).sort((a, b) => (a.rang || 0) - (b.rang || 0) || a.farben.length - b.farben.length);
  frei = Math.max(0, frei);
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
/** Manaquellen: ungetappte Länder, dazu Manaartefakte und einsatzbereite Manakreaturen. Eine Quelle mit mehr Mana steht mehrfach drin */
export function quellen(S, K) {
  return S.bf.filter(c => !c.tap && !(c.neu && /Creature/.test(typ(K.get(c.id))) && !werte(c, K)?.eile)).flatMap(c => manaVon(c, K, S));
}
/** was eine Karte allein durch Tappen an Mana gibt: [{c, farben}], je Mana ein Eintrag */
export function manaVon(c, K, S) {
  const k = !c.zu && K.get(c.id); if (!k) return [];
  const hinten = c.rueck && String(k.typ).split(' // ')[1], land = hinten ? /\bLand\b/.test(hinten) : istLand(k);
  if (hinten && !land) return [];
  if (land) {
    const text = String(k.text || ''), art = hinten || typ(k);
    // Suchländer wie Evolving Wilds geben kein Mana
    if (text && !/\badds?\b/i.test(text) && !/Plains|Island|Swamp|Mountain|Forest/.test(art)) return [];
    const viel = text.match(/^(?:[^\n:]+: )?\{T\}: Add ((?:\{[WUBRGC]\}){2,})/m);
    if (viel) return [...viel[1].matchAll(/\{(.)\}/g)].map(m => ({ c, farben: m[1] === 'C' ? [] : [m[1]] }));
    const chef = /commander's color identity/i.test(text) && S && ['cz', 'bf', 'st', 'hand', 'gy', 'ex', 'lib'].flatMap(z => S[z]).filter(x => x.chef).map(x => K.get(x.id)).filter(Boolean);
    return [{ c, farben: chef?.length ? [...new Set(chef.flatMap(x => x.farben || []))] : landFarben(k), ...(/\{C\}/.test(text) ? { auchFarblos: true } : {}) }];
  }
  const m = lies(k).mana;
  return !m || m.opfern ? [] : Array.from({ length: m.anzahl }, () => ({ c, farben: m.farben }));
}
/** Kosten bezahlen und die Quellen tappen; false, wenn es nicht reicht */
export function zahle(S, K, kosten, steuer = 0) {
  if (!kosten && !steuer) return true;
  const mit = bezahle(kosten || '{0}', steuer, quellen(S, K)); mit?.forEach(l => { l.c.tap = 1; });
  return !!mit;
}
/** enttappen und ziehen */
export function anfang(S, zieht = true, w) {
  S.runde = (S.runde || 0) + 1;
  for (const c of S.bf) { if (!c.eff?.schlaeft) c.tap = 0; delete c.neu; }
  if (w?.K) { const W = W_.welt(w, S); for (const c of [...S.bf]) W_.ausloese(W, S.pid, c, 'versorgung'); }
  if (zieht && !T.zieh(S)) S.leer = 1;
}
export const ueberLand = (S, K) => S.bf.filter(c => istLand(K.get(c.id))).length >= 6;
/** aus dem Exil spielbare Karten (bis zum Ende des nächsten Zuges) */
const ausExil = S => S.ex.filter(c => c.impuls >= (S.runde || 0));
export function landLegen(S, K, stufe = 2, zufall = T.zufall, w) {
  const da = new Set(S.bf.flatMap(c => istLand(K.get(c.id)) ? landFarben(K.get(c.id)) : [])), neues = c => landFarben(K.get(c.id)).filter(f => !da.has(f)).length;
  const l = [...ausExil(S), ...S.hand].filter(c => istLand(K.get(c.id))), c = stufe === 1 ? l[l.length && zufall(l.length)] : l.sort((a, b) => neues(b) - neues(a))[0];
  if (!c) return null;
  const r = T.bewege(S, c.u, 'bf'), W = W_.welt({ ...w, K }, S), text = tx('spielt {karte}.', { karte: name(c, K) });
  delete r.karte.impuls; W.sag(`${W.name(S.pid)} ${text}`);
  W_.eintritt(W, S.pid, r.karte); W_.meldeOffen(W, r.karte);
  return { karte: r.karte, text, gemeldet: !!w?.sag };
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
  if (!beste) return moeglich[0];
  const [erste, ...rest] = beste.teil;
  if (!rest.length) return erste;
  // so tappen, dass die übrigen Karten danach noch bezahlbar sind
  const restKosten = rest.map(x => vorn(x.k.kosten)).join(''), restSteuer = rest.reduce((a, x) => a + x.steuer, 0);
  if (bezahle(restKosten, restSteuer, frei.filter(l => !erste.mit.includes(l)))) return erste;
  const a = bezahle(restKosten, restSteuer, frei), mit = a && bezahle(erste.k.kosten, erste.steuer, frei.filter(l => !a.includes(l)));
  return mit ? { ...erste, mit } : erste;
}
/** Zuschlag (Kommandeurssteuer) minus Ermäßigungen, nur auf den farblosen Teil */
export function aufschlag(S, K, c, k) {
  let ab = 0;
  for (const r of lies(k).rabatt) if (S.bf.some(x => new RegExp(`\\b${r.typ}\\b`, 'i').test(x.marke && !x.id ? x.name : typ(K.get(x.id))))) ab += r.n;
  for (const x of S.bf) for (const r of (K.get(x.id) ? lies(K.get(x.id)).zauberRabatt : [])) if (r.art === 'creature' ? istKreatur(k) : r.art === 'noncreature' ? !istKreatur(k) : istZauber(k)) ab += r.n;
  const grau = [...vorn(k.kosten).matchAll(/\{(\d+)\}/g)].reduce((a, m) => a + +m[1], 0);
  return (S.cz.includes(c) ? 2 * S.steuer : 0) - Math.min(ab, grau);
}
export const spontan = k => /\bInstant\b/.test(typ(k)) || lies(k).kw.has('flash');
const anlageSchlecht = f => f.statisch.some(s => s.t === 'anlage' && (s.nichtAn || s.nichtBlock || s.schlaeft || s.st < 0 || s.wd < 0));
/** Ziel für eine Aura oder Ausrüstung */
function traeger(W, pid, quelle, f, stufe) {
  const schlecht = anlageSchlecht(f), l = W_.darfZiel(W, pid, { art: 'creature', seite: schlecht ? 'fremd' : 'eigen' }, quelle).filter(x => x.w);
  l.sort((a, b) => W_.gewicht(b.w) - W_.gewicht(a.w));
  return stufe === 1 && l.length ? l[W.zufall(l.length)] : l[0];
}
/**
 * Soll ein verstandener Zauber jetzt gewirkt werden? {ziele, x, g} oder null.
 * wann: 'haupt' (eigene Hauptphase) oder 'antwort' (Spontanzauber im gegnerischen Zug)
 */
export function nutzen(W, S, c, k, f, stufe, wann, frei) {
  const fx = f.spruch;
  if (fx.some(x => x.t === 'gegen')) return null;
  if (!fx.some(x => !['pump', 'tappen', 'enttappen', 'scry'].includes(x.t))) return null;   // Kampftricks nicht verpulvern
  let x = 0;
  if (/\{X\}/.test(k.kosten)) { x = frei.length - (k.mw || 0) - aufschlag(S, W.K, c, k); if (x < (stufe > 1 ? 2 : 1)) return null; }
  const ziele = W_.plane(W, S.pid, c, fx, { x });
  if (!ziele) return null;
  const not = S.leben <= 8, wert = u => { const y = W_.kandidaten(W, S.pid, { art: 'permanent' }).find(y => y.c.u === u); return y?.w ? W_.gewicht(y.w) : (W.K.get(y?.c.id)?.mw || 0) + 1; };
  let g = 0, lohnt = false;
  for (const [i, e] of fx.entries()) {
    const z = ziele[i] || [];
    if (e.t === 'schaden') {
      const n = e.n === 'x' ? x : e.n, p = z.find(t => t.spieler);
      if (e.an === 'kreaturen') { const l = W_.kreaturenVon(W, Object.keys(W.alle)).filter(y => y.w.wd - (y.c.dmg || 0) <= n && (e.flug === undefined || y.w.flug === e.flug)); g = l.reduce((a, y) => a + (y.pid === S.pid ? -1 : 1) * W_.gewicht(y.w), 0); if (g < 6) return null; lohnt = true; }
      else if (p) { if (W.alle[p.spieler].leben <= n) { g += 100; lohnt = true; } else if (stufe < 3 || W.alle[p.spieler].leben <= 2 * n || S.hand.length > 5) { g += n; lohnt = true; } }
      else if (z.length) { const y = W_.kandidaten(W, S.pid, { art: 'permanent' }).find(y => y.c.u === z[0].u); const tot = y?.w && y.w.wd - (y.c.dmg || 0) <= n; if (tot && (stufe < 3 || W_.gewicht(y.w) >= 5 || not)) { g += W_.gewicht(y.w); lohnt = true; } else if (!tot && stufe === 1) lohnt = true; }
      else { g += n; lohnt = true; }
    } else if (e.t === 'weg') { const v = z.reduce((a, t) => a + wert(t.u), 0); if (v && (stufe < 3 || v >= 5 || not)) { g += v; lohnt = true; } }
    else if (e.t === 'biss') { if (ziele.toetet || stufe === 1) { g += z[1] ? wert(z[1].u) : 0; lohnt = true; } }
    else if (e.t === 'alle') {
      const l = W_.kreaturenVon(W, Object.keys(W.alle)).filter(y => W_.erlaubt(W, S.pid, e, y, null, true));
      g = l.reduce((a, y) => a + (y.pid === S.pid ? -1 : 1) * W_.gewicht(y.w), 0); if (g < (stufe >= 3 ? 6 : 1)) return null; lohnt = true;
    } else if (e.t === 'marken') { if (e.alle ? W_.kreaturenVon(W, [S.pid]).length : z.length) { lohnt = true; g += 4; } }
    else if (e.t === 'pump' || e.t === 'tappen') { /* zählt allein nicht */ }
    else if (e.t === 'zurueck') { if (S.gy.length) { lohnt = true; g += 3; } }
    else { lohnt = true; g += 3; }
  }
  if (!lohnt) return null;
  // Experten heben Spontanzauber für den gegnerischen Zug auf, außer das Ziel ist wirklich wichtig
  if (wann === 'haupt' && stufe >= 3 && spontan(k) && g < 10) return null;
  return { ziele, x, g };
}
/** Zauber als Eintrag auf den Stapel: erst die Karte, darüber die Auslöser vom Wirken (601.2i) */
function stapele(W, S, c, k, e) {
  const r = T.bewege(S, c.u, 'st'), wen = e.an ? W_.zielText(W, [[{ u: e.an }]]) : W_.zielText(W, e.ziele || []);
  const text = wen ? tx('wirkt {karte} auf {ziel}.', { karte: name(r.karte, W.K), ziel: wen }) : tx('wirkt {karte}.', { karte: name(r.karte, W.K) });
  W.sag(`${W.name(S.pid)} ${text}`); W_.lege(W, { art: 'zauber', pid: S.pid, u: c.u, text, ...e }); W_.zauberGewirkt(W, S.pid, k, { u: c.u, id: c.id, x: e.x });
  return { karte: r.karte, zauber: true, gestapelt: true, gemeldet: true, text };
}
/** den gewählten Zauber auf den Stapel legen (oder ohne Menschen gleich abhandeln) */
function wirke(W, S, c, k, mit, n, x = 0) {
  mit.forEach(l => { l.c.tap = 1; });
  if (x) zahle(S, W.K, '', x);
  W_.zahleWard(W, S.pid, n.ziele);
  if (S.cz.includes(c)) S.steuer++;
  if (W.stapel) return stapele(W, S, c, k, { ziele: n.ziele, x: n.x });
  const r = T.bewege(S, c.u, 'st'), wen = W_.zielText(W, n.ziele);
  W_.zauberGewirkt(W, S.pid, k);
  const stapel = { pid: S.pid, u: c.u, ziele: n.ziele, x: n.x };
  const text = wen ? tx('wirkt {karte} auf {ziel}.', { karte: name(r.karte, W.K), ziel: wen }) : tx('wirkt {karte}.', { karte: name(r.karte, W.K) });
  if (W.warte) return { karte: r.karte, zauber: true, stapel, text };
  W.sag(`${W.name(S.pid)} ${text}`); W_.verrechne(W, stapel);
  return { karte: r.karte, zauber: true, verrechnet: true, text };
}
/** eine Karte ausspielen (Hand, Kommandozone oder Exil); null, wenn nichts (mehr) geht */
export function zaubern(S, K, stufe = 2, zufall = T.zufall, w) {
  const W = W_.welt({ ...w, K, zufall }, S); W_.berechne(W);
  const alleFrei = quellen(S, K);
  const suche = frei => [...S.cz, ...ausExil(S), ...S.hand].map(c => {
    const k = K.get(c.id); if (!k || istLand(k)) return null;
    const steuer = aufschlag(S, K, c, k), mit = bezahle(k.kosten, steuer, frei);
    if (!mit) return null;
    const f = lies(k), x = { c, k, f, mit, steuer, teuer: k.mw + steuer };
    if (istZauber(k)) {
      if (f.stufe !== 'voll' || !f.spruch.length) return f.spruch.some(e => e.t === 'gegen') ? null : x;   // nicht verstanden: wie bisher, der Mensch handelt ab
      const n = nutzen(W, S, c, k, f, stufe, 'haupt', frei); return n && { ...x, n };
    }
    if (f.verzaubert && f.statisch.some(s => s.t === 'anlage')) { const t = traeger(W, S.pid, c, f, stufe); return t && { ...x, an: t.c.u }; }
    return x;
  }).filter(Boolean).sort((a, b) => b.teuer - a.teuer || istKreatur(b.k) - istKreatur(a.k));
  let moeglich = suche(alleFrei);
  // Experte: Mana für Gegenzauber und Spontanzauber offen halten, wenn trotzdem noch etwas geht
  if (stufe >= 4) {
    const halten = S.hand.map(c => K.get(c.id)).filter(k => k && /\bInstant\b/.test(typ(k)) && lies(k).spruch.some(e => ['gegen', 'schaden', 'weg', 'biss'].includes(e.t))).sort((a, b) => a.mw - b.mw)[0];
    const res = halten && bezahle(halten.kosten, 0, alleFrei);
    if (res) { const ohne = suche(alleFrei.filter(l => !res.includes(l))).filter(x => x.k !== halten); if (ohne.length) moeglich = ohne; }
  }
  if (!moeglich.length || (stufe === 1 && !zufall(3))) return null;   // leicht lässt auch mal Mana liegen
  const wahl = stufe === 1 ? moeglich[zufall(moeglich.length)] : stufe >= 3 ? besteWahl(moeglich, alleFrei, K) : moeglich[0];
  const { c, k, f } = wahl;
  if (wahl.n) return wirke(W, S, c, k, wahl.mit, wahl.n, wahl.n.x);
  wahl.mit.forEach(l => { l.c.tap = 1; });
  if (S.cz.includes(c)) S.steuer++;
  const zauber = istZauber(k);
  if (W.stapel) return stapele(W, S, c, k, { ...(zauber ? { hand: 1 } : {}), ...(wahl.an ? { an: wahl.an } : {}), ...(!zauber && f.offspring && zahle(S, K, f.offspring) ? { offspring: 1 } : {}) });
  const r = T.bewege(S, c.u, zauber ? 'gy' : 'bf'), karte = r.karte;
  delete karte.impuls;
  if (!zauber) { karte.neu = 1; if (wahl.an) karte.an = wahl.an; }
  const wen = wahl.an ? W_.zielText(W, [[{ u: wahl.an }]]) : '';
  const text = zauber ? tx('wirkt {karte}. Die Wirkung bitte selbst abhandeln.', { karte: name(karte, K) }) : wen ? tx('spielt {karte} an {ziel}.', { karte: name(karte, K), ziel: wen }) : tx('spielt {karte}.', { karte: name(karte, K) });
  W.sag(`${W.name(S.pid)} ${text}`);
  W_.zauberGewirkt(W, S.pid, k);
  if (!zauber) {
    W_.eintritt(W, S.pid, karte); W_.meldeOffen(W, karte);
    if (f.offspring && zahle(S, K, f.offspring)) { const s = T.spielstein(S, { id: karte.id, pt: '1/1' }); s.neu = 1; W.sag(tx('{karte} erzeugt {n}× {name}.', { karte: name(karte, K), n: 1, name: `${name(karte, K)} 1/1` })); W_.eintritt(W, S.pid, s); }
    W_.aktualisiere(W);
  }
  return { karte, zauber, text, gemeldet: !!w?.sag };
}
/** Ausrüsten und Umwandeln in der eigenen Hauptphase; Text oder null */
export function nebenbei(S, K, stufe = 2, w) {
  const W = W_.welt({ ...w, K }, S); W_.berechne(W);
  for (const c of S.bf) {
    const f = W_.faehigkeiten(c, K); if (!f?.equip || (c.an && S.bf.some(x => x.u === c.an))) continue;
    const t = traeger(W, S.pid, c, f, stufe);
    if (t && zahle(S, K, f.equip)) { if (W.stapel) { W_.nutze(W, S.pid, c, [{ t: 'anlegen', ziel: { art: 'creature', seite: 'eigen' } }], { ziele: [[{ pid: S.pid, u: t.c.u }]] }); return tx('rüstet {ziel} mit {karte} aus.', { ziel: name(t.c, K), karte: name(c, K) }); } c.an = t.c.u; W_.aktualisiere(W); return tx('rüstet {ziel} mit {karte} aus.', { ziel: name(t.c, K), karte: name(c, K) }); }
  }
  if (stufe >= 2) for (const c of S.hand) {
    const k = K.get(c.id); if (!k || istLand(k)) continue;
    const f = lies(k);
    if (f.cycling && !bezahle(k.kosten, 0, quellen(S, K)) && S.bf.filter(x => istLand(K.get(x.id))).length >= 3 && zahle(S, K, f.cycling)) { T.bewege(S, c.u, 'gy'); W_.nutze(W, S.pid, c, [{ t: 'zieh', n: 1 }], { ziele: [[]] }); return tx('wandelt {karte} um und zieht eine Karte.', { karte: name(c, K) }); }
  }
  return null;
}
/** eine Fähigkeit einmal aktivieren: 0 geht nicht, 1 gern noch einmal, 2 fertig */
function aktiviere(W, S, c, a) {
  const K = W.K;
  if (!S.bf.includes(c) || (a.tappen && (c.tap || (c.neu && werte(c, K) && !werte(c, K).eile)))) return 0;
  if (a.leben && S.leben <= a.leben + 5) return 0;
  if (a.opfern && a.fx.every(e => e.t === 'leben') && S.leben > 17) return 0;
  const quelleFrei = quellen(S, K).filter(q => q.c !== c), mit = a.mana ? bezahle(a.mana, 0, quelleFrei) : [];
  const ziele = mit && W_.plane(W, S.pid, c, a.fx, {});
  if (!ziele || a.fx.some((e, j) => e.ziel && !ziele[j]?.length)) return 0;
  mit.forEach(l => { l.c.tap = 1; }); if (a.tappen) c.tap = 1; if (a.leben) S.leben -= a.leben;
  if (a.opfern) { W_.entferne(W, S, c, 'gy'); W.sag(tx('{name} opfert {karte}.', { name: W.name(S.pid), karte: name(c, K) })); }
  W_.nutze(W, S.pid, c, a.fx, { ziele });
  if (a.opfern) { W_.ausloese(W, S.pid, c, 'opfer'); if (werte(c, K)) W_.gestorben(W, S.pid, c); return 2; }
  return !a.mana && !a.tappen ? 2 : 1;
}
const nichtJetzt = a => a.fx.some(e => ['pump', 'regenerieren', 'tappen', 'enttappen'].includes(e.t));
/** am Ende des eigenen Zuges übriges Mana für Fähigkeiten nutzen */
export function zugEnde(S, K, stufe = 2, w, zufall = T.zufall) {
  const W = W_.welt({ ...w, K, zufall }, S); W_.berechne(W);
  for (const c of [...S.bf]) for (const a of W_.faehigkeiten(c, K)?.aktiv || []) {
    if (nichtJetzt(a) || (stufe === 1 && zufall(2))) continue;
    for (let i = 0; i < 5 && aktiviere(W, S, c, a) === 1; i++);
  }
  for (const c of [...S.bf]) W_.ausloese(W, S.pid, c, 'endsegment');
  W_.aktualisiere(W);
}
/** dasselbe in Schritten über den Stapel: erst die Auslöser des Endsegments … */
export function endsegment(S, K, w) { const W = W_.welt({ ...w, K }, S); delete S.akt; W_.berechne(W); for (const c of [...S.bf]) W_.ausloese(W, S.pid, c, 'endsegment'); }
/** … dann je Aufruf eine Fähigkeit; false, wenn nichts mehr geht */
export function naechsteFaehigkeit(S, K, stufe = 2, w, zufall = T.zufall) {
  const W = W_.welt({ ...w, K, zufall }, S), zahl = S.akt ||= {}; W_.berechne(W);
  for (const c of [...S.bf]) for (const [i, a] of (W_.faehigkeiten(c, K)?.aktiv || []).entries()) {
    const nr = `${c.u}:${i}`; if (nichtJetzt(a) || (zahl[nr] || 0) >= 5) continue;
    if (stufe === 1 && zahl[nr] === undefined && zufall(2)) { zahl[nr] = 5; continue; }
    const r = aktiviere(W, S, c, a); zahl[nr] = r === 1 ? (zahl[nr] || 0) + 1 : 5;
    if (r) { W.sag(tx('{name} nutzt {karte}.', { name: W.name(S.pid), karte: name(c, K) })); return true; }
  }
  return false;
}
/** Spontanzauber im gegnerischen Zug (Entfernung, Schaden, Biss); Ergebnis wie zaubern() oder null */
export function antwort(S, K, stufe, w, nurAngreifer) {
  if (stufe < 2) return null;
  const W = W_.welt({ ...w, K }, S); W_.berechne(W);
  const frei = quellen(S, K);
  for (const c of [...ausExil(S), ...S.hand]) {
    const k = K.get(c.id); if (!k || !/\bInstant\b/.test(typ(k))) continue;
    const f = lies(k); if (f.stufe !== 'voll' || !f.spruch.some(e => ['schaden', 'weg', 'biss'].includes(e.t)) || f.spruch.some(e => e.an === 'kreaturen')) continue;
    const mit = bezahle(k.kosten, aufschlag(S, K, c, k), frei); if (!mit) continue;
    const n = nutzen(W, S, c, k, f, stufe, 'antwort', frei); if (!n) continue;
    if (nurAngreifer && !n.ziele.flat().some(z => z.u && nurAngreifer.includes(z.u))) continue;
    return wirke(W, S, c, k, mit, n, n.x);
  }
  return null;
}
/** passt die Einschränkung eines Gegenzaubers („noncreature“, „artifact or enchantment“) auf diesen Zauber? */
export const gegenPasst = (art, k) => { const t = typ(k); return !art || (art === 'creature' ? /Creature/.test(t) : art === 'noncreature' ? !/Creature/.test(t) : art.split(' or ').some(a => new RegExp(a, 'i').test(t))); };
/** Gegenzauber gegen eine Karte eines anderen: {karte, zahlt} oder null; Mana und Karte werden verbraucht. ziel: id des Eintrags, wenn es einen Stapel gibt */
export function konter(S, K, k, stufe, w, zufall = T.zufall, ziel) {
  if (!k || istLand(k) || lies(k).unkonterbar || (stufe === 1 && zufall(3)) || (stufe >= 3 && (k.mw || 0) < 2)) return null;
  for (const c of [...S.hand]) {
    const x = K.get(c.id); if (!x || !/\bInstant\b/.test(typ(x))) continue;
    const f = lies(x), g = f.stufe === 'voll' && f.spruch.find(e => e.t === 'gegen');
    if (!g || !gegenPasst(g.art, k) || !zahle(S, K, x.kosten, aufschlag(S, K, c, x))) continue;
    const W = W_.welt({ ...w, K }, S); if (W.stapel) return stapele(W, S, c, x, { ziele: f.spruch.map(() => []), gegen: { id: ziel, zahlt: g.zahlt } });
    const r = T.bewege(S, c.u, 'gy');
    for (const e of f.spruch) if (e.t === 'zieh') T.zieh(S, e.n);
    W_.zauberGewirkt(W, S.pid, x);
    return { karte: r.karte, zahlt: g.zahlt };
  }
  return null;
}
/** Wen der Computer mit seinen Angreifern trifft, lösen deren Angriffs-Auslöser aus */
export function angriffsAusloeser(W, pid, ids) {
  const S = W.alle[pid];
  W_.berechne(W);
  for (const u of ids) { const c = S.bf.find(c => c.u === u); if (c) c.greift = 1; }
  for (const u of ids) {
    const c = S.bf.find(c => c.u === u); if (!c) continue;
    W_.ausloese(W, pid, c, 'angriff');
    if (S.stufe || (W.mensch === pid && W.stapel)) for (const q of [...S.bf]) for (const a of W_.faehigkeiten(q, W.K)?.ausloeser || []) if (a.t === 'eigenerAngriff' && (!a.filter?.mitMarke || c.m.plus)) W_.nutze(W, pid, q, a.fx, { jene: u }, true);
  }
  W_.aktualisiere(W);
}
/**
 * Kampftrick eines Computers, nachdem die Blocks feststehen: höchstens ein Pump-Zauber oder eine Fähigkeit.
 * pid spielt; A greift mit ids an, D blockt mit blocks.
 */
export function trick(W, pid, Apid, Dpid, ids, blocks) {
  const S = W.alle[pid], K = W.K, A = W.alle[Apid], D = W.alle[Dpid], stufe = S.stufe || 2;
  if (!S.stufe || stufe < 2) return null;
  W_.berechne(W);
  const angreift = pid === Apid, liste = ids.map(u => A.bf.find(c => c.u === u)).filter(Boolean).map(c => ({ c, w: werte(c, K), b: (blocks[c.u] || []).map(u => D.bf.find(c => c.u === u)).filter(Boolean).map(c => ({ c, w: werte(c, K) })) })).filter(x => x.w);
  const frei = () => quellen(S, K), nutze = new Map();
  /** was bringt +st/+wd für die Kreaturen in wen (null = alle eigenen) */
  const bringt = (st, wd, kw, wen) => {
    let g = 0, schaden = 0;
    const neu = w => ({ ...w, st: Math.max(0, w.st + st), wd: w.wd + wd, erst: w.erst || kw.includes('first strike'), doppel: w.doppel || kw.includes('double strike'), trampel: w.trampel || kw.includes('trample'), todes: w.todes || kw.includes('deathtouch'), unzerstoer: w.unzerstoer || kw.includes('indestructible') });
    for (const x of liste) {
      if (angreift && (!wen || wen === x.c.u)) {
        if (!x.b.length) schaden += schlag(neu(x.w)) - schlag(x.w);
        else if (x.b.length === 1) { const vor = duell(x.w, x.b[0].w), nach = duell(neu(x.w), x.b[0].w); g += (vor.a && !nach.a ? W_.gewicht(x.w) : 0) + (!vor.b && nach.b ? W_.gewicht(x.b[0].w) : 0); }
      } else if (!angreift) for (const b of x.b) if ((!wen || wen === b.c.u) && x.b.length === 1) { const vor = duell(x.w, b.w), nach = duell(x.w, neu(b.w)); g += (vor.b && !nach.b ? W_.gewicht(b.w) : 0) + (!vor.a && nach.a ? W_.gewicht(x.w) : 0); }
    }
    const offen = liste.filter(x => !x.b.length).reduce((a, x) => a + schlag(x.w), 0);
    if (angreift && schaden && offen < D.leben && offen + schaden >= D.leben) g += 1000;
    return g;
  };
  const schwelle = stufe >= 3 ? 4 : 1;
  const eigene = () => [...new Set(angreift ? liste.map(x => x.c) : liste.flatMap(x => x.b.map(b => b.c)))];
  // Pump- und Biss-Zauber
  for (const c of [...ausExil(S), ...S.hand]) {
    const k = K.get(c.id); if (!k || !/\bInstant\b/.test(typ(k))) continue;
    const f = lies(k); if (f.stufe !== 'voll') continue;
    const e = f.spruch.find(e => e.t === 'pump'); if (!e || typeof e.st !== 'number' || (e.alle && e.alle !== 'eigen')) continue;
    const mit = bezahle(k.kosten, aufschlag(S, K, c, k), frei()); if (!mit) continue;
    const wahl = e.alle ? [null] : eigene().filter(x => W_.darfZiel(W, pid, e.ziel, c).some(y => y.c === x)).map(x => x.u);
    const beste = wahl.map(u => ({ u, g: bringt(e.st, e.wd, e.kw, u) })).sort((a, b) => b.g - a.g)[0];
    if (!beste || beste.g < schwelle) continue;
    const ziele = f.spruch.map(() => []);
    for (const [i, x] of f.spruch.entries()) {
      if (x === e && !e.alle) ziele[i] = [{ pid, u: beste.u }];
      if (x.t === 'biss') { const b = W_.darfZiel(W, pid, x.ziel, c).filter(y => y.w && y.pid !== pid).sort((p, q) => W_.gewicht(q.w) - W_.gewicht(p.w))[0]; if (!b) { ziele.fehlt = true; break; } ziele[i] = [{ pid, u: beste.u }, { pid: b.pid, u: b.c.u }]; }
    }
    if (ziele.fehlt) continue;
    return wirke(W, S, c, k, mit, { ziele, x: 0 }, 0);
  }
  // Fähigkeiten: eigene Stärke oder das ganze Team erhöhen
  for (const q of [...S.bf]) for (const a of W_.faehigkeiten(q, K)?.aktiv || []) {
    const e = a.fx[0]; if (a.fx.length !== 1 || e.t !== 'pump' || a.tappen || a.opfern || a.leben || typeof e.st !== 'number' || !a.mana) continue;
    if (e.selbst) {
      const x = liste.find(x => x.c === q); if (!x || !angreift) continue;
      let n = 0;
      if (!x.b.length) { while (n < 20 && zahle(S, K, a.mana)) n++; }
      else if (x.b.length === 1) { let k = 1; while (k < 10 && !duell({ ...x.w, st: x.w.st + k * e.st }, x.b[0].w).b) k++; if (duell({ ...x.w, st: x.w.st + k * e.st }, x.b[0].w).b && !duell(x.w, x.b[0].w).b && bezahle(a.mana.repeat(k), 0, frei())) while (n < k && zahle(S, K, a.mana)) n++; }
      for (let i = 0; i < n; i++) W_.nutze(W, pid, q, a.fx, { ziele: [[]] });
      if (n) return { faehigkeit: true };
    } else if (e.alle === 'eigen') {
      let n = 0;
      if (W.stapel) { if (bringt(e.st, e.wd, e.kw, null) < schwelle || !zahle(S, K, a.mana)) continue; W_.nutze(W, pid, q, a.fx, { ziele: [[]] }); return { faehigkeit: true, mehr: true }; }
      while (n < 5 && bringt(e.st, e.wd, e.kw, null) >= schwelle && zahle(S, K, a.mana)) { n++; W_.fuehre(W, pid, q, a.fx, { ziele: [[]] }); W_.berechne(W); for (const x of liste) { x.w = werte(x.c, K); for (const b of x.b) b.w = werte(b.c, K); } }
      if (n) return { faehigkeit: true };
    }
  }
  return null;
}
export const abwerfen = (S, K) => { let n = 0; while (S.hand.length > 7) { T.bewege(S, [...S.hand].sort((a, b) => (K.get(b.id)?.mw || 0) - (K.get(a.id)?.mw || 0))[0].u, 'gy'); n++; } return n; };

// ---- Kampf ----
const kreaturen = (S, K) => S.bf.map(c => ({ c, w: werte(c, K) })).filter(x => x.w);
export const angreifer = (S, K) => kreaturen(S, K).filter(x => !x.c.tap && (!x.c.neu || x.w.eile) && !x.w.verteidiger && x.w.st > 0);
export const blocker = (S, K) => kreaturen(S, K).filter(x => !x.c.tap && !x.w.nichtBlock);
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
  const antwort = (ziel, l) => { const alle = [...new Set([...l, ...meine.filter(x => x.w.mussAn)])]; return alle.length ? { ziel, angreifer: alle.map(x => x.c.u) } : null; };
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
  const kann = a => getarnt(a.w, D, K) ? [] : frei.filter(b => darfBlocken(a.w, b.w)).sort((x, y) => x.w.wert - y.w.wert);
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
    const b = kann(a), wahl = [...(a.w.bedrohlich ? [] : b.map(x => [x])), ...(a.w.maxBlocker === 1 ? [] : b.flatMap((x, i) => b.slice(i + 1).map(y => [x, y])))];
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
/**
 * Kampf verrechnen, mit Erstschlag, Trampelschaden, Todesberührung, Lebensverknüpfung, Bedrohlich, Unzerstörbar und Schutz vor Farben.
 * alle = {pid: Zustand}. Mit welt werden auch Tod- und Schadensauslöser ausgeführt. Rückgabe {schaden, tot: [Namen]}
 */
export function kampf(A, D, ids, blocks, K, alle, w0) {
  let schaden = 0; const tot = [], treffer = [], W = w0 && W_.welt({ ...w0, alle, K }, A);
  if (W) W_.berechne(W);
  const kaempfe = ids.flatMap(u => {
    const c = A.bf.find(c => c.u === u), w = c && werte(c, K); if (!w) return [];
    if (!w.wachsam) c.tap = 1;
    let bl = (blocks[u] || []).map(x => D.bf.find(c => c.u === x)).filter(Boolean).map(c => ({ c, w: werte(c, K), S: D, s: c.dmg || 0 })).filter(x => x.w).sort((x, y) => x.w.wd - y.w.wd);
    // Regel 509.1h: einmal geblockt bleibt geblockt, auch wenn der Blocker inzwischen weg ist
    const erklaert = (blocks[u] || []).length, ungueltig = w.bedrohlich && erklaert === 1; if (ungueltig) bl = [];
    if (w.maxBlocker === 1) bl = bl.slice(-1);
    return [{ a: { c, w, S: A, s: c.dmg || 0 }, bl, geblockt: erklaert > 0 && !ungueltig }];
  });
  const tut = (x, erst) => erst ? x.w.erst || x.w.doppel : !x.w.erst || x.w.doppel;
  const geschuetzt = (auf, von) => auf.w.schutz.some(s => von.w.farbe.includes(s));
  for (const erst of [true, false]) {
    for (const k of kaempfe) {
      const { a } = k, leben = k.bl.filter(b => !b.weg), triff = (von, auf, n) => {
        if (geschuetzt(auf, von) || n <= 0) return;
        auf.s += n; if (von.w.todes) auf.gift = true; if (von.w.lebens) von.S.leben += n;
        if (W && lies(K.get(von.c.id) || {}).ausloeser.some(x => x.t === 'opferTod')) (auf.c.verletzt ||= []).push(von.c.u);
      };
      if (!a.weg && tut(a, erst) && a.w.st > 0) {
        let rest = a.w.st;
        for (const [i, b] of leben.entries()) { const n = i === leben.length - 1 && !a.w.trampel ? rest : Math.min(rest, a.w.todes ? Math.max(0, 1 - b.s) : Math.max(0, b.w.wd - b.s)); triff(a, b, n); rest -= n; }
        if (rest > 0 && (!k.geblockt || a.w.trampel)) { schaden += rest; D.leben -= rest; if (a.w.lebens) A.leben += rest; if (a.c.chef) D.chef[a.c.own] = (D.chef[a.c.own] || 0) + rest; treffer.push(a.c); }
      }
      for (const b of leben) if (!a.weg && tut(b, erst) && b.w.st > 0) triff(b, a, b.w.st);
    }
    for (const x of kaempfe.flatMap(k => [k.a, ...k.bl])) if (!x.weg && !x.w.unzerstoer && (x.gift || (x.s > 0 && x.s >= x.w.wd) || x.w.wd <= 0)) {
      const nm = name(x.c, K);
      if (W) { x.weg = true; if (W_.stirbt(W, x.S, x.c, x.w.wd > 0, false)) tot.push(nm); }
      else { x.weg = true; tot.push(nm); const r = T.bewege(x.S, x.c.u, x.c.chef ? 'cz' : 'gy'); if (r?.fremd) alle[r.fremd]?.[x.c.chef ? 'cz' : 'gy'].push(r.karte); }
    }
  }
  for (const x of kaempfe.flatMap(k => [k.a, ...k.bl])) if (!x.weg && x.s) x.c.dmg = x.s;
  if (W) { const pid = Object.keys(alle).find(p => alle[p] === A); for (const c of treffer) if (A.bf.includes(c)) W_.ausloese(W, pid, c, 'schaden'); W_.aktualisiere(W); }
  return { schaden, tot };
}
/** Grund für das Ausscheiden oder '' */
export const verloren = S => S.leben <= 0 ? 'hat keine Leben mehr' : Object.values(S.chef).some(n => n >= 21) ? 'hat 21 Kommandeursschaden' : S.gift >= 10 ? 'hat 10 Giftmarken' : S.leer ? 'kann nicht mehr ziehen' : '';
