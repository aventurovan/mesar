/* MeSAR — czat akcji TYLKO przez internet (nie zajmuje eteru LoRa).
 * Szyfrowany kluczem kanału akcji (ten sam pokój co ramki SAR), serwer trzyma 12 h i oddaje urządzeniom, które wróciły do sieci.
 * Rozmowy: „all” (wszyscy), „cmd” (z dowódcą — ratownik pisze do dowódcy), „t<nr>” (zespół), „r<id>” (dowódca ↔ jeden ratownik).
 * Wiadomość: {k:'ch', id, a: id akcji, f: nadawca (nr w sieci), to, x: tekst ≤ 500, ts}; odczyt: {k:'cr', id, a, by}.
 * Bez internetu wiadomość czeka w kolejce i idzie sama po powrocie sieci. Na ekrany sztabowe czat nie trafia.
 * Zdjęcie (8.12.2026, tylko dowódca): pole p: 1, obraz osobno jak zdjęcia znalezisk (photos.js, klucz „ch:<id>”, kawałki szyfrowane kluczem kanału).
 * Goście kanału akcji nie mają, więc zdjęcia nie dostają. */
import { store, Emitter } from './util.js';
import { net, netOn, netSendObj } from './net.js';
import { A, me, teamOf } from './sar.js';
import { putPhoto, sendPhoto } from './photos.js';

export const chat = new Emitter(); // change, msg (nowa przychodząca)
const MAX = 400;
const key = () => 'chat:' + (A.action ? A.action.id : 'x');
let list = [], loadedFor = null;
const load = () => { if (loadedFor === key()) return; loadedFor = key(); list = store.get(key(), []); };
const save = () => store.set(key(), list.slice(-MAX));
/** po wpisaniu wiadomości z innego urządzenia konta (zmiany.js): lista czytana od nowa */
export const chatReload = () => { loadedFor = null; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* czy wiadomość dotyczy mnie (co widzę) */
export function visibleToMe(m) {
  if (me.isCmd) return true; // dowódca widzi wszystko
  if (m.to === 'all' || m.f === me.id) return true;
  if (m.to === 'r' + me.id) return true;
  const t = teamOf(me.id);
  return t != null && m.to === 't' + t;
}
/* do której rozmowy należy wiadomość (z mojej strony) */
export function convOf(m) {
  if (m.to === 'all') return 'all';
  if (me.isCmd) { if (m.to === 'cmd') return 'r' + m.f; return m.to; }
  if (m.to === 'cmd' || m.to === 'r' + me.id) return 'cmd';
  return m.to;
}
export function messages(conv) { load(); return list.filter((m) => visibleToMe(m) && (!conv || convOf(m) === conv)); }
export function unread(conv) {
  load(); const seen = store.get(key() + ':seen', {});
  return list.filter((m) => m.f !== me.id && visibleToMe(m) && (!conv || convOf(m) === conv) && m.ts > (seen[convOf(m)] || 0)).length;
}
export function markSeen(conv) {
  load(); const seen = store.get(key() + ':seen', {}); const last = Math.max(0, ...messages(conv).map((m) => m.ts));
  if (last > (seen[conv] || 0)) { seen[conv] = last; store.set(key() + ':seen', seen); chat.emit('change'); }
  // potwierdzenie odczytu dla nadawców (raz na wiadomość)
  for (const m of messages(conv)) if (m.f !== me.id && !(m.rd || []).includes(me.id)) { m.rd = [...(m.rd || []), me.id]; queueOut({ k: 'cr', id: m.id, a: A.action?.id, by: me.id }); }
  save();
}
export const pendingOut = () => store.get('chatOut', []).length;

export const chatPhotoKey = (m) => 'ch:' + m.id;
export function sendChat(to, text, photo = null) {
  load();
  text = String(text || '').trim().slice(0, 500);
  if ((!text && !photo) || !A.action) return false;
  if (photo && !me.isCmd) return false;   // zdjęcia w czacie wysyła dowódca
  const m = { k: 'ch', id: uid(), a: A.action.id, f: me.id, to, x: text, ts: Date.now(), out: true, ...(photo ? { p: 1 } : {}) };
  if (photo) { putPhoto(chatPhotoKey(m), photo); sendPhoto(chatPhotoKey(m), photo); }
  list.push(m); save(); chat.emit('change');
  queueOut({ ...m, out: undefined });
  return m;
}
function queueOut(o) { const q = store.get('chatOut', []); q.push(o); store.set('chatOut', q.slice(-200)); flush(); }
let busy = false;
async function flush() {
  if (busy || !netOn()) return; busy = true;
  let q = store.get('chatOut', []);
  while (q.length) {
    const o = q[0];
    if (!(await netSendObj(o))) break;
    q = q.slice(1); store.set('chatOut', q);
    if (o.k === 'ch') { load(); const m = list.find((x) => x.id === o.id); if (m) { m.sent = Date.now(); save(); chat.emit('change'); } }
  }
  busy = false;
}
net.on('change', () => { if (store.get('chatOut', []).length) flush(); });
setInterval(flush, 15000);

net.on('chat', (o) => {
  if (!A.action || o.a !== A.action.id) return;
  load();
  if (o.k === 'cr') {
    const m = list.find((x) => x.id === o.id); if (!m || typeof o.by !== 'number') return;
    if (!(m.rd || []).includes(o.by)) { m.rd = [...(m.rd || []), o.by]; save(); chat.emit('change'); }
    return;
  }
  if (typeof o.id !== 'string' || !/^[a-z0-9]{4,24}$/.test(o.id) || typeof o.x !== 'string' || typeof o.f !== 'number' || typeof o.to !== 'string' || !/^(all|cmd|t\d{1,3}|r\d{1,3})$/.test(o.to)) return;
  if (list.some((x) => x.id === o.id)) return;
  if (!o.x && !o.p) return;
  const m = { k: 'ch', id: o.id, a: o.a, f: o.f, to: o.to, x: o.x.slice(0, 500), ts: Math.min(Number(o.ts) || Date.now(), Date.now() + 60000), sent: Date.now(), ...(o.p ? { p: 1 } : {}) };
  list.push(m); list.sort((a, b) => a.ts - b.ts); save();
  chat.emit('change');
  if (m.f !== me.id && visibleToMe(m)) chat.emit('msg', m);
});
export function clearChat() { load(); list = []; save(); store.set('chatOut', []); chat.emit('change'); }
