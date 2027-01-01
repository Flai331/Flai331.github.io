import as from 'node:assert';
import fs from 'node:fs/promises';
import EN from '../js/en.js';
import { tx, uebersetze } from '../js/i18n.js';

const basis = new URL('../', import.meta.url), schluessel = new Map();
// alle Schlüssel: tx('…'), mit('…') in der Sicherung und data-tx in der Seite
for (const f of (await fs.readdir(new URL('js', basis))).filter(f => f.endsWith('.js') && f !== 'en.js')) {
  const s = await fs.readFile(new URL('js/' + f, basis), 'utf8');
  for (const m of s.matchAll(/\b(?:tx|mit)\(\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g)) schluessel.set(new Function('return ' + m[1])(), f);
  as(!/\btx\(\s*`/.test(s), `${f}: Schlüssel dürfen keine Vorlagen sein`);
}
for (const m of (await fs.readFile(new URL('index.html', basis), 'utf8')).matchAll(/data-tx="([^"]+)"/g)) schluessel.set(m[1], 'index.html');
const fehlt = [...schluessel].filter(([k]) => !Object.hasOwn(EN, k));
as.equal(fehlt.length, 0, 'ohne Übersetzung:\n' + fehlt.map(([k, f]) => `${f}: ${k}`).join('\n'));
const zuviel = Object.keys(EN).filter(k => !schluessel.has(k)); as.equal(zuviel.length, 0, 'unbenutzt: ' + zuviel.join(' | '));
const platz = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
for (const [k, v] of Object.entries(EN)) { as(v.trim() || !k.trim(), k); as.equal(platz(v), platz(k), `Platzhalter: ${k}`); as(!v.includes('"'), `Anführungszeichen im Attribut: ${k}`); }
as.equal(tx('{n} Karten', { n: 3 }), '3 Karten', 'ohne Browser Deutsch');
as.equal(uebersetze('Gibt es nicht', null, true), 'Gibt es nicht');
console.log(`Sprache in Ordnung (${schluessel.size} Texte)`);
