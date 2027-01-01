// Live-Scan: findet die Karte im Rahmen, wartet bis sie ruhig liegt, löst selbst aus und zieht sie gerade.
import { tx } from './i18n.js';
const W = 160, H = 224, RX = 20, RY = 28, IX = W - 2 * RX, IY = H - 2 * RY, TEILE = 4;

// Mögliche Kanten je Seite: gerade Linien, an denen die meisten Punkte in dieselbe Richtung springen
function linien(g, s) {
  const hoch = s < 2, len = hoch ? IY : IX, a0 = hoch ? RY : RX, rand = [RX, W - RX, RY, H - RY][s], aussen = s % 2 ? 1 : -1, von = hoch ? -18 : -26, bis = hoch ? 16 : 22, N = bis - von + 1;
  const v = [0, 1].map(() => Array.from({ length: TEILE }, () => new Float32Array(N)));
  for (let t = 0; t < TEILE; t++) {
    const a = a0 + Math.round(len * (.1 + t * .2)), b = a0 + Math.round(len * (.1 + (t + 1) * .2));
    for (let o = 0; o < N; o++) {
      const q = rand + (von + o) * aussen; if (q < 1 || q > (hoch ? W : H) - 2) continue; let p = 0, n = 0;
      for (let i = a; i < b; i++) { const d = hoch ? g[i * W + q + 1] - g[i * W + q - 1] : g[(q + 1) * W + i] - g[(q - 1) * W + i]; if (d > 13) p++; else if (d < -13) n++; }
      v[0][t][o] = p / (b - a); v[1][t][o] = n / (b - a);
    }
  }
  const alle = [], schritt = len * .2, mitte = a0 + len / 2;
  for (const w of v) for (let o = 0; o < N; o++) for (let d = -4; d <= 4; d += .5) {   // d: Versatz von Teilstück zu Teilstück
    let sum = 0, min = 1; for (let t = 0; t < TEILE; t++) { const j = o + d * (t - (TEILE - 1) / 2), u = Math.floor(j), x = Math.min(1, Math.max(w[t][u] || 0, w[t][u + 1] || 0)); sum += x; min = Math.min(min, x); }
    const k = sum / TEILE; if (k >= .5 && min >= .25) { const m = d * aussen / schritt; alle.push({ k, o, d, m, b: rand + (von + o + .5) * aussen - m * mitte }); }
  }
  alle.sort((x, y) => y.k - x.k || Math.abs(x.d) - Math.abs(y.d)); const r = [];
  for (const l of alle) if (r.length < 7 && !r.some(x => Math.abs(x.o - l.o) < 3)) r.push(l);
  return r;
}
/** sucht aus den möglichen Kanten die vier, die zusammen eine Karte ergeben (63 x 88), im Zweifel die äußeren */
export function finde(g) {
  const [L, R, O, U] = [0, 1, 2, 3].map(i => linien(g, i)); let best = null, wert = -1;
  const ecke = (v, h) => { const y = (h.m * v.b + h.b) / (1 - h.m * v.m); return [v.m * y + v.b, y]; };   // v: x=m*y+b, h: y=m*x+b
  for (const l of L) for (const r of R) { if (Math.abs(l.m - r.m) > .07) continue; for (const o of O) { if (Math.abs(o.m + (l.m + r.m) / 2) > .07) continue; for (const u of U) {
    if (Math.abs(o.m - u.m) > .07) continue;
    const a = ecke(l, o), b = ecke(r, o), c = ecke(r, u), d = ecke(l, u), br = (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - d[0], c[1] - d[1])) / 2, ho = (Math.hypot(d[0] - a[0], d[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2, form = br / ho;
    if (form < .675 || form > .76) continue;
    const w = l.k + r.k + o.k + u.k + 2.2 * (br * ho) / (IX * IY) - 6 * Math.abs(form - .716) - 3 * (Math.abs(l.m - r.m) + Math.abs(o.m - u.m));
    if (w > wert) { wert = w; best = [a, b, c, d]; }
  } } }
  return { da: !!best, ecken: best };
}
/** Anteil ausgebrannter Bildpunkte (Spiegelung durch Lampe oder Hülle), 0 bis 1 */
export function spiegelung(rgba) { let n = 0; for (let i = 0; i < rgba.length; i += 4) if (rgba[i] > 244 && rgba[i + 1] > 244 && rgba[i + 2] > 244) n++; return n / (rgba.length / 4); }
/** scharf ist gut, Spiegelung zieht stark ab */
export const guete = (schaerfe, spiegel) => schaerfe * (1 - Math.min(.9, spiegel * 6));
const unruhe = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
function gleich(a, b) {
  let best = -1;
  for (let dy = -9; dy <= 9; dy += 3) for (let dx = -9; dx <= 9; dx += 3) {
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 46; y < 122; y += 3) for (let x = 36; x < 124; x += 3) { const p = a[y * W + x], q = b[(y + dy) * W + x + dx]; n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; }
    const v = (aa - sa * sa / n) * (bb - sb * sb / n); if (v > 1) best = Math.max(best, (ab - sa * sb / n) / Math.sqrt(v));
  }
  return best;
}
const grund = e => e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? tx('Hier wurde keine Kamera gefunden.') : e?.name === 'NotReadableError' ? tx('Die Kamera wird gerade von einer anderen App benutzt.') : tx('Die Kamera ist nicht freigegeben. Erlaube sie im Browser für diese Seite und versuche es noch einmal.');

/** startet die Kamera in `el` (mit video und .rahmen). an.bild(canvas), an.sagt(text). -> {stopp, jetzt, nochmal} oder wirft mit Text */
export async function starte(el, an) {
  if (!navigator.mediaDevices?.getUserMedia) throw Error(tx('Dieser Browser gibt die Kamera nicht frei. Öffne die App in Chrome oder Safari über die https-Adresse.'));
  let strom;
  try { strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (e) { throw Error(grund(e)); }
  const video = el.querySelector('video'), rahmen = el.querySelector('.rahmen'); let laeuft = true, uhr = 0;
  strom.getVideoTracks()[0].applyConstraints?.({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  video.srcObject = strom; video.play().catch(() => {});
  const c = document.createElement('canvas'); c.width = W; c.height = H; const cx = c.getContext('2d', { willReadFrequently: true });
  const ort = () => {   // Rahmen vom Bildschirm in Videopunkte (object-fit: cover)
    const v = video.getBoundingClientRect(), r = rahmen.getBoundingClientRect(), z = Math.max(v.width / video.videoWidth, v.height / video.videoHeight);
    const x = (r.left - v.left - (v.width - video.videoWidth * z) / 2) / z, y = (r.top - v.top - (v.height - video.videoHeight * z) / 2) / z, w = r.width / z, h = r.height / z;
    return { x: x - w * RX / IX, y: y - h * RY / IY, w: w * W / IX, h: h * H / IY };
  };
  const mess = () => { const o = ort(); cx.fillRect(0, 0, W, H); cx.drawImage(video, o.x, o.y, o.w, o.h, 0, 0, W, H); const d = cx.getImageData(0, 0, W, H).data, g = new Float32Array(W * H); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return g; };
  const zug = ecken => {   // Karte gerade ziehen: 900 x 1257
    const o = ort(), [a, b, d, e] = ecken.map(([x, y]) => [o.x + x / W * o.w, o.y + y / H * o.h]), B = 900, T = 1257;
    const k = document.createElement('canvas'); k.width = B; k.height = T; const x = k.getContext('2d', { willReadFrequently: true });
    const ux = (b[0] - a[0] + d[0] - e[0]) / 2 / B, uy = (b[1] - a[1] + d[1] - e[1]) / 2 / B, vx = (e[0] - a[0] + d[0] - b[0]) / 2 / T, vy = (e[1] - a[1] + d[1] - b[1]) / 2 / T;
    const mx = (a[0] + b[0] + d[0] + e[0]) / 4 - ux * B / 2 - vx * T / 2, my = (a[1] + b[1] + d[1] + e[1]) / 4 - uy * B / 2 - vy * T / 2, D = ux * vy - vx * uy;
    x.imageSmoothingQuality = 'high'; x.setTransform(vy / D, -uy / D, -vx / D, ux / D, (vx * my - vy * mx) / D, (uy * mx - ux * my) / D); x.drawImage(video, 0, 0); x.resetTransform();
    const p = x.getImageData(60, 50, 700, 90).data; let s = 0; for (let i = 4; i < p.length; i += 4) { const v = p[i + 1] - p[i - 3]; s += v * v; }
    kx.drawImage(k, 0, 0, klein.width, klein.height);
    return { k, s: guete(s, spiegelung(kx.getImageData(0, 0, klein.width, klein.height).data)) };
  };
  const klein = document.createElement('canvas'); klein.width = 90; klein.height = 126; const kx = klein.getContext('2d', { willReadFrequently: true });
  const IDEAL = [[RX, RY], [W - RX, RY], [W - RX, H - RY], [RX, H - RY]], pause = ms => new Promise(r => setTimeout(r, ms));
  let vor = null, ruhig = 0, letztes = null, nimmt = false, seit = performance.now(), fehlt = 0;
  async function nimm(g, e) {
    if (nimmt || !video.videoWidth) return; nimmt = true;
    // mehrere Bilder kurz nacheinander, das schärfste mit der wenigsten Spiegelung gewinnt
    let b = zug(e);
    for (let i = 0; i < 4; i++) { await pause(90); if (!laeuft) return; const f = finde(mess()), n = zug(f.da ? f.ecken : e); if (n.s > b.s) b = n; }
    letztes = g; seit = performance.now(); navigator.vibrate?.(40); rahmen.classList.add('blitz'); setTimeout(() => rahmen.classList.remove('blitz'), 350);
    an.sagt(tx('Aufgenommen. Leg die nächste Karte hin.')); nimmt = false; an.bild(b.k);
  }
  (function takt() {
    if (!laeuft) return; uhr = setTimeout(takt, 120); if (nimmt || !video.videoWidth || document.hidden) return;
    const g = mess(), { da, ecken } = finde(g), still = vor && unruhe(g, vor) < 12, t = performance.now(); vor = g; ruhig = da && still ? ruhig + 1 : 0; rahmen.classList.toggle('passt', da);
    if (t - seit < 900) return;
    if (!da) { if (++fehlt > 4) an.sagt(t - seit > 9000 ? tx('Klappt es nicht? Nimm einen einfarbigen Untergrund oder tippe auf „Auslösen“.') : tx('Leg eine Karte in den Rahmen.')); return; }
    fehlt = 0;
    if (!still) return an.sagt(tx('Karte erkannt. Kurz ruhig halten.'), true);
    if (ruhig < 3) return an.sagt(tx('Karte erkannt.'), true);
    if (letztes && gleich(letztes, g) > .8) return an.sagt(tx('Diese Karte ist drin. Leg die nächste hin oder tippe auf „Noch eine“.'), true);
    ruhig = 0; an.sagt(tx('Karte erkannt.'), true); nimm(g, ecken);
  })();
  an.sagt(tx('Leg eine Karte in den Rahmen.'));
  return {
    stopp() { laeuft = false; clearTimeout(uhr); strom.getTracks().forEach(t => t.stop()); video.srcObject = null; },
    jetzt() { if (!video.videoWidth) return; const g = mess(), f = finde(g); nimm(g, f.da ? f.ecken : IDEAL); },
    nochmal() { letztes = null; seit = performance.now(); },
  };
}
