// Führt die von texte.js gelesenen Fähigkeiten aus. Ohne Oberfläche.
// welt = { alle: {pid: Zustand}, K, sag(text), name(pid), warte: bool (Zauber bleiben auf dem Stapel), zufall, stapel }
// stapel: Liste (405). Ist sie da, kommen Zauber und Fähigkeiten als Einträge darauf, statt gleich zu wirken; verrechne() löst einen Eintrag ab.
// mensch: pid des Menschen, wenn die App auch seine Karten ausführt. Seine Einträge ohne ziele fragt die Oberfläche ab (fragen()), { art: 'hand', text } führt er selbst aus.
// Eintrag: { id, art: 'zauber', pid, u, ziele, x, an, offspring, hand, gegen } oder { id, art: 'faehig', pid, q: Quelle, fx, ziele, x, jene }
import * as T from './tisch.js';
import * as C from './computer.js';
import * as Z from './zugregeln.js';
import { lies } from './texte.js';
import { vorn } from './scryfall.js';
import { zeigName } from './deutsch.js';
import { tx } from './i18n.js';

export const welt = (w, S) => ({ alle: w?.alle || { [S.pid]: S }, K: w?.K, sag: w?.sag || (() => {}), name: w?.name || (p => p), wen: w?.wen || w?.name || (p => p), warte: !!w?.warte, stapel: w?.stapel || null, mensch: w?.mensch || null, tiefe: w?.tiefe || 0, zufall: w?.zufall || T.zufall });
export const KW = { flying: tx('fliegt'), reach: tx('Reichweite'), vigilance: tx('Wachsamkeit'), haste: tx('Eile'), trample: tx('Trampelschaden'), deathtouch: tx('Todesberührung'), 'first strike': tx('Erstschlag'), 'double strike': tx('Doppelschlag'), lifelink: tx('Lebensverknüpfung'), menace: tx('bedrohlich'), indestructible: tx('unzerstörbar'), unblockbar: tx('unblockbar'), hexproof: tx('Fluchsicher'), prowess: tx('Bravour') };
const typZeile = (c, K) => String(c.marke && !c.id ? `creature token ${c.name}` : K.get(c.id)?.typ || '').split(' // ')[0].toLowerCase();
export const ist = (c, K, art) => {
  const t = typZeile(c, K);
  if (art === 'token') return !!c.marke;
  if (art === 'permanent') return true;
  if (art === 'nonland permanent') return !/\bland\b/.test(t);
  return art.split(' or ').some(a => new RegExp(`\\b${a}\\b`).test(t));
};
export const faehigkeiten = (c, K) => { const k = !c.zu && K.get(c.id); return k ? lies(Z.seite(k, c.seite || c.rueck ? 1 : 0) || k) : null; };
/** führt die App die Karten dieses Spielers aus? */
const selbst = (W, pid) => !!W.alle[pid]?.stufe || (!!pid && W.mensch === pid && !!W.stapel);
export const kartenName = (c, K) => c.name || zeigName(K.get(c.id)) || tx('eine Karte');
const finde = (W, u) => { for (const [pid, S] of Object.entries(W.alle)) { const c = S.bf.find(c => c.u === u); if (c) return { pid, S, c }; } return null; };
const gegner = (W, pid) => Object.keys(W.alle).filter(p => p !== pid && !C.verloren(W.alle[p]));
export const kreaturenVon = (W, pids) => pids.flatMap(pid => W.alle[pid].bf.map(c => ({ pid, S: W.alle[pid], c, w: C.werte(c, W.K) })).filter(x => x.w));
/** wie wichtig eine Kreatur ist */
export const gewicht = w => 2 * w.st + w.wd + (w.flug ? 2 : 0) + (w.todes ? 2 : 0) + (w.lebens ? 1 : 0) + (w.trampel ? 1 : 0) + (w.doppel ? w.st : 0) + (w.wert || 0) / 2;

/** Eintrag auf den Stapel legen */
export const lege = (W, e) => {
  if (W.stapel.length > 150) { W.sag(tx('Zu viele Fähigkeiten auf einmal, der Rest entfällt.')); return e; }   // Schutz vor Endlosketten
  W.stapel.push({ id: Math.random().toString(36).slice(2, 10), ...e }); return W.stapel.at(-1); };
/** Quelle, wie sie zuletzt war (113.7a) */
const abbild = c => ({ u: c.u, id: c.id, own: c.own, ...(c.seite || c.rueck ? { seite: 1 } : {}), ...(c.marke ? { marke: 1, name: c.name, pt: c.pt, farbe: c.farbe } : {}) });
/** Fähigkeit auf den Stapel legen oder, ohne Stapel, gleich ausführen. ausgeloest: Auslöser kommen gemeinsam in Zugreihenfolge (603.3b) */
export function nutze(W, pid, c, fx, o = {}, ausgeloest) {
  if (!W.stapel) return fuehre(W, pid, c, fx, o);
  const mensch = pid === W.mensch, ziele = o.ziele || (mensch ? null : plane(W, pid, c, fx, o)); if (!ziele && !mensch) { W.sag(tx('{karte}: kein gültiges Ziel.', { karte: kartenName(c, W.K) })); return false; }
  if (!o.bezahlt && !mensch) zahleWard(W, pid, ziele);
  lege(W, { art: 'faehig', pid, q: abbild(c), fx, ziele, tiefe: (W.tiefe || 0) + 1, ...(o.x ? { x: o.x } : {}), ...(o.jene ? { jene: o.jene } : {}), ...(o.zauber ? { zauber: o.zauber } : {}), ...(ausgeloest ? { ausgeloest: 1, neu: 1 } : {}) });
  return true;
}

