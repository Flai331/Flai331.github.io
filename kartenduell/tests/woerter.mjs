// Wörterbuch für Kartentexte: Beugungen, Wendungen, Namen und Abdeckung an echten Oracle-Texten.
import as from 'node:assert';
import fs from 'node:fs/promises';
import { grundform, schlage, zerlege, namenVon } from '../js/woerter.js';

for (const [w, g] of [['destroys', 'destroy'], ['Returned', 'return'], ['drawn', 'drawn'], ['draws', 'draw'], ["creatures'", 'creature'], ["creature's", 'creature'], ['creatures’', 'creature'], ['abilities', 'ability'], ['dies', 'die'], ['dying', 'die'], ['copies', 'copy'], ['sacrificing', 'sacrifice'], ['putting', 'put'], ['removed', 'remove'], ['added', 'add'], ['elves', 'elf'], ['wolves', 'wolf'], ['mice', 'mouse'], ['planned', 'plan'], ['otters', 'otter'], ["can't", "can't"], ['gets', 'get']]) as.equal(grundform(w), g, w);
as.equal(grundform('xyzzy'), null); as.equal(schlage('xyzzy'), null);
as.match(schlage('trample').de, /Trampelschaden/); as.equal(schlage('flying').de, 'fliegend'); as.equal(schlage('haste').de, 'Eile'); as(schlage('haste').erkl && schlage('haste').en);
as.match(schlage('non-Elf').de, /^Nicht-/);

const worte = (t, n) => zerlege(t, n).filter(x => x.art === 'wort').map(x => [x.text, x.eintrag?.grund ?? null]);
const hat = (t, stueck, grund) => as(worte(t).some(([a, b]) => a === stueck && b === grund), `${stueck} -> ${grund} in „${t}“: ${JSON.stringify(worte(t))}`);
hat('It has first strike.', 'first strike', 'first strike');
hat('Put two +1/+1 counters on it.', '+1/+1 counters', '+1/+1 counter');
hat('Put a -1/-1 counter on it.', '-1/-1 counter', '-1/-1 counter');
hat('Put a −1/−1 counter on it.', '−1/−1 counter', '-1/-1 counter');
hat('until end of turn.', 'until end of turn', 'until end of turn');
hat('When it enters the battlefield, draw.', 'enters the battlefield', 'enters the battlefield');
hat('It deals combat damage.', 'combat damage', 'combat damage');
hat('first, strike', 'first', 'first');   // über Satzzeichen hinweg keine Wendung
as.deepEqual(zerlege('gets +2/+0').filter(x => x.art === 'pt').map(x => [x.a, x.b]), [['+2', '+0']]);
as(zerlege('Add {G}{G}.').filter(x => x.art === 'mana').length === 2);

const namen = namenVon('Byrke, Long Ear of the Law', 'Legendary Creature — Rabbit Soldier');
const z = zerlege('When Byrke enters, Byrke, Long Ear of the Law fights. Create a token named Carrot Cake.', namen);
as.deepEqual(z.filter(x => x.art === 'name').map(x => x.text), ['Byrke', 'Byrke, Long Ear of the Law', 'Carrot Cake']);
as.equal(zerlege(z.map(x => x.text).join('')).map(x => x.text).join(''), z.map(x => x.text).join(''), 'nichts geht verloren');

// Abdeckung an den echten Texten aus tests/texte.mjs
const quelle = await fs.readFile(new URL('texte.mjs', import.meta.url), 'utf8');
const FIX = quelle.split('\n').filter(z => /^\s*\["/.test(z)).map(z => JSON.parse(z.trim().replace(/[,;]$/, '').replace(/\]\]$/, ']')));
let alle = 0, da = 0; const fehlt = new Set();
for (const [name, typ, , , text] of FIX) for (const s of [typ, text]) {
  const l = zerlege(s, namenVon(name, typ));
  as.equal(l.map(x => x.text).join(''), s, name);
  for (const x of l) if (x.art === 'wort') { alle++; if (x.eintrag) da++; else fehlt.add(x.text); }
}
as(FIX.length > 100); as(da / alle >= 0.98, `Abdeckung ${da}/${alle}: ${[...fehlt]}`);
console.log(`Wörterbuch in Ordnung (${FIX.length} Karten, ${(100 * da / alle).toFixed(2)} % übersetzt${fehlt.size ? `, ohne: ${[...fehlt].join(', ')}` : ''})`);
