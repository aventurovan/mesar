/* Konto użytkownika (serwer api.<domena>/auth).
 * - Wersja web (app.<domena>): bramka Pages wpuszcza tylko zalogowanych (ciasteczko z logowania na <domena>).
 * - Aplikacja natywna (Android/iOS): logowanie w aplikacji — konto osobowe (e-mail + hasło) albo telefon z wozu
 *   „Ratownik 1–6” (kod parowania od admina). Token trzymany w telefonie (nagłówek Authorization: Bearer …),
 *   po zalogowaniu aplikacja działa też bez internetu.
 * - Serwer bazy w wozie (local.<domena>, flaga BAZA z wdrożenia): bramkę i logowanie robi serwer bazy (/logowanie, /auth/…),
 *   z internetem przez serwer w chmurze, bez internetu z kopii kont. Pozostałe usługi (/guest, /mapy…) wprost z api.<domena>.
 * - Otwarcie z localhost/pliku (testy, demo): bez kont. */
import { store } from './util.js';
import { NET_URL, BAZA } from './config.js';
import { sigOn, setCmdSeed, clearCmdSeed } from './cmdsig.js';

const host = location.hostname;
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const WEB = /^app\./.test(host);
const LOCAL = !!BAZA;                                        // serwer bazy w wozie
const forced = store.get('authApi', '');                  // testy: wymuszenie trybu aplikacji natywnej
const DOMAIN = WEB ? host.replace(/^app\./, '') : (NET_URL.match(/^wss?:\/\/api\.([^/]+)/) || [])[1] || 'mesar.pl';
const API = forced || (LOCAL ? `${location.origin}/auth` : WEB || NATIVE ? `https://api.${DOMAIN}/auth` : '');
const ROOT = LOCAL ? `https://api.${DOMAIN}` : API.replace(/\/auth$/, '');   // usługi poza /auth
const TOKEN_MODE = !WEB && !!API;                           // natywna: token zamiast ciasteczka

export const ACC = { user: store.get('account', null), web: !!API, native: TOKEN_MODE };
const subs = new Set();
export const onAccount = (f) => subs.add(f);
const token = () => store.get('authToken', '');

/** zapytanie do serwera MeSAR (api.<domena>) z sesją konta — także poza /auth (np. /guest) */
export async function apiCall(path, opts = {}) { return call(path, opts, true); }
export const apiReady = () => !!API && !needLogin();
/** obraz z serwera (np. zdjęcie znaleziska gościa) jako adres obiektu — z nagłówkiem tokenu w aplikacji natywnej */
export async function apiBlobUrl(path) {
  const r = await fetch(ROOT + path, { headers: TOKEN_MODE && token() ? { Authorization: 'Bearer ' + token() } : {}, credentials: TOKEN_MODE ? 'omit' : 'include' });
  if (!r.ok) throw new Error('Brak zdjęcia');
  return URL.createObjectURL(await r.blob());
}
async function call(path, { method = 'GET', body } = {}, root = false) {
  const h = {};
  if (body) h['Content-Type'] = 'application/json';
  if (TOKEN_MODE && token()) h.Authorization = 'Bearer ' + token();
  const cred = LOCAL && !root ? 'same-origin' : TOKEN_MODE ? 'omit' : 'include';
  const r = await fetch((root ? ROOT : API) + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, credentials: cred, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, ...j };
}

/** dowódca albo admin (albo brak systemu kont, np. lokalnie) */
export const canCommand = () => !ACC.web || (!!ACC.user && ACC.user.role !== 'ratownik');   // 15.12.2026 (audyt 3.3): bez załadowanego konta — nie
export const isDevice = () => !!(ACC.user && ACC.user.kind === 'device');
/** czy trzeba się zalogować przed użyciem aplikacji (natywna bez tokenu) */
export const needLogin = () => !LOCAL && TOKEN_MODE && !token();   // serwer bazy: bramka wpuszcza tylko zalogowanych
/** nazwa do PRZEDSTAWIENIA: telefon z wozu — imię osoby albo „Ratownik N”, konto — imię */
export function accountLabel() {
  const u = ACC.user; if (!u) return '';
  if (u.kind === 'device') return u.holder ? `R${u.netno} ${u.holder}` : u.name;
  return u.name || '';
}

function signedOut() {
  store.set('account', null); store.set('authToken', ''); clearCmdSeed();
  if (LOCAL) location.replace('/logowanie'); else if (WEB) location.replace(`https://${DOMAIN}/?next=app`); else location.reload();
}

