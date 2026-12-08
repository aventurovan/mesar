/* MeSAR — własne podkłady (ortofotomapa i mapa topograficzna GUGiK dla obszaru działania grupy), z paczek PMTiles w R2.
 *   GET /tiles/<warstwa>/<z>/<x>/<y>.jpg   → kafelek (404 poza obszarem)
 *   warstwy: cop (wysokość Copernicus GLO-30 DSM dla całej Polski, png, paczki z8 — „Wysokość Copernicus na serwer”), nmt (wysokość Terrarium z NMT GUGiK, png — „Wysokość NMT na serwer”), orto, topo (GUGiK, jpg) i mapa (standardowa mapa OpenStreetMap, png — workflow „Mapa OSM na serwer”), doly (zagłębienia terenu z NMT, png — „Zagłębienia terenu na serwer”)
 *   GET /tiles/<warstwa>/manifest.json     → obszar, przybliżenia, lista paczek
 * Paczki tworzy tools/tiles/harvest.py w workflow „Podkłady na serwer” (z12 → paczka 12-x-y.pmtiles, niżej → base.pmtiles).
 * Dane GUGiK są otwarte („dowolne wykorzystanie”); kafelki są publiczne, z długim cache. */
import { PMTiles } from 'pmtiles';
import { R2Source } from './r2src.js';
import { bdotRoute } from './bdot.js';

const SHARD = 12;
const LAYER_RE = /^\/tiles\/(orto|topo|mapa|doly|nmt|cop)\/(?:(manifest\.json)|(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.(jpg|jpeg|png))$/;
const cors = { 'Access-Control-Allow-Origin': '*' };
const files = new Map();   // klucz R2 → PMTiles (nagłówek i katalog w pamięci Workera)


const OSM_RE = /^\/tiles\/osm\/([a-z0-9_]{1,32})\.json$/;   // kategorie obiektów oraz sieć dróg: drogi, drogi_<x>_<y>
const TEREN_RE = /^\/tiles\/teren\/(?:(manifest)\.json|(\d{1,5})_(\d{1,5})\.bin)$/;   // paczka „Teren” (workflow „Teren na serwer”): wysokość + pokrycie, siatka z13
export async function tilesRoute(req, env, url, ctx) {
  if (url.pathname.startsWith('/tiles/bdot/')) return (await bdotRoute(req, env, url, ctx)) || new Response('nie ma', { status: 404, headers: cors });
  const tm = url.pathname.match(TEREN_RE);
  if (tm) {
    const o = env.TILES && await env.TILES.get(tm[1] ? 'teren/manifest.json' : `teren/${tm[2]}_${tm[3]}.bin.gz`);
    if (!o) return new Response('poza obszarem', { status: 404, headers: { ...cors, 'cache-control': 'public, max-age=600' } });
    return tm[1] ? new Response(o.body, { headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } })
      : new Response(o.body, { encodeBody: 'manual', headers: { ...cors, 'content-type': 'application/octet-stream', 'content-encoding': 'gzip', 'cache-control': 'public, max-age=86400' } });
  }
  const om = url.pathname.match(OSM_RE);
  if (om) { // obiekty OSM dla obszaru grupy (workflow „Obiekty OSM na serwer”), gzip
    const o = env.TILES && await env.TILES.get(`osm/${om[1]}.json.gz`);
    if (!o) return new Response('{}', { status: 404, headers: { ...cors, 'content-type': 'application/json' } });
    return new Response(o.body, { encodeBody: 'manual', headers: { ...cors, 'content-type': 'application/json', 'content-encoding': 'gzip', 'cache-control': 'public, max-age=3600' } });
  }
  const m = url.pathname.match(LAYER_RE);
  if (!m || !env.TILES) return new Response('nie ma takiego kafelka', { status: 404, headers: cors });
  const layer = m[1];
  if (m[2]) {
    const o = await env.TILES.get(`tiles/${layer}/manifest.json`);
    return o ? new Response(o.body, { headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } }) : new Response('{}', { status: 404, headers: { ...cors, 'content-type': 'application/json' } });
  }
  const cache = caches.default;
  const hit = await cache.match(req); if (hit) return hit;
  const z = +m[3], x = +m[4], y = +m[5];
  const sh = layer === 'cop' ? 8 : SHARD;   // cop: wysokość Copernicus dla całej Polski w paczkach z8 (przybliżenia 8…12) — tools/tiles/cop.py
  const key = z < sh ? `tiles/${layer}/base.pmtiles` : `tiles/${layer}/${sh}-${x >> (z - sh)}-${y >> (z - sh)}.pmtiles`;
  let p = files.get(key);
  if (!p) { p = new PMTiles(new R2Source(env.TILES, key)); files.set(key, p); if (files.size > 200) files.delete(files.keys().next().value); }
  let t;
  try { t = await p.getZxy(z, x, y); } catch { files.delete(key); t = null; }
  if (!t || !t.data) return new Response('poza obszarem', { status: 404, headers: { ...cors, 'cache-control': 'public, max-age=3600' } });
  const res = new Response(t.data, { headers: { ...cors, 'content-type': m[6] === 'png' ? 'image/png' : 'image/jpeg', 'cache-control': 'public, max-age=2592000, immutable' } });
  ctx && ctx.waitUntil(cache.put(req, res.clone()));
  return res;
}
