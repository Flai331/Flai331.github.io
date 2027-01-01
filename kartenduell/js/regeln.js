// Deckbauregeln prüfen. Reine Funktionen: deck = {karten: [{id, n, zone}]}, karten = Map id -> schlanke Karte.
import { vorn } from './scryfall.js';
import { zeigName } from './deutsch.js';
import { tx } from './i18n.js';

export const FORMATE = { commander: 'Commander', normal: tx('Normal (60 Karten, frei)'), standard: 'Standard', pioneer: 'Pioneer', modern: 'Modern' };
const LAND = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest', '': 'Wastes' };
export const LANDNAME = { Plains: tx('Ebene'), Island: tx('Insel'), Swamp: tx('Sumpf'), Mountain: tx('Gebirge'), Forest: tx('Wald'), Wastes: tx('Ödland') };
const summe = l => l.reduce((a, x) => a + x.n, 0);
const typ = k => vorn(k?.typ);
const anzeige = zeigName;
export const istBasis = k => /\bBasic\b/.test(typ(k)) && /\bLand\b/.test(typ(k));
export const haupttyp = k => ['Creature', 'Land', 'Planeswalker', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Battle'].find(t => typ(k).includes(t)) || '';
/** höchstens so viele Karten dieses Namens */
export function grenze(k, format) {
  if (istBasis(k) || /A deck can have any number of cards named/i.test(k.text)) return Infinity;
  const m = k.text?.match(/A deck can have up to (seven|nine) cards named/i);
  return m ? { seven: 7, nine: 9 }[m[1].toLowerCase()] : format === 'commander' ? 1 : 4;
}
export const standardFormat = d => { const n = summe(d.karten.filter(x => x.zone !== 'side')); return d.karten.some(x => x.zone === 'chef') || (n >= 90 && n <= 110) ? 'commander' : 'normal'; };
export const formatVon = d => FORMATE[d.format] ? d.format : standardFormat(d);
export const legal = (k, format) => format === 'normal' || ['legal', 'restricted'].includes(k.legalities?.[format]);

// ---- Kommandeure (bei Doppelkarten zählt die Vorderseite) ----
function zeilen(k) {   // Textzeilen der Vorderseite
  let t = String(k.text || '').split('\n\n')[0]; const vorsatz = vorn(k.name) + ': ';
  if (t.startsWith(vorsatz)) t = t.slice(vorsatz.length);
  return t.split('\n').map(z => z.replace(/\s*\(.*$/, '').trim());
}
const hat = (k, wort) => zeilen(k).includes(wort);
const hintergrund = k => /Legendary/.test(typ(k)) && /\bBackground\b/.test(typ(k));
const doktor = k => /Legendary/.test(typ(k)) && /Creature/.test(typ(k)) && /— Time Lord Doctor$/.test(typ(k));
export const kommandeurTauglich = k => (/Legendary/.test(typ(k)) && (/Creature/.test(typ(k)) || (/Vehicle|Spacecraft/.test(typ(k)) && String(k.pt).includes('/')))) || zeilen(k).some(z => /can be your commander/i.test(z));
const gruppe = k => hat(k, 'Friends forever') ? 'friends forever' : zeilen(k).map(z => z.match(/^Partner\s*[—–]\s*(.+)$/)?.[1].toLowerCase()).find(Boolean);
const partnerMit = k => zeilen(k).map(z => z.match(/^Partner with (.+)$/)?.[1]).find(Boolean);
export function paar(a, b) {
  if (a.name === b.name) return false;
  const beide = (f, g) => (f(a) && g(b)) || (f(b) && g(a)), t = kommandeurTauglich;
  if (beide(k => hat(k, 'Choose a Background') && t(k), hintergrund)) return true;
  if (beide(k => hat(k, 'Doctor\'s companion') && t(k), doktor)) return true;
  if (!t(a) || !t(b)) return false;
  return (hat(a, 'Partner') && hat(b, 'Partner')) || partnerMit(a) === vorn(b.name) || partnerMit(b) === vorn(a.name) || (!!gruppe(a) && gruppe(a) === gruppe(b));
}

// ---- Farben und Länder ----
const farbenVon = (l, karten) => new Set(l.flatMap(x => karten.get(x.id)?.farben || []));
/** erlaubte Farben: in Commander die der Kommandeure, sonst (oder wenn unbekannt) die des Decks */
export function deckFarben(deck, karten, format) {
  const chef = deck.karten.filter(x => x.zone === 'chef');
  if (format === 'commander' && chef.length && chef.every(x => karten.has(x.id))) return farbenVon(chef, karten);
  return farbenVon(deck.karten.filter(x => x.zone !== 'side'), karten);
}
/** n Standardländer nach den Manasymbolen aufteilen: {Plains: 5, …} */
export function laender(deck, karten, n, format) {
  const l = deck.karten.filter(x => x.zone !== 'side' && karten.has(x.id)), erlaubt = deckFarben(deck, karten, format), gewicht = {};
  for (const x of l) { const k = karten.get(x.id); if (/Land/.test(typ(k))) continue; for (const [, s] of String(k.kosten).matchAll(/\{([^}]+)\}/g)) for (const f of 'WUBRG') if (s.includes(f) && erlaubt.has(f)) gewicht[f] = (gewicht[f] || 0) + x.n; }
  let farben = Object.keys(gewicht);
  if (!farben.length) { farben = [...erlaubt]; for (const f of farben) gewicht[f] = 1; }
  if (!farben.length) { const klar = (format === 'commander' && deck.karten.some(x => x.zone === 'chef')) || l.some(x => !/Land/.test(typ(karten.get(x.id)))); return klar ? { Wastes: n } : {}; }
  const ges = farben.reduce((a, f) => a + gewicht[f], 0), teil = farben.map(f => ({ f, n: Math.floor(n * gewicht[f] / ges), rest: n * gewicht[f] % ges }));
  let offen = n - summe(teil); for (const t of [...teil].sort((a, b) => b.rest - a.rest)) if (offen-- > 0) t.n++;
  return Object.fromEntries(teil.filter(t => t.n).map(t => [LAND[t.f], t.n]));
}
/** taugt k als Ersatz für alt? */
export function passend(k, alt, { format, farben, namen }) {
  return !namen.has(k.name) && !istBasis(k) && haupttyp(k) === haupttyp(alt) && Math.abs(k.mw - alt.mw) <= 1 && legal(k, format) && k.farben.every(f => farben.has(f));
}

// ---- Prüfung ----
/** Verstöße [{text, tun, idx, n}]; Hinweise haben hinweis: true. tun: laender|kuerzen|weniger|ersatz|chef|zone */
export function pruefe(deck, karten, format = formatVon(deck), verboten = new Set()) {   // verboten: Hausregeln, Namen klein
  const haus = k => [k.name, vorn(k.name), k.druck].some(n => n && verboten.has(n.toLowerCase()));
  const v = [], cmd = format === 'commander', alle = deck.karten.map((x, i) => ({ ...x, i, k: karten.get(x.id) }));
  const chef = alle.filter(x => x.zone === 'chef'), side = alle.filter(x => x.zone === 'side'), haupt = alle.filter(x => x.zone !== 'side'), zaehlt = cmd ? haupt : alle;
  const melde = (text, tun, idx = [], n = 0, mehr) => v.push({ text, tun, idx, n, ...mehr });
  const karte = n => n === 1 ? tx('1 Karte') : tx('{n} Karten', { n });

  // Anzahl
  const ges = summe(haupt), soll = cmd ? 100 : 60;
  if (ges < soll) {
    const l = laender(deck, karten, soll - ges, format), t = Object.entries(l).map(([name, n]) => `${n}× ${LANDNAME[name]}`).join(', ');
    melde(`${tx('{karten} zu wenig ({ist} von {soll}).', { karten: karte(soll - ges), ist: ges, soll: cmd ? tx('genau 100') : tx('mindestens 60') })} ${t ? tx('Füge hinzu: {liste}.', { liste: t }) : tx('Füge Karten und Standardländer hinzu.')}`, t ? 'laender' : '', [], soll - ges, { laender: l });
  } else if (cmd && ges > 100) melde(tx('{karten} zu viel ({ist} statt genau 100). Entferne {karten}, am besten überzählige Standardländer.', { karten: karte(ges - 100), ist: ges }), 'kuerzen', alle.filter(x => x.zone === 'main').map(x => x.i), ges - 100);
  if (!cmd && summe(side) > 15) melde(tx('Sideboard: {karten} zu viel (höchstens 15). Entferne sie aus dem Sideboard.', { karten: karte(summe(side) - 15) }), 'kuerzen', side.map(x => x.i), summe(side) - 15);
  if (!cmd && chef.length) melde(tx('{format} hat keinen Kommandeur. Lege {namen} ins Hauptdeck.', { format: FORMATE[format].split(' (')[0], namen: chef.map(x => x.k ? anzeige(x.k) : tx('die Karte')).join(tx(' und ')) }), 'zone', chef.map(x => x.i), summe(chef));

  // Kommandeur
  if (cmd && chef.every(x => x.k)) {
    const k = chef.map(x => x.k), n = summe(chef), kandidaten = haupt.filter(x => x.k && kommandeurTauglich(x.k) && (!x.k.legalities || legal(x.k, format)) && !haus(x.k)).map(x => x.i);
    const rat = kandidaten.length ? tx('Wähle einen gültigen Kommandeur aus dem Deck.') : tx('Füge eine legendäre Kreatur hinzu und mach sie zum Kommandeur.');
    const chefMeldung = satz => melde(`${satz} ${rat}`, 'chef', chef.map(x => x.i), 1, { kandidaten });
    if (!n) chefMeldung(tx('Der Kommandeur fehlt.'));
    else if (n > 2) chefMeldung(tx('{n} Kommandeure sind zu viele.', { n }));
    else if (n === 2 && !(k.length === 2 && paar(...k))) chefMeldung(tx('{namen} dürfen nicht gemeinsam Kommandeur sein.', { namen: k.map(anzeige).join(tx(' und ')) }));
    else if (n === 1 && !kommandeurTauglich(k[0])) chefMeldung(tx('{name} kann nicht Kommandeur sein.', { name: anzeige(k[0]) }));
    else for (const x of chef) if (x.k.legalities && !legal(x.k, format)) chefMeldung(x.k.legalities.commander === 'banned' ? tx('{name} ist in Commander verboten.', { name: anzeige(x.k) }) : tx('{name} ist in Commander nicht erlaubt.', { name: anzeige(x.k) }));
    else if (haus(x.k)) chefMeldung(tx('{name} steht auf deiner Verbotsliste (Hausregel).', { name: anzeige(x.k) }));
  }

  // je Karte, gleiche Namen zusammen
  const farben = cmd && chef.length && chef.every(x => x.k) ? deckFarben(deck, karten, format) : null;
  const namen = new Map(); for (const x of zaehlt) if (x.k) (namen.get(x.k.name) || namen.set(x.k.name, []).get(x.k.name)).push(x);
  for (const l of namen.values()) {
    const k = l[0].k, frei = l.filter(x => !(cmd && x.zone === 'chef')), status = k.legalities?.[format];
    const grund = format !== 'normal' && k.legalities && !legal(k, format) ? (status === 'banned' ? tx('ist in {format} verboten', { format: FORMATE[format] }) : tx('ist in {format} nicht legal', { format: FORMATE[format] }))
      : farben && k.farben.some(f => !farben.has(f)) ? tx('passt nicht zur Farbidentität des Kommandeurs') : haus(k) ? tx('steht auf deiner Verbotsliste (Hausregel)') : '';
    if (grund) { if (frei.length) melde(summe(frei) > 1 ? tx('{name} {grund}. Tausche alle {n} gegen eine passende Karte.', { name: anzeige(k), grund, n: summe(frei) }) : tx('{name} {grund}. Tausche sie gegen eine passende Karte.', { name: anzeige(k), grund }), 'ersatz', frei.map(x => x.i), summe(frei)); continue; }
    const max = grenze(k, format), zu = summe(l) - max;
    // zuerst aus dem Sideboard nehmen, der Kommandeur zuletzt
    if (zu > 0) melde(`${tx('{name}: {n}-mal,', { name: anzeige(k), n: summe(l) })} ${max === 1 ? tx('erlaubt ist 1.') : tx('erlaubt sind {max}.', { max })} ${zu === 1 ? tx('Entferne {zu} oder ersetze sie durch eine andere Karte.', { zu }) : tx('Entferne {zu} oder ersetze sie durch andere Karten.', { zu })}`, 'weniger',
      [...l].sort((a, b) => (a.zone === 'chef') - (b.zone === 'chef') || (b.zone === 'side') - (a.zone === 'side') || b.i - a.i).map(x => x.i), zu);
  }

  const offen = zaehlt.filter(x => !x.k || (format !== 'normal' && !x.k.legalities));
  if (offen.length) melde(tx('{karten} noch nicht geprüft. Dafür braucht die App einmal Internet.', { karten: karte(summe(offen)) }), '', offen.map(x => x.i), summe(offen), { hinweis: true });
  return v;
}
