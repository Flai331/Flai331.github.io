// Spielregeln für den Zug des Menschen, ohne Oberfläche: wann, womit und warum (nicht). Nummern = Comprehensive Rules.
// Der Zugstand liegt in S (phase, laender, extraLand, vorrat), damit „Letzten Schritt zurück“ ihn mitnimmt.
// „lage“ = { dran: eigener Zug, stapel: es liegt noch etwas auf dem Stapel }. Ein leerer Grund heißt: erlaubt.
import * as C from './computer.js';
import * as W from './wirken.js';
import { lies, wirkungVon } from './texte.js';
import { aktivFx } from './erklaerung.js';
import { vorn } from './scryfall.js';
import { tx } from './i18n.js';

export const PHASEN = { h1: tx('Hauptphase'), kampf: tx('Kampf'), h2: tx('2. Hauptphase'), ende: tx('Ende') };
export const phase = S => S.phase || 'h1';
/** neue Phase; ungenutztes Mana verfällt (106.4) */
export function setzePhase(S, p) { freigeben(S); S.phase = p; S.vorrat = []; }
/** Quellen, deren Mana noch ganz unbenutzt ist, werden wieder ungetappt: niemand soll ein Land umsonst verlieren */
function freigeben(S) {
  for (const c of S.bf || []) { const l = (S.vorrat || []).filter(e => e.u === c.u); if (l.length && l.length === l[0].voll) c.tap = 0; }
}
/** Beginn des eigenen Zuges: Landzähler zurück, Einsatzverzögerung vorbei (302.6) */
export function neuerZug(S) { setzePhase(S, 'h1'); S.laender = 0; S.extraLand = 0; for (const c of S.bf) { delete c.neu; delete c.genutzt; } }

// ---- Karten lesen ----
/** Kartenseite i als eigene Karte: Typ, Kosten, Text und Name nur dieser Seite; null, wenn es sie nicht gibt */
export function seite(k, i = 0) {
  if (!k) return null;
  const namen = String(k.name || '').split(' // '); if (namen.length < 2) return i ? null : k;
  const typ = String(k.typ || '').split(' // ')[i], kosten = String(k.kosten || '').split(' // ')[i] || ''; if (!typ) return null;
  const text = (String(k.text || '').split('\n\n').find(t => t.startsWith(namen[i] + ': ')) || '').slice(namen[i].length + 2);
  return { ...k, name: namen[i], druck: '', typ, kosten, text };
}
export const istLand = k => /\bLand\b/.test(vorn(k?.typ));
export const istSpruch = k => /\b(Instant|Sorcery)\b/.test(vorn(k?.typ));
/** zweite Seite, die man aus der Hand spielen kann: ein Land oder ein Zauber mit eigenen Kosten */
export const andereSeite = k => { const b = seite(k, 1); return b && (istLand(b) || b.kosten) ? b : null; };
export const umwandeln = k => k ? lies(k).cycling : '';
export const rueckblende = k => k?.text?.match(/^Flashback ((?:\{[^}]+\})+)/m)?.[1] || '';
/** freiwillige Zusatzkosten */
export function zusatz(k) {
  const l = [], off = k && lies(k).offspring; if (off) l.push({ art: 'offspring', name: 'Offspring', kosten: off });
  for (const m of String(k?.text || '').matchAll(/^(Kicker|Buyback) ((?:\{[^}]+\})+)/gm)) l.push({ art: m[1].toLowerCase(), name: m[1], kosten: m[2] });
  return l;
}
export const pflichtkosten = k => k?.text?.match(/As an additional cost to cast this spell, ([^.\n]+)\./)?.[1] || '';

