// Oberfläche der automatischen Sicherung unter „Hilfe“.
import { hol, leg, beiAenderung } from './speicher.js';
import { erzeuge, DATEI } from './autosicherung.js';
import { schreibe } from './sicherung.js';
import * as V from './ansicht.js';
import { tx, ORT } from './i18n.js';
import { $, esc, melde, zeigBlatt, schliess, mz, mzk } from './ui.js';

const huelle = () => window.KartenduellApp || null;
const lies = async () => schreibe({ sammlung: await hol('sammlung', []), decks: await hol('decks', []), opt: await hol('opt', {}), name: (await hol('ich', null))?.name, bilanz: await hol('bilanz', []), erklaerungen: await hol('erklaerungen', []) });
let app, A;

const zeit = t => t ? new Date(t).toLocaleString(ORT, { dateStyle: 'short', timeStyle: 'short' }) : '';
const inhalt = u => u ? tx('{karten}, {decks}', { karten: mzk(u.karten), decks: mz(u.decks, 'Deck', 'Decks') }) : tx('unbekannter Inhalt');
const FEHLER = {
  token: () => tx('Das Token ist ungültig oder abgelaufen. Trenne die Verbindung und richte sie mit einem neuen Token ein.'),
  rechte: () => tx('Das Token darf hier nicht schreiben. Es braucht für dieses Repository „Contents: Read and write“.'),
  repo: () => tx('Repository nicht gefunden. Prüfe den Namen und ob das Token dafür gilt.'),
  oeffentlich: () => tx('Dieses Repository ist öffentlich. Zum Schutz deiner Daten wird nur in ein privates gesichert.'),
  netz: () => tx('Kein Netz. Die Sicherung wird später nachgeholt.'),
  spaeter: () => tx('GitHub bremst gerade. Die Sicherung wird später nachgeholt.'),
  konflikt: () => tx('Die Datei wurde gleichzeitig geändert. Bitte noch einmal sichern.'),
  form: () => tx('Schreib das Repository als Besitzer/Name.'),
  formToken: () => tx('Das sieht nicht wie ein GitHub-Token aus.'),
  http: s => tx('GitHub antwortet mit Fehler {n}.', { n: s }),
  fehler: () => tx('Die Sicherung hat nicht geklappt.'),
};
const fehlertext = e => (FEHLER[e.code] || FEHLER.fehler)(e.status);

function ghZustand() {
  const g = A.z().gh, e = g.stand, wann = g.am ? tx('Zuletzt gesichert: {zeit}', { zeit: zeit(g.am) }) : tx('Noch nicht gesichert.');
  let t = '';
  if (e?.code === 'fremd') t = tx('Im Repository liegt eine Sicherung, die nicht von diesem Stand stammt ({inhalt}). Sie wird nicht von selbst überschrieben: stell sie wieder her oder überschreibe sie bewusst.', { inhalt: inhalt(e.fern) });
  else if (e?.code === 'weniger') t = tx('Dein Bestand ist viel kleiner als in der Sicherung ({inhalt}). Deshalb wurde nichts überschrieben. Ältere Stände bleiben auch in der Git-Historie des Repositorys.', { inhalt: inhalt(e.fern) });
  else if (e?.code === 'leer') t = e.da ? tx('Hier ist noch keine Karte, im Repository liegt aber eine Sicherung. Du kannst sie wiederherstellen.') : tx('Noch keine Karten, es gibt nichts zu sichern.');
  else if (e && e.code !== 'ok') t = fehlertext(e);
  return `<p class="klein">${wann}</p>${t ? `<p class="${e.code === 'leer' ? 'klein' : 'schlecht'}">${t}</p>` : ''}${e?.code === 'fremd' || e?.code === 'weniger' ? `<div class="reihe"><button class="weg" data-a="ghUeberschreiben">${tx('Trotzdem überschreiben')}</button></div>` : ''}`;
}
function handyZustand() {
  const h = A.z().handy, e = h.stand, wann = h.am ? tx('Zuletzt gesichert: {zeit}', { zeit: zeit(h.am) }) : tx('Noch nicht gesichert.');
  const t = e?.code === 'weniger' ? tx('Dein Bestand ist viel kleiner als in der Datei ({inhalt}). Deshalb wurde sie nicht überschrieben.', { inhalt: inhalt(e.fern) }) : e?.code === 'schreib' ? tx('Das Speichern im Download-Ordner hat nicht geklappt. Das geht erst ab Android 10.') : '';
  return `<p class="klein">${wann}</p>${t ? `<p class="schlecht">${t}</p>` : ''}${e?.code === 'weniger' ? `<div class="reihe"><button class="weg" data-a="handyUeberschreiben">${tx('Trotzdem überschreiben')}</button></div>` : ''}`;
}
function ghTeil() {
  const g = A.z().gh;
  if (g) return `<p class="klein">${tx('Verbunden mit {repo}.', { repo: esc(g.repo) })}</p><div id="ghStand" aria-live="polite">${ghZustand()}</div><div class="reihe"><button class="haupt" data-a="ghSichern">${tx('Jetzt sichern')}</button><button data-a="ghHolen">${tx('Wiederherstellen')}</button><button data-a="ghTrennen">${tx('Trennen')}</button></div>`;
  return `<p class="klein">${tx('Leg auf GitHub ein privates Repository an. Erstell dann unter Settings, Developer settings, Fine-grained tokens ein Token nur für dieses eine Repository mit „Contents: Read and write“. Das Token bleibt auf diesem Gerät.')} <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">${tx('Token erstellen')}</a></p>
  <label><span>${tx('Repository (Besitzer/Name)')}</span><input id="ghRepo" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="160"></label><label><span>Token</span><input id="ghToken" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="255"></label><div class="reihe"><button class="haupt" data-a="ghEinrichten">${tx('Verbinden')}</button></div>`;
}
const handyTeil = () => huelle()?.autoSichern
  ? `<p class="klein">${tx('Die App schreibt von selbst in Downloads/Kartenduell/{datei}. Die Datei bleibt beim Deinstallieren erhalten. Zum Wiederherstellen tippe oben auf „Sicherung laden“ und nimm die passende Datei, nach einer Neuinstallation kann es mehrere geben.', { datei: DATEI })}</p><div id="handyStand" aria-live="polite">${handyZustand()}</div>`
  : `<p class="klein">${huelle() ? tx('Diese Version der Android-App kann noch nicht von selbst sichern. Installiere die neue APK oder tippe ab und zu auf „Sicherung speichern“.') : tx('Der Browser kann nicht unbemerkt eine Datei auf das Handy schreiben. Tippe dafür ab und zu oben auf „Sicherung speichern“.')}</p>`;
