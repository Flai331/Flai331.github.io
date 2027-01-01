// Kartendaten, Bilder und Preise von Scryfall. Höchstens zwei Anfragen pro Sekunde, wie Scryfall es verlangt.
import { hol, leg } from './speicher.js';
import * as O from './offline.js';
import { tx, ORT } from './i18n.js';

const API = 'https://api.scryfall.com';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const TAG = 24 * 3600 * 1000;
export const karten = new Map();   // id -> schlanke Karte
let sichern = 0;
const merken = () => { clearTimeout(sichern); sichern = setTimeout(() => leg('karten', [...karten.values()]).catch(() => {}), 400); };
export async function ladeKarten() { for (const k of await hol('karten', [])) karten.set(k.id, k); }

export const warte = ms => new Promise(r => setTimeout(r, ms));
let kette = Promise.resolve();
/** Anfrage in die Warteschlange; null bei „nicht gefunden“ */
export function frag(pfad, post) {
  const lauf = kette.then(async () => {
    for (let versuch = 0; ; versuch++) {
      let r;
      try {
        r = await fetch(API + pfad, post ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(post) } : { headers: { Accept: 'application/json' } });
      } catch { throw Error(tx('Scryfall ist nicht erreichbar. Prüfe deine Internetverbindung.')); }
      if (r.status === 404) return null;
      if (r.status === 429 && versuch < 2) { await warte(31000); continue; }
      if (!r.ok) throw Object.assign(Error(tx('Scryfall antwortet gerade nicht richtig (Fehler {n}).', { n: r.status })), { status: r.status });
      return r.json();
    }
  });
  kette = lauf.catch(() => {}).then(() => warte(550));
  return lauf;
}

const zahl = v => v == null || v === '' ? null : Number(v);
/** nur die Felder behalten, die die App braucht */
export function schlank(c) {
  const f = c.card_faces || [];
  const feld = n => c[n] ?? f.map(x => x[n]).filter(Boolean).join(' // ');
  return {
    id: c.id, oid: c.oracle_id || f[0]?.oracle_id || '', name: c.name, druck: c.printed_name || '', lang: c.lang, set: c.set, setName: c.set_name, nr: c.collector_number,
    typ: feld('type_line'), kosten: c.mana_cost ?? f[0]?.mana_cost ?? '', mw: c.cmc ?? 0, farben: c.color_identity || [],
    text: f.length ? f.map(x => `${x.name}: ${x.oracle_text || ''}`).join('\n\n') : c.oracle_text || '',
    pt: c.power != null ? `${c.power}/${c.toughness}` : f[0]?.power != null ? `${f[0].power}/${f[0].toughness}` : c.loyalty || '',
    rueck: !c.image_uris && !!f[1]?.image_uris, selten: c.rarity,
    marken: (c.all_parts || []).filter(p => p.component === 'token').map(p => p.id),
    foilOk: (c.finishes || []).some(x => x !== 'nonfoil'), normalOk: (c.finishes || ['nonfoil']).includes('nonfoil'),
    legalities: c.legalities && { ...c.legalities }, rang: c.edhrec_rank ?? null,
    eur: zahl(c.prices?.eur), eurFoil: zahl(c.prices?.eur_foil), stand: Date.now(),
  };
}
export function merke(c) { const k = schlank(c); karten.set(k.id, k); merken(); return k; }

export const bild = (id, gross = 'normal', seite = 'front') => UUID.test(id) ? `https://cards.scryfall.io/${gross}/${seite}/${id[0]}/${id[1]}/${id}.jpg` : '';

/** erst Scryfall; ohne Netz antwortet das Offline-Paket, falls geladen */
async function oder(online, ohne) {
  const paket = await O.da().catch(() => false);
  if (paket && globalThis.navigator?.onLine === false) return ohne();
  try { return await online(); } catch (e) { if (!paket) throw e; return ohne(); }
}
/** aus dem Paket: neuere Daten nicht überschreiben */
function ausPaket(k) { if (!k) return null; const alt = karten.get(k.id); if (alt && alt.stand >= k.stand) return alt; karten.set(k.id, k); merken(); return k; }

/** viele Karten auf einmal (75 je Anfrage); nurNetz: nichts aus dem Offline-Paket */
export async function sammelAbruf(ids, fortschritt, nurNetz) {
  const online = async () => {
    const da = [];
    for (let i = 0; i < ids.length; i += 75) {
      const r = await frag('/cards/collection', { identifiers: ids.slice(i, i + 75) });
      da.push(...(r?.data || []).map(merke));
      fortschritt?.(Math.min(i + 75, ids.length), ids.length);
    }
    return da;
  };
  return nurNetz ? online() : oder(online, async () => (await O.sammel(ids)).map(ausPaket));
}
// Scryfall nennt die Datei jsonl_download_uri (eine Karte je Zeile) und nur die gepackte Größe compressed_size
export const bulkInfo = async () => ((await frag('/bulk-data'))?.data || []).map(x => ({ ...x, download_uri: x.jsonl_download_uri || x.download_uri, size: x.size || x.compressed_size || 0 }));
/** Karten, deren id bekannt ist, nachladen, wenn sie fehlen */
export async function sorgeFuer(ids) {
  const fehlt = [...new Set(ids)].filter(i => UUID.test(i) && typeof karten.get(i)?.text !== 'string');   // auch ältere Einträge ohne Kartentext
  if (fehlt.length) await sammelAbruf(fehlt.map(id => ({ id })));
  return fehlt.length > 0;
}
export const vorn = n => String(n || '').split(' // ')[0];
const gleichName = (k, n) => { const a = vorn(n).toLowerCase(); return vorn(k.name).toLowerCase() === a || vorn(k.druck).toLowerCase() === a; };

