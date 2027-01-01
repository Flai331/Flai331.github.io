// Oberfläche der Partie: Lobby, Tisch und die Nachrichten zwischen den Handys.
import { hol, leg } from './speicher.js';
import * as SF from './scryfall.js';
import * as T from './tisch.js';
import { Netz, neuerCode, codeSauber } from './netz.js';
import { $, esc, melde, zeigBlatt, schliess, kbild, mana, mz, kopier } from './ui.js';

const K = SF.karten; let app, ich = { pid: '', name: '' }, P = null, netz = null, stand = '', standText = '', deckId = null, rueck = [], gegner = null, druecken = null, spaeter = false;
export const waehle = id => { deckId = id; if (P && !P.id) { P.deckId = id; bereit(); } };
export const einladung = () => { const m = location.hash.match(/^#([A-Za-z0-9]{6})$/); return m ? codeSauber(m[1]) : ''; };
const jetztSichern = () => { clearTimeout(sichern.t); sichern.t = 0; leg('partie', P).catch(() => {}); };
const sichern = () => { sichern.t ||= setTimeout(jetztSichern, 150); };
addEventListener('pagehide', () => { if (sichern.t) jetztSichern(); });
export async function start(a) {
  app = a; ich = await hol('ich', null).catch(() => null) || { pid: Math.random().toString(36).slice(2, 12), name: '' }; leg('ich', ich).catch(() => {});
  P = await hol('partie', null).catch(() => null); if (einladung() && P?.code !== einladung()) P = null;   // neue Einladung geht vor, die alte Partie bleibt bis zum Beitreten gespeichert
  addEventListener('hashchange', () => { if (einladung() && P?.code !== einladung()) location.reload(); });
  if (P) { deckId = P.deckId; for (const l of Object.values(P.leute)) l.da = false; if (!P.allein) verbinde(); if (P.id && P.S) zeigTisch(); }
}
const deck = () => app.decks().find(d => d.id === deckId), spielbar = d => d?.karten.filter(x => x.zone !== 'side').reduce((a, x) => a + x.n, 0) || 0;
const werIst = pid => pid === ich.pid ? ich.name || 'Du' : P?.leute[pid]?.name || 'Mitspieler';
const andere = () => Object.keys(P.leute).filter(p => !P.id || P.reihe.includes(p));

// ---- Lobby ----
export function seite() {
  if (P?.id && P.S) return `<h1>Spielen</h1><div class="feld"><p>Deine Partie läuft noch.</p><div class="reihe"><button class="haupt" data-a="tischAuf">Zum Spieltisch</button><button class="weg" data-a="verlassen">Partie verlassen</button></div></div>`;
  const ds = app.decks().filter(spielbar), d = deck(); if (!d && ds.length) deckId = ds[0].id;
  const wahl = ds.length ? `<label><span>Dein Deck</span><select id="spDeck">${ds.map(x => `<option value="${x.id}" ${x.id === deckId ? 'selected' : ''}>${esc(x.name)} (${spielbar(x)})</option>`).join('')}</select></label>` : '<p>Du hast noch kein Deck. Scanne zuerst eins ein.</p><button data-a="geh" data-z="scan">Deck scannen</button>';
  if (P) {
    const leute = [ich.pid, ...Object.keys(P.leute)], fertig = Object.values(P.leute).some(l => l.da && l.bereit);
    return `<h1>${P.host ? 'Deine Partie' : 'Partie beitreten'}</h1><div class="feld">${P.host ? `<p class="klein" style="text-align:center;margin:0">Code für die anderen</p><div class="code">${P.code}</div><div class="reihe"><button class="haupt" data-a="teilen">Link teilen</button></div>` : `<p>Code <b>${P.code}</b></p>`}<p class="klein ${stand === 'fehler' ? 'schlecht' : ''}" style="margin:10px 0 0">${esc(stand === 'offen' ? P.host ? 'Die Partie ist offen. Lass die App geöffnet.' : 'Verbunden. Warte, bis die Partie gestartet wird.' : standText || 'Verbindung wird aufgebaut …')}</p></div>
    <div class="feld"><h2>Am Tisch</h2>${leute.map(p => `<div class="zeile"><span class="txt">${esc(werIst(p))}${p === ich.pid ? ' (du)' : ''}</span><small>${p === ich.pid ? spielbar(deck()) ? 'bereit' : 'ohne Deck' : !P.leute[p].da ? 'getrennt' : P.leute[p].bereit ? 'bereit' : 'wählt ein Deck'}</small></div>`).join('')}</div><div class="feld">${wahl}${P.host ? `<label><span>Startleben</span><select id="spLeben">${[[20, '20, normales Duell'], [40, '40, Commander'], [30, '30']].map(([n, t]) => `<option value="${n}" ${n === P.leben ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<div class="reihe">${P.host ? `<button class="haupt" data-a="los" ${fertig && spielbar(deck()) ? '' : 'disabled'}>Partie starten</button>` : ''}<button class="weg" data-a="verlassen">Verlassen</button></div></div>`;
  }
  return `<h1>Spielen</h1><div class="feld"><label><span>Dein Name am Tisch</span><input id="spName" maxlength="20" autocomplete="nickname" value="${esc(ich.name)}"></label>${wahl}</div>
  <div class="feld"><h2>Mitspielen</h2><label><span>Code der Partie</span><input id="spCode" maxlength="7" autocapitalize="characters" autocomplete="off" value="${einladung()}" placeholder="z. B. K7M2QX"></label><button class="${einladung() ? 'haupt' : ''}" data-a="beitreten" style="width:100%">Beitreten</button></div>
  <div class="feld"><h2>Selbst eröffnen</h2><div class="reihe"><button class="${einladung() ? '' : 'haupt'}" data-a="eroeffnen">Partie eröffnen</button><button data-a="allein" ${ds.length ? '' : 'disabled'}>Allein ausprobieren</button></div><p class="klein" style="margin:10px 0 0">Zwei bis vier Spieler, jeder am eigenen Handy. Ihr spielt wie am echten Tisch und achtet selbst auf die Regeln.</p></div>`;
}
document.addEventListener('change', e => { const t = e.target; if (t.id === 'spDeck') { waehle(t.value); } if (t.id === 'spLeben') { P.leben = +t.value; lage(); sichern(); } if (t.id === 'spName') { ich.name = t.value.trim().slice(0, 20); leg('ich', ich); } });
const neuZeichnen = () => { if (P?.id && P.S && !$('#tisch').hidden) male(); else if (app.sichtbar() && !['spName', 'spCode', 'spDeck', 'spLeben'].includes(document.activeElement?.id)) app.zeig(); };

// ---- Verbindung ----
function neueP(code, host) { P = { code, host, leben: 20, id: null, reihe: [], zug: { nr: 0, i: 0 }, S: null, leute: {}, log: [], deckId, allein: false }; rueck = []; }
function verbinde() {
  netz?.zu(); stand = 'verbindet'; standText = '';
  netz = new Netz(ich.pid, ich.name || 'Spieler', P.code, P.host, {
    stand(a, t) { stand = a; standText = t || ''; if (a === 'offen' && P.host === false) { bereit(); zeigMich(); } neuZeichnen(); },
    da(pid, name) { if (!T.istPid(pid)) return; const l = P.leute[pid] ||= { pub: null }; l.name = name; l.da = true; if (P.host) lage(pid); bereit(); zeigMich(); if (P.id) notiz(`${name} ist da.`); sichern(); neuZeichnen(); },
    weg(pid) { const l = P.leute[pid]; if (!l) return; l.da = false; if (P.id) notiz(`${l.name} ist getrennt.`); else delete P.leute[pid]; neuZeichnen(); },
    nachricht,
  });
}
const sende = (m, an) => netz?.sende(m, an) ?? false;
const bereit = () => { if (P && !P.allein) sende({ t: 'bereit', ok: !!spielbar(deck()) }); };
const zeigMich = () => { if (P?.S && !P.allein) sende({ t: 'pub', id: P.id, pub: T.offen(P.S) }); };
const lage = an => { if (P.host) sende({ t: 'lage', id: P.id, leben: P.leben, reihe: P.reihe, zug: P.zug }, an); };
const notiz = t => { P.log.push(t); if (P.log.length > 200) P.log.shift(); };
const sage = t => { notiz(`${ich.name || 'Du'} ${t}`); if (!P.allein) sende({ t: 'log', text: t }); };
const zugOk = z => z && Number.isInteger(z.nr) && z.nr >= 0 && Number.isInteger(z.i) && z.i >= 0 && z.i < P.reihe.length;

function nachricht(von, m) {
  if (!P || !m || !T.istPid(von)) return; const l = P.leute[von]; if (!l) return; const vomHost = !P.host && von === netz.hostPid;
  if (m.t === 'bereit') l.bereit = !!m.ok;
  else if (m.t === 'lage' && vomHost) {
    P.leben = [20, 30, 40].includes(m.leben) ? m.leben : 20;
    if (m.id && typeof m.id === 'string' && Array.isArray(m.reihe) && m.reihe.every(T.istPid)) {
      if (!m.reihe.includes(ich.pid)) { standText = ''; melde('Die Partie läuft schon. Du bist bei der nächsten dabei.'); }
      else if (P.id !== m.id) beginn(m.id.slice(0, 20), m.reihe.slice(0, 4), m.zug);
      else if (zugOk(m.zug) && m.zug.nr > P.zug.nr) neuerZug(m.zug);
    }
  } else if (m.t === 'pub' && m.id === P.id) { const p = T.sauber(m.pub); if (p) { l.pub = p; nachladen([...p.bf, ...p.gy, ...p.ex, ...p.cz, ...p.st]); } }
  else if (m.t === 'log') notiz(`${l.name} ${String(m.text).slice(0, 200)}`);
  else if (m.t === 'zug' && zugOk(m.zug) && m.zug.nr > P.zug.nr) neuerZug(m.zug);
  else if (m.t === 'gib' && P.S) { const c = T.sauberKarte(m.karte); if (c && !T.karte(P.S, c.u)) { P.S.bf.push(c); rueck = []; nachladen([c]); melde(`${l.name} gibt dir ${wie(c)}.`); zeigMich(); } }
  else if (m.t === 'zurueck' && P.S) { const c = T.sauberKarte(m.karte); if (c && c.own === ich.pid && ['gy', 'ex', 'hand', 'lib', 'cz'].includes(m.zone) && !T.karte(P.S, c.u)) { const n = { u: c.u, id: c.id, foil: c.foil, own: c.own, ...(c.chef ? { chef: 1 } : {}) }; if (m.zone === 'lib' && !m.unten) P.S.lib.unshift(n); else P.S[m.zone].push(n); rueck = []; zeigMich(); } }
  else if (m.t === 'zeig' && Array.isArray(m.ids)) { const ids = m.ids.filter(i => typeof i === 'string' && SF.UUID.test(i)).slice(0, 120); nachladen(ids.map(id => ({ id }))); zeigBlatt(`<h2>${esc(l.name)} zeigt dir</h2><div class="gitter">${ids.map(i => `<div>${kbild(i)}</div>`).join('')}</div><div class="reihe"><button class="haupt" data-b="zu">Gesehen</button></div>`); }
  sichern(); neuZeichnen();
}
let laden = Promise.resolve(); const versucht = new Set();
function nachladen(l) { const ids = l.map(c => c.id).filter(i => i && !K.has(i) && !versucht.has(i)); if (!ids.length) return; ids.forEach(i => versucht.add(i)); laden = laden.then(() => SF.sorgeFuer(ids)).then(neuZeichnen).catch(() => { ids.forEach(i => versucht.delete(i)); }); }

// ---- Ablauf ----
function beginn(id, reihe, zug) {
  const d = deck(); if (!spielbar(d)) { melde('Wähle zuerst ein Deck.'); return; }
  Object.assign(P, { id, reihe, zug: { nr: 0, i: 0 }, log: [], deckId }); if (zugOk(zug)) P.zug = { nr: zug.nr, i: zug.i }; for (const l of Object.values(P.leute)) l.pub = null;
  P.S = T.neu(ich.pid, d.karten, P.leben); rueck = []; gegner = null; notiz(reihe.length > 1 ? `${werIst(reihe[0])} beginnt.` : 'Probepartie gestartet.');
  if (reihe[P.zug.i] === ich.pid && P.zug.nr === 0 && reihe.length > 2) T.zieh(P.S); sichern(); zeigMich(); zeigTisch();
  zeigBlatt(`<h2>Deine Starthand</h2><div class="gitter">${P.S.hand.map(c => `<div>${kbild(c.id)}</div>`).join('')}</div><div class="reihe"><button class="haupt" data-b="zu">Behalten</button><button data-b="mull">Mulligan</button></div>`, { mull: mulligan });
}
function mulligan() { tu('nimmt einen Mulligan.', T.mulligan); const n = P.S.mull; zeigBlatt(`<h2>Mulligan ${n}</h2><div class="gitter">${P.S.hand.map(c => `<div>${kbild(c.id)}</div>`).join('')}</div><p class="klein">Wenn du behältst, legst du ${mz(n, 'Karte', 'Karten')} unter die Bibliothek: Karte in der Hand antippen, dann „Unter die Bibliothek“.</p><div class="reihe"><button class="haupt" data-b="zu">Behalten</button><button data-b="mull">Noch ein Mulligan</button></div>`, { mull: mulligan }); }
function neuerZug(z) { P.zug = { nr: z.nr, i: z.i }; const p = P.reihe[z.i]; notiz(`${werIst(p)} ${p === ich.pid && !ich.name ? 'bist' : 'ist'} am Zug.`); if (p === ich.pid && P.S) { T.enttappe(P.S); T.zieh(P.S); rueck = []; zeigMich(); melde('Du bist dran: enttappt und eine Karte gezogen.'); navigator.vibrate?.(60); } sichern(); }
/** eigene Aktion: merken, ausführen, allen zeigen */
function tu(text, f) { rueck.push(JSON.stringify(P.S)); if (rueck.length > 30) rueck.shift(); const r = f(P.S); if (text) sage(text); zeigMich(); sichern(); male(); return r; }
const wie = c => c.zu ? 'eine verdeckte Karte' : c.name || K.get(c.id)?.name || 'eine Karte', OFFEN = ['bf', 'st', 'gy', 'ex', 'cz'];
const WOHIN = { bf: 'aufs Spielfeld', st: 'auf den Stapel', hand: 'auf die Hand', gy: 'auf den Friedhof', ex: 'ins Exil', cz: 'in die Kommandozone', lib: 'auf die Bibliothek' };
function schieb(u, zone, unten) {
  const c = T.karte(P.S, u), [von] = T.wo(P.S, u); if (!c) return; const fremd = c.own !== ich.pid && !c.marke && zone !== 'bf' && zone !== 'st';
  if (fremd && !P.leute[c.own]?.da) return melde(`${werIst(c.own)} ist gerade getrennt. Die Karte gehört dorthin zurück.`);
  const nm = OFFEN.includes(von) || OFFEN.includes(zone) ? wie(c) : 'eine Karte', ziel = zone === 'lib' && unten ? 'unter die Bibliothek' : WOHIN[zone];
  if (zone === 'bf' || zone === 'st') delete c.zu;
  const r = tu(`legt ${nm} ${ziel}.`, S => { if (von === 'cz' && (zone === 'bf' || zone === 'st') && c.chef) S.steuer++; return T.bewege(S, u, zone, unten); });
  if (r?.fremd) { sende({ t: 'zurueck', karte: { ...r.karte, tap: 0, m: {} }, zone, unten: !!unten }, r.fremd); rueck = []; }
}

// ---- Tisch zeichnen ----
function zeigTisch() { $('#tisch').hidden = false; male(); wachBleiben(); }
const schlafen = () => { wach?.release?.(); window.KartenduellApp?.wach(false); };
export const tischZu = () => { $('#tisch').hidden = true; schlafen(); };
let wach; async function wachBleiben() { window.KartenduellApp?.wach(true); try { wach = await navigator.wakeLock?.request('screen'); } catch { /* nicht überall möglich */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#tisch').hidden) wachBleiben(); });
const typ = c => { if (c.zu) return 'k'; const t = SF.vorn(K.get(c.id)?.typ || ''); return /Creature/.test(t) || (c.marke && !c.id && c.pt) ? 'k' : /Land/.test(t) ? 'l' : 'a'; };
const FARBE = { W: '#b9a863', U: '#3b7cab', B: '#5b4c63', R: '#b04a33', G: '#3d7a4f' };
const zeichne = c => `<div class="k ${c.tap ? 't' : ''} ${c.zu ? 'zu' : ''} ${c.foil ? 'foil' : ''}" data-u="${esc(c.u)}" role="button" aria-label="${esc(wie(c))}${c.tap ? ', getappt' : ''}">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}${c.m && (Object.keys(c.m).length || c.notiz) ? `<span class="mk">${c.m.plus ? `<b class="p">+${c.m.plus}/+${c.m.plus}</b>` : ''}${c.m.minus ? `<b class="m">−${c.m.minus}/−${c.m.minus}</b>` : ''}${c.m.treue ? `<b>♦${c.m.treue}</b>` : ''}${c.m.marke ? `<b>${c.m.marke}</b>` : ''}${c.notiz ? '<b>✎</b>' : ''}</span>` : ''}</div>`;
const brett = (bf, oben) => { const r = { k: '', a: '', l: '' }; for (const c of bf) r[typ(c)] += zeichne(c); const z = ['k', 'a', 'l'].map(t => `<div class="r" data-r="${oben ? 'o' : 'u'}${t}">${r[t]}</div>`); return (oben ? z.reverse() : z).join(''); };
function male() {
  if (druecken) { spaeter = true; return; } const el = $('#tisch'); if (!P?.S || el.hidden) return; const S = P.S, dran = P.reihe[P.zug.i], rest = P.reihe.filter(p => p !== ich.pid);
  if (!rest.includes(gegner)) gegner = rest[0] || null; const g = gegner && P.leute[gegner], roll = new Map([...el.querySelectorAll('[data-r]')].map(x => [x.dataset.r, x.scrollLeft]));
  const stapel = [...S.st, ...rest.flatMap(p => P.leute[p]?.pub?.st || [])], mein = dran === ich.pid, fortDran = !mein && !P.leute[dran]?.da;
  el.innerHTML = `<div class="kopf" data-r="kopf"><button data-a="spMenue" aria-label="Menü">☰</button>${rest.map(p => { const l = P.leute[p] || {}, q = l.pub; return `<button class="sp ${p === gegner ? 'an' : ''} ${p === dran ? 'dran' : ''} ${l.da ? '' : 'aus'}" data-a="${p === gegner ? 'gegInfo' : 'gegWahl'}" data-p="${p}"><span><span class="leb">${q?.leben ?? '–'}</span> ${esc(l.name || '?')}</span><small>${q ? `Hand ${q.hand} · Bib ${q.lib} · Fried ${q.gy.length}${q.gift ? ` · Gift ${q.gift}` : ''}` : 'noch nicht da'}${l.da ? '' : ' · getrennt'}</small></button>`; }).join('') || '<span class="klein">Probepartie</span>'}</div>
  <div class="brett geg">${g?.pub?.bf.length ? brett(g.pub.bf, true) : `<p class="hin">${g ? `${esc(g.name)} hat noch nichts auf dem Spielfeld.` : 'Hier liegt sonst das Feld deines Gegners.'}</p>`}</div>
  <div class="mitte">${stapel.length ? `<div class="stapel">${stapel.map(zeichne).join('')}</div>` : ''}<button class="was" data-a="verlauf">${esc(P.log.at(-1) || '')}</button>${stand !== 'offen' && !P.allein ? '<small class="schlecht">getrennt</small>' : ''}<button class="${mein ? 'haupt' : ''}" data-a="zugEnde" ${mein || fortDran ? '' : 'disabled'}>${mein ? 'Zug beenden' : fortDran ? 'Überspringen' : `${esc(werIst(dran))} ist dran`}</button></div>
  <div class="brett">${S.bf.length ? brett(S.bf) : '<p class="hin">Dein Spielfeld. Tippe unten auf eine Karte, um sie auszuspielen.</p>'}</div>
  <div class="status" data-r="status"><button class="leb" data-a="leben"><span>${S.leben}</span><small>Leben</small></button><button data-a="ziehen"><span>${S.lib.length}</span><small>Ziehen</small></button><button data-a="bib" aria-label="Bibliothek"><span>⋯</span><small>Biblio.</small></button><button data-a="zoneAuf" data-z="gy"><span>${S.gy.length}</span><small>Friedhof</small></button><button data-a="zoneAuf" data-z="ex"><span>${S.ex.length}</span><small>Exil</small></button>${S.cz.length || S.steuer ? `<button data-a="zoneAuf" data-z="cz"><span>${S.cz.length}</span><small>Komm.</small></button>` : ''}<button data-a="steine"><span>＋</span><small>Token</small></button></div>
  <div class="hand" data-r="hand">${S.hand.map(zeichne).join('') || '<p class="klein" style="margin:auto">Keine Karten auf der Hand</p>'}</div>`;
  el.querySelectorAll('[data-r]').forEach(x => { x.scrollLeft = roll.get(x.dataset.r) || 0; });
}
// kurz tippen: tappen oder Karte öffnen, lange drücken: alle Aktionen
{
  const el = $('#tisch'), frei = () => { clearTimeout(druecken?.t); druecken = null; if (spaeter) { spaeter = false; male(); } };
  el.addEventListener('pointerdown', e => { const k = e.target.closest('.k'); if (!k || druecken) return; const d = druecken = { u: k.dataset.u, x: e.clientX, y: e.clientY }; d.t = setTimeout(() => { if (druecken !== d) return; frei(); navigator.vibrate?.(25); karteAuf(d.u); }, 430); });
  el.addEventListener('pointermove', e => { if (druecken && Math.hypot(e.clientX - druecken.x, e.clientY - druecken.y) > 10) frei(); });
  el.addEventListener('pointerup', () => { const d = druecken; if (!d) return; frei(); const [z] = T.wo(P.S, d.u); if (z === 'bf') { const c = T.karte(P.S, d.u); tu(`${c.tap ? 'enttappt' : 'tappt'} ${wie(c)}.`, () => { c.tap = c.tap ? 0 : 1; }); } else setTimeout(() => karteAuf(d.u)); });
  el.addEventListener('pointercancel', frei); el.addEventListener('contextmenu', e => e.preventDefault());
}
const kopfKarte = c => { const k = K.get(c.id); return `<div class="gross">${c.zu ? '<span class="kb"></span>' : c.marke && !c.id ? `<span class="kb" style="background:${FARBE[c.farbe] || '#6b6f73'}"><i>${esc(c.name)}<br>${esc(c.pt)}</i></span>` : kbild(c.id, 'normal', c.rueck)}</div><h2>${esc(wie(c))}</h2>${k && !c.zu ? `<p class="klein">${esc(k.typ)} ${mana(k.kosten)} ${esc(k.pt)}</p><p class="regel">${mana(k.text)}</p>` : ''}${c.notiz ? `<p>Notiz: ${esc(c.notiz)}</p>` : ''}`; };
const zaehler = (n, a, w) => `<div class="zaehl"><span>${n}</span><button data-b="z" data-k="${a}" data-d="-1" aria-label="${n} weniger">−</button><b>${w || 0}</b><button data-b="z" data-k="${a}" data-d="1" aria-label="${n} mehr">+</button></div>`;
function karteAuf(u, zurueck) {
  const c = T.karte(P.S, u), [z] = T.wo(P.S, u);
  if (!c) { const f = Object.values(P.leute).flatMap(l => l.pub ? OFFEN.flatMap(q => l.pub[q]) : []).find(x => x.u === u); if (f) zeigBlatt(kopfKarte(f)); return; }
  const k = K.get(c.id), zauber = k && /^(Instant|Sorcery)|(Instant|Sorcery)$/.test(SF.vorn(k.typ).split(' — ')[0]), feld = z === 'bf', kn = (b, t, kl = '') => `<button data-b="${b}" class="${kl}">${t}</button>`;
  const nach = (q, unten) => () => { schliess(); schieb(u, q, unten); zurueck?.(); };
  const wahl = []; if (z !== 'bf') { if (zauber) wahl.push(kn('st', 'Ausspielen (Stapel)', 'haupt'), kn('bf', 'Aufs Spielfeld')); else wahl.push(kn('bf', z === 'hand' || z === 'cz' ? 'Ausspielen' : 'Aufs Spielfeld', 'haupt')); if (z === 'hand') wahl.push(kn('zu', 'Verdeckt ausspielen')); }
  if (z !== 'gy') wahl.push(kn('gy', z === 'st' ? 'Erledigt, auf den Friedhof' : z === 'hand' ? 'Abwerfen' : 'Friedhof', z === 'st' ? 'haupt' : '')); if (z !== 'hand') wahl.push(kn('hand', 'Auf die Hand')); if (z !== 'ex') wahl.push(kn('ex', 'Exil')); wahl.push(kn('oben', 'Auf die Bibliothek'), kn('unten', 'Unter die Bibliothek')); if (c.chef && z !== 'cz') wahl.push(kn('cz', 'Kommandozone'));
  if (feld) { wahl.push(kn('kopie', 'Kopie als Spielstein'), kn('notiz', 'Notiz')); if (k?.rueck) wahl.push(kn('dreh', 'Umdrehen')); if (c.zu) wahl.push(kn('auf', 'Aufdecken', 'haupt')); for (const p of andere()) if (P.leute[p].da) wahl.push(`<button data-b="geben" data-p="${p}">An ${esc(P.leute[p].name)} geben</button>`); }
  if (z === 'hand' && andere().length) wahl.push(kn('zeig', 'Den anderen zeigen'));
  zeigBlatt(kopfKarte({ ...c, zu: 0 }) + (feld ? zaehler('+1/+1-Marken', 'plus', c.m.plus) + zaehler('−1/−1-Marken', 'minus', c.m.minus) + (/Planeswalker/.test(k?.typ) ? zaehler('Loyalität', 'treue', c.m.treue) : '') + zaehler('Andere Marken', 'marke', c.m.marke) : '') + `<div class="reihe">${wahl.join('')}</div>`, {
    bf: nach('bf'), st: nach('st'), gy: nach('gy'), ex: nach('ex'), hand: nach('hand'), cz: nach('cz'), oben: nach('lib'), unten: nach('lib', true),
    zu: () => { schliess(); tu('spielt eine Karte verdeckt aus.', S => { T.bewege(S, u, 'bf').karte.zu = 1; }); }, auf: () => { schliess(); delete c.zu; tu(`deckt ${wie(c)} auf.`, () => {}); },
    z: e => { const a = e.dataset.k, d = +e.dataset.d; tu(`${wie(c)}: ${{ plus: '+1/+1-Marke', minus: '−1/−1-Marke', treue: 'Loyalität', marke: 'Marke' }[a]} ${d > 0 ? 'dazu' : 'weg'}.`, S => T.marke(S, u, a, d)); karteAuf(u, zurueck); },
    kopie: () => { schliess(); tu(`kopiert ${wie(c)}.`, S => { const n = T.spielstein(S, c); if (c.rueck) n.rueck = 1; }); }, dreh: () => { schliess(); tu(`dreht ${wie(c)} um.`, () => { c.rueck = c.rueck ? 0 : 1; }); },
    notiz: () => zeigBlatt(`<h2>Notiz zu ${esc(wie(c))}</h2><label><span>Alle sehen sie, zum Beispiel „liegt an Serra Angel“</span><input id="wNotiz" maxlength="60" value="${esc(c.notiz || '')}"></label><div class="reihe"><button class="haupt" data-b="ok">Speichern</button></div>`, { ok: () => { const t = $('#wNotiz').value.trim(); schliess(); tu(t ? `notiert bei ${wie(c)}: ${t}` : '', () => { if (t) c.notiz = t; else delete c.notiz; }); } }),
    geben: e => { const p = e.dataset.p; schliess(); if (!sende({ t: 'gib', karte: c }, p)) return melde('Gerade keine Verbindung.'); tu(`gibt ${wie(c)} an ${werIst(p)}.`, S => T.gib(S, u)); rueck = []; },
    zeig: () => { schliess(); sende({ t: 'zeig', ids: [c.id] }); sage(`zeigt ${wie(c)}.`); male(); },
  });
}
function zoneBlatt(titel, liste, extra = '', tun = {}) { const l = liste(); zeigBlatt(`<h2>${titel}</h2>${l.length ? `<div class="gitter">${l.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id)}${esc(wie(c))}</button>`).join('')}</div>` : '<p>Leer.</p>'}<div class="reihe">${extra}<button data-b="zu">Schließen</button></div>`, { k: e => karteAuf(e.dataset.u, () => zoneBlatt(titel, liste, extra, tun)), ...tun }); }
function bibliothek() {
  const S = P.S, n = () => Math.max(1, Math.min(99, parseInt($('#wN').value, 10) || 1));
  zeigBlatt(`<h2>Bibliothek (${S.lib.length})</h2><label><span>Wie viele Karten?</span><input id="wN" type="number" inputmode="numeric" min="1" max="99" value="1"></label><div class="reihe"><button class="haupt" data-b="zieh">Ziehen</button><button data-b="oben">Oberste ansehen</button><button data-b="muehle">Auf den Friedhof</button></div><h3>Ganze Bibliothek</h3><div class="reihe"><button data-b="such">Durchsuchen</button><button data-b="misch">Mischen</button></div>`, {
    zieh: () => { const a = n(); schliess(); tu(`zieht ${mz(a, 'Karte', 'Karten')}.`, s => T.zieh(s, a)); }, muehle: () => { const a = n(); schliess(); tu(`legt ${mz(a, 'Karte', 'Karten')} von der Bibliothek auf den Friedhof.`, s => T.muehle(s, a)); },
    oben: () => { const a = n(), us = new Set(P.S.lib.slice(0, a).map(c => c.u)); sage(`sieht sich die obersten ${a} Karten an.`); male(); zoneBlatt('Oberste Karten, links zuerst', () => P.S.lib.filter(c => us.has(c.u))); },
    such: () => { sage('durchsucht die Bibliothek.'); male(); zoneBlatt('Bibliothek', () => [...P.S.lib].sort((a, b) => wie(a).localeCompare(wie(b))), '<button class="haupt" data-b="misch">Fertig und mischen</button>', { misch }); }, misch });
}
const misch = () => { schliess(); tu('mischt die Bibliothek.', S => T.mische(S.lib)); };
async function steine() {
  const ids = [...new Set([...P.S.lib, ...P.S.hand, ...P.S.bf, ...P.S.gy, ...P.S.ex, ...P.S.cz].flatMap(c => K.get(c.id)?.marken || []))];
  const mal = l => zeigBlatt(`<h2>Spielstein erzeugen</h2><div class="gitter">${l.map(i => `<button data-b="k" data-i="${i}">${kbild(i, 'small')}${esc(K.get(i)?.name)} ${esc(K.get(i)?.pt)}</button>`).join('')}</div><label style="margin-top:12px"><span>Bei Scryfall suchen</span><input id="wSuch" placeholder="z. B. Soldier" autocomplete="off"></label><button data-b="such">Suchen</button><h3>Eigener Spielstein</h3><label><span>Name</span><input id="wName" maxlength="40" value="Spielstein"></label><label><span>Stärke und Widerstand</span><input id="wPt" maxlength="9" value="1/1"></label><label><span>Farbe</span><select id="wF"><option value="">Farblos</option><option value="W">Weiß</option><option value="U">Blau</option><option value="B">Schwarz</option><option value="R">Rot</option><option value="G">Grün</option></select></label><button class="haupt" data-b="eigen">Erzeugen</button>`, {
    k: e => { const k = K.get(e.dataset.i); schliess(); tu(`erzeugt ${k?.name || 'einen Spielstein'}.`, S => T.spielstein(S, { id: e.dataset.i })); }, eigen: () => { const x = { name: $('#wName').value.trim() || 'Spielstein', pt: $('#wPt').value.trim(), farbe: $('#wF').value }; schliess(); tu(`erzeugt ${x.name} ${x.pt}.`, S => T.spielstein(S, x)); },
    such: async () => { const t = $('#wSuch').value.trim(); if (!t) return; try { const r = await SF.sucheMarken(t); if (r.length) mal(r.map(k => k.id)); else melde('Keinen Spielstein gefunden.'); } catch (e) { melde(e.message); } } });
  mal(ids.filter(i => K.has(i))); if (ids.some(i => !K.has(i))) SF.sorgeFuer(ids).then(() => { if ($('#blatt').open && $('#wSuch') && !$('#wSuch').value && !$('#blatt').contains(document.activeElement?.closest('input'))) mal(ids.filter(i => K.has(i))); }).catch(() => {});
}
function leben() {
  const S = P.S, um = (f, t) => { tu(t, f); leben(); };
  zeigBlatt(`<h2>Leben</h2><div class="code" style="letter-spacing:0">${S.leben}</div><div class="reihe">${[-10, -5, -1, 1, 5, 10].map(d => `<button data-b="l" data-d="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>${zaehler('Giftmarken', 'gift', S.gift)}${P.leben === 40 ? andere().map(p => zaehler(`Kommandeursschaden von ${esc(werIst(p))}`, p, S.chef[p])).join('') + zaehler('Kommandeur gespielt', 'steuer', S.steuer) : ''}<div class="reihe"><button class="haupt" data-b="zu">Fertig</button></div>`, {
    l: e => { const d = +e.dataset.d; um(s => { s.leben += d; }, `hat jetzt ${S.leben + d} Leben.`); }, z: e => { const a = e.dataset.k, d = +e.dataset.d; if (a === 'gift' || a === 'steuer') um(s => { s[a] = Math.max(0, s[a] + d); }, a === 'gift' ? `hat jetzt ${Math.max(0, S.gift + d)} Giftmarken.` : ''); else um(s => { const alt = s.chef[a] || 0, neu = Math.max(0, alt + d); s.chef[a] = neu; s.leben -= neu - alt; }, `bekommt Kommandeursschaden von ${werIst(a)}: ${Math.max(0, (S.chef[a] || 0) + d)}.`); } });
}
function gegInfo(p) { const l = P.leute[p], q = l?.pub; if (!q) return; const teil = (n, a) => a.length ? `<h3>${n} (${a.length})</h3><div class="gitter">${a.map(c => `<button data-b="k" data-u="${esc(c.u)}">${kbild(c.id, 'small')}${esc(wie(c))}</button>`).join('')}</div>` : ''; zeigBlatt(`<h2>${esc(l.name)}</h2><p>${q.leben} Leben · ${mz(q.hand, 'Handkarte', 'Handkarten')} · ${q.lib} in der Bibliothek${q.gift ? ` · ${q.gift} Gift` : ''}${q.steuer ? ` · Kommandeur ${q.steuer}× gespielt` : ''}</p>${Object.entries(q.chef).filter(x => x[1]).map(([v, n]) => `<p>${n} Kommandeursschaden von ${esc(werIst(v))}</p>`).join('')}${teil('Kommandozone', q.cz)}${teil('Friedhof', q.gy)}${teil('Exil', q.ex)}<div class="reihe"><button data-b="zu">Schließen</button></div>`, { k: e => karteAuf(e.dataset.u) }); }
function menue() {
  zeigBlatt(`<h2>Menü</h2><div class="reihe"><button data-b="undo" ${rueck.length ? '' : 'disabled'}>Letzten Schritt zurück</button><button data-b="ent">Alles enttappen</button><button data-b="w20">Würfel W20</button><button data-b="w6">Würfel W6</button><button data-b="muenze">Münze werfen</button>${andere().length ? '<button data-b="hand">Ganze Hand zeigen</button>' : ''}<button data-b="mull">Mulligan</button>${P.host || P.allein ? '<button data-b="neu">Neue Partie</button>' : ''}<button data-b="raus">Zur App zurück</button><button class="weg" data-b="ende">Partie verlassen</button></div>${P.allein ? '' : `<p class="klein" style="margin-top:12px">Code der Partie: ${P.code}</p>`}`, {
    undo: () => { schliess(); const a = rueck.pop(); if (a) { P.S = JSON.parse(a); sage('nimmt den letzten Schritt zurück.'); zeigMich(); sichern(); male(); } }, ent: () => { schliess(); tu('enttappt alles.', T.enttappe); }, mull: mulligan,
    w20: () => wurf(`würfelt ${T.zufall(20) + 1} (W20).`), w6: () => wurf(`würfelt ${T.zufall(6) + 1} (W6).`), muenze: () => wurf(`wirft eine Münze: ${T.zufall(2) ? 'Kopf' : 'Zahl'}.`),
    hand: () => { schliess(); sende({ t: 'zeig', ids: P.S.hand.map(c => c.id) }); sage('zeigt die ganze Hand.'); male(); }, neu: () => zeigBlatt('<h2>Neue Partie mit denselben Leuten?</h2><p>Alle bekommen eine neue Starthand.</p><div class="reihe"><button class="haupt" data-b="ok">Neu starten</button><button data-b="zu">Abbrechen</button></div>', { ok: los }), raus: () => { schliess(); $('#tisch').hidden = true; schlafen(); app.zeig('spielen'); }, ende: verlassen });
}
const wurf = t => { schliess(); sage(t); melde(P.log.at(-1)); sichern(); male(); };
function los() { schliess(); const id = Math.random().toString(36).slice(2, 10), reihe = T.mische([ich.pid, ...Object.keys(P.leute).filter(p => P.leute[p].da && P.leute[p].bereit)]); if (!P.allein && reihe.length < 2) return melde('Es ist noch niemand bereit.'); beginn(id, reihe, { nr: 0, i: 0 }); lage(); zeigMich(); }
function verlassen() { zeigBlatt('<h2>Partie verlassen?</h2><p>Dein Spielfeld geht dabei verloren.</p><div class="reihe"><button class="weg" data-b="ok">Verlassen</button><button data-b="zu">Abbrechen</button></div>', { ok: () => { schliess(); netz?.zu(); netz = null; P = null; jetztSichern(); $('#tisch').hidden = true; schlafen(); if (location.hash) history.replaceState(null, '', location.pathname); app.zeig('spielen', true); } }); }
const nameDa = () => { const n = $('#spName'); if (n) ich.name = n.value.trim().slice(0, 20); leg('ich', ich); if (!ich.name) { melde('Trag zuerst deinen Namen ein.'); n?.focus(); return false; } return true; };

export const TUN = {
  eroeffnen: () => { if (!nameDa()) return; neueP(neuerCode(), true); verbinde(); sichern(); app.zeig(null, true); },
  beitreten: () => { const c = codeSauber($('#spCode').value); if (c.length !== 6) return melde('Der Code hat sechs Zeichen.'); if (!nameDa()) return; neueP(c, false); verbinde(); sichern(); app.zeig(null, true); },
  allein: () => { if (!spielbar(deck())) return; neueP('', true); P.allein = true; if ($('#spName')) ich.name = $('#spName').value.trim(); los(); },
  teilen: async () => { const url = `${location.origin}${location.pathname}#${P.code}`, text = `Spiel mit mir Magic im Kartenduell. Code: ${P.code}`; if (window.KartenduellApp) return window.KartenduellApp.teilen(`${text}\n${url}`); if (navigator.share) try { return await navigator.share({ title: 'Kartenduell', text, url }); } catch (e) { if (e.name === 'AbortError') return; } melde(await kopier(url) ? 'Link kopiert.' : url, 6000); },
  los, verlassen, tischAuf: zeigTisch, spMenue: menue, leben, bib: bibliothek, steine, ziehen: () => { if (P.S.lib.length) tu('zieht eine Karte.', S => T.zieh(S)); else melde('Die Bibliothek ist leer.'); },
  zoneAuf: e => { const z = e.dataset.z; zoneBlatt(T.ZONEN[z], () => P.S[z]); }, gegWahl: e => { gegner = e.dataset.p; male(); }, gegInfo: e => gegInfo(e.dataset.p),
  verlauf: () => zeigBlatt(`<h2>Verlauf</h2><div class="verlauf">${[...P.log].reverse().map(t => `<p>${esc(t)}</p>`).join('')}</div>`),
  zugEnde: () => { if (!P.allein && stand !== 'offen') return melde('Gerade keine Verbindung. Ich versuche es weiter.'); let i = P.zug.i; do i = (i + 1) % P.reihe.length; while (P.reihe[i] !== ich.pid && !P.leute[P.reihe[i]]?.da); const z = { nr: P.zug.nr + 1, i }; if (!P.allein) sende({ t: 'zug', zug: z }); neuerZug(z); male(); },
};
