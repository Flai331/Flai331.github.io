// Kartentext in antippbare Stücke zerlegen und Wörter nachschlagen. Ohne Oberfläche, wird erst bei Bedarf geladen.
import { BEGRIFFE, WENDUNGEN, WOERTER, TYPEN } from './woerterbuch.js';

const paare = s => s.split(/[;\n]/).map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; });
const DE = new Map();   // Grundform -> {de, erkl?, en?}
for (const [k, v] of [...paare(WOERTER), ...paare(TYPEN), ...paare(WENDUNGEN)]) if (!DE.has(k)) DE.set(k, { de: v });
for (const z of BEGRIFFE.trim().split('\n')) { const [k, de, erkl, en] = z.split('|'); DE.set(k, { de, erkl, en }); }

const UNREGELMAESSIG = { dies: 'die', died: 'die', dying: 'die', lies: 'lie', ties: 'tie', tying: 'tie', leaves: 'leave', lives: 'life', halves: 'half', elves: 'elf', dwarves: 'dwarf', wolves: 'wolf', werewolves: 'werewolf', mice: 'mouse', children: 'child', feet: 'foot', teeth: 'tooth', fungi: 'fungus', heroes: 'hero', goes: 'go', does: 'do', has: 'have', having: 'have', gave: 'give', given: 'give', gotten: 'get', took: 'take', taken: 'take', made: 'make', began: 'begin', begun: 'begin', kept: 'keep', brought: 'bring', bought: 'buy', fought: 'fight', shown: 'show', seen: 'see', saw: 'see', known: 'know', written: 'write', fallen: 'fall', rose: 'rise', risen: 'rise', sent: 'send', came: 'come', chosen: 'chosen', drew: 'draw', paid: 'pay', dealt: 'deal', spent: 'spend', lost: 'lose' };
const hat = w => DE.has(w);

/** Grundform eines Wortes oder null */
export function grundform(wort) {
  const w = wort.toLowerCase().replace(/’/g, "'");
  if (hat(w)) return w;
  const u = UNREGELMAESSIG[w]; if (u && hat(u)) return u;
  const k = [];
  if (w.endsWith("'s")) k.push(w.slice(0, -2));
  else if (w.endsWith("'")) k.push(w.slice(0, -1));
  if (w.endsWith('ies')) k.push(w.slice(0, -3) + 'y');
  if (w.endsWith('s')) k.push(w.slice(0, -1));
  if (w.endsWith('es')) k.push(w.slice(0, -2));
  if (w.endsWith('ied')) k.push(w.slice(0, -3) + 'y');
  for (const e of ['ed', 'ing']) if (w.endsWith(e) && w.length > e.length + 2) {
    const s = w.slice(0, -e.length);
    k.push(s + 'e', s);
    if (s.at(-1) === s.at(-2)) k.push(s.slice(0, -1));
  }
  for (const x of k) { if (hat(x)) return x; const v = UNREGELMAESSIG[x]; if (v && hat(v)) return v; }
  if (k.length && (w.endsWith("'s") || w.endsWith("'"))) { const x = grundform(k[0]); if (x) return x; }
  return null;
}

/** Eintrag zu einem einzelnen Wort: {wort, grund, de, erkl, en} oder null */
export function schlage(wort) {
  const g = grundform(wort); if (g) return { grund: g, ...DE.get(g) };
  const m = wort.toLowerCase().match(/^non-?(.+)$/), r = m && grundform(m[1]);
  return r ? { grund: `non-${r}`, de: `Nicht-${DE.get(r).de}` } : null;
}

