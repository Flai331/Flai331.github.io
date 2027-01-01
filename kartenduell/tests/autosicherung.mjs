// Automatische Sicherung mit nachgebauter GitHub-API: Überschreibschutz, Konflikte, Token nur als Kopfzeile.
import as from 'node:assert';
import { erzeuge, umfang, geschrumpft } from '../js/autosicherung.js';
import { schreibe, lies as pruefe } from '../js/sicherung.js';

const TOKEN = 'github_pat_GEHEIM1234567890', REPO = 'jemand/karten';
const id = n => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const karte = (n, i = 1) => ({ id: id(i), n, foil: false });

const hub = { privat: true, datei: null, nr: 0, anfragen: [], status: 0, netz: true, dazwischen: null, gross: false, commits: 0 };
const antwort = (status, body) => new Response(JSON.stringify(body), { status });
async function holen(url, opt = {}) {
  hub.anfragen.push({ url, opt });
  if (!hub.netz) throw TypeError('offline');
  if (hub.status) return antwort(hub.status, { message: 'geheim ' + TOKEN });
  const u = new URL(url); as.equal(u.origin, 'https://api.github.com'); as(!url.includes(TOKEN));
  as.equal(opt.headers.Authorization, 'Bearer ' + TOKEN);
  if (u.pathname === `/repos/${REPO}`) return antwort(200, { private: hub.privat });
  if (u.pathname.startsWith(`/repos/${REPO}/git/blobs/`)) return antwort(200, { encoding: 'base64', content: hub.datei.content });
  as.equal(u.pathname, `/repos/${REPO}/contents/kartenduell-sicherung.json`);
  if (opt.method === 'PUT') {
    const b = JSON.parse(opt.body); as(!Buffer.from(b.content, 'base64').toString().includes(TOKEN)); as(!opt.body.includes(TOKEN));
    if (hub.dazwischen) { hub.dazwischen(); hub.dazwischen = null; }
    if (hub.datei && b.sha !== hub.datei.sha) return antwort(hub.datei && b.sha ? 409 : 422, {});
    hub.datei = { content: b.content, sha: 'sha' + ++hub.nr }; hub.commits++;
    return antwort(200, { content: { sha: hub.datei.sha } });
  }
  if (!hub.datei) return antwort(404, {});
  return antwort(200, hub.gross ? { sha: hub.datei.sha, encoding: 'none', content: '' } : { sha: hub.datei.sha, encoding: 'base64', content: hub.datei.content });
}
const inHub = () => Buffer.from(hub.datei.content, 'base64').toString();

function geraet(opt = {}) {
  const kv = new Map(), g = { bestand: { sammlung: [], decks: [], opt: {}, name: 'Jürgen', bilanz: [] }, dateien: [], ok: true, kv };
  g.a = erzeuge({
    lies: async () => schreibe(g.bestand), holen, hol: async (k, s) => kv.has(k) ? structuredClone(kv.get(k)) : s, leg: async (k, v) => kv.set(k, structuredClone(v)),
    huelle: () => opt.app ? { autoSichern: (n, t) => { if (g.ok) g.dateien.push([n, t]); return g.ok; } } : null, pause: 5,
  });
  return g;
}
const code = e => e?.code;

as.deepEqual(umfang({ sammlung: [karte(3), karte(2)], decks: [{ karten: [karte(4)] }] }), { karten: 9, decks: 1 });
as(geschrumpft({ karten: 100, decks: 0 }, { karten: 49, decks: 0 })); as(!geschrumpft({ karten: 100, decks: 0 }, { karten: 60, decks: 0 }));
as(!geschrumpft({ karten: 5, decks: 0 }, { karten: 1, decks: 0 })); as(geschrumpft({ karten: 9, decks: 4 }, { karten: 9, decks: 1 }));

// Einrichten: Eingaben, öffentlich abgelehnt
const a = geraet(); await a.a.start(); a.bestand.sammlung = [karte(100)];
as.equal(code(await a.a.einrichten('kaputt', TOKEN)), 'form'); as.equal(code(await a.a.einrichten('x/..', TOKEN)), 'form');
as.equal(code(await a.a.einrichten(REPO, 'mit leer zeichen und\nzeile')), 'formToken'); as.equal(hub.anfragen.length, 0);
hub.privat = false; as.equal(code(await a.a.einrichten(REPO, TOKEN)), 'oeffentlich'); as.equal(a.a.z().gh, null); as.equal(hub.datei, null); hub.privat = true;
as.equal(code(await a.a.einrichten(`https://github.com/${REPO}.git`, TOKEN)), 'ok'); as.equal(hub.commits, 1);
as(!inHub().includes(TOKEN)); as.equal(pruefe(inHub()).sammlung[0].n, 100); as(inHub().includes('Jürgen'), 'Umlaute bleiben');

// nur bei Änderung
let vor = hub.anfragen.length; await a.a.nachholen(); as.equal(hub.anfragen.length, vor, 'unverändert: keine Anfrage');
as.equal(code(await a.a.jetztSichern()), 'ok'); as.equal(hub.commits, 1, 'gleicher Inhalt: kein neuer Stand');
a.bestand.sammlung = [karte(101)]; a.a.geaendert(); a.a.geaendert(); await new Promise(r => setTimeout(r, 60)); as.equal(hub.commits, 2, 'gebündelt');
// nachträglich öffentlich: nichts mehr hochladen
a.bestand.sammlung = [karte(102)]; hub.privat = false; as.equal(code(await a.a.jetztSichern()), 'oeffentlich'); as.equal(hub.commits, 2); hub.privat = true;
await a.a.nachholen(); as.equal(hub.commits, 3);
const gut = inHub();

