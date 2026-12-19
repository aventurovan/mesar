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

/* Worker używa caches.default (pamięć Cloudflare) — tu pamięć w RAM (LRU do ~256 MB): gotowe kafelki BDOT (sklejone z części
 * województw) i katalogi paczek PMTiles. Bez niej każdy kafelek BDOT był składany od nowa (diagnostyka 19.12.2026: średnio 1,6 s). */
const MEM_MAX = +(process.env.KAFLE_MEM_MB || 256) * 1024 * 1024;
const mem = new Map(); let memB = 0;
const memKey = (r) => (typeof r === 'string' ? r : r.url);
globalThis.caches = { default: {
  async match(r) {
    const k = memKey(r), e = mem.get(k);
    if (!e) return undefined;
    mem.delete(k); mem.set(k, e);   // na koniec kolejki (ostatnio użyty)
    return new Response(e.status === 204 ? null : e.body.slice(), { status: e.status, headers: e.headers });
  },
  async put(r, res) {
    const k = memKey(r), body = new Uint8Array(await res.arrayBuffer());
    const old = mem.get(k); if (old) { memB -= old.body.byteLength; mem.delete(k); }
    if (body.byteLength > MEM_MAX / 8) return;
    const headers = {}; res.headers.forEach((v, n) => { headers[n] = v; });
    mem.set(k, { body, status: res.status, headers }); memB += body.byteLength;
    while (memB > MEM_MAX && mem.size) { const [k0, e0] = mem.entries().next().value; mem.delete(k0); memB -= e0.body.byteLength; }
  },
} };

/* kosz „R2” na dysku: get(klucz, { range }) → obiekt jak w R2 (body, arrayBuffer, json, text, etag) */
const fds = new Map();   // otwarte pliki (paczki PMTiles czytane wiele razy)
async function openFile(p) {
  let h = fds.get(p);
  if (h) return h;
  const fd = await fsp.open(p, 'r'), st = await fd.stat();
  h = { fd, size: st.size, etag: `${st.size}-${Math.floor(st.mtimeMs)}` };
  fds.set(p, h);
  if (fds.size > 300) { const [k, v] = fds.entries().next().value; fds.delete(k); setTimeout(() => v.fd.close().catch(() => {}), 30e3); }   // zamknięcie z opóźnieniem — trwające odczyty nie dostają „bad file descriptor”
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
    if (`${st.size}-${Math.floor(st.mtimeMs)}` !== h.etag) { fds.delete(p); const old = h.fd; setTimeout(() => old.close().catch(() => {}), 30e3); h = await openFile(p); }   // plik podmieniony przez kopię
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
let netDownUntil = 0, netErr = '';
async function remote(p, accept) {
  if (Date.now() < netDownUntil) return null;
  try {
    const r = await fetch(API + p, { headers: { 'accept-encoding': 'identity', ...(accept ? { accept } : {}) }, signal: AbortSignal.timeout(6000) });
    const body = new Uint8Array(await r.arrayBuffer());
    const h = {}; for (const k of ['content-type', 'cache-control']) { const v = r.headers.get(k); if (v) h[k] = v; }
    return { status: r.status, headers: h, body };
  } catch (e) { netDownUntil = Date.now() + 60e3; netErr = `${API}: ${e && e.message || e}`; return null; }
}

/* 19.12.2026: kafelek poza naszymi paczkami (np. mapa „Miasto” poza powiatem) — serwer bazy sam bierze go ze źródła
 * (OpenStreetMap z nagłówkiem aplikacji, GUGiK WMS) i zapisuje w pamięci na dysku (/cache), żeby potem był też bez internetu.
 * Przeglądarka z adresu w sieci lokalnej dostaje od OSM 403, serwer z poprawnym User-Agent — nie. */
const CACHE = path.resolve(process.env.KAFLE_CACHE || '/cache');
const UA = 'MeSAR-serwer-bazy/1.0 (+https://mesar.pl; kontakt@mesar.pl)';
const TILE_RE = /^\/tiles\/(orto|topo|mapa|nmt)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(jpg|png)$/;
const GUGIK = 'https://mapy.geoportal.gov.pl/wss/service';
function wmsUrl(base, z, x, y, fmt) {
  const O = 20037508.342789244, size = 2 * O / 2 ** z, minx = -O + x * size, maxy = O - y * size;
  return `${base}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=Raster&STYLES=&CRS=EPSG:3857&BBOX=${minx},${maxy - size},${minx + size},${maxy}&WIDTH=256&HEIGHT=256&FORMAT=${fmt}`;
}
const ZRODLA = {
  mapa: (z, x, y) => z <= 19 && `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  orto: (z, x, y) => z <= 19 && wmsUrl(`${GUGIK}/PZGIK/ORTO/WMS/StandardResolution`, z, x, y, 'image/jpeg'),
  nmt: (z, x, y) => z <= 15 && `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,   // wysokość poza paczkami NMT (np. z ≤ 10): Mapzen Terrarium (AWS), ten sam zapas co w aplikacji
  topo: (z, x, y) => z <= 18 && wmsUrl(`${GUGIK}/img/guest/TOPO/MapServer/WMSServer`, z, x, y, 'image/jpeg'),
};
let srcDownUntil = {}, srcErr = {};
let srcN = 0; const srcQ = [];   // najwyżej 4 pobrania ze źródła naraz (zasady OSM: bez masowego pobierania)
async function source(layer, z, x, y) {
  if (srcN >= 4) await new Promise((r) => srcQ.push(r));
  srcN++;
  try { return await source1(layer, z, x, y); } finally { srcN--; const n = srcQ.shift(); if (n) n(); }
}
async function source1(layer, z, x, y) {
  const u = ZRODLA[layer] && ZRODLA[layer](z, x, y);
  if (!u || Date.now() < (srcDownUntil[layer] || 0) || Date.now() < netDownUntil) return null;
  try {
    const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'image/*' }, signal: AbortSignal.timeout(8000) });
    const ct = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\//.test(ct)) { srcErr[layer] = `HTTP ${r.status} ${ct}`.trim(); if (r.status === 403 || r.status === 429) srcDownUntil[layer] = Date.now() + 300e3; return null; }
    const body = new Uint8Array(await r.arrayBuffer());
    if (body.byteLength < 80) return null;
    return { ct, body };
  } catch (e) { srcErr[layer] = String(e && e.message || e); srcDownUntil[layer] = Date.now() + 60e3; return null; }
}
const cachePath = (layer, z, x, y, ext) => path.join(CACHE, layer, String(z), String(x), `${y}.${ext}`);
async function cacheGet(f) { try { return await fsp.readFile(f); } catch { return null; } }
let cacheOk = true;
async function cachePut(f, body) {
  if (!cacheOk) return;
  try { await fsp.mkdir(path.dirname(f), { recursive: true }); await fsp.writeFile(f + '.tmp', body); await fsp.rename(f + '.tmp', f); stats.zapisane++; }
  catch (e) { cacheOk = false; srcErr.cache = String(e && e.message || e); }
}

