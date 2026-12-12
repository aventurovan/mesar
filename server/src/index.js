import { parseInreachKml } from './inreach.js';
/* MeSAR — łącze internetowe (Cloudflare Worker + Durable Object).
 *
 * Serwer jest tylko przekaźnikiem: każda akcja ma „pokój” (Durable Object), do którego łączą się aplikacje przez WebSocket.
 * Ramki SAR są szyfrowane w telefonie kluczem kanału akcji (AES-GCM), więc serwer nie widzi pozycji ani treści.
 * Nazwa pokoju = SHA-256 z klucza kanału (nie da się z niej odtworzyć klucza).
 *
 *   GET  /            → informacja
 *   GET  /health      → „ok”
 *   POST/GET /ph?room=<64 hex>&id=<nr:seq>  → pełne zdjęcie znaleziska (zaszyfrowane w telefonie, 48 h, maks. 300 w akcji)
 *   GET  /ws?room=<64 hex>&since=<ms>   → WebSocket; po połączeniu serwer wysyła ramki z ostatnich 12 h nowsze niż „since”
 *   /auth/…                            → konta i logowanie (src/auth.js)
 *   /mapy/woj…                         → mapa BDOT10k na serwerze: stan i budowa województw (src/mapy.js)
 *   /guest/…                           → goście akcji przez kod QR (src/guests.js)
 *   /tiles/<warstwa>/<z>/<x>/<y>.jpg   → własne podkłady z R2 (src/tiles.js)
 *   /scr/…                             → ekrany sztabowe: parowanie kodem (src/screens.js); pokój ekranu: /ws?room=…&kind=s
 *   /saria/…                           → pośrednik do API SARIA (docs/saria-api.openapi.yaml); klucz SARIA zostaje tutaj
 *                                        (sekret SARIA_KEY), aplikacja dowódcy podaje token X-MeSAR-Token (sekret SARIA_PROXY_TOKEN)
 *
 * Wiadomości (JSON, tekst):
 *   klient → serwer:  {"t":"m","d":"<base64 szyfrogramu>"}          (do 2 kB)
 *   serwer → klient:  {"t":"m","d":"…","ts":<ms>}  |  {"t":"hello","n":<liczba połączonych>,"ts":<ms>}  |  {"t":"n","n":<liczba>}
 */
import { authRoute, Accounts } from './auth.js';
import { guestRoute, Guests } from './guests.js';
import { tilesRoute } from './tiles.js';
import { mapyRoute } from './mapy.js';
import { screenRoute, pairInDo } from './screens.js';
export { Accounts, Guests };

