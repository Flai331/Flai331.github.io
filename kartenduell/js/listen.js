import { zustandNorm } from './sammlung.js';
// CSV-Dateien (Kartenkiste, Moxfield, ManaBox) und Decklisten als Text lesen und schreiben.
export function csvLesen(text) {
  const s = String(text).replace(/^\uFEFF/, ''), kopf = s.split(/\r?\n/, 1)[0];
  const trenner = [',', ';', '\t'].map(c => [kopf.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const zeilen = []; let z = [], f = '', zitat = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (zitat) { if (c !== '"') f += c; else if (s[i + 1] === '"') { f += '"'; i++; } else zitat = false; }
    else if (c === '"' && !f) zitat = true;
    else if (c === trenner) { z.push(f); f = ''; }
    else if (c === '\n') { z.push(f.replace(/\r$/, '')); zeilen.push(z); z = []; f = ''; }
    else f += c;
  }
  if (f || z.length) { z.push(f.replace(/\r$/, '')); zeilen.push(z); }
  return zeilen.filter(r => r.some(x => x.trim()));
}
const SPALTEN = { n: ['count', 'quantity', 'qty', 'anzahl', 'menge'], name: ['name', 'card name', 'card', 'karte'], set: ['edition', 'set code', 'set'], nr: ['collector number', 'card number', 'nummer'],
  sid: ['scryfall id'], foil: ['foil', 'printing'], lang: ['language', 'sprache'], zustand: ['condition', 'zustand'], proxy: ['proxy'] };
const SPRACHE = { english: 'en', german: 'de', deutsch: 'de', englisch: 'en', french: 'fr', italian: 'it', spanish: 'es', portuguese: 'pt', japanese: 'ja', korean: 'ko', russian: 'ru' };
const SPRACHE_AUS = { en: 'English', de: 'German', fr: 'French', it: 'Italian', es: 'Spanish', pt: 'Portuguese', ja: 'Japanese', ko: 'Korean', ru: 'Russian' };

// Beim Kopieren gehen manchmal die Umbrüche verloren: „4 Shock (FDN) 203 12 Plains“ vor jeder neuen Anzahl trennen
const trenne = l => /^\s*\d{1,3}\s*[x×]?\s/.test(l) ? l.split(/\s+(?=\d{1,3}\s*[x×]?\s+\p{L})/u) : [l];
/** Datei oder eingefügter Text -> {art, zeilen:[{n,name,set,nr,sid,foil,lang,zustand,zone}], schlecht:[Text]} */
export function listeLesen(text) {
  const roh = csvLesen(text), kopf = (roh[0] || []).map(x => x.trim().toLowerCase());
  const sp = Object.fromEntries(Object.entries(SPALTEN).map(([k, v]) => [k, v.map(x => kopf.indexOf(x)).find(i => i >= 0) ?? -1]));
  const zeilen = [], schlecht = [];
  if (kopf.length > 1 && (sp.name >= 0 || sp.sid >= 0)) {
    for (const r of roh.slice(1)) {
      const w = k => sp[k] < 0 ? '' : (r[sp[k]] || '').trim();
      const n = w('n') === '' ? 1 : Math.floor(Number(w('n').replace(',', '.')));
      if (!(n > 0) || !(w('name') || w('sid'))) { schlecht.push(r.join(' ').slice(0, 80)); continue; }
      zeilen.push({ n: Math.min(n, 999), name: w('name'), set: w('set').toLowerCase(), nr: w('nr'), sid: w('sid').toLowerCase(), foil: /^(foil|etched|true|yes|1|ja)$/i.test(w('foil')),
        lang: SPRACHE[w('lang').toLowerCase()] || (w('lang').length === 2 ? w('lang').toLowerCase() : ''), zustand: zustandNorm(w('zustand')), zone: 'main', ...(/^(true|yes|1|ja|proxy)$/i.test(w('proxy')) ? { proxy: true } : {}) });
    }
    return { art: 'csv', zeilen, schlecht };
  }
  let zone = 'main';
  for (const l of String(text).split(/\r?\n/).flatMap(trenne).map(x => x.trim())) {
    if (!l || l.startsWith('//') || l.startsWith('#')) continue;
    const u = l.toLowerCase().replace(/[:\s]+$/, '').replace(/\s*\(\d+\)$/, '');
    if (/^(commander|kommandeur|kommandeure|commanders)$/.test(u)) { zone = 'chef'; continue; }
    if (/^(deck|main|mainboard|hauptdeck|karten)$/.test(u)) { zone = 'main'; continue; }
    if (/^(sideboard|maybeboard)$/.test(u)) { zone = 'side'; continue; }
    const m = l.match(/^(?:(\d{1,3})\s*[x×]?\s+)?(.+?)(?:\s+[([]([A-Za-z0-9]{2,6})[)\]](?:\s+([A-Za-z0-9★-]+))?)?(\s+\*[FE]\*)?$/);
    if (!m || !/[a-zäöü]/i.test(m[2])) { schlecht.push(l.slice(0, 80)); continue; }
    zeilen.push({ n: Math.max(1, +(m[1] || 1)), name: m[2], set: (m[3] || '').toLowerCase(), nr: m[4] || '', sid: '', foil: !!m[5], lang: '', zustand: '', zone });
  }
  return { art: 'text', zeilen, schlecht };
}
const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
/** Moxfield-Format, das auch die Kartenkiste und ManaBox lesen; liste: [{n,id,foil,lang,zustand,proxy}] */
export const csvSchreiben = (liste, karten) => [['Count', 'Tradelist Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Tags', 'Last Modified', 'Collector Number', 'Alter', 'Proxy', 'Purchase Price'],
  ...liste.map(x => { const k = karten.get(x.id) || {}; return [x.n, 0, k.name, k.set, zustandNorm(x.zustand) || 'Near Mint', SPRACHE_AUS[x.lang || k.lang] || 'English', x.foil ? 'foil' : '', '', '', k.nr, 'False', x.proxy ? 'True' : 'False', '']; })].map(r => r.map(q).join(',')).join('\n') + '\n';
export function deckText(karten, daten) {
  const teil = z => karten.filter(x => x.zone === z).map(x => `${x.n} ${daten.get(x.id)?.name || '?'}`).join('\n');
  return [['Commander', teil('chef')], ['Deck', teil('main')], ['Sideboard', teil('side')]].filter(x => x[1]).map(x => x.join('\n')).join('\n\n');
}
