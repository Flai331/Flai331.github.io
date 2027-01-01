// Automatische Sicherung: privates GitHub-Repository und Download-Ordner des Handys. Ohne Oberfläche.
// Das Token steht nur im eigenen Speicher und geht ausschließlich als Kopfzeile an api.github.com.
export const API = 'https://api.github.com', DATEI = 'kartenduell-sicherung.json', PAUSE = 30000;
export const REPO = /^[A-Za-z0-9-]{1,39}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
export const TOKEN = /^[A-Za-z0-9_-]{10,255}$/;

/** Umfang eines Bestands: Karten (Sammlung und Decks) und Decks */
export function umfang(d) {
  const zahl = l => (Array.isArray(l) ? l : []).reduce((a, x) => a + (x?.n || 0), 0), decks = Array.isArray(d?.decks) ? d.decks : [];
  return { karten: zahl(d?.sammlung) + decks.reduce((a, x) => a + zahl(x?.karten), 0), decks: decks.length };
}
/** stark geschrumpft: mehr als die Hälfte weg (und nicht nur eine Handvoll) */
export const geschrumpft = (alt, neu) => (neu.karten < alt.karten / 2 && alt.karten - neu.karten >= 10) || (neu.decks < alt.decks / 2 && alt.decks - neu.decks >= 2);

const b64 = text => { const b = new TextEncoder().encode(text); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const ausB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
/** Inhalt ohne Zeitstempel als Prüfsumme; null, wenn es kein JSON ist */
async function pruefsumme(text) {
  let d; try { d = JSON.parse(text); delete d.am; } catch { return null; }
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(d))))].map(x => x.toString(16).padStart(2, '0')).join('');
}
const lesbar = t => { try { return umfang(JSON.parse(t)); } catch { return null; } };

/** Fehler trägt nur ein Kurzzeichen, nie Antworttexte oder das Token */
class Halt extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }

