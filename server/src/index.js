/* MeSAR — łącze internetowe (Cloudflare Worker + Durable Object).
 *
 * Serwer jest tylko przekaźnikiem: każda akcja ma „pokój” (Durable Object), do którego łączą się aplikacje przez WebSocket.
 * Ramki SAR są szyfrowane w telefonie kluczem kanału akcji (AES-GCM), więc serwer nie widzi pozycji ani treści.
 * Nazwa pokoju = SHA-256 z klucza kanału (nie da się z niej odtworzyć klucza).
 *
 *   GET  /            → informacja
 *   GET  /health      → „ok”
 *   GET  /ws?room=<64 hex>&since=<ms>   → WebSocket; po połączeniu serwer wysyła ramki z ostatnich 12 h nowsze niż „since”
 *
 * Wiadomości (JSON, tekst):
 *   klient → serwer:  {"t":"m","d":"<base64 szyfrogramu>"}          (do 2 kB)
 *   serwer → klient:  {"t":"m","d":"…","ts":<ms>}  |  {"t":"hello","n":<liczba połączonych>,"ts":<ms>}  |  {"t":"n","n":<liczba>}
 */
const ROOM_RE = /^[0-9a-f]{64}$/;
const KEEP_MS = 12 * 3600 * 1000;     // historia pokoju: 12 h
const KEEP_MAX = 2000;                // i najwyżej tyle ramek
const MAX_LEN = 2048;
const RATE_PER_MIN = 240;             // na połączenie

const cors = { 'Access-Control-Allow-Origin': '*' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/health') return new Response('ok', { headers: cors });
    if (url.pathname === '/ws') {
      const room = url.searchParams.get('room') || '';
      if (!ROOM_RE.test(room)) return new Response('zły identyfikator pokoju', { status: 400, headers: cors });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('oczekiwano WebSocket', { status: 426, headers: cors });
      const id = env.ROOMS.idFromName(room);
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
  }

  async fetch(req) {
    const url = new URL(req.url);
    const since = Math.max(0, Number(url.searchParams.get('since')) || 0, Date.now() - KEEP_MS);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ win: Math.floor(Date.now() / 60000), n: 0 });
    const n = this.state.getWebSockets().length;
    server.send(JSON.stringify({ t: 'hello', n, ts: Date.now() }));
    for (const r of this.sql.exec('SELECT ts, d FROM f WHERE ts > ? ORDER BY ts LIMIT ?', since, KEEP_MAX)) server.send(JSON.stringify({ t: 'm', d: r.d, ts: r.ts }));
    this.broadcast(JSON.stringify({ t: 'n', n }), server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_LEN + 64) return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (m.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    if (m.t !== 'm' || typeof m.d !== 'string' || m.d.length > MAX_LEN || !/^[A-Za-z0-9+/=]+$/.test(m.d)) return;
    // limit na połączenie
    const a = ws.deserializeAttachment() || { win: 0, n: 0 }, win = Math.floor(Date.now() / 60000);
    if (a.win !== win) { a.win = win; a.n = 0; }
    if (++a.n > RATE_PER_MIN) return;
    ws.serializeAttachment(a);
    let ts = Date.now();
    const last = this.sql.exec('SELECT MAX(ts) AS m FROM f').one().m;
    if (last != null && ts <= last) ts = last + 1;   // unikalny znacznik czasu = klucz
    this.sql.exec('INSERT INTO f (ts, d) VALUES (?, ?)', ts, m.d);
    this.sql.exec('DELETE FROM f WHERE ts < ?', Date.now() - KEEP_MS);
    this.broadcast(JSON.stringify({ t: 'm', d: m.d, ts }), ws);
    ws.send(JSON.stringify({ t: 'ok', ts }));
  }

  webSocketClose(ws) { this.afterLeave(ws); }
  webSocketError(ws) { this.afterLeave(ws); }
  afterLeave(ws) { try { ws.close(); } catch { /* już zamknięte */ } this.broadcast(JSON.stringify({ t: 'n', n: this.state.getWebSockets().length - 1 }), ws); }

  broadcast(text, except) {
    for (const w of this.state.getWebSockets()) if (w !== except) { try { w.send(text); } catch { /* rozłączony */ } }
  }
}
