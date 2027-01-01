// Bildvergleich über das Kartenbild: 256-Bit-Fingerabdruck (DCT) des Motivs. Dieselbe Rechnung in der App und in tools/bildpaket.mjs.
const N = 32, M = 16;
export const MOTIV = [.08, .12, .92, .54];   // Ausschnitt der Karte: links, oben, rechts, unten
const COS = Array.from({ length: M }, (_, u) => Float64Array.from({ length: N }, (_, x) => Math.cos((2 * x + 1) * u * Math.PI / (2 * N))));

/** Ausschnitt in Graustufen auf 32 x 32 mitteln */
function klein(rgba, w, h, [x0, y0, x1, y1]) {
  const sum = new Float64Array(N * N), anz = new Float64Array(N * N), a = Math.max(0, x0 * w), b = Math.max(0, y0 * h), c = Math.min(w, x1 * w), d = Math.min(h, y1 * h);
  const fx = N * 2 / (c - a), fy = N * 2 / (d - b);
  // mindestens zwei Proben je Zielpunkt und Richtung, auch wenn das Bild klein ist
  const sx = Math.max(1, Math.round((c - a) / (N * 4))), sy = Math.max(1, Math.round((d - b) / (N * 4)));
  for (let y = Math.floor(b); y < d; y += sy) for (let x = Math.floor(a); x < c; x += sx) {
    const i = (y * w + x) * 4, u = Math.min(N - 1, Math.max(0, (x - a) * fx / 2 | 0)), v = Math.min(N - 1, Math.max(0, (y - b) * fy / 2 | 0));
    sum[v * N + u] += rgba[i] * .3 + rgba[i + 1] * .59 + rgba[i + 2] * .11; anz[v * N + u]++;
  }
  return sum.map((s, i) => anz[i] ? s / anz[i] : 0);
}
export function bildHash(rgba, w, h, ausschnitt = MOTIV) {
  const g = klein(rgba, w, h, ausschnitt), zeilen = new Float64Array(N * M), k = new Float64Array(M * M);
  for (let y = 0; y < N; y++) for (let u = 0; u < M; u++) { let s = 0; for (let x = 0; x < N; x++) s += g[y * N + x] * COS[u][x]; zeilen[y * M + u] = s; }
  for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) { let s = 0; for (let y = 0; y < N; y++) s += zeilen[y * M + u] * COS[v][y]; k[v * M + u] = s; }
  const mitte = [...k.slice(1)].sort((a, b) => a - b)[127], hash = new Uint8Array(32);
  for (let i = 1; i < M * M; i++) if (k[i] > mitte) hash[i >> 3] |= 1 << (i & 7);
  return hash;
}
const BITS = Uint8Array.from({ length: 256 }, (_, i) => { let n = 0; for (let x = i; x; x >>= 1) n += x & 1; return n; });
export const abstand = (a, b) => { let s = 0; for (let i = 0; i < 32; i++) s += BITS[a[i] ^ b[i]]; return s; };
export const zuText = h => btoa(String.fromCharCode(...h));
export const ausText = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Paket {v:1, e:[[id, name, hash]]} lesen */
export const packe = p => p?.v === 1 && Array.isArray(p.e) ? p.e.filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && typeof x[2] === 'string').map(([id, name, h]) => ({ id, name, h: ausText(h) })) : [];
export const GRENZE = 70, VORSPRUNG = 10;
/** hashes: Fingerabdrücke des Fotos (leicht verschobene Ausschnitte) -> {id, name, abstand} nur wenn eindeutig, sonst null */
export function suche(liste, hashes) {
  let best = null, zweit = 257;
  for (const e of liste) {
    let d = 257; for (const h of hashes) d = Math.min(d, abstand(h, e.h));
    if (!best || d < best.abstand) { if (best && best.name !== e.name) zweit = best.abstand; best = { id: e.id, name: e.name, abstand: d }; }
    else if (d < zweit && e.name !== best.name) zweit = d;
  }
  return best && best.abstand <= GRENZE && zweit - best.abstand >= VORSPRUNG ? best : null;
}
/** Ausschnitte rund um das Motiv, weil die gerade gezogene Karte nie ganz genau sitzt */
export const VERSATZ = [[0, 0], [.015, 0], [-.015, 0], [0, .012], [0, -.012]].map(([x, y]) => [MOTIV[0] + x, MOTIV[1] + y, MOTIV[2] + x, MOTIV[3] + y]);
