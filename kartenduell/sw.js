// Eigene Dateien: erst Netz, sonst Speicher. Die App selbst liegt ab der Installation bereit.
// Kartenbilder ändern sich praktisch nie: einmal gesehene kommen aus dem Speicher, auch ohne Netz.
// Die großen Dateien in lib/ ändern sich nicht, kommen aus dem Speicher und werden vom Offline-Paket mitgeladen.
const V = 'kartenduell-2.8', LIB = 'kartenduell-lib', BILDER = 'kartenduell-bilder', MAX_BILDER = 1000;
const DATEIEN = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'symbol.svg', 'symbol-192.png', 'symbol-512.png',
  ...['aktionen', 'ansicht', 'app', 'aufgaben', 'autosicherung', 'autoui', 'bedarf', 'bilanz', 'bildhash', 'compdecks', 'computer', 'deutsch', 'effekte', 'en', 'erklaerui', 'erklaerung', 'faecher', 'i18n', 'jsonstrom', 'kamera', 'kartentext', 'leben', 'lesen', 'listen', 'namen', 'netz', 'offline', 'regeln', 'sammlung', 'scryfall', 'sicherung', 'speicher', 'spiel', 'texte', 'tisch', 'ui', 'update', 'wirken', 'woerter', 'woerterbuch', 'zaehler', 'zugregeln'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(DATEIEN.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('kartenduell-') && k !== V && k !== LIB && k !== BILDER).map(k => caches.delete(k)))).then(() => clients.claim())));
/** mit CORS geholt, sonst rechnet der Browser jedes Bild mit mehreren MB an */
async function kartenbild(e) {
  const c = await caches.open(BILDER), da = await c.match(e.request.url); if (da) return da;
  const r = await fetch(e.request.url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) { const k = r.clone(); e.waitUntil(c.put(e.request.url, k).then(() => c.keys()).then(l => l.length > MAX_BILDER && Promise.all(l.slice(0, 100).map(q => c.delete(q)))).catch(() => {})); }
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method === 'GET' && u.origin === 'https://cards.scryfall.io' && e.request.destination === 'image') return e.respondWith(kartenbild(e));
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope) || u.pathname.endsWith('/version.json')) return;   // Version immer frisch
  const lib = u.pathname.includes('/lib/');
  const netz = () => fetch(e.request, lib ? {} : { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(lib ? LIB : V).then(c => c.put(e.request, k))); } return r; });
  e.respondWith(lib ? caches.match(e.request).then(r => r || netz()) : netz().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
