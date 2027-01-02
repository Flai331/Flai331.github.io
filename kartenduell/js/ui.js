import { karten, bild } from './scryfall.js';
import * as D from './deutsch.js';
import { tx, ORT } from './i18n.js';
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let zeit;
export function melde(t, ms = 3500) { const m = $('#meldung'); m.textContent = t; m.hidden = false; clearTimeout(zeit); zeit = setTimeout(() => { m.hidden = true; }, ms); }
const blatt = () => $('#blatt'); let beimZu = null;
/** Blatt von unten; tun: {aktion(el, ereignis)} */
export function zeigBlatt(html, tun = {}, zu) { const b = blatt(); b.tun = tun; b.className = ''; beimZu = zu || null; $('#blattInhalt').innerHTML = html; if (!b.open) b.showModal(); b.scrollTop = 0; return $('#blattInhalt'); }
export const schliess = () => { if (blatt().open) blatt().close(); };
export function blattStart() {
  const b = blatt();
  b.addEventListener('click', e => { if (Date.now() < +b.dataset.ab) return; if (e.target === b) return schliess(); const k = e.target.closest('[data-b]'); if (!k || k.disabled) return; if (k.dataset.b === 'zu') return schliess(); b.tun[k.dataset.b]?.(k, e); });
  b.addEventListener('close', () => { if (b.open) return; const f = beimZu; beimZu = null; f?.(); });
}
/** Adresse des Kartenbilds: deutscher Druck, wenn es ihn gibt; echt: nur das Bild genau dieses Drucks */
function bildQuelle(id, gross, hinten, echt) { const d = D.de(id), nimm = d?.b && !(hinten && !d.r) && !(echt && d.fremd); return bild(nimm ? d.b : id, gross, hinten ? 'back' : 'front'); }
/** Kartenname als HTML; wird ausgetauscht, sobald der deutsche Name da ist */
export const kname = (k, sonst = '') => k ? `<span data-kn="${esc(k.id)}">${esc(D.zeigName(k))}</span>` : esc(sonst);
/** Kartenbild mit Name darunter, falls das Bild nicht lädt */
export const kbild = (id, gross = 'normal', rueck, name, echt) => {
  const k = karten.get(id), hinten = !!(rueck && k?.rueck); if (id) D.wuensche([id], true);
  return `<span class="kb"><i>${name || !k ? esc(name || tx('Karte')) : kname(k)}</i>${id ? `<img alt="" loading="lazy" draggable="false" data-k="${esc(id)}" data-g="${gross}"${hinten ? ' data-h="1"' : ''}${echt ? ' data-echt="1"' : ''} src="${bildQuelle(id, gross, hinten, echt)}">` : ''}</span>`;
};
/** deutsche Angaben sind da: an Ort und Stelle austauschen. Ein schon sichtbares Bild bleibt stehen, bis das neue geladen ist */
D.beiNeu(ids => {
  for (const e of document.querySelectorAll('[data-kn]')) if (ids.has(e.dataset.kn) && D.nameDe(e.dataset.kn)) e.textContent = D.nameDe(e.dataset.kn);
  for (const e of document.querySelectorAll('img[data-k]')) {
    const { k, g, h, echt } = e.dataset; if (!ids.has(k)) continue;
    const neu = bildQuelle(k, g, h, echt); if (e.src === neu) continue;
    const tausch = () => { e.src = neu; e.style.display = ''; };
    if (e.complete && e.naturalWidth) { const v = new Image(); v.onload = () => { if (e.isConnected) tausch(); }; v.src = neu; } else tausch();
  }
});
// fehlt das deutsche Bild (zum Beispiel ohne Netz), das eigene nehmen; fehlt auch das, ist der Name zu sehen
document.addEventListener('error', e => { const t = e.target; if (!t.matches?.('.kb img')) return; const { k, g, h } = t.dataset, eigen = k && bild(k, g, h ? 'back' : 'front'); if (eigen && t.src !== eigen) t.src = eigen; else t.style.display = 'none'; }, true);
// Manafarben auf Deutsch: Weiß, Blau, Schwarz, Rot, Grün
const FARBNAME = { W: tx('Weiß'), U: tx('Blau'), B: tx('Schwarz'), R: tx('Rot'), G: tx('Grün') };
export const mana = s => esc(s).replace(/\{([^}]+)\}/g, (_, m) => FARBNAME[m] ? `<b class="ma ma-${m}">${FARBNAME[m]}</b>` : `<b class="ma ma-x">${m.replace(/[WUBRG]/g, f => FARBNAME[f])}</b>`);
export const mz = (n, e, m) => `${n.toLocaleString(ORT)} ${n === 1 ? e : m}`;
export const mzk = n => n === 1 ? tx('1 Karte') : tx('{n} Karten', { n: n.toLocaleString(ORT) });
/** Bildschirm anlassen, solange Tisch oder Lebenszähler offen sind */
let sperre = null;
const offen = () => ['#tisch', '#zaehler'].some(s => !$(s).hidden);
export async function wach() {
  const an = offen(); window.KartenduellApp?.wach(an);
  if (!an) { sperre?.release?.(); sperre = null; return; }
  try { const s = await navigator.wakeLock?.request('screen'); if (offen()) { sperre?.release?.(); sperre = s; } else s?.release(); } catch { /* nicht überall möglich */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && offen()) wach(); });
export async function kopier(t) { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
