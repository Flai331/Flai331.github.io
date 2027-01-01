// Sprache der Oberfläche. Der deutsche Text ist der Schlüssel, Englisch steht in en.js. Umschalten lädt die Seite neu.
import EN from './en.js';

const wahl = () => { try { if (typeof document === 'undefined') return 'de'; const s = localStorage.getItem('sprache'); return s === 'de' || s === 'en' ? s : /^de\b/i.test(navigator.language) ? 'de' : 'en'; } catch { return 'de'; } };
export const SPRACHE = wahl(), ORT = SPRACHE === 'en' ? 'en-GB' : 'de-DE';
export const uebersetze = (s, p, en) => { const v = en ? EN[s] ?? s : s; return p ? v.replace(/\{(\w+)\}/g, (m, k) => p[k] ?? m) : v; };
/** Text in der gewählten Sprache; {name} wird aus p ersetzt */
export const tx = (s, p) => uebersetze(s, p, SPRACHE === 'en');
export const setzeSprache = s => { localStorage.setItem('sprache', s); location.reload(); };
