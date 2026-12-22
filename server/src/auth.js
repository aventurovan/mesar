/* MeSAR — konta i logowanie (api.<domena>/auth/…).
 *
 * Konta osobne dla każdej osoby, role: admin | dowodca | ratownik. Konta zakłada admin (bez publicznej rejestracji).
 * Hasło ustawia się z linku (e-mail z kontakt@mesar.pl albo link skopiowany przez admina). „Nie pamiętam hasła” wysyła taki sam link.
 * Dane trzyma jeden Durable Object „Accounts” (SQLite). Hasła: PBKDF2-SHA256, 100 000 iteracji, sól 16 B.
 * Sesja: losowy token 32 B; w bazie tylko jego SHA-256. Przeglądarka dostaje ciasteczko mesar_s (Domain=<domena>, HttpOnly, Secure, SameSite=Lax),
 * aplikacja natywna — ten sam token w odpowiedzi (nagłówek Authorization: Bearer …).
 *
 *   POST /auth/login   {email, password}            → {user, token}  + ciasteczko
 *   POST /auth/logout
 *   GET  /auth/me                                    → {user} | 401
 *   POST /auth/forgot  {email}                       → zawsze {ok:true}; link na e-mail, jeśli konto istnieje
 *   POST /auth/reset   {token, password}             → {ok:true} + logowanie
 *   GET  /auth/check?role=dowodca                    → 204 | 401 | 403  (dla bramek Pages)
 *   GET  /auth/channel                               → {channel:{name, secret, ver}} — prywatny kanał MeshCore grupy (tylko zalogowani)
 *   POST /auth/channel {rotate:true}                 → nowy klucz kanału (tylko admin, awaryjnie)
 *   POST /auth/pin     {pin, current|password}       → PIN dowódcy (4 cyfry); /auth/me zwraca jego weryfikator do sprawdzania offline
 *   POST /auth/pair    {code}                        → telefon z wozu (Ratownik 1–6): kod parowania od admina, sesja bez wygasania
 *   PATCH /auth/me     {phone, holder}               → własny numer telefonu; przy telefonie z wozu — kto go teraz ma
 *   GET  /auth/roster                                → numer w sieci → imię, telefon (dowódca)
 *   GET  /auth/cmdkey                                → ziarno klucza dowództwa Ed25519 (podpisy ramek AKCJA / ZATWIERDZENIE; dowódca i admin)
 *   GET  /auth/sync    (nagłówek x-baza-token)       → kopia kont dla serwera bazy w wozie (logowanie bez internetu): skróty haseł, PIN-y, kanał
 *   admin: GET /auth/users · POST /auth/users {email,name,role} · PATCH /auth/users/<id> {name,role,active} · POST /auth/users/<id>/link
 *
 * Pierwszy admin: zmienna ADMIN_EMAIL (repo: MESAR_ADMIN_EMAIL). „Nie pamiętam hasła” na ten adres zakłada konto admina, jeśli go jeszcze nie ma.
 */
import { connect } from 'cloudflare:sockets';

const ROLES = ['admin', 'dowodca', 'ratownik'];
const SESSION_DAYS = 30;
const LINK_HOURS = 48;
const ITER = 100000;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function pbkdf2(pass, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITER }, k, 256));
}
function eq(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

/* ---------- CORS: tylko własne strony i aplikacja natywna ---------- */
function allowedOrigin(origin, env) {
  if (!origin) return '';
  const d = env.DOMAIN || 'mesar.pl';
  const ok = [`https://${d}`, `https://www.${d}`, `https://app.${d}`, `https://local.${d}`, 'capacitor://localhost', 'https://localhost', 'http://localhost'];
  if (ok.includes(origin) || /^https:\/\/[a-z0-9-]+\.mesar(-www)?\.pages\.dev$/.test(origin) || /^http:\/\/localhost:\d+$/.test(origin)) return origin;
  return '';
}
export function corsHeaders(req, env) {
  const o = allowedOrigin(req.headers.get('Origin'), env);
  return o ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS', Vary: 'Origin' } : { Vary: 'Origin' };
}

export async function authRoute(req, env, url) {
  const ch = corsHeaders(req, env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  // przeglądarkowe żądania zmieniające stan tylko z naszych stron (ochrona przed CSRF)
  if (req.method !== 'GET' && req.headers.get('Origin') && !ch['Access-Control-Allow-Origin']) return json({ error: 'origin' }, 403, ch);
  const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('main'));
  const h = new Headers(req.headers);
  h.set('x-ip', req.headers.get('CF-Connecting-IP') || '');
  const r = await stub.fetch(new Request(url.toString(), { method: req.method, headers: h, body: req.method === 'GET' ? undefined : await req.text() }));
  const out = new Headers(r.headers);
  for (const [k, v] of Object.entries(ch)) out.set(k, v);
  return new Response(r.body, { status: r.status, headers: out });
}

function json(o, status = 200, extra = {}) { return new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } }); }

