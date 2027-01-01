// Große JSON-Listen stückweise zerlegen, ohne sie ganz in den Speicher zu laden. Geht mit [ {…}, {…} ] und mit einer Zeile je Objekt.
export function zerleger() {
  let puffer = '', pos = 0, start = -1, tiefe = 0, imText = false, feld = false, zu = false;
  const zeichen = /["\\{}[\]]/g;
  return {
    /** nächstes Stück Text -> fertige Objekte als Text */
    dazu(s) {
      puffer += s; const fertig = []; zeichen.lastIndex = pos;
      for (let m; (m = zeichen.exec(puffer));) {
        const c = m[0], i = m.index;
        if (imText) { if (c === '\\') zeichen.lastIndex = i + 2; else if (c === '"') imText = false; }
        else if (c === '"') imText = true;
        else if (c === '{') { if (!tiefe++) start = i; }
        else if (c === '}') { if (tiefe && !--tiefe) { fertig.push(puffer.slice(start, i + 1)); start = -1; } }
        else if (!tiefe && c === '[') feld = true;
        else if (!tiefe && c === ']') zu = true;
        pos = zeichen.lastIndex;
      }
      pos = Math.max(pos, puffer.length);   // nach einem Backslash am Ende liegt pos hinter dem Puffer
      const weg = start >= 0 ? start : puffer.length; puffer = puffer.slice(weg); pos -= weg; if (start >= 0) start = 0;
      return fertig;
    },
    /** ist die Liste vollständig angekommen? */
    ganz: () => !tiefe && !imText && (!feld || zu),
  };
}
/** Antwort von fetch objektweise lesen; entpackt gzip-Dateien selbst. je(objekt) darf warten. stand(gelesen) */
export async function lese(antwort, je, stand, signal) {
  const roh = antwort.body.getReader(), erstes = await roh.read(); let gelesen = 0;
  const gz = erstes.value?.[0] === 0x1f && erstes.value?.[1] === 0x8b;
  let naechstes = erstes;
  let strom = new ReadableStream({ async pull(c) { const r = naechstes || await roh.read(); naechstes = null; if (r.done) return c.close(); gelesen += r.value.byteLength; c.enqueue(r.value); }, cancel: g => roh.cancel(g) });
  if (gz) strom = strom.pipeThrough(new DecompressionStream('gzip'));
  const l = strom.getReader(), text = new TextDecoder(), z = zerleger();
  try {
    for (;;) {
      if (signal?.aborted) throw new DOMException('abgebrochen', 'AbortError');
      const { done, value } = await l.read();
      for (const s of z.dazu(done ? text.decode() : text.decode(value, { stream: true }))) await je(JSON.parse(s));
      stand?.(gelesen, gz);
      if (done) break;
    }
  } catch (e) { l.cancel().catch(() => {}); throw e; }
  if (!z.ganz()) throw Error('unvollstaendig');
}