// leerer und frisch installierter Bestand
a.bestand.sammlung = []; await a.a.nachholen(); as.equal(code(await a.a.jetztSichern(true)), 'leer'); as.equal(inHub(), gut, 'leer überschreibt nie');
const neu = geraet(); await neu.a.start();
let e = await neu.a.einrichten(REPO, TOKEN); as.equal(code(e), 'leer'); as.equal(e.da, true); as.equal(inHub(), gut);
neu.bestand.sammlung = [karte(2, 5)]; await neu.a.nachholen(); as.equal(code(neu.a.z().gh.stand), 'fremd'); as.equal(inHub(), gut, 'fremde Sicherung bleibt');
as.equal(code(await neu.a.jetztSichern()), 'fremd'); as.equal(inHub(), gut);

// Wiederherstellen übernimmt den Stand
const f = await neu.a.fern(); as.equal(f.text, gut); neu.bestand = { ...pruefe(f.text) }; await neu.a.uebernommen(f.sha);
neu.bestand.sammlung.push(karte(1, 7)); await neu.a.nachholen(); as.equal(code(neu.a.z().gh.stand), 'ok'); as.equal(pruefe(inHub()).sammlung.length, 2);

// stark geschrumpft: nicht still, bewusst schon
const voll = inHub(); neu.bestand.sammlung = [karte(3)]; await neu.a.nachholen();
as.equal(code(neu.a.z().gh.stand), 'weniger'); as.equal(neu.a.z().gh.stand.fern.karten, 103); as.equal(inHub(), voll);
as.equal(code(await neu.a.jetztSichern(true)), 'ok'); as.equal(pruefe(inHub()).sammlung[0].n, 3);

// Konflikt: zwischen Lesen und Schreiben ändert sich die Datei
neu.bestand.sammlung = [karte(4)];
hub.dazwischen = () => { hub.datei = { content: Buffer.from(gut).toString('base64'), sha: 'anders' }; };
as.equal(code(await neu.a.jetztSichern()), 'fremd'); as.equal(inHub(), gut, 'nichts zerstört');
// kaputte Datei im Repository zählt als fremd
hub.datei = { content: Buffer.from('kein json').toString('base64'), sha: 'kaputt' }; as.equal(code(await neu.a.jetztSichern()), 'fremd');
// große Datei kommt über die Blob-Schnittstelle
hub.datei = { content: Buffer.from(gut).toString('base64'), sha: 'gross' }; hub.gross = true; as.equal((await neu.a.fern()).text, gut); hub.gross = false;

// Fehler: nur Kurzzeichen, nie das Token
for (const [status, soll] of [[401, 'token'], [403, 'rechte'], [404, 'repo'], [500, 'http']]) {
  hub.status = status; e = await neu.a.jetztSichern(); as.equal(code(e), soll); as(!JSON.stringify(e).includes(TOKEN));
}
hub.status = 0; hub.netz = false; as.equal(code(await neu.a.jetztSichern()), 'netz'); hub.netz = true;
as(!JSON.stringify(neu.a.z().gh.stand).includes(TOKEN)); as(!schreibe(neu.bestand).includes(TOKEN));
as(hub.anfragen.every(x => x.url.startsWith('https://api.github.com/')));

// Trennen: Token weg, keine Anfragen mehr
await neu.a.trennen(); as(!JSON.stringify([...neu.kv]).includes(TOKEN)); vor = hub.anfragen.length; neu.bestand.sammlung = [karte(9)]; await neu.a.nachholen(); as.equal(hub.anfragen.length, vor); as.equal(await neu.a.fern(), null);

// Handy
const h = geraet({ app: true }); await h.a.start();
await h.a.nachholen(); as.equal(h.dateien.length, 0, 'leer schreibt nie'); as.equal(code(await h.a.aufsHandy(true)), 'leer');
h.bestand.sammlung = [karte(50)]; await h.a.nachholen(); as.equal(h.dateien.length, 1); as.equal(h.dateien[0][0], 'kartenduell-sicherung.json');
await h.a.nachholen(); as.equal(h.dateien.length, 1, 'unverändert');
h.bestand.sammlung = [karte(5)]; await h.a.nachholen(); as.equal(h.dateien.length, 1); as.equal(code(h.a.z().handy.stand), 'weniger');
as.equal(code(await h.a.aufsHandy(true)), 'ok'); as.equal(h.dateien.length, 2);
h.ok = false; h.bestand.sammlung = [karte(6)]; as.equal(code(await h.a.aufsHandy()), 'schreib'); h.ok = true; await h.a.nachholen(); as.equal(h.dateien.length, 3, 'wird nachgeholt');
const browser = geraet(); await browser.a.start(); browser.bestand.sammlung = [karte(1)]; as.equal(await browser.a.aufsHandy(), null); await browser.a.nachholen();

console.log('Automatische Sicherung in Ordnung');
