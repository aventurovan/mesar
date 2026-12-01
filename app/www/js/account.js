/* Konto użytkownika (logowanie na <domena>, serwer api.<domena>/auth).
 * Wersja web (app.<domena>): bramka Pages wpuszcza tylko zalogowanych; tutaj pobieramy kto to jest (imię, rola),
 * a gdy sesja wygasła przy działającym internecie — wracamy na stronę logowania (np. gdy stronę podał service worker z pamięci).
 * Aplikacja natywna i otwarcie z pliku/localhost: bez konta (logowanie w aplikacji natywnej — osobny etap). */
import { store } from './util.js';

const host = location.hostname;
const WEB = /^app\./.test(host);
const DOMAIN = WEB ? host.replace(/^app\./, '') : '';
const API = DOMAIN ? `https://api.${DOMAIN}/auth` : '';

export const ACC = { user: store.get('account', null), web: WEB };
const subs = new Set();
export const onAccount = (f) => subs.add(f);

/** dowódca albo admin (albo brak systemu kont, np. natywna / lokalnie) */
export const canCommand = () => !ACC.web || !ACC.user || ACC.user.role !== 'ratownik';

export async function refreshAccount() {
  if (!API || !navigator.onLine) return ACC.user;
  try {
    const r = await fetch(API + '/me', { credentials: 'include', cache: 'no-store' });
    if (r.status === 401) { store.set('account', null); location.replace(`https://${DOMAIN}/?next=app`); return null; }
    if (r.ok) { ACC.user = (await r.json()).user; store.set('account', ACC.user); await refreshChannel(); subs.forEach((f) => f(ACC.user)); }
  } catch { /* offline — zostaje ostatnio znane konto */ }
  return ACC.user;
}

export async function logout() {
  if (!API) return;
  try { await fetch(API + '/logout', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch { /* i tak wychodzimy */ }
  store.set('account', null);
  try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* brak cache API */ }
  location.replace(`https://${DOMAIN}/`);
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
    const r = await fetch(API + '/pin', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin, current }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, message: j.message || 'Nie udało się zapisać PIN-u' };
    ACC.user = { ...ACC.user, pinSalt: j.pinSalt, pinHash: j.pinHash, hasPin: true };
    store.set('account', ACC.user);
    return { ok: true };
  } catch { return { ok: false, message: 'Brak internetu — PIN ustawisz, gdy będzie połączenie' }; }
}

/* ---------- prywatny kanał grupy (klucz z serwera kont) ---------- */
export const groupChannel = () => store.get('groupChannel', null);
export async function refreshChannel(rotate = false) {
  if (!API) return groupChannel();
  const r = await fetch(API + '/channel', { method: rotate ? 'POST' : 'GET', credentials: 'include', cache: 'no-store', headers: rotate ? { 'Content-Type': 'application/json' } : {}, body: rotate ? JSON.stringify({ rotate: true }) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || 'Nie udało się pobrać kanału grupy');
  store.set('groupChannel', j.channel);
  return j.channel;
}