export const feld = () => A ? `<div class="feld" id="autoSich"><h2>${tx('Automatische Sicherung')}</h2><h3>GitHub</h3>${ghTeil()}<h3>${tx('Auf dem Handy')}</h3>${handyTeil()}</div>` : '';

/** nur die Statuszeilen neu, damit Eingaben stehen bleiben */
function male() { const g = $('#ghStand'), h = $('#handyStand'); if (g && A.z().gh) g.innerHTML = ghZustand(); if (h) h.innerHTML = handyZustand(); }
const sagErgebnis = e => { if (e) melde(e.code === 'ok' ? tx('Gesichert.') : ['fremd', 'weniger', 'leer'].includes(e.code) ? tx('Nichts überschrieben, siehe Hinweis unter „Automatische Sicherung“.') : fehlertext(e), 5000); };
const frage = (titel, text, knopf, tun) => zeigBlatt(`<h2>${titel}</h2><p>${text}</p><div class="reihe"><button class="weg" data-b="ok">${knopf}</button><button data-b="zu">${tx('Abbrechen')}</button></div>`, { ok: () => { schliess(); tun(); } });

export const TUN = {
  ghEinrichten: async el => {
    el.disabled = true; const e = await A.einrichten($('#ghRepo').value, $('#ghToken').value);
    if (A.z().gh) app.zeig(); else el.disabled = false;
    sagErgebnis(e);
  },
  ghSichern: async () => sagErgebnis(await A.jetztSichern()),
  ghUeberschreiben: () => frage(tx('Sicherung im Repository überschreiben?'), tx('Der jetzige Stand dieses Geräts ersetzt die Datei. Den alten Stand findest du nur noch in der Git-Historie.'), tx('Überschreiben'), async () => sagErgebnis(await A.jetztSichern(true))),
  handyUeberschreiben: () => frage(tx('Datei auf dem Handy überschreiben?'), tx('Der jetzige Stand dieses Geräts ersetzt die Datei.'), tx('Überschreiben'), async () => sagErgebnis(await A.aufsHandy(true))),
  ghHolen: async () => {
    const f = await A.fern();
    if (!f) return melde(tx('Im Repository liegt noch keine Sicherung.'));
    if (f.code) return melde(fehlertext(f), 6000);
    V.ladeSicherung(new Blob([f.text]), () => A.uebernommen(f.sha));
  },
  ghTrennen: () => frage(tx('Verbindung trennen?'), tx('Das Token wird von diesem Gerät gelöscht. Die Sicherung bleibt im Repository.'), tx('Trennen'), async () => { await A.trennen(); app.zeig(); }),
};

export async function start(a) {
  app = a;
  A = erzeuge({ lies, hol, leg, huelle, melde: male });
  await A.start();
  beiAenderung(k => { if (['sammlung', 'decks', 'opt', 'bilanz', 'ich', 'erklaerungen'].includes(k)) A.geaendert(); });
  document.addEventListener('visibilitychange', () => { A.nachholen(); });
  addEventListener('pagehide', () => A.nachholen());
  addEventListener('online', () => A.nachholen());
  A.nachholen();
}
export const weg = () => A?.nachholen();