// ---- statische Boni, Anlagen, Zustandsprüfungen ----
function trifft(S, K, wenn) {
  if (!wenn) return true;
  if (wenn.kontrolliert) return S.bf.some(c => wenn.kontrolliert === 'token' ? c.marke : new RegExp(`\\b${wenn.kontrolliert}\\b`).test(typZeile(c, K)));
  if (wenn.mindestens !== undefined) return S.bf.filter(c => ist(c, K, wenn.von)).length >= wenn.mindestens;
  return true;
}
/** trifft die Bedingung einer Wirkung zu („If you control a Rabbit, …“)? */
export const gilt = (W, pid, f) => !f.wenn || (trifft(W.alle[pid], W.K, f.wenn) && !(f.wenn.gesamtStaerke && kreaturenVon(W, [pid]).reduce((a, x) => a + x.w.st, 0) < f.wenn.gesamtStaerke));
const zaehle = (S, K, je, selbst) => S.bf.filter(c => (!je.andere || c !== selbst) && new RegExp(`\\b${je.typ}\\b`).test(typZeile(c, K))).length;
export function berechne(W) {
  const { K } = W, alle = Object.entries(W.alle).flatMap(([pid, S]) => S.bf.map(c => ({ pid, S, c, f: faehigkeiten(c, K) })));
  for (const x of alle) delete x.c.eff;
  const kreatur = alle.filter(x => C.werte(x.c, K));
  const gib = (x, s, extra) => { const e = x.c.eff ||= { st: 0, wd: 0, kw: [] }; e.st += s.st || 0; e.wd += s.wd || 0; e.kw.push(...(s.kw || [])); Object.assign(e, extra); };
  for (const q of alle) for (const s of q.f?.statisch || []) {
    if (s.t === 'selbst' || s.t === 'gleich') {
      if (!trifft(q.S, K, s.wenn) || !kreatur.some(x => x.c === q.c)) continue;
      const n = s.je ? zaehle(q.S, K, s.je, q.c) : 1;
      if (s.t === 'gleich') gib(q, {}, { basis: n }); else gib(q, { st: s.st * n, wd: s.wd * n, kw: s.kw });
    } else if (s.t === 'bonus') {
      if (!trifft(q.S, K, s.wenn)) continue;
      for (const x of kreatur) if ((s.wen === 'eigen') === (x.pid === q.pid) && !(s.andere && x.c === q.c) && (!s.marke || x.c.marke) && (!s.typ || new RegExp(`\\b${s.typ}\\b`).test(typZeile(x.c, K)))) gib(x, s);
    } else if (s.t === 'anlage' && q.c.an) {
      const x = kreatur.find(x => x.c.u === q.c.an); if (x) gib(x, s, { ...(s.nichtAn ? { nichtAn: true } : {}), ...(s.nichtBlock ? { nichtBlock: true } : {}), ...(s.schlaeft ? { schlaeft: true } : {}) });
    }
  }
}
/** Werte neu berechnen, tote Kreaturen und abgefallene Auren wegräumen */
export function aktualisiere(W) {
  for (let runde = 0; runde < 20; runde++) {
    berechne(W);
    const weg = [];
    for (const [pid, S] of Object.entries(W.alle)) for (const c of S.bf) {
      const w = C.werte(c, W.K), f = faehigkeiten(c, W.K);
      if (w) {
        const schaden = c.dmg > 0 && (c.dmg >= w.wd || c.tot) && !w.unzerstoer;
        const nullWd = w.wd <= 0 && (c.marke || (f && (!f.offen.length || c.m?.minus || c.bis?.wd < 0) && (/^\d+\/\d+$/.test(W.K.get(c.id)?.pt || '') || f.statisch.some(s => s.t === 'gleich'))));
        if (schaden || nullWd) weg.push({ pid, S, c, zerstoert: !nullWd });
      }
      if (c.an && !finde(W, c.an)?.c) { if (ist(c, W.K, 'aura')) weg.push({ pid, S, c }); else delete c.an; }
      else if (c.an && !C.werte(finde(W, c.an).c, W.K)) { if (ist(c, W.K, 'aura')) weg.push({ pid, S, c }); else delete c.an; }
    }
    if (!weg.length) return;
    const z = zeugen(W); for (const x of weg) if (x.S.bf.includes(x.c)) stirbt(W, x.S, x.c, x.zerstoert, true, z);
  }
}
/** Karte verlässt das Spielfeld in eine Zone; Kommandeure in die Kommandozone, fremde Karten zum Besitzer */
export function entferne(W, S, c, zone) {
  const r = T.bewege(S, c.u, c.chef && zone !== 'hand' ? 'cz' : zone);
  if (r?.fremd) W.alle[r.fremd]?.[c.chef && zone !== 'hand' ? 'cz' : zone].push(r.karte);
  return r;
}
/** wer einen Tod miterlebt: alle bleibenden Karten, auch gleichzeitig sterbende (603.10a) */
const zeugen = W => Object.entries(W.alle).flatMap(([pid, S]) => S.bf.map(c => ({ pid, c })));
/** Auslöser, wenn eine Kreatur gestorben ist */
export function gestorben(W, pid, c, z = [...zeugen(W), { pid, c }]) {
  ausloese(W, pid, c, 'tod');
  for (const q of z) ausloese(W, q.pid, q.c, 'andererTod', { jene: c.u, fremd: q.pid !== pid, selbst: q.c === c });
}
/** Kreatur stirbt (oder wird zerstört). Rückgabe false, wenn sie regeneriert wurde */
export function stirbt(W, S, c, zerstoert = true, melden = true, z = zeugen(W)) {
  const f = faehigkeiten(c, W.K), pid = Object.keys(W.alle).find(p => W.alle[p] === S), nm = kartenName(c, W.K);
  if (zerstoert && c.schild) { c.schild--; delete c.dmg; delete c.tot; c.tap = 1; W.sag(tx('{name} regeneriert {karte}.', { name: W.name(pid), karte: nm })); return false; }   // 701.15: der Mensch hat vorher aktiviert
  if (zerstoert && S.stufe) {
    const a = f?.aktiv.find(a => a.fx.some(x => x.t === 'regenerieren'));
    if (a && C.werte(c, W.K)?.wd > 0 && C.zahle(S, W.K, a.mana)) { delete c.dmg; delete c.tot; c.tap = 1; c.regeneriert = 1; W.sag(tx('{name} regeneriert {karte}.', { name: W.name(pid), karte: nm })); return false; }
  }
  const verletzt = c.verletzt || [], kreatur = !!C.werte(c, W.K);
  entferne(W, S, c, 'gy');
  if (melden) W.sag(kreatur ? tx('{karte} stirbt.', { karte: nm }) : tx('{karte} kommt auf den Friedhof.', { karte: nm }));
  if (kreatur) gestorben(W, pid, c, z);
  for (const u of verletzt) { const q = finde(W, u); if (q) ausloese(W, q.pid, q.c, 'opferTod'); }
  return true;
}

