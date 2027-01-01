// Update-Suche ohne Oberfläche. Bei jeder Veröffentlichung VERSION, version.json und V in sw.js gemeinsam hochzählen (tests/update.mjs prüft das).
export const VERSION = '2.2';
export const neuer = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true }) > 0;
/** veröffentlichte Version, am Zwischenspeicher vorbei; wirft ohne Netz */
export async function hole(holen = fetch) {
  const r = await holen('version.json?t=' + Date.now(), { cache: 'no-store' });
  const v = r.ok ? (await r.json())?.version : null;
  if (!/^\d+(\.\d+)*$/.test(v)) throw Error('version.json');
  return v;
}
/** nur den Datei-Speicher dieser App überschreiben; lib/, IndexedDB und andere Apps derselben Adresse bleiben */
export async function erneuere(speicher, holen = fetch) {
  for (const name of (await speicher.keys()).filter(k => /^kartenduell-\d/.test(k))) {
    const c = await speicher.open(name);
    await Promise.all((await c.keys()).map(async q => { try { const r = await holen(q.url, { cache: 'reload' }); if (r.ok) await c.put(q, r); } catch { /* alter Stand bleibt */ } }));
  }
}
