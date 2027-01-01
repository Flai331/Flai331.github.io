import as from 'node:assert';
import fs from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { zerleger, lese } from '../js/jsonstrom.js';
import { eintrag } from '../js/offline.js';
import * as H from '../js/bildhash.js';
import { baue, brauchbar } from '../tools/bildpaket.mjs';

const daten = [{ id: 'a', name: 'Ein {Test} "mit" \\ Zeichen ]', x: [{ y: 1 }] }, { id: 'b', name: 'Zwölf Ömen 🜂' }];
const text = '[\n' + daten.map(d => JSON.stringify(d)).join(',\n') + '\n]\n';
// jede Stückelung ergibt dasselbe
for (let n = 1; n <= 40; n++) { const z = zerleger(), l = []; for (let i = 0; i < text.length; i += n) l.push(...z.dazu(text.slice(i, i + n))); as.deepEqual(l.map(s => JSON.parse(s)), daten, `Stücke zu ${n}`); as(z.ganz()); }
const halb = zerleger(); halb.dazu(text.slice(0, text.length - 5)); as(!halb.ganz(), 'abgeschnitten fällt auf');
const antwort = buf => new Response(new ReadableStream({ start(c) { for (let i = 0; i < buf.length; i += 7) c.enqueue(new Uint8Array(buf.subarray(i, i + 7))); c.close(); } }));
for (const buf of [Buffer.from(text), zlib.gzipSync(text), Buffer.from(daten.map(d => JSON.stringify(d)).join('\n'))]) { const l = []; await lese(antwort(buf), c => l.push(c)); as.deepEqual(l, daten); }
await as.rejects(lese(antwort(Buffer.from(text.slice(0, 30))), () => {}));

const roh = { id: 'x', name: 'Bear // Cub', set: 'fdn', collector_number: '1', type_line: 'Creature', prices: { eur: '1' } };
as.equal(eintrag(roh, 5).such, 'bear'); as.equal(eintrag(roh, 5).stand, 5); as.equal(eintrag({ ...roh, layout: 'token' }, 1).marke, 1); as.equal(eintrag({ ...roh, digital: true }), null); as.equal(eintrag({ ...roh, layout: 'art_series' }), null);

// Fingerabdruck: gleiches Motiv in anderer Größe und Helligkeit passt, ein anderes nicht
// künstliche Motive mit grober und feiner Struktur, wie ein Kartenbild
const motiv = (saat, w, h, hell = 0) => { let r = (saat * 2654435761) % 2147483647; const G = 48, z = Array.from({ length: G * G }, () => (r = (r * 48271) % 2147483647) % 256), a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let g = hell; for (const [s, m] of [[6, .6], [G - 1, .4]]) { const u = x / w * s, v = y / h * s, i = u | 0, j = v | 0, fu = u - i, fv = v - j, p = (a, b) => z[(b % G) * G + (a % G)]; g += m * ((p(i, j) * (1 - fu) + p(i + 1, j) * fu) * (1 - fv) + (p(i, j + 1) * (1 - fu) + p(i + 1, j + 1) * fu) * fv); } a.set([g, g, g, 255], (y * w + x) * 4); } return a; };
const klein = H.bildHash(motiv(1, 146, 204), 146, 204), gross = H.bildHash(motiv(1, 900, 1257, 15), 900, 1257), anders = H.bildHash(motiv(2, 146, 204), 146, 204);
console.log('Abstände gleich/anders', H.abstand(klein, gross), H.abstand(klein, anders));
as(H.abstand(klein, gross) < 30); as(H.abstand(klein, anders) > 80);
as.deepEqual(H.ausText(H.zuText(klein)), klein);
const liste = H.packe({ v: 1, e: [['i1', 'Eins', H.zuText(klein)], ['i2', 'Zwei', H.zuText(anders)]] });
as.equal(H.suche(liste, [gross]).name, 'Eins'); as.equal(H.suche(liste, [H.bildHash(motiv(3, 146, 204), 146, 204)]), null, 'unbekanntes Motiv');
as.equal(H.suche([...liste, { ...liste[0], name: 'Doppelgänger' }], [gross]), null, 'nicht eindeutig'); as.deepEqual(H.packe({}), []);

// Werkzeug mit nachgebautem Scryfall: Auswahl, Fortsetzen, Fehler
const bild = n => ({ image_uris: { small: `https://cards.scryfall.io/small/${n}.jpg` } });
const karten = [{ id: '1', name: 'Eins', ...bild(1) }, { id: '2', name: 'Zwei', card_faces: [bild(2), {}] }, { id: '3', name: 'Digital', digital: true, ...bild(3) }, { id: '4', name: 'Marke', layout: 'token', ...bild(4) }, { id: '5', name: 'Fremd', image_uris: { small: 'https://example.com/x.jpg' } }, { id: '6', name: 'Kaputt', ...bild(6) }];
as.deepEqual(karten.filter(brauchbar).map(c => c.id), ['1', '2', '6']);
const abrufe = [], holen = async (u, o) => { abrufe.push(u); as(o.headers['User-Agent']); if (u.endsWith('/bulk-data')) return Response.json({ data: [{ type: 'unique_artwork', download_uri: 'https://data.scryfall.io/u.json' }] }); if (u.endsWith('u.json')) return new Response(JSON.stringify(karten)); return u.includes('/6.') ? new Response('', { status: 404 }) : new Response(new Uint8Array([+u.match(/(\d)\.jpg/)[1]])); };
const ordner = await fs.mkdtemp(path.join(os.tmpdir(), 'bp-')), aus = path.join(ordner, 'pack', 'bilder.json');
const opt = { aus, holen, pause: 0, melde: () => {}, dekodiere: b => ({ data: motiv(b[0], 146, 204), width: 146, height: 204 }) };
as.deepEqual(await baue({ ...opt, max: 1 }), { neu: 1, alle: 1, offen: 2 });
abrufe.length = 0; as.deepEqual(await baue(opt), { neu: 1, alle: 2, offen: 1 }); as(!abrufe.some(u => u.endsWith('/1.jpg')), 'schon Vorhandenes nicht noch einmal');
as.deepEqual(H.packe(JSON.parse(await fs.readFile(aus, 'utf8'))).map(x => x.name), ['Eins', 'Zwei']);
await fs.rm(ordner, { recursive: true });

// Service Worker hält alle App-Dateien vor
const sw = await fs.readFile(new URL('../sw.js', import.meta.url), 'utf8');
for (const f of await fs.readdir(new URL('../js', import.meta.url))) as(sw.includes(`'${f.slice(0, -3)}'`), `sw.js: ${f} fehlt`);
for (const f of ['index.html', 'style.css', 'manifest.webmanifest', 'symbol.svg']) as(sw.includes(`'${f}'`));
const ansicht = await fs.readFile(new URL('../js/ansicht.js', import.meta.url), 'utf8');
for (const f of await fs.readdir(new URL('../lib', import.meta.url))) if (!f.startsWith('LICENSE')) as(ansicht.includes(`'lib/${f}'`), `lib/${f} fehlt im Offline-Paket`);
console.log('Offline in Ordnung');