// ---- Ziele ----
export function erlaubt(W, pid, z, x, quelle, ungezielt) {
  const { c, w } = x, fremd = x.pid !== pid;
  if (z.seite && (z.seite === 'fremd') !== fremd) return false;
  if (z.andere && quelle && c.u === quelle.u) return false;
  if (z.art !== 'alles' && !ist(c, W.K, z.art)) return false;
  if (z.art === 'alles' && !w && !ist(c, W.K, 'planeswalker')) return false;
  const kw = w?.kw || new Set(faehigkeiten(c, W.K)?.kw);
  if (!ungezielt && (kw.has('shroud') || (fremd && kw.has('hexproof')))) return false;
  const farbe = quelle && W.K.get(quelle.id)?.farben; if (!ungezielt && w?.schutz.some(s => farbe?.includes(s))) return false;
  if (z.flug !== undefined && !!w?.flug !== z.flug) return false;
  if (z.lage === 'getappt' && !c.tap) return false;
  if (z.lage === 'an' && !c.greift) return false;
  if (z.lage === 'block' && !c.blockt) return false;
  if (z.lage === 'kampf' && !c.greift && !c.blockt) return false;
  if (z.bed) {
    const { was, n, min } = z.bed, ok = v => min ? v >= n : v <= n;
    if (was === 'mw') return ok(W.K.get(c.id)?.mw || 0);
    if (!w) return false;
    return was === 'stwd' ? ok(w.st) || ok(w.wd) : ok(w[was]);
  }
  return true;
}
/** alle erlaubten Kreaturen oder bleibenden Karten */
export const kandidaten = (W, pid, z, quelle) => Object.entries(W.alle).flatMap(([p, S]) => C.verloren(S) ? [] : S.bf.map(c => ({ pid: p, S, c, w: C.werte(c, W.K) }))).filter(x => erlaubt(W, pid, z, x, quelle));
const wertVon = (W, x) => x.w ? gewicht(x.w) : (W.K.get(x.c.id)?.mw || 0) + 1;
const wardKosten = (W, pid, x) => x.pid === pid ? '' : faehigkeiten(x.c, W.K)?.ward || '';
/** Schutzkosten (Ward) bezahlen können: nur Manakosten, sonst wird das Ziel gemieden */
const wardGeht = (W, pid, x) => { const k = wardKosten(W, pid, x); return !k || !!C.bezahle(k, 0, C.quellen(W.alle[pid], W.K)); };
export const darfZiel = (W, pid, z, quelle) => kandidaten(W, pid, z, quelle).filter(x => wardGeht(W, pid, x));
const restWd = x => x.w ? x.w.wd - (x.c.dmg || 0) : 99;
const spielerZiel = (W, pid, n, stufe) => {
  const g = gegner(W, pid); if (!g.length) return null;
  if (stufe === 1) return { spieler: g[W.zufall(g.length)] };
  const toedlich = g.find(p => W.alle[p].leben <= n);
  return { spieler: toedlich || [...g].sort((a, b) => W.alle[a].leben - W.alle[b].leben)[0] };
};
const zahlVon = (W, pid, n, o) => n === 'x' ? o.x || 0 : n;
const istSchlecht = f => ['weg', 'tappen', 'schaden', 'tappeVerzaubert'].includes(f.t) || (f.t === 'pump' && (f.st < 0 || f.wd < 0));

/**
 * Ziele für eine Wirkungsliste wählen: je Wirkung eine Liste von {pid, u} oder {spieler}.
 * null, wenn einer Wirkung mit Pflichtziel das Ziel fehlt.
 */
export function plane(W, pid, quelle, fx, o = {}) {
  const S = W.alle[pid], stufe = S.stufe || 2, ziele = [], wahl = l => l[W.zufall(l.length)], nur = x => ({ pid: x.pid, u: x.c.u });
  for (const [i, f] of fx.entries()) {
    if (f.t === 'biss') {
      const davor = fx.slice(0, i).find(p => p.t === 'pump' && p.ziel?.seite === 'eigen');
      const meine = darfZiel(W, pid, f.von || davor.ziel, quelle).filter(x => x.w), fremde = darfZiel(W, pid, f.ziel, quelle).filter(x => x.w && x.pid !== pid);
      const paare = meine.flatMap(a => fremde.map(b => {
        const st = a.w.st + (davor && typeof davor.st === 'number' ? davor.st : 0), tot = !b.w.unzerstoer && st > 0 && (a.w.todes || st >= restWd(b));
        const ich = f.kampf && !a.w.unzerstoer && (b.w.todes || b.w.st >= restWd(a));
        return { a, b, g: (tot ? wertVon(W, b) + 5 : st / 2) - (ich ? wertVon(W, a) : 0) + a.w.st / 10, tot };
      }));
      const p = stufe === 1 && paare.length ? wahl(paare) : paare.sort((x, y) => y.g - x.g)[0];
      if (!p) return null;
      if (davor) ziele[fx.indexOf(davor)] = [nur(p.a)];
      ziele[i] = [nur(p.a), nur(p.b)]; ziele.toetet = p.tot;
      continue;
    }
    if (ziele[i]) continue;
    if (!f.ziel) {
      if (f.an === 'einer') { const g = gegner(W, pid); if (!g.length) return null; ziele[i] = [{ spieler: g.sort((a, b) => W.alle[a].leben - W.alle[b].leben)[0] }]; }
      else ziele[i] = [];
      continue;
    }
    const z = f.ziel;
    if (z.art === 'spieler') { const s = spielerZiel(W, pid, zahlVon(W, pid, f.n, o), stufe); if (!s) return null; ziele[i] = [s]; continue; }
    let l = darfZiel(W, pid, z, quelle);
    const schlecht = istSchlecht(f);
    l = l.filter(x => schlecht ? x.pid !== pid : x.pid === pid);
    if (f.t === 'tappen') l = l.filter(x => !x.c.tap);
    if (f.t === 'enttappen') l = l.filter(x => x.c.tap);
    l.sort((a, b) => wertVon(W, b) - wertVon(W, a));
    if (f.t === 'schaden') {
      const n = zahlVon(W, pid, f.n, o), toetbar = l.filter(x => restWd(x) <= n && !x.w?.unzerstoer);
      const sp = z.art === 'alles' ? spielerZiel(W, pid, n, stufe) : null;
      if (stufe === 1) { const alle = [...l.map(nur), ...(sp ? [sp] : [])]; if (!alle.length) return null; ziele[i] = [wahl(alle)]; }
      else if (sp && W.alle[sp.spieler].leben <= n) ziele[i] = [sp];
      else if (toetbar.length) ziele[i] = [nur(toetbar[0])];
      else if (sp) ziele[i] = [sp];
      else if (l.length && !f.pflichtTod) ziele[i] = [nur(l[0])];
      else return null;
      continue;
    }
    const n = z.anzahl || 1;
    if (stufe === 1 && l.length) l = T.mische([...l]);
    if (!l.length) { if (z.bis) { ziele[i] = []; continue; } return null; }
    ziele[i] = l.slice(0, n).map(nur);
  }
  return ziele;
}
/**
 * Was der Mensch beim Wirken oder Aktivieren wählt (601.2c, 603.3d): Liste von { i: Wirkung, p: Stelle, liste, min, max }.
 * liste: {pid, u}, {spieler} oder {pid, u, gy} (Karte im Friedhof)
 */
