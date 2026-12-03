/* MeSAR — ekrany sztabowe: szyfrowanie migawek i parowanie (wspólne dla aplikacji dowódcy i strony ekranu).
 * Bez zależności — ten plik jest też kopiowany na stronę mesar.pl/e/ (link dla innych służb).
 *
 * Link ekranu: …/e/#k=<klucz> — klucz (16 bajtów, base64url) nie trafia na serwer (fragment adresu).
 *   pokój  = SHA-256("mesar-scr-room:" + klucz)  (hex)
 *   szyfr  = AES-GCM, klucz SHA-256("mesar-scr-key:" + klucz)
 *   migawka = 1 bajt formatu (0 zwykły JSON, 1 deflate-raw) + JSON → iv(12) + szyfrogram → base64
 * Parowanie kodem: ekran ma parę ECDH P-256, dowódca szyfruje link jego kluczem publicznym (serwer widzi tylko szyfrogram). */
const enc = new TextEncoder(), dec = new TextDecoder();
export const hexOf = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
export const unb64 = (t) => { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const b64url = (u8) => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = (s) => crypto.subtle.digest('SHA-256', enc.encode(s));

export const newLinkKey = () => b64url(crypto.getRandomValues(new Uint8Array(16)));
export const newWriteToken = () => hexOf(crypto.getRandomValues(new Uint8Array(16)));
export const KEY_RE = /^[A-Za-z0-9_-]{22}$/;

export async function linkKeys(k) {
  const room = hexOf(await sha('mesar-scr-room:' + k));
  const aes = await crypto.subtle.importKey('raw', await sha('mesar-scr-key:' + k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { room, aes };
}
async function pipe(u8, Stream, mode) {
  const s = new Blob([u8]).stream().pipeThrough(new Stream(mode));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function sealSnap(aes, obj) {
  let body = enc.encode(JSON.stringify(obj)), fmt = 0;
  if (typeof CompressionStream === 'function') { try { body = await pipe(body, CompressionStream, 'deflate-raw'); fmt = 1; } catch { /* bez kompresji */ } }
  const pt = new Uint8Array(body.length + 1); pt[0] = fmt; pt.set(body, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, pt));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64(out);
}
export async function openSnap(aes, d) {
  const u = unb64(d);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, aes, u.subarray(12)));
  const body = pt[0] === 1 ? await pipe(pt.subarray(1), DecompressionStream, 'deflate-raw') : pt.subarray(1);
  return JSON.parse(dec.decode(body));
}

/* ---------- parowanie (ECDH P-256 → AES-GCM) ---------- */
const EC = { name: 'ECDH', namedCurve: 'P-256' };
export async function pairKeys() {
  const kp = await crypto.subtle.generateKey(EC, false, ['deriveKey']);
  return { priv: kp.privateKey, pub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))) };
}
const derive = async (priv, pubB64) => crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', unb64(pubB64), EC, false, []) }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
/** dowódca: zaszyfruj obiekt dla ekranu o kluczu publicznym pubB64 */
export async function boxFor(pubB64, obj) {
  const kp = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
  const key = await derive(kp.privateKey, pubB64), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return { box: b64(out), epub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))) };
}
/** ekran: odczytaj to, co dowódca zaszyfrował dla jego klucza */
export async function unbox(priv, epub, box) {
  const key = await derive(priv, epub), u = unb64(box);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12))));
}
