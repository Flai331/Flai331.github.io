// Unscharfe Suche: gelesener Text -> wahrscheinlichste Kartennamen.
export const glatt = s => String(s).replace(/Æ/g, 'Ae').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const tri = s => { const t = ` ${s} `, r = new Set(); for (let i = 0; i < t.length - 2; i++) r.add(t.slice(i, i + 3)); return r; };

/** kleinster Abstand von „name“ zu einem Textstück; Ende und Anfang des Textes dürfen Reste (Manasymbole) enthalten */
export function abstand(name, text) {
  const m = name.length, n = text.length;
  let vor = Array.from({ length: n + 1 }, () => 0), start = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const neu = [i], ns = [0];
    for (let j = 1; j <= n; j++) {
      const a = vor[j - 1] + (name[i - 1] === text[j - 1] ? 0 : 1), b = vor[j] + 1, c = neu[j - 1] + 1, k = Math.min(a, b, c);
      neu[j] = k; ns[j] = k === a ? start[j - 1] : k === b ? start[j] : ns[j - 1];
    }
    vor = neu; start = ns;
  }
  let best = Infinity;
  for (let j = 0; j <= n; j++) best = Math.min(best, vor[j] + .22 * Math.min(start[j], 8) + .11 * Math.min(n - j, 14));
  return best;
}

export class Namen {
  constructor(liste) {
    this.l = liste.filter(n => !n.startsWith('A-')).map(n => ({ n, g: glatt(n.split(' // ')[0]) }));
    this.idx = new Map();
    this.l.forEach((x, i) => { for (const t of tri(x.g)) { let a = this.idx.get(t); if (!a) this.idx.set(t, a = []); a.push(i); } });
  }
  /** -> [{name, wert 0..1}] */
  finde(text, max = 4) {
    const g = glatt(text); if (g.length < 2) return [];
    const z = new Map();
    for (const t of tri(g)) for (const i of this.idx.get(t) || []) z.set(i, (z.get(i) || 0) + 1);
    return [...z].map(([i, c]) => [i, c / (this.l[i].g.length + 2) + c * .02]).sort((a, b) => b[1] - a[1]).slice(0, 80)
      .map(([i]) => ({ name: this.l[i].n, wert: Math.max(0, 1 - abstand(this.l[i].g, g) / Math.max(4, this.l[i].g.length)) }))
      .sort((a, b) => b.wert - a.wert || b.name.length - a.name.length).slice(0, max);
  }
  /** Vorschläge beim Tippen */
  beginnt(text, max = 8) {
    const g = glatt(text); if (g.length < 2) return [];
    const a = [], b = [];
    for (const x of this.l) { if (x.g.startsWith(g)) a.push(x.n); else if (b.length < max && x.g.includes(g)) b.push(x.n); }
    a.sort((x, y) => x.length - y.length);
    const r = [...a, ...b].slice(0, max);
    return r.length ? r : this.finde(text, 4).filter(x => x.wert > .6).map(x => x.name);
  }
}
/** sicher genug, um ohne Nachfrage zu übernehmen? */
export const sicher = f => f.length > 0 && f[0].wert >= .78 && (f.length < 2 || f[0].wert - f[1].wert >= .05);