export function fragen(W, pid, quelle, fx) {
  const l = [], nur = x => ({ pid: x.pid, u: x.c.u }), spieler = z => Object.keys(W.alle).filter(p => !C.verloren(W.alle[p]) && (!z || z.seite !== 'fremd' || p !== pid)).map(p => ({ spieler: p })), feld = z => kandidaten(W, pid, z, quelle).map(nur);
  for (const [i, f] of fx.entries()) {
    if (f.t === 'biss') { if (!vorher(fx, i)) l.push({ i, p: 0, liste: feld(f.von), min: 1, max: 1 }); l.push({ i, p: 1, liste: feld(f.ziel), min: 1, max: 1 }); }
    else if (f.t === 'zurueck') l.push({ i, p: 0, liste: W.alle[pid].gy.filter(c => imFriedhof(c, f, W.K)).map(c => ({ pid, u: c.u, gy: 1 })), min: f.bis ? 0 : 1, max: 1 });
    else if (f.ziel) l.push({ i, p: 0, liste: f.ziel.art === 'spieler' ? spieler(f.ziel) : [...feld(f.ziel), ...(f.ziel.art === 'alles' ? spieler() : [])], min: f.ziel.bis ? 0 : 1, max: f.ziel.anzahl || 1 });
    else if (f.an === 'einer' || f.wahlSpieler) l.push({ i, p: 0, liste: spieler(f.nurGegner ? { seite: 'fremd' } : null), min: 1, max: 1 });
  }
  return l;
}
/** Antworten auf fragen() zu Zielen je Wirkung zusammensetzen */
export function zieleAus(fx, antworten) {
  const ziele = fx.map(() => []); for (const a of antworten) ziele[a.i].push(...a.wahl);
  fx.forEach((f, i) => { const v = f.t === 'biss' && vorher(fx, i); if (v) ziele[i].unshift(ziele[fx.indexOf(v)][0]); });
  return ziele;
}
const vorher = (fx, i) => fx[i].von ? null : fx.slice(0, i).find(p => p.t === 'pump' && p.ziel?.seite === 'eigen');
const imFriedhof = (c, f, K) => f.art === 'card' || (f.art === 'permanent' ? !/Instant|Sorcery/.test(K.get(c.id)?.typ || '') : f.art.split(' or ').some(a => typZeile(c, K).includes(a)));
/** ein gewähltes Ziel noch erlaubt? {spieler}, {gy: Karte}, {pid, S, c, w} oder null */
function pruefeZiel(W, pid, quelle, f, z, stelle, fx, i) {
  if (!z) return null; if (z.spieler) return C.verloren(W.alle[z.spieler]) ? null : z;
  if (z.gy) { const c = W.alle[z.pid].gy.find(c => c.u === z.u); return c ? { gy: c } : null; }
  const x = finde(W, z.u); if (!x) return null; x.w = C.werte(x.c, W.K);
  return erlaubt(W, pid, (f.t === 'biss' ? stelle ? f.ziel : f.von || vorher(fx, i)?.ziel : f.ziel) || { art: 'permanent' }, x, quelle) ? x : null;
}
/** 608.2b: sind alle Ziele ungültig, passiert gar nichts */
export const hatZiel = (W, pid, quelle, fx, ziele) => !ziele.flat().length || fx.some((f, i) => (ziele[i] || []).some((z, j) => pruefeZiel(W, pid, quelle, f, z, j, fx, i)));
/** Schutzkosten (Ward) aller gewählten Ziele zusammen */
export const wardSumme = (W, pid, ziele) => [...new Set(ziele.flat().map(z => z?.u && !z.gy ? z.u : ''))].map(u => u && finde(W, u)).filter(Boolean).map(x => wardKosten(W, pid, x)).join('');
/** Ward für die gewählten Ziele bezahlen */
export function zahleWard(W, pid, ziele) {
  for (const z of ziele.flat()) if (z?.u) { const x = finde(W, z.u), k = x && wardKosten(W, pid, x); if (k) C.zahle(W.alle[pid], W.K, k); }
}

