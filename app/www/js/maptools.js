/* MeSAR — narzędzia mapy dowódcy bez zależności od ekranu: formaty współrzędnych (DD, DMS, UTM, MGRS),
 * sektory-pasy wzdłuż linii (droga, potok, szlak) i statystyki linii pomiaru. Czyste funkcje — testy: app/tests/maptools.test.mjs */

/* ---------- UTM / MGRS (WGS84) ---------- */
const A = 6378137, F = 1 / 298.257223563, K0 = 0.9996, E2 = F * (2 - F), EP2 = E2 / (1 - E2);
const BANDS = 'CDEFGHJKLMNPQRSTUVWXX';
const zoneOf = (lat, lon) => {
  let z = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;                       // Norwegia
  if (lat >= 72 && lat < 84) { if (lon >= 0 && lon < 9) z = 31; else if (lon >= 9 && lon < 21) z = 33; else if (lon >= 21 && lon < 33) z = 35; else if (lon >= 33 && lon < 42) z = 37; }
  return z;
};
export function toUTM(lat, lon, zone = zoneOf(lat, lon)) {
  const p = lat * Math.PI / 180, l0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180, l = lon * Math.PI / 180;
  const N = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = EP2 * Math.cos(p) ** 2, a = Math.cos(p) * (l - l0);
  const M = A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * p - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * p) - (35 * E2 ** 3 / 3072) * Math.sin(6 * p));
  const e = K0 * N * (a + (1 - T + C) * a ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5 / 120) + 500000;
  let n = K0 * (M + N * Math.tan(p) * (a * a / 2 + (5 - T + 9 * C + 4 * C * C) * a ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6 / 720));
  if (lat < 0) n += 10000000;
  return { zone, band: BANDS[Math.max(0, Math.min(20, Math.floor((lat + 80) / 8)))], e, n };
}
export function fromUTM(zone, e, n, south = false) {
  const x = e - 500000, y = south ? n - 10000000 : n, M = y / K0;
  const mu = M / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256)), e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = A / Math.sqrt(1 - E2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = EP2 * Math.cos(p1) ** 2, R1 = A * (1 - E2) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * K0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return { lat: lat * 180 / Math.PI, lon: (zone - 1) * 6 - 180 + 3 + lon * 180 / Math.PI };
}
const COL = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'], ROW = 'ABCDEFGHJKLMNPQRSTUV';
/** MGRS z dokładnością do 1 m: „34U CA 12345 67890” */
export function toMGRS(lat, lon) {
  const u = toUTM(lat, lon), e = Math.floor(u.e), n = Math.floor(u.n);
  const c = COL[(u.zone - 1) % 3][Math.floor(e / 100000) - 1], r = ROW[(Math.floor(n / 100000) + (u.zone % 2 === 0 ? 5 : 0)) % 20];
  const p5 = (v) => String(v % 100000).padStart(5, '0');
  return `${u.zone}${u.band} ${c}${r} ${p5(e)} ${p5(n)}`;
}
export function fromMGRS(txt) {
  const m = String(txt).toUpperCase().replace(/\s+/g, '').match(/^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d{2,10})$/);
  if (!m || m[5].length % 2) return null;
  const zone = +m[1], band = m[2], h = m[5].length / 2, k = 10 ** (5 - h);
  const ci = COL[(zone - 1) % 3].indexOf(m[3]); if (ci < 0) return null;
  const e = (ci + 1) * 100000 + +m[5].slice(0, h) * k + k / 2 * (h < 5 ? 1 : 0);
  let ri = ROW.indexOf(m[4]) - (zone % 2 === 0 ? 5 : 0); if (ri < 0) ri += 20;
  // rząd powtarza się co 2000 km — wybieramy ten, który leży w pasie szerokości litery
  const bandLat = (BANDS.indexOf(band) * 8) - 80, nMin = toUTM(Math.max(bandLat, 0.0001) * (bandLat < 0 ? 0 : 1) || bandLat, (zone - 1) * 6 - 177, zone).n;
  let n = ri * 100000 + +m[5].slice(h) * k + k / 2 * (h < 5 ? 1 : 0);
  while (n < nMin - 100000) n += 2000000;
  return fromUTM(zone, e, n, bandLat < 0);
}
/* ---------- PUWG 1992 (EPSG:2180): odwzorowanie Gaussa-Krügera, południk 19°, skala 0,9993, x = północ − 5 300 000, y = wschód + 500 000.
 * Elipsoida GRS80 ≈ WGS84 (różnica poniżej 1 mm). Zapis jak u Policji, PSP i GOPR: x (północ) przed y (wschód). ---------- */
