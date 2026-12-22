/* MeSAR — goście akcji (osoby z zewnątrz, bez konta i bez aplikacji; przeglądarka na https://<domena>/g/?k=<kod>).
 *
 * Dowódca (zalogowany, rola dowódca/admin) zakłada dostęp gości dla akcji i dostaje kod (QR). Gość podaje imię, telefon i jednostkę,
 * czeka na zatwierdzenie, potem dostaje zespół, sektor (wielokąt), zadanie i punkty akcji, wysyła swoją pozycję, meldunki, znaleziska
 * (ze zdjęciem) i SOS. Goście NIE dostają klucza kanału grupy — wszystko idzie przez ten serwer (osobny Durable Object na akcję).
 * Dostęp wygasa przy „Zakończ” albo po 24 h; wtedy dane gości (imiona, telefony, pozycje, zdjęcia) są kasowane.
 *
 *   dowódca:  POST /guest/new {name}                      → {code, url, expires}
 *             GET  /guest/<kod>/state?since=<id>          → {guests:[…], events:[…], last}
 *             POST /guest/<kod>/decide {gid, ok, team, sector:{name, points}, task, points}
 *             POST /guest/<kod>/points {points:[…], sectors:[{name, points}]} → punkty akcji i obrysy wszystkich sektorów dla gości
 *             POST /guest/<kod>/say {gid, text}            → wiadomość do gościa; gid = 0: komunikat do wszystkich (19.12.2026)
 *             POST /guest/<kod>/sosack {gid}               → dowódca potwierdza odbiór SOS (gość to widzi)
 *             GET  /guest/<kod>/photo/<eid>                → zdjęcie znaleziska (image/jpeg)
 *             POST /guest/<kod>/end                        → koniec dostępu, kasowanie danych
 *             POST /guest/<kod>/loc {name}                 → lokalizator osoby zaginionej: {lid, url} (link do wysłania SMS-em)
 *             POST /guest/<kod>/loc/<lid>/say {text} · POST /guest/<kod>/loc/<lid>/stop
 *             POST /guest/<kod>/loc {name, tel?}  — tel: numer sztabu do SMS awaryjnego z pozycją (strona osoby, gdy brak internetu)
 *   zaginiony: GET  /guest/<kod>/lp/<token>                → {name, msgs, stopped, tel}   (bez konta; sam link jest uprawnieniem)
 *             POST /guest/<kod>/lp/<token> {lat, lon, acc, batt, state, text}
 *   gość:     GET  /guest/<kod>/info                       → {name, open}
 *             POST /guest/<kod>/join {name, phone, unit}   → {gid, token}
 *             GET  /guest/<kod>/me          (Bearer)       → stan gościa: status, zespół, sektor, zadanie, punkty
 *             POST /guest/<kod>/pos {lat, lon, acc} (Bearer)
 *             POST /guest/<kod>/event {kind, text, lat, lon, photo} (Bearer) — kind: sos | sos_end | meldunek | znalezisko | ack (text = id komunikatu) | koniec
 *             GET  /guest/<kod>/me zwraca też: others (inne sektory: nazwa + obrys), msgs (rozmowa z dowódcą i komunikaty), sos, sosAck
 */
import { corsHeaders } from './auth.js';

const CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
const HOURS = 24;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(8));
  return [...b].map((x) => A[x % A.length]).join('');
}
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

/* CORS: strona gościa (dowolny telefon — przeglądarka) i aplikacja dowódcy */
function cors(req) {
  const o = req.headers.get('Origin') || '';
  return { 'Access-Control-Allow-Origin': o || '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' };
}

