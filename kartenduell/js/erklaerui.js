// Oberfläche für Kartenerklärungen: nicht verstandene Karten zeigen, mit Auswahlmenüs erklären, KI-Anfrage kopieren, weitergeben.
import * as E from './erklaerung.js';
import { karten as K } from './scryfall.js';
import { zeigName } from './deutsch.js';
import { hol, leg } from './speicher.js';
import { KW } from './wirken.js';
import { tx } from './i18n.js';
import { $, esc, melde, zeigBlatt, schliess, kbild, kname, mana, mz, mzk, kopier } from './ui.js';

let app;
/** gespeicherte Erklärungen laden; ein kaputter Eintrag kostet nur sich selbst */
export async function start(a) {
  app = a; const l = await hol('erklaerungen', []);
  E.setze((Array.isArray(l) ? l : []).flatMap(e => { try { return [E.normKarte(e)]; } catch { return []; } }));
}
const sichern = () => leg('erklaerungen', E.alleErklaerungen()).catch(() => melde(tx('Speichern hat nicht geklappt. Ist der Speicher des Handys voll?')));
const name = zeigName;

// ---- Übersichten ----
/** Karten mit offenem Text, je Karte einmal; x = {id} */
export const unklar = l => [...new Map(l.map(x => K.get(x.id)).filter(k => k?.oid).map(k => [k.oid, k])).values()].filter(k => E.offen(k).length);
/** unaufdringlicher Hinweis für Scan und Deck */
export function hinweis(l, woher) {
  const n = unklar(l).length; return n ? `<div class="zeile"><span class="txt klein">${n === 1 ? tx('1 Karte verstehe ich nicht ganz.') : tx('{n} Karten verstehe ich nicht ganz.', { n })}</span><button data-a="unklarListe" data-w="${woher}">${tx('Ansehen')}</button></div>` : '';
}
/** Zeile im Kartenblatt */
export function karteFeld(k) {
  const l = E.luecken(k); if (!l.length) return ''; const o = l.filter(x => !x.teil).length, hand = l.every(x => x.teil?.hand);
  return `<div class="zeile"><span class="txt klein">${o ? tx('Diese Karte verstehe ich nicht ganz.') : hand ? tx('Diese Karte bleibt teilweise Handarbeit.') : tx('Diese Karte hast du erklärt.')}</span><button data-b="erklaere">${o ? tx('Erklären') : tx('Bearbeiten')}</button></div>`;
}
const handKarten = () => E.alleErklaerungen().filter(e => e.teile.length);
function listeBlatt(karten) {
  const auf = () => {
    const l = karten().slice(0, 100), alle = karten().length;
    zeigBlatt(`<h2>${tx('Diese Karten verstehe ich nicht ganz')}</h2><p class="klein">${tx('Erkläre sie einmal, dann führt die App sie gegen den Computer selbst aus. Sonst machst du den genannten Teil weiter von Hand.')}</p>${l.map((k, i) => `<div class="zeile">${kbild(k.id, 'small')}<span class="txt"><b>${kname(k)}</b>${E.offen(k).map(x => `<small>${mana(x.zeile)}</small>`).join('')}</span><button data-b="k" data-i="${i}">${tx('Erklären')}</button></div>`).join('') || `<p class="gut">${tx('Alles verstanden.')}</p>`}${alle > l.length ? `<p class="klein">${tx('und {n} weitere', { n: alle - l.length })}</p>` : ''}<div class="reihe fuss"><button data-b="zu">${tx('Fertig')}</button></div>`, { k: b => karteBlatt(l[+b.dataset.i], auf) });
  };
  auf();
}

