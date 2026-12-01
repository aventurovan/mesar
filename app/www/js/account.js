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
    if (r.ok) { ACC.user = (await r.json()).user; store.set('account', ACC.user); subs.forEach((f) => f(ACC.user)); }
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