export class Accounts {
  constructor(state, env) {
    this.env = env;
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL,
      salt TEXT, hash TEXT, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, last_login INTEGER)`);
    for (const c of ['pin_salt TEXT', 'pin_hash TEXT', "kind TEXT NOT NULL DEFAULT 'person'", 'netno INTEGER', 'phone TEXT', 'holder TEXT']) { try { this.sql.exec(`ALTER TABLE users ADD COLUMN ${c}`); } catch { /* kolumna już jest */ } }
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, uid INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS links (th TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS pairs (ch TEXT PRIMARY KEY, uid INTEGER NOT NULL, expires INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    /* 20.12.2026: stan akcji dowódcy na koncie (synchronizacja urządzeń) — treść zaszyfrowana w przeglądarce kluczem konta (ukey) */
    this.sql.exec('CREATE TABLE IF NOT EXISTS ustate (uid INTEGER PRIMARY KEY, ver INTEGER NOT NULL, at INTEGER NOT NULL, dev TEXT NOT NULL, label TEXT NOT NULL, body TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ukey (uid INTEGER PRIMARY KEY, k TEXT NOT NULL)');
    /* 20.12.2026, etap 2: rekordy stanu (sektor, zespół, zadanie, wpis dziennika, pole wywiadu…) — równoczesna edycja z kilku urządzeń konta */
    this.sql.exec('CREATE TABLE IF NOT EXISTS urec (uid INTEGER NOT NULL, rk TEXT NOT NULL, t INTEGER NOT NULL, dev TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (uid, rk))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS urec_seq ON urec (uid, seq)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS udev (uid INTEGER NOT NULL, dev TEXT NOT NULL, label TEXT NOT NULL, radio INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, dev))');
    /* 20.12.2026: archiwum zakończonych akcji na koncie — jedna zaszyfrowana paczka na akcję */
    this.sql.exec('CREATE TABLE IF NOT EXISTS ubaza (k TEXT PRIMARY KEY, t INTEGER NOT NULL, body TEXT NOT NULL)');   // 20.12.2026: stan radiów LoRa serwera bazy (podgląd na app.mesar.pl)
    this.sql.exec('CREATE TABLE IF NOT EXISTS uarch (uid INTEGER NOT NULL, k TEXT NOT NULL, t INTEGER NOT NULL, ended INTEGER NOT NULL, del INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (uid, k))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ulead (uid INTEGER PRIMARY KEY, dev TEXT NOT NULL, label TEXT NOT NULL, at INTEGER NOT NULL, epoch INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS tries (k TEXT PRIMARY KEY, win INTEGER NOT NULL, n INTEGER NOT NULL)');
    /* moduł BSP (12.12.2026): flota, baterie, loty, zdarzenia, misje — wspólne dla dowódców grupy; ostatni zapis wygrywa (upd) */
    this.sql.exec('CREATE TABLE IF NOT EXISTS bsp (id TEXT PRIMARY KEY, kind TEXT NOT NULL, upd INTEGER NOT NULL, srv INTEGER NOT NULL, data TEXT NOT NULL)');
  }

  /* numery w sieci: telefony z wozu 1–6, osoby 7–199 (stały numer przypisany do konta); 200–250 zostają dla gości i losowania */
  freeNetno() {
    const used = new Set([...this.sql.exec('SELECT netno FROM users WHERE netno IS NOT NULL')].map((r) => r.netno));
    for (let n = 7; n < 200; n++) if (!used.has(n)) return n;
    return null;
  }
  migrate() {
    for (const u of [...this.sql.exec("SELECT id FROM users WHERE netno IS NULL AND kind = 'person' ORDER BY id")]) this.sql.exec('UPDATE users SET netno = ? WHERE id = ?', this.freeNetno(), u.id);
    for (let n = 1; n <= 6; n++) {
      if (![...this.sql.exec("SELECT id FROM users WHERE kind = 'device' AND netno = ?", n)].length) {
        this.sql.exec("INSERT INTO users (email, name, role, kind, netno, created) VALUES (?, ?, 'ratownik', 'device', ?, ?)", `ratownik${n}@woz.${this.domain}`, `Ratownik ${n}`, n, Date.now());
      }
    }
  }
  get domain() { return this.env.DOMAIN || 'mesar.pl'; }
  pub(u) { return u && { id: u.id, email: u.kind === 'device' ? '' : u.email, name: u.name, role: u.role, kind: u.kind || 'person', netno: u.netno, phone: u.phone || '', holder: u.holder || '', active: !!u.active, hasPassword: !!u.hash, hasPin: !!u.pin_hash, paired: u.kind === 'device' ? !!u.last_login && this.hasSession(u.id) : undefined, created: u.created, lastLogin: u.last_login }; }
  hasSession(uid) { return [...this.sql.exec('SELECT 1 FROM sessions WHERE uid = ? AND expires > ? LIMIT 1', uid, Date.now())].length > 0; }
  user(where, ...a) { const r = [...this.sql.exec(`SELECT * FROM users WHERE ${where}`, ...a)]; return r[0] || null; }

  /* limit prób: 10 na 15 min na klucz (adres e-mail, IP) */
  limited(...keys) {
    const win = Math.floor(Date.now() / 900000);
    this.sql.exec('DELETE FROM tries WHERE win < ?', win - 1);   // stare okna nie zbierają się w bazie
    for (const k of keys.filter(Boolean)) {
      const r = [...this.sql.exec('SELECT win, n FROM tries WHERE k = ?', k)][0];
      const n = r && r.win === win ? r.n + 1 : 1;
      this.sql.exec('INSERT OR REPLACE INTO tries (k, win, n) VALUES (?, ?, ?)', k, win, n);
      if (n > 10) return true;
    }
    return false;
  }

  cookie(token, maxAge) { return `mesar_s=${token}; Domain=${this.domain}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`; }
  tokenOf(req) {
    const a = req.headers.get('Authorization') || '';
    if (a.startsWith('Bearer ')) return a.slice(7).trim();
    const m = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)mesar_s=([0-9a-f]{64})/);
    return m ? m[1] : '';
  }
  async session(req) {
    const t = this.tokenOf(req);
    if (!/^[0-9a-f]{64}$/.test(t)) return null;
    const th = await sha(t);
    const s = [...this.sql.exec('SELECT uid, expires FROM sessions WHERE th = ?', th)][0];
    if (!s || s.expires < Date.now()) return null;
    const u = this.user('id = ? AND active = 1', s.uid);
    if (!u) return null;
    // sesja odnawia się sama przy korzystaniu (konto osobowe: 30 dni od ostatniego użycia)
    if (u.kind !== 'device' && s.expires - Date.now() < (SESSION_DAYS - 1) * 864e5) this.sql.exec('UPDATE sessions SET expires = ? WHERE th = ?', Date.now() + SESSION_DAYS * 864e5, th);
    return { u, th };
  }
  async login(u, days = SESSION_DAYS) {
    const token = rnd(32);
    const now = Date.now();
    this.sql.exec('INSERT INTO sessions (th, uid, created, expires) VALUES (?, ?, ?, ?)', await sha(token), u.id, now, now + days * 864e5);
    this.sql.exec('UPDATE users SET last_login = ? WHERE id = ?', now, u.id);
    this.sql.exec('DELETE FROM sessions WHERE expires < ?', now);
    return json({ user: this.pub(u), token }, 200, u.kind === 'device' ? {} : { 'set-cookie': this.cookie(token, SESSION_DAYS * 86400) });
  }
  async newLink(uid) {
    const t = rnd(32);
    this.sql.exec('DELETE FROM links WHERE uid = ? OR expires < ?', uid, Date.now());
    this.sql.exec('INSERT INTO links (th, uid, expires) VALUES (?, ?, ?)', await sha(t), uid, Date.now() + LINK_HOURS * 3600e3);
    return `https://${this.domain}/?haslo=${t}`;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/^\/auth/, '');
    if (!this.migrated) { this.migrate(); this.migrated = true; }
    const ip = req.headers.get('x-ip') || '';
    let body = {};
    if (req.method === 'POST' || req.method === 'PATCH') { try { body = JSON.parse((await req.text()) || '{}'); } catch { return json({ error: 'bad_json' }, 400); } }

