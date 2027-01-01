// Kurze Effekte, selbst gezeichnet auf einem Canvas: Feuer, Funken, Runen. Keine Fremddateien.
const DAUER = { start: 1300, schaden: 700, aus: 1100, sieg: 1800 };
export const an = () => { try { return localStorage.getItem('effekte') !== '0'; } catch { return true; } };
export const schalte = v => { localStorage.setItem('effekte', v ? '1' : '0'); if (!v) stopp(); };
const ruhe = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let c = null, lauf = 0, art = '';
export function stopp() { cancelAnimationFrame(lauf); c?.remove(); c = null; art = ''; }
// antippen überspringt
if (typeof document !== 'undefined') document.addEventListener('pointerdown', () => { if (c) stopp(); }, true);

const zw = (a, b) => a + Math.random() * (b - a);
function teilchen(welche, W, H) {
  const mitte = [W / 2, H * .45];
  if (welche === 'feuer') return Array.from({ length: 110 }, () => ({ f: 'feuer', x: zw(0, W), y: H + zw(0, 60), vx: zw(-25, 25), vy: -zw(160, 520), r: zw(8, 28), ab: zw(0, .35) }));
  if (welche === 'funken') return Array.from({ length: 90 }, () => { const w = zw(0, 6.283), v = zw(90, 520); return { f: 'funke', x: mitte[0], y: mitte[1], vx: Math.cos(w) * v, vy: Math.sin(w) * v, r: zw(1.2, 3), farbe: `hsl(${zw(32, 52)} 100% ${zw(55, 85)}%)`, ab: 0 }; });
  // Runen: je drei bis fünf Striche zwischen Punkten eines kleinen Rasters, im Kreis angeordnet
  return Array.from({ length: 12 }, (_, i) => ({ f: 'rune', w: i / 12 * 6.283, ab: i * .025, s: Array.from({ length: 3 + (Math.random() * 3 | 0) }, () => [zw(0, 3) | 0, zw(0, 4) | 0, zw(0, 3) | 0, zw(0, 4) | 0]) }));
}
const MISCHUNG = { start: ['runen', 'funken'], schaden: ['feuer'], aus: ['feuer', 'runen'], sieg: ['funken', 'runen', 'feuer'] };

/** name: 'start' | 'schaden' | 'aus' | 'sieg' */
export function effekt(name) {
  if (!MISCHUNG[name] || !an() || ruhe() || (art === 'sieg' && name !== 'sieg')) return;
  stopp(); art = name; c = document.createElement('canvas'); c.className = 'effekt'; c.setAttribute('aria-hidden', 'true');
  (document.querySelector('dialog[open]') || document.body).append(c);
  const W = innerWidth, H = innerHeight, d = Math.min(2, devicePixelRatio || 1); c.width = W * d; c.height = H * d;
  const g = c.getContext('2d'), l = MISCHUNG[name].flatMap(m => teilchen(m, W, H)), von = performance.now(), dauer = DAUER[name];
  const bild = jetzt => {
    if (!c) return;
    const t = (jetzt - von) / dauer; if (t >= 1) return stopp();
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    const aus = t > .7 ? (1 - t) / .3 : 1, s = Math.max(0, (jetzt - von) / 1000);
    for (const p of l) {
      const q = Math.max(0, t - p.ab); if (!q) continue;
      g.globalAlpha = aus * Math.min(1, q * 5) * (name === 'schaden' ? .6 : .9);
      if (p.f === 'feuer') {
        const x = p.x + p.vx * s + Math.sin(s * 9 + p.r) * 7, y = p.y + p.vy * s * (name === 'schaden' ? .6 : 1), r = p.r * (1 - q * .6);
        const v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, '#ffe9a8'); v.addColorStop(.45, '#ff7a1a'); v.addColorStop(1, '#b3150000');
        g.fillStyle = v; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      } else if (p.f === 'funke') {
        const x = p.x + p.vx * s, y = p.y + p.vy * s + 260 * s * s;
        g.strokeStyle = p.farbe; g.lineWidth = p.r; g.beginPath(); g.moveTo(x, y); g.lineTo(x - p.vx * .035, y - (p.vy + 520 * s) * .035); g.stroke();
      } else {
        const R = Math.min(W, H) * (.2 + .16 * Math.min(1, q * 3)), w = p.w + t * 1.4, z = 7;
        g.save(); g.translate(W / 2 + Math.cos(w) * R, H * .45 + Math.sin(w) * R); g.rotate(w + 1.571);
        g.strokeStyle = '#8fd6ff'; g.shadowColor = '#3aa0ff'; g.shadowBlur = 12; g.lineWidth = 2.5; g.beginPath();
        for (const [a, b, e, f] of p.s) { g.moveTo((a - 1) * z, (b - 1.5) * z); g.lineTo((e - 1) * z, (f - 1.5) * z); }
        g.stroke(); g.restore();
      }
    }
    lauf = requestAnimationFrame(bild);
  };
  lauf = requestAnimationFrame(bild);
}