export async function guestRoute(req, env, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['guest', kod|'new', …]
  const isCmdPath = parts[1] === 'new' || ['state', 'decide', 'points', 'photo', 'end', 'loc', 'say', 'sosack'].includes(parts[2]);
  const own = corsHeaders(req, env), ch = isCmdPath && own['Access-Control-Allow-Origin'] ? own : cors(req);   // ciasteczko sesji dowódcy działa tylko z naszych stron (22.12.2026); inne adresy (serwer bazy po IP) — tylko token w nagłówku
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  let cmd = null;
  if (isCmdPath) {
    // dowódca: sesja konta (ciasteczko albo Bearer) sprawdzana przez Accounts
    const acc = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('main'));
    const h = new Headers(); for (const k of req.headers.get('Origin') && ch !== own ? ['Authorization'] : ['Cookie', 'Authorization']) if (req.headers.get(k)) h.set(k, req.headers.get(k));
    const r = await acc.fetch(new Request('https://x/auth/check?role=dowodca', { headers: h }));
    if (r.status !== 204) return json({ error: r.status === 403 ? 'forbidden' : 'unauthorized', message: 'Dostęp gości prowadzi zalogowany dowódca.' }, r.status === 403 ? 403 : 401, ch);
    cmd = r.headers.get('x-role') || 'dowodca';
  }
  let code;
  if (parts[1] === 'new') {
    if (req.method !== 'POST') return json({ error: 'method' }, 405, ch);
    code = newCode();
  } else {
    code = parts[1] || '';
    if (!CODE_RE.test(code)) return json({ error: 'bad_code', message: 'Nieprawidłowy kod akcji.' }, 400, ch);
  }
  const stub = env.GUESTS.get(env.GUESTS.idFromName(code));
  const h = new Headers(req.headers);
  h.set('x-code', code); h.set('x-cmd', cmd ? '1' : ''); h.set('x-domain', env.DOMAIN || 'mesar.pl');
  const r = await stub.fetch(new Request(url.toString(), { method: req.method, headers: h, body: req.method === 'GET' ? undefined : await req.arrayBuffer() }));
  const out = new Headers(r.headers); for (const [k, v] of Object.entries(ch)) out.set(k, v);
  return new Response(r.body, { status: r.status, headers: out });
}