/* statystyki do diagnostyki (panel serwera, aplikacja: Warstwy → Diagnostyka map) */
const stats = { local: 0, cache: 0, remote: 0, zrodlo: 0, miss: 0, zapisane: 0, start: Date.now() };
const warstwy = {};   // warstwa → { dysk, pamiec, api, zrodlo, brak, ms }
const ostatnieBraki = [];
function licz(p, co, ms) {
  const w = (p.match(/^\/tiles\/([a-z0-9_]+)\//) || [])[1] || '?';
  const s = warstwy[w] ||= { dysk: 0, pamiec: 0, api: 0, zrodlo: 0, brak: 0, ms: 0, n: 0 };
  s[co]++; s.ms += ms; s.n++;
  if (co === 'brak') { ostatnieBraki.unshift({ p, kiedy: new Date().toISOString() }); ostatnieBraki.length = Math.min(ostatnieBraki.length, 20); }
}
function send(res, status, hd, body, zr, t0, p) {
  const ms = Date.now() - t0;
  res.writeHead(status, { ...hd, 'x-mesar-zrodlo': zr, 'server-timing': `kafle;dur=${ms};desc="${zr}"`, 'access-control-expose-headers': 'x-mesar-zrodlo, server-timing' });
  res.end(body);
  licz(p, zr, ms);
}

function stan() {
  const w = {}; for (const [k, v] of Object.entries(warstwy)) w[k] = { ...v, ms: v.n ? Math.round(v.ms / v.n) : 0 };
  return { ...stats, ram: { kafle: mem.size, mb: Math.round(memB / 1048576) }, dir: DIR, cacheDir: CACHE, cacheOk, netDown: Date.now() < netDownUntil, netErr, srcErr, srcDown: Object.fromEntries(Object.entries(srcDownUntil).filter(([, t]) => t > Date.now()).map(([k, t]) => [k, Math.round((t - Date.now()) / 1000)])), warstwy: w, ostatnieBraki };
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://baza');
  const p = url.pathname, t0 = Date.now();
  if (p === '/kafle-stan' || p === '/tiles/_stan') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(stan())); return; }
  if (!p.startsWith('/tiles/') || req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(404); res.end(); return; }
  /* 19.12.2026: OSM wektorowa (Protomaps) — cały plik PMTiles z dysku, przeglądarka czyta kawałki zapytaniami Range */
  const pm = p.match(/^\/tiles\/osmv\/([a-z0-9_-]{1,40}\.pmtiles)$/);
  if (pm) {
    const f = safe('osmv/' + pm[1]); let h;
    try { h = f && await openFile(f); } catch { h = null; }
    if (!h) return send(res, 404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }, 'nie ma pliku OSM wektorowej na dysku serwera bazy (zadanie „mapy”)', 'brak', t0, p);
    const rg = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const base = { 'content-type': 'application/octet-stream', 'accept-ranges': 'bytes', etag: `"${h.etag}"`, 'cache-control': 'public, max-age=3600' };
    if (!rg) { if (req.method === 'HEAD') return send(res, 200, { ...base, 'content-length': h.size }, undefined, 'dysk', t0, p); return send(res, 416, base, 'tylko zapytania Range', 'brak', t0, p); }
    const a = +rg[1], b = Math.min(rg[2] ? +rg[2] : h.size - 1, h.size - 1, a + 16 * 1024 * 1024 - 1);
    if (a >= h.size || b < a) return send(res, 416, { ...base, 'content-range': `bytes */${h.size}` }, undefined, 'brak', t0, p);
    const o = await bucket.get('osmv/' + pm[1], { range: { offset: a, length: b - a + 1 } });
    return send(res, 206, { ...base, 'content-range': `bytes ${a}-${b}/${h.size}`, 'content-length': b - a + 1 }, Buffer.from(o.body.buffer, o.body.byteOffset, o.body.byteLength), 'dysk', t0, p);
  }
  const lok = localLayer(p);
  if (lok) {
    const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') h.set(k, v);
    const r = await tilesRoute(new Request('https://baza' + p + url.search, { headers: h }), { TILES: bucket }, url, { waitUntil() {} });
    if (r.status !== 404) {
      stats.local++;
      const hd = {}; r.headers.forEach((v, k) => { hd[k] = v; });
      return send(res, r.status, hd, r.body ? Buffer.from(await r.arrayBuffer()) : undefined, 'dysk', t0, p);
    }
  }
  const m = p.match(TILE_RE);
  const cf = m && cachePath(m[1], +m[2], +m[3], +m[4], m[5]);
  if (cf) {
    const b = await cacheGet(cf);
    if (b) { stats.cache++; return send(res, 200, { 'content-type': m[5] === 'png' ? 'image/png' : 'image/jpeg', 'cache-control': 'public, max-age=604800', 'access-control-allow-origin': '*' }, b, 'pamiec', t0, p); }
  }
  const x = lok && m ? null : await remote(p, req.headers.accept);   // warstwa jest na dysku = ta sama co w R2 — api.mesar.pl też jej tu nie ma
  if (x && x.status !== 404 && x.status < 500) {
    stats.remote++;
    if (cf && x.status === 200 && /^image\//.test(x.headers['content-type'] || '')) cachePut(cf, x.body);
    return send(res, x.status, { ...x.headers, 'access-control-allow-origin': '*' }, Buffer.from(x.body), 'api', t0, p);
  }
  if (m) {
    const s = await source(m[1], +m[2], +m[3], +m[4]);
    if (s) {
      stats.zrodlo++;
      if (cf) cachePut(cf, s.body);
      return send(res, 200, { 'content-type': s.ct, 'cache-control': 'public, max-age=604800', 'access-control-allow-origin': '*' }, Buffer.from(s.body), 'zrodlo', t0, p);
    }
  }
  stats.miss++;
  send(res, 404, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }, 'nie ma (brak na dysku serwera bazy i brak internetu)', 'brak', t0, p);
}

