// Entschlüsselt die persönlichen Inhalte in assets/geheim/*.bin.
// Format wie `openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -md sha256 -salt`:
//   "Salted__" + 8 Byte Salz + Chiffretext; Schlüssel (32) + IV (16) per PBKDF2-SHA256 aus dem Passwort.
// Das Passwort steht nirgends im Code.

const DIR = 'assets/geheim/';
const ITER = 100000;
const enc = new TextEncoder();

async function decrypt(buf, password) {
  const bytes = new Uint8Array(buf);
  const magic = new TextDecoder().decode(bytes.slice(0, 8));
  if (magic !== 'Salted__') throw new Error('Unbekanntes Format');
  const salt = bytes.slice(8, 16), data = bytes.slice(16);
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, 48 * 8));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-CBC', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-CBC', iv: bits.slice(32, 48) }, key, data);
}

const fetchBin = async name => {
  const r = await fetch(DIR + name);
  if (!r.ok) throw new Error(name + ' nicht gefunden');
  return r.arrayBuffer();
};

// Prüft das Passwort; true, wenn es stimmt
export async function checkPassword(password) {
  try {
    const out = await decrypt(await fetchBin('check.bin'), password);
    return new TextDecoder().decode(out) === 'chaska-ok';
  } catch { return false; }
}

export async function loadText(name, password) {
  return JSON.parse(new TextDecoder().decode(await decrypt(await fetchBin(name), password)));
}

// Liefert eine URL (blob:) für ein verschlüsseltes JPEG oder, mit type 'video/mp4', für einen Film.
// Große Dateien liegen in Teilen vor: dann ist name eine Liste, die Teile werden aneinandergehängt.
export async function loadImage(name, password, type = 'image/jpeg') {
  const parts = await Promise.all([].concat(name).map(fetchBin));
  const data = parts.length === 1 ? parts[0] : await new Blob(parts).arrayBuffer();
  const out = await decrypt(data, password);
  return URL.createObjectURL(new Blob([out], { type }));
}