const KOSTENWORT = /^(\{|Sacrifice |Discard |Pay |Tap |Untap |Exile |Remove |Put |Return |Reveal |[+−–-]?[\dX]+$)/;
/** aktivierte Fähigkeiten mit ihren Kosten. sonst: Kosten, die von Hand zu zahlen sind */
export function faehigkeiten(k) {
  return String(k?.text || '').split('\n').flatMap((zeile, nr) => {
    const z = zeile.replace(/\s*\([^)]*\)/g, '').trim(), m = z.match(/^(?:[A-Z][^{:"]* — )?([^:"“]+): (.+)$/); if (!m || !KOSTENWORT.test(m[1])) return [];
    const a = { nr, text: z, wirkung: m[2], mana: '', tappen: false, enttappen: false, opfern: false, leben: 0, treue: null, sonst: [] };
    for (const t of m[1].split(', ')) {
      if (/^(\{[^}TQE]+\})+$/.test(t)) a.mana += t;
      else if (t === '{T}') a.tappen = true;
      else if (t === '{Q}') a.enttappen = true;
      else if (/^Sacrifice this \w+$/i.test(t) || t === `Sacrifice ${vorn(k.name).split(',')[0]}` || t === `Sacrifice ${vorn(k.name)}`) a.opfern = true;
      else if (/^Pay \d+ life$/.test(t)) a.leben = +t.match(/\d+/)[0];
      else if (/^[+−–-]?[\dX]+$/.test(t) && /Planeswalker/.test(k.typ)) a.treue = /X/.test(t) ? 'x' : +t.replace(/[−–]/, '-');
      else a.sonst.push(t);
    }
    a.hexerei = a.treue !== null || /Activate (?:this ability )?only as a sorcery/i.test(z);
    a.einmal = a.treue !== null || /Activate (?:this ability )?only once each turn/i.test(z);
    a.gibt = manaText(m[2]); a.verstanden = a.gibt ? null : wirkungVon(k, m[2]); a.fx = a.verstanden || (a.gibt ? null : aktivFx(k, z));   // fx: führt die App aus, notfalls nach der Erklärung des Nutzers
    return [a];
  });
}
/** Textzeilen, die die App nicht ausführt und an die sie beim Ausspielen erinnert; Fähigkeiten mit Kosten melden sich erst beim Benutzen. f = lies(k) */
export const vonHand = (f, k) => (f?.offen || []).filter(t => !faehigkeiten({ ...k, text: t }).length && !/^(Flashback|Kicker|Buyback|As an additional cost|Enchant) ?/.test(t) && !extraLand({ text: t }) && !/^You have no maximum hand size/.test(t));
/** Ausrüsten als Fähigkeit: nur eigene Kreatur, nur zum Hexerei-Zeitpunkt (702.6a) */
export const ausruesten = k => { const m = k && lies(k).equip; return m ? { nr: 'ausr', mana: m, hexerei: true, einmal: false, treue: null, sonst: [] } : null; };
/** „Add …“ -> Liste der Farben je Mana, 'frage' wenn der Spieler Art und Menge selbst angeben muss, sonst null */
function manaText(t) {
  if (!/^Add /.test(t)) return null;
  const satz = t.slice(4).split('. ')[0].replace(/\.$/, '');
  if (/^(\{[WUBRGC]\})+$/.test(satz)) return [...satz.matchAll(/\{(.)\}/g)].map(x => x[1].replace('C', ''));
  if (/^one mana of any (color|type)$/.test(satz)) return ['WUBRG'];
  if (/^\{[WUBRGC]\}(, \{[WUBRGC]\})*,? or \{[WUBRGC]\}$/.test(satz)) return [[...satz.matchAll(/\{([WUBRG])\}/g)].map(x => x[1]).join('')];
  return 'frage';
}