export class Guests {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS g (gid INTEGER PRIMARY KEY AUTOINCREMENT, th TEXT UNIQUE, name TEXT, phone TEXT, unit TEXT, status TEXT,
      team TEXT, sector TEXT, task TEXT, lat REAL, lon REAL, acc REAL, pos_at INTEGER, joined INTEGER, sos INTEGER DEFAULT 0)`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS loc (lid INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT UNIQUE, name TEXT, created INTEGER, opened INTEGER, lat REAL, lon REAL, acc REAL, batt INTEGER, pos_at INTEGER, state TEXT, stopped INTEGER DEFAULT 0)');
    try { this.sql.exec('ALTER TABLE loc ADD COLUMN tel TEXT'); } catch { /* kolumna już jest */ }   // numer sztabu do SMS awaryjnego (14.12.2026)
    this.sql.exec('CREATE TABLE IF NOT EXISTS lmsg (id INTEGER PRIMARY KEY AUTOINCREMENT, lid INTEGER, ts INTEGER, dir TEXT, text TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS gmsg (id INTEGER PRIMARY KEY AUTOINCREMENT, gid INTEGER, ts INTEGER, text TEXT)');   // dowódca → gość (gid = 0: do wszystkich)
    try { this.sql.exec('ALTER TABLE g ADD COLUMN sos_ack INTEGER DEFAULT 0'); } catch { /* kolumna już jest */ }
    this.sql.exec('CREATE TABLE IF NOT EXISTS ev (id INTEGER PRIMARY KEY AUTOINCREMENT, gid INTEGER, ts INTEGER, kind TEXT, text TEXT, lat REAL, lon REAL, photo TEXT)');
  }
  meta(k) { const r = [...this.sql.exec('SELECT v FROM meta WHERE k = ?', k)][0]; return r ? JSON.parse(r.v) : null; }
  setMeta(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, JSON.stringify(v)); }
  open() { const m = this.meta('action'); return m && !m.ended && m.expires > Date.now() ? m : null; }
  async alarm() { await this.wipe(); }
  async wipe() { this.sql.exec('DELETE FROM g'); this.sql.exec('DELETE FROM ev'); this.sql.exec('DELETE FROM loc'); this.sql.exec('DELETE FROM lmsg'); this.sql.exec('DELETE FROM gmsg'); this.setMeta('sectors', []); const m = this.meta('action'); if (m) this.setMeta('action', { ...m, ended: true }); this.setMeta('points', []); }
  async guest(req) {
    const a = req.headers.get('Authorization') || ''; const t = a.startsWith('Bearer ') ? a.slice(7).trim() : '';
    if (!/^[0-9a-f]{48}$/.test(t)) return null;
    return [...this.sql.exec('SELECT * FROM g WHERE th = ?', await sha(t))][0] || null;
  }
  pubL(l, domain, code) { return { lid: l.lid, name: l.name, url: `https://${domain}/l/?k=${code}&t=${l.token}`, created: l.created, opened: l.opened || 0, lat: l.lat, lon: l.lon, acc: l.acc, batt: l.batt, posAt: l.pos_at || 0, state: l.state || '', stopped: !!l.stopped, tel: l.tel || '',
    msgs: [...this.sql.exec('SELECT ts, dir, text FROM lmsg WHERE lid = ? ORDER BY id DESC LIMIT 20', l.lid)].reverse() }; }
  pubG(g) { return { gid: g.gid, name: g.name, phone: g.phone, unit: g.unit, status: g.status, team: g.team || '', sector: g.sector ? JSON.parse(g.sector) : null, task: g.task || '', lat: g.lat, lon: g.lon, acc: g.acc, posAt: g.pos_at, joined: g.joined, sos: !!g.sos, sosAck: g.sos_ack || 0 }; }

  async fetch(req) {
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    const code = req.headers.get('x-code'), isCmd = req.headers.get('x-cmd') === '1', domain = req.headers.get('x-domain');
    const op = parts[1] === 'new' ? 'new' : parts[2] || '';
    let body = {};
    if (req.method === 'POST') { const t = await req.text(); if (t.length > 600000) return json({ error: 'too_large' }, 413); try { body = JSON.parse(t || '{}'); } catch { return json({ error: 'bad_json' }, 400); } }

    if (op === 'new' && isCmd) {
      const expires = Date.now() + HOURS * 3600e3;
      this.setMeta('action', { code, name: txt(body.name, 60) || 'Akcja', created: Date.now(), expires, ended: false });
      this.setMeta('points', []);
      await this.state.storage.setAlarm(expires);
      return json({ code, url: `https://${domain}/g/?k=${code}`, expires });
    }
    const act = this.meta('action');
    if (!act) return json({ error: 'not_found', message: 'Nie ma takiej akcji.' }, 404);

    /* ---------- dowódca ---------- */
    if (isCmd) {
      if (op === 'state') {
        const since = Number(url.searchParams.get('since')) || 0;
        const guests = [...this.sql.exec('SELECT * FROM g ORDER BY gid')].map((g) => this.pubG(g));
        const events = [...this.sql.exec('SELECT id, gid, ts, kind, text, lat, lon, photo IS NOT NULL AS hasPhoto FROM ev WHERE id > ? ORDER BY id LIMIT 200', since)].map((e) => ({ ...e, hasPhoto: !!e.hasPhoto }));
        const locators = [...this.sql.exec('SELECT * FROM loc ORDER BY lid')].map((l) => this.pubL(l, domain, code));
        return json({ action: act, open: !!this.open(), guests, events, locators, last: events.length ? events[events.length - 1].id : since });
      }
      if (op === 'decide' && req.method === 'POST') {
        const g = [...this.sql.exec('SELECT * FROM g WHERE gid = ?', Number(body.gid))][0];
        if (!g) return json({ error: 'not_found' }, 404);
        const status = body.ok === false ? (g.status === 'pending' ? 'rejected' : 'revoked') : 'approved';
        const sector = body.sector && Array.isArray(body.sector.points) ? JSON.stringify({ name: txt(body.sector.name, 20), points: body.sector.points.slice(0, 40).map((p) => ({ lat: num(p.lat, -90, 90), lon: num(p.lon, -180, 180) })).filter((p) => p.lat != null && p.lon != null) }) : body.sector === null ? null : g.sector;
        this.sql.exec('UPDATE g SET status = ?, team = ?, sector = ?, task = ? WHERE gid = ?', status, body.team != null ? txt(body.team, 30) : g.team, sector, body.task != null ? txt(body.task, 200) : g.task, g.gid);
        return json({ guest: this.pubG([...this.sql.exec('SELECT * FROM g WHERE gid = ?', g.gid)][0]) });
      }
      if (op === 'loc' && req.method === 'POST') {
        if (!parts[3]) {
          if ([...this.sql.exec('SELECT COUNT(*) AS n FROM loc')][0].n >= 20) return json({ error: 'full', message: 'Za dużo lokalizatorów w tej akcji.' }, 409);
          const token = rnd(16);
          const tel = txt(body.tel, 20).replace(/[^\d+]/g, '');
          this.sql.exec('INSERT INTO loc (token, name, created, tel) VALUES (?, ?, ?, ?)', token, txt(body.name, 30) || 'Osoba', Date.now(), tel.replace(/\D/g, '').length >= 9 ? tel : null);
          const l = [...this.sql.exec('SELECT * FROM loc WHERE token = ?', token)][0];
          return json({ locator: this.pubL(l, domain, code) });
        }
        const l = [...this.sql.exec('SELECT * FROM loc WHERE lid = ?', Number(parts[3]))][0];
        if (!l) return json({ error: 'not_found' }, 404);
        if (parts[4] === 'say') { const t = txt(body.text, 160); if (!t) return json({ error: 'text' }, 400); this.sql.exec("INSERT INTO lmsg (lid, ts, dir, text) VALUES (?, ?, 'cmd', ?)", l.lid, Date.now(), t); }
        else if (parts[4] === 'stop') this.sql.exec('UPDATE loc SET stopped = 1 WHERE lid = ?', l.lid);
        else return json({ error: 'not_found' }, 404);
        return json({ locator: this.pubL([...this.sql.exec('SELECT * FROM loc WHERE lid = ?', l.lid)][0], domain, code) });
      }
      if (op === 'points' && req.method === 'POST') {
        const pts = (Array.isArray(body.points) ? body.points : []).slice(0, 60).map((p) => ({ name: txt(p.name, 30), kind: txt(p.kind, 30), lat: num(p.lat, -90, 90), lon: num(p.lon, -180, 180), radius: num(p.radius, 0, 50000) || 0 })).filter((p) => p.lat != null && p.lon != null);
        this.setMeta('points', pts);
        if (Array.isArray(body.sectors)) this.setMeta('sectors', body.sectors.slice(0, 60).map((x) => ({ name: txt(x.name, 20), points: (Array.isArray(x.points) ? x.points : []).slice(0, 40).map((p) => ({ lat: num(p.lat, -90, 90), lon: num(p.lon, -180, 180) })).filter((p) => p.lat != null && p.lon != null) })).filter((x) => x.name && x.points.length > 2));
        return json({ ok: true, n: pts.length });
      }
      if (op === 'say' && req.method === 'POST') {
        const t = txt(body.text, 300), gid = Number(body.gid) || 0; if (!t) return json({ error: 'text' }, 400);
        if (gid && ![...this.sql.exec('SELECT gid FROM g WHERE gid = ?', gid)][0]) return json({ error: 'not_found' }, 404);
        this.sql.exec('INSERT INTO gmsg (gid, ts, text) VALUES (?, ?, ?)', gid, Date.now(), t);
        return json({ ok: true, id: [...this.sql.exec('SELECT last_insert_rowid() AS id')][0].id });
      }
      if (op === 'sosack' && req.method === 'POST') {
        this.sql.exec('UPDATE g SET sos_ack = ? WHERE gid = ? AND sos = 1', Date.now(), Number(body.gid));
        return json({ ok: true });
      }
      if (op === 'photo') {
        const e = [...this.sql.exec('SELECT photo FROM ev WHERE id = ?', Number(parts[3]))][0];
        if (!e || !e.photo) return new Response('brak', { status: 404 });
        const b64 = e.photo.replace(/^data:image\/\w+;base64,/, '');
        return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=3600' } });
      }
      if (op === 'end' && req.method === 'POST') { await this.wipe(); await this.state.storage.deleteAlarm(); return json({ ok: true }); }
      return json({ error: 'not_found' }, 404);
    }

    /* ---------- osoba zaginiona (lokalizator): bez konta, link z losowym tokenem ---------- */
    if (op === 'lp') {
      if (!/^[0-9a-f]{32}$/.test(parts[3] || '')) return json({ error: 'bad_link', message: 'Nieprawidłowy link.' }, 400);
      const l = [...this.sql.exec('SELECT * FROM loc WHERE token = ?', parts[3])][0];
      if (!l || !this.open()) return json({ error: 'closed', message: 'Ten link już nie działa. W razie zagrożenia dzwoń 112.' }, 410);
      if (req.method === 'POST' && !l.stopped) {
        const lat = num(body.lat, -90, 90), lon = num(body.lon, -180, 180), now = Date.now();
        if (lat != null && lon != null) this.sql.exec('UPDATE loc SET lat = ?, lon = ?, acc = ?, pos_at = ? WHERE lid = ?', lat, lon, num(body.acc, 0, 100000), now, l.lid);
        const batt = num(body.batt, 0, 100); if (batt != null) this.sql.exec('UPDATE loc SET batt = ? WHERE lid = ?', Math.round(batt), l.lid);
        const st = ['ranny', 'nie_moge_isc', 'slysze', 'ok'].includes(body.state) ? body.state : null;
        if (st && st !== l.state) { this.sql.exec('UPDATE loc SET state = ? WHERE lid = ?', st, l.lid); this.sql.exec("INSERT INTO lmsg (lid, ts, dir, text) VALUES (?, ?, 'p', ?)", l.lid, now, '[' + st + ']'); }
        const t = txt(body.text, 160); if (t) this.sql.exec("INSERT INTO lmsg (lid, ts, dir, text) VALUES (?, ?, 'p', ?)", l.lid, now, t);
      }
      if (!l.opened) this.sql.exec('UPDATE loc SET opened = ? WHERE lid = ?', Date.now(), l.lid);
      const msgs = [...this.sql.exec("SELECT ts, text FROM lmsg WHERE lid = ? AND dir = 'cmd' ORDER BY id DESC LIMIT 5", l.lid)].reverse();
      return json({ ok: true, name: l.name, unit: act.name ? 'grupa poszukiwawcza' : '', stopped: !!l.stopped, msgs, tel: l.tel || '' });
    }

    /* ---------- gość ---------- */
    if (op === 'info') { const o = this.open(); return json({ name: act.name, open: !!o, expires: act.expires }); }
    if (!this.open()) return json({ error: 'closed', message: 'Dostęp do tej akcji jest zamknięty.' }, 410);
    if (op === 'join' && req.method === 'POST') {
      const name = txt(body.name, 30), phone = txt(body.phone, 20).replace(/[^\d+ ]/g, ''), unit = txt(body.unit, 40);
      if (name.length < 2) return json({ error: 'name', message: 'Podaj imię (i nazwisko).' }, 400);
      if (phone.replace(/\D/g, '').length < 9) return json({ error: 'phone', message: 'Podaj numer telefonu (co najmniej 9 cyfr).' }, 400);
      if ([...this.sql.exec('SELECT COUNT(*) AS n FROM g')][0].n >= 200) return json({ error: 'full', message: 'Lista gości tej akcji jest pełna.' }, 409);
      const token = rnd(24);
      this.sql.exec("INSERT INTO g (th, name, phone, unit, status, joined) VALUES (?, ?, ?, ?, 'pending', ?)", await sha(token), name, phone, unit, Date.now());
      const gid = [...this.sql.exec('SELECT last_insert_rowid() AS id')][0].id;
      this.sql.exec("INSERT INTO ev (gid, ts, kind, text) VALUES (?, ?, 'zgloszenie', ?)", gid, Date.now(), `${name}${unit ? ' · ' + unit : ''}`);
      return json({ gid, token });
    }
    const g = await this.guest(req);
    if (!g) return json({ error: 'unauthorized', message: 'Zgłoś się ponownie kodem od dowódcy.' }, 401);
    if (op === 'me') {
      const pub = this.pubG(g);
      const ok = g.status === 'approved';
      /* rozmowa: wiadomości dowódcy do mnie i do wszystkich (od chwili mojego zgłoszenia) + moje meldunki i znaleziska */
      const msgs = ok ? [
        ...[...this.sql.exec('SELECT id, gid, ts, text FROM gmsg WHERE (gid = ? OR gid = 0) AND ts >= ? ORDER BY id DESC LIMIT 40', g.gid, g.joined || 0)].map((m) => ({ id: 'c' + m.id, mid: m.id, ts: m.ts, dir: 'cmd', all: !m.gid, text: m.text })),
        ...[...this.sql.exec("SELECT id, ts, kind, text, photo IS NOT NULL AS ph FROM ev WHERE gid = ? AND kind IN ('meldunek', 'znalezisko', 'sos', 'sos_end') ORDER BY id DESC LIMIT 40", g.gid)].map((e) => ({ id: 'e' + e.id, ts: e.ts, dir: 'me', kind: e.kind, text: e.text, photo: !!e.ph })),
      ].sort((a, b) => a.ts - b.ts).slice(-60) : [];
      const acked = ok ? [...this.sql.exec("SELECT text FROM ev WHERE gid = ? AND kind = 'ack'", g.gid)].map((e) => Number(e.text)) : [];
      for (const m of msgs) if (m.all) m.acked = acked.includes(m.mid);
      /* osoby z mojego zespołu (goście z tą samą nazwą zespołu, pozycja nie starsza niż 10 min) — samo imię, bez telefonu */
      const mates = ok && pub.team ? [...this.sql.exec("SELECT name, team, lat, lon, pos_at FROM g WHERE status = 'approved' AND gid != ? AND lat IS NOT NULL AND pos_at > ?", g.gid, Date.now() - 600e3)].filter((x) => x.team === pub.team).slice(0, 30).map((x) => ({ name: String(x.name || '').split(' ')[0].slice(0, 14), lat: x.lat, lon: x.lon, at: x.pos_at })) : [];
      const others = ok ? (this.meta('sectors') || []).filter((x) => !pub.sector || x.name !== pub.sector.name) : [];
      return json({ action: act.name, expires: act.expires, status: g.status, name: g.name, unit: g.unit || '', team: pub.team, sector: ok ? pub.sector : null, task: ok ? pub.task : '', points: ok ? this.meta('points') || [] : [], others, mates, msgs, sos: !!g.sos, sosAck: g.sos ? g.sos_ack || 0 : 0 });
    }
    if (g.status !== 'approved' && op !== 'event') return json({ error: 'not_approved', message: 'Czekasz na zatwierdzenie dowódcy.' }, 403);
    if (op === 'pos' && req.method === 'POST') {
      const lat = num(body.lat, -90, 90), lon = num(body.lon, -180, 180);
      if (lat == null || lon == null) return json({ error: 'pos' }, 400);
      this.sql.exec('UPDATE g SET lat = ?, lon = ?, acc = ?, pos_at = ? WHERE gid = ?', lat, lon, num(body.acc, 0, 100000), Date.now(), g.gid);
      return json({ ok: true });
    }
    if (op === 'event' && req.method === 'POST') {
      const kind = ['sos', 'sos_end', 'meldunek', 'znalezisko', 'ack', 'koniec'].includes(body.kind) ? body.kind : null;
      if (!kind) return json({ error: 'kind' }, 400);
      if (g.status !== 'approved' && kind !== 'sos') return json({ error: 'not_approved', message: 'Czekasz na zatwierdzenie dowódcy.' }, 403); // SOS zawsze przechodzi
      let photo = null;
      if (kind === 'znalezisko' && typeof body.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.photo) && body.photo.length < 550000) {
        if ([...this.sql.exec('SELECT COUNT(*) AS n FROM ev WHERE photo IS NOT NULL')][0].n < 80) photo = body.photo;
      }
      const lat = num(body.lat, -90, 90), lon = num(body.lon, -180, 180);
      this.sql.exec('INSERT INTO ev (gid, ts, kind, text, lat, lon, photo) VALUES (?, ?, ?, ?, ?, ?, ?)', g.gid, Date.now(), kind, txt(body.text, 200), lat, lon, photo);
      if (kind === 'sos' || kind === 'sos_end') this.sql.exec('UPDATE g SET sos = ?, sos_ack = 0 WHERE gid = ?', kind === 'sos' ? 1 : 0, g.gid);
      if (kind === 'koniec') this.sql.exec("UPDATE g SET status = 'revoked' WHERE gid = ?", g.gid);   // gość sam kończy udział
      if (lat != null && lon != null) this.sql.exec('UPDATE g SET lat = ?, lon = ?, pos_at = ? WHERE gid = ?', lat, lon, Date.now(), g.gid);
      return json({ ok: true });
    }
    return json({ error: 'not_found' }, 404);
  }
}
