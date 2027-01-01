import as from 'node:assert';
import * as T from '../js/tisch.js';
import * as C from '../js/computer.js';
import * as W from '../js/wirken.js';
import * as Z from '../js/zugregeln.js';

const K = new Map(); let nr = 0;
const karte = (name, typ, kosten = '', x = {}) => { const k = { id: name, name, typ, kosten, text: '', pt: '', farben: [...new Set(kosten.match(/[WUBRG]/g) || [])], mw: [...kosten.matchAll(/\{(\w+)\}/g)].reduce((a, m) => a + (/^\d+$/.test(m[1]) ? +m[1] : m[1] === 'X' ? 0 : 1), 0), ...x }; K.set(name, k); return k; };
const Wald = karte('Forest', 'Basic Land — Forest', '', { text: '({T}: Add {G}.)', farben: ['G'] }), Ebene = karte('Plains', 'Basic Land — Plains', '', { text: '({T}: Add {W}.)', farben: ['W'] });
karte('Evolving Wilds', 'Land', '', { text: '{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.' });
karte('Selesnya Sanctuary', 'Land', '', { text: 'This land enters tapped.\n{T}: Add {G}{W}.', farben: ['G', 'W'] });
karte('Command Tower', 'Land', '', { text: "{T}: Add one mana of any color in your commander's color identity." });
karte('Brushland', 'Land', '', { text: '{T}: Add {C}.\n{T}: Add {G} or {W}. This land deals 1 damage to you.', farben: ['G', 'W'] });
karte('Sol Ring', 'Artifact', '{1}', { text: '{T}: Add {C}{C}.' });
karte('Llanowar Elves', 'Creature — Elf Druid', '{G}', { text: '{T}: Add {G}.', pt: '1/1' });
const Baer = karte('Bear', 'Creature — Bear', '{1}{G}', { pt: '2/2' });
karte('Raging Goblin', 'Creature — Goblin', '{R}', { pt: '1/1', text: 'Haste' });
karte('Wall', 'Creature — Wall', '{1}{W}', { pt: '0/4', text: 'Defender' });
karte('Berserker', 'Creature — Orc', '{2}{R}', { pt: '3/3', text: 'This creature attacks each combat if able.' });
const Wuchs = karte('Giant Growth', 'Instant', '{G}', { text: 'Target creature gets +3/+3 until end of turn.' });
const Blitzbaer = karte('Flashbear', 'Creature — Bear', '{1}{G}', { pt: '2/2', text: 'Flash' });
const Karten = karte('Divination', 'Sorcery', '{2}{U}', { text: 'Draw two cards.' });
const Gegen = karte('Cancel', 'Instant', '{1}{U}{U}', { text: 'Counter target spell.' });
const Feuer = karte('Blaze', 'Sorcery', '{X}{R}', { text: 'Blaze deals X damage to any target.' });
const Otter = karte('Otter', 'Creature — Otter', '{1}{G}', { pt: '2/2', text: 'Offspring {2}' });
karte('Azusa', 'Legendary Creature — Human', '{2}{G}', { pt: '1/2', text: 'You may play two additional lands on each of your turns.' });
const Kicker = karte('Kicked', 'Sorcery', '{G}', { text: 'Kicker {2}\nDraw a card.' });
karte('Jace', 'Legendary Planeswalker — Jace', '{2}{U}', { pt: '3', text: '+1: Draw a card.\n−3: Draw two cards.\n−X: Draw a card.' });
karte('Schwert', 'Artifact — Equipment', '{1}', { text: 'Equipped creature gets +1/+1.\nEquip {1}' });
karte('Werkstatt', 'Artifact', '{2}', { text: '{1}, {T}, Sacrifice this artifact: Draw a card.\n{2}: This artifact gains flying until end of turn. Activate only once each turn.\nPay 3 life: Draw a card.\nSacrifice another creature: Scry 1.' });
karte('Schatz', 'Token Artifact — Treasure', '', { text: '{T}, Sacrifice this token: Add one mana of any color.' });
const Doppel = karte('Bonecrusher // Stomp', 'Creature — Giant // Instant — Adventure', '{2}{R} // {1}{R}', { pt: '4/3', text: 'Bonecrusher: \n\nStomp: Stomp deals 2 damage to any target.' });
const Landseite = karte('Rebirth // Mire', 'Instant // Land', '{B}', { text: 'Rebirth: Draw a card.\n\nMire: Mire enters tapped.\n{T}: Add {B}.', farben: ['B'] });
karte('Turm', 'Artifact', '{2}', { text: 'You have no maximum hand size.' });

