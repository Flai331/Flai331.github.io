import { karten, bild } from './scryfall.js';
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
  b.addEventListener('close', () => { const f = beimZu; beimZu = null; f?.(); });
}
/** Kartenbild mit Name darunter, falls das Bild nicht lädt */
export const kbild = (id, gross = 'normal', rueck, name) => { const k = karten.get(id); return `<span class="kb"><i>${esc(name || k?.name || tx('Karte'))}</i>${id ? `<img alt="" loading="lazy" draggable="false" src="${bild(id, gross, rueck && k?.rueck ? 'back' : 'front')}">` : ''}</span>`; };
// fehlende Bilder ausblenden, dann ist der Name zu sehen
document.addEventListener('error', e => { if (e.target.matches?.('.kb img')) e.target.style.display = 'none'; }, true);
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
