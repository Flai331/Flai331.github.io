// Regelbasierter Leser für die englischen Kartentexte von Scryfall. Reine Funktionen, keine KI.
// Jede Regel muss einen Satz vollständig treffen. Was nicht passt, landet in „offen“ und wird nicht ausgeführt; geraten wird nie.
import { vorn } from './scryfall.js';
import * as E from './erklaerung.js';

export const STICHWORTE = ['flying', 'reach', 'vigilance', 'haste', 'trample', 'deathtouch', 'first strike', 'double strike', 'lifelink', 'menace', 'indestructible', 'defender', 'flash', 'hexproof', 'shroud', 'prowess'];
const ZAHL = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20 };
const N = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|twenty|\\d+|x)';
const zahl = s => s === 'x' ? 'x' : ZAHL[s] ?? +s;
const FARBE = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
const ARTEN = 'creature or planeswalker|artifact or enchantment|nonland permanent|creature|permanent|artifact|enchantment|planeswalker|land';

const kw = s => STICHWORTE.includes(s) ? s : null;
/** „flying“, „vigilance and trample“, „first strike, vigilance, trample, and haste“ -> Liste oder null */
export function stichworte(s) {
  const l = s.split(/,\s*and\s+|,\s*|\s+and\s+/).map(x => x.trim()).filter(Boolean);
  return l.length && l.every(kw) ? l : null;
}
const EINZAHL = w => ({ elves: 'elf', dwarves: 'dwarf', wolves: 'wolf', mice: 'mouse', merfolk: 'merfolk' })[w] || w.replace(/ies$/, 'y').replace(/s$/, '');

// ---- Ziele ----
/** Bedingung hinter der Kartenart: „with power 4 or greater“ usw. */
function bedingung(s) {
  if (!s) return {};
  let m;
  if ((m = s.match(/^ with (power or toughness|power|toughness|mana value) (\d+) or (greater|less)$/))) return { bed: { was: { 'power or toughness': 'stwd', power: 'st', toughness: 'wd', 'mana value': 'mw' }[m[1]], n: +m[2], min: m[3] === 'greater' } };
  if (s === ' with flying') return { flug: true };
  if (s === ' without flying') return { flug: false };
  return null;
}
const ZIEL = new RegExp(`^(?:up to (one|two|three) )?(?:(another|other) )?(?:(attacking or blocking|attacking|blocking|tapped) )?target (?:(tapped) )?(${ARTEN})s?( you control| you don't control| an opponent controls)?( with(?:out)? .+)?$`);
export function ziel(s) {
  if (s === 'any target') return { art: 'alles' };
  if (s === 'target player' || s === 'target player or planeswalker') return { art: 'spieler' };
  if (s === 'target opponent' || s === 'target opponent or planeswalker') return { art: 'spieler', seite: 'fremd' };
  if (s === 'target creature or player') return { art: 'alles' };
  const m = s.match(ZIEL); if (!m) return null;
  const b = bedingung(m[7]); if (!b) return null;
  const z = { art: m[5], ...b };
  if (m[1]) { z.bis = true; z.anzahl = ZAHL[m[1]]; }
  if (m[2]) z.andere = true;
  const lage = m[3] || m[4]; if (lage) z.lage = { 'attacking or blocking': 'kampf', attacking: 'an', blocking: 'block', tapped: 'getappt' }[lage];
  if (m[6]) z.seite = m[6] === ' you control' ? 'eigen' : 'fremd';
  return z;
}

// ---- Wirkungen ----
const plus = s => s === '+x' ? 'x' : s === '-x' ? '-x' : +s;
const PM = '([+-](?:\\d+|x))/([+-](?:\\d+|x))';
/** wer etwas bekommt: Ziel, die Karte selbst oder alle eigenen */
function wer(s) {
  if (s === '~' || s === 'it') return { selbst: true };
  if (s === 'that creature') return { jene: true };
  if (s === 'creatures you control') return { alle: 'eigen' };
  if (s === 'other creatures you control') return { alle: 'eigen', andere: true };
  if (s === 'creatures your opponents control') return { alle: 'fremd' };
  if (s === 'all creatures') return { alle: 'alle' };
  const z = ziel(s); return z && z.art === 'creature' ? { ziel: z } : null;
}