const ROOM_RE = /^[0-9a-f]{64}$/;
const KEEP_MS = 12 * 3600 * 1000;     // historia pokoju: 12 h
const KEEP_MAX = 2000;                // i najwyżej tyle ramek
const MAX_LEN = 2048;
const EXT_TOK_RE = /^[0-9a-f]{16}$/;    // kod trackera zewnętrznego
const EXT_KEEP_MS = 48 * 3600 * 1000, EXT_PER_ROOM = 40;
const PLUG_MAX = 8192;   // jedna paczka z wtyczki Pilot 2
const fin = (v, a, b) => (typeof v === 'number' && isFinite(v) && v >= a && v <= b ? Math.round(v * 1e6) / 1e6 : null);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[^\w .:+/-]/g, '').slice(0, n) : null);
/* tylko znane pola, liczby w rozsądnych granicach — reszta odrzucona */
function plugClean(j) {
  const o = { at: Date.now() }, tl = j.tel;
  if (tl && typeof tl === 'object') {
    o.tel = { lat: fin(tl.lat, -90, 90), lon: fin(tl.lon, -180, 180), alt: fin(tl.alt, -500, 9000), h: fin(tl.h, -500, 3000), agl: fin(tl.agl, -500, 3000), spd: fin(tl.spd, 0, 100), vs: fin(tl.vs, -50, 50), dir: fin(tl.dir, -360, 360),
      bat: fin(tl.bat, 0, 100), rcbat: fin(tl.rcbat, 0, 100), gp: fin(tl.gp, -120, 60), gy: fin(tl.gy, -360, 360), hfov: fin(tl.hfov, 1, 180), vfov: fin(tl.vfov, 1, 180), plat: fin(tl.plat, -90, 90), plon: fin(tl.plon, -180, 180),
      hlat: fin(tl.hlat, -90, 90), hlon: fin(tl.hlon, -180, 180), sat: fin(tl.sat, 0, 99), sig: fin(tl.sig, 0, 100), fly: tl.fly === true, cam: str(tl.cam, 8), model: str(tl.model, 30), sn: str(tl.sn, 40), v: str(tl.v, 20) };
  }
  const la = j.laser;
  if (la && typeof la === 'object' && fin(la.lat, -90, 90) != null && fin(la.lon, -180, 180) != null) o.laser = { lat: fin(la.lat, -90, 90), lon: fin(la.lon, -180, 180), alt: fin(la.alt, -500, 9000), dist: fin(la.dist, 0, 20000), at: fin(la.at, 0, 9e15) || o.at };
  if (Array.isArray(j.adsb)) o.adsb = j.adsb.slice(0, 20).map((a) => ({ icao: str(a.icao, 8), cs: str(a.cs, 10), lat: fin(a.lat, -90, 90), lon: fin(a.lon, -180, 180), alt: fin(a.alt, -500, 20000), hd: fin(a.hd, -360, 360), lvl: fin(a.lvl, 0, 4), dist: fin(a.dist, 0, 1e6), vt: fin(a.vt, -1, 1), ralt: fin(a.ralt, -20000, 20000) })).filter((a) => a.lat != null && a.lon != null);
  return o;
}
const PH_ID_RE = /^\d{1,5}:\d{1,5}$/;   // „numer ratownika:numer ramki” znaleziska
const PH_MAX = 420000;                  // zaszyfrowane pełne zdjęcie (ok. 180 kB JPEG → base64 + szyfr)
const PH_KEEP_MS = 48 * 3600 * 1000, PH_PER_ROOM = 300;
const RATE_PER_MIN = 240;             // na połączenie
const SCR_MAX = 60000;                // migawka ekranu sztabowego (base64)

