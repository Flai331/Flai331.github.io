// Verbindung von Handy zu Handy (WebRTC über PeerJS). Wer die Partie eröffnet, reicht die Nachrichten an alle weiter.
// Der öffentliche PeerJS-Vermittler hilft nur beim Verbinden. Spielzüge laufen danach direkt zwischen den Handys.
import { tx } from './i18n.js';
const VOR = 'kartenduell-v1-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const neuerCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => ABC[b % 32]).join('');
export const codeSauber = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const MAX = 7, opt = () => window.PEER_TEST || { debug: 0 };   // 7 Gäste und der Gastgeber: acht am Tisch
let Peer;
const lade = () => Peer ??= new Promise((ok, no) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = new URL('../lib/peerjs.min.js', import.meta.url).href; s.onload = () => ok(window.Peer); s.onerror = () => { Peer = null; no(Error(tx('Die Verbindungsdatei ließ sich nicht laden.'))); }; document.head.append(s); });
const GRUND = { 'peer-unavailable': tx('Unter diesem Code ist gerade keine Partie offen.'), network: tx('Der Vermittler ist nicht erreichbar. Prüfe das Internet.'), 'server-error': tx('Der Vermittler ist gerade nicht erreichbar.'), 'browser-incompatible': tx('Dieser Browser kann keine direkte Verbindung aufbauen.'), 'socket-error': tx('Der Vermittler ist nicht erreichbar. Prüfe das Internet.') };

/** an: { nachricht(von, m), da(pid), weg(pid), stand(art, text) }   stand: 'offen' | 'verbindet' | 'fehler' */
export class Netz {
  constructor(pid, name, code, host, an) { Object.assign(this, { pid, name, code, host, an, leute: new Map(), aus: false, versuch: 0 }); this.start(); this.puls = setInterval(() => this.takt(), 4000); this.wach = () => { if (!document.hidden) this.takt(true); }; document.addEventListener('visibilitychange', this.wach); }
  async start() {
    if (this.aus) return; const ich = ++this.versuch; this.an.stand('verbindet');
    let P; try { P = await lade(); } catch (e) { this.an.stand('fehler', e.message); return this.nochmal(ich); }
    if (this.aus || ich !== this.versuch) return;
    this.peer?.destroy();
    const p = this.peer = this.host ? new P(VOR + this.code, opt()) : new P(undefined, opt());
    p.on('open', () => { if (ich !== this.versuch) return; if (this.host) this.an.stand('offen'); else this.zumHost(p, ich); });
    p.on('connection', c => this.host ? this.gast(c) : c.close());
    p.on('disconnected', () => { if (!this.aus && !p.destroyed && ich === this.versuch) setTimeout(() => { if (!p.destroyed && p.disconnected && !this.aus) try { p.reconnect(); } catch { /* nächster Takt */ } }, 2000); });
    p.on('error', e => { if (this.aus || ich !== this.versuch) return; if (e.type === 'unavailable-id') this.an.stand('verbindet', tx('Die Partie wird wieder geöffnet …')); else if (this.steht() && e.type !== 'peer-unavailable') return; else this.an.stand('fehler', GRUND[e.type] || tx('Die Verbindung klappt gerade nicht.')); this.nochmal(ich); });
    clearTimeout(this.frist); if (!this.host) this.frist = setTimeout(() => { if (ich === this.versuch && !this.steht()) { this.an.stand('fehler', tx('Die Handys finden keinen Weg zueinander. Seid testweise im selben WLAN.')); this.nochmal(ich); } }, 20000);
  }
  nochmal(ich) { clearTimeout(this.neu); this.neu = setTimeout(() => { if (ich === this.versuch && !this.aus && !this.steht()) this.start(); }, 4000); }
  steht() { return this.host ? !!this.peer?.open : !!this.haupt?.open; }
  zumHost(p, ich) {
    const c = this.haupt = p.connect(VOR + this.code, { reliable: true, serialization: 'json' });
    c.on('open', () => { c.zuletzt = Date.now(); c.send({ t: 'hallo', pid: this.pid, name: this.name }); });
    c.on('data', d => { c.zuletzt = Date.now(); if (d?.t === 'voll') { this.an.stand('fehler', tx('Diese Partie ist schon voll.')); return this.zu(); } if (d?.t === 'puls') return; if (d?.t === 'willkommen') return this.an.stand('offen'); if (d?.t === 'kommt') { this.hostPid ??= d.pid; return this.an.da(d.pid, String(d.name || '').slice(0, 20)); } if (d?.t === 'geht') return this.an.weg(d.pid); if (d?.von) this.an.nachricht(d.von, d.m); });
    c.on('close', () => { if (ich === this.versuch && !this.aus) { this.an.stand('verbindet', tx('Verbindung unterbrochen, ich verbinde neu …')); this.nochmal(ich); } });
  }
  gast(c) {
    c.on('data', d => {
      c.zuletzt = Date.now();
      if (d?.t === 'hallo') {
        const pid = d.pid, name = String(d.name || '').slice(0, 20) || tx('Gast'); if (c.pid || !/^[a-z0-9]{1,16}$/.test(pid) || pid === this.pid) return c.close();
        const alt = this.leute.get(pid); if (!alt && this.leute.size >= MAX) { c.send({ t: 'voll' }); return setTimeout(() => c.close(), 500); }
        c.pid = pid; c.name = name; this.leute.set(pid, c); if (alt) { alt.ersetzt = true; alt.close(); }
        c.send({ t: 'willkommen' }); c.send({ t: 'kommt', pid: this.pid, name: this.name });
        for (const [q, x] of this.leute) if (q !== pid) { c.send({ t: 'kommt', pid: q, name: x.name }); if (x.open) x.send({ t: 'kommt', pid, name }); }
        return this.an.da(pid, name);
      }
      if (!c.pid || d?.t === 'puls' || !d?.m) return;
      for (const [q, x] of this.leute) if (q !== c.pid && x.open && (!d.an || d.an === q)) x.send({ von: c.pid, m: d.m });
      if (!d.an || d.an === this.pid) this.an.nachricht(c.pid, d.m);
    });
    c.on('close', () => this.fort(c));
  }
  fort(c) { if (!c.pid || c.ersetzt || this.leute.get(c.pid) !== c) return; this.leute.delete(c.pid); for (const x of this.leute.values()) if (x.open) x.send({ t: 'geht', pid: c.pid }); this.an.weg(c.pid); }
  /** Nachricht an alle oder an einen Spieler; false, wenn gerade keine Verbindung steht */
  sende(m, an) {
    if (this.host) { let ok = !an; for (const [q, x] of this.leute) if (x.open && (!an || an === q)) { x.send({ von: this.pid, m }); ok = true; } return ok; }
    if (!this.haupt?.open) return false; this.haupt.send({ m, ...(an ? { an } : {}) }); return true;
  }
  takt(sofort) {
    if (this.aus) return; const t = Date.now();
    for (const c of this.host ? [...this.leute.values()] : this.haupt ? [this.haupt] : []) { if (c.open) c.send({ t: 'puls' }); if (c.zuletzt && t - c.zuletzt > 15000) { c.zuletzt = 0; c.close(); if (this.host) this.fort(c); } }
    if (sofort && !this.steht()) this.start(); else if (this.host && this.peer?.disconnected && !this.peer.destroyed) try { this.peer.reconnect(); } catch { /* später */ }
  }
  zu() { this.aus = true; this.versuch++; clearInterval(this.puls); clearTimeout(this.neu); clearTimeout(this.frist); document.removeEventListener('visibilitychange', this.wach); this.peer?.destroy(); }
}