    /* serwer bazy w wozie (16.12.2026): co kilka minut pobiera kopię kont, żeby logowanie na local.<domena> działało bez internetu.
       Tylko z tokenem BAZA_SYNC_TOKEN (sekret Workera, ten sam zapisany na serwerze bazy). Hasła tylko jako skróty PBKDF2. */
    if (p === '/sync' && req.method === 'GET') {
      const need = this.env.BAZA_SYNC_TOKEN || '';
      const got = req.headers.get('x-baza-token') || '';
      if (!need || need.length < 32 || !eq(got, need)) return json({ error: 'forbidden' }, 403);
      const users = [...this.sql.exec('SELECT * FROM users')].map((u) => ({ ...this.pub(u), pinSalt: u.pin_salt || null, pinHash: u.pin_hash || null, salt: u.salt || null, hash: u.hash || null }));
      const r = [...this.sql.exec("SELECT v FROM settings WHERE k = 'channel'")][0];
      return json({ ts: Date.now(), users, channel: r ? JSON.parse(r.v) : null, cmdkey: this.env.CMD_SIGN_KEY ? { seed: this.env.CMD_SIGN_KEY, pub: this.env.CMD_SIGN_PUB || '' } : null });
    }
    if (p === '/login' && req.method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase(), pass = String(body.password || '');
      if (this.limited('l:' + email, 'i:' + ip)) return json({ error: 'too_many', message: 'Za dużo prób. Spróbuj za 15 minut.' }, 429);
      const u = this.user('email = ?', email);
      const ok = u && u.kind !== 'device' && u.active && u.hash && eq(await pbkdf2(pass, u.salt), u.hash);
      if (!ok) { if (!u) await pbkdf2(pass, 'x'); return json({ error: 'bad_login', message: 'Nieprawidłowy e-mail lub hasło.' }, 401); }
      return this.login(u);
    }
    if (p === '/logout' && req.method === 'POST') {
      const s = await this.session(req);
      if (s) this.sql.exec('DELETE FROM sessions WHERE th = ?', s.th);
      return json({ ok: true }, 200, { 'set-cookie': this.cookie('', 0) });
    }
    if (p === '/me' && req.method === 'PATCH') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (body.phone != null) { const ph = String(body.phone).replace(/[^\d+ ]/g, '').trim().slice(0, 20); this.sql.exec('UPDATE users SET phone = ? WHERE id = ?', ph, s.u.id); }
      if (body.holder != null && s.u.kind === 'device') this.sql.exec('UPDATE users SET holder = ? WHERE id = ?', String(body.holder).trim().slice(0, 30), s.u.id);
      return json({ user: this.pub(this.user('id = ?', s.u.id)) });
    }
    /* parowanie telefonu z wozu: 6 cyfr od admina, ważne 15 min; sesja bez wygasania (do odłączenia w panelu) */
    if (p === '/pair' && req.method === 'POST') {
      const code = String(body.code || '').replace(/\D/g, '');
      if (this.limited('pr:' + ip)) return json({ error: 'too_many', message: 'Za dużo prób. Spróbuj za 15 minut.' }, 429);
      if (code.length !== 6) return json({ error: 'bad_code', message: 'Kod ma 6 cyfr.' }, 400);
      const ch = await sha('pair:' + code);
      const r = [...this.sql.exec('SELECT uid, expires FROM pairs WHERE ch = ?', ch)][0];
      if (!r || r.expires < Date.now()) return json({ error: 'bad_code', message: 'Kod jest nieprawidłowy albo wygasł.' }, 400);
      this.sql.exec('DELETE FROM pairs WHERE uid = ?', r.uid);
      this.sql.exec('DELETE FROM sessions WHERE uid = ?', r.uid);   // jeden telefon na urządzenie
      const u = this.user('id = ? AND active = 1', r.uid);
      return u ? this.login(u, 3650) : json({ error: 'inactive', message: 'To urządzenie jest wyłączone.' }, 403);
    }
    /* książka zespołu dla dowódcy: numer w sieci → imię, telefon (zapamiętywana w aplikacji na akcje bez internetu) */
    if (p === '/roster') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik') return json({ error: 'forbidden' }, 403);
      return json({ roster: [...this.sql.exec('SELECT * FROM users WHERE active = 1 AND netno IS NOT NULL ORDER BY netno')].map((u) => ({ netno: u.netno, name: u.name, holder: u.holder || '', phone: u.phone || '', kind: u.kind, role: u.role })) });
    }
    if (p === '/me') {
      const s = await this.session(req);
      return s ? json({ user: { ...this.pub(s.u), pinSalt: s.u.pin_salt || null, pinHash: s.u.pin_hash || null } }) : json({ error: 'unauthorized' }, 401);
    }
    if (p === '/check') {
      const s = await this.session(req);
      if (!s) return new Response(null, { status: 401 });
      const need = url.searchParams.get('role');
      const rank = { ratownik: 1, dowodca: 2, admin: 3 };
      return new Response(null, { status: !need || rank[s.u.role] >= rank[need] ? 204 : 403, headers: { 'x-role': s.u.role } });
    }
    if (p === '/forgot' && req.method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(email) || this.limited('f:' + email, 'fi:' + ip)) return json({ ok: true });
      let u = this.user("email = ? AND active = 1 AND kind = 'person'", email);
      const admin = (this.env.ADMIN_EMAIL || '').trim().toLowerCase();
      if (!u && admin && email === admin && !this.user('email = ?', email)) {
        this.sql.exec("INSERT INTO users (email, name, role, kind, netno, created) VALUES (?, ?, 'admin', 'person', ?, ?)", email, 'Administrator', this.freeNetno(), Date.now());
        u = this.user('email = ?', email);
      }
      if (u) {
        const link = await this.newLink(u.id);
        let err = '';
        try { await sendMail(this.env, u.email, 'MeSAR — ustaw hasło', mailText(u, link, false)); } catch (e) { err = String(e && e.message || e); console.log('smtp', err); }
        if (this.env.DEBUG_LINKS === '1') return json({ ok: true, link });   // tylko testy lokalne (wrangler dev)
        // diagnostyka poczty tylko przy zakładaniu pierwszego admina (konto bez hasła): błąd SMTP, nigdy link
        if (err && u.role === 'admin' && !u.hash) return json({ ok: true, mailError: err });
      }
      return json({ ok: true });
    }
    if (p === '/reset' && req.method === 'POST') {
      const t = String(body.token || ''), pass = String(body.password || '');
      if (this.limited('r:' + ip)) return json({ error: 'too_many', message: 'Za dużo prób. Spróbuj za 15 minut.' }, 429);
      if (pass.length < 10) return json({ error: 'weak', message: 'Hasło musi mieć co najmniej 10 znaków.' }, 400);
      if (!/^[0-9a-f]{64}$/.test(t)) return json({ error: 'bad_link', message: 'Link jest nieprawidłowy.' }, 400);
      const th = await sha(t);
      const l = [...this.sql.exec('SELECT uid, expires FROM links WHERE th = ?', th)][0];
      if (!l || l.expires < Date.now()) return json({ error: 'bad_link', message: 'Link wygasł albo był już użyty. Poproś o nowy.' }, 400);
      const salt = rnd(16);
      this.sql.exec('UPDATE users SET salt = ?, hash = ? WHERE id = ?', salt, await pbkdf2(pass, salt), l.uid);
      this.sql.exec('DELETE FROM links WHERE uid = ?', l.uid);
      this.sql.exec('DELETE FROM sessions WHERE uid = ?', l.uid);
      const u = this.user('id = ? AND active = 1', l.uid);
      return u ? this.login(u) : json({ error: 'inactive', message: 'Konto jest wyłączone.' }, 403);
    }

    /* Kanał MeshCore grupy „mesar”: zawsze prywatny, stały losowy klucz 16 B; dostają go tylko zalogowani.
       Wymiana klucza tylko awaryjnie przez admina (POST {rotate:true}). */
    /* 17.12.2026: klucz dowództwa (Ed25519, sekret Workera CMD_SIGN_KEY z workflow „Klucz dowództwa”) — aplikacja dowódcy podpisuje nim
       ramki AKCJA i ZATWIERDZENIE, radia 0.15.0+ i aplikacje ratowników sprawdzają podpis kluczem publicznym wbudowanym w firmware/aplikację */
    /* 20.12.2026 — stan akcji dowódcy na koncie: jedna akcja na wszystkich urządzeniach tego samego konta (app.mesar.pl, serwer bazy, telefon).
       Jedno urządzenie prowadzi (ostatnie, które zapisało albo przejęło), pozostałe podglądają i mogą przejąć jednym przyciskiem.
       Treść (wywiad, plan, sektory, zespoły, dziennik, klucz kanału) szyfruje przeglądarka kluczem konta; tu leży tylko szyfrogram i klucz konta.
       GET /state/meta → { key, ver, at, dev, label, size } · GET /state → + body · POST /state { base, dev, label, body, take?, force? } */
    if (p === '/state' || p === '/state/meta') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      const uid = s.u.id;
      let key = ([...this.sql.exec('SELECT k FROM ukey WHERE uid = ?', uid)][0] || {}).k;
      if (!key) { key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); this.sql.exec('INSERT INTO ukey (uid, k) VALUES (?, ?)', uid, key); }
      const cur = [...this.sql.exec('SELECT ver, at, dev, label, length(body) AS size FROM ustate WHERE uid = ?', uid)][0] || { ver: 0, at: 0, dev: '', label: '', size: 0 };
      if (req.method === 'GET') {
        const out = { key, ver: cur.ver, at: cur.at, dev: cur.dev, label: cur.label, size: cur.size };
        if (p === '/state' && cur.ver) out.body = [...this.sql.exec('SELECT body FROM ustate WHERE uid = ?', uid)][0].body;
        return json(out);
      }
      if (req.method === 'POST' && p === '/state') {
        const b = typeof body.body === 'string' ? body.body : '', dev = String(body.dev || '').slice(0, 40), label = String(body.label || '').slice(0, 60);
        if (!b || !dev) return json({ error: 'bad_request' }, 400);
        if (b.length > 1900000) return json({ error: 'too_big', message: 'Stan akcji jest za duży do synchronizacji.' }, 413);
        const info = { ver: cur.ver, at: cur.at, dev: cur.dev, label: cur.label };
        if (cur.ver && cur.dev !== dev && !body.take) return json({ error: 'not_lead', ...info }, 409);   // prowadzi inne urządzenie
        if (cur.ver && (+body.base || 0) !== cur.ver && !body.force) return json({ error: 'stale', ...info }, 409);   // najpierw wczytaj nowszy stan
        const ver = cur.ver + 1, at = Date.now();
        this.sql.exec('INSERT OR REPLACE INTO ustate (uid, ver, at, dev, label, body) VALUES (?, ?, ?, ?, ?, ?)', uid, ver, at, dev, label, b);
        return json({ ok: true, ver, at });
      }
      return json({ error: 'not_found' }, 404);
    }
    /* 20.12.2026, etap 2 — rekordy stanu: POST /rec { dev, label, radio, since, epoch, ops: [{ rk, t, body|null }], take?, reset? }
       Każdy rekord osobno, „ostatni zapis wygrywa” (czas t z urządzenia, przycięty do zegara serwera). body = szyfrogram z przeglądarki, null = usunięcie.
       Odpowiedź: { now, seq, epoch, key, lead, devs, recs } — recs to rekordy nowsze niż „since”, zapisane przez inne urządzenia.
       „lead” = urządzenie, które nadaje ramki (jedno naraz); reset = to urządzenie zastępuje cały stan konta (nowa epoka, pozostałe wczytują od zera). */
    if (p === '/rec' && req.method === 'POST') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      const uid = s.u.id, now = Date.now(), dev = String(body.dev || '').slice(0, 40), label = String(body.label || '').slice(0, 60);
      if (!dev) return json({ error: 'bad_request' }, 400);
      const ops = Array.isArray(body.ops) ? body.ops : [];
      if (ops.length > 600) return json({ error: 'too_many', message: 'Za dużo zmian naraz.' }, 413);
      let key = ([...this.sql.exec('SELECT k FROM ukey WHERE uid = ?', uid)][0] || {}).k;
      if (!key) { key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); this.sql.exec('INSERT INTO ukey (uid, k) VALUES (?, ?)', uid, key); }
      let lead = [...this.sql.exec('SELECT dev, label, at, epoch FROM ulead WHERE uid = ?', uid)][0];
      if (!lead) { lead = { dev, label, at: now, epoch: 1 }; this.sql.exec('INSERT INTO ulead (uid, dev, label, at, epoch) VALUES (?, ?, ?, ?, ?)', uid, dev, label, now, 1); }
      if (body.reset) { this.sql.exec('DELETE FROM urec WHERE uid = ?', uid); lead = { dev, label, at: now, epoch: lead.epoch + 1 }; }
      else if (lead.dev !== dev) {   // urządzenie z automatami wybiera serwer: milczy ponad 25 s albo nie ma radia, a pytające ma → zmiana bez udziału dowódcy
        const ld = [...this.sql.exec('SELECT radio, at FROM udev WHERE uid = ? AND dev = ?', uid, lead.dev)][0];
        if (body.take || !ld || ld.at < now - 25000 || (body.radio && !ld.radio)) lead = { dev, label, at: now, epoch: lead.epoch };
      }
      if (lead.dev === dev) { lead.label = label; }
      this.sql.exec('UPDATE ulead SET dev = ?, label = ?, at = ?, epoch = ? WHERE uid = ?', lead.dev, lead.label, lead.at, lead.epoch, uid);
      this.sql.exec('INSERT OR REPLACE INTO udev (uid, dev, label, radio, at) VALUES (?, ?, ?, ?, ?)', uid, dev, label, body.radio ? 1 : 0, now);
      this.sql.exec('DELETE FROM udev WHERE uid = ? AND at < ?', uid, now - 24 * 3600e3);
      const stale = !body.reset && (+body.epoch || 0) !== lead.epoch;   // inna epoka: zmiany z tego urządzenia nie wchodzą, najpierw wczytanie od zera
      let seq = [...this.sql.exec('SELECT COALESCE(MAX(seq), 0) AS m FROM urec WHERE uid = ?', uid)][0].m, n = 0;
      if (!stale) for (const o of ops) {
        const rk = typeof o.rk === 'string' ? o.rk : '', b = o.body == null ? '' : o.body;
        if (!rk || rk.length > 240 || typeof b !== 'string' || b.length > 400000 || !/^[A-Za-z0-9+/=]*$/.test(b)) continue;
        const t = Math.min(Math.max(0, Math.floor(+o.t || 0)), now + 2000);
        const cur = [...this.sql.exec('SELECT t, dev FROM urec WHERE uid = ? AND rk = ?', uid, rk)][0];
        if (cur && (cur.t > t || (cur.t === t && cur.dev >= dev))) continue;
        this.sql.exec('INSERT OR REPLACE INTO urec (uid, rk, t, dev, seq, body) VALUES (?, ?, ?, ?, ?, ?)', uid, rk, t, dev, ++seq, b); n++;
      }
      if (n) this.sql.exec("DELETE FROM urec WHERE uid = ? AND body = '' AND t < ?", uid, now - 7 * 24 * 3600e3);   // stare znaczniki usunięcia
      const since = stale ? 0 : Math.max(0, +body.since || 0);
      const recs = [...this.sql.exec('SELECT rk, t, dev, seq, body FROM urec WHERE uid = ? AND seq > ? ORDER BY seq LIMIT 3000', uid, since)].filter((r) => (since ? r.dev !== dev : stale ? r.body !== '' : true)).map((r) => ({ rk: r.rk, t: r.t, dev: r.dev, seq: r.seq, body: r.body === '' ? null : r.body }));
      const devs = [...this.sql.exec('SELECT dev, label, radio, at FROM udev WHERE uid = ? AND at > ? ORDER BY at DESC LIMIT 12', uid, now - 90000)];
      const count = [...this.sql.exec("SELECT COUNT(*) AS c FROM urec WHERE uid = ? AND body != ''", uid)][0].c;
      return json({ ok: true, src: 'chmura', now, seq, epoch: lead.epoch, stale, key, count, applied: n, lead: { dev: lead.dev, label: lead.label, at: lead.at }, devs, recs });
    }
    /* 20.12.2026, etap 3 — lustro rekordów dla serwera bazy (nagłówek x-baza-token, jak /sync): baza trzyma własną kopię rekordów, żeby
       urządzenia w wozie pracowały bez internetu; po powrocie sieci obie strony wymieniają rekordy z oryginalnym czasem i urządzeniem.
       POST /rec/mirror { users: [{ uid, epoch, lead, since, recs: [{ rk, t, dev, body }], devs }] } → { now, users: [{ uid, key, epoch, lead, seq, recs, devs, wipe }] } */
    if (p === '/rec/mirror' && req.method === 'POST') {
      const need = this.env.BAZA_SYNC_TOKEN || '', got = req.headers.get('x-baza-token') || '';
      if (!need || need.length < 32 || !eq(got, need)) return json({ error: 'forbidden' }, 403);
      const now = Date.now(), out = [];
      for (const U of (Array.isArray(body.users) ? body.users : []).slice(0, 40)) {
        const uid = +U.uid, u = uid && this.user('id = ?', uid);
        if (!u || u.role === 'ratownik' || u.kind === 'device') continue;
        let key = ([...this.sql.exec('SELECT k FROM ukey WHERE uid = ?', uid)][0] || {}).k;
        if (!key) { key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); this.sql.exec('INSERT INTO ukey (uid, k) VALUES (?, ?)', uid, key); }
        let lead = [...this.sql.exec('SELECT dev, label, at, epoch FROM ulead WHERE uid = ?', uid)][0] || null;
        const bl = U.lead && typeof U.lead.dev === 'string' ? { dev: U.lead.dev.slice(0, 40), label: String(U.lead.label || '').slice(0, 60), at: +U.lead.at || 0 } : null, be = +U.epoch || 0, ce = lead ? lead.epoch : 0;
        let since = Math.max(0, +U.since || 0), wipe = false, take = true;
        if (be > ce && bl) { this.sql.exec('DELETE FROM urec WHERE uid = ?', uid); lead = { ...bl, epoch: be }; since = 0; }   // baza zastąpiła stan konta
        else if (be < ce) { wipe = true; take = false; since = 0; }                                                        // chmura ma nowszą epokę — baza bierze wszystko od zera
        else if (lead && bl && bl.at > lead.at) lead = { ...bl, epoch: ce };
        if (lead) this.sql.exec('INSERT OR REPLACE INTO ulead (uid, dev, label, at, epoch) VALUES (?, ?, ?, ?, ?)', uid, lead.dev, lead.label, lead.at, lead.epoch);
        let seq = [...this.sql.exec('SELECT COALESCE(MAX(seq), 0) AS m FROM urec WHERE uid = ?', uid)][0].m; const mine = new Set();
        if (take) for (const o of (Array.isArray(U.recs) ? U.recs : []).slice(0, 3000)) {
          const rk = typeof o.rk === 'string' ? o.rk : '', b = o.body == null ? '' : o.body, dev = String(o.dev || '').slice(0, 40);
          if (!rk || rk.length > 240 || !dev || typeof b !== 'string' || b.length > 400000 || !/^[A-Za-z0-9+/=]*$/.test(b)) continue;
          const t = Math.min(Math.max(0, Math.floor(+o.t || 0)), now + 2000);
          const cur = [...this.sql.exec('SELECT t, dev FROM urec WHERE uid = ? AND rk = ?', uid, rk)][0];
          if (cur && cur.t === t && cur.dev === dev) { mine.add(rk); continue; }   // baza ma już dokładnie ten rekord
          if (cur && (cur.t > t || (cur.t === t && cur.dev >= dev))) continue;      // chmura ma nowszy — wróci do bazy w odpowiedzi
          this.sql.exec('INSERT OR REPLACE INTO urec (uid, rk, t, dev, seq, body) VALUES (?, ?, ?, ?, ?, ?)', uid, rk, t, dev, ++seq, b); mine.add(rk);
        }
        if (take) for (const d of (Array.isArray(U.devs) ? U.devs : []).slice(0, 12)) {
          const dev = String(d.dev || '').slice(0, 40), at = Math.min(+d.at || 0, now); if (!dev || at < now - 90000) continue;
          const cur = [...this.sql.exec('SELECT at FROM udev WHERE uid = ? AND dev = ?', uid, dev)][0];
          if (!cur || cur.at < at) this.sql.exec('INSERT OR REPLACE INTO udev (uid, dev, label, radio, at) VALUES (?, ?, ?, ?, ?)', uid, dev, String(d.label || '').slice(0, 60), d.radio ? 1 : 0, at);
        }
        const rows = [...this.sql.exec('SELECT rk, t, dev, seq, body FROM urec WHERE uid = ? AND seq > ? ORDER BY seq LIMIT 3000', uid, since)];
        const last = rows.length ? rows[rows.length - 1].seq : Math.max(since, 0);
        out.push({ uid, key, epoch: lead ? lead.epoch : 0, lead: lead ? { dev: lead.dev, label: lead.label, at: lead.at } : null, seq: rows.length === 3000 ? last : seq, wipe,
          recs: rows.filter((r) => !mine.has(r.rk) && !(wipe && r.body === '')).map((r) => ({ rk: r.rk, t: r.t, dev: r.dev, body: r.body })),
          devs: [...this.sql.exec('SELECT dev, label, radio, at FROM udev WHERE uid = ? AND at > ? ORDER BY at DESC LIMIT 12', uid, now - 90000)] });
      }
      return json({ ok: true, now, users: out });
    }
    /* 20.12.2026 — archiwum akcji na koncie (zakładka „Akcje” na każdym urządzeniu konta). Paczkę (stan akcji ze śladami, bez wywiadu) pakuje
       i szyfruje przeglądarka kluczem konta. GET /arch → { key, items: [{ k, t, ended, del, size }] } · GET /arch/item?k= → { k, t, body }
       POST /arch { k, t, ended, body } albo { k, t, del: true } — nowszy czas wygrywa; zakończona akcja nie jest zastępowana niezakończoną. */
    /* 20.12.2026 — stan radiów LoRa serwera bazy (companion, przekaźnik, kogo słyszy przekaźnik, GPS wozu). Serwer bazy wysyła go co 20 s
       (POST, nagłówek x-baza-token), dowódca na app.mesar.pl czyta (GET) — te same informacje co na local.mesar.pl. Bez danych osobowych poza nazwami radiów. */
    /* 20.12.2026 — radio bazy przez internet: dowódca na app.mesar.pl (np. z tabletem poza siecią wozu) nadaje i odbiera companionem wpiętym w serwer bazy.
       Serwer bazy odpytuje POST /radio/most (x-baza-token) { stan?, rx: [{ c, f }] } → { tx: [{ c, f }], aktywni: [c] }  (c = urządzenie dowódcy, f = ramka base64)
       Aplikacja: POST /radio/tx { c, f: [..] } · GET /radio/rx?c= → { f: [..], jest, szybka }. Kolejki tylko w pamięci (ramki sprzed chwili nie mają wartości). */
    if (p === '/radio/most' || p === '/radio/tx' || p === '/radio/rx') {
      const Q = this.rq || (this.rq = { tx: [], rx: new Map(), seen: new Map(), most: 0, most0: 0, jest: false, txW: null, rxW: new Map() });
      const hold = (ms, set) => new Promise((res) => { const t = setTimeout(res, ms); set(() => { clearTimeout(t); res(); }); });   // czekanie na ramkę zamiast gęstego odpytywania
      const now = Date.now(), okC = (c) => typeof c === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(c);
      for (const [c, t] of Q.seen) if (now - t > 45000) { Q.seen.delete(c); Q.rx.delete(c); }
      if (p === '/radio/most') {
        const need = this.env.BAZA_SYNC_TOKEN || '', got = req.headers.get('x-baza-token') || '';
        if (req.method !== 'POST' || !need || need.length < 32 || !eq(got, need)) return json({ error: 'forbidden' }, 403);
        Q.most0 = Q.most; Q.most = now; if (body.czekaj) Q.fast = now;   // czekaj > 0 = serwer bazy jest w trybie szybkim (ktoś korzysta z radia)
        if (body.stan && typeof body.stan === 'object') {
          const t = JSON.stringify(body.stan);
          if (t.length <= 30000) { this.sql.exec('INSERT INTO ubaza (k, t, body) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET t = excluded.t, body = excluded.body', 'radio', now, t); Q.jest = !!(body.stan.companion && body.stan.companion.jest); }
        }
        if (typeof body.jest === 'boolean') Q.jest = body.jest;
        for (const r of (Array.isArray(body.rx) ? body.rx : []).slice(0, 200)) {
          if (!r || typeof r.f !== 'string' || r.f.length > 800) continue;
          for (const c of (okC(r.c) ? [r.c] : [...Q.seen.keys()])) { if (!Q.seen.has(c)) continue; const q = Q.rx.get(c) || []; q.push(r.f); if (q.length > 300) q.shift(); Q.rx.set(c, q); const w = Q.rxW.get(c); if (w) { Q.rxW.delete(c); w(); } }
        }
        if (!Q.tx.length && Q.seen.size && body.czekaj) { await hold(Math.min(20000, +body.czekaj || 0), (f) => { Q.txW = f; }); Q.txW = null; Q.most = Date.now(); Q.fast = Q.most; }   // serwer bazy czeka tu na ramkę do nadania
        const tx = Q.tx.filter((x) => now - x.t < 20000).map((x) => ({ c: x.c, f: x.f })); Q.tx = [];
        return json({ ok: true, tx, aktywni: [...Q.seen.keys()] });
      }
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      const c = req.method === 'POST' ? body.c : url.searchParams.get('c');
      if (!okC(c)) return json({ error: 'bad_request' }, 400);
      Q.seen.set(c, now);
      /* 21.12.2026: oszczędzanie zapytań (limit 100 tys. dziennie w planie darmowym). Bez urządzeń serwer bazy pyta co 12 s; z urządzeniem
         czeka w zapytaniu do 15 s na ramkę do nadania, a aplikacja do 15 s na ramkę z radia. Wcześniej: ok. 1 zapytanie na sekundę z serwera
         i co 2,5 s z każdej otwartej karty — sama otwarta karta zużywała ponad 100 tys. zapytań na dobę. */
      const zywa = now - Q.most < 45000;
      if (p === '/radio/tx') {
        if (req.method !== 'POST') return json({ error: 'bad_request' }, 400);
        if (!zywa || !Q.jest) return json({ error: 'no_radio', message: zywa ? 'Companion nie jest podłączony do serwera bazy' : 'Serwer bazy nie ma połączenia z internetem' }, 503);
        for (const f of (Array.isArray(body.f) ? body.f : []).slice(0, 20)) if (typeof f === 'string' && f.length <= 800) Q.tx.push({ c, f, t: now });
        if (Q.tx.length > 200) Q.tx.splice(0, Q.tx.length - 200);
        if (Q.txW) Q.txW();
        return json({ ok: true });
      }
      const czekaj = Math.min(20000, +url.searchParams.get('czekaj') || 0);
      if (czekaj && zywa && Q.jest && !(Q.rx.get(c) || []).length) { await hold(czekaj, (f) => { Q.rxW.set(c, f); }); Q.rxW.delete(c); Q.seen.set(c, Date.now()); }   // aplikacja czeka tu na ramkę z radia
      const f = Q.rx.get(c) || []; Q.rx.set(c, []);
      const n2 = Date.now(), z2 = n2 - Q.most < 45000;
      return json({ ok: true, f, jest: z2 && Q.jest, szybka: z2 && n2 - (Q.fast || 0) < 30000 });
    }
    /* 21.12.2026: radio bazy z app.mesar.pl idzie PROSTO do serwera bazy przez tunel Cloudflare (radio.mesar.pl) — bez Workera, więc bez limitu
       zapytań. Worker wydaje tylko bilet (raz na 12 h na urządzenie): „<ważny do>.<id użytkownika>.<podpis HMAC-SHA256 tokenem serwera bazy>”.
       Serwer bazy sprawdza podpis u siebie (mesar-auth, /auth/bilet). */
    if (p === '/radio/bilet') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      const tok = this.env.BAZA_SYNC_TOKEN || '';
      const r = [...this.sql.exec('SELECT t FROM ubaza WHERE k = ?', 'radio')][0];
      if (!tok || tok.length < 32 || !r) return json({ ok: true, brak: true });   // konto bez serwera bazy
      const exp = Date.now() + 12 * 3600e3, msg = exp + '.' + s.u.id;
      const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(tok), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('radio-bilet:' + msg)))].map((x) => x.toString(16).padStart(2, '0')).join('');
      return json({ ok: true, bilet: msg + '.' + sig, exp, url: this.env.BAZA_RADIO_URL || 'https://radio.mesar.pl', at: r.t });
    }
    if (p === '/radio') {
      if (req.method === 'POST') {
        const need = this.env.BAZA_SYNC_TOKEN || '', got = req.headers.get('x-baza-token') || '';
        if (!need || need.length < 32 || !eq(got, need)) return json({ error: 'forbidden' }, 403);
        const t = JSON.stringify(body.stan || null);
        if (!body.stan || typeof body.stan !== 'object' || t.length > 30000) return json({ error: 'bad_request' }, 400);
        this.sql.exec('INSERT INTO ubaza (k, t, body) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET t = excluded.t, body = excluded.body', 'radio', Date.now(), t);
        return json({ ok: true });
      }
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      const r = [...this.sql.exec('SELECT t, body FROM ubaza WHERE k = ?', 'radio')][0];
      let stan = null; try { stan = r ? JSON.parse(r.body) : null; } catch { /* nic */ }
      return json({ ok: true, now: Date.now(), at: r ? r.t : 0, stan });
    }
    if (p === '/arch' || p === '/arch/item') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      const uid = s.u.id;
      let key = ([...this.sql.exec('SELECT k FROM ukey WHERE uid = ?', uid)][0] || {}).k;
      if (!key) { key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); this.sql.exec('INSERT INTO ukey (uid, k) VALUES (?, ?)', uid, key); }
      if (req.method === 'GET' && p === '/arch') return json({ key, items: [...this.sql.exec('SELECT k, t, ended, del, length(body) AS size FROM uarch WHERE uid = ? ORDER BY t DESC LIMIT 400', uid)] });
      if (req.method === 'GET') {
        const r = [...this.sql.exec('SELECT k, t, ended, body FROM uarch WHERE uid = ? AND k = ? AND del = 0', uid, url.searchParams.get('k') || '')][0];
        return r ? json(r) : json({ error: 'not_found' }, 404);
      }
      if (req.method === 'POST' && p === '/arch') {
        const k = String(body.k || ''), t = Math.min(Math.floor(+body.t || 0), Date.now() + 5000), del = body.del ? 1 : 0, ended = body.ended ? 1 : 0, b = del ? '' : body.body;
        if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(k) || !t || typeof b !== 'string' || (!del && !b)) return json({ error: 'bad_request' }, 400);
        if (b.length > 1900000) return json({ error: 'too_big', message: 'Archiwum akcji jest za duże.' }, 413);
        const cur = [...this.sql.exec('SELECT t, ended, del FROM uarch WHERE uid = ? AND k = ?', uid, k)][0];
        if (cur && !del && (cur.t >= t || (cur.ended && !ended && !cur.del))) return json({ ok: true, kept: true, t: cur.t });
        if (cur && del && cur.t > t) return json({ ok: true, kept: true, t: cur.t });
        if (!cur && [...this.sql.exec('SELECT COUNT(*) AS c FROM uarch WHERE uid = ?', uid)][0].c >= 400) return json({ error: 'full', message: 'Archiwum konta jest pełne (400 akcji).' }, 413);
        this.sql.exec('INSERT OR REPLACE INTO uarch (uid, k, t, ended, del, body) VALUES (?, ?, ?, ?, ?, ?)', uid, k, t, ended, del, b);
        return json({ ok: true, t });
      }
      return json({ error: 'not_found' }, 404);
    }
    if (p === '/cmdkey' && req.method === 'GET') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik' || s.u.kind === 'device') return json({ error: 'forbidden' }, 403);
      if (!this.env.CMD_SIGN_KEY) return json({ error: 'no_key', message: 'Klucz dowództwa nie jest jeszcze wygenerowany.' }, 404);
      return json({ seed: this.env.CMD_SIGN_KEY, pub: this.env.CMD_SIGN_PUB || '' });
    }
    if (p === '/channel') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      const get = () => { const r = [...this.sql.exec("SELECT v FROM settings WHERE k = 'channel'")][0]; return r ? JSON.parse(r.v) : null; };
      let ch = get();
      const rotate = req.method === 'POST' && body.rotate;
      if (rotate && s.u.role !== 'admin') return json({ error: 'forbidden', message: 'Klucz kanału zmienia tylko administrator.' }, 403);
      if (ch && ch.name !== 'mesar' && !rotate) { ch = { ...ch, name: 'mesar' }; this.sql.exec("INSERT OR REPLACE INTO settings (k, v) VALUES ('channel', ?)", JSON.stringify(ch)); }
      if (!ch || rotate) {
        const name = 'mesar';
        ch = { name, secret: rnd(16), ver: ((ch && ch.ver) || 0) + 1, ts: Date.now() };
        this.sql.exec("INSERT OR REPLACE INTO settings (k, v) VALUES ('channel', ?)", JSON.stringify(ch));
      }
      return json({ channel: ch });
    }

    /* ---------- moduł BSP: synchronizacja rekordów (dowódca, admin) ----------
       GET /bsp?since=<srv> → rekordy zmienione na serwerze po <srv>; POST /bsp {items:[{id, kind, upd, …}]} → zapis, gdy upd nowszy.
       POST /bsp/keys — klucze do zaszyfrowanych logów DJI (wersja 13+): ciało = KeychainsRequest z parsera, klucz API DJI tylko na serwerze. */
    if (p === '/bsp' || p === '/bsp/keys') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik') return json({ error: 'forbidden' }, 403);
      if (p === '/bsp/keys') {
        if (req.method !== 'POST') return json({ error: 'method' }, 405);
        if (!this.env.DJI_API_KEY) return json({ error: 'no_key', message: 'Brak klucza API DJI na serwerze (sekret DJI_API_KEY).' }, 503);
        const r = await fetch('https://dev.dji.com/openapi/v1/flight-records/keychains', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Api-Key': this.env.DJI_API_KEY }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !Array.isArray(j.data)) return json({ error: 'dji', status: r.status, message: (j.result && j.result.msg) || 'DJI nie zwróciło kluczy.' }, 502);
        return json({ data: j.data });
      }
      if (req.method === 'GET') {
        const since = +url.searchParams.get('since') || 0;
        const rows = [...this.sql.exec('SELECT data, srv FROM bsp WHERE srv > ? ORDER BY srv LIMIT 2000', since)];
        return json({ items: rows.map((r) => JSON.parse(r.data)), now: rows.length ? rows[rows.length - 1].srv : since, more: rows.length === 2000 });
      }
      if (req.method === 'POST') {
        const items = Array.isArray(body.items) ? body.items.slice(0, 500) : [];
        let n = 0, srv = Math.max(Date.now(), ([...this.sql.exec('SELECT MAX(srv) AS m FROM bsp')][0] || {}).m || 0);
        for (const it of items) {
          if (!it || typeof it.id !== 'string' || !/^[a-z]{2,3}-[0-9a-z-]{4,40}$/.test(it.id) || !['ac', 'bat', 'fl', 'ev', 'ms'].includes(it.kind) || !isFinite(it.upd)) continue;
          const d = JSON.stringify(it); if (d.length > 400000) continue;
          const cur = [...this.sql.exec('SELECT upd FROM bsp WHERE id = ?', it.id)][0];
          if (cur && cur.upd >= it.upd) continue;
          this.sql.exec('INSERT OR REPLACE INTO bsp (id, kind, upd, srv, data) VALUES (?, ?, ?, ?, ?)', it.id, it.kind, +it.upd, ++srv, d); n++;
        }
        return json({ ok: true, saved: n });
      }
      return json({ error: 'method' }, 405);
    }

    /* PIN dowódcy: 4 cyfry, ustawia sam dowódca po założeniu konta (zmiana wymaga obecnego PIN-u albo hasła) */
    if (p === '/pin' && req.method === 'POST') {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role === 'ratownik') return json({ error: 'forbidden', message: 'PIN dowódcy ustawiają tylko dowódcy.' }, 403);
      const pin = String(body.pin || '');
      if (!/^\d{4}$/.test(pin)) return json({ error: 'pin', message: 'PIN to 4 cyfry.' }, 400);
      if (s.u.pin_hash) {
        if (this.limited('p:' + s.u.id)) return json({ error: 'too_many', message: 'Za dużo prób. Spróbuj za 15 minut.' }, 429);
        const cur = String(body.current || ''), pass = String(body.password || '');
        const ok = (cur && eq(await pbkdf2(cur, s.u.pin_salt), s.u.pin_hash)) || (pass && s.u.hash && eq(await pbkdf2(pass, s.u.salt), s.u.hash));
        if (!ok) return json({ error: 'bad_pin', message: 'Obecny PIN jest nieprawidłowy.' }, 403);
      }
      const salt = rnd(16), h = await pbkdf2(pin, salt);
      this.sql.exec('UPDATE users SET pin_salt = ?, pin_hash = ? WHERE id = ?', salt, h, s.u.id);
      return json({ ok: true, pinSalt: salt, pinHash: h });
    }

    /* ---------- admin ---------- */
    if (p.startsWith('/users')) {
      const s = await this.session(req);
      if (!s) return json({ error: 'unauthorized' }, 401);
      if (s.u.role !== 'admin') return json({ error: 'forbidden' }, 403);
      if (p === '/users' && req.method === 'GET') return json({ users: [...this.sql.exec("SELECT * FROM users ORDER BY kind = 'device' DESC, netno, name")].map((u) => this.pub(u)) });
      if (p === '/users' && req.method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase(), name = String(body.name || '').trim().slice(0, 40), role = String(body.role || 'ratownik');
        if (!EMAIL_RE.test(email)) return json({ error: 'email', message: 'Nieprawidłowy adres e-mail.' }, 400);
        if (!ROLES.includes(role)) return json({ error: 'role' }, 400);
        const phone = String(body.phone || '').replace(/[^\d+ ]/g, '').trim().slice(0, 20);
        if (phone.replace(/\D/g, '').length < 9) return json({ error: 'phone', message: 'Podaj numer telefonu (co najmniej 9 cyfr).' }, 400);
        if (this.user('email = ?', email)) return json({ error: 'exists', message: 'Konto z tym adresem już istnieje.' }, 409);
        const netno = this.freeNetno();
        if (netno == null) return json({ error: 'full', message: 'Brak wolnych numerów w sieci (7–199).' }, 409);
        this.sql.exec("INSERT INTO users (email, name, role, kind, netno, phone, created) VALUES (?, ?, ?, 'person', ?, ?, ?)", email, name, role, netno, phone, Date.now());
        const u = this.user('email = ?', email);
        return this.sendLink(u, true);
      }
      const m = p.match(/^\/users\/(\d+)(\/link|\/pair|\/unpair)?$/);
      const u = m && this.user('id = ?', Number(m[1]));
      if (!u) return json({ error: 'not_found' }, 404);
      if (m[2] === '/pair' && req.method === 'POST') {
        if (u.kind !== 'device') return json({ error: 'not_device' }, 400);
        const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
        this.sql.exec('DELETE FROM pairs WHERE uid = ? OR expires < ?', u.id, Date.now());
        this.sql.exec('INSERT INTO pairs (ch, uid, expires) VALUES (?, ?, ?)', await sha('pair:' + code), u.id, Date.now() + 15 * 60e3);
        return json({ code, expiresMin: 15 });
      }
      if (m[2] === '/unpair' && req.method === 'POST') { this.sql.exec('DELETE FROM sessions WHERE uid = ?', u.id); this.sql.exec('UPDATE users SET holder = NULL WHERE id = ?', u.id); return json({ user: this.pub(this.user('id = ?', u.id)) }); }
      if (m[2] === '/link' && u.kind === 'device') return json({ error: 'device', message: 'Telefon z bazy paruje się kodem, nie linkiem.' }, 400);
      if (m[2] === '/link' && req.method === 'POST') return this.sendLink(u, false);
      if (!m[2] && req.method === 'PATCH') {
        if (u.id === s.u.id && (body.role && body.role !== 'admin' || body.active === false)) return json({ error: 'self', message: 'Nie możesz odebrać sobie roli admina ani wyłączyć swojego konta.' }, 400);
        if (body.name != null) this.sql.exec('UPDATE users SET name = ? WHERE id = ?', String(body.name).trim().slice(0, 40), u.id);
        if (body.phone != null) this.sql.exec('UPDATE users SET phone = ? WHERE id = ?', String(body.phone).replace(/[^\d+ ]/g, '').trim().slice(0, 20), u.id);
        if (body.holder != null && u.kind === 'device') this.sql.exec('UPDATE users SET holder = ? WHERE id = ?', String(body.holder).trim().slice(0, 30), u.id);
        if (u.kind === 'device' && body.role != null && body.role !== 'ratownik') return json({ error: 'role', message: 'Telefon z bazy ma rolę ratownika.' }, 400);
        if (body.role != null) { if (!ROLES.includes(body.role)) return json({ error: 'role' }, 400); this.sql.exec('UPDATE users SET role = ? WHERE id = ?', body.role, u.id); }
        if (body.resetPin) this.sql.exec('UPDATE users SET pin_salt = NULL, pin_hash = NULL WHERE id = ?', u.id);
        if (body.active != null) { this.sql.exec('UPDATE users SET active = ? WHERE id = ?', body.active ? 1 : 0, u.id); if (!body.active) { this.sql.exec('DELETE FROM sessions WHERE uid = ?', u.id); this.sql.exec('DELETE FROM links WHERE uid = ?', u.id); } }
        return json({ user: this.pub(this.user('id = ?', u.id)) });
      }
    }
    return json({ error: 'not_found' }, 404);
  }

  async sendLink(u, isNew) {
    const link = await this.newLink(u.id);
    let mailed = false, mailError = '';
    try { await sendMail(this.env, u.email, isNew ? 'MeSAR — zaproszenie' : 'MeSAR — ustaw hasło', mailText(u, link, isNew)); mailed = true; } catch (e) { mailError = String(e && e.message || e); }
    // admin dostaje link także w odpowiedzi — może go przekazać sam, gdy poczta nie działa
    return json({ user: this.pub(u), link, mailed, mailError });
  }
}

