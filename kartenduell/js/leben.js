// Oberfläche des Lebenszählers: ein Handy in der Mitte, Felder ringsum. Die Regeln stehen in zaehler.js.
import { hol, leg } from './speicher.js';
import * as Z from './zaehler.js';
import * as B from './bilanz.js';
import { effekt, an as effekteAn, schalte } from './effekte.js';
import { zufall } from './tisch.js';
import { tx } from './i18n.js';
import { $, esc, melde, zeigBlatt, schliess, wach } from './ui.js';

let S = null, app;   // S: Stand des Zählers; app = {decks(), zeig()}
const el = () => $('#zaehler'), sichern = () => leg('zaehler', S).catch(() => {});
const name = i => S.spieler[i].name || tx('Spieler {n}', { n: i + 1 });
const GRUND = () => ({ leben: tx('keine Leben'), chef: tx('21 Kommandeursschaden'), gift: tx('10 Gift') });
export async function start(a) { app = a; S = await hol('zaehler', null).catch(() => null); if (S?.offen) oeffne(); }

export const feld = () => `<div class="feld"><h2>${tx('Lebenszähler')}</h2><p class="klein">${tx('Ein Handy in der Mitte des Tisches zählt für bis zu acht Leute, mit allen Commander-Zählern.')}</p><div class="reihe"><button class="haupt" data-a="zaehlerAuf">${S ? tx('Weiterzählen') : tx('Lebenszähler öffnen')}</button>${S ? `<button data-a="zaehlerNeu">${tx('Neu einrichten')}</button>` : ''}</div></div>`;

function oeffne() { S.offen = true; sichern(); male(); el().hidden = false; wach(); }
export function zu() { if (S) { S.offen = false; sichern(); } halte.alle(); el().hidden = true; wach(); app.zeig(); }

