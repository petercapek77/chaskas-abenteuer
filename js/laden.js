// Dateien zuverlässig laden: Bricht die Verbindung ab oder kommt lange nichts mehr an, wird die Datei von selbst neu geholt.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TRIES = 6;
const SILENCE = 12000;   // ms ohne ein einziges neues Datenpaket → neuer Versuch
const wait = ms => new Promise(r => setTimeout(r, ms));

async function once(url, again) {
  const stop = new AbortController();
  let timer;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), SILENCE); };
  alive();
  try {
    const r = await fetch(url, { signal: stop.signal, cache: again ? 'reload' : 'default' });
    if (!r.ok) throw Object.assign(new Error(`${url}: ${r.status}`), { missing: r.status === 404 });
    if (!r.body?.getReader) return await r.arrayBuffer();
    const reader = r.body.getReader(), parts = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); alive();
    }
    return await new Blob(parts).arrayBuffer();
  } finally { clearTimeout(timer); }
}

export async function loadFile(url) {
  for (let n = 1; ; n++) {
    try { return await once(url, n > 1); } catch (err) {
      if (n >= TRIES || err.missing) throw err;
      console.info('Neuer Versuch:', url);
      await wait(Math.min(4000, 400 * 2 ** (n - 1)));
    }
  }
}

// Wie GLTFLoader.loadAsync, nur mit Wiederholung
export function createModelLoader() {
  const gltf = new GLTFLoader();
  return { loadAsync: async url => gltf.parseAsync(await loadFile(url), url.slice(0, url.lastIndexOf('/') + 1)) };
}