function mailText(u, link, isNew) {
  const roleName = { admin: 'administrator', dowodca: 'dowódca', ratownik: 'ratownik' }[u.role] || u.role;
  return (isNew
    ? `Cześć${u.name ? ' ' + u.name : ''},\n\nzałożyliśmy Ci konto w MeSAR (Grupa Poszukiwawczo-Ratownicza OSP Stare Bielsko), rola: ${roleName}.\n\nUstaw hasło tutaj (link ważny ${LINK_HOURS} h):\n${link}\n\nPotem logujesz się na https://mesar.pl swoim adresem e-mail.`
    : `Cześć${u.name ? ' ' + u.name : ''},\n\nktoś (pewnie Ty) poprosił o ustawienie nowego hasła do MeSAR.\n\nUstaw hasło tutaj (link ważny ${LINK_HOURS} h):\n${link}\n\nJeśli to nie Ty, zignoruj tę wiadomość — dotychczasowe hasło dalej działa.`)
    + '\n\n— MeSAR · https://mesar.pl';
}

/* ---------- wysyłka e-maila przez SMTP (poczta domeny na dotychczasowym hostingu) ----------
 * Sekrety Workera: SMTP_USER (domyślnie kontakt@<domena>), SMTP_PASS; zmienne: SMTP_HOST (domyślnie mail.<domena>), SMTP_PORT (465 = TLS od początku). */
