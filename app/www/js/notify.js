/* MeSAR — powiadomienia systemowe i ekran, który nie gaśnie.
 *
 * Powiadomienie pokazujemy tylko wtedy, gdy aplikacji NIE widać (telefon w kieszeni, inna aplikacja
 * na wierzchu) — gdy jest na ekranie, wystarcza komunikat w aplikacji. Alarmy (SOS, czuwak, brak
 * kontaktu) idą osobnym kanałem z najwyższym priorytetem.
 *
 * Na telefonie: wtyczki Capacitora LocalNotifications i KeepAwake. W przeglądarce (laptop dowódcy):
 * Notification API i Screen Wake Lock. Aplikacja działa w tle dzięki śledzeniu pozycji (gps.js)
 * i połączeniu Bluetooth z radiem — tu niczego dodatkowego nie trzymamy.
 *
 * Do powiadomień nie trafiają dane osobowe z wywiadu ani klucz kanału. */
import { store } from './util.js';

const C = window.Capacitor;
const NATIVE = !!C?.isNativePlatform?.();
const plug = (n) => (NATIVE ? C.Plugins?.[n] || (C.registerPlugin ? C.registerPlugin(n) : null) : null);
const LN = plug('LocalNotifications');
const KA = plug('KeepAwake');

const listeners = [];
export const notify = { on: (fn) => listeners.push(fn) };       // fn(extra) — użytkownik dotknął powiadomienia
export const N = { perm: 'unknown', keep: false };

export const notifCfg = () => ({ on: store.get('notifOn', true), keep: store.get('keepOn', true) });
export function setNotifCfg(patch) {
  if ('on' in patch) store.set('notifOn', !!patch.on);
  if ('keep' in patch) store.set('keepOn', !!patch.keep);
}

const CH_MSG = 'mesar-msg', CH_ALARM = 'mesar-alarm';
let nextId = Math.floor(Date.now() / 1000) % 100000 * 10;
const hidden = () => document.visibilityState !== 'visible';

/* ---------- zgoda ---------- */
export async function initNotify() {
  try {
    if (LN) {
      let p = await LN.checkPermissions();
      N.perm = p.display;
      if (C.getPlatform() === 'android') {
        await LN.createChannel({ id: CH_MSG, name: 'Wiadomości i przydziały', importance: 4, visibility: 0, vibration: true });
        await LN.createChannel({ id: CH_ALARM, name: 'Alarmy (SOS, czuwak)', importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#FF0000' });
      }
      /* przycisk „Przyjąłem” na powiadomieniu (bez otwierania aplikacji) — wiadomości dowódcy, przydziały, zadania */
      try { await LN.registerActionTypes({ types: [{ id: 'mesar-ack', actions: [{ id: 'ack', title: '✓ Przyjąłem' }, { id: 'open', title: 'Otwórz', foreground: true }] }] }); } catch { /* starsza wtyczka */ }
      LN.addListener('localNotificationActionPerformed', (e) => { const x = { ...(e?.notification?.extra || {}), action: e?.actionId }; listeners.forEach((fn) => { try { fn(x); } catch { /* nic */ } }); });
    } else if ('Notification' in window) N.perm = Notification.permission === 'default' ? 'prompt' : Notification.permission;
    else N.perm = 'brak';
  } catch { N.perm = 'brak'; }
  return N.perm;
}
/* pytanie o zgodę — wywoływane po dotknięciu przycisku albo przy wejściu do akcji */
export async function askNotify() {
  try {
    if (LN) { const p = await LN.requestPermissions(); N.perm = p.display; } else if ('Notification' in window) { const p = await Notification.requestPermission(); N.perm = p === 'default' ? 'prompt' : p; }
  } catch { /* zostaje jak było */ }
  return N.perm;
}

/* ---------- wysłanie ----------
 * o: { title, body, alarm, group, extra, force }
 *   alarm — kanał alarmowy; force — pokaż także gdy aplikacja jest na ekranie */
export async function push(o) {
  if (!notifCfg().on || N.perm !== 'granted') return false;
  if (!hidden() && !o.force) return false;
  const title = String(o.title || 'MeSAR').slice(0, 60), body = String(o.body || '').slice(0, 180);
  try {
    if (LN) {
      const n = { id: ++nextId, title, body, channelId: o.alarm ? CH_ALARM : CH_MSG, extra: o.extra || {}, autoCancel: true };
      if (o.group) { n.group = 'mesar-' + o.group; n.threadIdentifier = 'mesar-' + o.group; }
      if (o.actions) n.actionTypeId = 'mesar-ack';
      if (o.alarm) n.interruptionLevel = 'timeSensitive';
      await LN.schedule({ notifications: [n] });
      return true;
    }
    if ('Notification' in window) {
      const n = new Notification(title, { body, tag: o.group ? 'mesar-' + o.group + '-' + (++nextId) : undefined, requireInteraction: !!o.alarm });
      n.onclick = () => { window.focus(); listeners.forEach((fn) => { try { fn(o.extra || {}); } catch { /* nic */ } }); n.close(); };
      return true;
    }
  } catch { /* powiadomienie nie jest krytyczne — alarm i tak jest w aplikacji */ }
  return false;
}
/* po powrocie do aplikacji sprzątamy to, co już widać na ekranie */
export async function clearShown() {
  try { if (LN) { const d = await LN.getDeliveredNotifications(); if (d?.notifications?.length) await LN.removeAllDeliveredNotifications(); } } catch { /* nic */ }
}
document.addEventListener('visibilitychange', () => { if (!hidden()) { clearShown(); applyKeep(); } });

/* ---------- ekran nie gaśnie ---------- */
let want = false, lock = null;
async function applyKeep() {
  const on = want && notifCfg().keep;
  try {
    if (KA) { if (on) await KA.keepAwake(); else await KA.allowSleep(); N.keep = on; return; }
    if (!('wakeLock' in navigator)) { N.keep = false; return; }
    if (on && !lock && !hidden()) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { const l = lock; lock = null; await l.release(); }
    N.keep = on && !!lock;
  } catch { N.keep = false; }
}
/* aplikacja mówi, czy teraz warto trzymać ekran (trwa akcja) */
export function keepScreen(on) { if (want === !!on) return; want = !!on; applyKeep(); }
export const refreshKeep = () => applyKeep();
/* Chrome potrafi odmówić blokady (np. przed pierwszym dotknięciem, przy oszczędzaniu baterii) albo ją zwolnić bez zdarzenia widoczności —
 * ponawiamy przy każdym dotknięciu ekranu i co 20 s, dopóki aplikacja chce trzymać ekran (5.12.2026) */
const retry = () => { if (want && notifCfg().keep && !lock && !KA && !hidden()) applyKeep(); };
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, retry, { passive: true, capture: true });
setInterval(retry, 20000);
window.addEventListener('focus', retry);