const neu = (...feld) => { const S = T.neu('a', [], 20); Z.neuerZug(S); feld.forEach(n => lege(S, n)); return S; };
const lege = (S, n, x = {}) => { const c = { u: `a-${++nr}`, id: n, own: 'a', tap: 0, m: {}, ...x }; S.bf.push(c); return c; };
const mein = { dran: true, stapel: false }, fremd = { dran: false, stapel: false };
const spielt = (S, k, l = mein, w) => Z.warumNichtSpielen(S, K, k, l, { u: 'a-0', id: k.id }, w);

// Länder: eins pro Zug, nur in der eigenen Hauptphase
{ const S = neu(); as.equal(spielt(S, Wald), ''); as.match(spielt(S, Wald, fremd), /Hauptphase/); S.laender = 1; as.match(spielt(S, Wald), /schon ein Land/);
  lege(S, 'Azusa'); as.equal(Z.landGrenze(S, K), 3); as.equal(spielt(S, Wald), ''); S.laender = 3; as.match(spielt(S, Wald), /3 Länder/);
  S.extraLand = Z.extraLand({ text: 'You may play an additional land this turn.' }); as.equal(spielt(S, Wald), '');
  Z.setzePhase(S, 'kampf'); as.match(spielt(S, Wald), /Hauptphase/); Z.neuerZug(S); as.equal(Z.phase(S), 'h1'); as.equal(S.laender, 0); as.equal(Z.landGrenze(S, K), 3); }
// Zeitpunkt
{ const S = neu(); as.equal(spielt(S, Baer), ''); as(spielt(S, Baer, fremd)); as(spielt(S, Baer, { dran: true, stapel: true }));
  for (const p of ['kampf', 'ende']) { Z.setzePhase(S, p); as(spielt(S, Karten), p); as.equal(spielt(S, Blitzbaer), ''); } Z.setzePhase(S, 'h2'); as.equal(spielt(S, Karten), '');
  as.equal(spielt(S, Blitzbaer, { dran: false, stapel: true }), '', 'Aufblitzen jederzeit'); as.equal(spielt(S, Wuchs, { dran: false, stapel: true }), '', 'Spontanzauber jederzeit');
  const w = W.welt({ K }, S); as.match(spielt(S, Wuchs, mein, w), /Ziel/); lege(S, 'Bear'); as.equal(spielt(S, Wuchs, mein, w), '');
  as.match(spielt(S, Gegen, mein, w), /Stapel/); as.equal(spielt(S, Gegen, { dran: false, stapel: true, zauber: [Baer] }, w), ''); }
