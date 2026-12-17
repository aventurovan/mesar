/* MeSAR — kafelki map na serwerze bazy (17.12.2026; docs/serwer-bazy/MAPY-OFFLINE.md „Na serwerze bazy”).
 *
 * Ten sam kod co na api.mesar.pl (worker-tiles.mjs = server/src/tiles.js + bdot.js, zbuduj.sh), ale paczki czyta z dysku:
 * KAFLE_DIR (/data) ma te same klucze co kosz R2 mesar-tiles (tiles/bdot/…, tiles/nmt/…, teren/…, osm/…) — kopię robi zadanie „mapy”.
 * Czego nie ma na dysku (warstwa jeszcze nie pobrana albo kafelek poza paczkami), bierze z api.mesar.pl, gdy jest internet.
 * Słucha tylko na 127.0.0.1 — z zewnątrz przez Caddy (/tiles/*, za logowaniem). */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { tilesRoute } from './worker-tiles.mjs';

const DIR = path.resolve(process.env.KAFLE_DIR || '/data');
const PORT = +(process.env.KAFLE_PORT || 9102);
const API = (process.env.KAFLE_API || 'https://api.mesar.pl').replace(/\/$/, '');

// Worker używa caches.default (pamięć Cloudflare) — tu bez pamięci, dysk jest szybki
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };

/* kosz „R2” na dysku: get(klucz, { range }) → obiekt jak w R2 (body, arrayBuffer, json, text, etag) */
const fds = new Map();   // otwarte pliki (paczki PMTiles czytane wiele razy)
async function openFile(p) {
  let h = fds.get(p);
  if (h) return h;
  const fd = await fsp.open(p, 'r'), st = await fd.stat();
  h = { fd, size: st.size, etag: `${st.size}-${Math.floor(st.mtimeMs)}` };
  fds.set(p, h);
  if (fds.size > 300) { const [k, v] = fds.entries().next().value; fds.delete(k); v.fd.close().catch(() => {}); }
  return h;
}
const safe = (key) => { const p = path.resolve(DIR, key); return p.startsWith(DIR + path.sep) ? p : null; };
const obj = (u8, etag) => ({ body: u8, etag, size: u8.byteLength, arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), text: async () => new TextDecoder().decode(u8), json: async () => JSON.parse(new TextDecoder().decode(u8)) });
const bucket = {
  async get(key, opts = {}) {
    const p = safe(key); if (!p) return null;
    let h; try { h = await openFile(p); } catch { return null; }
    const st = await fsp.stat(p).catch(() => null);
    if (!st) { fds.delete(p); return null; }
    if (`${st.size}-${Math.floor(st.mtimeMs)}` !== h.etag) { fds.delete(p); h.fd.close().catch(() => {}); h = await openFile(p); }   // plik podmieniony przez kopię
    const off = opts.range ? opts.range.offset || 0 : 0, len = opts.range ? Math.min(opts.range.length ?? h.size, h.size - off) : h.size;
    const buf = Buffer.alloc(Math.max(0, len));
    if (len > 0) await h.fd.read(buf, 0, len, off);
    return obj(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength), h.etag);
  },
};
const has = (key) => { const p = safe(key); return !!p && fs.existsSync(p); };

/* czy warstwa jest na dysku — jeśli nie, od razu z internetu (inaczej Worker odpowie „pusto” zamiast „nie mam”) */
function localLayer(p) {
  let m;
  if (p.startsWith('/tiles/bdot/')) return has('tiles/bdot/manifest.json');
  if ((m = p.match(/^\/tiles\/teren\//))) return has('teren/manifest.json');
  if ((m = p.match(/^\/tiles\/osm\/([a-z0-9_]{1,32})\.json$/))) return has(`osm/${m[1]}.json.gz`);
  if ((m = p.match(/^\/tiles\/([a-z]+)\//))) return has(`tiles/${m[1]}/manifest.json`);
  return false;
}

/* internet: po nieudanej próbie 60 s przerwy (w wozie bez zasięgu nie czekamy przy każdym kafelku) */
let netDownUntil = 0;
async function remote(p, accept) {
  if (Date.now() < netDownUntil) return null;
  try {
    const r = await fetch(API + p, { headers: { 'accept-encoding': 'identity', ...(accept ? { accept } : {}) }, signal: AbortSignal.timeout(6000) });
    const body = new Uint8Array(await r.arrayBuffer());
    const h = {}; for (const k of ['content-type', 'cache-control']) { const v = r.headers.get(k); if (v) h[k] = v; }
    return { status: r.status, headers: h, body };
  } catch { netDownUntil = Date.now() + 60e3; return null; }
}

const stats = { local: 0, remote: 0, miss: 0 };
async function handle(req, res) {
  const url = new URL(req.url, 'http://baza');
  const p = url.pathname;
  if (p === '/kafle-stan') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ...stats, dir: DIR, netDown: Date.now() < netDownUntil })); return; }
  if (!p.startsWith('/tiles/') || req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(404); res.end(); return; }
  if (localLayer(p)) {
    const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') h.set(k, v);
    const r = await tilesRoute(new Request('https://baza' + p + url.search, { headers: h }), { TILES: bucket }, url, { waitUntil() {} });
    if (r.status !== 404) {
      stats.local++;
      const hd = {}; r.headers.forEach((v, k) => { hd[k] = v; });
      res.writeHead(r.status, hd);
      res.end(r.body ? Buffer.from(await r.arrayBuffer()) : undefined);
      return;
    }
  }
  const x = await remote(p, req.headers.accept);
  if (x && x.status !== 404 && x.status < 500) { stats.remote++; res.writeHead(x.status, { ...x.headers, 'access-control-allow-origin': '*' }); res.end(Buffer.from(x.body)); return; }
  stats.miss++;
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  res.end('nie ma (brak na dysku serwera bazy i brak internetu)');
}

http.createServer((req, res) => { handle(req, res).catch((e) => { if (!res.headersSent) res.writeHead(500); res.end(String(e && e.message || e)); }); })
  .listen(PORT, '127.0.0.1', () => console.log(`kafle: ${DIR} → http://127.0.0.1:${PORT} (zapas: ${API})`));
