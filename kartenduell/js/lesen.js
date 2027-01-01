// Texterkennung am Gerät (Tesseract). Liest Titelzeile und Fußzeile einer geradegezogenen Karte.
import { Namen, sicher } from './namen.js';
import * as S from './scryfall.js';
import * as H from './bildhash.js';

let arbeiter, namen, kette = Promise.resolve();
export const holeNamen = () => namen ??= S.namensliste().then(l => new Namen(l)).catch(e => { namen = null; throw e; });
export const bereit = () => arbeiter ??= (async () => {
  const T = (await import('../lib/tesseract.esm.min.js')).default, lib = new URL('../lib', import.meta.url).href;
  return T.createWorker('eng', 1, { workerPath: lib + '/worker.min.js', corePath: lib, langPath: lib, workerBlobURL: false });
})().catch(e => { arbeiter = null; throw e; });

// Ausschnitt der Karte (Anteile) vergrößert und in Graustufen mit gespreiztem Kontrast
function streifen(karte, x, y, w, h, hoch) {
  const c = document.createElement('canvas'), z = hoch / (h * karte.height);
  c.width = Math.round(w * karte.width * z) + 40; c.height = hoch + 24;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(karte, x * karte.width, y * karte.height, w * karte.width, h * karte.height, 20, 12, c.width - 40, hoch);
  const d = g.getImageData(20, 12, c.width - 40, hoch), a = d.data, hist = new Uint32Array(256);
  for (let i = 0; i < a.length; i += 4) { const v = a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11 | 0; a[i] = v; hist[v]++; }
  const n = a.length / 4; let lo = 0, hi = 255, s = 0;
  while ((s += hist[lo]) < n * .02) lo++; s = 0; while ((s += hist[hi]) < n * .05) hi--;
  let mitte = 0; for (let v = 0, t = 0; v < 256; v++) { t += hist[v]; if (t >= n / 2) { mitte = v; break; } }
  const dunkel = mitte < (lo + hi) / 2;   // helle Schrift auf dunklem Grund umdrehen
  for (let i = 0; i < a.length; i += 4) { let v = Math.max(0, Math.min(255, (a[i] - lo) * 255 / Math.max(20, hi - lo))); if (dunkel) v = 255 - v; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; }
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.putImageData(d, 20, 12);
  return c;
}
async function text(bild, modus, zeichen) {
  const w = await bereit();
  await w.setParameters({ tessedit_pageseg_mode: modus, tessedit_char_whitelist: zeichen });
  return (await w.recognize(bild)).data.text.trim();
}
const TITEL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ,'-", FUSS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 /*';

/** Fußzeile -> mögliche Sets und Nummern */
export function fuss(t) {
  const s = t.toUpperCase();
  const nr = [...s.matchAll(/(?<![A-Z0-9])(\d{1,4})(?![0-9])/g)].map(m => String(+m[1])).filter(x => x !== '0');
  const set = [...s.matchAll(/([A-Z0-9]{3,4})\W{0,4}(?:EN|DE|FN|EH)\b/g)].map(m => m[1].toLowerCase());
  return { nr: [...new Set(nr)], set: [...new Set(set)] };
}
/** den Druck finden, der zur Fußzeile passt */
async function druck(name, f, lieblingsSet) {
  const sets = [...f.set, ...(lieblingsSet ? [lieblingsSet] : [])];
  for (const s of new Set(sets)) for (const n of f.nr.slice(0, 2)) { const k = await S.nachNummer(s, n, name); if (k) return { karte: k, genau: true }; }
  const k = await S.nachName(name, f.set[0] || lieblingsSet);
  return { karte: k, genau: false };
}

// ---- Bildvergleich, wenn das Paket da ist (pack/bilder.json, erzeugt von tools/bildpaket.mjs) ----
let paket;
export const bildpaket = () => paket ??= fetch(new URL('../pack/bilder.json', import.meta.url)).then(r => r.ok ? r.json() : null).then(p => { const l = H.packe(p); return l.length ? l : null; }).catch(() => { paket = null; return null; });
async function vergleiche(karte) {
  const liste = await bildpaket(); if (!liste) return null;
  const c = document.createElement('canvas'); c.width = 225; c.height = 314; const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(karte, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  return H.suche(liste, H.VERSATZ.map(a => H.bildHash(d, c.width, c.height, a)));
}
/** Karte zum Bildtreffer; der genaue Druck bleibt zu prüfen */
const vomBild = async b => (await S.sammelAbruf([{ id: b.id }]))[0] || S.nachName(b.name);

/** geradegezogene Karte -> {karte|null, genau, vorschlaege, gelesen} */
export function erkenne(bild, lieblingsSet) {
  const lauf = kette.then(async () => {
    const treffer = await vergleiche(bild).catch(() => null);
    try {
      const r = await ausText(bild, lieblingsSet);
      if (r.karte || !treffer) return r;
      return { ...r, karte: await vomBild(treffer), vorschlaege: [...new Set([treffer.name, ...r.vorschlaege])] };
    } catch (e) { if (!treffer) throw e; return { karte: await vomBild(treffer), genau: false, vorschlaege: [treffer.name], gelesen: '' }; }
  });
  kette = lauf.catch(() => {});
  return lauf;
}
async function ausText(bild, lieblingsSet) {
  const N = await holeNamen(); let best = [], gelesen = '';
  // Falls nicht der Kartenrand, sondern der innere Rahmen gefunden wurde, sitzt der Titel höher
  for (const [x, y, w, h] of [[.055, .042, .78, .062], [.055, .03, .78, .085], [.02, .004, .82, .062], [.055, .055, .78, .062], [.065, .05, .45, .05]]) {
    const t = (await text(streifen(bild, x, y, w, h, 64), '7', TITEL)).replace(/\s+/g, ' '), f = N.finde(t);
    if (f.length && (!best.length || f[0].wert > best[0].wert)) { best = f; gelesen = t; }
    if (sicher(best) && best[0].wert > .86) break;
  }
  const vorschlaege = best.filter(b => b.wert > .4).map(b => b.name);
  if (!sicher(best)) return { karte: null, genau: false, vorschlaege, gelesen };
  const f = fuss(await text(streifen(bild, .03, .925, .4, .055, 130), '6', FUSS));
  return { ...await druck(best[0].name, f, lieblingsSet), vorschlaege, gelesen, fuss: f };
}
