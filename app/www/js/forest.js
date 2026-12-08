/* MeSAR — wydzielenia leśne Lasów Państwowych (Bank Danych o Lasach) z kafelków mapy BDOT (warstwa „lasy”, tools/tiles/bdot.py).
 * Czytamy kafelek wprost (pamięć offline albo serwer MeSAR), a nie to, co akurat narysowała mapa — dzięki temu adres leśny
 * działa dla każdej pozycji (ratownik poza ekranem, meldunek z drugiego końca sektora) i bez internetu, jeśli kafelek był pobrany.
 * Pola w kafelku: oddz, wydz, typ (D-STAN = drzewostan…), gat (SO, BK…), wiek, nadl, a od 8.12.2026 także pow (ha), les (nr leśnictwa), adr.
 * Funkcje: forestAt (co jest w punkcie), forestFind („197d” w okolicy), sectorForest (teren w sektorze), forestLabel (krótki adres). */
import { bdotTileBuf } from './maps.js';

const ZAT = 14, ZFIND = 12;
const cache = new Map();   // 'z/x/y' → Promise<[{p, rings, ext}]>

/* ---------- minimalny dekoder MVT (protobuf) — tylko warstwa „lasy” ---------- */
function reader(buf) {
  const b = new Uint8Array(buf); let i = 0;
  const varint = () => { let r = 0, s = 0, x; do { x = b[i++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
  return {
    get pos() { return i; }, set pos(v) { i = v; }, end: b.length, b, varint,
    skip(t) { if (t === 0) varint(); else if (t === 1) i += 8; else if (t === 2) i += varint(); else if (t === 5) i += 4; },
    str(n) { const s = new TextDecoder().decode(b.subarray(i, i + n)); i += n; return s; },
    f64() { const v = new DataView(b.buffer, b.byteOffset + i, 8).getFloat64(0, true); i += 8; return v; },
    f32() { const v = new DataView(b.buffer, b.byteOffset + i, 4).getFloat32(0, true); i += 4; return v; },
  };
}
const zz = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
function decodeLasy(buf) {
  if (!buf || !buf.byteLength) return [];
  const r = reader(buf), out = [];
  while (r.pos < r.end) {
    const tag = r.varint(), f = Math.floor(tag / 8), t = tag & 7;
    if (f !== 3 || t !== 2) { r.skip(t); continue; }
    const len = r.varint(), stop = r.pos + len;
    let name = '', ext = 4096; const keys = [], vals = [], feats = [];
    while (r.pos < stop) {
      const tg = r.varint(), ff = Math.floor(tg / 8), tt = tg & 7;
      if (ff === 1 && tt === 2) name = r.str(r.varint());
      else if (ff === 3 && tt === 2) keys.push(r.str(r.varint()));
      else if (ff === 5 && tt === 0) ext = r.varint();
      else if (ff === 2 && tt === 2) { const l = r.varint(); feats.push([r.pos, r.pos + l]); r.pos += l; }
      else if (ff === 4 && tt === 2) {
        const l = r.varint(), e = r.pos + l; let v = null;
        while (r.pos < e) {
          const vt = r.varint(), vf = Math.floor(vt / 8), vtt = vt & 7;
          if (vf === 1) v = r.str(r.varint()); else if (vf === 2) v = r.f32(); else if (vf === 3) v = r.f64();
          else if (vf === 4 || vf === 5) v = r.varint(); else if (vf === 6) v = zz(r.varint()); else if (vf === 7) v = !!r.varint(); else r.skip(vtt);
        }
        vals.push(v);
      } else r.skip(tt);
    }
    if (name === 'lasy') {
      for (const [a, e] of feats) {
        r.pos = a; const p = {}; let geom = [], type = 0;
        while (r.pos < e) {
          const tg = r.varint(), ff = Math.floor(tg / 8), tt = tg & 7;
          if (ff === 2 && tt === 2) { const l = r.varint(), q = r.pos + l; while (r.pos < q) { const k = r.varint(), v = r.varint(); p[keys[k]] = vals[v]; } }
          else if (ff === 3) type = r.varint();
          else if (ff === 4 && tt === 2) { const l = r.varint(), q = r.pos + l; while (r.pos < q) geom.push(r.varint()); }
          else r.skip(tt);
        }
        if (type !== 3) continue;
        const rings = []; let x = 0, y = 0, cur = null;
        for (let k = 0; k < geom.length;) {
          const c = geom[k++], id = c & 7, n = c >> 3;
          if (id === 7) { if (cur) rings.push(cur); cur = null; continue; }
          for (let j = 0; j < n; j++) { x += zz(geom[k++]); y += zz(geom[k++]); if (id === 1) { if (cur) rings.push(cur); cur = []; } cur.push([x, y]); }
        }
        if (cur) rings.push(cur);
        out.push({ p, rings, ext });
      }
    }
    r.pos = stop;
  }
  return out;
}

/* ---------- kafelki ---------- */
const tileXY = (lat, lon, z) => { const n = 2 ** z, x = (lon + 180) / 360 * n, s = Math.sin(lat * Math.PI / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n; return { x, y }; };
const tile2ll = (x, y, z) => { const n = 2 ** z, lon = x / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI; return { lat, lon }; };
function tile(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (!cache.has(k)) {
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    cache.set(k, bdotTileBuf(z, x, y).then(decodeLasy).catch(() => { cache.delete(k); return []; }));
  }
  return cache.get(k);
}
const inRings = (rings, px, py) => {   // parzystość przecięć po wszystkich pierścieniach (dziury i wielokąty złożone)
  let ins = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
};

/* ---------- słowniki i opis ---------- */
const GAT = { SO: 'sosna', 'ŚW': 'świerk', JD: 'jodła', BK: 'buk', DB: 'dąb', 'DB.B': 'dąb bezszypułkowy', 'DB.S': 'dąb szypułkowy', 'DB.C': 'dąb czerwony', BRZ: 'brzoza', OL: 'olsza', 'OL.S': 'olsza szara', MD: 'modrzew', GB: 'grab', JW: 'jawor', JS: 'jesion', DG: 'daglezja', OS: 'osika', LP: 'lipa', KL: 'klon', TP: 'topola', WB: 'wierzba', AK: 'robinia', WZ: 'wiąz', CZR: 'czereśnia', SO_PO: 'sosna', LIS: 'liściaste', IGL: 'iglaste' };
const TYP = { 'D-STAN': 'drzewostan', HALA: 'hala', ZRĄB: 'zrąb', 'ZRĄB-Z': 'zrąb', PŁAZ: 'płazowina', BAGNO: 'bagno', BAGN: 'bagno', ŁĄKA: 'łąka', LAKA: 'łąka', PAST: 'pastwisko', GR: 'grunt rolny', WODA: 'woda', DROGA: 'droga', 'DR-LP': 'droga leśna', LINIA: 'linia oddziałowa', SZKÓŁ: 'szkółka', REZERW: 'rezerwa', 'TER-SK': 'skały', PIASEK: 'piaski', 'L-POŻ': 'pas przeciwpożarowy' };
export const gatName = (g) => GAT[g] || GAT[(g || '').toUpperCase()] || (g ? String(g).toLowerCase() : '');
const title = (s) => (s || '').toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());
export const MLODNIK_LAT = 20;   // to samo co w mapstyle.js (warstwa lasy-mlodnik)
export const isYoung = (p) => p && p.typ === 'D-STAN' && p.wiek != null && p.wiek <= MLODNIK_LAT;
/* opis wydzielenia do karty i do dziennika */
export function forestInfo(p) {
  if (!p) return null;
  const nr = `${p.oddz || ''}${p.wydz || ''}`, nadl = title(p.nadl);
  const rodzaj = isYoung(p) ? 'młodnik' : TYP[p.typ] || (p.typ ? String(p.typ).toLowerCase() : 'las');
  const gat = gatName(p.gat), wiek = p.wiek != null && p.typ === 'D-STAN' ? `${p.wiek} lat` : '';
  return {
    nr, nadl, rodzaj, young: isYoung(p), gat, wiek, pow: p.pow != null ? +p.pow : null, les: p.les ? String(p.les).replace(/^0/, '') : '', adr: p.adr || '',
    label: `${nr}${nadl ? ' · Nadl. ' + nadl : ''}`,                                                  // „197d · Nadl. Bielsko”
    short: [rodzaj, [gat, wiek].filter(Boolean).join(' ')].filter(Boolean).join(', '),               // „młodnik, buk 14 lat”
  };
}

/* ---------- zapytania ---------- */
/* co jest w punkcie → forestInfo albo null (poza lasem albo kafelek niedostępny) */
export async function forestAt(lat, lon) {
  if (!isFinite(lat) || !isFinite(lon)) return null;
  const { x, y } = tileXY(lat, lon, ZAT), tx = Math.floor(x), ty = Math.floor(y);
  const fs = await tile(ZAT, tx, ty);
  for (const f of fs) {
    const px = (x - tx) * f.ext, py = (y - ty) * f.ext;
    if (inRings(f.rings, px, py)) {
      const info = forestInfo(f.p);
      info.rings = f.rings.map((r) => r.map(([a, b]) => { const g = tile2ll(tx + a / f.ext, ty + b / f.ext, ZAT); return [g.lat, g.lon]; }));
      return info;
    }
  }
  return null;
}
/* „197d”, „197 d”, „bielsko 197d”, „197” → { oddz, wydz, nadl } albo null */
export function parseForestQuery(q) {
  const m = String(q || '').trim().match(/^(?:(.*?)\s+)?(\d{1,4})\s*([a-zA-Z]{0,2})$/);
  if (!m) return null;
  return { nadl: (m[1] || '').trim().toLowerCase().replace(/^nadl\.?\s*/, ''), oddz: m[2], wydz: (m[3] || '').toLowerCase() };
}
/* wydzielenia o tym numerze w promieniu ok. 15 km od środka (kafelki z12, 5×5) → lista od najbliższego */
export async function forestFind(q, center) {
  const pq = parseForestQuery(q); if (!pq || !center) return [];
  const { x, y } = tileXY(center.lat, center.lon, ZFIND), cx = Math.floor(x), cy = Math.floor(y), jobs = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) jobs.push(tile(ZFIND, cx + dx, cy + dy).then((fs) => ({ tx: cx + dx, ty: cy + dy, fs })));
  const hit = new Map();
  for (const { tx, ty, fs } of await Promise.all(jobs)) for (const f of fs) {
    const p = f.p;
    if (String(p.oddz) !== pq.oddz || (pq.wydz && String(p.wydz || '').toLowerCase() !== pq.wydz)) continue;
    if (pq.nadl && !String(p.nadl || '').toLowerCase().replace(/_/g, ' ').includes(pq.nadl)) continue;
    const k = `${p.nadl}|${p.oddz}|${pq.wydz ? p.wydz : ''}`;
    let h = hit.get(k); if (!h) { h = { info: forestInfo(pq.wydz ? p : { ...p, wydz: '' }), s: 0, n: 0, lat: 0, lon: 0, b: [90, 180, -90, -180] }; hit.set(k, h); }
    for (const r of f.rings) for (const [a, b] of r) {
      const g = tile2ll(tx + a / f.ext, ty + b / f.ext, ZFIND); h.lat += g.lat; h.lon += g.lon; h.n++;
      h.b = [Math.min(h.b[0], g.lat), Math.min(h.b[1], g.lon), Math.max(h.b[2], g.lat), Math.max(h.b[3], g.lon)];
    }
  }
  const out = [...hit.values()].filter((h) => h.n).map((h) => ({ ...h.info, lat: h.lat / h.n, lon: h.lon / h.n, bounds: [[h.b[0], h.b[1]], [h.b[2], h.b[3]]] }));
  const d = (o) => Math.hypot((o.lat - center.lat) * 111, (o.lon - center.lon) * 111 * Math.cos(center.lat * Math.PI / 180));
  out.forEach((o) => (o.km = d(o)));
  return out.sort((a, b) => a.km - b.km).slice(0, 8);
}
/* teren w sektorze: próbkowanie siatką ~400 punktów (bez przycinania wielokątów) → młodniki, poza lasem, gatunki, wiek, numery */
export async function sectorForest(points, areaHa) {
  if (!points || points.length < 3) return null;
  const lats = points.map((p) => p.lat), lons = points.map((p) => p.lon);
  const s = Math.min(...lats), n = Math.max(...lats), w = Math.min(...lons), e = Math.max(...lons);
  const inPoly = (la, lo) => { let ins = false; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const a = points[i], b = points[j]; if ((a.lat > la) !== (b.lat > la) && lo < (b.lon - a.lon) * (la - a.lat) / (b.lat - a.lat) + a.lon) ins = !ins; } return ins; };
  const N = 20, samples = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const la = s + (n - s) * (i + 0.5) / N, lo = w + (e - w) * (j + 0.5) / N; if (inPoly(la, lo)) samples.push([la, lo]); }
  if (!samples.length) return null;
  let tilesOk = 0; const res = await Promise.all(samples.map(async ([la, lo]) => { const r = await forestAt(la, lo); return r; }));
  for (const [la, lo] of samples.slice(0, 1)) { const { x, y } = tileXY(la, lo, ZAT); tilesOk = (await tile(ZAT, Math.floor(x), Math.floor(y))).length; }
  if (!tilesOk && res.every((r) => !r)) return { unknown: true };
  const tot = res.length, inForest = res.filter(Boolean), young = inForest.filter((r) => r.young).length;
  const gat = {}, ages = [], nrs = new Set();
  for (const r of inForest) { if (r.gat) gat[r.gat] = (gat[r.gat] || 0) + 1; if (r.wiek) ages.push(parseInt(r.wiek, 10)); nrs.add(r.nr); }
  const g = Object.entries(gat).sort((a, b) => b[1] - a[1]);
  ages.sort((a, b) => a - b);
  const q = (f) => ages.length ? ages[Math.min(ages.length - 1, Math.floor(f * ages.length))] : null;
  const ha = areaHa || 0;
  return {
    out: Math.round((1 - inForest.length / tot) * 100),
    youngPct: Math.round(young / tot * 100), youngHa: Math.round(young / tot * ha * 10) / 10,
    gat: g.slice(0, 2).map(([k]) => gatName(k)), age: ages.length ? [q(0.1), q(0.9)] : null,
    nrs: [...nrs].sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b)),
  };
}
/* skrót listy wydzieleń: „197a–d, 198b” */
export function nrsShort(nrs, max = 6) {
  const by = new Map(); for (const nr of nrs) { const m = nr.match(/^(\d+)(.*)$/); if (!m) continue; (by.get(m[1]) || by.set(m[1], []).get(m[1])).push(m[2]); }
  const parts = [...by.entries()].map(([o, ws]) => {
    const l = [...new Set(ws.filter(Boolean))].sort(), seq = l.length > 2 && l.every((c, i) => !i || c.charCodeAt(0) === l[i - 1].charCodeAt(0) + 1 && c.length === 1);
    return !l.length ? o : l.length === 1 ? o + l[0] : seq ? `${o}${l[0]}–${l[l.length - 1]}` : o + l.join(',');
  });
  return parts.slice(0, max).join(', ') + (parts.length > max ? ` +${parts.length - max}` : '');
}
export const _test = { decodeLasy, parseForestQuery, inRings };
