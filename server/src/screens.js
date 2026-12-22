/* MeSAR — ekrany sztabowe (telewizory w wozie, laptopy, link dla innych służb).
 *
 * Ekran tylko ogląda. Aplikacja dowódcy co kilka sekund wysyła „migawkę” akcji bez danych osobowych (zespoły, sektory, alarmy,
 * tropy bez treści, łączność) zaszyfrowaną kluczem linku ekranu (AES-GCM, klucz jest tylko we fragmencie adresu #k=…,
 * serwer go nie zna). Pokój ekranu trzyma wyłącznie ostatnią migawkę (12 h). Pisać może tylko dowódca — pierwszy zapis
 * ustawia skrót jego tokenu zapisu, kolejne zapisy z innym tokenem są odrzucane. Ekrany i inne służby nie znają klucza kanału grupy.
 *
 *   GET  /ws?room=<64 hex>&kind=s        → WebSocket pokoju ekranu (index.js → Room z rodzajem „s”)
 *   POST /scr/pair {pub}                 → {code, exp}           ekran prosi o kod parowania (klucz publiczny ECDH P-256)
 *   GET  /scr/pair/<kod>                 → {pub} | {box, epub}   dowódca czyta klucz ekranu; ekran czeka na zaszyfrowany link
 *   POST /scr/pair/<kod> {box, epub}     (dowódca, sesja konta)  → 204   link zaszyfrowany dla tego ekranu
 * Kod: 6 cyfr, ważny 10 min, jednorazowy. Treść linku szyfruje aplikacja dowódcy kluczem ECDH — serwer jej nie odczyta. */
import { corsHeaders } from './auth.js';

const PAIR_RE = /^\d{6}$/;
const PAIR_MS = 10 * 60 * 1000;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
function cors(req) {
  const o = req.headers.get('Origin') || '';
  return { 'Access-Control-Allow-Origin': o || '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' };
}

export async function screenRoute(req, env, url) {
  const own = corsHeaders(req, env), ch = own['Access-Control-Allow-Origin'] ? own : cors(req);   // ciasteczko sesji tylko z naszych stron (22.12.2026)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  const parts = url.pathname.split('/').filter(Boolean); // ['scr', 'pair', kod?]
  if (parts[1] !== 'pair') return json({ error: 'not_found' }, 404, ch);
  const code = parts[2] || '';
  if (code && !PAIR_RE.test(code)) return json({ error: 'bad_code', message: 'Kod ma 6 cyfr.' }, 400, ch);
  if (code && req.method === 'POST') {
    const acc = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('main'));
    const h = new Headers(); for (const k of req.headers.get('Origin') && ch !== own ? ['Authorization'] : ['Cookie', 'Authorization']) if (req.headers.get(k)) h.set(k, req.headers.get(k));
    const r = await acc.fetch(new Request('https://x/auth/check?role=dowodca', { headers: h }));
    if (r.status !== 204) return json({ error: 'unauthorized', message: 'Ekran paruje zalogowany dowódca.' }, r.status === 403 ? 403 : 401, ch);
  }
  if (!code && req.method !== 'POST') return json({ error: 'method' }, 405, ch);
  const stub = env.ROOMS.get(env.ROOMS.idFromName('pair'));
  const r = await stub.fetch(new Request('https://x/pair/' + code, { method: req.method, headers: { 'content-type': 'application/json' }, body: req.method === 'POST' ? await req.text() : undefined }));
  const out = new Headers(r.headers); for (const [k, v] of Object.entries(ch)) out.set(k, v);
  return new Response(r.body, { status: r.status, headers: out });
}

/* obsługa parowania w Durable Object „pair” (klasa Room, osobna instancja) */
export async function pairInDo(sql, req, url) {
  sql.exec('CREATE TABLE IF NOT EXISTS pair (code TEXT PRIMARY KEY, pub TEXT NOT NULL, box TEXT, epub TEXT, exp INTEGER NOT NULL)');
  sql.exec('DELETE FROM pair WHERE exp < ?', Date.now());
  const code = url.pathname.split('/')[2] || '';
  let body = {};
  if (req.method === 'POST') { const t = await req.text(); if (t.length > 4096) return json({ error: 'too_large' }, 413); try { body = JSON.parse(t || '{}'); } catch { return json({ error: 'bad_json' }, 400); } }
  const b64ok = (s, n) => typeof s === 'string' && s.length > 10 && s.length <= n && /^[A-Za-z0-9+/=_-]+$/.test(s);
  if (!code) { // ekran prosi o kod
    if (!b64ok(body.pub, 200)) return json({ error: 'bad_pub' }, 400);
    if (sql.exec('SELECT COUNT(*) AS n FROM pair').one().n > 500) return json({ error: 'busy', message: 'Za dużo parowań naraz, spróbuj za chwilę.' }, 429);
    let c; for (let i = 0; i < 20; i++) { c = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)); if (!sql.exec('SELECT 1 FROM pair WHERE code = ?', c).toArray().length) break; }
    const exp = Date.now() + PAIR_MS;
    sql.exec('INSERT OR REPLACE INTO pair (code, pub, exp) VALUES (?, ?, ?)', c, body.pub, exp);
    return json({ code: c, exp });
  }
  const row = sql.exec('SELECT pub, box, epub, exp FROM pair WHERE code = ?', code).toArray()[0];
  if (!row) return json({ error: 'no_code', message: 'Nie ma takiego kodu albo minęło 10 minut.' }, 404);
  if (req.method === 'GET') {
    if (row.box) { sql.exec('DELETE FROM pair WHERE code = ?', code); return json({ box: row.box, epub: row.epub }); } // jednorazowo
    return json({ pub: row.pub, exp: row.exp });
  }
  if (row.box) return json({ error: 'used', message: 'Ten kod został już użyty.' }, 409);
  if (!b64ok(body.box, 2000) || !b64ok(body.epub, 200)) return json({ error: 'bad_box' }, 400);
  sql.exec('UPDATE pair SET box = ?, epub = ? WHERE code = ?', body.box, body.epub, code);
  return new Response(null, { status: 204 });
}