const cors = { 'Access-Control-Allow-Origin': '*' };
const SARIA_CORS = { ...cors, 'Access-Control-Allow-Headers': 'X-MeSAR-Token, Content-Type, If-None-Match', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Expose-Headers': 'ETag, Retry-After' };
/* dozwolone ścieżki (tylko to, co w umowie v1) */
const SARIA_ROUTES = [
  ['GET', /^\/actions$/],
  ['GET', /^\/actions\/[\w.-]{1,64}\/plan$/],
  ['POST', /^\/actions\/[\w.-]{1,64}\/observations$/],
  ['POST', /^\/actions\/[\w.-]{1,64}\/tasks\/[\w.-]{1,64}\/status$/],
];
async function sariaProxy(req, env, url) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: SARIA_CORS });
  if (!env.SARIA_KEY || !env.SARIA_PROXY_TOKEN) return new Response(JSON.stringify({ error: 'not_configured', message: 'Pośrednik SARIA nie jest skonfigurowany (sekrety SARIA_KEY, SARIA_PROXY_TOKEN)' }), { status: 503, headers: { ...SARIA_CORS, 'content-type': 'application/json' } });
  const tok = req.headers.get('X-MeSAR-Token') || '';
  if (tok.length !== env.SARIA_PROXY_TOKEN.length || !timingSafe(tok, env.SARIA_PROXY_TOKEN)) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { ...SARIA_CORS, 'content-type': 'application/json' } });
  const path = url.pathname.slice('/saria'.length);
  if (!SARIA_ROUTES.some(([m, re]) => m === req.method && re.test(path))) return new Response(JSON.stringify({ error: 'not_allowed' }), { status: 404, headers: { ...SARIA_CORS, 'content-type': 'application/json' } });
  const base = (env.SARIA_URL || 'https://test.saria.one/api/mesar/v1').replace(/\/$/, '');
  const h = { Authorization: 'Bearer ' + env.SARIA_KEY, Accept: 'application/json' };
  if (req.headers.get('If-None-Match')) h['If-None-Match'] = req.headers.get('If-None-Match');
  let body;
  if (req.method === 'POST') { body = await req.text(); if (body.length > 8192) return new Response('{"error":"too_large"}', { status: 413, headers: SARIA_CORS }); h['Content-Type'] = 'application/json'; }
  const r = await fetch(base + path + url.search, { method: req.method, headers: h, body });
  const out = new Headers(SARIA_CORS);
  for (const k of ['content-type', 'etag', 'retry-after']) if (r.headers.get(k)) out.set(k, r.headers.get(k));
  return new Response(r.status === 304 || r.status === 204 ? null : await r.arrayBuffer(), { status: r.status, headers: out });
}
function timingSafe(a, b) { let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/health') return new Response('ok', { headers: cors });
    if (url.pathname.startsWith('/auth/')) return authRoute(req, env, url);
    if (url.pathname.startsWith('/guest/')) return guestRoute(req, env, url);
    if (url.pathname.startsWith('/tiles/')) return tilesRoute(req, env, url, ctx);
    if (url.pathname.startsWith('/saria/')) return sariaProxy(req, env, url);
    if (url.pathname.startsWith('/scr/')) return screenRoute(req, env, url);
    if (url.pathname.startsWith('/mapy/')) return mapyRoute(req, env, url);
    /* trackery zewnętrzne (od 5.12.2026): Traccar Client / OsmAnd (pojazdy, quady) i Garmin inReach (MapShare).
     * Urządzenie zna tylko swój kod (16 znaków hex); kod → pokój akcji trzyma osobny obiekt „tok:<kod>”.
     * Pozycje zapisywane jawnie w pokoju akcji (urządzenie nie zna klucza kanału), 48 h; nazwy trackerów tylko w aplikacji dowódcy. */
    if (url.pathname === '/osmand' || url.pathname.startsWith('/osmand/')) {
      const q = new URLSearchParams(url.search);
      if (req.method === 'POST') { const ct = req.headers.get('content-type') || ''; const b = await req.text(); if (ct.includes('json')) { try { const j = JSON.parse(b); const l = j.location || j; q.set('id', j.device_id || q.get('id') || ''); if (l.coords) { q.set('lat', l.coords.latitude); q.set('lon', l.coords.longitude); q.set('altitude', l.coords.altitude ?? ''); q.set('speed', l.coords.speed ?? ''); } if (l.battery) q.set('batt', Math.round((l.battery.level || 0) * 100)); if (l.timestamp) q.set('timestamp', l.timestamp); } catch { /* zły JSON */ } } else for (const [k, v] of new URLSearchParams(b)) q.set(k, v); }
      const t = (q.get('id') || q.get('deviceid') || url.pathname.split('/')[2] || '').toLowerCase();
      if (!EXT_TOK_RE.test(t)) return new Response('zły kod urządzenia', { status: 400 });
      const r = await env.ROOMS.get(env.ROOMS.idFromName('tok:' + t)).fetch(new Request('https://do/ext/ping?' + q.toString() + '&t=' + t, { method: 'POST' }));
      if (r.status === 404) return new Response('nieznany kod', { status: 404 });
      const room = await r.text();
      await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request('https://do/ext/pos?' + q.toString() + '&t=' + t, { method: 'POST' }));
      return new Response('OK');
    }
    /* wtyczka MeSAR do DJI Pilot 2 (aparatura DJI, od 12.12.2026): zna tylko kod parowania (16 znaków hex) z panelu BSP dowódcy — jak tracker.
     * GET /plug?t=<kod> → czy kod jest sparowany; POST /plug (JSON) → telemetria drona, punkt z dalmierza, samoloty ADS-B.
     * Dane leżą jawnie w pokoju akcji 48 h (bez nazw); klucz kanału grupy nie trafia do wtyczki. */
    if (url.pathname === '/plug') {
      const PH = { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' };
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
      let j = {};
      if (req.method === 'POST') { const b = await req.text(); if (b.length > PLUG_MAX) return new Response('{"error":"too_large"}', { status: 413, headers: PH }); try { j = JSON.parse(b); } catch { return new Response('{"error":"bad_json"}', { status: 400, headers: PH }); } }
      else if (req.method !== 'GET') return new Response('{"error":"method"}', { status: 405, headers: PH });
      const t = String(j.t || url.searchParams.get('t') || '').toLowerCase().replace(/[^0-9a-f]/g, '');
      if (!EXT_TOK_RE.test(t)) return new Response('{"error":"bad_code"}', { status: 400, headers: PH });
      const r = await env.ROOMS.get(env.ROOMS.idFromName('tok:' + t)).fetch(new Request('https://do/ext/ping', { method: 'POST' }));
      if (r.status === 404) return new Response('{"error":"unknown_code"}', { status: 404, headers: PH });
      const room = await r.text();
      if (req.method === 'GET') return new Response('{"ok":true}', { headers: PH });
      const res = await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request('https://do/ext/plug?t=' + t, { method: 'POST', body: JSON.stringify(plugClean(j)) }));
      return new Response(res.ok ? '{"ok":true}' : '{"error":"rejected"}', { status: res.ok ? 200 : res.status, headers: PH });
    }
    if (url.pathname === '/ext' || url.pathname === '/ext/reg' || url.pathname === '/ext/del') {
      const room = url.searchParams.get('room') || '';
      if (!ROOM_RE.test(room)) return new Response('zły pokój', { status: 400, headers: cors });
      const H = { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' };
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
      if (url.pathname === '/ext') { const r = await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request('https://do/ext/list')); return new Response(r.body, { status: r.status, headers: H }); }
      if (req.method !== 'POST') return new Response('metoda', { status: 405, headers: cors });
      let j; try { j = JSON.parse(await req.text()); } catch { return new Response('zły JSON', { status: 400, headers: cors }); }   // text/plain: bez zapytania wstępnego CORS
      const t = String(j.t || '').toLowerCase();
      if (!EXT_TOK_RE.test(t)) return new Response('zły kod', { status: 400, headers: cors });
      const kind = j.kind === 'inreach' ? 'inreach' : j.kind === 'dji' ? 'dji' : 'osmand', ms = String(j.ms || '').slice(0, 64), pw = String(j.pw || '').slice(0, 64);
      if (kind === 'inreach' && !/^[A-Za-z0-9_-]{2,64}$/.test(ms)) return new Response('zły identyfikator MapShare', { status: 400, headers: cors });
      const tok = env.ROOMS.get(env.ROOMS.idFromName('tok:' + t)), rm = env.ROOMS.get(env.ROOMS.idFromName(room));
      if (url.pathname === '/ext/del') { await tok.fetch(new Request('https://do/ext/tokdel', { method: 'POST' })); await rm.fetch(new Request('https://do/ext/del?t=' + t, { method: 'POST' })); return new Response('{"ok":true}', { headers: H }); }
      const own = await tok.fetch(new Request('https://do/ext/tokset', { method: 'POST', body: JSON.stringify({ room }) }));
      if (own.status === 409) return new Response('kod zajęty', { status: 409, headers: cors });
      await rm.fetch(new Request('https://do/ext/add', { method: 'POST', body: JSON.stringify({ t, kind, ms, pw }) }));
      return new Response('{"ok":true}', { headers: H });
    }
    if (url.pathname === '/ph') {   // pełne zdjęcia znalezisk: zaszyfrowane w telefonie kluczem kanału, przechowywane w pokoju akcji 48 h
      const room = url.searchParams.get('room') || '';
      if (!ROOM_RE.test(room) || !PH_ID_RE.test(url.searchParams.get('id') || '')) return new Response('zły identyfikator', { status: 400, headers: cors });
      if (req.method !== 'GET' && req.method !== 'POST') return new Response('metoda', { status: 405, headers: cors });
      const r = await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
      return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'text/plain', 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/ws') {
      const room = url.searchParams.get('room') || '';
      if (!ROOM_RE.test(room)) return new Response('zły identyfikator pokoju', { status: 400, headers: cors });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('oczekiwano WebSocket', { status: 426, headers: cors });
      const id = env.ROOMS.idFromName((url.searchParams.get('kind') === 's' ? 's:' : '') + room); // ekran: osobny pokój
      return env.ROOMS.get(id).fetch(req);
    }
    return new Response('MeSAR — łącze internetowe dla aplikacji MeSAR. Serwer przekazuje zaszyfrowane ramki akcji.', { headers: { 'content-type': 'text/plain; charset=utf-8', ...cors } });
  },
};