// ---- Wirkungen ausführen ----
/** Text für die Ziele, zum Beispiel „Serra Angel“ oder „dich“ */
export const zielText = (W, ziele) => [...new Set(ziele.flat().filter(Boolean).map(z => z.spieler ? W.wen(z.spieler) : finde(W, z.u) ? kartenName(finde(W, z.u).c, W.K) : ''))].filter(Boolean).join(', ');
function ziehe(W, pid, n) { const S = W.alle[pid]; if (T.zieh(S, n) < n) S.leer = 1; }
function schadenAn(W, quelle, pid, x, n) {
  if (x.w?.schutz.some(s => W.K.get(quelle.id)?.farben?.includes(s)) || n <= 0) return;
  if (x.c.pw) x.c.m.treue = Math.max(0, (x.c.m.treue || 0) - n); if (!x.w && x.c.pw) return;
  x.c.dmg = (x.c.dmg || 0) + n;
  const q = finde(W, quelle.u), w = q && C.werte(q.c, W.K);
  if (w?.todes) x.c.tot = 1;
  if (w?.lebens) W.alle[pid].leben += n;
  if (faehigkeiten(quelle, W.K)?.ausloeser.some(a => a.t === 'opferTod')) (x.c.verletzt ||= []).push(quelle.u);
}
/** o: { ziele, x, jene, zauber, nur: nur diese Wirkung, wahl: Entscheidung des Menschen dazu } */
export function fuehre(W, pid, quelle, fx, o = {}) {
  const S = W.alle[pid], K = W.K, nm = kartenName(quelle, K), wer = p => W.name(p);
  const ziele = o.ziele || plane(W, pid, quelle, fx, o);
  if (!ziele) { W.sag(tx('{karte}: kein gültiges Ziel.', { karte: nm })); return false; }
  if (!o.bezahlt) zahleWard(W, pid, ziele);
  const leute = an => an === 'gegner' ? gegner(W, pid) : an === 'jeder' ? Object.keys(W.alle) : an === 'ich' ? [pid] : [];
  let gefruchtet = false, verpufft = false;
  if (o.nur === undefined && !hatZiel(W, pid, quelle, fx, ziele)) { W.sag(tx('{karte}: das Ziel ist nicht mehr gültig.', { karte: nm })); return false; }
  for (const [i, f] of fx.entries()) {
    if (o.nur !== undefined && o.nur !== i) continue;
    if (!gilt(W, pid, f)) continue;
    const ziel = (ziele[i] || []).map((z, j) => pruefeZiel(W, pid, quelle, f, z, j, fx, i));
    // verschwundenes oder ungültig gewordenes Ziel
    if ((ziele[i] || []).length && ziel.every(x => !x)) { W.sag(tx('{karte}: das Ziel ist nicht mehr gültig.', { karte: nm })); verpufft = true; continue; }
    const da = ziel.filter(Boolean), n = zahlVon(W, pid, f.n, o);
    gefruchtet = true;
    if (f.t === 'schaden') {
      const kreaturen = f.an === 'kreaturen' ? kreaturenVon(W, Object.keys(W.alle)).filter(x => f.flug === undefined || x.w.flug === f.flug) : da.filter(x => x.c);
      const spieler = [...leute(f.an), ...(f.spieler ? Object.keys(W.alle) : []), ...da.filter(x => x.spieler).map(x => x.spieler)];
      for (const p of spieler) { W.alle[p].leben -= n; W.sag(tx('{karte}: {n} Schaden an {wer}.', { karte: nm, n, wer: W.wen(p) })); }
      for (const x of kreaturen) { schadenAn(W, quelle, pid, x, n); W.sag(tx('{karte}: {n} Schaden an {wer}.', { karte: nm, n, wer: kartenName(x.c, K) })); }
    } else if (f.t === 'weg' || f.t === 'alle') {
      const l = f.t === 'weg' ? da : Object.entries(W.alle).flatMap(([p, Z]) => Z.bf.map(c => ({ pid: p, S: Z, c, w: C.werte(c, K) }))).filter(x => erlaubt(W, pid, f, x, null, true));
      const z = zeugen(W); for (const x of l) {
        if (!x.S.bf.includes(x.c)) continue;
        const ziel2 = kartenName(x.c, K);
        if (f.wie === 'gy') { if (x.w?.unzerstoer) continue; W.sag(tx('{karte} zerstört {ziel}.', { karte: nm, ziel: ziel2 })); stirbt(W, x.S, x.c, true, false, z); }
        else { entferne(W, x.S, x.c, f.wie); W.sag(f.wie === 'ex' ? tx('{karte} schickt {ziel} ins Exil.', { karte: nm, ziel: ziel2 }) : tx('{karte} schickt {ziel} zurück auf die Hand.', { karte: nm, ziel: ziel2 })); }
      }
    } else if (f.t === 'biss') {
      const [a, b] = ziel; if (!a || !b) continue;
      const st = a.w.st; schadenAn(W, a.c, a.pid, b, st);
      if (f.kampf) schadenAn(W, b.c, b.pid, a, b.w.st);
      W.sag(tx('{karte}: {a} fügt {b} {n} Schaden zu.', { karte: nm, a: kartenName(a.c, K), b: kartenName(b.c, K), n: st }));
    } else if (f.t === 'zieh') { for (const p of da[0] ? [da[0].spieler] : leute(f.an || 'ich')) { ziehe(W, p, n); W.sag(tx('{karte}: {wer} – {n} Karte(n) gezogen.', { karte: nm, wer: wer(p), n })); } }
    else if (f.t === 'abwurf') {
      for (const p of [...leute(f.an), ...da.map(x => x.spieler)].filter(Boolean)) {
        const Z = W.alle[p];
        if (p === W.mensch && W.stapel) {   // der Mensch wählt selbst; nicht seine eigene Wirkung: gleich danach fragen
          if (!o.wahl && o.nur === undefined) { W.sag(tx('{karte}: {wer} – {n} Karte(n) abzuwerfen.', { karte: nm, wer: wer(p), n })); lege(W, { art: 'faehig', pid: p, q: abbild(quelle), fx: [{ t: 'abwurf', n, an: 'ich' }], ziele: [[]] }); continue; }
          const us = o.wahl || Z.hand.slice(0, n).map(c => c.u); us.forEach(u => T.bewege(Z, u, 'gy')); W.sag(tx('{karte}: {wer} – {n} Karte(n) abgeworfen.', { karte: nm, wer: wer(p), n: us.length })); continue;
        }
        if (!Z.stufe) { W.sag(tx('{karte}: {wer} – bitte {n} Karte(n) von Hand abwerfen.', { karte: nm, wer: wer(p), n })); continue; }
        for (let j = 0; j < n && Z.hand.length; j++) T.bewege(Z, [...Z.hand].sort((a, b) => (K.get(b.id)?.mw || 0) - (K.get(a.id)?.mw || 0))[C.ueberLand(Z, K) ? Z.hand.length - 1 : 0].u, 'gy');
        W.sag(tx('{karte}: {wer} – {n} Karte(n) abgeworfen.', { karte: nm, wer: wer(p), n }));
      }
    } else if (f.t === 'muehle') { for (const p of [...leute(f.an), ...da.map(x => x.spieler)].filter(Boolean)) { T.muehle(W.alle[p], n); W.sag(tx('{karte}: {wer} – {n} Karte(n) von der Bibliothek auf den Friedhof.', { karte: nm, wer: wer(p), n })); } }
    else if (f.t === 'leben') { for (const p of [...leute(f.an), ...da.map(x => x.spieler)].filter(Boolean)) { W.alle[p].leben += f.minus ? -n : n; W.sag(tx('{karte}: {wer} – {n} Leben.', { karte: nm, wer: wer(p), n: W.alle[p].leben })); } }
    else if (f.t === 'stein') {
      W.sag(tx('{karte} erzeugt {n}× {name}.', { karte: nm, n, name: `${f.name} ${f.pt}` }));
      const neu = Array.from({ length: Math.min(n, 30, Math.max(0, 300 - S.bf.length)) }, () => { const t = T.spielstein(S, { name: f.name, pt: f.pt, farbe: f.farbe }); t.kw = f.kw; t.neu = 1; if (f.getappt) t.tap = 1; return t; });
      for (const t of neu) eintritt(W, pid, t);
    } else if (f.t === 'marken') {
      let l = da.filter(x => x.c);
      if (f.selbst) l = [finde(W, quelle.u)];
      if (f.jene) l = [finde(W, o.jene)];
      if (f.alle) l = kreaturenVon(W, [pid]).filter(x => (!f.andere || x.c.u !== quelle.u) && (!f.nur || x.c.marke || ist(x.c, K, f.nur.typ)));
      for (const x of l.filter(Boolean)) { T.marke(x.S, x.c.u, 'plus', n); W.sag(tx('{karte}: {n} +1/+1-Marke(n) auf {ziel}.', { karte: nm, n, ziel: kartenName(x.c, K) })); }
    } else if (f.t === 'verdoppeln') { const x = finde(W, o.jene); if (x?.c.m.plus) { T.marke(x.S, x.c.u, 'plus', x.c.m.plus); W.sag(tx('{karte}: Marken auf {ziel} verdoppelt.', { karte: nm, ziel: kartenName(x.c, K) })); } }
    else if (f.t === 'pump') {
      let l = da.filter(x => x.c);
      if (f.selbst) l = [finde(W, quelle.u)];
      if (f.jene) l = [finde(W, o.jene)];
      if (f.alle) l = kreaturenVon(W, f.alle === 'eigen' ? [pid] : f.alle === 'fremd' ? gegner(W, pid) : Object.keys(W.alle)).filter(x => !f.andere || x.c.u !== quelle.u);
      const x = kreaturenVon(W, [pid]).length, v = s => s === 'x' ? x : s === '-x' ? -x : s;
      l = l.filter(Boolean); if (!l.length) continue;
      for (const y of l) { const b = y.c.bis ||= { st: 0, wd: 0, kw: [] }; b.st += v(f.st); b.wd += v(f.wd); b.kw.push(...f.kw); }
      const was = [...(f.st || f.wd ? [`${v(f.st) >= 0 ? '+' : ''}${v(f.st)}/${v(f.wd) >= 0 ? '+' : ''}${v(f.wd)}`] : []), ...f.kw.map(k => KW[k] || k)].join(', ');
      W.sag(tx('{karte}: {ziel} bekommt {was} bis zum Zugende.', { karte: nm, ziel: l.map(y => kartenName(y.c, K)).join(', '), was }));
    } else if (f.t === 'tappen' || f.t === 'enttappen') { for (const x of da) { x.c.tap = f.t === 'tappen' ? 1 : 0; W.sag(f.t === 'tappen' ? tx('{karte} tappt {ziel}.', { karte: nm, ziel: kartenName(x.c, K) }) : tx('{karte} enttappt {ziel}.', { karte: nm, ziel: kartenName(x.c, K) })); } }
    else if (f.t === 'tappeVerzaubert') { const x = finde(W, finde(W, quelle.u)?.c.an); if (x) { x.c.tap = 1; W.sag(tx('{karte} tappt {ziel}.', { karte: nm, ziel: kartenName(x.c, K) })); } }
    else if (f.t === 'zurueck') {
      const c = pid === W.mensch ? da[0]?.gy : [...S.gy].filter(c => imFriedhof(c, f, K)).sort((a, b) => (K.get(b.id)?.mw || 0) - (K.get(a.id)?.mw || 0))[0];
      if (c) { T.bewege(S, c.u, 'hand'); W.sag(tx('{karte}: {ziel} kommt aus dem Friedhof auf die Hand.', { karte: nm, ziel: kartenName(c, K) })); }
    } else if (f.t === 'scry') {
      const laender = S.bf.filter(c => ist(c, K, 'land')).length, oben = S.lib.splice(0, Math.min(n, S.lib.length));
      const unten = o.wahl ? oben.filter(c => o.wahl.unten.includes(c.u)) : oben.filter(c => ist(c, K, 'land') ? laender >= 5 : laender < 3 && (K.get(c.id)?.mw || 0) > 4);
      const bleibt = oben.filter(c => !unten.includes(c)); if (o.wahl) bleibt.sort((a, b) => o.wahl.oben.indexOf(a.u) - o.wahl.oben.indexOf(b.u));
      S.lib.unshift(...bleibt); S[f.gy ? 'gy' : 'lib'].push(...unten);
      if (oben.length) W.sag(tx('{karte}: {wer} – {n} Karte(n) von oben angesehen, {m} davon weggelegt.', { karte: nm, wer: wer(pid), n: oben.length, m: unten.length }));
    } else if (f.t === 'landsuche' || f.t === 'landfund') {
      const j = S.lib.findIndex(c => ist(c, K, f.t === 'landsuche' ? 'basic' : 'land') && (f.t !== 'landsuche' || o.wahl === undefined || c.u === o.wahl));
      if (j < 0) { if (f.t === 'landsuche') T.mische(S.lib); continue; }
      const vorher = f.t === 'landfund' ? S.lib.splice(0, j) : [], [c] = S.lib.splice(f.t === 'landfund' ? 0 : j, 1);
      if (f.nach === 'hand') S.hand.push(c); else { const land = { ...c, tap: f.getappt || f.t === 'landfund' ? 1 : 0, m: {} }; S.bf.push(land); eintritt(W, pid, land); }
      if (f.t === 'landfund') S.lib.push(...T.mische(vorher)); else T.mische(S.lib);
      W.sag(tx('{karte}: {wer} – ein Land aus der Bibliothek geholt.', { karte: nm, wer: wer(pid) }));
    } else if (f.t === 'obersteLand') {
      const c = S.lib.shift(); if (!c) continue;
      if (ist(c, K, 'land') && o.wahl !== false) { const land = { ...c, tap: 1, m: {} }; S.bf.push(land); W.sag(tx('{karte}: {wer} – ein Land kommt getappt ins Spiel.', { karte: nm, wer: wer(pid) })); eintritt(W, pid, land); }
      else { S.hand.push(c); W.sag(tx('{karte}: {wer} – {n} Karte(n) gezogen.', { karte: nm, wer: wer(pid), n: 1 })); }
    } else if (f.t === 'impuls') {
      const c = S.lib.shift(); if (!c) continue;
      c.impuls = (S.runde || 0) + 1; S.ex.push(c);
      W.sag(tx('{karte}: {wer} – {ziel} liegt im Exil und darf bis zum Ende des nächsten Zuges gespielt werden.', { karte: nm, wer: wer(pid), ziel: kartenName(c, K) }));
    } else if (f.t === 'anlegen') { const a = finde(W, quelle.u)?.c, x = da[0]; if (a && x) { a.an = x.c.u; W.sag(tx('{karte} liegt jetzt an {ziel}.', { karte: nm, ziel: kartenName(x.c, K) })); } }
    else if (f.t === 'nachwuchs') { const s = T.spielstein(S, { id: quelle.id, pt: f.voll ? '' : '1/1' }); s.neu = 1; W.sag(tx('{karte} erzeugt {n}× {name}.', { karte: nm, n: 1, name: f.voll ? nm : `${nm} 1/1` })); eintritt(W, pid, s); }
    else if (f.t === 'regenerieren') { const x = pid === W.mensch && finde(W, quelle.u); if (x) x.c.schild = (x.c.schild || 0) + 1; }   // beim Computer erst beim Zerstören
    else if (f.t === 'kopiere' && o.zauber && W.stapel) kopiere(W, pid, o.zauber);
  }
  return gefruchtet || !verpufft;
}