const fremd = s => s === 'target opponent' ? { nurGegner: true } : {};
const REGELN = [
  // Schaden
  [new RegExp(`^(?:~|it) deals ${N} damage to (.+)$`), m => {
    const n = zahl(m[1]);
    if (m[2] === 'each opponent') return { t: 'schaden', n, an: 'gegner' };
    if (m[2] === 'each player') return { t: 'schaden', n, an: 'jeder' };
    if (m[2] === 'you') return { t: 'schaden', n, an: 'ich' };
    const alle = m[2].match(/^each creature( with flying| without flying)?( and each player)?$/);
    if (alle) return { t: 'schaden', n, an: 'kreaturen', ...(alle[1] ? { flug: alle[1] === ' with flying' } : {}), ...(alle[2] ? { spieler: true } : {}) };
    const z = ziel(m[2]); return z && { t: 'schaden', n, ziel: z };
  }],
  // Entfernen
  [/^(destroy|exile) all (creatures|artifacts|enchantments|artifacts and enchantments|nonland permanents)( with .+| you don't control)?$/, m => {
    const b = m[3] === " you don't control" ? { seite: 'fremd' } : bedingung(m[3]);
    return b && { t: 'alle', wie: m[1] === 'exile' ? 'ex' : 'gy', art: m[2] === 'artifacts and enchantments' ? 'artifact or enchantment' : m[2].replace(/s$/, ''), ...b };
  }],
  [/^return all creatures to their owners' hands$/, () => ({ t: 'alle', wie: 'hand', art: 'creature' })],
  [/^(destroy|exile) (.+)$/, m => { const z = ziel(m[2]); return z && !['alles', 'spieler'].includes(z.art) && { t: 'weg', wie: m[1] === 'exile' ? 'ex' : 'gy', ziel: z }; }],
  [/^return (.+) to (?:its|their) owner's hand$/, m => { const z = ziel(m[1]); return z && !['alles', 'spieler'].includes(z.art) && { t: 'weg', wie: 'hand', ziel: z }; }],
  [/^return (?:(up to one) )?target (creature |permanent |instant or sorcery |)card from your graveyard to your hand$/, m => ({ t: 'zurueck', art: m[2].trim() || 'card', ...(m[1] ? { bis: true } : {}) })],
  // Karten
  [new RegExp(`^(?:you )?draw ${N} cards?$`), m => ({ t: 'zieh', n: zahl(m[1]) })],
  [new RegExp(`^each player draws ${N} cards?$`), m => ({ t: 'zieh', n: zahl(m[1]), an: 'jeder' })],
  [new RegExp(`^target player draws ${N} cards?$`), m => ({ t: 'zieh', n: zahl(m[1]), wahlSpieler: true })],
  [new RegExp(`^(?:you )?discard ${N} cards?$`), m => ({ t: 'abwurf', n: zahl(m[1]), an: 'ich' })],
  [new RegExp(`^(target player|target opponent|each opponent) discards ${N} cards?$`), m => ({ t: 'abwurf', n: zahl(m[2]), an: m[1] === 'each opponent' ? 'gegner' : 'einer', ...fremd(m[1]) })],
  [new RegExp(`^(?:you )?mill ${N} cards?$`), m => ({ t: 'muehle', n: zahl(m[1]), an: 'ich' })],
  [new RegExp(`^(target player|target opponent|each opponent) mills ${N} cards?$`), m => ({ t: 'muehle', n: zahl(m[2]), an: m[1] === 'each opponent' ? 'gegner' : 'einer', ...fremd(m[1]) })],
  [/^(scry|surveil) (\d+)$/, m => ({ t: 'scry', n: +m[2], ...(m[1] === 'surveil' ? { gy: true } : {}) })],
  // Leben
  [new RegExp(`^(?:you )?gain ${N} life$`), m => ({ t: 'leben', n: zahl(m[1]), an: 'ich' })],
  [new RegExp(`^(?:you )?lose ${N} life$`), m => ({ t: 'leben', n: zahl(m[1]), an: 'ich', minus: true })],
  [new RegExp(`^each player loses ${N} life$`), m => ({ t: 'leben', n: zahl(m[1]), an: 'jeder', minus: true })],
  [new RegExp(`^(target player|target opponent|each opponent) loses ${N} life$`), m => ({ t: 'leben', n: zahl(m[2]), an: m[1] === 'each opponent' ? 'gegner' : 'einer', minus: true, ...fremd(m[1]) })],
  // Spielsteine
  [new RegExp(`^create ${N} (tapped )?(\\d+)/(\\d+) ((?:(?:white|blue|black|red|green|colorless)(?: and )?)+) ([a-z' ]+?) (?:artifact )?creature tokens?(?: with (.+))?$`), m => {
    const k = m[7] ? stichworte(m[7]) : []; if (!k) return null;
    return { t: 'stein', n: zahl(m[1]), getappt: !!m[2], pt: `${m[3]}/${m[4]}`, farbe: FARBE[m[5].split(' ')[0]] || '', name: m[6].replace(/(^| )[a-z]/g, x => x.toUpperCase()), kw: k };
  }],
  // Marken
  [new RegExp(`^put ${N} \\+1/\\+1 counters? on each (other )?creature you control( that's a token or an? ([a-z]+))?$`), m => ({ t: 'marken', n: zahl(m[1]), alle: 'eigen', andere: !!m[2], ...(m[3] ? { nur: { marke: true, typ: m[4] } } : {}) })],
  [new RegExp(`^put ${N} \\+1/\\+1 counters? on each of (up to (?:one|two|three) target creatures.*)$`), m => { const z = ziel(m[2].replace('creatures', 'creature')); return z && { t: 'marken', n: zahl(m[1]), ziel: z }; }],
  [new RegExp(`^put ${N} \\+1/\\+1 counters? on (.+)$`), m => { const w = wer(m[2]); return w && !w.alle && { t: 'marken', n: zahl(m[1]), ...w }; }],
  [/^double the number of \+1\/\+1 counters on (?:it|that creature)$/, () => ({ t: 'verdoppeln', jene: true })],
  // Pumps bis Zugende
  [new RegExp(`^(.+?) (?:gets?) ${PM}(?: and (?:gains?|has|have) (.+?))? until end of turn(?:, where x is the number of creatures you control)?$`), m => {
    const w = wer(m[1]), k = m[4] ? stichworte(m[4]) : []; return w && k && { t: 'pump', st: plus(m[2]), wd: plus(m[3]), kw: k, ...w };
  }],
  [/^until end of turn, (.+?) gains? (.+?) and gets? ([+-](?:\d+|x))\/([+-](?:\d+|x))(, where x is the number of creatures you control)?$/, m => {
    const w = wer(m[1]), k = stichworte(m[2]); return w && k && { t: 'pump', st: plus(m[3]), wd: plus(m[4]), kw: k, ...(m[5] ? { xKreaturen: true } : {}), ...w };
  }],
  [/^(.+?) gains? (.+?) until end of turn$/, m => { const w = wer(m[1]), k = stichworte(m[2]); return w && k && { t: 'pump', st: 0, wd: 0, kw: k, ...w }; }],
  [/^(.+?) can't be blocked this turn$/, m => { const w = wer(m[1]); return w && { t: 'pump', st: 0, wd: 0, kw: ['unblockbar'], ...w }; }],
  // Biss und Kampf
  [/^target creature you control deals damage equal to its power to (.+)$/, m => { const z = ziel(m[1]); return z && z.art.startsWith('creature') && { t: 'biss', von: { art: 'creature', seite: 'eigen' }, ziel: z }; }],
  [/^it deals damage equal to its power to (.+)$/, m => { const z = ziel(m[1]); return z && z.art.startsWith('creature') && { t: 'biss', vorher: true, ziel: z }; }],
  [/^target creature you control fights (.+)$/, m => { const z = ziel(m[1]); return z && z.art === 'creature' && { t: 'biss', kampf: true, von: { art: 'creature', seite: 'eigen' }, ziel: z }; }],
  // Gegenzauber
  [/^counter target (creature |noncreature |instant or sorcery |instant |sorcery |)spell( unless its controller pays \{(\d+)\})?$/, m => ({ t: 'gegen', art: m[1].trim(), zahlt: m[3] ? +m[3] : 0 })],
  [/^tap enchanted creature$/, () => ({ t: 'tappeVerzaubert' })],
  [/^(tap|untap) (.+)$/, m => { const z = ziel(m[2]); return z && !['alles', 'spieler'].includes(z.art) && { t: m[1] === 'tap' ? 'tappen' : 'enttappen', ziel: z }; }],
  [/^(?:you )?search your library for (?:a|up to one) basic land card, (?:reveal it, )?(?:and )?put (?:it|that card) (onto the battlefield tapped|onto the battlefield|into your hand), then shuffle$/, m => ({ t: 'landsuche', nach: m[1] === 'into your hand' ? 'hand' : 'bf', getappt: /tapped/.test(m[1]) })],
];
// Wirkungen aus mehreren Sätzen, die nur zusammen Sinn ergeben
const GANZE = [
  [/^exile the top card of your library\. (?:until the end of your next turn, you may play (?:that card|it)|you may play it until the end of your next turn)\.?$/, () => ({ t: 'impuls' })],
  [/^reveal cards from the top of your library until you reveal a land card\. put that card onto the battlefield tapped and the rest on the bottom of your library in a random order\.?$/, () => ({ t: 'landfund' })],
  [/^look at the top card of your library\. if it's a land card, you may put it onto the battlefield tapped\. otherwise, put it into your hand\.?$/, () => ({ t: 'obersteLand' })],
];
const EIGEN_GUT = ['zieh', 'marken', 'leben', 'stein', 'landsuche', 'zurueck', 'scry', 'enttappen'];

function satz(s, tief = 0) {
  s = s.trim().replace(/\.$/, ''); if (!s || tief > 3) return null;
  let m;
  if ((m = s.match(/^if you control an? ([a-z]+), (.+)$/))) { const l = satz(m[2], tief + 1); return l && l.map(f => ({ ...f, wenn: { kontrolliert: m[1] } })); }
  if ((m = s.match(/^then if creatures you control have total power (\d+) or greater, (.+)$/))) { const l = satz(m[2], tief + 1); return l && l.map(f => ({ ...f, wenn: { gesamtStaerke: +m[1] } })); }
  for (const [re, f] of REGELN) { const t = s.match(re), w = t && f(t); if (w) return [w]; }
  if (s.startsWith('you may ')) { const l = satz(s.slice(8), tief + 1); return l && l.every(f => EIGEN_GUT.includes(f.t)) ? l.map(f => ({ ...f, darf: 1 })) : null; }
  if (s.startsWith('then ')) return satz(s.slice(5), tief + 1);
  for (const re of [/, then /g, /,? and /g]) for (const t of s.matchAll(re)) {
    const a = satz(s.slice(0, t.index), tief + 1), b = a && satz(s.slice(t.index + t[0].length), tief + 1);
    if (b) return [...a, ...b];
  }
  return null;
}
/** Text einer Wirkung -> Liste von Wirkungen oder null, wenn auch nur ein Teil unbekannt ist */
export function wirkungen(text) {
  const s = text.trim(); if (!s) return null;
  for (const [re, f] of GANZE) { const m = s.match(re); if (m) return [f(m)]; }
  const da = [];
  for (const t of s.split(/\.(?:\s+|$)/).map(x => x.trim()).filter(Boolean)) {
    const l = satz(t); if (!l) return null;
    // „Then it deals damage …“ braucht vorher eine eigene Kreatur als Ziel
    for (const f of l) { if (f.vorher && !da.some(x => x.t === 'pump' && x.ziel?.seite === 'eigen')) return null; da.push(f); }
    const erst = da.length - l.length + 1; for (const f of l) if (f.darf) f.darf = erst;   // gleiche Zahl = eine gemeinsame Frage
  }
  return da.length ? da : null;
}

// ---- Fähigkeiten ----
function statisch(z) {
  let m;
  if ((m = z.match(new RegExp(`^(other )?(creature tokens|creatures|[a-z]+s(?: creatures)?) you control (?:get ${PM}(?: and (?:have|gain) (.+))?|have (.+))$`)))) {
    const k = m[5] || m[6] ? stichworte(m[5] || m[6]) : [], w = m[2];
    if (!k || (m[3] && /x/.test(m[3] + m[4]))) return null;
    return { t: 'bonus', wen: 'eigen', andere: !!m[1], ...(w === 'creatures' ? {} : w === 'creature tokens' ? { marke: true } : { typ: EINZAHL(w.replace(/ creatures$/, '')) }), st: +(m[3] || 0), wd: +(m[4] || 0), kw: k };
  }
  if ((m = z.match(new RegExp(`^creatures your opponents control get ${PM}$`)))) return { t: 'bonus', wen: 'fremd', st: +m[1], wd: +m[2], kw: [] };
  if ((m = z.match(/^as long as you control (an? ([a-z]+)|(\w+) or more (lands|creatures)), (.+)$/))) {
    const wenn = m[2] ? { kontrolliert: m[2] } : { mindestens: zahl(m[3]), von: m[4].replace(/s$/, '') };
    if (wenn.mindestens !== undefined && !Number.isFinite(wenn.mindestens)) return null;
    let n = m[5].match(new RegExp(`^~ (?:gets ${PM}(?: and has (.+))?|has (.+))$`));
    if (n) { const k = n[3] || n[4] ? stichworte(n[3] || n[4]) : []; return k && { t: 'selbst', st: +(n[1] || 0), wd: +(n[2] || 0), kw: k, wenn }; }
    const x = statisch(m[5]); return x && x.t === 'bonus' ? { ...x, wenn } : null;
  }
  if ((m = z.match(new RegExp(`^~ gets ${PM} for each (other )?([a-z]+) you control$`)))) return { t: 'selbst', st: +m[1], wd: +m[2], kw: [], je: { typ: EINZAHL(m[4]), andere: !!m[3] } };
  if ((m = z.match(/^~'s power and toughness are each equal to the number of (creatures|lands) you control$/))) return { t: 'gleich', je: { typ: m[1].replace(/s$/, '') } };
  if ((m = z.match(new RegExp(`^(?:equipped|enchanted) creature (?:gets ${PM}(?: and has (.+))?|has (.+))$`)))) {
    const k = m[3] || m[4] ? stichworte(m[3] || m[4]) : []; return k && !(m[1] && /x/.test(m[1] + m[2])) ? { t: 'anlage', st: +(m[1] || 0), wd: +(m[2] || 0), kw: k } : null;
  }
  if ((m = z.match(/^(?:equipped|enchanted) creature can't (attack or block|attack|block)(, and its activated abilities can't be activated)?$/))) return { t: 'anlage', st: 0, wd: 0, kw: [], ...(m[1] !== 'block' ? { nichtAn: true } : {}), ...(m[1] !== 'attack' ? { nichtBlock: true } : {}), ...(m[2] ? { stumm: true } : {}) };
  if (/^enchanted creature doesn't untap during its controller's untap step$/.test(z)) return { t: 'anlage', st: 0, wd: 0, kw: [], schlaeft: true };
  return null;
}
const AUSLOESER = [
  [/^when(?:ever)? ~ enters(?: the battlefield)? and when you sacrifice it$/, ['eintritt', 'opfer']],
  [/^when(?:ever)? ~ enters(?: the battlefield)? or attacks$/, ['eintritt', 'angriff']],
  [/^when(?:ever)? ~ enters(?: the battlefield)? or dies$/, ['eintritt', 'tod']],
  [/^when(?:ever)? ~ enters(?: the battlefield)?$/, ['eintritt']],
  [/^whenever ~ attacks$/, ['angriff']],
  [/^when(?:ever)? ~ dies$/, ['tod']],
  [/^whenever ~ deals (?:combat )?damage to (?:a player|an opponent)$/, ['schaden']],
  [/^whenever ~ blocks$/, ['block']],
  [/^whenever ~ attacks or blocks$/, ['angriff', 'block']],
  [/^whenever ~ becomes blocked$/, ['geblockt']],
  [/^whenever ~ blocks or becomes blocked$/, ['block', 'geblockt']],
  [/^at the beginning of your upkeep$/, ['versorgung']],
  [/^at the beginning of your end step$/, ['endsegment']],
];
/** „When …, …“: {zeit: […], ab} oder null */
function ausgeloest(z) {
  const i = z.indexOf(', '); if (i < 0 || !/^(when|whenever|at) /.test(z)) return null;
  let kopf = z.slice(0, i), rest = z.slice(i + 2), zeit = null, filter = null, wenn = null;
  for (const [re, t] of AUSLOESER) if (re.test(kopf)) { zeit = t; break; }
  if (!zeit) {
    let m;
    if ((m = kopf.match(/^whenever (~ or another|another|a) creature you control(?: with (power (\d+) or less|toughness greater than its power))? enters$/))) { zeit = ['anderer']; filter = { selbstAuch: m[1] !== 'another', ...(m[3] ? { stMax: +m[3] } : m[2] ? { zaeh: true } : {}) }; }
    else if (/^whenever a creature you control with a \+1\/\+1 counter on it attacks$/.test(kopf)) { zeit = ['eigenerAngriff']; filter = { mitMarke: true }; }
    else if ((m = kopf.match(/^whenever you cast an? (noncreature |creature |instant or sorcery |artifact |enchantment |)spell$/))) { zeit = ['zauber']; filter = { zauber: m[1].trim() }; }
    else if ((m = kopf.match(/^whenever (~ or another|another|a) creature( you control)? dies$/))) { zeit = ['andererTod']; filter = { selbstAuch: m[1] !== 'another', nurEigen: !!m[2] }; }
    else if (/^whenever a land (?:you control enters|enters(?: the battlefield)? under your control)$/.test(kopf)) zeit = ['land'];
    else if (/^whenever a creature dealt damage by ~ this turn dies$/.test(kopf)) zeit = ['opferTod'];
    else return null;
  }
  const w = rest.match(/^if another creature entered the battlefield under your control this turn, (.+)$/); if (w) { wenn = { neuDabei: true }; rest = w[1]; }
  const erst = rest.match(/^if it's the first instant spell, the first sorcery spell, or the first ([a-z]+) spell other than ~ you've cast this turn, you may have target opponent draw a card\. if you do, copy that spell\. you may choose new targets for the copy$/); if (erst) wenn = { erster: erst[1] };
  const fx = wenn?.erster ? [{ t: 'zieh', n: 1, ziel: { art: 'spieler', seite: 'fremd' }, darf: 1 }, { t: 'kopiere', darf: 1 }] : wirkungen(rest.replace(/\bthis creature\b/g, '~'));
  return fx && zeit.map(t => ({ t, fx, ...(filter ? { filter } : {}), ...(wenn ? { wenn } : {}) }));
}
/** „{2}, {T}, Sacrifice ~“ -> {mana, tappen, opfern, leben} oder null */
function kosten(s) {
  const k = { mana: '' };
  for (const teil of s.split(', ')) {
    if (/^(\{[0-9wubrgcx]\}|\{[wubrg2]\/[wubrgp]\})+$/.test(teil)) k.mana += teil.toUpperCase();
    else if (teil === '{t}') k.tappen = true;
    else if (teil === 'sacrifice ~') k.opfern = true;
    else if (/^pay \d+ life$/.test(teil)) k.leben = +teil.match(/\d+/)[0];
    else return null;
  }
  return k;
}
/** Kosten einer Textzeile „Kosten: Wirkung“, soweit der Computer sie zahlen kann */
export const kostenVon = (k, zeile) => { const m = glatt(k, zeile).match(/^([^:"]+): /); return m && kosten(m[1]); };
/** „{2}, {T}, Sacrifice ~: …“ */
function aktiviert(z) {
  const m = z.match(/^([^:"]+): (.+)$/), k = m && kosten(m[1]); if (!k) return null;
  const add = m[2].match(/^add (.+?)\.?( activate only .+)?$/);
  if (add) {
    if (add[2] || k.mana || k.leben || !k.tappen) return null;
    let n;
    if (/^one mana of any (color|type)$/.test(add[1])) return { mana: { farben: [...'WUBRG'], anzahl: 1 }, opfern: k.opfern };
    if ((n = add[1].match(/^\{([wubrgc])\}(?:, \{([wubrgc])\})*,? or \{([wubrgc])\}$/))) return { mana: { farben: [...add[1].matchAll(/\{([wubrg])\}/g)].map(x => x[1].toUpperCase()), anzahl: 1 }, opfern: k.opfern };
    if (/^(\{[wubrgc]\})+$/.test(add[1])) { const l = [...add[1].matchAll(/\{([wubrgc])\}/g)].map(x => x[1].toUpperCase()); return new Set(l).size === 1 ? { mana: { farben: l.filter(f => f !== 'C').slice(0, 1), anzahl: l.length }, opfern: k.opfern } : null; }
    return null;
  }
  if (m[2] === 'regenerate ~.' && !k.tappen) return { aktiv: { ...k, fx: [{ t: 'regenerieren' }] } };
  const fx = wirkungen(m[2]); return fx && { aktiv: { ...k, fx } };
}

/** Kartentext vereinheitlichen: eigener Name und „this creature“ -> ~, klein geschrieben */
function glatt(k, text) {
  const name = vorn(k.name), namen = [name, ...(/legendary/i.test(vorn(k.typ)) ? [name.split(',')[0], name.split(' of ')[0], name.split(' the ')[0], name.split(' ')[0]] : [])].filter((n, i, l) => n && l.indexOf(n) === i).sort((a, b) => b.length - a.length);
  let z = text; for (const n of namen) z = z.split(n).join('~');
  return z.replace(/[’]/g, "'").replace(/−/g, '-').toLowerCase().replace(/\bthis (creature|artifact|enchantment|aura|land|spell|equipment|permanent|vehicle|token)\b/g, '~');
}
/** Wirkung einer aktivierten Fähigkeit (Text nach dem Doppelpunkt) oder null */
export function wirkungVon(k, text) {
  const s = glatt(k, text).replace(/\s*activate (?:this ability )?only (?:as a sorcery|once each turn)(?: and only [^.]*)?\./g, '').trim();
  return s === 'regenerate ~.' ? [{ t: 'regenerieren' }] : wirkungen(s);
}
const cache = new Map();
/**
 * Karte -> Fähigkeiten. stufe: 'voll' (alles erkannt), 'teil', 'nicht'.
 * offen: Textzeilen (im Original), die nicht ausgeführt werden.
 */
export const lies = k => { const n = E.nummer(k); return n ? gemerkt(k, `${n}|`, () => E.anwenden(basis(k), k)) : basis(k); };
/** dasselbe ohne die Erklärungen der Nutzer */
export const basis = k => gemerkt(k, '', () => zerlege(k || {}));
function gemerkt(k, vor, f) {
  const schluessel = `${vor}${k?.id}|${k?.name}|${k?.typ}|${k?.text}`;
  let e = cache.get(schluessel); if (!e) { e = f(); if (cache.size > 4000) cache.clear(); cache.set(schluessel, e); }
  return e;
}
function zerlege(k) {
  const f = { kw: new Set(), schutz: [], ward: '', spruch: [], ausloeser: [], aktiv: [], statisch: [], offen: [], mana: null, equip: '', verzaubert: false, getappt: false, unkonterbar: false, marken: 0, rabatt: [], zauberRabatt: [], extraLand: 0, kopie: null, offspring: '', cycling: '', maxBlocker: 0, nichtBlock: false, landwandel: '', erkannt: 0 };
  const name = vorn(k.name), typ = vorn(k.typ).toLowerCase(), spruch = /\b(instant|sorcery)\b/.test(typ);
  let text = String(k.text || ''), rest = [];
  if (String(k.name || '').includes(' // ') && text.startsWith(name + ': ')) { const [a, ...b] = text.split('\n\n'); text = a.slice(name.length + 2); rest = b; }
  const zeilen = text.split('\n').map(z => z.replace(/\s*\([^)]*\)/g, '').trim()).filter(Boolean);
  const spruchTeile = [];
  for (const orig of zeilen) {
    const z = glatt(k, orig);
    const p = z.replace(/\.$/, '');
    // reine Stichwortzeile
    const woerter = p.split(/[,;]\s*/);
    if (woerter.every(w => kw(w) || /^(protection from (white|blue|black|red|green)( and from (white|blue|black|red|green))?|ward \{\d+\}|(island|swamp|forest|mountain|plains)walk|cycling \{[^:]*\}|offspring \{\d+\}|equip(?: \{[0-9wubrg]\})+|equip \{[0-9]+\}|enchant creature(?: you control)?)$/.test(w))) {
      for (const w of woerter) {
        let m;
        if (kw(w)) f.kw.add(w);
        else if ((m = w.match(/^protection from (\w+)(?: and from (\w+))?$/))) f.schutz.push(...[m[1], m[2]].filter(Boolean).map(x => FARBE[x]));
        else if (w.startsWith('ward ')) f.ward = w.slice(5).toUpperCase();
        else if ((m = w.match(/^(\w+)walk$/))) f.landwandel = m[1];
        else if (w.startsWith('cycling ')) f.cycling = w.slice(8).toUpperCase();
        else if (w.startsWith('offspring ')) f.offspring = w.slice(10).toUpperCase();
        else if (w.startsWith('equip ')) f.equip = w.slice(6).replace(/ /g, '').toUpperCase();
        else { f.verzaubert = true; if (/you control/.test(w)) f.verzaubertEigen = true; }
        f.erkannt++;
      }
      continue;
    }
    let m, ok = true;
    if (p === "~ can't be countered") f.unkonterbar = true;
    else if (p === '~ enters tapped' || p === '~ enters the battlefield tapped') f.getappt = true;
    else if (p === "~ can't be blocked") f.kw.add('unblockbar');
    else if (p === "~ can't block") f.nichtBlock = true;
    else if ((m = p.match(/^you may play (an additional land|(two|three) additional lands) on each of your turns$/))) f.extraLand += m[2] ? zahl(m[2]) : 1;
    else if ((m = p.match(/^you may have ~ enter as a copy of any creature on the battlefield(?: with mana value less than or equal to the amount of mana spent to cast ~)?(?:, except it's an? [a-z]+ in addition to its other types(?: and it has (.+))?)?$/)) && (!m[1] || stichworte(m[1]))) f.kopie = { ausgegeben: /mana spent/.test(p), kw: m[1] ? stichworte(m[1]) : [] };
    else if (p === '~ attacks each combat if able') f.mussAn = true;
    else if (p === "~ can't be blocked by more than one creature") f.maxBlocker = 1;
    else if ((m = p.match(new RegExp(`^~ enters(?: the battlefield)? with ${N} \\+1/\\+1 counters? on it$`))) && zahl(m[1]) !== 'x') f.marken = zahl(m[1]);
    else if ((m = p.match(/^~ costs \{(\d+)\} less to cast if you control an? ([a-z]+)$/))) f.rabatt.push({ n: +m[1], typ: m[2] });
    else if ((m = p.match(/^(instant and sorcery|creature|noncreature) spells you cast cost \{(\d+)\} less to cast$/))) f.zauberRabatt.push({ art: m[1], n: +m[2] });
    else if (/^flashback (\{[^}]+\})+$/.test(p)) { /* Rückblende: zugregeln.js; der Computer nutzt sie nicht */ }
    else if (spruch) { spruchTeile.push({ p, orig }); continue; }
    else {
      const a = ausgeloest(p.replace(/^[a-z' ]+ — (?=(?:when|whenever|at) )/, ''));
      const s = !a && statisch(p), x = !a && !s && aktiviert(z);
      if (a) f.ausloeser.push(...a);
      else if (s) f.statisch.push(s);
      else if (x?.mana) f.mana = { ...x.mana, ...(x.opfern ? { opfern: true } : {}) };
      else if (x?.aktiv) f.aktiv.push(x.aktiv);
      else ok = false;
    }
    if (ok) f.erkannt++; else f.offen.push(orig);
  }
  if (spruchTeile.length) {   // Zauber wirken als Ganzes: ein unbekannter Satz sperrt den ganzen Spruch
    const fx = wirkungen(spruchTeile.map(x => x.p + '.').join(' '));
    if (fx) { f.spruch = fx; f.erkannt += spruchTeile.length; } else f.offen.push(...spruchTeile.map(x => x.orig));
  }
  f.offen.push(...rest); f.nebenan = rest.length;   // Text der anderen Kartenseite
  f.stufe = !f.offen.length ? 'voll' : f.erkannt ? 'teil' : 'nicht';
  return f;
}