// Mana: Farben, Vorrat, Kommandeurssteuer
{ const S = neu('Forest', 'Plains', 'Plains'), p = k => Z.preis(S, K, {}, k);
  as(Z.kannZahlen(S, K, '{1}{G}')); as.match(Z.warumKeinMana(S, K, '{G}{G}'), /farbiges Mana.*2× Grün/); as.match(Z.warumKeinMana(S, K, '{3}{G}'), /4 Mana, du hast 3/); as.equal(Z.warumKeinMana(S, K, '{W/G}{G}{1}'), '');
  as.match(Z.warumKeinMana(S, K, p(Karten).kosten), /Blau/);
  Z.tappe(S, K, S.bf[1]); as.equal(S.vorrat.length, 1); as(Z.zahle(S, K, '{1}')); as.deepEqual([S.vorrat.length, S.bf.filter(c => c.tap).length], [0, 1], 'angetipptes Mana zuerst');
  as(!Z.zuruecktappen(S, K, S.bf[1]), 'verbraucht'); Z.tappe(S, K, S.bf[0]); as(Z.zuruecktappen(S, K, S.bf[0])); as.deepEqual([S.bf[0].tap, S.vorrat.length], [0, 0]);
  Z.tappe(S, K, S.bf[0]); Z.setzePhase(S, 'kampf'); as.deepEqual([S.vorrat.length, Z.manaDa(S, K)], [0, 2], 'Vorrat verfällt, unbenutztes Land wird wieder frei'); as(!Z.zahle(S, K, '{3}')); as.equal(S.bf[2].tap, 0, 'bei Misserfolg bleibt alles'); }
{ const S = neu('Sol Ring'); as(Z.zahle(S, K, '{1}')); as.equal(S.vorrat.length, 1, 'zweites Mana bleibt im Vorrat'); as(Z.zahle(S, K, '{C}')); as.equal(Z.manaDa(S, K), 0); }
{ const S = neu('Forest', 'Forest', 'Plains'); Z.zahle(S, K, '{1}{G}'); as.equal(S.bf[2].tap, 0, 'seltene Farbe bleibt übrig'); }
{ const S = neu('Evolving Wilds'); as.equal(Z.manaDa(S, K), 0, 'Suchland gibt kein Mana'); lege(S, 'Selesnya Sanctuary'); as.equal(Z.manaDa(S, K), 2); as(Z.kannZahlen(S, K, '{G}{W}')); as(!Z.kannZahlen(S, K, '{G}{G}')); }
{ const S = neu('Brushland'); as(Z.kannZahlen(S, K, '{C}')); as(Z.kannZahlen(S, K, '{W}')); as(!Z.kannZahlen(S, K, '{R}')); }
{ const S = neu('Command Tower'); S.cz.push({ u: 'a-c', id: 'Bear', chef: 1, own: 'a' }); as(Z.kannZahlen(S, K, '{G}')); as(!Z.kannZahlen(S, K, '{R}'), 'nur Farben des Kommandeurs');
  S.steuer = 2; as.deepEqual(Z.preis(S, K, S.cz[0], Baer), { kosten: '{1}{G}', steuer: 4 }); }
// X und Zusatzkosten
{ const S = neu('Forest', 'Forest', 'Forest'); karte('Mountain', 'Basic Land — Mountain', '', { farben: ['R'] }); lege(S, 'Mountain');
  as.equal(Z.maxX(S, K, {}, Feuer), 3); const p = Z.preis(S, K, {}, Feuer, { x: 3 }); as(Z.zahle(S, K, p.kosten, p.steuer)); as.equal(Z.manaDa(S, K), 0);
  as.deepEqual(Z.zusatz(Otter), [{ art: 'offspring', name: 'Offspring', kosten: '{2}' }]); as.equal(Z.zusatz(Kicker)[0].kosten, '{2}'); as.equal(Z.preis(S, K, {}, Otter, { dazu: ['{2}'] }).kosten, '{1}{G}{2}'); }
// Einsatzverzögerung
{ const S = neu(), e = lege(S, 'Llanowar Elves'); Z.kommt(e, K); as.match(Z.warumNichtTappen(e, K), /Einsatzverzögerung/); as.equal(Z.manaDa(S, K), 0); as(Z.warumNichtAngreifen(e, K));
  const g = lege(S, 'Raging Goblin'); Z.kommt(g, K); as.equal(Z.warumNichtAngreifen(g, K), '', 'Eile'); const r = lege(S, 'Sol Ring'); Z.kommt(r, K); as.equal(Z.manaDa(S, K), 2, 'Artefakte sofort');
  Z.neuerZug(S); as.equal(Z.warumNichtAngreifen(e, K), ''); as.equal(Z.manaDa(S, K), 3); e.tap = 1; as.match(Z.warumNichtAngreifen(e, K), /getappt/); as.match(Z.warumNichtAngreifen(lege(S, 'Wall'), K), /Verteidiger/); as.match(Z.warumNichtAngreifen(r, K), /keine Kreatur/);
  const b = lege(S, 'Berserker'); as.deepEqual(Z.mussAngreifen(S, K), [b]); }
