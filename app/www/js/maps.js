/* MeSAR — podkłady i warstwy mapy, zapis kafelków offline.
 *
 * Podkłady: OpenStreetMap, mapa topograficzna GUGiK, ortofotomapa GUGiK (standard i wysoka rozdzielczość),
 * OpenTopoMap, Mapy.com turystyczna (wymaga własnego klucza API), bez podkładu.
 * Nakładki: cieniowanie terenu (NMT GUGiK), działki ewidencyjne (KIEG), Bank Danych o Lasach (oddziały i drogi leśne,
 * mapa turystyczna z parkingami i wiatami, zakazy wstępu), hydranty i punkty czerpania wody (OpenStreetMap / Overpass),
 * siatka 250 m / 1 km, radar opadów (RainViewer), repeatery sieci SF6 (stats.meshcoresouth.pl).
 *
 * Offline: każdy obejrzany kafelek trafia do IndexedDB (działa bez sieci w tych samych miejscach).
 * „Pobierz obszar” zapisuje z góry tylko warstwy GUGiK (otwarte dane państwowe). Serwery OSM, OpenTopoMap i Mapy.com
 * zabraniają hurtowego pobierania — dla nich zostaje pamięć obejrzanych kafelków albo własne paczki PMTiles (etap 2). */
import { store } from './util.js';