/** Spielerzahl, Startleben, Namen und Decks */
function einrichten() {
  const alt = S?.spieler || [], decks = app.decks();
  let n = alt.length || 2, start = S?.start || 20;
  const namen = alt.map(p => p.name), wahl = alt.map(p => p.deck);
  const lies = () => { for (const x of $('#blatt').querySelectorAll('[data-sn]')) namen[+x.dataset.sn] = x.value.trim(); for (const x of $('#blatt').querySelectorAll('[data-sd]')) wahl[+x.dataset.sd] = x.value; };
  const mal = () => {
    const knopf = (b, w, text, an) => `<button data-b="${b}" data-w="${w}" class="${an ? 'an' : ''}" aria-pressed="${an}">${text}</button>`, eigen = ![20, 30, 40].includes(start);
    zeigBlatt(`<h2>${tx('Lebenszähler')}</h2><h3>${tx('Wie viele Spieler?')}</h3><div class="reihe wahl">${Array.from({ length: Z.MAX_SPIELER }, (_, i) => knopf('n', i + 1, i + 1, n === i + 1)).join('')}</div><h3>${tx('Startleben')}</h3><div class="reihe wahl">${[20, 30, 40].map(v => knopf('l', v, v, start === v)).join('')}</div><label style="margin-top:8px"><span>${tx('Oder eigene Zahl')}</span><input id="zStart" type="number" inputmode="numeric" min="1" max="999" value="${eigen ? start : ''}"></label>
    <label class="hk"><input type="checkbox" id="zAbzug" ${S?.abzug === false ? '' : 'checked'}><span>${tx('Commander-Schaden zieht Leben ab')}</span></label>
    <h3>${tx('Namen und Decks (freiwillig)')}</h3><p class="klein">${tx('Wer ein Deck wählt, bekommt nach dem Spiel einen Sieg oder eine Niederlage in dessen Bilanz.')}</p>${Array.from({ length: n }, (_, i) => `<div class="gegwahl"><input data-sn="${i}" maxlength="20" autocomplete="off" aria-label="${tx('Name von Spieler {n}', { n: i + 1 })}" placeholder="${tx('Spieler {n}', { n: i + 1 })}" value="${esc(namen[i])}"><select data-sd="${i}" aria-label="${tx('Deck von Spieler {n}', { n: i + 1 })}"><option value="">${tx('ohne Deck')}</option>${decks.map(d => `<option value="${d.id}" ${d.id === wahl[i] ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>`).join('')}
    <div class="reihe fuss"><button class="haupt" data-b="los">${tx('Los geht’s')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, {
      n: e => { lies(); const a = abzug(); n = +e.dataset.w; mal(); $('#zAbzug').checked = a; },
      l: e => { lies(); const a = abzug(); start = +e.dataset.w; mal(); $('#zAbzug').checked = a; },
      los: () => {
        lies(); const e = +$('#zStart').value;
        S = Z.neu(n, e >= 1 ? e : start, { namen, decks: wahl, abzug: abzug() }); schliess(); oeffne(); effekt('start');
      },
    });
    $('#zStart').oninput = e => { const v = +e.target.value; if (v >= 1) { start = Z.startLeben(v); for (const b of $('#blatt').querySelectorAll('[data-b=l]')) b.classList.toggle('an', +b.dataset.w === start); } };
  };
  const abzug = () => $('#zAbzug').checked;
  mal();
}

// ---- Zeichnen ----
const zeichen = i => { const p = S.spieler[i], chef = Math.max(0, ...Object.values(p.chef)), grund = Z.verloren(p);
  return [grund ? `${tx('ausgeschieden')}: ${GRUND()[grund]}` : '', S.monarch === i ? tx('Monarch') : '', S.init === i ? tx('Initiative') : '', chef ? `${tx('Komm.')} ${chef}` : '', p.gift ? `${tx('Gift')} ${p.gift}` : '', p.steuer ? `${tx('Steuer')} ${p.steuer}` : '', p.erfahrung ? `${tx('Erf.')} ${p.erfahrung}` : '', p.energie ? `${tx('Energie')} ${p.energie}` : ''].filter(Boolean).join(' · '); };
const kachel = (i, dreh) => `<div class="zf ${dreh ? 'dreh' : ''}" data-i="${i}"><button class="zb" data-z="-1" aria-label="${esc(tx('{name}: ein Leben weniger', { name: name(i) }))}">−</button><div class="zm"><b class="zn">${esc(name(i))}</b><span class="zl" aria-live="polite"></span><small class="zs"></small><button class="zc" data-a="zZaehler" data-i="${i}">${tx('Zähler')}</button></div><button class="zb" data-z="1" aria-label="${esc(tx('{name}: ein Leben mehr', { name: name(i) }))}">+</button></div>`;
const haelfte = (l, dreh) => l.length ? `<div class="zh" style="flex:${Math.ceil(l.length / 2)}">${l.map(i => kachel(i, dreh)).join('')}</div>` : '';
function male() {
  const { oben, unten } = Z.sitze(S.spieler.length);
  el().className = `n${S.spieler.length}`;
  el().innerHTML = `${haelfte(oben, true)}<div class="zbar"><button data-a="zaehlerZu">${tx('Zurück')}</button><button data-a="zWuerfeln">${tx('Startspieler')}</button><button data-a="zEnde">${tx('Spielende')}</button><button data-a="zMenue" aria-label="${tx('Menü')}">☰</button></div>${haelfte(unten, false)}`;
  frisch();
}
function frisch() {
  for (const k of el().querySelectorAll('.zf')) {
    const i = +k.dataset.i, p = S.spieler[i], aus = !!Z.verloren(p);
    k.querySelector('.zl').textContent = p.leben; k.querySelector('.zs').textContent = zeichen(i);
    k.classList.toggle('tot', aus); k.classList.toggle('sieger', Z.sieger(S) === i);
  }
}

// ---- Ändern ----
let schaden = [], bald = 0;
/** eine Änderung ausführen, anzeigen und auf Ausscheiden und Sieg achten */
function tu(i, f) {
  const p = S.spieler[i], vorher = p.leben, war = Z.verloren(p), sieg = Z.sieger(S);
  f(); sichern(); frisch();
  const jetzt = Z.verloren(p), s = schaden[i] ||= { n: 0 };
  s.n = Math.max(0, s.n + vorher - p.leben); clearTimeout(s.t); s.t = setTimeout(() => { s.n = 0; }, 900);
  if (jetzt && !war) effekt('aus'); else if (s.n >= 5 && vorher > p.leben) { effekt('schaden'); s.n = -999; }
  if (Z.sieger(S) !== sieg) { clearTimeout(bald); bald = setTimeout(pruefeSieg, 900); }
}
/** Bilanz an den Stand anpassen: Sieger festhalten oder ein zurückgenommenes Ergebnis löschen */
function buche(gewinner) { B.merke(S.partie, gewinner < 0 ? [] : B.eintraege(S.partie, 'zaehler', S.spieler.map((p, i) => ({ deck: p.deck, sieg: i === gewinner })))); }
function pruefeSieg() {
  const w = Z.sieger(S); buche(w); if (w < 0 || el().hidden) return;
  halte.alle(); effekt('sieg');
  zeigBlatt(`<h2>${esc(tx('{name} gewinnt!', { name: name(w) }))}</h2>${S.spieler.some(p => p.deck) ? `<p>${tx('Das Ergebnis steht in der Bilanz der Decks.')}</p>` : ''}<div class="reihe"><button class="haupt" data-b="neu">${tx('Neues Spiel')}</button><button data-b="zu">${tx('Weiterzählen')}</button></div>`, { neu: () => { schliess(); nochmal(); } });
  dreheBlatt(w);
}
const dreheBlatt = i => $('#blatt').classList.toggle('kopfueber', Z.sitze(S.spieler.length).oben.includes(i));
function nochmal() {
  S = Z.neu(S.spieler.length, S.start, { namen: S.spieler.map(p => p.name), decks: S.spieler.map(p => p.deck), abzug: S.abzug });
  oeffne(); effekt('start');
}

/** halten zählt weiter und wird schneller; mehrere Finger gleichzeitig gehen */
const halte = {
  l: new Map(),
  los(e, b) {
    const i = +b.closest('.zf').dataset.i, d = +b.dataset.z, schritt = () => tu(i, () => Z.aendere(S, i, 'leben', d));
    halte.ende(e.pointerId); schritt();
    let n = 0; const weiter = () => { schritt(); n++; halte.l.set(e.pointerId, setTimeout(weiter, n < 8 ? 160 : n < 20 ? 90 : 45)); };
    halte.l.set(e.pointerId, setTimeout(weiter, 450));
  },
  ende(id) { clearTimeout(halte.l.get(id)); halte.l.delete(id); },
  alle() { for (const id of [...halte.l.keys()]) halte.ende(id); },
};
if (typeof document !== 'undefined') {
  const z = el();
  z.addEventListener('pointerdown', e => { const b = e.target.closest('.zb'); if (b && e.button === 0) halte.los(e, b); });
  for (const art of ['pointerup', 'pointercancel']) addEventListener(art, e => halte.ende(e.pointerId));
  z.addEventListener('pointerout', e => { if (e.target.closest('.zb')) halte.ende(e.pointerId); });
  z.addEventListener('contextmenu', e => e.preventDefault());
  z.addEventListener('click', e => { const b = e.target.closest('.zb'); if (b && !e.detail) { const i = +b.closest('.zf').dataset.i; tu(i, () => Z.aendere(S, i, 'leben', +b.dataset.z)); } });   // Tastatur
  addEventListener('blur', () => halte.alle());
}

// ---- Commander-Zähler eines Spielers ----
function zaehlerBlatt(i) {
  const p = S.spieler[i];
  const zeile = (titel, wert, k, von = '') => `<div class="zaehl"><span>${titel}</span><button data-b="z" data-k="${k}" data-v="${von}" data-d="-1" aria-label="${titel}: ${tx('weniger')}">−</button><b>${wert}</b><button data-b="z" data-k="${k}" data-v="${von}" data-d="1" aria-label="${titel}: ${tx('mehr')}">+</button></div>`;
  const marke = (w, titel) => `<button data-b="k" data-w="${w}" class="${S[w] === i ? 'an' : ''}" aria-pressed="${S[w] === i}">${titel}</button>`;
  const mal = () => {
    const oben = $('#blatt').scrollTop;
    zeigBlatt(`<h2>${esc(name(i))}: ${p.leben} ${tx('Leben')}</h2>${S.spieler.length > 1 ? `<h3>${tx('Commander-Schaden von')}</h3>${S.spieler.map((_, j) => j === i ? '' : zeile(esc(name(j)), p.chef[j] || 0, 'chef', j)).join('')}<p class="klein">${S.abzug ? tx('Ab 21 von einem Gegner verloren. Zählt auch vom Leben ab.') : tx('Ab 21 von einem Gegner verloren. Das Leben änderst du selbst.')}</p>` : ''}<h3>${tx('Marken')}</h3>${zeile(tx('Gift (10 verliert)'), p.gift, 'gift')}${zeile(tx('Kommandeur-Steuer'), p.steuer, 'steuer')}${zeile(tx('Erfahrung'), p.erfahrung, 'erfahrung')}${zeile(tx('Energie'), p.energie, 'energie')}<div class="reihe">${marke('monarch', tx('Monarch'))}${marke('init', tx('Initiative'))}</div><div class="reihe fuss"><button class="haupt" data-b="zu">${tx('Fertig')}</button></div>`, {
      z: e => { tu(i, () => Z.aendere(S, i, e.dataset.k, +e.dataset.d, e.dataset.v === '' ? undefined : +e.dataset.v)); mal(); },
      k: e => { tu(i, () => Z.krone(S, e.dataset.w, i)); mal(); },
    });
    dreheBlatt(i); $('#blatt').scrollTop = oben;
  };
  mal();
}

/** Startspieler auslosen: ein Licht läuft um den Tisch */
let los = 0;
function wuerfeln() {
  const n = S.spieler.length, ziel = zufall(n), schritte = n * 3 + ziel; let i = 0;
  clearTimeout(los); effekt('start');
  const takt = () => {
    for (const k of el().querySelectorAll('.zf')) k.classList.toggle('licht', +k.dataset.i === i % n);
    if (i++ < schritte && !el().hidden) { los = setTimeout(takt, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 60 + (i > schritte - 5 ? (5 - (schritte - i)) * 45 : 0)); return; }
    melde(tx('{name} beginnt.', { name: name(ziel) }), 5000);
    los = setTimeout(() => el().querySelectorAll('.licht').forEach(k => k.classList.remove('licht')), 2500);
  };
  takt();
}
function ende() {
  const buchen = (w, text) => { buche(w); schliess(); if (w >= 0) effekt('sieg'); melde(text); };
  if (S.spieler.length === 1) return zeigBlatt(`<h2>${tx('Wie ging es aus?')}</h2><div class="reihe"><button class="haupt" data-b="g">${tx('Gewonnen')}</button><button data-b="v">${tx('Verloren')}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { g: () => buchen(0, tx('Ergebnis gespeichert.')), v: () => { B.merke(S.partie, B.eintraege(S.partie, 'zaehler', [{ deck: S.spieler[0].deck, sieg: false }])); schliess(); melde(tx('Ergebnis gespeichert.')); } });
  zeigBlatt(`<h2>${tx('Wer hat gewonnen?')}</h2>${S.spieler.some(p => p.deck) ? '' : `<p class="klein">${tx('Ohne gewählte Decks wird nichts in der Bilanz gespeichert.')}</p>`}<div class="reihe">${S.spieler.map((_, i) => `<button data-b="w" data-i="${i}">${esc(name(i))}</button>`).join('')}<button data-b="zu">${tx('Abbrechen')}</button></div>`, { w: e => { const w = +e.dataset.i; buchen(w, S.spieler.some(p => p.deck) ? tx('Ergebnis gespeichert.') : tx('{name} gewinnt!', { name: name(w) })); } });
}
function menue() {
  zeigBlatt(`<h2>${tx('Menü')}</h2><div class="reihe"><button class="haupt" data-b="nochmal">${tx('Neues Spiel, gleiche Leute')}</button><button data-b="neu">${tx('Neu einrichten')}</button><button data-b="fx" class="${effekteAn() ? 'an' : ''}" aria-pressed="${effekteAn()}">${effekteAn() ? tx('Effekte an') : tx('Effekte aus')}</button><button data-b="zu">${tx('Fertig')}</button></div>`, { nochmal: () => { schliess(); nochmal(); }, neu: einrichten, fx: () => { schalte(!effekteAn()); menue(); } });
}

export const TUN = { zaehlerAuf: () => S ? oeffne() : einrichten(), zaehlerNeu: einrichten, zaehlerZu: zu, zZaehler: e => zaehlerBlatt(+e.dataset.i), zWuerfeln: wuerfeln, zEnde: ende, zMenue: menue };
