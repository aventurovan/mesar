/* MeSAR — dron z pełną telemetrią (DJI Cloud API przez serwer bazy; w demo symulowany):
 * kadr kamery rzutowany na teren, obszar obejrzany przez kamerę, pokrycie sektora, obraz z kamery (w demo poglądowy) i dron w 3D.
 * Dron z samym Remote ID (bez gimbala) nie ma kadru — wtedy te funkcje nic nie rysują.
 * Kadr liczony dla płaskiego terenu na wysokości drona nad terenem (agl); docelowo serwer bazy przetnie go z NMT. */

const R = Math.PI / 180;
/* stan okna kamery u dowódcy; heat — punkty ciepła widoczne w obrazie poglądowym (w demo ustawia je samouczek) */
export const camState = { heat: [], hot: null, closed: false, mac: null };
const mPerLat = 110540, mPerLon = (lat) => 111320 * Math.cos(lat * R);
const toLL = (lat0, lon0, e, n) => [lat0 + n / mPerLat, lon0 + e / mPerLon(lat0)];
const toM = (lat0, lon0, lat, lon) => [(lon - lon0) * mPerLon(lat0), (lat - lat0) * mPerLat];

/* czy dron ma dane kamery */
export const hasCam = (d) => d && isFinite(d.gp) && isFinite(d.gy) && isFinite(d.agl) && d.agl > 2;

/* promień kamery przez punkt obrazu (u, v w −1…1, v=1 u góry kadru) → punkt na ziemi w metrach od drona [e, n] albo null (nad horyzontem) */
function ray(d, u, v) {
  const p = d.gp * R, y = d.gy * R, th = Math.tan((d.hfov || 61) * R / 2), tv = Math.tan((d.vfov || 48) * R / 2);
  const f = [Math.cos(p), Math.sin(p)], up = [-Math.sin(p), Math.cos(p)];   // [poziomo w przód, w górę]
  const al = f[0] + v * tv * up[0], z = f[1] + v * tv * up[1], rt = u * th;
  if (z >= -1e-3) return null;
  const t = d.agl / -z, a = Math.min(t * al, 2000), r = t * rt;
  return [a * Math.sin(y) + r * Math.cos(y), a * Math.cos(y) - r * Math.sin(y)];
}
/* kadr na ziemi: [[lat, lon] ×4] (dół-lewo, dół-prawo, góra-prawo, góra-lewo) */
export function footprint(d) {
  if (!hasCam(d)) return null;
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ray(d, u, v));
  if (pts.some((p) => !p)) return null;
  return pts.map(([e, n]) => toLL(d.lat, d.lon, e, n));
}
/* punkt obrazu (u, v) → [lat, lon] na ziemi (kliknięcie w obraz z kamery) */
export function groundAt(d, u, v) { const p = hasCam(d) && ray(d, u, v); return p ? toLL(d.lat, d.lon, p[0], p[1]) : null; }

/* zapamiętanie kadru do „obszaru obejrzanego” (co ~20 m albo zmianę kierunku kamery) */
export function addCover(d) {
  const fp = footprint(d); if (!fp) return;
  d.cov ||= [];
  const l = d.cov[d.cov.length - 1];
  if (l && Math.abs(l.lat - d.lat) * mPerLat + Math.abs(l.lon - d.lon) * mPerLon(d.lat) < 20 && Math.abs(l.gy - d.gy) < 10) return;
  d.cov.push({ lat: d.lat, lon: d.lon, gy: d.gy, fp });
  if (d.cov.length > 800) d.cov.splice(0, d.cov.length - 800);
}
const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
/* ile procent wielokąta (punkty {lat, lon}) widziała kamera — siatka 28×28 punktów */
export function coverPct(d, pts) {
  if (!d.cov || !d.cov.length || !pts || pts.length < 3) return 0;
  const lat0 = pts[0].lat, lon0 = pts[0].lon, P = pts.map((p) => toM(lat0, lon0, p.lat, p.lon));
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys);
  const C = d.cov.map((c) => c.fp.map(([la, lo]) => toM(lat0, lon0, la, lo)));
  let n = 0, k = 0;
  for (let i = 0; i < 28; i++) for (let j = 0; j < 28; j++) {
    const x = x1 + ((i + 0.5) / 28) * (x2 - x1), y = y1 + ((j + 0.5) / 28) * (y2 - y1);
    if (!inPoly(x, y, P)) continue; n++;
    if (C.some((q) => inPoly(x, y, q))) k++;
  }
  return n ? Math.round((k / n) * 100) : 0;
}