// Fähigkeiten
{ const S = neu('Forest'), c = lege(S, 'Werkstatt'), [weg, einmal, leben, hand] = Z.faehigkeiten(K.get('Werkstatt'));
  as.deepEqual([weg.mana, weg.tappen, weg.opfern, leben.leben, hand.sonst.length], ['{1}', true, true, 3, 1]); as.equal(Z.warumNichtAkt(S, K, c, weg, fremd), ''); c.tap = 1; as.match(Z.warumNichtAkt(S, K, c, weg, mein), /getappt/);
  lege(S, 'Forest'); as(Z.zahleAkt(S, K, c, einmal)); S.bf.forEach(c => { c.tap = 0; }); as.match(Z.warumNichtAkt(S, K, c, einmal, mein), /einmal pro Zug/); Z.neuerZug(S); as.equal(Z.warumNichtAkt(S, K, c, einmal, mein), '');
  S.leben = 2; as.match(Z.warumNichtAkt(S, K, c, leben, mein), /3 Leben/); as.deepEqual(Z.faehigkeiten(K.get('Schatz'))[0].gibt, ['WUBRG']); as.equal(Z.faehigkeiten(Wuchs).length, 0);
  const j = lege(S, 'Jace'); Z.kommt(j, K); as.equal(j.m.treue, 3); const [plus, minus, x] = Z.faehigkeiten(K.get('Jace')); as.deepEqual([plus.treue, minus.treue, x.treue], [1, -3, 'x']); as(Z.warumNichtAkt(S, K, j, plus, fremd)); Z.zahleAkt(S, K, j, minus); as.deepEqual(Z.ohneTreue(S), [j]); as.match(Z.warumNichtAkt(S, K, j, plus, mein), /einmal/);
  const a = Z.ausruesten(K.get('Schwert')); as.equal(a.mana, '{1}'); as.equal(Z.warumNichtAkt(S, K, c, a, mein), ''); Z.setzePhase(S, 'kampf'); as(Z.warumNichtAkt(S, K, c, a, mein)); }
// zweite Kartenseite
{ const b = Z.andereSeite(Doppel); as.deepEqual([b.name, b.kosten, b.text], ['Stomp', '{1}{R}', 'Stomp deals 2 damage to any target.']); as.equal(spielt(neu(), b, fremd), ''); as(spielt(neu(), Doppel, fremd)); as(Z.istLand(Z.andereSeite(Landseite))); as.equal(Z.andereSeite(Baer), null);
  const S = neu(), c = lege(S, Landseite.id, { rueck: 1 }); as(Z.kannZahlen(S, K, '{B}')); c.rueck = 0; as.equal(Z.manaDa(S, K), 0); }
// Blocks
{ const a = { c: { u: 'x' }, w: { bedrohlich: true } }, D = neu(); as(Z.warumBlocksNicht([a], D, K, { x: ['1'] })); as.equal(Z.warumBlocksNicht([a], D, K, { x: ['1', '2'] }), ''); as.equal(Z.warumBlocksNicht([a], D, K, {}), '');
  // geblockt bleibt geblockt (509.1h)
  const A = neu(), b = lege(A, 'Bear'); as.equal(C.kampf(A, D, [b.u], { [b.u]: ['weg-1'] }, K, { a: A, b: D }).schaden, 0); b.tap = 0; as.equal(C.kampf(A, D, [b.u], {}, K, { a: A, b: D }).schaden, 2); }
// Aufräumen und zustandsbasierte Aktionen
{ const S = neu(); for (let i = 0; i < 9; i++) S.hand.push({ u: 'h' + i, id: 'Forest' }); as.equal(Z.zuVieleKarten(S, K), 2); lege(S, 'Turm'); as.equal(Z.zuVieleKarten(S, K), 0);
  const c = lege(S, 'Bear', { m: { plus: 3, minus: 1 } }); Z.marken(S); as.deepEqual(c.m, { plus: 2 }); as.equal(Z.legenden(S, K), null); lege(S, 'Azusa'); as.equal(Z.legenden(S, K), null); lege(S, 'Azusa'); as.equal(Z.legenden(S, K).length, 2); S.bf.at(-1).legOk = 1; as.equal(Z.legenden(S, K), null);
  as.deepEqual([Z.nachUnten(1, 2), Z.nachUnten(1, 3), Z.nachUnten(3, 4)], [1, 0, 2]); }
