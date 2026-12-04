/* MeSAR — łącze internetowe (drugie łącze obok MeshCore).
 *
 * Te same ramki SAR co przez radio („§…”), szyfrowane w telefonie AES-GCM kluczem z klucza kanału akcji,
 * przez WebSocket do serwera MeSAR (Cloudflare Worker, server/). Serwer tylko przekazuje i przechowuje 12 h.
 * Pokój = SHA-256("mesar-room:" + klucz kanału) — kto nie zna klucza kanału, nie dołączy ani nie odczyta.
 * Duplikaty (ta sama ramka radiem i internetem) odrzuca sar.js po numerze ramki. */
import { Emitter, store } from './util.js';
import { NET_URL } from './config.js';

export const net = new Emitter(); // zdarzenia: text ({from, text}), change
export const NS = { state: 'off', peers: 0, lastRx: 0, lastTx: 0, err: null, room: null };

const enc = new TextEncoder(), dec = new TextDecoder();
const hexOf = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
const unb64 = (t) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const changed = () => net.emit('change', NS);

/* adres serwera: ustawiony ręcznie > z konfiguracji buildu > app.<domena> → api.<domena> */
export function netUrl() {
  const own = store.get('netUrl', '');
  if (own) return own;
  if (NET_URL) return NET_URL;
  const h = location.hostname;
  if (/^app\./.test(h)) return 'wss://api.' + h.slice(4);
  return '';
}
export const netEnabled = () => store.get('netOn', true) && !!netUrl();
export function setNet(on, url) { store.set('netOn', !!on); if (url != null) store.set('netUrl', url.trim()); restart(); }

const acks = []; // potwierdzenia „ok” od serwera, po kolei (null = nie czekamy)
let ws = null, key = null, secret = null, timer = null, backoff = 1000, ping = null, want = false;
let lastTs = 0;

async function derive(sec) {
  const room = hexOf(await crypto.subtle.digest('SHA-256', enc.encode('mesar-room:' + sec)));
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('mesar-net-key:' + sec));
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { room, k };
}
async function seal(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64(out);
}
async function open(d) {
  const u = unb64(d);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12));
  return JSON.parse(dec.decode(pt));
}

/* start / zmiana kanału akcji (klucz kanału w hex) */
export async function startNet(channelSecretHex) {
  secret = channelSecretHex || null;
  restart();
}
export function stopNet() { want = false; close(); NS.state = 'off'; changed(); }

async function restart() {
  close();
  want = !!(secret && netEnabled());
  if (!want) { NS.state = netUrl() ? 'off' : 'brak serwera'; changed(); return; }
  const d = await derive(secret);
  key = d.k; NS.room = d.room;
  lastTs = store.get('netTs:' + d.room.slice(0, 16), 0);
  connect();
}
function close() {
  clearTimeout(timer); clearInterval(ping); timer = null;
  if (ws) { try { ws.onclose = null; ws.close(); } catch { /* nic */ } ws = null; }
}
function connect() {
  if (!want) return;
  if (navigator.onLine === false) { NS.state = 'offline'; changed(); timer = setTimeout(connect, 10000); return; }
  const base = netUrl().replace(/^http/, 'ws').replace(/\/$/, '');
  NS.state = 'connecting'; NS.err = null; changed();
  let s;
  try { s = new WebSocket(`${base}/ws?room=${NS.room}&since=${lastTs}`); } catch (e) { NS.err = e.message; return retry(); }
  ws = s;
  s.onopen = () => { NS.state = 'on'; backoff = 1000; changed(); ping = setInterval(() => { try { s.send('{"t":"ping"}'); } catch { /* nic */ } }, 25000); };
  s.onmessage = async (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'hello' || m.t === 'n') { NS.peers = Math.max(0, (m.n || 1) - 1); changed(); return; }
    if (m.t === 'ok') { const r = acks.shift(); if (r) r(true); return; }
    if (m.t !== 'm') return;
    if (m.ts) { lastTs = Math.max(lastTs, m.ts); store.set('netTs:' + NS.room.slice(0, 16), lastTs); }
    try {
      const o = await open(m.d);
      if (o && (o.k === 'ch' || o.k === 'cr')) { NS.lastRx = Date.now(); net.emit('chat', o); } // czat (tylko internet)
      else if (o && o.k === 'ph') net.emit('photo', o); // kawałek zdjęcia znaleziska
      else if (o && (o.k === 'tr' || o.k === 'phf')) net.emit('obj', o); // dosłany ślad, pełne zdjęcie gotowe (sync.js)
      else if (o && typeof o.x === 'string') { NS.lastRx = Date.now(); net.emit('text', { from: o.f || 'internet', text: o.x, t: o.t || 0 }); changed(); }
    }
    catch { /* inny klucz albo uszkodzone — pomijamy */ }
  };
  s.onclose = () => { clearInterval(ping); ws = null; while (acks.length) { const r = acks.shift(); if (r) r(false); } if (want) { NS.state = 'reconnecting'; changed(); retry(); } };
  s.onerror = () => { NS.err = 'brak połączenia z serwerem'; };
}
function retry() { clearTimeout(timer); timer = setTimeout(connect, backoff); backoff = Math.min(30000, backoff * 2); }
window.addEventListener('online', () => { if (want && NS.state !== 'on') { backoff = 1000; close(); connect(); } });