// ---- Mana ----
const dazu = (S, c, e) => (S.vorrat ||= []).push({ f: e.farben.join(''), u: c?.u || '', ...(e.auchFarblos ? { auch: 1 } : {}) });
/** Mana ohne Quelle auf dem Feld (Wirkungen, geopferte Schätze) */
export const gibMana = (S, farben, u = '') => farben.forEach(f => (S.vorrat ||= []).push({ f, u }));
export const gibtMana = (c, K, S) => C.manaVon(c, K, S).length > 0;
/** Quelle antippen: tappen, Mana in den Vorrat (605.3b) */
export function tappe(S, K, c) { const l = C.manaVon(c, K, S); c.tap = 1; l.forEach(e => { dazu(S, c, e); S.vorrat.at(-1).voll = l.length; }); }
/** Antippen zurücknehmen, solange das ganze Mana noch da ist */
export function zuruecktappen(S, K, c) {
  const n = C.manaVon(c, K, S).length, da = (S.vorrat || []).filter(e => e.u === c.u); if (!n || !c.tap || da.length !== n) return false;
  S.vorrat = S.vorrat.filter(e => e.u !== c.u); c.tap = 0; return true;
}
/** alles verfügbare Mana: erst der Vorrat, dann Länder, dann andere Quellen; häufige Farben zuerst, damit Auswahl bleibt */
function topf(S, K, ohne) {
  const q = C.quellen(S, K).filter(e => e.c.u !== ohne).map(e => ({ ...e, rang: istLand(K.get(e.c.id)) ? 1 : 2 })), wieOft = e => q.filter(x => x.farben.join() === e.farben.join()).length;
  return [...(S.vorrat || []).map(v => ({ v, farben: [...v.f], auchFarblos: !!v.auch, rang: 0 })), ...q].map(e => ({ e, n: e.v ? 0 : wieOft(e) })).sort((a, b) => a.e.rang - b.e.rang || a.e.farben.length - b.e.farben.length || b.n - a.n).map(x => x.e);
}
export const manaDa = (S, K, ohne) => topf(S, K, ohne).length;
export const kannZahlen = (S, K, kosten, steuer = 0, ohne) => (!kosten && steuer <= 0) || !!C.bezahle(kosten || '{0}', steuer, topf(S, K, ohne));
/** bezahlen: Vorrat und Quellen verbrauchen; was eine Quelle zu viel gibt, bleibt im Vorrat */
export function zahle(S, K, kosten, steuer = 0, ohne) {
  if (!kosten && steuer <= 0) return true;
  const alle = topf(S, K, ohne), mit = C.bezahle(kosten || '{0}', steuer, alle); if (!mit) return false;
  S.vorrat = (S.vorrat || []).filter(v => !mit.some(e => e.v === v));
  const karten = new Set(mit.filter(e => e.c).map(e => e.c));
  for (const e of alle) if (e.c && karten.has(e.c) && !mit.includes(e)) dazu(S, e.c, e);
  karten.forEach(c => { c.tap = 1; });
  return true;
}
/**
 * Gesamtkosten eines Zaubers (601.2f): {kosten, steuer}. steuer enthält Kommandeurssteuer, Ermäßigungen und X.
 * o: { x, dazu: [Zusatzkosten], statt: Alternativkosten }
 */