// lohnt ein Stopp zum Reagieren?
{ const S = neu('Forest'); as(!Z.kannReagieren(S, K)); S.hand.push({ u: 'h', id: 'Bear' }); as(!Z.kannReagieren(S, K)); S.hand.push({ u: 'i', id: 'Giant Growth' }); as(Z.kannReagieren(S, K)); S.bf[0].tap = 1; as(!Z.kannReagieren(S, K)); }
// Stapel des Computers: alles außer Ländern wartet, Auslöser und Fähigkeiten auch
{ karte('Island', 'Basic Land — Island', '', { farben: ['U'] }); const NurKr = karte('Essence Scatter', 'Instant', '{1}{U}', { text: 'Counter target creature spell.' }), NurNicht = karte('Negate', 'Instant', '{1}{U}', { text: 'Counter target noncreature spell.' });
  as.equal(Z.gegenziele(NurKr, [Baer, Wuchs]).length, 1); as.deepEqual(Z.gegenziele(NurNicht, [Baer, Wuchs]), [Wuchs]); as.equal(Z.gegenzauber(Baer), null);
  const M = neu('Island', 'Island'); M.hand.push({ u: 'm1', id: 'Essence Scatter' }); const w = W.welt({ K }, M);
  as(!Z.kannReagieren(M, K, {}, w), 'Gegenzauber ohne Zauber'); as(Z.kannReagieren(M, K, { zauber: [Baer] }, w)); as(!Z.kannReagieren(M, K, { zauber: [Karten] }, w), 'falsche Art'); M.bf[0].tap = 1; as(!Z.kannReagieren(M, K, { zauber: [Baer] }, w), 'kein Mana');
  karte('Besucher', 'Creature — Cat', '{G}', { text: 'When Besucher enters, draw a card.', pt: '1/1' });
  const B = T.neu('c1', [], 20); Object.assign(B, { stufe: 2, runde: 1 }); const leg = (z, id) => { const c = { u: `c1-${++nr}`, id, own: 'c1', tap: 0, m: {} }; B[z].push(c); return c; };
  leg('bf', 'Forest'); const b = leg('hand', 'Besucher'); leg('lib', 'Forest'); const stapel = [], welt = { alle: { a: M, c1: B }, K, stapel, zufall: () => 1 };
  as(C.zaubern(B, K, 2, () => 1, welt)); as.deepEqual([B.st.length, B.bf.length, stapel.length], [1, 1, 1], 'Kreatur liegt auf dem Stapel');
  const kopie = JSON.parse(JSON.stringify(stapel)); as.deepEqual(kopie, stapel, 'speicherbar');
  W.verrechne(W.welt(welt, B), stapel.pop()); as(B.bf.includes(T.karte(B, b.u)) && !B.st.length); as.deepEqual([stapel.length, stapel[0].art, B.hand.length], [1, 'faehig', 0], 'Auslöser wartet');
  W.verrechne(W.welt(welt, B), JSON.parse(JSON.stringify(stapel.pop()))); as.equal(B.hand.length, 1, 'Auslöser verrechnet'); }