/** eine Karte nach Namen, wenn möglich aus dem gewünschten Set */
export async function nachName(name, set) {
  const ids = [{ name: vorn(name) }];
  if (set) ids.unshift({ name: vorn(name), set });
  return (await sammelAbruf(ids))[0] || null;
}
export async function nachNummer(set, nr, name) {
  const k = (await sammelAbruf([{ set: set.toLowerCase(), collector_number: String(nr) }]))[0];
  return k && (!name || gleichName(k, name)) ? k : null;
}
/** deutscher oder ungefährer Name: erst Scryfalls unscharfe Suche, dann gedruckte Namen in allen Sprachen */
export async function unscharf(text) {
  const t = text.trim(); if (t.length < 3) return null;
  return oder(() => unscharfNetz(t), async () => ausPaket(await O.unscharf(t)));
}
async function unscharfNetz(t) {
  const c = await frag('/cards/named?fuzzy=' + encodeURIComponent(t));
  if (c) return merke(c);
  const wort = t.replace(/["\\]/g, ' ');
  const r = await frag('/cards/search?q=' + encodeURIComponent(`lang:de name:"${wort}"`));
  return r?.data?.[0] ? merke(r.data[0]) : null;
}
/** alle Drucke einer Karte, neueste zuerst */
export const drucke = (name, set) => oder(async () => {
  const r = await frag('/cards/search?unique=prints&order=released&q=' + encodeURIComponent(`!"${vorn(name).replace(/"/g, '')}" game:paper` + (set ? ` set:${set}` : '')));
  return (r?.data || []).map(merke);
}, async () => (await O.drucke(name, set)).map(ausPaket));
export async function ersatzSuche(q, ohne) {
  const r = await frag('/cards/search?unique=cards&order=edhrec&q=' + encodeURIComponent(q));
  return (r?.data || []).filter(c => !ohne.has(c.name)).slice(0, 24).map(merke);
}
export const sucheMarken = text => oder(async () => {
  const r = await frag('/cards/search?unique=cards&q=' + encodeURIComponent(`t:token ${text.replace(/[":()]/g, ' ')}`));
  return (r?.data || []).slice(0, 24).map(merke);
}, async () => (await O.marken(text)).map(ausPaket));

/** Liste aus einer Datei ({name,set,nr,sid}) auf Karten abbilden. Reihenfolge: Scryfall-id, Set und Nummer, Name */
export async function gleicheAb(zeilen, fortschritt) {
  const treffer = Array(zeilen.length).fill(null);
  const runden = [
    z => UUID.test(z.sid || '') ? { id: z.sid } : null,
    z => z.set && z.nr ? { set: z.set, collector_number: z.nr } : null,
    z => z.name && z.set ? { name: vorn(z.name), set: z.set } : null,
    z => z.name ? { name: vorn(z.name) } : null,
  ];
  const passt = (k, a, z) => a.id ? k.id === a.id
    : a.collector_number ? k.set === a.set && k.nr.toLowerCase() === a.collector_number.toLowerCase() && (!z.name || gleichName(k, z.name))
      : gleichName(k, a.name) && (!a.set || k.set === a.set);
  for (const runde of runden) {
    const offen = zeilen.map((z, i) => [i, treffer[i] ? null : runde(z)]).filter(x => x[1]);
    if (!offen.length) continue;
    const einmal = [...new Map(offen.map(([, a]) => [JSON.stringify(a).toLowerCase(), a])).values()];
    const da = await sammelAbruf(einmal, (n, g) => fortschritt?.(n, g));
    const nach = new Map();
    for (const k of da) for (const s of [k.id, `${k.set} ${k.nr}`.toLowerCase(), vorn(k.name).toLowerCase(), `${vorn(k.name)}|${k.set}`.toLowerCase()]) if (!nach.has(s)) nach.set(s, k);
    for (const [i, a] of offen) {
      const s = a.id || (a.collector_number ? `${a.set} ${a.collector_number}` : a.set ? `${a.name}|${a.set}` : a.name);
      const k = nach.get(s.toLowerCase()) || da.find(k => passt(k, a, zeilen[i]));
      if (k && passt(k, a, zeilen[i])) treffer[i] = k;
    }
  }
  return treffer;
}

// ---- Preise (Euro, von Cardmarket über Scryfall) ----
export const preis = (id, foil) => { const k = karten.get(id); return !k ? null : foil ? k.eurFoil ?? k.eur : k.eur ?? k.eurFoil; };
export const euro = v => v == null ? '–' : v.toLocaleString(ORT, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
/** Summe einer Liste [{id, foil, n}]; Proxys zählen nicht */
export function wert(liste) {
  let summe = 0, ohne = 0;
  for (const x of liste) { if (x.proxy) continue; const p = preis(x.id, x.foil); if (p == null) ohne += x.n; else summe += p * x.n; }
  return { summe, ohne };
}
export const alt = liste => [...new Set(liste.map(x => x.id))].filter(i => !karten.has(i) || Date.now() - karten.get(i).stand > TAG);
export const frischePreise = (liste, f) => sammelAbruf(alt(liste).map(id => ({ id })), f, true);

/** alle englischen Kartennamen, einmal pro Woche neu */
export async function namensliste() {
  const g = await hol('namen');
  if (g && Date.now() - g.t < 7 * TAG) return g.l;
  const paket = await O.da().catch(() => false);
  if (!paket || globalThis.navigator?.onLine !== false) try {
    const l = (await frag('/catalog/card-names'))?.data;
    if (l?.length) { await leg('namen', { t: Date.now(), l }); return l; }
  } catch (e) { if (!g && !paket) throw e; }
  return g?.l || O.namen();
}
