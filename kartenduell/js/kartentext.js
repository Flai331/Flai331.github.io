// Kartentext unter dem großen Bild: deutsch, wenn es ihn gibt, sonst englisch mit antippbaren Wörtern. Das Wörterbuch wird erst dann geladen.
import { karten as K, UUID, sorgeFuer } from './scryfall.js';
import * as D from './deutsch.js';
import { tx, SPRACHE } from './i18n.js';
import { $, esc, mana } from './ui.js';

/** Platzhalter; gefüllt wird er, sobald er im Blatt steht */
export const kartentext = id => UUID.test(id || '') ? `<div class="ktext" data-kid="${id}"></div>` : '';

const EN = SPRACHE === 'en';
/** deutscher Text; eine Seite, zu der er fehlt, bleibt englisch */
const deutsch = (k, d) => D.seitenEn(k).map((e, i, alle) => { const s = d.s[i] || {}, t = s.x ?? e.x; return `${alle.length > 1 ? `<h3>${esc(s.n || e.n)}</h3>` : ''}<p class="typzeile">${esc(s.t || e.t)}</p>${t.split('\n').filter(Boolean).map(z => `<p>${mana(z)}</p>`).join('')}`; }).join('');
const wechsel = (nach, t) => `<button class="ksprache" data-nach="${nach}">${t}</button>`;
const hinweis = t => `<p class="klein">${t}</p>`;
async function fuelle(el) {
  const id = el.dataset.kid, da = () => typeof K.get(id)?.text === 'string';
  if (!da()) {
    el.innerHTML = hinweis(tx('Kartentext wird geladen …'));
    await sorgeFuer([id]).catch(() => {});
    if (!da()) { el.innerHTML = hinweis(tx('Kartentext nicht verfügbar. Dafür braucht die App Netz.')); return; }
  }
  const k = K.get(id), d = D.de(id), mitDe = !!d?.s.some(x => x.x !== null);
  if (mitDe && el.dataset.sprache !== 'en') { el.innerHTML = deutsch(k, d) + wechsel('en', tx('Englischen Text zeigen')); return; }
  const zurueck = mitDe ? wechsel('de', tx('Deutschen Text zeigen')) : '';
  let W; try { W = await import('./woerter.js'); } catch { el.innerHTML = `<p class="regel">${esc(k.typ)}<br>${mana(k.text)}</p>${zurueck}`; return; }
  const seiten = String(k.name).split(' // '), typen = String(k.typ || '').split(' // '), texte = seiten.length > 1 ? k.text.split('\n\n') : [k.text], namen = W.namenVon(k.name, k.typ);
  el.stuecke = [];
  const stueck = x => {
    if (x.art === 'mana') return mana(x.text);
    const e = x.eintrag;
    if (x.art === 'rest' || (EN && !e?.en)) return esc(x.text);
    const kl = x.art === 'name' ? ' name' : e?.erkl ? ' erkl' : '';
    return `<span class="wo${kl}" role="button" tabindex="0" data-w="${el.stuecke.push(x) - 1}">${esc(x.text)}</span>`;
  };
  const zeile = (s, kl = '') => `<p${kl}>${W.zerlege(s, namen).map(stueck).join('')}</p>`;
  el.innerHTML = hinweis(tx('Tippe ein Wort an, dann steht darunter die Bedeutung.'))
    + seiten.map((n, i) => {
      let t = texte[i] || ''; if (seiten.length > 1 && t.startsWith(`${n}: `)) t = t.slice(n.length + 2);
      return `${seiten.length > 1 ? `<h3>${esc(n)}</h3>` : ''}${zeile(typen[i] || typen[0], ' class="typzeile"')}${t.split('\n').filter(Boolean).map(z => zeile(z)).join('')}`;
    }).join('') + zurueck;
}

function erklaerung(x) {
  const e = x.eintrag;
  if (x.art === 'name') return tx('Name, wird nicht übersetzt.');
  if (x.art === 'pt') return tx('Stärke {a}, Widerstandskraft {b}', { a: x.a, b: x.b });
  if (!e) return tx('nicht im Wörterbuch');
  if (EN) return esc(e.en);
  return `${esc(e.de)}${e.grund !== x.text.toLowerCase() ? ` <small>(${esc(e.grund)})</small>` : ''}${e.erkl ? `<br><small>${esc(e.erkl)}</small>` : ''}`;
}
function tippe(w) {
  const el = w.closest('.ktext'), war = w.classList.contains('an');
  el.querySelector('.wzeile')?.remove(); el.querySelector('.wo.an')?.classList.remove('an');
  if (war) return;
  const x = el.stuecke[+w.dataset.w], z = document.createElement('div');
  z.className = 'wzeile'; z.setAttribute('role', 'status'); z.innerHTML = `<b>${esc(x.text)}</b>: ${erklaerung(x)}`;
  w.classList.add('an'); w.closest('p').after(z); z.scrollIntoView({ block: 'nearest' });
}

const blatt = globalThis.document && $('#blattInhalt');
if (blatt) {
  new MutationObserver(() => { for (const el of blatt.querySelectorAll('.ktext:empty')) fuelle(el); }).observe(blatt, { childList: true });
  blatt.addEventListener('click', e => { const w = e.target.closest('.wo'), s = e.target.closest('.ksprache'); if (w) tippe(w); if (s) { const el = s.closest('.ktext'); el.dataset.sprache = s.dataset.nach; fuelle(el); } });
  D.beiNeu(ids => { for (const el of blatt.querySelectorAll('.ktext')) if (ids.has(el.dataset.kid) && D.de(el.dataset.kid) && !el.querySelector('.wo.an')) fuelle(el); });
  blatt.addEventListener('keydown', e => { const w = e.target.closest('.wo'); if (w && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tippe(w); } });
}
