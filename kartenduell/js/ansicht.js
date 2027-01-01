// Oberfläche für Filter, Einsortieren, Deck-Zusätze und Sicherung. Zustand und Speichern kommen aus app.js.
import { hol, leg } from './speicher.js';
import * as S from './scryfall.js';
import * as SA from './sammlung.js';
import * as F from './faecher.js';
import * as A from './aufgaben.js';
import * as B from './bedarf.js';
import * as SI from './sicherung.js';
import { $, esc, melde, zeigBlatt, schliess, kbild, mz, kopier } from './ui.js';

const K = S.karten, preis = x => S.preis(x.id, x.foil), name = k => k?.druck || k?.name || 'Unbekannte Karte';
const zahl = l => l.reduce((a, x) => a + x.n, 0);
let app, haken = new Set();   // {Z, sichern, zeig, aktDeck, ladeDatei, format}
export const start = a => { app = a; const o = a.Z.opt; o.filter = { ...SA.leererFilter(), ...o.filter }; o.ablage = { ...F.standard(), ...o.ablage }; o.hausregeln ||= []; o.sort ||= 'name'; };
export const verboten = d => new Set(d.ohneHausregeln ? [] : app.Z.opt.hausregeln.map(n => n.toLowerCase()));
export const veraltet = id => { const k = K.get(id); return !k?.legalities || k.rang === undefined; };

// ---- Formate je Karte ----
const FORMATNAMEN = { standard: 'Standard', pioneer: 'Pioneer', modern: 'Modern', legacy: 'Legacy', vintage: 'Vintage', commander: 'Commander', oathbreaker: 'Oathbreaker', brawl: 'Brawl', standardbrawl: 'Standard Brawl', historic: 'Historic', timeless: 'Timeless', alchemy: 'Alchemy', explorer: 'Explorer', gladiator: 'Gladiator', pauper: 'Pauper', paupercommander: 'Pauper Commander', duel: 'Duel Commander', penny: 'Penny Dreadful', premodern: 'Premodern', oldschool: 'Old School', predh: 'PreDH', future: 'Future Standard' };
export function formate(id) {
  if (veraltet(id)) return '<p class="klein">Erlaubte Formate: noch nicht geladen.</p>';
  const l = K.get(id).legalities, zeile = (s, t) => { const n = Object.keys(FORMATNAMEN).filter(f => l[f] === s).map(f => FORMATNAMEN[f]); return n.length ? `<br><b>${t}:</b> ${n.join(', ')}` : ''; };
  return `<p class="klein">${(zeile('legal', 'Erlaubt') + zeile('restricted', 'Eingeschränkt') + zeile('banned', 'Gebannt')).slice(4) || 'In keinem Format erlaubt.'}</p>`;
}

// ---- Filter ----
export const filterKnopf = () => { const n = SA.anzahlFilter(app.Z.opt.filter); return `<button data-a="filterAuf" class="${n ? 'an' : ''}">Filter${n ? ` (${n})` : ''}</button>${n ? '<button data-a="filterWeg">Filter aus</button>' : ''}`; };
function filterAuf() {
  const f = app.Z.opt.filter, sets = new Map(app.Z.sammlung.map(x => K.get(x.id)).filter(Boolean).map(k => [k.set, k.setName]));
  for (const s of f.sets) if (!sets.has(s)) sets.set(s, s.toUpperCase());
  const gruppe = (g, titel, werte) => `<h3>${titel}</h3><div class="reihe wahl">${werte.map(([w, t]) => `<button data-b="w" data-g="${g}" data-w="${esc(w)}" aria-pressed="${f[g].includes(w)}" class="${f[g].includes(w) ? 'an' : ''}">${esc(t)}</button>`).join('')}</div>`;
  zeigBlatt(`<h2>Filter</h2><p class="klein">In einer Gruppe reicht ein Treffer, alle Gruppen müssen zusammen passen.</p>${gruppe('farben', 'Farbe', [...SA.FARBEN, ['M', 'Mehrfarbig'], ['C', 'Farblos']])}${gruppe('passt', 'Passt in ein Deck mit den Farben', SA.FARBEN)}${gruppe('typen', 'Kartentyp', SA.TYPEN)}${gruppe('foil', 'Foil', [['foil', 'Foil'], ['normal', 'Nicht foil']])}${gruppe('zustand', 'Zustand', [...SA.ZUSTAENDE.map(z => [z, z]), ['ohne', 'Ohne Angabe']])}${sets.size ? gruppe('sets', 'Set', [...sets].sort((a, b) => a[1].localeCompare(b[1], 'de'))) : ''}<div class="reihe fuss"><button class="haupt" data-b="zu">Anzeigen</button><button data-b="aus">Zurücksetzen</button></div>`, {
    w: el => { const l = f[el.dataset.g], w = el.dataset.w, i = l.indexOf(w); i < 0 ? l.push(w) : l.splice(i, 1); el.classList.toggle('an', i < 0); el.setAttribute('aria-pressed', i < 0); app.sichern('opt'); app.zeig(); },
    aus: () => { filterWeg(); schliess(); },
  });
}
function filterWeg() { app.Z.opt.filter = SA.leererFilter(); app.sichern('opt'); app.zeig(); }