function github(holen, { repo, token }) {
  const ruf = async (pfad, opt = {}) => {
    let r;
    try { r = await holen(`${API}/repos/${repo}${pfad}`, { ...opt, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` } }); } catch { throw new Halt('netz'); }
    if (r.status === 401) throw new Halt('token');
    if (r.status === 429 || (r.status === 403 && r.headers?.get('x-ratelimit-remaining') === '0')) throw new Halt('spaeter');
    if (r.status === 403) throw new Halt('rechte');
    return r;
  };
  const json = async r => { if (!r.ok) throw new Halt('http', r.status); try { return await r.json(); } catch { throw new Halt('netz'); } };
  return {
    async privat() {
      const r = await ruf(''); if (r.status === 404) throw new Halt('repo');
      if ((await json(r)).private !== true) throw new Halt('oeffentlich');
    },
    /** {sha, text} oder null, wenn es die Datei noch nicht gibt */
    async lies() {
      const r = await ruf('/contents/' + DATEI); if (r.status === 404) return null;
      let d = await json(r); const sha = d.sha;
      if (d.encoding !== 'base64') d = await json(await ruf('/git/blobs/' + encodeURIComponent(sha)));   // über 1 MB
      return { sha, text: ausB64(d.content || '') };
    },
    /** neue sha; null bei Konflikt */
    async schreibe(text, sha) {
      const r = await ruf('/contents/' + DATEI, { method: 'PUT', body: JSON.stringify({ message: 'Kartenduell: Sicherung', content: b64(text), ...(sha ? { sha } : {}) }) });
      if (r.status === 409 || r.status === 422) return null;
      if (r.status === 404) throw new Halt('rechte');
      return (await json(r)).content.sha;
    },
  };
}

/** lies(): Sicherung als Text; huelle(): Android-Brücke oder null; melde(): Status hat sich geändert */
export function erzeuge({ lies, hol, leg, holen = (u, o) => fetch(u, o), huelle = () => null, melde = () => {}, pause = PAUSE, jetzt = () => Date.now() }) {
  let z = { gh: null, handy: {} }, kette = Promise.resolve(), uhr = 0;
  const merke = async () => { await leg('autosicherung', z); melde(z); };
  const reihe = f => { const l = kette.then(f, f); kette = l.catch(() => {}); return l; };

  async function hoch(g, { hand, ueberschreiben }) {
    const text = await lies(), s = umfang(JSON.parse(text)), h = await pruefsumme(text), api = github(holen, g);
    const fertig = sha => { Object.assign(g, { sha, hash: h, am: jetzt() }); return { code: 'ok' }; };
    if (!s.karten) {   // leerer Bestand schreibt nie, schaut höchstens nach
      if (g.sha && !hand) return { code: 'leer' };
      await api.privat(); return { code: 'leer', da: !!await api.lies() };
    }
    if (!hand && !ueberschreiben && h === g.hash) return { code: 'ok' };
    await api.privat();
    for (let versuch = 0; versuch < 2; versuch++) {
      const fern = await api.lies();
      if (fern) {
        if (await pruefsumme(fern.text) === h) return fertig(fern.sha);
        if (!ueberschreiben) {
          const alt = lesbar(fern.text);
          if (fern.sha !== g.sha) return { code: 'fremd', fern: alt };
          if (alt && geschrumpft(alt, s)) return { code: 'weniger', fern: alt };
        }
      }
      const sha = await api.schreibe(text, fern?.sha);
      if (sha) return fertig(sha);
    }
    return { code: 'konflikt' };
  }
  async function gh(opt = {}) {
    const g = z.gh; if (!g) return null;
    let e; try { e = await hoch(g, opt); } catch (f) { e = { code: f instanceof Halt ? f.code : 'fehler', status: f.status }; }
    if (z.gh !== g) return null;   // inzwischen getrennt
    g.stand = e; await merke(); return e;
  }

  async function aufsHandy({ ueberschreiben } = {}) {
    const a = huelle(); if (!a?.autoSichern) return null;
    const h0 = z.handy;
    let e;
    try {
      const text = await lies(), s = umfang(JSON.parse(text)), h = await pruefsumme(text);
      if (!s.karten) e = { code: 'leer' };
      else if (!ueberschreiben && h === h0.hash) e = { code: 'ok' };
      else if (!ueberschreiben && h0.umfang && geschrumpft(h0.umfang, s)) e = { code: 'weniger', fern: h0.umfang };
      else if (a.autoSichern(DATEI, text) === true) { Object.assign(h0, { hash: h, umfang: s, am: jetzt() }); e = { code: 'ok' }; }
      else e = { code: 'schreib' };
    } catch { e = { code: 'schreib' }; }
    h0.stand = e; await merke(); return e;
  }

  const alles = () => { clearTimeout(uhr); uhr = 0; return reihe(async () => { await aufsHandy(); await gh(); }); };
  return {
    z: () => z,
    async start() { const a = await hol('autosicherung', null); if (a) z = { gh: a.gh || null, handy: a.handy || {} }; melde(z); },
    /** gebündelt: die erste Änderung stellt die Uhr, weitere laufen mit */
    geaendert() { uhr ||= setTimeout(() => alles().catch(() => {}), pause); },
    /** beim Start, beim Verlassen und wenn das Netz wiederkommt */
    nachholen: () => alles().catch(() => {}),
    /** prüft das Repository (muss privat sein) und sichert gleich */
    einrichten: (repo, token) => reihe(async () => {
      repo = String(repo).trim().replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, ''); token = String(token).trim();
      if (!REPO.test(repo)) return { code: 'form' };
      if (!TOKEN.test(token)) return { code: 'formToken' };
      try { await github(holen, { repo, token }).privat(); } catch (f) { return { code: f instanceof Halt ? f.code : 'fehler', status: f.status }; }
      z.gh = { repo, token }; await merke(); return gh({ hand: true });
    }),
    jetztSichern: ueberschreiben => reihe(() => gh({ hand: true, ueberschreiben })),
    aufsHandy: ueberschreiben => reihe(() => aufsHandy({ ueberschreiben })),
    /** Sicherung aus dem Repository: {text, sha}, null (keine) oder {code} */
    fern: () => reihe(async () => {
      if (!z.gh) return null;
      try { return await github(holen, z.gh).lies(); } catch (f) { return { code: f instanceof Halt ? f.code : 'fehler', status: f.status }; }
    }),
    /** nach dem Wiederherstellen gilt dieser Stand als der eigene */
    uebernommen: sha => reihe(async () => { if (z.gh) { Object.assign(z.gh, { sha, hash: null, am: jetzt(), stand: { code: 'ok' } }); } await merke(); }),
    trennen: () => { z.gh = null; return merke(); },   // sofort, ein laufender Upload merkt sich dann nichts mehr
  };
}