const K92 = 0.9993, L92 = 19 * Math.PI / 180;
export function toPUWG92(lat, lon) {
  const p = lat * Math.PI / 180, l = lon * Math.PI / 180;
  const N = A / Math.sqrt(1 - E2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = EP2 * Math.cos(p) ** 2, a = Math.cos(p) * (l - L92);
  const M = A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * p - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * p) - (35 * E2 ** 3 / 3072) * Math.sin(6 * p));
  const y = K92 * N * (a + (1 - T + C) * a ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5 / 120) + 500000;
  const x = K92 * (M + N * Math.tan(p) * (a * a / 2 + (5 - T + 9 * C + 4 * C * C) * a ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6 / 720)) - 5300000;
  return { x, y };
}
export function fromPUWG92(x, y) {
  const e = y - 500000, M = (x + 5300000) / K92;
  const mu = M / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256)), e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = A / Math.sqrt(1 - E2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = EP2 * Math.cos(p1) ** 2, R1 = A * (1 - E2) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = e / (N1 * K92);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return { lat: lat * 180 / Math.PI, lon: 19 + lon * 180 / Math.PI };
}
const dms = (v, pos, neg) => { const a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = (mf - m) * 60; return `${v >= 0 ? pos : neg}${d}°${String(m).padStart(2, '0')}'${s.toFixed(1).padStart(4, '0')}"`; };
export const COORD_FMTS = [['dd', 'Stopnie dziesiętne', 'N49.78050, E18.97520'], ['dms', 'Stopnie, minuty, sekundy', 'N49°46\'49.8", E18°58\'30.7"'], ['utm', 'UTM', '34U 354321E 5516789N'], ['mgrs', 'MGRS (wojskowa)', '34U CA 54321 16789'], ['puwg', 'PUWG 1992 (Policja, PSP, GOPR)', 'x 516789  y 497123']];
/** współrzędne w wybranym formacie (do wyświetlenia i podania głosem przez radio) */
export function fmtLL(lat, lon, fmt = 'dd') {
  if (lat == null || lon == null || !isFinite(lat) || !isFinite(lon)) return '—';
  if (fmt === 'dms') return `${dms(lat, 'N', 'S')}, ${dms(lon, 'E', 'W')}`;
  if (fmt === 'utm') { const u = toUTM(lat, lon); return `${u.zone}${u.band} ${Math.round(u.e)}E ${Math.round(u.n)}N`; }
  if (fmt === 'mgrs') return toMGRS(lat, lon);
  if (fmt === 'puwg') { const q = toPUWG92(lat, lon); return `x ${Math.round(q.x)}  y ${Math.round(q.y)}`; }
  return `${lat >= 0 ? 'N' : 'S'}${Math.abs(lat).toFixed(5)}, ${lon >= 0 ? 'E' : 'W'}${Math.abs(lon).toFixed(5)}`;
}
/** UTM „34U 354321E 5516789N” / „34U 354321 5516789” albo MGRS → { lat, lon } albo null */
export function parseGrid(txt) {
  const t = String(txt || '').trim().toUpperCase();
  const u = t.match(/^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{5,7})(?:[.,]\d+)?\s*E?[\s,;]+(\d{6,8})(?:[.,]\d+)?\s*N?$/);
  if (u) { const r = fromUTM(+u[1], +u[3], +u[4], u[2] < 'N'); return Math.abs(r.lat) <= 84 ? r : null; }
  /* PUWG 1992: „x 516789 y 497123”, „x=516789,12 y=497123,4”, „516789 497123” (najpierw x — północ), opcjonalnie z „PUWG”/„1992” */
  const g = t.replace(/PUWG|1992|EPSG:?2180|\(|\)/g, ' ').replace(/^[\s:;,]+/, '').trim().match(/^X?\s*[=:]?\s*(\d{6})(?:[.,]\d+)?[\s,;]+Y?\s*[=:]?\s*(\d{6})(?:[.,]\d+)?$/);
  if (g && +g[1] >= 100000 && +g[1] <= 800000 && +g[2] >= 100000 && +g[2] <= 900000) { const r = fromPUWG92(+g[1], +g[2]); return r.lat > 48 && r.lat < 56 && r.lon > 13 && r.lon < 25 ? r : null; }
  return fromMGRS(t);
}