/** Kopie eines gewirkten Zaubers (707.10); eine bleibende Karte wird zum Spielstein */
function kopiere(W, pid, z) {
  const k = W.K.get(z.id), c = { u: z.u, id: z.id, own: pid, ...(z.seite ? { seite: 1 } : {}) }, f = faehigkeiten(c, W.K), nm = kartenName(c, W.K);
  if (!/\b(Instant|Sorcery)\b/.test(vorn(z.seite ? Z.seite(k, 1)?.typ : k?.typ))) { W.sag(tx('{karte} wird kopiert.', { karte: nm })); return nutze(W, pid, c, [{ t: 'nachwuchs', voll: 1 }], { ziele: [[]] }); }
  if (!f.spruch.length || f.spruch.some(e => e.t === 'gegen')) return pid === W.mensch ? lege(W, { art: 'hand', pid, q: c, text: tx('Kopie von {karte}', { karte: nm }) }) : null;
  W.sag(tx('{karte} wird kopiert.', { karte: nm })); nutze(W, pid, c, f.spruch, { x: z.x });
}

// ---- Auslöser ----
// Auslöser, die texte.js nicht versteht: zum passenden Zeitpunkt erinnert die App daran
const ERINNERN = { tod: /^When(ever)? (?!a |an |another |one or more ).*\bdies\b/, andererTod: /\b(creatures?|permanents?)\b.*\b(dies?)\b/, land: /\blands?\b.*\benters?\b/, anderer: /^Whenever .*\b(another|creatures?)\b.*\benters?\b/, angriff: /\battacks\b/, zauber: /^Whenever you cast /, versorgung: /^At the beginning of (your|each) upkeep/, endsegment: /^At the beginning of (your|each|the) end step/, schaden: /^Whenever .*\bdeals? .*damage to /, block: /\bblocks\b/, geblockt: /\bbecomes blocked\b/, opfer: /\bsacrifice\b/ };
function erinnere(W, pid, c, zeit, o) {
  for (const t of faehigkeiten(c, W.K)?.offen || []) {
    if (!/^(When|Whenever|At) /.test(t) || !ERINNERN[zeit]?.test(t.split(', ')[0])) continue;
    if (zeit === 'andererTod' && ((o.selbst && /\banother\b/.test(t) && !/ or another\b/.test(t)) || (o.fremd && /you control/.test(t.split(', ')[0])) || (!/\b(a|an|another|more)\b/.test(t.split(', ')[0])))) continue;
    if (zeit === 'zauber' && ((/noncreature/.test(t) && /Creature/.test(o.k?.typ)) || (/^Whenever you cast (an? )?(instant|sorcery)/.test(t) && !/Instant|Sorcery/.test(o.k?.typ)) || (/^Whenever you cast a creature/.test(t) && !/Creature/.test(o.k?.typ)))) continue;
    lege(W, { art: 'hand', pid, q: abbild(c), text: t, neu: 1 });
  }
}
const passtZauber = (art, k) => { const t = vorn(k?.typ); return !art || (art === 'noncreature' ? !/Creature/.test(t) : art.split(' or ').some(a => new RegExp(a, 'i').test(t))); };
/** Fähigkeiten einer Karte zu einem Zeitpunkt auslösen. o: { jene, k: gewirkte Karte, zauber: {u, id, x, seite}, erster: [Arten] } */
export function ausloese(W, pid, c, zeit, o = {}) {
  if (!selbst(W, pid)) return;
  const S = W.alle[pid]; if (pid === W.mensch) erinnere(W, pid, c, zeit, o);
  for (const a of faehigkeiten(c, W.K)?.ausloeser || []) {
    if (a.t !== zeit || (a.wenn?.neuDabei && !(S.rein || []).some(u => u !== c.u)) || (zeit === 'andererTod' && ((o.fremd && a.filter.nurEigen) || (o.selbst && !a.filter.selbstAuch))) || (zeit === 'zauber' && !passtZauber(a.filter?.zauber, o.k)) || (a.wenn?.erster && !istErster(W, S, c, a.wenn.erster, o.zauber))) continue;
    if (W.tiefe > 6) return;
    W.tiefe = (W.tiefe || 0) + 1;
    // Auslöser mit Pflichtziel ohne Ziel verfallen still
    const ziele = pid === W.mensch ? null : plane(W, pid, c, a.fx, o);
    if (ziele || pid === W.mensch) nutze(W, pid, c, a.fx, { ...o, ziele }, true); else W.sag(tx('{karte}: kein gültiges Ziel.', { karte: kartenName(c, W.K) }));
    W.tiefe--;
  }
}
/** Text, den der Computer nicht ausführt */
export function meldeOffen(W, c) {
  const f = faehigkeiten(c, W.K); if (f?.offen.length) W.sag(tx('Nicht ausgeführt bei {karte}: „{text}“ – bitte von Hand.', { karte: kartenName(c, W.K), text: f.offen.join(' ') }));
}
/** eine Karte oder ein Spielstein ist ins Spiel gekommen */
export function eintritt(W, pid, c) {
  const S = W.alle[pid], f = faehigkeiten(c, W.K);
  if (f?.getappt) c.tap = 1;
  if (f?.marken && !c.marke) c.m.plus = (c.m.plus || 0) + f.marken;
  (S.rein ||= []).push(c.u);
  berechne(W);
  if (!selbst(W, pid)) return;
  if (pid === W.mensch) { const t = Z.vonHand(f, W.K.get(c.id)); if (t.length) lege(W, { art: 'hand', pid, q: abbild(c), text: t.join(' '), neu: 1 }); }
  ausloese(W, pid, c, 'eintritt');
  if (ist(c, W.K, 'land')) for (const q of [...S.bf]) if (q !== c) ausloese(W, pid, q, 'land');
  const w = C.werte(c, W.K);
  if (w && pid === W.mensch) for (const q of S.bf) if (q !== c) erinnere(W, pid, q, 'anderer', {});
  if (w) for (const q of [...S.bf]) for (const a of faehigkeiten(q, W.K)?.ausloeser || []) {
    if (a.t !== 'anderer' || (q.u === c.u && !a.filter.selbstAuch) || !S.bf.includes(c)) continue;
    const jetzt = C.werte(c, W.K);
    if ((a.filter.stMax !== undefined && jetzt.st > a.filter.stMax) || (a.filter.zaeh && jetzt.wd <= jetzt.st)) continue;
    nutze(W, pid, q, a.fx, { jene: c.u }, true);
  }
}
/** erster Spontanzauber, erste Hexerei oder erster Zauber dieser Kreaturenart im Zug (ohne die Quelle selbst)? S.gewirkt: Zauber dieses Zuges */
function istErster(W, S, quelle, art, z) {
  if (!z) return false; const l = S.gewirkt || [], typen = [/\binstant\b/, /\bsorcery\b/, new RegExp(`\\b${art}\\b`)], t = x => x.typ.toLowerCase();
  const jetzt = l.at(-1); return !!jetzt && typen.some((re, i) => re.test(t(jetzt)) && !(i === 2 && jetzt.id === quelle.id) && !l.slice(0, -1).some(x => re.test(t(x)) && !(i === 2 && x.id === quelle.id)));
}
const wieOft = (c, W, kw) => [...(c.kw || []), ...(c.eff?.kw || []), ...(c.bis?.kw || []), ...(faehigkeiten(c, W.K)?.kw || [])].filter(x => x === kw).length;
/** ein Zauber wurde gewirkt: Bravour und „Whenever you cast …“. z: { u, id, x, seite } */
export function zauberGewirkt(W, pid, k, z) {
  if (/Land/.test(vorn(k.typ))) return; (W.alle[pid].gewirkt ||= []).push({ id: z?.id || k.id, typ: vorn(k.typ) });
  berechne(W);
  for (const c of [...W.alle[pid].bf]) {
    const w = C.werte(c, W.K);
    if (/Creature/.test(vorn(k.typ))) { /* Bravour nur bei Nichtkreaturzaubern */ }
    else if (w?.kw.has('prowess') && W.stapel) for (let i = 0; i < wieOft(c, W, 'prowess'); i++) nutze(W, pid, c, [{ t: 'pump', st: 1, wd: 1, kw: [], selbst: true }], { ziele: [[]] }, true);
    else if (w?.kw.has('prowess')) { const b = c.bis ||= { st: 0, wd: 0, kw: [] }; b.st++; b.wd++; }
    ausloese(W, pid, c, 'zauber', { k, zauber: z });
  }
}
/** Eintrag vom Stapel abhandeln (608). s = {pid, u, ziele, x, …} */
export function verrechne(W, s) {
  const S = W.alle[s.pid];
  if (s.art === 'faehig') {   // die Quelle darf inzwischen weg sein (113.7a)
    if (s.tiefe > 7) return;
    W.tiefe = s.tiefe; fuehre(W, s.pid, finde(W, s.q.u)?.c || s.q, s.fx, { ziele: s.ziele, x: s.x, jene: s.jene, zauber: s.zauber, bezahlt: true });
    return aktualisiere(W);
  }
  const c = S.st.find(c => c.u === s.u); if (!c) return;
  const f = faehigkeiten(c, W.K);
  if (!Z.istSpruch(Z.seite(W.K.get(c.id), c.seite || 0) || W.K.get(c.id))) {   // bleibende Karte kommt ins Spiel (608.3)
    const x = s.an && finde(W, s.an);
    if (s.an && !(x && (x.w = C.werte(x.c, W.K), erlaubt(W, s.pid, { art: 'creature', ...(f?.verzaubertEigen ? { seite: 'eigen' } : {}) }, x, c)))) { W.sag(tx('{karte}: das Ziel ist nicht mehr gültig.', { karte: kartenName(c, W.K) })); return entferne(W, S, c, 'gy'); }
    T.bewege(S, s.u, 'bf'); if (c.seite) { c.rueck = 1; delete c.seite; } delete c.mit;
    const vorbild = s.kopie && finde(W, s.kopie)?.c; if (vorbild?.id) { W.sag(tx('{karte} kommt als Kopie von {ziel} ins Spiel.', { karte: kartenName(c, W.K), ziel: kartenName(vorbild, W.K) })); c.orig = c.orig || c.id; c.id = vorbild.id; if (f.kopie?.kw.length) c.kw = f.kopie.kw; }
    c.neu = 1; if (s.pid === W.mensch) Z.kommt(c, W.K); if (s.an) c.an = s.an;
    eintritt(W, s.pid, c); if (s.pid !== W.mensch) meldeOffen(W, c);
    if (s.offspring) nutze(W, s.pid, c, [{ t: 'nachwuchs' }], { ziele: [[]] }, true);
    return aktualisiere(W);
  }
  if (f?.spruch.length) fuehre(W, s.pid, c, f.spruch, { ziele: s.ziele, x: s.x, bezahlt: true });
  ablegen(W, S, c); meldeOffen(W, c);
  aktualisiere(W);
}
/** abgehandelter Spontanzauber oder Hexerei verlässt den Stapel: Rückblende ins Exil (702.34a), Abenteuer ins Exil und von dort spielbar (715.3d) */
export function ablegen(W, S, c) {
  const abenteuer = c.seite && /Adventure/.test(W.K.get(c.id)?.typ), r = T.bewege(S, c.u, c.chef ? 'cz' : c.flash || abenteuer ? 'ex' : 'gy');
  if (abenteuer && r && !c.chef) r.karte.impuls = 1e9;
}
/** am Ende jedes Zuges: Pumps, Schaden und Merker verfallen */
export function aufraeumen(W) {
  for (const S of Object.values(W.alle)) { for (const c of S.bf) { delete c.bis; delete c.dmg; delete c.tot; delete c.verletzt; delete c.greift; delete c.blockt; delete c.regeneriert; delete c.schild; } delete S.rein; delete S.gewirkt; }
  aktualisiere(W);
}