export async function refreshAccount() {
  if (!API || needLogin() || (!navigator.onLine && !LOCAL)) return ACC.user;
  try {
    const r = await call('/me');
    if (r.status === 401) { signedOut(); return null; }
    if (r.ok) {
      ACC.user = r.user; store.set('account', ACC.user);
      if (LOCAL && r.token) store.set('authToken', r.token);
      ACC.offline = !!r.offline;
      await refreshChannel().catch(() => {});
      if (canCommand()) { await refreshRoster().catch(() => {}); await refreshCmdKey().catch(() => {}); }
      else clearCmdSeed();   // konto bez uprawnień dowódcy nie trzyma klucza dowództwa
      subs.forEach((f) => f(ACC.user));
    }
  } catch { /* offline — zostaje ostatnio znane konto */ }
  return ACC.user;
}

export async function logout() {
  if (!API) return;
  try { await call('/logout', { method: 'POST', body: {} }); } catch { /* i tak wychodzimy */ }
  if (WEB) { try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* brak cache API */ } }
  signedOut();
}

/* ---------- logowanie w aplikacji natywnej ---------- */
export async function loginPassword(email, password) {
  const r = await call('/login', { method: 'POST', body: { email, password } });
  if (!r.ok) throw new Error(r.message || 'Nie udało się zalogować');
  store.set('authToken', r.token); ACC.user = r.user; store.set('account', r.user);
  return r.user;
}
export async function pairDevice(code) {
  const r = await call('/pair', { method: 'POST', body: { code } });
  if (!r.ok) throw new Error(r.message || 'Nie udało się sparować telefonu');
  store.set('authToken', r.token); ACC.user = r.user; store.set('account', r.user);
  return r.user;
}
export async function forgotPassword(email) { await call('/forgot', { method: 'POST', body: { email } }); }
export async function updateMe(fields) {
  const r = await call('/me', { method: 'PATCH', body: fields });
  if (!r.ok) throw new Error(r.message || 'Nie udało się zapisać');
  ACC.user = { ...ACC.user, ...r.user }; store.set('account', ACC.user);
  subs.forEach((f) => f(ACC.user));
  return ACC.user;
}

/* ---------- PIN dowódcy przypisany do konta ---------- */
export const hasAccountPin = () => !!(ACC.user && ACC.user.pinHash);

async function pbkdf2(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** sprawdza PIN lokalnie (działa bez internetu) */
export async function verifyAccountPin(pin) {
  if (!hasAccountPin()) return false;
  return (await pbkdf2(pin, ACC.user.pinSalt)) === ACC.user.pinHash;
}
/** ustawia albo zmienia PIN na serwerze; zwraca {ok, message} */
export async function setAccountPin(pin, current) {
  if (!API) return { ok: false, message: 'Brak serwera kont' };
  try {
    const r = await call('/pin', { method: 'POST', body: { pin, current } });
    if (!r.ok) return { ok: false, message: r.message || 'Nie udało się zapisać PIN-u' };
    ACC.user = { ...ACC.user, pinSalt: r.pinSalt, pinHash: r.pinHash, hasPin: true };
    store.set('account', ACC.user);
    return { ok: true };
  } catch { return { ok: false, message: 'Brak internetu — PIN ustawisz, gdy będzie połączenie' }; }
}

/* ---------- prywatny kanał grupy (klucz z serwera kont) ---------- */
export const groupChannel = () => store.get('groupChannel', null);
export async function refreshChannel() {
  if (!API) return groupChannel();
  const r = await call('/channel');
  if (!r.ok) throw new Error(r.message || 'Nie udało się pobrać kanału grupy');
  store.set('groupChannel', r.channel);
  return r.channel;
}

/* ---------- klucz dowództwa (podpisy ramek AKCJA / ZATWIERDZENIE, 17.12.2026) — tylko dowódca i admin ---------- */
export async function refreshCmdKey() {
  if (!API || !sigOn()) return false;
  const r = await call('/cmdkey');
  if (!r.ok || !r.seed) return false;
  return setCmdSeed(r.seed);
}

/* ---------- książka grupy dla dowódcy: numer w sieci → imię, telefon (zapamiętana na akcje bez internetu) ---------- */
export const accountRoster = () => store.get('acctRoster', {});
export async function refreshRoster() {
  const r = await call('/roster');
  if (!r.ok) throw new Error('Brak książki grupy');
  const m = {}; for (const x of r.roster) m[x.netno] = x;
  store.set('acctRoster', m);
  return m;
}
/** imię i telefon osoby o danym numerze w sieci (z książki grupy) */
export function whoIs(netno) {
  const x = accountRoster()[netno]; if (!x) return null;
  return { name: x.kind === 'device' ? (x.holder ? `${x.name} · ${x.holder}` : x.name) : x.name, phone: x.phone, kind: x.kind };
}