const PT = /^[+\-−](?:\d+|X|\*)\/[+\-−](?:\d+|X|\*)/;
const MUSTER = /(\{[^}]*\})|([+\-−](?:\d+|X|\*)\/[+\-−](?:\d+|X|\*))|([\p{L}][\p{L}'’\-]*)|(\s+)|([^\s{\p{L}+\-−]+|.)/gu;
const MAXWORTE = 5;
const norm = s => s.replace(/−/g, '-').toLowerCase();

/** die Namen, die im Text als Namen gelten: voller Name, Kurzname, beide Seiten */
export function namenVon(name, typ = '') {
  const l = new Set();
  for (const n of String(name || '').split(' // ')) {
    if (!n) continue; l.add(n); l.add(n.split(',')[0]);
    const erstes = n.split(/[ ,]/)[0];
    if (/Legendary/.test(typ) && erstes.length > 2 && !grundform(erstes)) l.add(erstes);
  }
  return [...l].filter(x => x.length > 2).sort((a, b) => b.length - a.length);
}

/** Text -> Stücke: {art:'wort'|'name'|'pt'|'mana'|'rest', text, eintrag?} */
export function zerlege(text, namen = []) {
  const marken = [];   // [von, bis] der Namen
  const frei = (a, b) => !marken.some(([x, y]) => a < y && b > x);
  const buchstabe = c => !!c && /\p{L}/u.test(c);
  for (const n of namen) for (let i = text.indexOf(n); i >= 0; i = text.indexOf(n, i + n.length)) if (!buchstabe(text[i - 1]) && !buchstabe(text[i + n.length]) && frei(i, i + n.length)) marken.push([i, i + n.length]);
  // „named Soundso“: fremde Kartennamen und Spielsteine
  for (const m of text.matchAll(/\bnamed ((?:[A-Z][\p{L}'’\-]*)(?:,? (?:(?:of|the|and|to|from|in) )*[A-Z][\p{L}'’\-]*)*)/gu)) { const a = m.index + 6, b = a + m[1].length; if (frei(a, b)) marken.push([a, b]); }
  marken.sort((a, b) => a[0] - b[0]);

  const roh = [];
  const lies = (von, bis) => {
    for (const m of text.slice(von, bis).matchAll(MUSTER)) {
      const t = m[0];
      roh.push({ art: m[1] ? 'mana' : m[2] ? 'pt' : m[3] ? 'wort' : m[4] ? 'luecke' : 'rest', text: t });
    }
  };
  let i = 0; for (const [a, b] of marken) { lies(i, a); roh.push({ art: 'name', text: text.slice(a, b) }); i = b; } lies(i, text.length);

  const aus = [];
  for (let p = 0; p < roh.length; p++) {
    const s = roh[p];
    if (s.art !== 'wort' && s.art !== 'pt') { aus.push(s.art === 'luecke' ? { art: 'rest', text: s.text } : s); continue; }
    // längste Wendung ab hier: Wörter nur durch Leerzeichen getrennt
    const folge = [p]; for (let q = p + 2; folge.length < MAXWORTE && roh[q - 1]?.art === 'luecke' && (roh[q]?.art === 'wort'); q += 2) folge.push(q);
    let treffer = null;
    for (let n = folge.length; n > 1 && !treffer; n--) {
      const worte = folge.slice(0, n).map(q => norm(roh[q].text));
      const vorn = worte.slice(0, -1), ende = worte.at(-1);
      for (const kand of [ende, grundform(ende)]) { const k = kand && [...vorn, kand].join(' '); if (k && hat(k)) { treffer = { k, bis: folge[n - 1] }; break; } }
      if (!treffer) { const k = worte.map((w, j) => j ? w : grundform(w) || w).join(' '); if (hat(k)) treffer = { k, bis: folge[n - 1] }; }
    }
    if (treffer) { aus.push({ art: 'wort', text: roh.slice(p, treffer.bis + 1).map(x => x.text).join(''), eintrag: { grund: treffer.k, ...DE.get(treffer.k) } }); p = treffer.bis; continue; }
    if (s.art === 'pt') { const [a, b] = s.text.split('/'); aus.push({ art: 'pt', text: s.text, a, b }); continue; }
    aus.push({ art: 'wort', text: s.text, eintrag: schlage(s.text) });
  }
  return aus;
}
export const istPt = s => PT.test(s);
