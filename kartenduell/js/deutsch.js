// Karten auf Deutsch, nur für die Anzeige: Bild, Name, Typ und Text aus dem deutschen Druck derselben Karte.
// Regeln, Textleser, Listen und Preise arbeiten weiter mit den englischen Daten und der id des eigenen Drucks.
// Eintrag je eigenem Druck: { b: id des deutschen Bildes oder '', fremd: Bild aus anderem Druck, r: Rückseite hat ein Bild, s: [{ n, t, x }] je Seite } oder { nix: 1 }; am = Zeitpunkt
import { hol, leg } from './speicher.js';
import { karten as K, frag, UUID, TAG } from './scryfall.js';
import { SPRACHE } from './i18n.js';

const JE = 15;   // Scryfall erlaubt 20 Bedingungen je Suche
export const NOCHMAL = 30 * TAG;   // „gibt es nicht“ wird nach dieser Zeit noch einmal geprüft
const da = new Map(), eilig = new Set(), offen = new Set(), hoerer = [];
let laeuft = false, pauseBis = 0, schreib = 0, anlauf = 0;
let schalter = (() => { if (typeof document === 'undefined') return false; try { const s = localStorage.getItem('kartenDeutsch'); return s ? s === '1' : SPRACHE === 'de'; } catch { return SPRACHE === 'de'; } })();
export const an = () => schalter;
export function setze(ja) { schalter = !!ja; try { localStorage.setItem('kartenDeutsch', ja ? '1' : '0'); } catch { /* gilt dann bis zum Neuladen */ } }
export async function lade() { for (const [id, e] of await hol('deutsch', [])) da.set(id, e); }
/** f(Menge der ids), sobald deutsche Angaben dazukommen */
export const beiNeu = f => hoerer.push(f);

/** deutsche Angaben zu einem Druck oder null */
export const de = id => { const e = schalter ? da.get(id) : null; return e && !e.nix ? e : null; };
export const nameDe = id => { const s = de(id)?.s; return s ? s.map(x => x.n).filter(Boolean).join(' // ') : ''; };
/** Name für die Anzeige, nie für Regeln oder Listen */
export const zeigName = k => k ? nameDe(k.id) || k.druck || k.name : '';
export const seitenName = (k, i) => de(k?.id)?.s[i]?.n || k?.name || '';
/** Stand für eine Liste von ids: deutsch, nur englisch, noch nicht geprüft */
export function stand(ids) { const z = { de: 0, en: 0, offen: 0 }; for (const id of new Set(ids)) { const e = da.get(id); z[!e ? 'offen' : e.nix ? 'en' : 'de']++; } return z; }

// ---- Scryfall-Karte -> Eintrag ----
const TYPEN = { Basic: 'Standard', Legendary: 'Legendär', Token: 'Spielstein', Snow: 'Verschneit', Artifact: 'Artefakt', Creature: 'Kreatur', Enchantment: 'Verzauberung', Land: 'Land', Planeswalker: 'Planeswalker', Instant: 'Spontanzauber', Sorcery: 'Hexerei', Battle: 'Schlacht', Tribal: 'Stammes', Kindred: 'Stammes' };
/** Notbehelf, wenn Scryfall die gedruckte Typzeile fehlt: Haupttypen übersetzen, Untertypen bleiben englisch */
const typDe = t => { const [vorn, ...rest] = String(t || '').split(' — '), v = vorn.replace(/[A-Z][a-z]+/g, w => TYPEN[w] || w)
  .replace('Standard Land', 'Standardland').replace('Artefakt Kreatur', 'Artefaktkreatur').replace('Verzauberung Kreatur', 'Verzauberungskreatur').replace('Spielstein Kreatur', 'Spielsteinkreatur')
  .replace(/(Legendär|Verschneit)(?= (?:\S+ )*?(\S+)$)/g, (m, _, w) => m + (/^(Artefakt|Land|Standardland)$/.test(w) ? 'es' : /^Planeswalker$/.test(w) ? 'er' : 'e')); return [v, ...rest].join(' — '); };
export function eintrag(c) {
  const f = c.card_faces?.length ? c.card_faces : [c];
  return { b: /^(missing|placeholder)$/.test(c.image_status || '') || !(c.image_uris || f[0].image_uris) ? '' : c.id, ...(!c.image_uris && f[1]?.image_uris ? { r: 1 } : {}),
    s: f.map(x => ({ n: x.printed_name || x.name || '', t: x.printed_type_line || typDe(x.type_line), x: x.printed_text || (x.oracle_text ? null : '') })) };
}
const ganz = e => !!e.b && e.s.every(x => x.x !== null);
/** eigener deutscher Druck und ein anderer deutscher Druck derselben Karte -> was angezeigt wird */
export function vereine(a, b) {
  if (!a || !b) return a || (b ? { ...b, fremd: 1 } : null);
  const text = e => e.s.filter(x => x.x !== null).length, bild = !a.b && b.b, mehr = text(b) - text(a);   // kommt das Bild von dort, soll auch der Text dazu passen
  return { ...a, ...(bild ? { b: b.b, r: b.r, fremd: 1 } : {}), s: b.s.length === a.s.length && (mehr > 0 || (bild && !mehr)) ? b.s : a.s };
}

