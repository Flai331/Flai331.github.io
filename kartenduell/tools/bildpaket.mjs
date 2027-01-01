// Erzeugt kartenduell/pack/bilder.json: je Kartenmotiv ein Fingerabdruck aus dem Bild von Scryfall.
// Fortsetzbar: vorhandene Einträge werden übersprungen, gespeichert wird laufend.
// Aufruf: node tools/bildpaket.mjs [--max 100] [--minuten 330] [--pause 120] [--aus pack/bilder.json]
// Braucht das Paket jpeg-js (npm install --no-save jpeg-js@0.4.4).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bildHash, zuText } from '../js/bildhash.js';
import { lese } from '../js/jsonstrom.js';

const KOPF = { 'User-Agent': 'KartenduellBildpaket/1.0', Accept: 'application/json;q=0.9,*/*;q=0.8' };
const warte = ms => new Promise(r => setTimeout(r, ms));
const bildAdresse = c => { const u = c.image_uris?.small || c.card_faces?.[0]?.image_uris?.small; return u && /^https:\/\/[a-z0-9.-]*scryfall\.(io|com)\//.test(u) ? u : ''; };
export const brauchbar = c => !!(c?.id && c.name && !c.digital && !['art_series', 'token', 'double_faced_token', 'emblem'].includes(c.layout) && bildAdresse(c));

/** abrufen mit Rücksicht aufs Ratenlimit */
async function hole(holen, url, pause) {
  for (let i = 0; ; i++) {
    await warte(pause);
    let r; try { r = await holen(url, { headers: KOPF }); } catch (e) { if (i < 3) { await warte(2000 * (i + 1)); continue; } throw e; }
    if ((r.status === 429 || r.status >= 500) && i < 3) { await warte(r.status === 429 ? 31000 : 2000 * (i + 1)); continue; }
    return r;
  }
}
const liesAlt = async aus => { try { const p = JSON.parse(await fs.readFile(aus, 'utf8')); return p.v === 1 ? p.e : []; } catch (e) { if (e.code === 'ENOENT') return []; throw Error(`${aus} ist beschädigt: ${e.message}`); } };
async function speichere(aus, e) {
  await fs.mkdir(path.dirname(aus), { recursive: true });
  await fs.writeFile(aus + '.neu', `{"v":1,"stand":"${new Date().toISOString()}","e":[\n${e.map(x => JSON.stringify(x)).join(',\n')}\n]}\n`); await fs.rename(aus + '.neu', aus);
}
/** dekodiere(Uint8Array) -> {data, width, height} */
export async function baue({ aus, holen = fetch, dekodiere, max = Infinity, minuten = Infinity, pause = 120, melde = console.log }) {
  const ende = Date.now() + minuten * 60000, e = await liesAlt(aus), da = new Set(e.map(x => x[0]));
  const bulk = await (await hole(holen, 'https://api.scryfall.com/bulk-data', pause)).json();
  const info = bulk.data?.find(x => x.type === 'unique_artwork'); if (!info) throw Error('Scryfall nennt keine Datei unique_artwork.');
  const r = await hole(holen, info.jsonl_download_uri || info.download_uri, pause); if (!r.ok) throw Error(`Kartendaten: Fehler ${r.status}`);
  const offen = [];
  await lese(r, c => { if (brauchbar(c) && !da.has(c.id)) offen.push([c.id, c.name, bildAdresse(c)]); });
  melde(`${e.length} vorhanden, ${offen.length} fehlen.`);
  let neu = 0, fehler = 0;
  for (const [id, name, url] of offen) {
    if (neu >= max || Date.now() > ende) break;
    try {
      const b = await hole(holen, url, pause); if (!b.ok) throw Error(`Fehler ${b.status}`);
      const bild = dekodiere(new Uint8Array(await b.arrayBuffer()));
      e.push([id, name, zuText(bildHash(bild.data, bild.width, bild.height))]); neu++; fehler = 0;
      if (neu % 500 === 0) { await speichere(aus, e); melde(`${neu} neu`); }
    } catch (x) { melde(`${name}: ${x.message}`); if (++fehler >= 20) { melde('Zu viele Fehler hintereinander, ich höre auf.'); break; } }
  }
  await speichere(aus, e); melde(`Fertig: ${neu} neu, ${e.length} insgesamt, ${offen.length - neu} offen.`);
  return { neu, alle: e.length, offen: offen.length - neu };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n, sonst) => { const i = process.argv.indexOf('--' + n); return i < 0 ? sonst : process.argv[i + 1]; };
  const { default: jpeg } = await import('jpeg-js');
  const r = await baue({ aus: path.resolve(arg('aus', path.join(path.dirname(fileURLToPath(import.meta.url)), '../pack/bilder.json'))), dekodiere: b => jpeg.decode(b, { useTArray: true, maxMemoryUsageInMB: 256 }), max: +arg('max', Infinity), minuten: +arg('minuten', Infinity), pause: +arg('pause', 120) });
  if (!r.alle) process.exit(1);
}