export function preis(S, K, c, k, o = {}) {
  const kosten = vorn(o.statt || k?.kosten || ''), xe = (kosten.match(/\{X\}/g) || []).length;
  return { kosten: kosten + (o.dazu || []).join(''), steuer: (k ? C.aufschlag(S, K, c, k) : 0) + xe * (o.x || 0) };
}
/** größtes bezahlbares X */
export function maxX(S, K, c, k, o = {}, ohne) { let x = 0; for (const n = manaDa(S, K, ohne); x < n;) { const p = preis(S, K, c, k, { ...o, x: x + 1 }); if (!kannZahlen(S, K, p.kosten, p.steuer, ohne)) break; x++; } return x; }
const WORT = { W: tx('Weiß'), U: tx('Blau'), B: tx('Schwarz'), R: tx('Rot'), G: tx('Grün') };
/** warum das Mana nicht reicht */
export function warumKeinMana(S, K, kosten, steuer = 0, ohne) {
  if (kannZahlen(S, K, kosten, steuer, ohne)) return '';
  const zeichen = [...String(kosten || '').matchAll(/\{([^}]+)\}/g)].map(m => m[1]).filter(s => s !== 'X'), da = topf(S, K, ohne);
  const n = Math.max(0, zeichen.reduce((a, s) => a + (/^\d+$/.test(s) ? +s : /^2\//.test(s) ? 2 : 1), 0) + steuer);
  if (da.length < n) return tx('Dafür brauchst du {n} Mana, du hast {m}.', { n, m: da.length });
  const farben = [...'WUBRG'].filter(f => zeichen.includes(f)).map(f => `${zeichen.filter(s => s === f).length}× ${WORT[f]}`);
  return farben.length ? tx('Dir fehlt farbiges Mana. Dafür brauchst du {farben}.', { farben: farben.join(', ') }) : tx('Dir fehlt passendes Mana.');
}

/** aus dem Exil spielbare Karten: bis zum Ende des nächsten Zuges, Abenteuer unbegrenzt */
export const ausExil = S => S.ex.filter(c => c.impuls >= (S.runde || 0));

// ---- Wann darf ich das? ----
/** Länder pro Zug: eins (305.2), dazu erkannte Karteneffekte */
export const landGrenze = (S, K) => 1 + (S.extraLand || 0) + S.bf.reduce((a, c) => { const k = !c.zu && K.get(c.id); return a + (k ? lies(k).extraLand : 0); }, 0);
/** „You may play an additional land this turn“ auf einem gewirkten Zauber */
export const extraLand = k => { const m = k?.text?.match(/You may play (?:up to )?(an|two|three) additional lands? this turn/); return m ? { an: 1, two: 2, three: 3 }[m[1]] : 0; };
/** Hexerei-Zeitpunkt (117.1a, 505.6a) */
function warumNichtHaupt(S, lage) {
  if (!lage.dran) return tx('Das geht nur in deiner eigenen Hauptphase. Jederzeit gehen nur Spontanzauber und Karten mit Aufblitzen.');
  if (!['h1', 'h2'].includes(phase(S))) return phase(S) === 'kampf' ? tx('Gerade ist Kampf. Das geht erst wieder in der Hauptphase danach.') : tx('Dein Zug ist schon in der Endphase. Das geht nur in der Hauptphase.');
  if (lage.stapel) return tx('Auf dem Stapel liegt noch ein Zauber. Erst abhandeln, dann geht es weiter.');
  return '';
}
/** Fehlt ein Ziel, das der Zauber braucht? Nur bei vollständig verstandenen Texten (601.2c) */
function warumKeinZiel(w, S, c, k, lage) {
  const f = lies(k); if (!w || f.stufe !== 'voll') return '';
  if (f.spruch.some(e => e.t === 'gegen')) return gegenziele(k, lage.zauber).length ? '' : tx('Auf dem Stapel liegt kein Zauber, den diese Karte neutralisieren kann.');
  const fehlt = z => z && !z.bis && z.art !== 'spieler' && !(z.art === 'alles') && !W.kandidaten(w, S.pid, z, c).length;
  if (f.spruch.some(e => fehlt(e.ziel) || fehlt(e.von)) || (f.verzaubert && !W.kandidaten(w, S.pid, { art: 'creature', ...(f.verzaubertEigen ? { seite: 'eigen' } : {}) }, c).length)) return tx('Es gibt gerade kein erlaubtes Ziel.');
  return '';
}
/** k: gespielte Kartenseite; lage zusätzlich: zauber (Karten der fremden Zauber auf dem Stapel), ende (Endsegment); w: Welt für die Zielprüfung */
export function warumNichtSpielen(S, K, k, lage, c, w) {
  if (!k) return '';
  if (istLand(k)) {
    if (!lage.dran || !['h1', 'h2'].includes(phase(S))) return tx('Länder kannst du nur in deiner eigenen Hauptphase spielen.');
    const n = landGrenze(S, K); if ((S.laender || 0) >= n) return n === 1 ? tx('Du hast diesen Zug schon ein Land gespielt.') : tx('Du hast diesen Zug schon {n} Länder gespielt.', { n: S.laender });
    return warumNichtHaupt(S, lage);
  }
  return (C.spontan(k) ? '' : warumNichtHaupt(S, lage)) || warumKeinZiel(w, S, c, k, lage);
}
const verzoegert = (c, K) => { const w = c.neu && C.werte(c, K); return !!w && !w.eile; };
export const MUEDE = tx('ist erst diesen Zug gekommen und darf noch nicht angreifen oder tappen (Einsatzverzögerung).');
export const warumNichtTappen = (c, K) => c.tap ? tx('ist schon getappt.') : verzoegert(c, K) ? MUEDE : '';
/** aktivierte Fähigkeit: Zeitpunkt und Kosten; x: gewähltes X */
export function warumNichtAkt(S, K, c, a, lage, x = 0) {
  const nur = a.hexerei ? warumNichtHaupt(S, lage) : ''; if (nur) return nur;
  const nm = C.name(c, K);
  if (a.einmal && (c.genutzt || []).includes(a.treue !== null ? 'treue' : a.nr)) return tx('Diese Fähigkeit geht nur einmal pro Zug.');
  if (a.tappen) { const g = warumNichtTappen(c, K); if (g) return `${nm} ${g}`; }
  if (a.enttappen) { if (!c.tap) return tx('{karte} ist nicht getappt.', { karte: nm }); if (verzoegert(c, K)) return `${nm} ${MUEDE}`; }
  if (a.leben && S.leben < a.leben) return tx('Dafür brauchst du mindestens {n} Leben.', { n: a.leben });
  const t = a.treue === 'x' ? -x : a.treue; if (t < 0 && (c.m?.treue || 0) < -t) return tx('{karte} hat nicht genug Loyalität.', { karte: nm });
  return warumKeinMana(S, K, a.mana, xe(a) * x, a.tappen ? c.u : undefined);
}
const xe = a => (a.mana.match(/\{X\}/g) || []).length;
export const brauchtX = a => xe(a) > 0 || a.treue === 'x';
/** Kosten der Fähigkeit bezahlen; opfern erledigt der Aufrufer, weil die Karte die Zone wechselt */
export function zahleAkt(S, K, c, a, x = 0) {
  const ok = zahle(S, K, a.mana, xe(a) * x, a.tappen ? c.u : undefined);
  if (a.tappen) c.tap = 1; if (a.enttappen) c.tap = 0; if (a.leben) S.leben -= a.leben;
  if (a.treue !== null) { c.m.treue = Math.max(0, (c.m.treue || 0) + (a.treue === 'x' ? -x : a.treue)); if (!c.m.treue) delete c.m.treue; }
  if (a.einmal) (c.genutzt ||= []).push(a.treue !== null ? 'treue' : a.nr);
  if (Array.isArray(a.gibt)) gibMana(S, a.gibt);
  return ok;
}
const GEGENARTEN = /^(artifact|enchantment|creature|noncreature|instant|sorcery|planeswalker|legendary)$/;
/** Gegenzauber? {art, zahlt, ganz}; ganz = der Text besteht nur aus dem Neutralisieren. Unbekannte Einschränkungen prüft der Spieler */
export function gegenzauber(k) {
  if (!k || !istSpruch(k)) return null; const l = lies(k).spruch, e = l.find(e => e.t === 'gegen'); if (e) return { art: e.art, zahlt: e.zahlt, ganz: l.length === 1 };
  const m = String(k.text || '').match(/counter target ([a-z, ]*?)spell\b(?: unless its controller pays \{(\d+)\})?/i); if (!m) return null;
  const art = m[1].trim().split(/,? or |, /); return { art: art.every(a => GEGENARTEN.test(a)) ? art.join(' or ') : '', zahlt: +m[2] || 0, ganz: false };
}
export const unkonterbar = k => !!k && !!lies(k).unkonterbar;
/** welche der Zauber (Kartendaten) dieser Gegenzauber als Ziel haben darf */
export const gegenziele = (k, zauber = []) => { const g = gegenzauber(k); return g ? zauber.filter(z => C.gegenPasst(g.art, z)) : []; };
/**
 * Lohnt ein Stopp, damit der Spieler reagieren kann? Nur, wenn er etwas Schnelles hat, das er bezahlen und spielen darf.
 * Fähigkeiten von Ländern und Umwandeln zählen nur im Endsegment, sonst hielte das Spiel ständig an.
 */
export function kannReagieren(S, K, lage = {}, w) {
  const l = { dran: false, stapel: true, ...lage };
  const geht = (c, k, o = {}) => { if (!k || istLand(k) || !C.spontan(k) || warumNichtSpielen(S, K, k, l, c, w)) return false; if (gegenzauber(k)?.ganz === false && !l.zauber?.length && /^counter/i.test(k.text)) return false; const p = preis(S, K, c, k, o); return !!p.kosten && kannZahlen(S, K, p.kosten, p.steuer); };
  return [...S.hand, ...S.cz, ...ausExil(S)].some(c => { const k = K.get(c.id); return geht(c, seite(k)) || geht(c, andereSeite(k)) || (l.ende && !!umwandeln(k) && S.hand.includes(c) && kannZahlen(S, K, umwandeln(k))); })
    || S.gy.some(c => { const k = K.get(c.id), statt = rueckblende(k); return !!statt && geht(c, k, { statt }); })
    || S.bf.some(c => { const k = !c.zu && seite(K.get(c.id), c.rueck ? 1 : 0); return k && (l.ende || !istLand(k)) && faehigkeiten(k).some(a => !a.gibt && !a.hexerei && !a.sonst.length && !warumNichtAkt(S, K, c, a, l)); });
}

// ---- Kampf ----
/** warum diese Kreatur nicht angreifen darf (508.1a) */
export function warumNichtAngreifen(c, K) {
  const w = C.werte(c, K); if (!w) return tx('ist keine Kreatur.');
  return warumNichtTappen(c, K) || (w.verteidiger ? tx('darf nicht angreifen (Verteidiger oder verzaubert).') : '');
}
/** Kreaturen, die angreifen müssen und könnten */
export const mussAngreifen = (S, K) => S.bf.filter(c => C.werte(c, K)?.mussAn && !warumNichtAngreifen(c, K));
/** Grund, warum die Blocks {angreiferU: [blockerU]} nicht erlaubt sind (509.1b) */
export function warumBlocksNicht(angreifer, D, K, blocks) {
  for (const a of angreifer) {
    const b = blocks[a.c.u] || []; if (!b.length) continue;
    if (a.w.bedrohlich && b.length === 1) return tx('Bedrohliche Angreifer brauchen mindestens zwei Blocker oder keinen.');
    if (C.getarnt(a.w, D, K) || (a.w.maxBlocker && b.length > a.w.maxBlocker)) return tx('Diese Blocks sind nicht erlaubt.');
  }
  return '';
}

// ---- Aufräumen und zustandsbasierte Aktionen ----
/** Karten über dem Handlimit von sieben (402.2, 514.1) */
export const zuVieleKarten = (S, K) => S.bf.some(c => !c.zu && /You have no maximum hand size/.test(K.get(c.id)?.text || '')) ? 0 : Math.max(0, S.hand.length - 7);
/** Karten, die nach Mulligans nach unten gehören (103.5); ab drei Spielern ist der erste frei (103.5c) */
export const nachUnten = (mull, spieler) => Math.max(0, mull - (spieler > 2 ? 1 : 0));
/** +1/+1- und −1/−1-Marken heben sich auf (704.5q) */
export function marken(S) { for (const c of S.bf) { const n = Math.min(c.m?.plus || 0, c.m?.minus || 0); if (n) for (const a of ['plus', 'minus']) { c.m[a] -= n; if (!c.m[a]) delete c.m[a]; } } }
/** Legendenregel (704.5j): die erste Gruppe gleichnamiger legendärer Karten oder null */
export function legenden(S, K) {
  const g = new Map();
  for (const c of S.bf) { const k = !c.zu && !c.legOk && K.get(c.id); if (k && /Legendary/.test(vorn(k.typ))) { const n = vorn(k.name); g.set(n, [...(g.get(n) || []), c]); } }
  return [...g.values()].find(l => l.length > 1) || null;
}
/** Planeswalker, deren Loyalität aufgebraucht ist (704.5i); pw merkt, dass sie mit Loyalität gekommen sind */
export const ohneTreue = S => S.bf.filter(c => c.pw && !c.m.treue);
/** eine Karte kommt beim Menschen ins Spiel: Einsatzverzögerung und Startloyalität (306.5b) */
export function kommt(c, K) { c.neu = 1; const k = K.get(c.id); if (/Planeswalker/.test(vorn(k?.typ)) && +k.pt) { c.m.treue = +k.pt; c.pw = 1; } }