/* wysyłka ramki SAR (tekst „§…”); false, gdy łącze nie działa */
/* t = czas UTC zdarzenia, gdy ramka czekała w kolejce (dowódca wpisze meldunek z prawdziwą godziną) */
export async function netSend(text, from = '', t = 0) {
  if (!ws || NS.state !== 'on' || !key) return false;
  try { ws.send(JSON.stringify({ t: 'm', d: await seal(t ? { f: from, x: text, t } : { f: from, x: text }) })); acks.push(null); NS.lastTx = Date.now(); changed(); return true; }
  catch { return false; }
}
export const netOn = () => NS.state === 'on';
/* do wysyłki przez HTTP (pełne zdjęcia): ten sam klucz i pokój co WebSocket */
export const netSeal = (o) => (key ? seal(o) : Promise.reject(new Error('Brak klucza kanału')));
export const netOpen = (d) => (key ? open(d) : Promise.reject(new Error('Brak klucza kanału')));
export const netRoom = () => NS.room;
export const netHttp = () => netUrl().replace(/^ws/, 'http').replace(/\/$/, '');
/* obiekt tylko internetem (czat), szyfrowany kluczem kanału akcji; false, gdy brak łącza */
/* czeka na potwierdzenie serwera („ok”, 8 s) — bez niego wiadomość zostaje w kolejce, a połączenie jest zrywane (martwe gniazdo po utracie zasięgu) */
export async function netSendObj(o) {
  if (!ws || NS.state !== 'on' || !key) return false;
  const s = ws;
  try {
    const d = await seal(o);
    const ok = new Promise((res) => { const t = setTimeout(() => { const i = acks.indexOf(done); if (i >= 0) acks[i] = null; res(false); }, 8000); const done = (v) => { clearTimeout(t); res(v); }; acks.push(done); });
    s.send(JSON.stringify({ t: 'm', d }));
    const r = await ok;
    if (!r) { if (ws === s) { try { s.close(); } catch { /* nic */ } } return false; }
    NS.lastTx = Date.now(); changed(); return true;
  } catch { return false; }
}

/* zdjęcie znaleziska: tylko internetem (przez radio się nie mieści), w kawałkach po ~1,2 kB (limit serwera 2 kB na wiadomość) */
export async function netSendPhoto(clueKey, dataUrl) {
  if (!ws || NS.state !== 'on' || !key) return false;
  const CH = 1200, n = Math.ceil(dataUrl.length / CH);
  if (n > 60) return false;
  for (let i = 0; i < n; i++) {
    try { ws.send(JSON.stringify({ t: 'm', d: await seal({ k: 'ph', id: clueKey, i, n, c: dataUrl.slice(i * CH, (i + 1) * CH) }) })); acks.push(null); } catch { return false; }
    await new Promise((r) => setTimeout(r, 120));
  }
  NS.lastTx = Date.now(); changed();
  return true;
}