export class Room {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS f (ts INTEGER PRIMARY KEY, d TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ph (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, d TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ext (t TEXT PRIMARY KEY, kind TEXT, ms TEXT, pw TEXT, lat REAL, lon REAL, alt REAL, spd REAL, batt INTEGER, at INTEGER, ts INTEGER, polled INTEGER)');
    try { this.sql.exec('ALTER TABLE ext ADD COLUMN j TEXT'); } catch { /* kolumna już jest */ }
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/pair/')) return pairInDo(this.sql, req, url);
    if (url.pathname === '/ph') return this.photo(req, url);
    if (url.pathname.startsWith('/ext/')) return this.ext(req, url);
    const scr = url.searchParams.get('kind') === 's';
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0, Date.now() - KEEP_MS);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ win: Math.floor(Date.now() / 60000), n: 0, s: scr });
    const n = this.state.getWebSockets().length;
    server.send(JSON.stringify({ t: 'hello', n, ts: Date.now() }));
    if (scr) { for (const r of this.sql.exec('SELECT ts, d FROM f WHERE ts > ? ORDER BY ts DESC LIMIT 1', Date.now() - KEEP_MS)) server.send(JSON.stringify({ t: 'm', d: r.d, ts: r.ts })); }
    else for (const r of this.sql.exec('SELECT ts, d FROM f WHERE ts > ? ORDER BY ts LIMIT ?', since, KEEP_MAX)) server.send(JSON.stringify({ t: 'm', d: r.d, ts: r.ts }));
    this.broadcast(JSON.stringify({ t: 'n', n }), server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_LEN + 64) return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (m.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    const a = ws.deserializeAttachment() || { win: 0, n: 0 }, win = Math.floor(Date.now() / 60000);
    if (m.t !== 'm' || typeof m.d !== 'string' || m.d.length > (a.s ? SCR_MAX : MAX_LEN) || !/^[A-Za-z0-9+/=]+$/.test(m.d)) return;
    // limit na połączenie
    if (a.win !== win) { a.win = win; a.n = 0; }
    if (++a.n > RATE_PER_MIN) return;
    ws.serializeAttachment(a);
    if (a.s) return this.screenWrite(ws, m);
    let ts = Date.now();
    const last = this.sql.exec('SELECT MAX(ts) AS m FROM f').one().m;
    if (last != null && ts <= last) ts = last + 1;   // unikalny znacznik czasu = klucz
    this.sql.exec('INSERT INTO f (ts, d) VALUES (?, ?)', ts, m.d);
    this.sql.exec('DELETE FROM f WHERE ts < ?', Date.now() - KEEP_MS);
    this.broadcast(JSON.stringify({ t: 'm', d: m.d, ts }), ws);
    ws.send(JSON.stringify({ t: 'ok', ts }));
  }

  /* pokój ekranu: zapis tylko z tokenem dowódcy (pierwszy zapis go ustala), trzymamy jedną — ostatnią — migawkę */
  async screenWrite(ws, m) {
    if (typeof m.w !== 'string' || !/^[0-9a-f]{32}$/.test(m.w)) { ws.send('{"t":"err","e":"read_only"}'); return; }
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mesar-scr-w:' + m.w)))].map((x) => x.toString(16).padStart(2, '0')).join('');
    const own = this.sql.exec("SELECT v FROM meta WHERE k = 'w'").toArray()[0];
    if (own && own.v !== h) { ws.send('{"t":"err","e":"read_only"}'); return; }
    if (!own) this.sql.exec("INSERT INTO meta (k, v) VALUES ('w', ?)", h);
    const ts = Date.now();
    this.sql.exec('DELETE FROM f');
    this.sql.exec('INSERT INTO f (ts, d) VALUES (?, ?)', ts, m.d);
    this.broadcast(JSON.stringify({ t: 'm', d: m.d, ts }), ws);
    ws.send(JSON.stringify({ t: 'ok', ts, n: this.state.getWebSockets().length - 1 }));
  }

  async photo(req, url) {
    const id = url.searchParams.get('id');
    this.sql.exec('DELETE FROM ph WHERE ts < ?', Date.now() - PH_KEEP_MS);
    if (req.method === 'GET') {
      const r = this.sql.exec('SELECT d FROM ph WHERE id = ?', id).toArray()[0];
      return r ? new Response(r.d) : new Response('brak', { status: 404 });
    }
    const d = await req.text();
    if (d.length > PH_MAX) return new Response('za duże', { status: 413 });
    if (!/^[A-Za-z0-9+/=]+$/.test(d)) return new Response('zły format', { status: 400 });
    if (this.sql.exec('SELECT COUNT(*) AS n FROM ph').one().n >= PH_PER_ROOM) return new Response('limit zdjęć w akcji', { status: 429 });
    this.sql.exec('INSERT OR REPLACE INTO ph (id, ts, d) VALUES (?, ?, ?)', id, Date.now(), d);
    return new Response('ok');
  }

  /* trackery zewnętrzne: obiekt „tok:<kod>” trzyma pokój, obiekt pokoju — urządzenia i ostatnie pozycje */
  async ext(req, url) {
    const p = url.pathname, q = url.searchParams, now = Date.now();
    if (p === '/ext/tokset') { const { room } = await req.json(); const cur = await this.state.storage.get('room'); if (cur && cur !== room) return new Response('zajęty', { status: 409 }); await this.state.storage.put('room', room); return new Response('ok'); }
    if (p === '/ext/tokdel') { await this.state.storage.delete('room'); return new Response('ok'); }
    if (p === '/ext/ping') { const room = await this.state.storage.get('room'); return room ? new Response(room) : new Response('brak', { status: 404 }); }
    if (p === '/ext/add') {
      const j = await req.json();
      if (this.sql.exec('SELECT COUNT(*) AS n FROM ext').one().n >= EXT_PER_ROOM && !this.sql.exec('SELECT t FROM ext WHERE t = ?', j.t).toArray().length) return new Response('limit', { status: 429 });
      this.sql.exec('INSERT INTO ext (t, kind, ms, pw, ts) VALUES (?, ?, ?, ?, ?) ON CONFLICT(t) DO UPDATE SET kind = excluded.kind, ms = excluded.ms, pw = excluded.pw', j.t, j.kind, j.ms, j.pw, now);
      return new Response('ok');
    }
    if (p === '/ext/del') { this.sql.exec('DELETE FROM ext WHERE t = ?', q.get('t')); return new Response('ok'); }
    if (p === '/ext/pos') {
      const lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'));
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return new Response('zła pozycja', { status: 400 });
      const ts = q.get('timestamp') || '';   // Traccar: sekundy (albo ms) od 1970; inne klienty: data ISO
      let at = /^\d+(\.\d+)?$/.test(ts) ? +ts : Date.parse(ts); at = !isFinite(at) ? now : at < 1e11 ? at * 1000 : at;
      const num = (k) => { const v = parseFloat(q.get(k)); return isFinite(v) ? v : null; };
      this.sql.exec('UPDATE ext SET lat = ?, lon = ?, alt = ?, spd = ?, batt = ?, at = ?, ts = ? WHERE t = ?', lat, lon, num('altitude'), num('speed'), num('batt'), Math.min(at, now), now, q.get('t'));
      return new Response('ok');
    }
    if (p === '/ext/plug') {   // paczka z wtyczki Pilot 2: pozycja drona do kolumn (jak tracker) + całość w j
      if (!this.sql.exec("SELECT t FROM ext WHERE t = ? AND kind = 'dji'", q.get('t')).toArray().length) return new Response('nie aparatura', { status: 404 });
      const j = await req.json(), tl = j.tel || {};
      if (tl.lat != null && tl.lon != null) this.sql.exec('UPDATE ext SET lat = ?, lon = ?, alt = ?, spd = ?, batt = ?, at = ?, ts = ?, j = ? WHERE t = ?', tl.lat, tl.lon, tl.alt, tl.spd, tl.bat, now, now, JSON.stringify(j), q.get('t'));
      else this.sql.exec('UPDATE ext SET ts = ?, j = ? WHERE t = ?', now, JSON.stringify(j), q.get('t'));
      return new Response('ok');
    }
    if (p === '/ext/list') {
      const rows = this.sql.exec('SELECT * FROM ext').toArray();
      await Promise.all(rows.filter((r) => r.kind === 'inreach' && now - (r.polled || 0) > 60000).map((r) => this.pollInreach(r, now)));
      const out = this.sql.exec('SELECT t, kind, lat, lon, alt, spd, batt, at, ts, j FROM ext').toArray().map((r) => {
        const x = r.at && now - r.at > EXT_KEEP_MS ? { t: r.t, kind: r.kind } : { t: r.t, kind: r.kind, lat: r.lat, lon: r.lon, alt: r.alt, spd: r.spd, batt: r.batt, at: r.at };
        if (r.kind === 'dji' && r.j && now - (r.ts || 0) < EXT_KEEP_MS) { try { x.j = JSON.parse(r.j); } catch { /* uszkodzone */ } }
        return x;
      });
      return new Response(JSON.stringify(out));
    }
    return new Response('brak', { status: 404 });
  }
  async pollInreach(r, now) {
    this.sql.exec('UPDATE ext SET polled = ? WHERE t = ?', now, r.t);
    try {
      const h = r.pw ? { authorization: 'Basic ' + btoa(':' + r.pw) } : {};
      const res = await fetch(`https://share.garmin.com/Feed/Share/${encodeURIComponent(r.ms)}`, { headers: h, cf: { cacheTtl: 30 } });
      if (!res.ok) return;
      const k = parseInreachKml(await res.text()); if (!k) return;
      this.sql.exec('UPDATE ext SET lat = ?, lon = ?, alt = ?, spd = ?, at = ?, ts = ? WHERE t = ?', k.lat, k.lon, k.alt, k.spd, Math.min(k.at, now), now, r.t);
    } catch { /* Garmin niedostępny — spróbujemy za minutę */ }
  }

  webSocketClose(ws) { this.afterLeave(ws); }
  webSocketError(ws) { this.afterLeave(ws); }
  afterLeave(ws) { try { ws.close(); } catch { /* już zamknięte */ } this.broadcast(JSON.stringify({ t: 'n', n: this.state.getWebSockets().length - 1 }), ws); }

  broadcast(text, except) {
    for (const w of this.state.getWebSockets()) if (w !== except) { try { w.send(text); } catch { /* rozłączony */ } }
  }
}

