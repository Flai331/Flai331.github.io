import as from 'node:assert';
import fs from 'node:fs/promises';
import * as U from '../js/update.js';

const lies = f => fs.readFile(new URL('../' + f, import.meta.url), 'utf8');
as.equal(JSON.parse(await lies('version.json')).version, U.VERSION, 'version.json und js/update.js');
as((await lies('sw.js')).includes(`V = 'kartenduell-${U.VERSION}'`), 'sw.js trägt dieselbe Version');
as(U.neuer('2.1', '2.0') && U.neuer('2.10', '2.9') && !U.neuer('2.0', '2.0') && !U.neuer('1.9', '2.0'));
let opt; as.equal(await U.hole(async (u, o) => { opt = o; return { ok: true, json: async () => ({ version: '3.0' }) }; }), '3.0'); as.equal(opt.cache, 'no-store');
await as.rejects(U.hole(async () => { throw Error('offline'); }));
await as.rejects(U.hole(async () => ({ ok: false })));
const geholt = [], offen = [];
const c = { keys: async () => [{ url: 'a' }, { url: 'b' }], put: async (q, r) => geholt.push(q.url + r.t) };
await U.erneuere({ keys: async () => ['kartenduell-2.0', 'kartenduell-lib', 'andere-app-1'], open: async n => { offen.push(n); return c; } },
  async u => { if (u === 'b') throw Error('weg'); return { ok: true, t: '!' }; });
as.deepEqual(offen, ['kartenduell-2.0']); as.deepEqual(geholt, ['a!']);
console.log('Update in Ordnung');
