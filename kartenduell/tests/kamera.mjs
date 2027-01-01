import as from 'node:assert';
import { spiegelung, guete, finde } from '../js/kamera.js';
const bild = weiss => { const a = new Uint8ClampedArray(400); for (let i = 0; i < 100; i++) a.fill(i < weiss ? 255 : 120, 4 * i, 4 * i + 4); return a; };
as.equal(spiegelung(bild(0)), 0); as.equal(spiegelung(bild(25)), .25);
as(guete(100, 0) > guete(100, .02)); as(guete(100, .02) > guete(70, .1), 'wenig Spiegelung schlägt Schärfe mit Glanzfleck'); as(guete(100, 1) > 0); as(guete(120, 0) > guete(100, 0));
// eine gezeichnete Karte im Rahmen wird gefunden, eine leere Fläche nicht
const W = 160, H = 224, g = new Float32Array(W * H).fill(200);
as.equal(finde(g).da, false);
for (let y = 28; y < H - 28; y++) for (let x = 20; x < W - 20; x++) g[y * W + x] = 40;
as.equal(finde(g).da, true);
console.log('Kamera in Ordnung');
