/* MeSAR — mapa wektorowa BDOT10k (workflow „Mapa BDOT10k na serwer”, tools/tiles/bdot.py).
 *   GET /tiles/bdot/manifest.json        → { woj: { "24": { nazwa, parts: [{ file, bounds }], built, bytes } } }
 *   GET /tiles/bdot/raport-<woj>.json    → pola i liczność klas z paczek (do stylu i modelu „Teren”)
 *   GET /tiles/bdot/<z>/<x>/<y>.pbf      → kafelek MVT (gzip); z kilku województw naraz — sklejany (warstwy o tej samej nazwie łączone)
 * W obrębie województwa części pliku mogą mieć wspólny kafelek na granicy (pmtiles extract kopiuje całe kafelki) — bierzemy pierwszy. */
import { PMTiles } from 'pmtiles';
import { R2Source } from './r2src.js';

const RE = /^\/tiles\/bdot\/(?:(manifest\.json)|raport-(\d{2})\.json|(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.pbf)$/;
const cors = { 'Access-Control-Allow-Origin': '*' };
const files = new Map();
let man = null, manAt = 0;

async function manifest(env) {
  if (man && Date.now() - manAt < 600e3) return man;
  const o = await env.TILES.get('tiles/bdot/manifest.json');
  man = o ? await o.json() : { woj: {} }; manAt = Date.now();
  return man;
}
const tileBox = (z, x, y) => { const n = 2 ** z, lon = (v) => (v / n) * 360 - 180, lat = (v) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI; return [lon(x), lat(y + 1), lon(x + 1), lat(y)]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
function pm(env, key) {
  let p = files.get(key);
  if (!p) { p = new PMTiles(new R2Source(env.TILES, key)); files.set(key, p); if (files.size > 120) files.delete(files.keys().next().value); }
  return p;
}

/* ---- minimalny protobuf: odczyt pól i sklejanie warstw MVT ---- */
function varint(b, p) { let v = 0, s = 0, c; do { c = b[p.i++]; v += (c & 0x7f) * 2 ** s; s += 7; } while (c & 0x80); return v; }
function fields(b) {   // [{ n, w, v (liczba) | d (Uint8Array) }]
  const out = [], p = { i: 0 };
  while (p.i < b.length) {
    const t = varint(b, p), n = Math.floor(t / 8), w = t & 7;
    if (w === 0) out.push({ n, w, v: varint(b, p) });
    else if (w === 2) { const l = varint(b, p); out.push({ n, w, d: b.subarray(p.i, p.i + l) }); p.i += l; }
    else if (w === 5) { out.push({ n, w, d: b.subarray(p.i, p.i + 4) }); p.i += 4; }
    else if (w === 1) { out.push({ n, w, d: b.subarray(p.i, p.i + 8) }); p.i += 8; }
    else throw new Error('protobuf');
  }
  return out;
}
const pv = (v, a) => { while (v >= 0x80) { a.push((v % 0x80) | 0x80); v = Math.floor(v / 0x80); } a.push(v); };
const enc = (fs) => { const a = []; for (const f of fs) { pv(f.n * 8 + f.w, a); if (f.w === 0) pv(f.v, a); else { if (f.w === 2) pv(f.d.length, a); for (const x of f.d) a.push(x); } } return new Uint8Array(a); };
const dec = new TextDecoder();
function merge(tiles) {
  const layers = new Map();   // nazwa → { version, extent, keys[], values[], feats[] }
  for (const t of tiles) for (const lf of fields(t)) {
    if (lf.n !== 3) continue;
    const fs = fields(lf.d), name = dec.decode(fs.find((f) => f.n === 1).d);
    let L = layers.get(name);
    if (!L) { L = { name: fs.find((f) => f.n === 1).d, version: (fs.find((f) => f.n === 15) || { v: 2 }).v, extent: (fs.find((f) => f.n === 5) || { v: 4096 }).v, keys: [], values: [], feats: [] }; layers.set(name, L); }
    const k0 = L.keys.length, v0 = L.values.length;
    for (const f of fs) {
      if (f.n === 3) L.keys.push(f.d); else if (f.n === 4) L.values.push(f.d);
      else if (f.n === 2) {
        const ff = fields(f.d).map((x) => {
          if (x.n !== 2) return x;
          const p = { i: 0 }, tags = []; while (p.i < x.d.length) tags.push(varint(x.d, p));
          const a = []; tags.forEach((v, i) => pv(v + (i % 2 ? v0 : k0), a));
          return { n: 2, w: 2, d: new Uint8Array(a) };
        });
        L.feats.push(enc(ff));
      }
    }
  }
  const out = [];
  for (const L of layers.values()) out.push({ n: 3, w: 2, d: enc([{ n: 15, w: 0, v: L.version }, { n: 1, w: 2, d: L.name }, ...L.feats.map((d) => ({ n: 2, w: 2, d })), ...L.keys.map((d) => ({ n: 3, w: 2, d })), ...L.values.map((d) => ({ n: 4, w: 2, d })), { n: 5, w: 0, v: L.extent }]) });
  return enc(out);
}

export async function bdotRoute(req, env, url, ctx) {
  const m = url.pathname.match(RE);
  if (!m || !env.TILES) return null;
  if (m[1] || m[2]) {
    const o = await env.TILES.get(m[1] ? 'tiles/bdot/manifest.json' : `tiles/bdot/raport-${m[2]}.json`);
    return new Response(o ? o.body : '{}', { status: o ? 200 : 404, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
  }
  /* pamięć Cloudflare trzyma kafelek NIESPAKOWANY: odpowiedź z ręcznym gzip (encodeBody: 'manual') wyjęta z cache.match
   * przychodziła jako spakowane bajty bez nagłówka — MapLibre „Unable to parse the tile” (od drugiego pobrania; poprawka 5.12.2026) */
  const cache = caches.default, ck = new Request(req.url.replace(/\?.*$/, '') + '?raw=1');
  const c = await cache.match(ck);
  if (c) return c.status === 204 ? new Response(null, { status: 204, headers: { ...cors, 'cache-control': 'public, max-age=3600' } }) : gzRes(new Uint8Array(await c.arrayBuffer()), req);
  const z = +m[3], x = +m[4], y = +m[5], box = tileBox(z, x, y), M = await manifest(env), got = [];
  for (const w of Object.keys(M.woj || {}).sort()) {
    for (const part of M.woj[w].parts || []) {
      if (!hit(box, part.bounds)) continue;
      const key = `tiles/bdot/${part.file}`;
      let t = null; try { t = await pm(env, key).getZxy(z, x, y); } catch { files.delete(key); }
      if (t && t.data && t.data.byteLength) { got.push(new Uint8Array(t.data)); break; }   // jedno województwo = jedna część
    }
  }
  if (!got.length) return new Response(null, { status: 204, headers: { ...cors, 'cache-control': 'public, max-age=3600' } });
  const body = got.length === 1 ? got[0] : merge(got);
  ctx && ctx.waitUntil(cache.put(ck, new Response(body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400' } })));
  return gzRes(body, req);
}
/* kafelek do przeglądarki: spakowany gzip, gdy klient go przyjmuje (prawie zawsze), inaczej surowy */
async function gzRes(body, req) {
  const h = { ...cors, 'content-type': 'application/x-protobuf', 'cache-control': 'public, max-age=86400' };
  if (!/gzip/.test(req.headers.get('accept-encoding') || '')) return new Response(body, { headers: h });
  const gz = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return new Response(gz, { encodeBody: 'manual', headers: { ...h, 'content-encoding': 'gzip' } });
}
export const _merge = merge;   // do testu