// ---- Eine Karte ----
/** entwurf: Vorschläge der KI je Zeile, noch nicht bestätigt */
export function karteBlatt(k, zurueck, entwurf = new Map()) {
  const l = E.luecken(k), nochmal = () => karteBlatt(k, zurueck, entwurf), setze = (zeile, teil) => { try { E.merke(k, zeile, teil); } catch (e) { melde(e.message, 6000); return false; } entwurf.delete(zeile); sichern(); app.zeig(); return true; };
  const saetze = t => t.faehigkeiten.map(f => `<p class="satz">${esc(E.satz(f))}</p>`).join('');
  const teil = (x, i) => {
    const v = entwurf.get(x.zeile), t = x.teil;
    const inhalt = v ? `<p class="warn">${tx('Vorschlag der KI, bitte mit dem Kartentext vergleichen:')}</p>${v.hand ? `<p>${tx('Geht nicht mit den Bausteinen.')}</p>` : saetze(v)}<div class="reihe"><button class="haupt" data-b="nimm" data-i="${i}">${v.hand ? tx('Bleibt Handarbeit') : tx('Stimmt so')}</button><button data-b="aendern" data-i="${i}">${tx('Ändern')}</button><button data-b="verwerfen" data-i="${i}">${tx('Verwerfen')}</button></div>`
      : t?.hand ? `<p>${tx('Geht nicht mit den Bausteinen, bleibt Handarbeit.')}</p><div class="reihe"><button data-b="aendern" data-i="${i}">${tx('Doch erklären')}</button><button data-b="weg" data-i="${i}">${tx('Zurücksetzen')}</button></div>`
        : t ? `${saetze(t)}<div class="reihe"><button data-b="aendern" data-i="${i}">${tx('Bearbeiten')}</button><button class="weg" data-b="weg" data-i="${i}">${tx('Erklärung löschen')}</button></div>`
          : `<div class="reihe"><button class="haupt" data-b="aendern" data-i="${i}">${tx('Selbst erklären')}</button><button data-b="hand" data-i="${i}">${tx('Geht nicht')}</button></div>`;
    return `<div class="feld"><p class="klein">${l.some(y => y.k.name !== l[0].k.name) ? `${esc(x.k.name)}: ` : ''}${t?.faehigkeiten && !v ? tx('Diesen Teil hast du erklärt:') : tx('Diesen Teil verstehe ich nicht:')}</p><p class="regel"><b>${mana(x.zeile)}</b></p>${inhalt}</div>`;
  };
  zeigBlatt(`<div class="gross mittel">${kbild(k.id)}</div><h2>${kname(k)}</h2>${l.map(teil).join('') || `<p class="gut">${tx('Alles verstanden.')}</p>`}<p class="klein">${tx('Ganzer Text:')} ${mana(k.text)}</p><div class="reihe fuss">${l.length ? `<button data-b="ki">${tx('KI fragen')}</button>` : ''}<button data-b="fertig">${zurueck ? tx('Zurück') : tx('Fertig')}</button></div>`, {
    aendern: b => { const x = l[+b.dataset.i]; editor(k, x, (entwurf.get(x.zeile) || x.teil)?.faehigkeiten, nochmal, t => { if (setze(x.zeile, t)) nochmal(); }); },
    hand: b => { if (setze(l[+b.dataset.i].zeile, { hand: true })) nochmal(); }, weg: b => { if (setze(l[+b.dataset.i].zeile, null)) nochmal(); },
    nimm: b => { const z = l[+b.dataset.i].zeile, { zeile, ...t } = entwurf.get(z); if (setze(z, t)) nochmal(); }, verwerfen: b => { entwurf.delete(l[+b.dataset.i].zeile); nochmal(); },
    ki: () => kiBlatt(k, nochmal, v => { entwurf.clear(); for (const t of v) entwurf.set(t.zeile, t); nochmal(); }), fertig: () => zurueck ? zurueck() : schliess() });
}