/* ---------- warstwy MapLibre: obszar obejrzany, kadr, dron w 3D ---------- */
const ring = (fp) => { const r = fp.map(([la, lo]) => [lo, la]); r.push(r[0]); return r; };
function box(lat, lon, m) { const h = m / 2; return [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map(([e, n]) => { const [a, b] = toLL(lat, lon, e, n); return [b, a]; }); }
/* prostokąt l×w (m) obrócony o kąt (°, od północy) wokół punktu przesuniętego o (de, dn) */
function bar(lat, lon, l, w, ang, de = 0, dn = 0) {
  const a = ang * R, c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2], [-w / 2, -l / 2]].map(([x, y]) => { const e = de + x * c + y * s, n = dn - x * s + y * c; const [p, q] = toLL(lat, lon, e, n); return [q, p]; });
}
export function glDrones(map, list, on3d) {
  const gl = map && map.gl; if (!gl || !map._ready) return;
  const FC = (f) => ({ type: 'FeatureCollection', features: f });
  const cov = [], fp = [], d3 = [];
  for (const d of list) {
    if (!hasCam(d) || Date.now() - d.seen > 60e3) continue;
    for (const c of d.cov || []) cov.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring(c.fp)] }, properties: {} });
    const f = footprint(d); if (f) fp.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring(f)] }, properties: {} });
    if (on3d) {
      // dron w powiększeniu (×4, żeby był widoczny z daleka): krzyż ramion, cztery wirniki, kadłub; pod nim pionowa linia do ziemi
      const hd = isFinite(d.dir) ? d.dir : d.gy || 0, A2 = d.agl;
      for (const ang of [hd + 45, hd - 45]) d3.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [bar(d.lat, d.lon, 44, 5, ang)] }, properties: { b: A2 - 2, h: A2 + 1, c: '#e8e8e0' } });
      for (const k of [45, 135, 225, 315]) { const a = (hd + k) * R; d3.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [bar(d.lat, d.lon, 12, 12, hd, 22 * Math.sin(a), 22 * Math.cos(a))] }, properties: { b: A2 + 1, h: A2 + 2.5, c: '#22c55e' } }); }
      d3.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [bar(d.lat, d.lon, 14, 10, hd)] }, properties: { b: A2 - 4, h: A2 + 3, c: '#3b82f6' } });
      d3.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [box(d.lat, d.lon, 1.6)] }, properties: { b: 0, h: A2 - 4, c: '#22d3ee' } });
    }
  }
  const put = (id, data, layers) => {
    if (gl.getSource(id)) gl.getSource(id).setData(data);
    else { gl.addSource(id, { type: 'geojson', data }); for (const l of layers) gl.addLayer({ ...l, source: id }); }
  };
  try {
    put('dr-cov', FC(cov), [{ id: 'dr-cov', type: 'fill', paint: { 'fill-color': '#22d3ee', 'fill-opacity': 0.09 } }]);
    put('dr-fp', FC(fp), [{ id: 'dr-fp', type: 'fill', paint: { 'fill-color': '#22d3ee', 'fill-opacity': 0.32 } }, { id: 'dr-fpl', type: 'line', paint: { 'line-color': '#22d3ee', 'line-width': 2.5 } }]);
    put('dr-3d', FC(d3), [{ id: 'dr-3d', type: 'fill-extrusion', paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.9 } }]);
    for (const id of ['dr-cov', 'dr-fp', 'dr-fpl', 'dr-3d']) if (gl.getLayer(id)) gl.moveLayer(id);   // nad podkładem i nakładkami (podkład mógł się zmienić)
  } catch (e) { /* styl jeszcze się ładuje */ }
}

/* ---------- obraz z kamery (poglądowy, w demo): termowizja „biały = ciepły” ----------
 * Każdy blok obrazu to promień kamery na ziemię; jasność z szumu terenu w tym miejscu, więc obraz przesuwa się zgodnie z lotem.
 * heat: punkty ciepła [{lat, lon}] (w demo osoba albo zwierzę). Zwraca środek wykrytego punktu ciepła w obrazie {x, y, lat, lon} albo null. */
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t);
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi); const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), e = hash(xi + 1, yi + 1); return a + (b - a) * xf + (c - a) * yf + (a - b - c + e) * xf * yf; }
export function drawCam(cv, d, heat = [], origin) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, B = 4, nx = Math.ceil(W / B), ny = Math.ceil(H / B);
  const o = origin || { lat: d.lat, lon: d.lon };
  const hm = heat.map((h) => toM(o.lat, o.lon, h.lat, h.lon));
  const [de, dn] = toM(o.lat, o.lon, d.lat, d.lon);
  let hx = 0, hy = 0, hn = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = ((i + 0.5) / nx) * 2 - 1, v = 1 - ((j + 0.5) / ny) * 2, g = ray(d, u, v);
    let c;
    if (!g) c = 40;
    else {
      const e = de + g[0], n = dn + g[1];
      c = 70 + 70 * vnoise(e / 9, n / 9) + 40 * vnoise(e / 2.5, n / 2.5) + 25 * Math.random();
      for (const [he, hn2] of hm) { const r = Math.hypot(e - he, n - hn2); if (r < 4.5) { c = 255 - r * 9; hx += i * B; hy += j * B; hn++; } }
    }
    ctx.fillStyle = `rgb(${c | 0},${c | 0},${c | 0})`; ctx.fillRect(i * B, j * B, B, B);
  }
  if (hn) { const x = hx / hn + B / 2, y = hy / hn + B / 2, g2 = ctx.createRadialGradient(x, y, 0, x, y, 11); g2.addColorStop(0, '#fff'); g2.addColorStop(0.55, 'rgba(240,240,240,.9)'); g2.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); }
  const gr = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  if (!hn) return null;
  const x = hx / hn + B / 2, y = hy / hn + B / 2, p = groundAt(d, (x / W) * 2 - 1, 1 - (y / H) * 2);
  return p ? { x, y, lat: p[0], lon: p[1] } : null;
}