const L = window.L;
const GUGIK = 'https://mapy.geoportal.gov.pl/wss/service';
const BDL = 'https://mapserver.bdl.lasy.gov.pl/ArcGIS/services'; // Bank Danych o Lasach (usługi OGC, dane publiczne)
const wms = (url, layers, extra = {}) => ({ kind: 'wms', url, opts: { layers, format: 'image/png', transparent: !!extra.transparent, version: '1.3.0', crs: extra.crs || L.CRS.EPSG4326, ...extra } });
export const BASES = {
  osm: { name: 'OpenStreetMap', kind: 'xyz', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, dark: true, attr: '© OpenStreetMap' },
  topo: { name: 'Topograficzna GUGiK', ...wms(`${GUGIK}/img/guest/TOPO/MapServer/WMSServer`, 'Raster'), max: 18, dark: false, gugik: true, attr: 'GUGiK' },
  orto: { name: 'Ortofotomapa', ...wms(`${GUGIK}/PZGIK/ORTO/WMS/StandardResolution`, 'Raster'), max: 19, dark: false, gugik: true, attr: 'GUGiK' },
  ortohr: { name: 'Orto – wysoka rozdz.', ...wms(`${GUGIK}/PZGIK/ORTO/WMS/HighResolution`, 'Raster'), max: 20, dark: false, gugik: true, attr: 'GUGiK' },
  otm: { name: 'OpenTopoMap', kind: 'xyz', url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png', max: 17, dark: true, attr: '© OpenTopoMap (CC-BY-SA)' },
  mapycz: { name: 'Mapy.com turystyczna', kind: 'xyz', url: 'https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey={key}', max: 19, dark: true, needsKey: true, attr: '© Seznam.cz, OpenStreetMap' },
  none: { name: 'Bez podkładu', kind: 'none' },
};
export const OVERLAYS = {
  relief: { name: 'Cieniowanie terenu', ...wms(`${GUGIK}/PZGIK/NMT/GRID1/WMS/ShadedRelief`, 'Raster', { transparent: true, opacity: 0.45 }), gugik: true },
  parcels: { name: 'Działki ewidencyjne', ...wms('https://integracja.gugik.gov.pl/cgi-bin/KrajowaIntegracjaEwidencjiGruntow', 'dzialki,numery_dzialek', { transparent: true, crs: L.CRS.EPSG3857, version: '1.1.1' }), minZoom: 15 },
  grid250: { name: 'Siatka 250 m', kind: 'grid', step: 250 },
  grid1k: { name: 'Siatka 1 km', kind: 'grid', step: 1000 },
  bdl: { name: 'Las: oddziały, drogi (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_BDL/MapServer/WMSServer`, minZoom: 12, opacity: 0.85 },
  bdlTur: { name: 'Las: parkingi, szlaki, wiaty (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_BDL_Mapa_turystyczna/MapServer/WMSServer`, minZoom: 12, opacity: 0.9 },
  bdlZakaz: { name: 'Zakazy wstępu do lasu (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_zakazy_wstepu_do_lasu/MapServer/WMSServer`, minZoom: 9, opacity: 0.6 },
  water: { name: 'Hydranty, punkty czerpania wody', kind: 'water' },
  radar: { name: 'Radar opadów', kind: 'radar' },
  rpt: { name: 'Repeatery SF6', kind: 'rpt' },
};
export const mapCfg = () => store.get('mapcfg', { base: 'osm', over: [] });
export const setMapCfg = (c) => store.set('mapcfg', c);
export const mapyKey = () => store.get('mapyKey', '');

/* ---------- IndexedDB: kafelki ---------- */
let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('mesar-tiles', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('t', mode); const r = fn(t.objectStore('t')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
export const tileGet = (k) => tx('readonly', (s) => s.get(k)).catch(() => null);
export const tilePut = (k, blob) => tx('readwrite', (s) => s.put(blob, k)).catch(() => null);
export const tileCount = () => tx('readonly', (s) => s.count()).catch(() => 0);
export const tileClear = () => tx('readwrite', (s) => s.clear());
const keyOf = (url) => url.replace(/apikey=[^&]+/, 'apikey=');
const natHttp = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
async function fetchTile(url) {
  if (natHttp()) { // w aplikacji natywnej: pobranie przez warstwę natywną (bez ograniczeń CORS serwerów map)
    const r = await natHttp().get({ url, responseType: 'blob' });
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    const ct = (r.headers && (r.headers['Content-Type'] || r.headers['content-type'])) || 'image/png';
    if (!/^image\//.test(ct)) throw new Error('to nie obraz');
    const bin = atob(r.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: ct });
  }
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const b = await r.blob();
  if (!/^image\//.test(b.type) || b.size < 80) throw new Error('to nie obraz');
  return b;
}
/* kafelek: najpierw pamięć, potem sieć (i zapis); bez CORS — zwykły obrazek bez zapisu */
function cachedCreateTile(coords, done) {
  const img = document.createElement('img');
  img.alt = ''; img.setAttribute('role', 'presentation');
  const url = this.getTileUrl(coords), k = keyOf(url);
  (async () => {
    let b = await tileGet(k);
    if (!b && navigator.onLine !== false) { try { b = await fetchTile(url); tilePut(k, b); } catch { b = null; } }
    if (b) { img.onload = () => { URL.revokeObjectURL(img.src); done(null, img); }; img.onerror = () => done(new Error('kafelek'), img); img.src = URL.createObjectURL(b); }
    else { img.onload = () => done(null, img); img.onerror = () => done(new Error('kafelek'), img); img.crossOrigin = ''; img.src = url; }
  })();
  return img;
}
const CachedXYZ = L.TileLayer.extend({ createTile: cachedCreateTile });
const CachedWMS = L.TileLayer.WMS.extend({ createTile: cachedCreateTile });

function makeTileLayer(def, extra = {}) {
  if (def.kind === 'xyz') return new CachedXYZ(def.url.replace('{key}', mapyKey()), { maxZoom: 20, maxNativeZoom: def.max, ...extra });
  if (def.kind === 'wms') return new CachedWMS(def.url, { ...def.opts, maxZoom: 20, maxNativeZoom: def.max || 19, minZoom: def.minZoom || 0, ...extra });
  return null;
}

/* ---------- siatka w metrach (wokół środka widoku) ---------- */
function gridLayer(map, step) {
  const g = L.layerGroup();
  const draw = () => {
    g.clearLayers();
    const z = map.getZoom(); if (step === 250 && z < 14) return; if (step === 1000 && z < 11) return;
    const b = map.getBounds(), c = map.getCenter(), k = 111320, kx = k * Math.cos(c.lat * Math.PI / 180);
    const dLat = step / k, dLon = step / kx;
    const lat0 = Math.floor(b.getSouth() / dLat) * dLat, lon0 = Math.floor(b.getWest() / dLon) * dLon;
    const col = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
    for (let la = lat0; la <= b.getNorth(); la += dLat) L.polyline([[la, b.getWest()], [la, b.getEast()]], { color: col, weight: 1, opacity: 0.45, interactive: false }).addTo(g);
    for (let lo = lon0; lo <= b.getEast(); lo += dLon) L.polyline([[b.getSouth(), lo], [b.getNorth(), lo]], { color: col, weight: 1, opacity: 0.45, interactive: false }).addTo(g);
  };
  g.onAdd = function (m) { L.LayerGroup.prototype.onAdd.call(this, m); m.on('moveend', draw); draw(); };
  g.onRemove = function (m) { m.off('moveend', draw); L.LayerGroup.prototype.onRemove.call(this, m); };
  return g;
}
/* ---------- radar opadów (RainViewer, ostatnia klatka) ---------- */
function radarLayer() {
  const g = L.layerGroup();
  fetch('https://api.rainviewer.com/public/weather-maps.json').then((r) => r.json()).then((j) => {
    const f = j.radar && j.radar.past && j.radar.past[j.radar.past.length - 1];
    if (f) L.tileLayer(`${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0.6, maxNativeZoom: 7, maxZoom: 20 }).addTo(g);
  }).catch(() => {});
  return g;
}
/* ---------- repeatery SF6 ---------- */
let rptCache = null;
function rptLayer() {
  const g = L.layerGroup();
  const put = (list) => {
    const c = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim();
    for (const n of list) if (n.lat && n.lon && /repeat/i.test(n.role || '')) L.circleMarker([n.lat, n.lon], { radius: 4, color: c, weight: 2, fillOpacity: 0.6 }).bindTooltip(`${n.name || '?'}${n.city ? ' · ' + n.city : ''}`, { className: 'mlbox' }).addTo(g);
  };
  if (rptCache) put(rptCache);
  else fetch('https://stats.meshcoresouth.pl/nodes.json?t=' + Date.now()).then((r) => r.json()).then((j) => { rptCache = Array.isArray(j) ? j : j.nodes || []; store.set('rptNodes', rptCache.filter((n) => /repeat/i.test(n.role || '')).map((n) => ({ name: n.name, city: n.city, lat: n.lat, lon: n.lon, role: n.role }))); put(rptCache); })
    .catch(() => { rptCache = store.get('rptNodes', []); put(rptCache); });
  return g;
}

/* ---------- WMS ArcGIS (BDL): nazwy warstw z GetCapabilities (zapamiętane), w razie braku — warstwa „0” ---------- */
async function getText(url) {
  if (natHttp()) { const r = await natHttp().get({ url, responseType: 'text' }); return String(r.data); }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text();
}
function wmsAutoLayer(def) {
  const g = L.layerGroup(), key = 'wmsLayers:' + def.url;
  const add = (layers) => { const l = new CachedWMS(def.url, { layers, format: 'image/png', transparent: true, version: '1.1.1', crs: L.CRS.EPSG3857, maxZoom: 20, minZoom: def.minZoom || 0, opacity: def.opacity ?? 0.8, className: 'ovl' }); g.addLayer(l); };
  const known = store.get(key, null);
  if (known) add(known);
  else getText(def.url + '?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.1.1').then((x) => {
    const doc = new DOMParser().parseFromString(x, 'text/xml');
    const names = [...doc.querySelectorAll('Layer')].filter((l) => !l.querySelector('Layer')).map((l) => l.querySelector(':scope > Name')?.textContent).filter(Boolean);
    const v = names.length ? names.join(',') : '0'; store.set(key, v); add(v);
  }).catch(() => add('0'));
  return g;
}
/* ---------- hydranty i punkty czerpania wody z OpenStreetMap (Overpass), od zbliżenia 13 ---------- */
const waterCache = new Map(); // klucz siatki 0,05° → lista punktów
function waterLayer(map) {
  const g = L.layerGroup();
  const KIND = { fire_hydrant: 'Hydrant', water_tank: 'Zbiornik wody', suction_point: 'Punkt czerpania wody', fire_water_pond: 'Staw ppoż.' };
  const draw = async () => {
    g.clearLayers();
    if (map.getZoom() < 13) return;
    const b = map.getBounds(), S = 0.05, out = [];
    for (let la = Math.floor(b.getSouth() / S) * S; la < b.getNorth(); la += S) for (let lo = Math.floor(b.getWest() / S) * S; lo < b.getEast(); lo += S) {
      const k = la.toFixed(2) + ',' + lo.toFixed(2);
      if (!waterCache.has(k)) {
        const saved = store.get('water:' + k, null);
        if (saved) waterCache.set(k, saved);
        else {
          try {
            const q = `[out:json][timeout:20];node["emergency"~"^(fire_hydrant|water_tank|suction_point|fire_water_pond)$"](${la.toFixed(4)},${lo.toFixed(4)},${(la + S).toFixed(4)},${(lo + S).toFixed(4)});out;`;
            const j = JSON.parse(await getText('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)));
            const pts = (j.elements || []).map((e) => ({ lat: e.lat, lon: e.lon, k: e.tags?.emergency, d: e.tags?.['fire_hydrant:diameter'] || e.tags?.diameter || '', t: e.tags?.['fire_hydrant:type'] || '' }));
            waterCache.set(k, pts); store.set('water:' + k, pts);
          } catch { continue; }
        }
      }
      out.push(...waterCache.get(k));
    }
    const c = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim();
    for (const p of out) L.circleMarker([p.lat, p.lon], { radius: p.k === 'fire_hydrant' ? 4 : 6, color: c, weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(`${KIND[p.k] || p.k}${p.t ? ' · ' + p.t : ''}${p.d ? ' · DN' + p.d : ''}`, { className: 'mlbox' }).addTo(g);
  };
  g.onAdd = function (m) { L.LayerGroup.prototype.onAdd.call(this, m); m.on('moveend', draw); draw(); };
  g.onRemove = function (m) { m.off('moveend', draw); L.LayerGroup.prototype.onRemove.call(this, m); };
  return g;
}

/* ---------- zastosowanie do mapy ---------- */
export function applyLayers(map, holder) {
  for (const l of holder.list || []) map.removeLayer(l);
  holder.list = [];
  const cfg = mapCfg();
  let base = BASES[cfg.base] || BASES.osm;
  if (base.needsKey && !mapyKey()) base = BASES.osm;
  const bl = makeTileLayer(base);
  if (bl) { bl.addTo(map); holder.list.push(bl); }
  document.documentElement.dataset.basemap = base.dark ? 'dark' : 'photo';
  for (const k of cfg.over || []) {
    const d = OVERLAYS[k]; if (!d) continue;
    const l = d.kind === 'grid' ? gridLayer(map, d.step) : d.kind === 'radar' ? radarLayer() : d.kind === 'rpt' ? rptLayer() : d.kind === 'wmsauto' ? wmsAutoLayer(d) : d.kind === 'water' ? waterLayer(map) : makeTileLayer(d, { opacity: d.opts.opacity ?? 0.8, className: 'ovl' });
    if (l) { l.addTo(map); holder.list.push(l); }
  }
}

/* ---------- pobieranie obszaru offline (tylko GUGiK) ---------- */
const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z); };
export function tilesFor(bounds, zmin, zmax) {
  const out = [];
  for (let z = zmin; z <= zmax; z++) {
    const x0 = lon2x(bounds.w, z), x1 = lon2x(bounds.e, z), y0 = lat2y(bounds.n, z), y1 = lat2y(bounds.s, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ x, y, z });
  }
  return out;
}
export const OFFLINE_KEYS = ['topo', 'orto', 'relief'];
export async function downloadArea(center, radiusKm, keys, onProgress) {
  const k = 111.32, kx = k * Math.cos(center.lat * Math.PI / 180);
  const b = { n: center.lat + radiusKm / k, s: center.lat - radiusKm / k, w: center.lon - radiusKm / kx, e: center.lon + radiusKm / kx };
  const tiles = tilesFor(b, 12, 17);
  // ukryta mapa 1×1 px — warstwa liczy adresy kafelków tak samo jak na zwykłej mapie (te same klucze w pamięci)
  const div = document.createElement('div'); div.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px';
  document.body.appendChild(div);
  const fake = L.map(div, { zoomControl: false, attributionControl: false }).setView([center.lat, center.lon], 1);
  const jobs = [];
  for (const key of keys) {
    const def = BASES[key] || OVERLAYS[key]; if (!def || !def.gugik) continue;
    const lyr = makeTileLayer(def); lyr.addTo(fake);
    for (const t of tiles) { const c = L.point(t.x, t.y); c.z = t.z; jobs.push(lyr.getTileUrl(c)); }
    fake.removeLayer(lyr);
  }
  fake.remove(); div.remove();
  const total = jobs.length;
  let done = 0, ok = 0, fail = 0;
  const run = async () => {
    while (jobs.length) {
      const url = jobs.shift();
      if (!(await tileGet(keyOf(url)))) { try { await tilePut(keyOf(url), await fetchTile(url)); ok++; } catch { fail++; } } else ok++;
      done++; onProgress && onProgress(done, total, fail);
    }
  };
  await Promise.all([run(), run(), run(), run()]);
  return { ok, fail, total };
}
export const estimateTiles = (radiusKm, keys) => tilesFor({ n: 50 + radiusKm / 111.32, s: 50 - radiusKm / 111.32, w: 19 - radiusKm / 71.6, e: 19 + radiusKm / 71.6 }, 12, 17).length * keys.length;
