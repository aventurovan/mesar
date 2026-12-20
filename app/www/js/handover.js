/* MeSAR — przekazanie zmiany dowódcy.
 * 1) Raport zmiany: stan akcji w jednym miejscu (zespoły z czasem pracy, sektory, alarmy, tropy, zadania, uwagi) — do druku / PDF / skopiowania.
 * 2) Plik akcji: cały stan dowódcy z tego urządzenia (akcja, dziennik, sektory, zespoły, punkty, wywiad, kanał, ślady) zaszyfrowany hasłem
 *    (PBKDF2 250 tys. + AES-GCM). Nowy dowódca wczytuje go w Ustawieniach → „Przejmij akcję z pliku” i dalej prowadzi akcję.
 *    Plik zawiera dane osobowe z wywiadu i klucz kanału — tylko na urządzenia jednostki, hasło przekazać ustnie.
 *    Bez sesji konta, PIN-u, kluczy serwisów ani ustawień tego urządzenia. Licznik ramek przesuwany o 1000, żeby ratownicy nie odrzucali nowych ramek jako duplikatów. */
const SKIP = /^(authToken|authApi|account|devTag|pinHash|pin.*|netTs:.*|chatOut|photoQ|keyMap|keysOn|mapcfg|mapPresets|theme|scrRole|scrBase|scrPaired|roleChosen|sessionId|sariaKey|sariaToken|stan[A-Z].*|ortoMig.*|baseBy|glMap|snapOn)$/;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => { let s = ''; for (const c of u8) s += String.fromCharCode(c); return btoa(s); };
const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
async function kdf(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** stan do pliku: wszystkie klucze „mesar.*” poza ustawieniami urządzenia + ślady z IndexedDB */
/** stan dowódcy bez ustawień urządzenia: { klucz: tekst z localStorage } — także dla synchronizacji konta (stan.js) */
export function collectState() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k.startsWith('mesar.')) continue; const n = k.slice(6); if (SKIP.test(n)) continue; data[n] = localStorage.getItem(k); }
  return data;
}
/** wpisuje stan z innego urządzenia: klucze, których tam nie ma, znikają i tutaj (inaczej usunięty sektor albo zespół wracałby); licznik ramek +1000 */
export function applyState(data, { replace = false } = {}) {
  if (replace) { const gone = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('mesar.') && !SKIP.test(k.slice(6)) && !(k.slice(6) in data)) gone.push(k); } gone.forEach((k) => localStorage.removeItem(k)); }
  for (const [n, v] of Object.entries(data || {})) { if (!SKIP.test(n)) localStorage.setItem('mesar.' + n, v); }
  const seq = Number(JSON.parse(data.seq || '0')) || 0; localStorage.setItem('mesar.seq', JSON.stringify((seq + 1000) & 0xffff));
  localStorage.setItem('mesar.myId', '0'); localStorage.setItem('mesar.roleChosen', 'true');
}
export async function exportState(pass, extra = {}) {
  if (!pass || pass.length < 6) throw new Error('Hasło musi mieć co najmniej 6 znaków.');
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k.startsWith('mesar.')) continue; const n = k.slice(6); if (SKIP.test(n)) continue; data[n] = localStorage.getItem(k); }
  const body = enc.encode(JSON.stringify({ v: 1, at: Date.now(), data, ...extra }));
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kdf(pass, salt), body));
  return JSON.stringify({ mesar: 'przekazanie', v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
}
export async function importState(text, pass) {
  let f; try { f = JSON.parse(text); } catch { throw new Error('To nie jest plik przekazania MeSAR.'); }
  if (f.mesar !== 'przekazanie') throw new Error('To nie jest plik przekazania MeSAR.');
  let o;
  try { o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, await kdf(pass, unb64(f.salt)), unb64(f.ct)))); }
  catch { throw new Error('Złe hasło albo uszkodzony plik.'); }
  for (const [n, v] of Object.entries(o.data || {})) { if (!SKIP.test(n)) localStorage.setItem('mesar.' + n, v); }
  const seq = Number(JSON.parse(o.data.seq || '0')) || 0; localStorage.setItem('mesar.seq', JSON.stringify((seq + 1000) & 0xffff));
  localStorage.setItem('mesar.myId', '0'); localStorage.setItem('mesar.roleChosen', 'true');
  return o;
}