// ---- Auswahlmenüs ----
const auswahl = (pfad, wert, werte, titel) => `<label><span>${titel}</span><select data-p="${pfad}">${werte.map(([v, t]) => `<option value="${esc(v)}" ${String(wert ?? '') === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const zahl = (pfad, wert, a, b, titel) => `<label><span>${titel}</span><input type="number" inputmode="numeric" data-p="${pfad}" data-z="1" min="${a}" max="${b}" value="${esc(wert ?? '')}"></label>`;
const haken = (pfad, wert, titel) => `<label class="hk"><input type="checkbox" data-p="${pfad}" ${wert ? 'checked' : ''}><span>${titel}</span></label>`;
const nenne = (o, l = Object.keys(o)) => l.map(k => [k, Array.isArray(o[k]) ? o[k][0] : o[k].name || o[k]]), mitLeer = (t, l) => [['', t], ...l];
/** passende Vorgaben, wenn sich Zeitpunkt oder Wirkung ändert */
function neueWirkung(l, wann, was = E.wasListe(l, wann)[0], alt = {}) {
  const B = E.WAS[was], w = { was }, an = E.anListe(l, wann, was); if (an.length) w.an = an.includes(alt.an) ? alt.an : an[0];
  for (const f of B.f) w[f] = { n: alt.n ?? 1, st: alt.st ?? 1, wd: alt.wd ?? 1, kw: alt.kw || [], name: alt.name || '', farbe: alt.farbe || '', art: f === 'art' ? Object.keys(E.ARTEN[was])[0] : '', zahlt: 0, nach: 'spiel_getappt' }[f];
  return Object.fromEntries(Object.entries(w).filter(([, v]) => v !== undefined));
}
function wirkungFeld(l, t, w, a, b) {
  const p = `${a}.wirkungen.${b}.`, B = E.WAS[w.was], hat = f => B.f.includes(f), an = E.anListe(l, t.wann, w.was), ziel = E.nurListe(w.an).length > 0, x = l.x && hat('n');
  return `<div class="wirk">${auswahl(p + 'was', w.was, nenne(E.WAS, E.wasListe(l, t.wann)), b ? tx('und dann was?') : tx('Was passiert?'))}
  ${hat('n') ? (x ? haken(p + 'istX', w.n === 'x', tx('so viel wie X')) : '') + (w.n === 'x' ? '' : zahl(p + 'n', w.n, 1, 20, tx('Wie viel?'))) : ''}
  ${hat('name') ? `<label><span>${tx('Art des Spielsteins auf Englisch, zum Beispiel Rabbit')}</span><input data-p="${p}name" maxlength="30" autocomplete="off" value="${esc(w.name)}"></label>` : ''}
  ${hat('st') ? `<div class="paar">${zahl(p + 'st', w.st, w.was === 'spielstein' ? 0 : -20, 20, tx('Stärke'))}${zahl(p + 'wd', w.wd, w.was === 'spielstein' ? 0 : -20, 20, tx('Widerstandskraft'))}</div>` : ''}
  ${hat('farbe') ? auswahl(p + 'farbe', w.farbe, nenne(E.FARBEN), tx('Farbe')) : ''}
  ${hat('kw') ? `<p class="klein">${tx('Fähigkeiten dazu')}</p><div class="reihe wahl">${E.kws().map(k => `<button data-b="kw" data-p="${p}kw" data-k="${esc(k)}" class="${w.kw.includes(k) ? 'an' : ''}" aria-pressed="${w.kw.includes(k)}">${esc(KW[k])}</button>`).join('')}</div>` : ''}
  ${hat('getappt') ? haken(p + 'getappt', w.getappt, tx('kommt getappt ins Spiel')) : ''}
  ${hat('art') ? auswahl(p + 'art', w.art, nenne(E.ARTEN[w.was]), tx('Welche Karte?')) : ''}
  ${hat('nach') ? auswahl(p + 'nach', w.nach, nenne(E.NACH), tx('Wohin?')) : ''}
  ${hat('zahlt') ? zahl(p + 'zahlt', w.zahlt, 0, 20, tx('Außer der andere bezahlt so viel Mana (0 = geht nicht)')) : ''}
  ${an.length ? auswahl(p + 'an', w.an, nenne(E.AN, an), tx('An wen?')) : ''}
  ${ziel ? auswahl(p + 'seite', w.seite, mitLeer(tx('egal wessen'), nenne(E.SEITE)), tx('Wessen?')) + (hat('bis') ? auswahl(p + 'bis', w.bis, [['', tx('genau ein Ziel')], [1, tx('bis zu 1')], [2, tx('bis zu 2')], [3, tx('bis zu 3')]], tx('Wie viele Ziele?')) : '') + auswahl(p + 'nur', w.nur, mitLeer(tx('keine Einschränkung'), nenne(E.NUR, E.nurListe(w.an))), tx('Welche genau?')) + (/_(min|max)$/.test(w.nur || '') ? zahl(p + 'nur_n', w.nur_n, 0, 20, tx('Zahl')) : '') : ''}
  ${t.wirkungen.length > 1 ? `<button class="weg" data-b="wirkungWeg" data-i="${a}" data-j="${b}">${tx('Wirkung entfernen')}</button>` : ''}</div>`;
}
function editor(k, x, start, zurueck, fertig) {
  const l = x.lage, neu = () => { const wann = E.wannListe(l)[0]; return { wann, wirkungen: [neueWirkung(l, wann)] }; }, d = start ? structuredClone(start) : [neu()];
  const faeh = (t, a) => `<div class="feld">${d.length > 1 ? `<h3>${tx('Fähigkeit {n}', { n: a + 1 })}</h3>` : ''}${E.wannListe(l).length > 1 ? auswahl(`${a}.wann`, t.wann, nenne(E.WANN, E.wannListe(l)), tx('Wann?')) : `<p class="klein">${esc(E.WANN[t.wann].name)}</p>`}
    ${t.wann === 'zauber_gewirkt' ? auswahl(`${a}.zauber`, t.zauber, mitLeer(tx('jeder Zauber'), nenne(E.ZAUBER)), tx('Welcher Zauber?')) : ''}
    ${t.wirkungen.map((w, b) => wirkungFeld(l, t, w, a, b)).join('')}
    <div class="reihe"><button data-b="wirkungDazu" data-i="${a}" ${t.wirkungen.length > 5 ? 'disabled' : ''}>${tx('Noch eine Wirkung danach')}</button></div>
    ${auswahl(`${a}.bed`, t.bedingung?.art, mitLeer(tx('keine Bedingung'), nenne(E.BEDINGUNG, Object.keys(E.BEDINGUNG).filter(b => b !== 'gesamtstaerke' || t.wann !== 'immer'))), tx('Nur falls …'))}
    ${!t.bedingung ? '' : t.bedingung.art === 'typ' ? `<label><span>${tx('Typ auf Englisch, zum Beispiel Elf')}</span><input data-p="${a}.bedingung.typ" maxlength="20" autocomplete="off" value="${esc(t.bedingung.typ || '')}"></label>` : zahl(`${a}.bedingung.n`, t.bedingung.n, 1, 100, tx('Zahl'))}
    ${t.wann === 'immer' ? '' : haken(`${a}.darf`, t.darf, tx('Freiwillig („you may“): die App fragt vorher'))}
    ${d.length > 1 ? `<div class="reihe"><button class="weg" data-b="faehWeg" data-i="${a}">${tx('Fähigkeit entfernen')}</button></div>` : ''}</div>`;
  const NAME = { n: tx('Wie viel?'), name: tx('Art des Spielsteins auf Englisch, zum Beispiel Rabbit'), typ: tx('Typ auf Englisch, zum Beispiel Elf'), nur_n: tx('Zahl'), 'bedingung n': tx('Zahl'), st: tx('Stärke'), wd: tx('Widerstandskraft') }, klar = m => m.replace(/^([a-z_ ]+): /, (a, f) => NAME[f] ? `${NAME[f]} – ` : a);
  const pruefe = () => d.map(t => E.norm(t, l));
  const kontrolle = () => { let h; try { h = pruefe().map(t => `<p class="satz">${esc(E.satz(t))}</p>`).join(''); } catch (e) { h = `<p class="schlecht">${esc(klar(e.message))}</p>`; } $('#erkSatz').innerHTML = h; };
  const male = () => { $('#erkMenue').innerHTML = `${d.map(faeh).join('')}<div class="reihe"><button data-b="faehDazu" ${d.length > 5 ? 'disabled' : ''}>${tx('Weitere Fähigkeit')}</button></div>`; kontrolle(); };
  zeigBlatt(`<h2>${esc(name(k))}</h2><p class="regel"><b>${mana(x.zeile)}</b></p><p class="klein">${tx('Stell genau das ein, was im Text steht. Passt ein Stück nicht in die Menüs, nimm „Geht nicht“: Halbe Erklärungen machen das Spiel falsch.')}</p><div id="erkMenue"></div><div class="fuss"><p class="klein" style="margin:0">${tx('So versteht es die App:')}</p><div id="erkSatz" aria-live="polite"></div><div class="reihe"><button class="haupt" data-b="ok">${tx('Stimmt so')}</button><button data-b="hand">${tx('Geht nicht')}</button><button data-b="ab">${tx('Abbrechen')}</button></div></div>`, {
    kw: b => { const o = d[+b.dataset.p.split('.')[0]].wirkungen[+b.dataset.p.split('.')[2]].kw, i = o.indexOf(b.dataset.k); i < 0 ? o.push(b.dataset.k) : o.splice(i, 1); b.classList.toggle('an', i < 0); b.setAttribute('aria-pressed', i < 0); kontrolle(); },
    wirkungDazu: b => { const t = d[+b.dataset.i]; t.wirkungen.push(neueWirkung(l, t.wann)); male(); }, wirkungWeg: b => { d[+b.dataset.i].wirkungen.splice(+b.dataset.j, 1); male(); },
    faehDazu: () => { d.push(neu()); male(); }, faehWeg: b => { d.splice(+b.dataset.i, 1); male(); },
    ok: () => { let t; try { t = pruefe(); } catch (e) { return melde(klar(e.message), 5000); } fertig({ faehigkeiten: t }); }, hand: () => fertig({ hand: true }), ab: zurueck });
  const stelle = ev => {
    const el = ev.target.closest('[data-p]'); if (!el || el.tagName === 'BUTTON') return;
    const weg = el.dataset.p.split('.'), feld = weg.pop(), o = weg.reduce((a, s) => a[s], d), t = d[+weg[0]];
    const wert = el.type === 'checkbox' ? el.checked : el.dataset.z ? el.value === '' ? undefined : Number(el.value) : el.value.trim();
    if (feld === 'istX') o.n = wert ? 'x' : 1;
    else if (feld === 'bed') { if (wert) t.bedingung = wert === 'typ' ? { art: wert, typ: '' } : { art: wert, n: 1 }; else delete t.bedingung; }
    else if (feld === 'wann') { t.wann = wert; delete t.zauber; if (wert === 'immer') { delete t.darf; delete t.bedingung; } t.wirkungen = t.wirkungen.map(w => E.wasListe(l, wert).includes(w.was) ? (E.anListe(l, wert, w.was).length && !E.anListe(l, wert, w.was).includes(w.an) ? neueWirkung(l, wert, w.was, w) : w) : neueWirkung(l, wert)); }
    else if (feld === 'was') t.wirkungen[+weg[2]] = neueWirkung(l, t.wann, wert, o);
    else if (feld === 'bis') { if (wert) o.bis = Number(wert); else delete o.bis; }
    else if (wert === '' && ['seite', 'nur', 'zauber'].includes(feld)) { delete o[feld]; if (feld === 'nur') delete o.nur_n; }
    else { o[feld] = wert; if (feld === 'nur') { if (/_(min|max)$/.test(wert)) o.nur_n ??= 1; else delete o.nur_n; } if (feld === 'an') { delete o.seite; delete o.nur; delete o.nur_n; if (!E.nurListe(wert).length) delete o.bis; } }
    if (el.tagName === 'SELECT' || feld === 'istX') male(); else kontrolle();
  };
  $('#erkMenue').addEventListener('change', stelle); $('#erkMenue').addEventListener('input', ev => { if (ev.target.tagName === 'INPUT' && ev.target.type !== 'checkbox') stelle(ev); });
  male();
}

// ---- KI fragen ----
function kiBlatt(k, zurueck, fertig) {
  const t = E.anfrage(k);
  zeigBlatt(`<h2>${tx('KI fragen')}</h2><p>${tx('1. Kopiere die Anfrage und füge sie in einen KI-Chat deiner Wahl ein. Sie enthält nur den Kartentext und ist englisch wie die Karten.')}</p><div class="reihe"><button class="haupt" data-b="kopie">${tx('Anfrage kopieren')}</button></div><details><summary>${tx('Anfrage ansehen')}</summary><textarea id="kiFrage" rows="8" readonly>${esc(t)}</textarea></details>
  <label style="margin-top:14px"><span>${tx('2. Füge die ganze Antwort hier ein')}</span><textarea id="kiAntwort" rows="6" maxlength="50000" autocomplete="off" spellcheck="false"></textarea></label><p id="kiFehler" class="schlecht" role="alert"></p><div class="reihe"><button class="haupt" data-b="pruefe">${tx('Antwort prüfen')}</button><button data-b="ab">${tx('Zurück')}</button></div><p class="klein">${tx('Eine KI kann sich irren. Du bekommst einen Vorschlag und entscheidest selbst.')}</p>`, {
    kopie: async () => { if (await kopier(t)) return melde(tx('Anfrage kopiert.')); $('#blatt details').open = true; $('#kiFrage').select(); melde(tx('Bitte den markierten Text von Hand kopieren.')); },
    pruefe: () => { try { fertig(E.antwort(k, $('#kiAntwort').value)); } catch (e) { $('#kiFehler').textContent = e.message; } }, ab: zurueck });
}

// ---- Hilfe: weitergeben ----
export function feld() {
  const n = E.alleErklaerungen().length;
  return `<div class="feld"><h2>${tx('Kartenerklärungen')}</h2><p>${tx('Manche Kartentexte versteht die App nicht. Im Deck und bei jeder Karte steht dann „Erklären“: Stell in Menüs ein, was die Karte macht, oder lass dir von einer KI einen Vorschlag machen. Das gilt danach für dich und den Computer.')}</p><p class="klein">${n ? tx('{n} erklärt.', { n: mzk(n) }) : tx('Noch keine Karte erklärt.')}</p><div class="reihe"><button data-a="erklaertListe" ${n ? '' : 'disabled'}>${tx('Ansehen')}</button><button data-a="erklaerRaus" ${n ? '' : 'disabled'}>${tx('Als Datei weitergeben')}</button><button data-a="erklaerRein">${tx('Datei einlesen')}</button></div></div>`;
}
function erklaertListe() {
  const l = handKarten().map(e => ({ e, k: [...K.values()].find(k => k.oid === e.oid) }));
  zeigBlatt(`<h2>${tx('Kartenerklärungen')}</h2>${l.slice(0, 300).map(({ e, k }, i) => `<div class="zeile">${kbild(k?.id || '', 'small', 0, e.name)}<span class="txt"><b>${esc(name(k) || e.name)}</b>${e.teile.map(t => `<small>${t.hand ? tx('Geht nicht mit den Bausteinen, bleibt Handarbeit.') : t.faehigkeiten.map(f => esc(E.satz(f))).join(' ')}</small>`).join('')}</span>${k ? `<button data-b="k" data-i="${i}">${tx('Bearbeiten')}</button>` : ''}</div>`).join('')}<div class="reihe fuss"><button data-b="zu">${tx('Fertig')}</button></div>`, { k: b => karteBlatt(l[+b.dataset.i].k, erklaertListe) });
}
export async function ladeDatei(datei) {
  if (datei.size > E.MAX_DATEI) return melde(tx('Die Datei ist zu groß.'));
  let l; try { l = E.lies(await datei.text()); } catch (e) { return melde(e.message, 8000); }
  const da = new Set(E.alleErklaerungen().map(e => e.oid)), doppelt = l.filter(e => da.has(e.oid)).length, tun = ersetzen => () => { const n = E.dazu(l, ersetzen); sichern(); schliess(); app.zeig(); melde(tx('{n} übernommen.', { n: mz(n, tx('Erklärung'), tx('Erklärungen')) })); };
  zeigBlatt(`<h2>${tx('Erklärungen übernehmen?')}</h2><p>${tx('In der Datei: {n}.', { n: mz(l.length, tx('Erklärung'), tx('Erklärungen')) })}${doppelt ? ` ${tx('Davon hast du {n} schon selbst.', { n: doppelt })}` : ''}</p><p class="klein">${tx('Nimm nur Dateien von Leuten, denen du vertraust: Eine falsche Erklärung lässt Karten falsch wirken.')}</p>${l.slice(0, 50).map(e => `<div class="zeile"><span class="txt"><b>${esc(e.name)}</b>${e.teile.map(t => `<small>${t.hand ? tx('Geht nicht mit den Bausteinen, bleibt Handarbeit.') : t.faehigkeiten.map(f => esc(E.satz(f))).join(' ')}</small>`).join('')}</span></div>`).join('')}${l.length > 50 ? `<p class="klein">${tx('und {n} weitere', { n: l.length - 50 })}</p>` : ''}<div class="reihe fuss"><button class="haupt" data-b="neu">${doppelt ? tx('Nur neue übernehmen') : tx('Übernehmen')}</button>${doppelt ? `<button data-b="alle">${tx('Auch vorhandene ersetzen')}</button>` : ''}<button data-b="zu">${tx('Abbrechen')}</button></div>`, { neu: tun(false), alle: tun(true) });
}
export const TUN = {
  unklarListe: b => listeBlatt(() => unklar(app.woher(b.dataset.w))), erklaertListe, erklaerRein: () => $('#erklaerDatei').click(),
  erklaerRaus: () => { app.ladeDatei(E.schreibe(E.alleErklaerungen()), `kartenduell-erklaerungen-${new Date().toLocaleDateString('sv')}.json`, 'application/json'); if (!window.KartenduellApp) melde(tx('Datei gespeichert.')); },
};
