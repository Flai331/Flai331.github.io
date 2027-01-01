// Lebenszähler für ein Handy am Tisch, ohne Oberfläche. Z = {start, abzug, spieler: [...], monarch, init, partie}
export const MAX_SPIELER = 8, ARTEN = ['gift', 'steuer', 'erfahrung', 'energie'];
const ganz = (v, a, b) => Math.max(a, Math.min(b, Math.trunc(v) || 0));
export const startLeben = v => Number(v) >= 1 ? ganz(v, 1, 999) : 20;

export function neu(n, start, { namen = [], decks = [], abzug = true } = {}) {
  n = ganz(n, 1, MAX_SPIELER) || 1; start = startLeben(start);
  return { start, abzug: !!abzug, monarch: -1, init: -1, partie: Math.random().toString(36).slice(2, 10),
    spieler: Array.from({ length: n }, (_, i) => ({ name: String(namen[i] || '').slice(0, 20), deck: decks[i] || '', leben: start, chef: {}, gift: 0, steuer: 0, erfahrung: 0, energie: 0 })) };
}
/** art: 'leben', 'chef' (von = Gegner) oder eine aus ARTEN */
export function aendere(Z, i, art, d, von) {
  const p = Z.spieler[i]; if (!p) return;
  if (art === 'leben') p.leben = ganz(p.leben + d, -999, 9999);
  else if (art === 'chef') {
    if (von === i || !Z.spieler[von]) return;
    const alt = p.chef[von] || 0, n = ganz(alt + d, 0, 999); p.chef[von] = n;
    if (Z.abzug) p.leben = ganz(p.leben - (n - alt), -999, 9999);
  } else if (ARTEN.includes(art)) p[art] = ganz(p[art] + d, 0, 999);
}
/** '' oder Grund: 'leben' | 'chef' | 'gift' */
export const verloren = p => p.leben <= 0 ? 'leben' : Object.values(p.chef).some(n => n >= 21) ? 'chef' : p.gift >= 10 ? 'gift' : '';
export const lebende = Z => Z.spieler.flatMap((p, i) => verloren(p) ? [] : [i]);
/** Index, wenn von mehreren nur noch einer übrig ist, sonst -1 */
export const sieger = Z => { const l = lebende(Z); return Z.spieler.length > 1 && l.length === 1 ? l[0] : -1; };
/** Monarch oder Initiative: nur einer hat sie */
export const krone = (Z, welche, i) => { Z[welche] = Z[welche] === i ? -1 : i; };
/** wer sitzt gegenüber (auf dem Kopf) und wer unten */
export const sitze = n => { const alle = Array.from({ length: n }, (_, i) => i), k = Math.floor(n / 2); return { oben: alle.slice(0, k), unten: alle.slice(k) }; };