// ---- Laden ----
const suche = async (bed, art) => {
  let r; try { r = await frag(`/cards/search?unique=${art}&include_extras=true&include_variations=true&q=` + encodeURIComponent(bed)); } catch (e) { if (e.status !== 400) throw e; }   // mit einer seltsamen Nummer abgelehnt: dann eben über die Karte
  return (r?.data || []).filter(c => c.lang === 'de');
};
const wert = s => `"${String(s).replace(/["\\]/g, '')}"`, oid = c => c.oracle_id || c.card_faces?.[0]?.oracle_id || '', nr = (set, n) => `${set} ${n}`.toLowerCase();
async function hole(ks) {
  const eigen = new Map(), fund = new Map();
  const l = await suche(`lang:de (${ks.map(k => `(e:${wert(k.set)} cn:${wert(k.nr)})`).join(' or ')})`, 'prints');
  const nach = new Map(l.map(c => [nr(c.set, c.collector_number), c]));
  for (const k of ks) { const c = nach.get(nr(k.set, k.nr)); if (c && (!k.oid || oid(c) === k.oid)) eigen.set(k.id, eintrag(c)); }
  // gibt es den Druck nicht auf Deutsch oder fehlt ihm Bild oder Text: ein anderer deutscher Druck derselben Karte
  const such = async (oids, mit) => { if (oids.length) for (const c of await suche(`lang:de game:paper ${mit}(${oids.map(o => `oracleid:${o}`).join(' or ')})`, 'cards')) if (!fund.has(oid(c))) fund.set(oid(c), eintrag(c)); };
  const fehlt = f => [...new Set(ks.filter(k => UUID.test(k.oid || '') && f(k)).map(k => k.oid))];
  await such(fehlt(k => !eigen.has(k.id) || !ganz(eigen.get(k.id))), '-is:placeholderimage ');
  await such(fehlt(k => !eigen.has(k.id) && !fund.has(k.oid)), '');
  for (const k of ks) da.set(k.id, { ...(vereine(eigen.get(k.id), fund.get(k.oid)) || { nix: 1 }), am: Date.now() });
}
const speicher = () => { clearTimeout(schreib); schreib = setTimeout(() => leg('deutsch', [...da]).catch(() => {}), 400); };
const veraltet = id => { const e = da.get(id); return !e || (e.nix && Date.now() - e.am > NOCHMAL); };
/** ids vormerken; zuerst kommt, was gerade zu sehen ist */
export function wuensche(ids, sofort) {
  if (!schalter) return;
  for (const id of ids) if (UUID.test(id || '') && veraltet(id)) { if (sofort) { eilig.add(id); offen.delete(id); } else if (!eilig.has(id)) offen.add(id); }
  if ((eilig.size || offen.size) && !laeuft) { clearTimeout(anlauf); anlauf = setTimeout(los, 60); }
}
async function los() {
  if (laeuft || !schalter || Date.now() < pauseBis || globalThis.navigator?.onLine === false) return;
  laeuft = true;
  try {
    while (schalter && (eilig.size || offen.size)) {
      const ks = [];
      for (const m of [eilig, offen]) for (const id of m) { if (ks.length >= JE) break; m.delete(id); const k = K.get(id); if (k?.set && k.nr && veraltet(id)) ks.push(k); }   // ohne Kartendaten: meldet sich beim nächsten Anzeigen wieder
      if (!ks.length) continue;
      try { await hole(ks); } catch (e) { for (const k of ks) offen.add(k.id); throw e; }
      speicher(); const neu = new Set(ks.map(k => k.id)); for (const f of hoerer) f(neu);
    }
  } catch { pauseBis = Date.now() + 60000; setTimeout(los, 61000)?.unref?.(); } finally { laeuft = false; }   // ohne Netz bleibt es beim Englischen
}
globalThis.addEventListener?.('online', () => { pauseBis = 0; los(); });

// ---- Text ----
/** englische Seiten einer schlanken Karte: [{ n, t, x }] */
export function seitenEn(k) {
  const n = String(k.name).split(' // '), t = String(k.typ || '').split(' // '), x = n.length > 1 ? String(k.text).split('\n\n') : [String(k.text || '')];
  return n.map((name, i) => ({ n: name, t: t[i] || t[0], x: n.length > 1 && x[i]?.startsWith(`${name}: `) ? x[i].slice(name.length + 2) : x[i] || '' }));
}
const zeilen = s => s.split('\n').map(z => z.replace(/\s*\([^)]*\)/g, '').trim()).filter(Boolean), zeichen = s => (s.match(/\{[^}]+\}|[+\-−]\d+\/[+\-−]\d+/g) || []).map(z => z.replace(/−/g, '-')).sort().join();
/** die deutsche Fassung genau dieser englischen Textzeile oder ''. Nur wenn beide Texte gleich gebaut sind und Kosten und Werte übereinstimmen */
export function zeileDe(k, text) {
  const d = k && de(k.id); if (!d || !text) return '';
  const such = zeilen(text); if (such.length !== 1) return '';
  for (const [i, s] of seitenEn(k).entries()) {
    const e = zeilen(s.x), g = zeilen(d.s[i]?.x || ''), j = e.length === g.length ? e.indexOf(such[0]) : -1;
    if (j >= 0 && e.every((z, n) => zeichen(z) === zeichen(g[n]))) return g[j];
  }
  return '';
}
/** schon geladene Karten nach deutschem Namen: [{ name, de }] */
export function treffer(text, max = 4) {
  const t = text.trim().toLowerCase(), l = new Map(); if (!schalter || t.length < 2) return [];
  for (const id of da.keys()) { const k = K.get(id), n = nameDe(id); if (k && n && n !== k.name && n.toLowerCase().includes(t)) l.set(k.name, n); }
  return [...l].map(([name, de]) => ({ name, de })).sort((a, b) => !a.de.toLowerCase().startsWith(t) - !b.de.toLowerCase().startsWith(t) || a.de.length - b.de.length).slice(0, max);
}
