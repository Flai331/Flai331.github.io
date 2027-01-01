// Kleiner Schlüssel-Wert-Speicher in IndexedDB. Alles bleibt auf dem Gerät.
let db;
const auf = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open('kartenduell', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const tu = async (art, f) => {
  const d = await auf();
  return new Promise((ok, no) => {
    const t = d.transaction('kv', art), r = f(t.objectStore('kv'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};
export const hol = async (k, sonst) => (await tu('readonly', s => s.get(k))) ?? sonst;
const hoerer = [];
/** f(schluessel) nach jedem gespeicherten Wert */
export const beiAenderung = f => hoerer.push(f);
export const leg = (k, v) => tu('readwrite', s => s.put(v, k)).then(r => { for (const f of hoerer) f(k); return r; });