http.createServer((req, res) => { handle(req, res).catch((e) => {
  stats.bledy = (stats.bledy || 0) + 1; ostatnieBraki.unshift({ p: req.url, kiedy: new Date().toISOString(), blad: String(e && e.message || e) }); ostatnieBraki.length = Math.min(ostatnieBraki.length, 20);
  if (!res.headersSent) res.writeHead(500, { 'x-mesar-zrodlo': 'blad' }); res.end(String(e && e.message || e)); }); })
  .listen(PORT, '127.0.0.1', () => { console.log(`kafle: ${DIR} → http://127.0.0.1:${PORT} (zapas: ${API})`); rozgrzej().catch(() => {}); });

/* po starcie: nagłówki i katalogi wszystkich paczek BDOT do pamięci (pierwszy kafelek po restarcie nie czeka sekund) */
async function rozgrzej() {
  if (!has('tiles/bdot/manifest.json')) return;
  const t0 = Date.now();
  const M = JSON.parse(await (await bucket.get('tiles/bdot/manifest.json')).text());
  let n = 0;
  for (const w of Object.values(M.woj || {})) for (const part of w.parts || []) {
    if (!part.bounds) continue;
    const [a, b, c, d] = part.bounds, lon = (a + c) / 2, lat = (b + d) / 2, z = 12;
    const x = Math.floor((lon + 180) / 360 * 2 ** z), r = lat * Math.PI / 180, y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z);
    try { await tilesRoute(new Request(`https://baza/tiles/bdot/${z}/${x}/${y}.pbf`, { headers: { 'accept-encoding': 'gzip' } }), { TILES: bucket }, new URL(`https://baza/tiles/bdot/${z}/${x}/${y}.pbf`), { waitUntil() {} }); n++; } catch { /* dalej */ }
  }
  stats.rozgrzane = { czesci: n, ms: Date.now() - t0 };
  console.log(`kafle: rozgrzane ${n} części BDOT w ${Date.now() - t0} ms`);
}