// Karten des Menschen: dieselbe Engine, Ziele und Entscheidungen kommen von ihm
{ karte('Artist', 'Creature — Vampire', '{1}{B}', { text: 'Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life.', pt: '0/1' });
  karte('Schutzvogel', 'Creature — Bird', '{U}', { text: 'Ward {2}', pt: '1/1' }); karte('Fluch', 'Creature — Bird', '{U}', { text: 'Hexproof', pt: '1/1' }); karte('Graeber', 'Creature — Zombie', '{B}', { text: 'When this creature enters, you may return target creature card from your graveyard to your hand.', pt: '2/2' });
  karte('Schreck', 'Creature — Plant', '{G}', { text: 'Landfall — Whenever a land you control enters, you gain 1 life.', pt: '0/3' }); karte('Seltsam', 'Creature — Plant', '{G}', { text: 'Whenever this creature attacks, something strange happens.', pt: '1/1' });
  const auf = () => { const M = neu(), B = T.neu('c1', [], 20); Object.assign(B, { stufe: 2, runde: 1 }); M.pid = 'a'; B.pid = 'c1'; const stapel = []; return { M, B, stapel, w: W.welt({ alle: { a: M, c1: B }, K, stapel, mensch: 'a' }, M) }; }, leg = (S, z, id) => { const c = { u: `${S.pid}-${++nr}`, id, own: S.pid, tap: 0, m: {} }; S[z].push(c); return c; };
  // Ziele: fluchsicher nicht wählbar, Ward kostet
  { const { M, B, w } = auf(), a = leg(B, 'bf', 'Schutzvogel'), q = leg(M, 'hand', 'Bear'); leg(B, 'bf', 'Fluch'); const fx = [{ t: 'schaden', n: 3, ziel: { art: 'creature' } }], f = W.fragen(w, 'a', q, fx); as.deepEqual(f.map(x => x.liste), [[{ pid: 'c1', u: a.u }]]);
    const z = W.zieleAus(fx, [{ i: 0, wahl: f[0].liste }]); as.equal(W.wardSumme(w, 'a', z), '{2}'); as(W.hatZiel(w, 'a', q, fx, z)); B.bf = []; as(!W.hatZiel(w, 'a', q, fx, z), '608.2b'); }
  // gleichzeitiger Tod: beide gesehen; die Ziele fragt die Oberfläche ab
  { const { M, B, stapel, w } = auf(), a = leg(M, 'bf', 'Artist'), b = leg(B, 'bf', 'Bear'); a.dmg = 1; b.dmg = 9; W.aktualisiere(w); as.equal(stapel.length, 2, 'eigener und fremder Tod'); as(stapel.every(e => e.pid === 'a' && !e.ziele && JSON.stringify(e))); W.fuehre(w, 'a', a, stapel[0].fx, { ziele: [[{ spieler: 'c1' }], []], bezahlt: true }); as.deepEqual([M.leben, B.leben], [21, 19]); }
  // „you may“ ist markiert, Landfall, unbekannter Text wird zum Zettel, nie beides
  { const { M, B, stapel, w } = auf(), g = leg(M, 'bf', 'Graeber'); W.eintritt(w, 'a', g); as.equal(stapel.length, 1); as(stapel.pop().fx[0].darf);
    leg(M, 'bf', 'Schreck'); W.eintritt(w, 'a', leg(M, 'bf', 'Forest')); as.equal(stapel.pop().fx[0].t, 'leben'); as.equal(stapel.length, 0);
    const s = leg(M, 'bf', 'Seltsam'); W.ausloese(w, 'a', s, 'angriff'); as.deepEqual(stapel.map(e => e.art), ['hand']); stapel.length = 0; W.ausloese(w, 'c1', leg(B, 'bf', 'Seltsam'), 'angriff'); as.equal(stapel.length, 0);
    w.mensch = null; W.ausloese(w, 'a', s, 'angriff'); W.eintritt(w, 'a', g); as.equal(stapel.length, 0, 'freier Tisch: nichts von selbst'); }
  // Entscheidungen: Hellsicht, Abwerfen
  { const { M, w, stapel } = auf(), q = leg(M, 'bf', 'Bear'), [x, y, z] = ['Bear', 'Forest', 'Island'].map(i => leg(M, 'lib', i)); W.fuehre(w, 'a', q, [{ t: 'scry', n: 3 }], { nur: 0, ziele: [[]], wahl: { unten: [x.u], oben: [z.u, x.u, y.u] } }); as.deepEqual(M.lib.map(c => c.u), [z.u, y.u, x.u]);
    const h = leg(M, 'hand', 'Bear'); leg(M, 'hand', 'Forest'); W.fuehre(w, 'a', q, [{ t: 'abwurf', n: 1, an: 'ich' }], { nur: 0, ziele: [[]], wahl: [h.u] }); as.deepEqual([M.gy[0].u, M.hand.length], [h.u, 1]);
    W.fuehre(w, 'c1', q, [{ t: 'abwurf', n: 1, an: 'gegner' }], { ziele: [[]] }); as.equal(stapel.at(-1).pid, 'a', 'fremder Abwurf fragt'); as.equal(M.hand.length, 1); } }
console.log('Zugregeln in Ordnung');
