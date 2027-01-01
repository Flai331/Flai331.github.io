// Eigene Dateien: erst Netz, sonst Speicher. Die großen Dateien in lib/ ändern sich nicht und kommen aus dem Speicher.
const V = 'kartenduell-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('kartenduell-') && k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const netz = () => fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(V).then(c => c.put(e.request, k))); } return r; });
  e.respondWith(u.pathname.includes('/lib/') ? caches.match(e.request).then(r => r || netz()) : netz().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