// ---- Einsortieren ----
const cfg = () => app.Z.opt.ablage;
export const offen = () => zahl(F.plane(app.Z.sammlung, K, cfg(), preis));
const schluessel = t => `${t.i}|${t.fach}`;
const kartenZeile = (t, extra, vorne = '') => { const x = app.Z.sammlung[t.i], k = K.get(x.id); return `<div class="zeile">${vorne}${kbild(x.id, 'small')}<span class="txt">${t.n} × ${esc(name(k))}${x.foil ? ' (Foil)' : ''}${x.proxy ? ' (Proxy)' : ''}<small>${extra}</small></span>${t.vorschlag || t.behalten ? `<button data-a="behalten" data-i="${t.i}">Behalten</button>` : ''}</div>`; };
export function seiteEin() {
  const c = cfg(), l = F.plane(app.Z.sammlung, K, c, preis), besser = F.besserWoanders(app.Z.sammlung, K, c, preis), txt = (a, b) => a.fach.localeCompare(b.fach, 'de', { numeric: true });
  const ohne = app.Z.sammlung.filter(x => !x.fach && !K.has(x.id)).length, sicht = [...l].sort(txt).slice(0, 200);
  haken = new Set([...haken].filter(h => sicht.some(t => schluessel(t) === h)));
  const auswahl = (id, wert, werte) => `<select id="${id}">${Object.entries(werte).map(([k, t]) => `<option value="${k}" ${k === wert ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<div class="feld"><h2>Einsortieren (${zahl(l)})</h2>${sicht.length ? `<p class="klein">Leg jede Karte ins angegebene Fach, hake sie ab und speichere.</p><div class="reihe"><button data-a="alleHaken">Alle abhaken</button><button class="haupt" data-a="hakenSichern">Abgehakte speichern</button></div>` : '<p class="klein">Alles einsortiert.</p>'}
  ${sicht.map(t => kartenZeile(t, `in <b>${esc(t.fach)}</b>${t.vorschlag ? ' · Vorschlag' : ''}`, `<input type="checkbox" data-haken="${esc(schluessel(t))}" aria-label="Einsortiert" ${haken.has(schluessel(t)) ? 'checked' : ''}>`)).join('')}${l.length > 200 ? `<p class="klein">Hier stehen die ersten 200 von ${l.length} Einträgen.</p>` : ''}${ohne ? `<p class="klein">${mz(ohne, 'Eintrag hat', 'Einträge haben')} noch keine Kartendaten.</p>` : ''}</div>
  ${besser.length ? `<div class="feld"><h2>Besser woanders</h2>${besser.slice(0, 100).map(t => kartenZeile({ ...t, behalten: true }, `${esc(t.von)} → <b>${t.fach}</b>`)).join('')}<div class="reihe"><button data-a="besserSichern">Alle als umgeräumt speichern</button></div></div>` : ''}
  <div class="feld"><h2>Ablage einstellen</h2><label><span>System</span>${auswahl('abSystem', c.system, F.SYSTEME)}</label><label><span>Karten pro Fach</span><input id="abProFach" type="number" inputmode="numeric" min="1" max="100000" value="${c.proFach}"></label>
  <label class="hk"><input type="checkbox" id="abOrdner" ${c.ordner ? 'checked' : ''}><span>Teure Karten in den Ordner</span></label>${c.ordner ? `<label><span>Ordner ab (Euro)</span><input id="abAb" type="number" inputmode="decimal" min="0" step="0.5" value="${c.ordnerAb}"></label>` : ''}
  <label class="hk"><input type="checkbox" id="abBulk" ${c.bulk ? 'checked' : ''}><span>Bulk vorschlagen (unter ${S.euro(F.BULK_UNTER)} und selten gespielt)</span></label>
  ${c.behalten.length ? `<button data-a="behaltenWeg">Behalten zurücksetzen (${c.behalten.length})</button>` : ''}</div>`;
}
const setzeSammlung = l => { app.Z.sammlung = l; app.sichern('sammlung'); };
function hakenSichern() {
  const l = F.plane(app.Z.sammlung, K, cfg(), preis).filter(t => haken.has(schluessel(t))); if (!l.length) return melde('Hake zuerst Karten ab.');
  setzeSammlung(F.ablegen(app.Z.sammlung, l)); haken.clear(); app.zeig(); melde(`${mz(zahl(l), 'Karte', 'Karten')} einsortiert.`);
}
/** neue Einstellung; liegen Karten danach woanders, erst die Umräumliste zeigen */
function stelleEin(neu) {
  const c = { ...cfg(), ...neu }, l = F.umraeumen(app.Z.sammlung, K, c), zuege = l.filter(t => t.von !== t.fach);
  const fertig = () => { app.Z.opt.ablage = c; haken.clear(); app.sichern('opt'); app.zeig(); };
  if (!zuege.length) return fertig();
  app.zeig();   // die Auswahl zeigt bis zur Bestätigung den alten Stand
  zeigBlatt(`<h2>Umräumliste</h2><p class="klein">${mz(zahl(zuege), 'Karte wandert', 'Karten wandern')} in ein anderes Fach. Räume um und bestätige dann.</p>${zuege.slice(0, 500).map(t => kartenZeile(t, `${esc(t.von)} → <b>${esc(t.fach)}</b>`)).join('')}${zuege.length > 500 ? `<p class="klein">und ${zuege.length - 500} weitere Einträge</p>` : ''}<div class="reihe fuss"><button class="haupt" data-b="ok">Umgeräumt, übernehmen</button><button data-b="zu">Abbrechen</button></div>`,
    { ok: () => { setzeSammlung(F.ablegen(app.Z.sammlung, l)); schliess(); fertig(); } });
}
function behalten(el) { const k = K.get(app.Z.sammlung[+el.dataset.i]?.id); if (!k) return; cfg().behalten.push(k.name); haken.clear(); app.sichern('opt'); app.zeig(); }

// ---- Deck: Besitz, Aufgaben, Budget, Hausregeln ----
const bedarf = d => B.bedarf(d, app.Z.decks, app.Z.sammlung, K);
/** Hinweis je Kartenzeile im Deck */
export const besitzText = (k, b) => { const e = k && B.stand(k, b); return !e ? '' : e.fehlt ? ` · <span class="schlecht">${e.braucht > 1 ? `${e.fehlt} fehlen` : 'fehlt'}</span>` : e.anderswo ? ` · <span class="warn">in ${esc(e.decks.join(', '))}</span>` : ' · <span class="ok">vorhanden</span>'; };
export function deckFelder(d) {
  const b = bedarf(d), l = [...b.values()], sum = f => l.reduce((a, e) => a + e[f], 0), wert = S.wert(d.karten).summe, z = A.zaehle(d.karten, K), cmd = app.format(d) === 'commander', haus = app.Z.opt.hausregeln.length;
  return { bedarf: b, html: `<div class="feld"><h2>Besitz</h2><p>${sum('da')} vorhanden · ${sum('anderswo')} in anderem Deck · <span class="${sum('fehlt') ? 'schlecht' : ''}">${sum('fehlt') === 1 ? '1 fehlt' : `${sum('fehlt')} fehlen`}</span></p><p class="klein">Jeder Druck zählt. Standardländer sind nicht mitgerechnet.</p><div class="reihe"><button data-a="kaufliste" ${sum('fehlt') ? '' : 'disabled'}>Kaufliste</button></div></div>
  <div class="feld"><h2>Aufgaben</h2>${A.AUFGABEN.map(([k, t, richt, von]) => `<div class="zaehl"><span>${t}${cmd ? `<small class="klein"> · üblich ${richt}</small>` : ''}</span><b class="${cmd && z[k] < von ? 'warn' : ''}">${z[k]}</b></div>`).join('')}<p class="klein" style="margin:0">Geschätzt aus Kartentyp und Kartentext. Manche Karte wird übersehen oder falsch gezählt.</p></div>
  <div class="feld"><h2>Budget und Hausregeln</h2><label><span>Budget in Euro (leer = keins)</span><input id="budget" type="number" inputmode="decimal" min="0" max="10000000" value="${d.budget ?? ''}"></label>${d.budget != null && wert > d.budget ? `<p class="schlecht">Das Deck liegt ${S.euro(wert - d.budget)} über dem Budget.</p>` : ''}<label class="hk"><input type="checkbox" id="hausAn" ${d.ohneHausregeln ? '' : 'checked'}><span>Hausregeln gelten für dieses Deck</span></label><div class="reihe"><button data-a="hausListe">Verbotsliste (${haus})</button></div></div>` };
}
function kauflisteBlatt() {
  const b = bedarf(app.aktDeck()), t = B.kaufliste(b), fehlt = [...b.values()].filter(e => e.fehlt);
  zeigBlatt(`<h2>Kaufliste</h2><textarea id="wKauf" rows="8" readonly>${esc(t)}</textarea><div class="reihe"><button class="haupt" data-b="kopie">Liste kopieren</button></div><p class="klein" style="margin-top:10px">Bei Cardmarket unter „Wants“ eine Liste anlegen und „Deckliste hinzufügen“ wählen. <a href="https://www.cardmarket.com/de/Magic/Wants" target="_blank" rel="noopener">Cardmarket öffnen</a></p>${fehlt.map(e => `<div class="zeile"><span class="txt">${e.fehlt} × ${esc(B.kaufName(e.k))}</span><a href="https://www.cardmarket.com/de/Magic/Products/Search?searchString=${encodeURIComponent(B.kaufName(e.k))}" target="_blank" rel="noopener">Cardmarket</a></div>`).join('')}`,
    { kopie: async () => { if (await kopier(t)) melde('Kaufliste kopiert.'); else { $('#wKauf').select(); melde('Bitte die markierte Liste von Hand kopieren.'); } } });
}
function hausListe() {
  const l = app.Z.opt.hausregeln, neu = () => { app.sichern('opt'); app.zeig(); hausListe(); };
  zeigBlatt(`<h2>Verbotsliste (Hausregeln)</h2><p class="klein">Diese Karten meldet die Regelprüfung als Verstoß, in jedem Deck mit eingeschalteten Hausregeln.</p><label><span>Karte verbieten (Name, auch auf Deutsch)</span><input id="wVerbot" autocomplete="off" maxlength="150"></label><div class="reihe"><button class="haupt" data-b="dazu">Verbieten</button></div>${l.map((n, i) => `<div class="zeile"><span class="txt">${esc(n)}</span><button data-b="weg" data-i="${i}">Entfernen</button></div>`).join('')}`, {
    weg: el => { l.splice(+el.dataset.i, 1); neu(); },
    dazu: async el => {
      const t = $('#wVerbot').value.trim(); if (!t) return; el.disabled = true; let k = null, netz = true;
      try { k = await S.nachName(t) || await S.unscharf(t); } catch { netz = false; }
      if (!k && netz) { el.disabled = false; return melde('Dazu kennt Scryfall keine Karte.'); }
      const n = k?.name || t; if (!l.some(x => x.toLowerCase() === n.toLowerCase())) l.push(n); if (!netz) melde('Ohne Netz: Bitte den englischen Namen genau schreiben.'); neu();
    },
  });
}

// ---- Sicherungsdatei ----
export const sicherungFeld = () => `<div class="feld"><h2>Sicherung</h2><p class="klein">Sammlung, Decks, Einstellungen, Hausregeln und Spielbilanz in einer Datei.</p><div class="reihe"><button class="haupt" data-a="sichernDatei">Sicherung speichern</button><button data-a="ladenDatei">Sicherung laden</button></div></div>`;
async function sichernDatei() {
  const Z = app.Z, t = SI.schreibe({ sammlung: Z.sammlung, decks: Z.decks, opt: Z.opt, name: (await hol('ich', null))?.name, bilanz: await hol('bilanz', []) });
  app.ladeDatei(t, `kartenduell-sicherung-${new Date().toLocaleDateString('sv')}.json`, 'application/json'); if (!window.KartenduellApp) melde('Sicherung gespeichert.');
}
export async function ladeSicherung(datei) {
  if (datei.size > SI.MAX_BYTES) return melde('Die Datei ist zu groß.');
  let d; try { d = SI.lies(await datei.text()); } catch (e) { return melde(e.message, 8000); }
  const Z = app.Z;
  zeigBlatt(`<h2>Alles überschreiben?</h2><p>In der Datei: ${mz(zahl(d.sammlung), 'Karte', 'Karten')} in der Sammlung, ${mz(d.decks.length, 'Deck', 'Decks')}.</p><p class="schlecht">Deine jetzige Sammlung (${mz(zahl(Z.sammlung), 'Karte', 'Karten')}), ${mz(Z.decks.length, 'Deck', 'Decks')} und die Einstellungen werden ersetzt.</p><div class="reihe"><button class="weg" data-b="ok">Überschreiben</button><button data-b="zu">Abbrechen</button></div>`, {
    ok: async el => {
      el.disabled = true; const ich = await hol('ich', null);
      Z.sammlung = d.sammlung; Z.decks = d.decks; Z.deck = null; Z.opt = { set: '', auch: true, ziel: 'sammlung', ...d.opt }; start(app);
      if (Z.opt.ziel !== 'neu' && !Z.decks.some(x => x.id === Z.opt.ziel)) Z.opt.ziel = 'sammlung';
      await app.sichern('sammlung', 'decks', 'opt'); await leg('bilanz', d.bilanz); if (ich && d.name) await leg('ich', { ...ich, name: d.name });
      location.reload();   // Spielname und Kartendaten werden beim Start geladen
    } });
}

export const TUN = { filterAuf, filterWeg, hakenSichern, behalten, kaufliste: kauflisteBlatt, hausListe, sichernDatei, ladenDatei: () => $('#sicherung').click(),
  alleHaken: () => { for (const c of document.querySelectorAll('[data-haken]')) { c.checked = true; haken.add(c.dataset.haken); } },
  besserSichern: () => { setzeSammlung(F.ablegen(app.Z.sammlung, F.besserWoanders(app.Z.sammlung, K, cfg(), preis))); app.zeig(); melde('Gespeichert.'); },
  behaltenWeg: () => { cfg().behalten = []; app.sichern('opt'); app.zeig(); },
};
export function geaendert(t) {
  const n = Number(String(t.value).replace(',', '.'));
  if (t.dataset.haken) t.checked ? haken.add(t.dataset.haken) : haken.delete(t.dataset.haken);
  else if (t.id === 'abSystem') stelleEin({ system: t.value });
  else if (t.id === 'abProFach') stelleEin({ proFach: n >= 1 ? Math.min(100000, Math.floor(n)) : cfg().proFach });
  else if (t.id === 'abAb') { cfg().ordnerAb = t.value && n >= 0 ? Math.min(1e6, n) : cfg().ordnerAb; app.sichern('opt'); app.zeig(); }
  else if (t.id === 'abOrdner') stelleEin({ ordner: t.checked });
  else if (t.id === 'abBulk') stelleEin({ bulk: t.checked });
  else if (t.id === 'budget') { const d = app.aktDeck(); if (t.value && n >= 0) d.budget = Math.min(1e7, n); else delete d.budget; app.sichern('decks'); app.zeig(); }
  else if (t.id === 'hausAn') { const d = app.aktDeck(); if (t.checked) delete d.ohneHausregeln; else d.ohneHausregeln = true; app.sichern('decks'); app.zeig(); }
}
