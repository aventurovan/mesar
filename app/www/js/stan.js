/* MeSAR — stan akcji dowódcy na koncie (20.12.2026, etap 1 synchronizacji urządzeń).
 *
 * Jedna akcja na wszystkich urządzeniach tego samego konta dowódcy: telefon w drodze (app.mesar.pl), laptop na serwerze bazy
 * (local.mesar.pl), tablet. Główna kopia leży na koncie w chmurze (api.<domena>/auth/state), zaszyfrowana w przeglądarce kluczem konta.
 *
 * Jedno urządzenie PROWADZI akcję (wysyła ramki, zapisuje stan co kilkanaście sekund), pozostałe PODGLĄDAJĄ: same wczytują nowszy stan
 * i nie nadają. Prowadzenie przejmuje się jednym przyciskiem. Powód: dwa równocześnie nadające urządzenia dowódcy wysyłałyby zdublowane
 * polecenia (inne kody zatwierdzeń, podwójne potwierdzenia, ponowienia zadań) — do czasu etapu z łączeniem zmian prowadzi jedno.
 *
 * Co się synchronizuje: wszystko, co niesie plik „Przekazanie zmiany” (handover.js) — bez ustawień urządzenia, sesji konta i PIN-u.
 * Ślady: końcówki (ostatnie punkty każdego ratownika), żeby stan mieścił się w limicie serwera. */
import { store } from './util.js';
import { apiCall, apiReady, canCommand } from './account.js';
import { collectState, applyState } from './handover.js';

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const enc = new TextEncoder(), dec = new TextDecoder();

export const ST = { on: false, lead: true, ver: store.get('stanVer', 0), at: 0, dev: '', label: '', err: '', pushedAt: 0, busy: false, cloud: 0 };
export function stanDev() { let d = store.get('stanDev', ''); if (!d) { d = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); store.set('stanDev', d); } return d; }
export function stanLabel() {
  const ua = navigator.userAgent, kind = /iPhone|Android.+Mobile/.test(ua) ? 'telefon' : /iPad|Android/.test(ua) ? 'tablet' : 'komputer';
  const where = /^local\./.test(location.hostname) ? 'serwer bazy' : /^app\./.test(location.hostname) ? 'app.mesar' : location.hostname;
  return `${kind} · ${where}`;
}
export const stanReady = () => apiReady() && canCommand() && navigator.onLine !== false;

/* skrót stanu — czy cokolwiek się zmieniło od ostatniego zapisu (FNV-1a po kluczach i treści) */
export function stanFp(data = collectState()) {
  let h = 0x811c9dc5;
  for (const k of Object.keys(data).sort()) { const s = k + '\u0001' + data[k] + '\u0002'; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } }
  return (h >>> 0).toString(36) + ':' + Object.keys(data).length;
}
/* czy na tym urządzeniu jest już coś do stracenia (akcja, miejsce z wywiadu, sektory, zespoły) */
export function stanHasContent(data = collectState()) {
  const j = (k) => { try { return JSON.parse(data[k] || 'null'); } catch { return null; } };
  const w = j('wywiad');
  return !!(j('action') || (w && w.lkp) || (j('sectors') || []).length || (j('teams') || []).length);
}
const keyOf = async (k) => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(key), enc.encode(JSON.stringify(obj))));
  return JSON.stringify({ v: 1, iv: b64(iv), ct: b64(ct) });
}
export const stanOpen = (key, body) => open(key, body);
async function open(key, body) {
  const f = JSON.parse(body);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, await keyOf(key), unb64(f.ct))));
}
const setMeta = (r) => { ST.cloud = r.ver || 0; ST.at = r.at || 0; ST.dev = r.dev || ''; ST.label = r.label || ''; ST.lead = !ST.cloud || ST.dev === stanDev(); ST.on = true; ST.err = ''; };

/** stan chmury: kto prowadzi, która wersja */
export async function stanMeta() {
  const r = await apiCall('/auth/state/meta');
  if (!r.ok) { ST.err = r.status === 403 ? 'tylko konto dowódcy' : r.message || 'serwer ' + r.status; if (r.status === 401 || r.status === 403) ST.on = false; throw new Error(ST.err); }
  setMeta(r); ST.key = r.key; return r;
}
/** zapis stanu tego urządzenia. take = przejmij prowadzenie, force = nadpisz mimo nowszej wersji w chmurze */
export async function stanPush({ tracks = [], gaps = [], take = false, force = false } = {}) {
  if (!ST.key) await stanMeta();
  const data = collectState(), fp = stanFp(data);
  let body = await seal(ST.key, { v: 1, at: Date.now(), data, ...(tracks.length ? { tracks, gaps } : {}) });
  if (body.length > 1800000) body = await seal(ST.key, { v: 1, at: Date.now(), data, tracks: [], gaps: [] });   // za duży — bez śladów
  const r = await apiCall('/auth/state', { method: 'POST', body: { base: ST.ver, dev: stanDev(), label: stanLabel(), body, take, force } });
  if (r.ok) { ST.ver = r.ver; ST.cloud = r.ver; ST.at = r.at; ST.dev = stanDev(); ST.label = stanLabel(); ST.lead = true; ST.pushedAt = Date.now(); ST.err = ''; store.set('stanVer', r.ver); store.set('stanFp', fp); return { ok: true }; }
  if (r.status === 409) { setMeta(r); return { ok: false, why: r.error }; }
  ST.err = r.message || 'serwer ' + r.status; throw new Error(ST.err);
}
/** pobranie i wpisanie stanu z chmury (bez przeładowania — robi je wywołujący). Zwraca { tracks, gaps, action } albo null, gdy chmura jest pusta. */
export async function stanPull() {
  const r = await apiCall('/auth/state');
  if (!r.ok) { ST.err = r.message || 'serwer ' + r.status; throw new Error(ST.err); }
  setMeta(r); ST.key = r.key;
  if (!r.ver || !r.body) return null;
  const o = await open(r.key, r.body);
  applyState(o.data, { replace: true });
  ST.ver = r.ver; store.set('stanVer', r.ver); store.set('stanFp', stanFp());
  return o;
}
/** czy od ostatniej synchronizacji coś się tu zmieniło */
export const stanDirty = () => stanFp() !== store.get('stanFp', '');
