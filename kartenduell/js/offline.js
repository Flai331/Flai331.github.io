// Offline-Paket: Kartendaten von Scryfall in einer eigenen IndexedDB, damit Suche und Erkennung ohne Netz gehen.
// Jedes Laden legt eine neue Datenbank an; erst wenn alles da ist, ersetzt sie die alte.
import { hol, leg } from './speicher.js';
import { schlank, vorn } from './scryfall.js';
import { lese } from './jsonstrom.js';
import { Namen } from './namen.js';
import { tx } from './i18n.js';

export const ARTEN = { oracle_cards: 'klein', default_cards: 'gross' };
const VOR = 'kartenduell-offline-';
let paket, offenDb, suche;
export const stand = async () => paket ??= (await hol('offline', null).catch(() => null)) || false;
export const da = async () => !!(await stand());

/** Rohdaten von Scryfall -> Eintrag im Paket oder null */
export function eintrag(c, am) {
  if (!c?.id || !c.name || c.digital || c.layout === 'art_series') return null;
  const k = { ...schlank(c), stand: am };
  return { ...k, such: vorn(k.name).toLowerCase(), marke: /token|emblem/.test(c.layout || '') ? 1 : 0 };
}
const warte = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const fertig = v => new Promise((ok, no) => { v.oncomplete = () => ok(); v.onerror = v.onabort = () => no(v.error || Error('abort')); });
function oeffne(name) {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { const s = r.result.createObjectStore('k', { keyPath: 'id' }); s.createIndex('n', 'such'); s.createIndex('sn', ['set', 'nr']); };
  return warte(r);
}
const weg = name => new Promise(ok => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); });

/** info: Eintrag aus /bulk-data. fortschritt(gelesen, ganz, karten) */
export async function ladePaket(info, fortschritt, signal) {
  const url = new URL(info.download_uri);
  if (url.protocol !== 'https:' || !/(^|\.)scryfall\.(io|com)$/.test(url.hostname)) throw Error(tx('Die Adresse der Kartendaten sieht nicht richtig aus.'));
  let r; try { r = await fetch(url, { signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw Error(tx('Die Kartendaten sind nicht erreichbar. Prüfe deine Internetverbindung.')); }
  if (!r.ok) throw Error(tx('Scryfall antwortet gerade nicht richtig (Fehler {n}).', { n: r.status }));
  const name = VOR + Date.now(), am = Date.parse(info.updated_at) || Date.now(), namen = new Set(); let db, stapel = [], anzahl = 0;
  const schreibe = async () => { if (!stapel.length) return; const vorgang = db.transaction('k', 'readwrite'), s = vorgang.objectStore('k'); for (const k of stapel) s.put(k); stapel = []; await fertig(vorgang); };
  try {
    db = await oeffne(name);
    await lese(r, async c => { const k = eintrag(c, am); if (!k) return; anzahl++; if (!k.marke) namen.add(k.name); stapel.push(k); if (stapel.length >= 500) await schreibe(); },
      (gelesen, gz) => fortschritt?.(gelesen, gz ? info.compressed_size || +r.headers.get('content-length') || 0 : info.size || 0, anzahl), signal);
    await schreibe();
    if (!anzahl) throw Error('unvollstaendig');
  } catch (e) {
    db?.close(); await weg(name);
    if (e.name === 'AbortError') throw e;
    throw Error(e.name === 'QuotaExceededError' ? tx('Der Speicher reicht dafür nicht. Nimm das kleine Paket oder schaffe Platz.') : tx('Die Kartendaten kamen nicht vollständig an. Versuche es noch einmal.'));
  }
  db.close();
  await leg('offlineNamen', [...namen]);
  await leg('offline', { db: name, typ: info.type, stand: am, anzahl });
  await entferne(name);
}
/** alle Paket-Datenbanken außer behalte löschen (auch Reste abgebrochener Versuche) */
async function entferne(behalte) {
  await offenDb?.then(d => d.close(), () => {}); offenDb = null; paket = undefined; suche = null;
  for (const d of await indexedDB.databases?.() || []) if (d.name?.startsWith(VOR) && d.name !== behalte) await weg(d.name);
}
export async function loesche() {
  const p = await stand(); await leg('offline', null); await leg('offlineNamen', []);
  await entferne(''); if (p) await weg(p.db);
}
export const aufraeumen = async () => entferne((await stand())?.db || '');

// ---- Abfragen ----
async function frage(index, wert, alle = true) {
  const p = await stand(); if (!p) return alle ? [] : undefined;
  offenDb ??= oeffne(p.db);
  const s = (await offenDb).transaction('k').objectStore('k'), q = index ? s.index(index) : s;
  return warte(alle ? q.getAll(wert) : q.get(wert));
}
const ohne = ({ such, marke, ...k }) => k;
const nachName = async name => (await frage('n', vorn(name).toLowerCase())).sort((a, b) => a.marke - b.marke);
/** wie Scryfalls /cards/collection: je Angabe höchstens eine Karte */
export async function sammel(angaben) {
  const l = [];
  for (const a of angaben) {
    let k;
    if (a.id) k = await frage(null, a.id, false);
    else if (a.collector_number) k = await frage('sn', [a.set, String(a.collector_number)], false);
    else if (a.name) k = (await nachName(a.name)).find(k => !a.set || k.set === a.set);
    if (k) l.push(ohne(k));
  }
  return l;
}
export const drucke = async (name, set) => (await nachName(name)).filter(k => !k.marke && (!set || k.set === set)).map(ohne);
export const namen = () => hol('offlineNamen', []);
export async function unscharf(text) {
  suche ??= new Namen(await namen());
  const f = suche.finde(text, 1)[0];
  return f && f.wert > .6 ? (await nachName(f.name)).map(ohne)[0] || null : null;
}
export async function marken(text) {
  const p = await stand(); if (!p) return [];
  return (await nachName(text)).filter(k => k.marke).slice(0, 24).map(ohne);
}
