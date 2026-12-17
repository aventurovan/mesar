/* MeSAR — podpisy Ed25519 ramek dowództwa (17.12.2026, PROTOKOL-SAR.md rozdz. 5).
 *
 * Podpisywane ramki: AKCJA (start, punkt bazowy, koniec akcji) i ZATWIERDZENIE (dostęp ratownika do akcji).
 * Format w eterze: [ramka][czas u32 LE][podpis 64 B]; podpisana treść = ramka z wyzerowanymi bitami próby + czas.
 * Klucz prywatny dowództwa (ziarno 32 B) dostaje tylko konto dowódcy/admina z serwera (/auth/cmdkey), a aplikacja trzyma go
 * lokalnie, żeby podpisywać bez internetu. Klucz publiczny jest w cmdkey.js (i w firmware, CmdKey.h) — zapisuje go workflow
 * „Klucz dowództwa”. Pusty klucz publiczny = podpisy wyłączone (zachowanie jak przed 0.15.0).
 * Ramki z internetu (serwer z kontami) nie potrzebują podpisu; podpis sprawdzamy dla ramek z radia. */
import { signAsync, verifyAsync, getPublicKeyAsync } from '../vendor/noble-ed25519.js';
import { CMD_PUB } from './cmdkey.js';
import { T } from './sarproto.js';
// jak store z util.js (klucze „mesar.” + JSON); bez importu util.js, żeby moduł działał też w testach w Node
const store = {
  get(k, d) { try { const v = localStorage.getItem('mesar.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mesar.' + k, JSON.stringify(v)); } catch { /* pełna pamięć */ } },
  del(k) { try { localStorage.removeItem('mesar.' + k); } catch { /* nic */ } },
};

export const SIGNED = new Set([T.ACTION, T.APPROVE]);
export const SIG_LEN = 68;                     // czas 4 B + podpis 64 B
const WINDOW_S = 900;                          // ±15 min względem zegara telefonu

const hex = (s) => Uint8Array.from((s || '').match(/../g) || [], (h) => parseInt(h, 16));
const toHex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const PUBHEX = globalThis.MESAR_TEST_CMD_PUB || CMD_PUB;   // MESAR_TEST_CMD_PUB tylko w testach (tests/cmdsig.test.mjs)
const PUB = PUBHEX ? hex(PUBHEX) : null;

export const sigOn = () => !!PUB;
export const cmdSeed = () => store.get('cmdSeed', '');
export const hasCmdKey = () => sigOn() && /^[0-9a-f]{64}$/.test(cmdSeed());

/* ziarno z serwera; zapisujemy tylko, gdy pasuje do klucza publicznego wbudowanego w aplikację */
export async function setCmdSeed(seedHex) {
  if (!sigOn() || !/^[0-9a-f]{64}$/.test(seedHex || '')) return false;
  const pub = await getPublicKeyAsync(hex(seedHex));
  if (toHex(pub) !== PUBHEX) return false;
  store.set('cmdSeed', seedHex);
  return true;
}
export const clearCmdSeed = () => store.del('cmdSeed');

/* bytes: ramka z encode(); zwraca ramkę z czasem i podpisem albo null (brak klucza) */
export async function signFrame(bytes) {
  if (!hasCmdKey()) return null;
  const t = Math.floor(Date.now() / 1000);
  const msg = new Uint8Array(bytes.length + 4);
  msg.set(bytes); msg[0] &= 0x3f;
  new DataView(msg.buffer).setUint32(bytes.length, t, true);
  const sig = await signAsync(msg, hex(cmdSeed()));
  const out = new Uint8Array(msg.length + 64);
  out.set(msg); out.set(sig, msg.length);
  return out;
}

/* bytes: cała ramka z eteru; true = ważny podpis dowództwa, świeży i nie starszy niż ostatnio przyjęty */
export async function verifyFrame(bytes) {
  if (!PUB) return true;
  if (!bytes || bytes.length < 4 + SIG_LEN) return false;
  const m = bytes.length - 64;
  const msg = bytes.slice(0, m); msg[0] &= 0x3f;
  let ok = false;
  try { ok = await verifyAsync(bytes.slice(m), msg, PUB); } catch { ok = false; }
  if (!ok) return false;
  const t = new DataView(msg.buffer).getUint32(m - 4, true);
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - t) > WINDOW_S) return false;
  const last = store.get('cmdLastT', 0);
  if (t < last) return false;
  store.set('cmdLastT', t);
  return true;
}