export async function sendMail(env, to, subject, text) {
  if (!env.SMTP_PASS) throw new Error('Poczta nie jest skonfigurowana (brak sekretu SMTP_PASS).');
  const domain = env.DOMAIN || 'mesar.pl';
  const host = env.SMTP_HOST || `mail.${domain}`, port = Number(env.SMTP_PORT || 465);
  const user = env.SMTP_USER || `kontakt@${domain}`, from = env.SMTP_FROM || user;
  let sock = connect({ hostname: host, port }, { secureTransport: port === 465 ? 'on' : 'starttls', allowHalfOpen: false });
  let r = sock.readable.getReader(), w = sock.writable.getWriter();
  const dec = new TextDecoder();
  let buf = '';
  const read = async () => {
    for (;;) {
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) if (/^\d{3} /.test(lines[i])) { const resp = lines.slice(0, i + 1).join('\n'); buf = lines.slice(i + 1).join('\r\n'); return resp; }
      const { value, done } = await r.read();
      if (done) throw new Error('SMTP: połączenie zamknięte');
      buf += dec.decode(value, { stream: true });
    }
  };
  const cmd = async (line, expect) => {
    if (line != null) await w.write(enc.encode(line + '\r\n'));
    const resp = await read();
    if (!resp.startsWith(String(expect))) throw new Error(`SMTP ${line ? line.split(' ')[0] : 'powitanie'}: ${resp.slice(0, 200)}`);
    return resp;
  };
  try {
    await cmd(null, 220);
    await cmd(`EHLO api.${domain}`, 250);
    if (port !== 465) {
      await cmd('STARTTLS', 220);
      r.releaseLock(); w.releaseLock();
      sock = sock.startTls(); r = sock.readable.getReader(); w = sock.writable.getWriter(); buf = '';
      await cmd(`EHLO api.${domain}`, 250);
    }
    await cmd('AUTH LOGIN', 334);
    await cmd(btoa(user), 334);
    await cmd(btoa(env.SMTP_PASS), 235);
    await cmd(`MAIL FROM:<${from}>`, 250);
    await cmd(`RCPT TO:<${to}>`, 250);
    await cmd('DATA', 354);
    const b64 = (s) => btoa(String.fromCharCode(...enc.encode(s)));
    const body = b64(text).replace(/.{1,76}/g, '$&\r\n');
    const msg = [
      `From: MeSAR <${from}>`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`, `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${rnd(12)}@${domain}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body + '.',
    ].join('\r\n');
    await cmd(msg, 250);
    await w.write(enc.encode('QUIT\r\n'));
  } finally { try { await sock.close(); } catch { /* już zamknięte */ } }
}