/* ---------- geometria w metrach wokół punktu (obszar akcji jest mały — rzut równoodległościowy wystarcza) ---------- */
const R = 6371008.8, rad = Math.PI / 180;
const proj = (o) => { const k = Math.cos(o.lat * rad); return { to: (p) => [(p.lon - o.lon) * rad * R * k, (p.lat - o.lat) * rad * R], from: ([x, y]) => ({ lat: o.lat + y / R / rad, lon: o.lon + x / (R * k) / rad }) }; };
export const distM = (a, b) => { const k = Math.cos(((a.lat + b.lat) / 2) * rad); return Math.hypot((b.lon - a.lon) * rad * R * k, (b.lat - a.lat) * rad * R); };
export const bearing = (a, b) => { const k = Math.cos(((a.lat + b.lat) / 2) * rad); return (Math.atan2((b.lon - a.lon) * k, b.lat - a.lat) / rad + 360) % 360; };
export const lineLen = (pts) => pts.reduce((s, p, i) => (i ? s + distM(pts[i - 1], p) : 0), 0);
export function areaHa(pts) { if (pts.length < 3) return 0; const P = proj(pts[0]), q = pts.map(P.to); let s = 0; for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; s += x1 * y2 - x2 * y1; } return Math.abs(s) / 2 / 10000; }

/** Pas wzdłuż linii → czworokąty dla zespołów. line: [{lat, lon}], width: szerokość pasa [m] (po połowie na stronę),
 *  seg: największa długość odcinka [m]. Odcinki łamią się w wierzchołkach linii (sektor radiowy ma do 10 narożników,
 *  więc każdy odcinek jest prosty), sąsiednie mają wspólne boki. Zwraca [[{lat,lon}×4], …]. */
export function corridorSectors(line, width = 50, seg = 300) {
  const pts = line.filter((p, i) => !i || distM(line[i - 1], p) > 1);
  if (pts.length < 2) return [];
  const P = proj(pts[0]), q = pts.map(P.to), h = Math.max(2, width / 2), brk = [];
  for (let i = 0; i < q.length - 1; i++) {
    const [x1, y1] = q[i], [x2, y2] = q[i + 1], len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(len / Math.max(20, seg)));
    for (let k = 0; k < n; k++) brk.push({ p: [x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n], s: i, v: k === 0 });
  }
  brk.push({ p: q[q.length - 1], s: q.length - 2, v: true });
  const dir = (i) => { const [x1, y1] = q[i], [x2, y2] = q[i + 1], l = Math.hypot(x2 - x1, y2 - y1) || 1; return [(x2 - x1) / l, (y2 - y1) / l]; };
  const off = brk.map((b, i) => {
    let d = dir(b.s);
    let nx = -d[1], ny = d[0], m = h;
    if (b.v && i > 0 && i < brk.length - 1) {            // wierzchołek wewnętrzny: dwusieczna, żeby boki sąsiadów się zeszły
      const d0 = dir(b.s - 1), bx = d0[0] + d[0], by = d0[1] + d[1], bl = Math.hypot(bx, by);
      if (bl > 0.05) { nx = -by / bl; ny = bx / bl; m = Math.min(h * 3, h / Math.max(0.2, nx * -d[1] + ny * d[0])); }
    } else if (b.v && i === brk.length - 1) d = dir(q.length - 2);
    return { l: [b.p[0] + nx * m, b.p[1] + ny * m], r: [b.p[0] - nx * m, b.p[1] - ny * m] };
  });
  const out = [];
  for (let i = 0; i < off.length - 1; i++) out.push([off[i].l, off[i + 1].l, off[i + 1].r, off[i].r].map(P.from));
  return out;
}

/** punkty co ok. step metrów wzdłuż linii (do profilu wysokości): [{lat, lon, d}] */
export function sampleLine(pts, step = 25, max = 400) {
  const total = lineLen(pts); if (pts.length < 2 || !total) return [];
  const st = Math.max(step, total / max), out = [{ ...pts[0], d: 0 }]; let acc = 0, next = st;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = distM(a, b);
    while (next <= acc + len) { const t = (next - acc) / len; out.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, d: next }); next += st; }
    acc += len;
  }
  if (total - out[out.length - 1].d > 1) out.push({ ...pts[pts.length - 1], d: total });
  return out;
}
/** podejścia i zejścia z profilu (z progiem 3 m, żeby szum modelu nie zawyżał sumy) */
export function profileStats(elev) {
  const e = elev.filter((v) => v != null && isFinite(v)); if (e.length < 2) return null;
  let up = 0, down = 0, ref = e[0];
  for (const v of e) { if (v - ref >= 3) { up += v - ref; ref = v; } else if (ref - v >= 3) { down += ref - v; ref = v; } }
  return { min: Math.min(...e), max: Math.max(...e), up, down, partial: e.length < elev.length };
}
