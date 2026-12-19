/* MeSAR — model terenu w aplikacji: wysokość, nachylenie i pokrycie terenu na siatce ok. 12 m (piksele Web Mercator z=13).
 *
 * Źródło 1 (obszar grupy): paczka „Teren” z serwera MeSAR — NMT GUGiK 1 m uśredniony do 12 m + pokrycie z BDOT10k
 *   (workflow „Teren na serwer”, tools/tiles/teren.py), plik na kafelek z=12: /tiles/teren/<x>_<y>.bin, zapamiętywany offline.
 * Źródło 2 (poza obszarem albo bez paczki): wysokość z kafelków Terrarium (EU-DEM ok. 25–30 m), pokrycie nieznane.
 *
 * Z tego liczymy: nachylenie, zagrożenia terenu (stoki, woda, bagna), szacunek czasu przeszukania sektora, czas dojścia
 * ratowników (izochrony), widoczność z punktu i linię łączności radiowej z profilem i strefą Fresnela.
 * Szacunki dla dowódcy; model zaginionego (obszar teoretyczny, POA) liczy planowanie MeSAR (plan.js) albo SARIA. */
import { SEC_MAX } from './sarproto.js';
/* maps.js wczytujemy dopiero przy pobieraniu (moduł obliczeń da się wtedy testować bez przeglądarki) */
const MAPS = () => import('./maps.js');

export const Z = 13, SH = 12, N = 512;   // siatka z13, plik na kafelek z12 (512 × 512)
export const COVER = ['otwarty teren', 'las', 'młodnik / krzewy', 'woda', 'bagno', 'zabudowa', 'droga', 'droga gruntowa / ścieżka', 'nieużytek / skały', 'ciek'];
export const UNKNOWN = 255;
/* prędkości [km/h] dla rodzaju terenu: marsz (czas dojścia) i przeszukanie (tyraliera z zadanym odstępem); 0 = nie do przejścia */
export const WALK = [4.0, 3.0, 1.2, 0, 1.0, 4.0, 5.0, 4.5, 2.0, 1.5];
export const SWEEP = [2.0, 1.2, 0.4, 0, 0.4, 0.8, 2.0, 1.5, 0.6, 0.8];
const WALK_UNK = 3.0, SWEEP_UNK = 1.0;
const CACHE = 'mesar-teren';

/* ---------- współrzędne: piksele globalne z13 ---------- */
const rad = Math.PI / 180, WORLD = 256 * 2 ** Z;
export const llToPx = (lat, lon) => { const r = lat * rad; return [((lon + 180) / 360) * WORLD, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * WORLD]; };
export const pxToLl = (x, y) => { const n = Math.PI - (2 * Math.PI * y) / WORLD; return { lat: Math.atan(Math.sinh(n)) / rad, lon: (x / WORLD) * 360 - 180 }; };
export const mpp = (lat) => (40075016.686 * Math.cos(lat * rad)) / WORLD;   // metrów na piksel

/* ---------- pobieranie paczek ---------- */
const shards = new Map();   // "x_y" → Promise<{elev Float32Array (m, NaN = brak), cover Uint8Array, src}>
let manP = null;
async function manifest() {
  manP ||= (async () => {
    const { MESAR_TILES } = await MAPS();
    try { const r = await fetch(`${MESAR_TILES}/teren/manifest.json`, { cache: 'no-cache' }); if (r.ok) return await r.json(); } catch { /* offline */ }
    try { const c = await caches.open(CACHE), h = await c.match(`${MESAR_TILES}/teren/manifest.json`); if (h) return await h.json(); } catch { /* brak */ }
    return null;
  })();
  return manP;
}
async function fromServer(x, y) {
  const { MESAR_TILES } = await MAPS();
  const url = `${MESAR_TILES}/teren/${x}_${y}.bin`;
  let buf = null, c = null;
  try { c = await caches.open(CACHE); } catch { /* brak Cache API */ }
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(url, { signal: ctl.signal }); clearTimeout(t);
    if (r.ok) { if (c) c.put(url, r.clone()).catch(() => {}); buf = await r.arrayBuffer(); }
  } catch { /* offline */ }
  if (!buf && c) { const h = await c.match(url).catch(() => null); if (h) buf = await h.arrayBuffer(); }
  if (!buf || buf.byteLength < 16 + N * N * 3) return null;
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'MST1') return null;
  const e16 = new Int16Array(buf.slice(16, 16 + N * N * 2)), elev = new Float32Array(N * N);
  for (let i = 0; i < elev.length; i++) elev[i] = e16[i] === -32768 || e16[i] <= 0 ? NaN : e16[i] / 10;   // 0 m = dziura po usłudze WCS GUGiK (w obszarze grupy nie ma terenu na 0 m)
  return { elev, cover: new Uint8Array(buf.slice(16 + N * N * 2, 16 + N * N * 3)), src: 'MeSAR (NMT GUGiK + BDOT10k)' };
}
async function fromTerrarium(x, y) {
  const { demTile } = await MAPS();
  const elev = new Float32Array(N * N).fill(NaN); let any = false;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const E = await demTile(Z, x * 2 + i, y * 2 + j); if (!E) continue; any = true;
    for (let r = 0; r < 256; r++) elev.set(E.subarray(r * 256, r * 256 + 256), (j * 256 + r) * N + i * 256);
  }
  return any ? { elev, patch: new Uint8Array(N * N).fill(1), cover: new Uint8Array(N * N).fill(UNKNOWN), src: 'EU-DEM ok. 30 m (bez pokrycia terenu)' } : null;
}
export function shard(x, y) {
  const k = x + '_' + y;
  if (!shards.has(k)) {
    shards.set(k, (async () => {
      const man = await manifest();
      const s = man && man.tiles && man.tiles.includes(k) ? await fromServer(x, y) : null;
      if (!s) return await fromTerrarium(x, y);
      let holes = 0; for (let i = 0; i < s.elev.length; i++) if (Number.isNaN(s.elev[i])) holes++;
      if (holes) {   // dziury w paczce MeSAR łatane wysokością EU-DEM — inaczej widoczność i zasięg urywają się na krawędzi dziury
        const t = await fromTerrarium(x, y);
        if (t) { s.patch = new Uint8Array(s.elev.length); for (let i = 0; i < s.elev.length; i++) if (Number.isNaN(s.elev[i])) { s.elev[i] = t.elev[i]; s.patch[i] = 1; } if (holes > s.elev.length * 0.02) s.src += ' + EU-DEM (łaty)'; }
      }
      return s;
    })().catch(() => null).then((s) => { if (!s) shards.delete(k); return s; }));   // nieudana paczka nie zostaje w pamięci — następne liczenie spróbuje znowu (wcześniej jeden błąd sieci zostawiał dziurę do przeładowania)
    if (shards.size > 60) shards.delete(shards.keys().next().value);
  }
  return shards.get(k);
}

/** siatka dla prostokąta {w, s, e, n}: { px0, py0, W, H, elev, cover, m (metrów na piksel), src } albo null */
export async function grid(b, maxShards = 30) {
  const [ax, ay] = llToPx(b.n, b.w), [bx, by] = llToPx(b.s, b.e);
  const sx0 = Math.floor(ax / N), sy0 = Math.floor(ay / N), sx1 = Math.floor(bx / N), sy1 = Math.floor(by / N);
  const nx = sx1 - sx0 + 1, ny = sy1 - sy0 + 1;
  if (nx * ny > maxShards) throw new Error('Za duży obszar — przybliż albo zmniejsz zasięg.');
  const one = (k) => shard(sx0 + (k % nx), sy0 + Math.floor(k / nx));
  let parts = await Promise.all([...Array(nx * ny)].map((_, k) => one(k)));
  if (parts.some((p) => !p) && parts.some(Boolean)) parts = await Promise.all(parts.map((p, k) => p || one(k)));   // jedna ponowna próba brakujących
  if (!parts.some(Boolean)) return null;
  const W = nx * N, H = ny * N, elev = new Float32Array(W * H).fill(NaN), cover = new Uint8Array(W * H).fill(UNKNOWN), patch = new Uint8Array(W * H);
  const srcs = new Set();
  parts.forEach((p, k) => {
    if (!p) return; srcs.add(p.src);
    const ox = (k % nx) * N, oy = Math.floor(k / nx) * N;
    for (let r = 0; r < N; r++) { elev.set(p.elev.subarray(r * N, r * N + N), (oy + r) * W + ox); cover.set(p.cover.subarray(r * N, r * N + N), (oy + r) * W + ox); if (p.patch) patch.set(p.patch.subarray(r * N, r * N + N), (oy + r) * W + ox); }
  });
  const lat = (b.n + b.s) / 2;
  return { px0: sx0 * N, py0: sy0 * N, W, H, elev, cover, patch, m: mpp(lat), src: [...srcs].join(' + '), miss: parts.filter((p) => !p).length, hasCover: cover.some((c) => c !== UNKNOWN) };
}
export const boxAround = (lat, lon, rM) => { const dLat = rM / 111320, dLon = rM / (111320 * Math.cos(lat * rad)); return { w: lon - dLon, e: lon + dLon, s: lat - dLat, n: lat + dLat }; };
export const idxOf = (g, lat, lon) => { const [x, y] = llToPx(lat, lon), f = g.f || 1, i = Math.floor(x / f - g.px0), j = Math.floor(y / f - g.py0);   // g.f — siatka zgrubna (coarsen)
  return i < 0 || j < 0 || i >= g.W || j >= g.H ? -1 : j * g.W + i; };

/* ---------- nachylenie (stopnie), z różnic sąsiadów ---------- */
export function slopeAt(g, i, j) {
  const W = g.W, E = g.elev, c = E[j * W + i];
  if (Number.isNaN(c) || i < 1 || j < 1 || i >= W - 1 || j >= g.H - 1) return 0;
  const P = g.patch, pk = j * W + i; if (P && (P[pk] !== P[pk - 1] || P[pk] !== P[pk + 1] || P[pk] !== P[pk - W] || P[pk] !== P[pk + W])) return 0;   // styk NMT z łatą EU-DEM — nie fałszywy uskok
  const dx = (E[j * W + i + 1] - E[j * W + i - 1]) / (2 * g.m), dy = (E[(j + 1) * W + i] - E[(j - 1) * W + i]) / (2 * g.m);
  const s = Math.atan(Math.hypot(dx || 0, dy || 0)) / rad;
  return Number.isFinite(s) ? s : 0;
}
/* ---------- zagrożenia: 1 stromy stok, 2 woda, 3 bagno ---------- */
export function hazards(g, slopeMin = 30) {
  const out = new Uint8Array(g.W * g.H);
  for (let j = 1; j < g.H - 1; j++) for (let i = 1; i < g.W - 1; i++) {
    const k = j * g.W + i, c = g.cover[k];
    if (c === 3) out[k] = 2; else if (c === 4) out[k] = 3; else if (slopeAt(g, i, j) >= slopeMin) out[k] = 1;
  }
  return out;
}
/** najbliższe zagrożenie w promieniu rM od punktu: { d (m), kind, slope } albo null */
export function nearestHazard(g, haz, lat, lon, rM) {
  const [x, y] = llToPx(lat, lon), ci = x - g.px0, cj = y - g.py0, r = Math.ceil(rM / g.m);
  let best = null;
  for (let j = Math.max(1, Math.floor(cj - r)); j <= Math.min(g.H - 2, Math.ceil(cj + r)); j++) for (let i = Math.max(1, Math.floor(ci - r)); i <= Math.min(g.W - 2, Math.ceil(ci + r)); i++) {
    const h = haz[j * g.W + i]; if (!h) continue;
    const d = Math.hypot(i + 0.5 - ci, j + 0.5 - cj) * g.m;
    if (d <= rM && (!best || d < best.d)) best = { d, kind: h, slope: h === 1 ? slopeAt(g, i, j) : 0 };
  }
  return best;
}
export const hazName = (h) => (h.kind === 1 ? `stok ${Math.round(h.slope)}°` : h.kind === 2 ? 'woda' : 'bagno');

/* ---------- wnętrze wielokąta na siatce ---------- */
function polyMask(g, pts) {
  const P = pts.map((p) => { const [x, y] = llToPx(p.lat, p.lon); return [x - g.px0, y - g.py0]; });
  const ys = P.map((p) => p[1]), j0 = Math.max(0, Math.floor(Math.min(...ys))), j1 = Math.min(g.H - 1, Math.ceil(Math.max(...ys)));
  const cells = [];
  for (let j = j0; j <= j1; j++) {
    const yc = j + 0.5, xs = [];
    for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil(xs[k] - 0.5)); i <= Math.min(g.W - 1, Math.floor(xs[k + 1] - 0.5)); i++) cells.push(j * g.W + i);
  }
  return cells;
}
const sweepSlope = (s) => Math.max(0.3, Math.cos(s * rad) * (1 - s / 60));
/** szacunek czasu przeszukania sektora: ludzie × odstęp (m) — { min, ha, slope (średnie °), main (główny rodzaj terenu), water (ha nie do przejścia), known } */
export function sweepTime(g, pts, people = 6, spacing = 15) {
  const cells = polyMask(g, pts); if (!cells.length) return null;
  const a = g.m * g.m; let hours = 0, sl = 0, n = 0, water = 0; const cnt = new Map();
  for (const k of cells) {
    const c = g.cover[k], i = k % g.W, j = (k - i) / g.W, s = slopeAt(g, i, j);
    const v = (c === UNKNOWN ? SWEEP_UNK : SWEEP[c]) * sweepSlope(s);
    if (!v) { water += a; continue; }
    hours += a / (v * 1000 * spacing * Math.max(1, people)); sl += s; n++;
    cnt.set(c, (cnt.get(c) || 0) + 1);
  }
  const main = [...cnt.entries()].sort((x, y) => y[1] - x[1])[0];
  return { min: Math.round(hours * 60), ha: (cells.length * a) / 1e4, slope: n ? sl / n : 0, main: main ? (main[0] === UNKNOWN ? 'nieznany' : COVER[main[0]]) : '', water: water / 1e4, known: g.hasCover };
}

/* ---------- czas dojścia (izochrony): Dijkstra po siatce, prędkość z rodzaju terenu i funkcji Toblera ---------- */
export function travelTime(g, lat, lon, maxMin = 60, spd = 1) {   // spd — mnożnik prędkości (zaginiony: wolniej niż ratownik, planowanie P2)
  const W = g.W, H = g.H, T = new Float64Array(W * H).fill(Infinity), s0 = idxOf(g, lat, lon);
  if (s0 < 0) return null;
  const heap = [], push = (k, t) => { heap.push([t, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  const flat = Math.exp(-3.5 * 0.05);
  T[s0] = 0; push(s0, 0);
  while (heap.length) {
    const [t, k] = pop(); if (t > T[k] || t > maxMin) continue;
    const i = k % W, j = (k - i) / W, e0 = g.elev[k];
    for (const [dx, dy, f] of NB) {
      const ni = i + dx, nj = j + dy; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni, c = g.cover[nk], base = c === UNKNOWN ? WALK_UNK : WALK[c]; if (!base) continue;
      const d = f * g.m, dh = (g.elev[nk] - e0) || 0, v = base * Math.exp(-3.5 * Math.abs(dh / d + 0.05)) / flat;   // Tobler: pod górę i stromo w dół wolniej
      const nt = t + (d / 1000) / Math.max(0.2, v * spd) * 60;
      if (nt < T[nk]) { T[nk] = nt; push(nk, nt); }
    }
  }
  return T;
}

/* ---------- planowanie P2: siatka zgrubna (szybszy Dijkstra na dużym obszarze) i obrys zasięgu promieniami ---------- */
export function coarsen(g, f = 3) {
  if (f <= 1) return g;
  const W = Math.floor(g.W / f), H = Math.floor(g.H / f), elev = new Float32Array(W * H), cover = new Uint8Array(W * H).fill(UNKNOWN);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let se = 0, ne = 0, imp = 0; const cnt = new Map();
    for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) {
      const k = (j * f + b) * g.W + (i * f + a), e = g.elev[k], c = g.cover[k];
      if (!Number.isNaN(e)) { se += e; ne++; }
      if (c !== UNKNOWN && !WALK[c]) imp++;
      cnt.set(c, (cnt.get(c) || 0) + 1);
    }
    const o = j * W + i; elev[o] = ne ? se / ne : NaN;
    cover[o] = imp * 2 >= f * f ? 3 : [...cnt.entries()].filter(([c]) => c === UNKNOWN || WALK[c]).sort((x, y) => y[1] - x[1])[0]?.[0] ?? UNKNOWN;   // połowa i więcej wody = nie do przejścia
  }
  return { ...g, W, H, elev, cover, m: g.m * f, px0: g.px0 / f, py0: g.py0 / f, f: (g.f || 1) * f, base: g.base || g };
}
/* obrys zasięgu: n promieni od punktu; na każdym najdalsze miejsce osiągalne w czasie ≤ maxMin, nie dalej niż rMax [m] */
export function reachRing(g, T, lat, lon, maxMin, rMax, n = 16) {
  const k = Math.cos(lat * rad), out = [];
  for (let a = 0; a < n; a++) {
    const brg = (a * 2 * Math.PI) / n; let best = 0;
    for (let d = g.m; d <= rMax; d += g.m) {
      const p = { lat: lat + (d * Math.cos(brg)) / 111320, lon: lon + (d * Math.sin(brg)) / (111320 * k) }, i = idxOfC(g, p.lat, p.lon);
      if (i < 0) break;
      if (T[i] <= maxMin) best = d;
      else if (T[i] === Infinity && d - best > 6 * g.m) break;   // za barierą — dalej już nie dojdzie tą drogą
    }
    out.push({ lat: lat + (Math.max(best, g.m) * Math.cos(brg)) / 111320, lon: lon + (Math.max(best, g.m) * Math.sin(brg)) / (111320 * k), d: best });
  }
  return out;
}
const idxOfC = (g, lat, lon) => idxOf(g, lat, lon);

/* ---------- widoczność z punktu (viewshed): promienie od obserwatora, krzywizna Ziemi z refrakcją ---------- */
export function viewshed(g, lat, lon, eyeH = 1.7, tgtH = 1.7, rM = 3000) {
  const W = g.W, H = g.H, out = new Uint8Array(W * H), [x, y] = llToPx(lat, lon), ci = x - g.px0, cj = y - g.py0, k0 = idxOf(g, lat, lon);
  if (k0 < 0 || Number.isNaN(g.elev[k0])) return null;
  const z0 = g.elev[k0] + eyeH, R = Math.ceil(rM / g.m), Re = 6371000 / 0.87;   // promień „efektywny” (refrakcja ok. 13%)
  const rays = Math.ceil(2 * Math.PI * R);
  let seen = 0, tot = 0;
  for (let a = 0; a < rays; a++) {
    const th = (a / rays) * 2 * Math.PI, sx = Math.cos(th), sy = Math.sin(th);
    let maxT = -Infinity;
    for (let s = 1; s <= R; s++) {
      const i = Math.floor(ci + sx * s), j = Math.floor(cj + sy * s); if (i < 0 || j < 0 || i >= W || j >= H) break;
      const k = j * W + i, e = g.elev[k]; if (Number.isNaN(e)) break;
      const d = s * g.m, drop = (d * d) / (2 * Re);
      const tg = (e + tgtH - drop - z0) / d, tgGround = (e - drop - z0) / d;
      if (tg >= maxT && out[k] !== 1) { out[k] = 1; }
      else if (!out[k]) out[k] = 2;
      if (tgGround > maxT) maxT = tgGround;
    }
  }
  for (let k = 0; k < out.length; k++) if (out[k]) { tot++; if (out[k] === 1) seen++; }
  return { mask: out, pct: tot ? Math.round((seen / tot) * 100) : 0 };
}

/* ---------- profil i łączność radiowa: strefa Fresnela, krzywizna Ziemi (k = 4/3) ---------- */
export function linkProfile(g, a, b, hA = 2, hB = 2, fMHz = 869.5) {
  const [ax, ay] = llToPx(a.lat, a.lon), [bx, by] = llToPx(b.lat, b.lon);
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay))), D = n * g.m, lam = 299.792458 / fMHz, Re = 6371000 * 4 / 3;
  const pts = []; let worst = null, clear = true, blocked = false;
  const eA = g.elev[idxOf(g, a.lat, a.lon)], eB = g.elev[idxOf(g, b.lat, b.lon)];
  if (Number.isNaN(eA) || Number.isNaN(eB)) return null;
  const zA = eA + hA, zB = eB + hB;
  for (let s = 0; s <= n; s++) {
    const t = s / n, i = Math.floor(ax + (bx - ax) * t - g.px0), j = Math.floor(ay + (by - ay) * t - g.py0);
    const k = i >= 0 && j >= 0 && i < g.W && j < g.H ? j * g.W + i : -1, e = k >= 0 ? g.elev[k] : NaN;
    const d1 = t * D, d2 = D - d1, bulge = (d1 * d2) / (2 * Re), ground = (Number.isNaN(e) ? 0 : e) + bulge, line = zA + (zB - zA) * t;
    const f1 = s && s < n ? Math.sqrt((lam * d1 * d2) / D) : 0, gap = line - ground, ratio = f1 ? gap / f1 : 9;
    pts.push({ d: d1, ground, line, f1 });
    if (s && s < n) {
      if (gap < 0) blocked = true;
      if (ratio < 0.6) clear = false;
      if (!worst || ratio < worst.ratio) worst = { d: d1, ratio, ground: ground - bulge, gap };
    }
  }
  return { pts, D, blocked, clear: !blocked && clear, worst, eA, eB };
}

/* ---------- obraz siatki jako nakładka na mapę (canvas → L.imageOverlay) ---------- */
export function overlay(g, colorOf) {
  const cv = document.createElement('canvas'); cv.width = g.W; cv.height = g.H;
  const cx = cv.getContext('2d'), im = cx.createImageData(g.W, g.H), d = im.data;
  for (let k = 0; k < g.W * g.H; k++) { const c = colorOf(k); if (!c) continue; d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = c[3]; }
  cx.putImageData(im, 0, 0);
  const f = g.f || 1, nw = pxToLl(g.px0 * f, g.py0 * f), se = pxToLl((g.px0 + g.W) * f, (g.py0 + g.H) * f);
  return { url: cv.toDataURL(), bounds: [[se.lat, nw.lon], [nw.lat, se.lon]] };
}

/* ---------- grzbiety z modelu terenu (19.12.2026: sektory po naturalnych granicach) ----------
 * Spływ D8 na ODWRÓCONYM terenie: „woda” płynie pod górę i zbiera się na grzbietach (jak w dolinach na zwykłym terenie).
 * Grzbiet = komórka z dużym spływem, wyżej od otoczenia (TPI) i w terenie z wyraźną rzeźbą — bez fałszywych grzbietów na płaskich polach.
 * box (opcjonalnie) przycina obliczenia; zwraca linie [{lat, lon}…] z kind = 'grzbiet'. */
export function ridges(g0, box = null, { minLen = 300, tol = 20 } = {}) {
  const g = g0.m < 20 ? coarsen(g0, Math.max(2, Math.round(25 / g0.m))) : g0, f = g.f || 1, m = g.m;
  let i0 = 0, j0 = 0, i1 = g.W - 1, j1 = g.H - 1;
  if (box) {
    const a = llToPx(box.n, box.w), b = llToPx(box.s, box.e);
    i0 = Math.max(0, Math.floor(a[0] / f - g.px0) - 2); j0 = Math.max(0, Math.floor(a[1] / f - g.py0) - 2);
    i1 = Math.min(g.W - 1, Math.ceil(b[0] / f - g.px0) + 2); j1 = Math.min(g.H - 1, Math.ceil(b[1] / f - g.py0) + 2);
  }
  const W = i1 - i0 + 1, H = j1 - j0 + 1; if (W < 8 || H < 8) return [];
  const E = new Float32Array(W * H);
  /* drobny szum (do 2 cm) rozbija płaskie odcinki grzbietu (wysokość w decymetrach, równe sąsiednie komórki) — inaczej linia rwie się co kilka komórek */
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = Math.sin((i + i0) * 12.9898 + (j + j0) * 78.233) * 43758.5453; E[j * W + i] = g.elev[(j + j0) * g.W + i + i0] + (h - Math.floor(h)) * 0.02; }
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  const rcv = new Int32Array(W * H).fill(-1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {   // najbardziej stromo pod górę
    const k = j * W + i, e = E[k]; if (Number.isNaN(e)) continue;
    let best = 0, bk = -1;
    for (const [dx, dy, d] of NB) { const a = i + dx, b = j + dy; if (a < 0 || b < 0 || a >= W || b >= H) continue; const n = b * W + a, s2 = (E[n] - e) / d; if (s2 > best) { best = s2; bk = n; } }
    rcv[k] = bk;
  }
  const ord = [...Array(W * H).keys()].filter((k) => !Number.isNaN(E[k])).sort((a, b) => E[a] - E[b]);
  const acc = new Float32Array(W * H).fill(1);
  for (const k of ord) if (rcv[k] >= 0) acc[rcv[k]] += acc[k];
  /* TPI (wyżej od średniej w promieniu ~120 m) i rzeźba (max − min w promieniu ~250 m) z sum/okien na siatce zgrubnej */
  const r1 = Math.max(2, Math.round(120 / m)), r2 = Math.max(3, Math.round(250 / m));
  const win = (k, r, fn) => { const i = k % W, j = (k - i) / W; for (let b = Math.max(0, j - r); b <= Math.min(H - 1, j + r); b += r > 6 ? 2 : 1) for (let a = Math.max(0, i - r); a <= Math.min(W - 1, i + r); a += r > 6 ? 2 : 1) { const e = E[b * W + a]; if (!Number.isNaN(e)) fn(e); } };
  const T = Math.max(12, Math.round(15000 / (m * m)));   // ok. 1,5 ha „spływu pod górę”
  const ridge = new Uint8Array(W * H);
  for (const k of ord) {
    if (acc[k] < T) continue;
    let s1 = 0, n1 = 0; win(k, r1, (e) => { s1 += e; n1++; });
    if (!n1 || E[k] - s1 / n1 < 4) continue;
    let lo = Infinity, hi = -Infinity; win(k, r2, (e) => { if (e < lo) lo = e; if (e > hi) hi = e; });
    if (hi - lo < 25) continue;
    ridge[k] = 1;
  }
  /* linie: spójne kawałki maski grzbietów (8 sąsiadów); w każdym najdłuższa droga („kręgosłup”), potem odgałęzienia ≥ minLen.
   * Nie po kierunku spływu — na płaskim wierzchu grzbietu kierunek skacze i linia rwała się na krótkie kawałki. */
  const out = [], comp = new Int32Array(W * H).fill(-1), N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ll = (k) => { const i = k % W, j = (k - i) / W; return pxToLl((i + i0 + g.px0 + 0.5) * f, (j + j0 + g.py0 + 0.5) * f); };
  const nbrs = (k, fn) => { const i = k % W, j = (k - i) / W; for (const [dx, dy] of N8) { const a2 = i + dx, b2 = j + dy; if (a2 >= 0 && b2 >= 0 && a2 < W && b2 < H) fn(b2 * W + a2); } };
  const bfs = (src, id) => { const dist = new Map(), par = new Map(), q = [...src]; for (const k of src) { dist.set(k, 0); par.set(k, -1); } let far = src[0];
    for (let h = 0; h < q.length; h++) { const k = q[h]; if (dist.get(k) > dist.get(far)) far = k; nbrs(k, (n) => { if (comp[n] === id && !dist.has(n)) { dist.set(n, dist.get(k) + 1); par.set(n, k); q.push(n); } }); }
    return { far, dist, par }; };
  const back = (par, k) => { const p2 = []; for (let c = k; c !== -1 && c !== undefined; c = par.get(c)) p2.push(c); return p2; };
  let id = 0;
  for (let k = 0; k < W * H; k++) {
    if (!ridge[k] || comp[k] >= 0) continue;
    const cells = [k]; comp[k] = id;
    for (let h = 0; h < cells.length; h++) nbrs(cells[h], (n) => { if (ridge[n] && comp[n] < 0) { comp[n] = id; cells.push(n); } });
    if (cells.length * m >= minLen) {
      const A = bfs([k], id).far, r2b = bfs([A], id), spine = back(r2b.par, r2b.far), chosen = [spine];
      if (spine.length * m >= minLen) {
        for (let t = 0; t < 4; t++) {   // odgałęzienia
          const r = bfs(chosen.flat(), id); if (r.dist.get(r.far) * m < minLen) break;
          chosen.push(back(r.par, r.far));
        }
        for (const path of chosen) {
          const xy = path.map((q) => { const i = q % W; return [i * m, ((q - i) / W) * m, q]; });
          out.push(Object.assign(dp(xy, tol).map((p) => ll(p[2])), { kind: 'grzbiet' }));
        }
      }
    }
    id++;
  }
  return out;
}
/* Douglas–Peucker na punktach [x, y, …] */
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let bi = 0, bd = 0;
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L; if (d > bd) { bd = d; bi = i; } }
  return bd > tol ? [...dp(pts.slice(0, bi + 1), tol).slice(0, -1), ...dp(pts.slice(bi), tol)] : [a, b];
}

/* ---------- automatyczny podział obszaru na sektory o podobnym czasie pracy ----------
 * Cięcia: najpierw wzdłuż granic w terenie (cieki, grzbiety, drogi i ścieżki — po linii, między jej wejściem i wyjściem z obszaru; od 19.12.2026),
 * a gdy żadna bariera nie dzieli obszaru sensownie — prostopadle do dłuższej osi, w miejscu wyrównującym czas.
 * Każdy kawałek ma najwyżej SEC_MAX (10) narożników (ramka SEKTOR w radiu). Zwraca [{ points, est }]. */
const proj = (pts) => { const la0 = pts.reduce((a, p) => a + p.lat, 0) / pts.length, lo0 = pts.reduce((a, p) => a + p.lon, 0) / pts.length, k = Math.cos(la0 * rad);
  return { to: (p) => [(p.lon - lo0) * 111320 * k, (p.lat - la0) * 111320], back: ([x, y]) => ({ lat: la0 + y / 111320, lon: lo0 + x / (111320 * k) }) }; };
const areaXY = (q) => Math.abs(q.reduce((a, p, i) => { const n = q[(i + 1) % q.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
function clipHalf(ring, A, B, side) {   // część wielokąta po jednej stronie prostej AB (Sutherland–Hodgman)
  const f = (p) => ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) * side, out = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
function to5(ring, max = SEC_MAX) {
  const out = ring.slice();
  while (out.length > max) {
    let bi = 0, ba = Infinity;
    for (let i = 0; i < out.length; i++) { const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length]; const ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; if (ar < ba) { ba = ar; bi = i; } }
    out.splice(bi, 1);
  }
  return out;
}
const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
function segX(p1, p2, q1, q2) {   // punkt przecięcia odcinków albo null
  const d = (p2[0] - p1[0]) * (q2[1] - q1[1]) - (p2[1] - p1[1]) * (q2[0] - q1[0]); if (!d) return null;
  const t = ((q1[0] - p1[0]) * (q2[1] - q1[1]) - (q1[1] - p1[1]) * (q2[0] - q1[0])) / d, u = ((q1[0] - p1[0]) * (p2[1] - p1[1]) - (q1[1] - p1[1]) * (p2[0] - p1[0])) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t, t] : null;
}
export function splitArea(g, area, lines, { people = 6, spacing = 15, target = 60, max = 20 } = {}) {
  const P = proj(area), ring0 = area.map(P.to), L = lines.map((l) => Object.assign(l.map(P.to), { kind: l.kind })).filter((l) => l.length > 1);
  const est = (ring) => sweepTime(g, ring.map(P.back), people, spacing);
  /* cięcia wzdłuż linii (19.12.2026): kawałek linii między dwoma kolejnymi przecięciami z brzegiem (cała droga, ciek albo grzbiet
   * w środku obszaru) — cięcie idzie po linii (do 3 punktów załamania), nie prostą między jej końcami */
  const BONUS = { ciek: 0.15, grzbiet: 0.15, droga: 0.12 }, KCOST = { ciek: 0.6, grzbiet: 0.6, droga: 1, lacznik: 2.5 };   // 19.12.2026 (decyzja: równy czas pracy ważniejszy): granica w terenie wygrywa z prostą tylko przy podobnie równym podziale; w sieci ciek i grzbiet tańsze od drogi
  const simp3 = (a, inner, b) => { for (let tl = 15; inner.length > 3 && tl < 400; tl *= 1.6) inner = dp([a, ...inner, b], tl).slice(1, -1); return inner.length > 3 ? inner.filter((_, i, q) => i % Math.ceil(q.length / 3) === 0).slice(0, 3) : inner; };
  /* sieć linii jako graf (19.12.2026): drogi i cieki z BDOT10k są pocięte na krótkie odcinki między skrzyżowaniami — żaden pojedynczy
   * odcinek nie przecina obszaru, więc cięcie szuka DROGI PO SIECI od brzegu do brzegu, w pasie wokół prostej dzielącej czas na pół */
  let G = null;
  const graph = () => {
    if (G) return G;
    const xs = ring0.map((p) => p[0]), ys = ring0.map((p) => p[1]), x0 = Math.min(...xs) - 80, x1 = Math.max(...xs) + 80, y0 = Math.min(...ys) - 80, y1 = Math.max(...ys) + 80;
    const id = new Map(), X = [], Y = [], adj = [];
    const node = (p) => { const k = Math.round(p[0] / 3) + ',' + Math.round(p[1] / 3); let n = id.get(k); if (n === undefined) { n = X.length; id.set(k, n); X.push(p[0]); Y.push(p[1]); adj.push([]); } return n; };
    const own = [], nat = [];   // own: numer linii węzła; nat: węzeł cieku albo grzbietu
    const link = (a, b, k) => { if (a === b) return; const d = Math.hypot(X[a] - X[b], Y[a] - Y[b]); adj[a].push([b, d, k]); adj[b].push([a, d, k]); };
    L.forEach((l, li) => {
      if (!l.some((p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1)) return;
      const k = l.kind || 'droga', isNat = k === 'ciek' || k === 'grzbiet';
      let a = node(l[0]); own[a] ??= li; if (isNat) nat[a] = 1;
      for (let i = 1; i < l.length; i++) {
        const seg = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), n = isNat ? Math.max(1, Math.ceil(seg / 40)) : 1;   // cieki i grzbiety co ≤ 40 m — mają się gdzie łączyć z siecią
        for (let t = 1; t <= n; t++) { const b = node([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t / n, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t / n]); own[b] ??= li; if (isNat) nat[b] = 1; link(a, b, k); a = b; }
      }
    });
    /* łączniki: ciek i grzbiet rzadko mają wspólny punkt z drogą (potok zaczyna się w lesie, grzbiet kończy na stoku) — węzły cieków, grzbietów
     * i ślepe końce dróg łączymy z najbliższym węzłem INNEJ linii do 50 m, żeby granica mogła przejść z potoku na ścieżkę albo grzbiet */
    const C = 50, cells = new Map(), ck = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C), n0 = X.length;
    for (let i = 0; i < n0; i++) { const k = ck(X[i], Y[i]); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(i); }
    for (let i = 0; i < n0; i++) {
      if (!nat[i] && adj[i].length !== 1) continue;
      let bj = -1, bd = C; const cx = Math.floor(X[i] / C), cy = Math.floor(Y[i] / C);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of cells.get((cx + dx) + ',' + (cy + dy)) || []) { if (j === i || own[j] === own[i]) continue; const d = Math.hypot(X[i] - X[j], Y[i] - Y[j]); if (d < bd) { bd = d; bj = j; } }
      if (bj >= 0 && !adj[i].some((e) => e[0] === bj)) link(i, bj, 'lacznik');
    }
    return (G = { X, Y, adj });
  };
  const netCuts = (ring) => {
    const { X, Y, adj } = graph(), n = X.length, out = []; if (n < 2) return out;
    const rx = ring.map((p) => p[0]), ry = ring.map((p) => p[1]), bx0 = Math.min(...rx), bx1 = Math.max(...rx), by0 = Math.min(...ry), by1 = Math.max(...ry);
    const ins = new Uint8Array(n); for (let i = 0; i < n; i++) if (X[i] >= bx0 && X[i] <= bx1 && Y[i] >= by0 && Y[i] <= by1 && inRing([X[i], Y[i]], ring)) ins[i] = 1;
    const hits = [];   // miejsca, gdzie sieć wychodzi poza kawałek: { p, e (krawędź brzegu), node (węzeł w środku) }
    for (let a = 0; a < n; a++) { if (!ins[a]) continue; for (const [b] of adj[a]) { if (ins[b]) continue; for (let e = 0; e < ring.length; e++) { const x = segX([X[a], Y[a]], [X[b], Y[b]], ring[e], ring[(e + 1) % ring.length]); if (x) { hits.push({ p: [x[0], x[1]], e, node: a }); break; } } } }
    if (hits.length < 2) return out;
    for (const [A, B] of axisCuts(ring)) {
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len;
      const sgn = (x, y) => (x - A[0]) * uy - (y - A[1]) * ux, off = (x, y) => Math.abs(sgn(x, y)), along = (x, y) => (x - A[0]) * ux + (y - A[1]) * uy;
      const so = ring.map((p) => sgn(p[0], p[1])), sa = ring.map((p) => along(p[0], p[1])), c = Math.max(60, 0.2 * (Math.max(...so) - Math.min(...so))), mid = (Math.min(...sa) + Math.max(...sa)) / 2;
      const near = hits.filter((h) => off(h.p[0], h.p[1]) < c), S = near.filter((h) => along(h.p[0], h.p[1]) < mid), E = new Map();
      for (const h of near) if (along(h.p[0], h.p[1]) >= mid && !E.has(h.node)) E.set(h.node, h);
      if (!S.length || !E.size) continue;
      const dist = new Map(), prev = new Map(), first = new Map(), heap = [];
      const push = (k, d) => { heap.push([d, k]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      for (const h of S) { const d = Math.hypot(h.p[0] - X[h.node], h.p[1] - Y[h.node]) + off(h.p[0], h.p[1]); if (!dist.has(h.node) || d < dist.get(h.node)) { dist.set(h.node, d); first.set(h.node, h); prev.set(h.node, -1); push(h.node, d); } }
      let end = -1;
      while (heap.length) {
        const [d, u] = pop(); if (d > dist.get(u)) continue;
        if (E.has(u) && !first.has(u)) { end = u; break; }
        for (const [v, w, kd] of adj[u]) { if (!ins[v]) continue; const o = off(X[v], Y[v]); if (o > c) continue; const nd = d + w * (KCOST[kd] || 1) * (1 + (2 * o) / c); if (!dist.has(v) || nd < dist.get(v)) { dist.set(v, nd); prev.set(v, u); push(v, nd); } }
      }
      if (end < 0) continue;
      const nodes = []; let u = end; while (u !== -1) { nodes.push(u); u = prev.get(u); } nodes.reverse();
      const hS = first.get(nodes[0]), hE = E.get(end); if (!hS || hS.e === hE.e) continue;
      const kinds = {}; for (let i = 0; i + 1 < nodes.length; i++) { const ed = adj[nodes[i]].find((x) => x[0] === nodes[i + 1]); if (ed && ed[2] !== 'lacznik') kinds[ed[2]] = (kinds[ed[2]] || 0) + ed[1]; }
      const kind = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] || 'droga';
      out.push({ path: [hS.p, ...simp3(hS.p, nodes.map((k) => [X[k], Y[k]]), hE.p), hE.p], ea: hS.e, eb: hE.e, kind });
    }
    return out;
  };
  const lineCuts = (ring) => {
    const out = [];
    for (const l of L) {
      const hits = [];
      for (let s = 0; s + 1 < l.length; s++) for (let e = 0; e < ring.length; e++) { const x = segX(l[s], l[s + 1], ring[e], ring[(e + 1) % ring.length]); if (x) hits.push({ p: [x[0], x[1]], t: s + x[2], e }); }
      hits.sort((a, b) => a.t - b.t);
      for (let h = 0; h + 1 < hits.length; h++) {
        const A = hits[h], B = hits[h + 1]; if (A.e === B.e || B.t - A.t < 1e-6) continue;
        const mid = (A.t + B.t) / 2, ms = Math.floor(mid), mp = l[Math.min(ms + 1, l.length - 1)], m0 = l[ms], mt = mid - ms;
        if (!inRing([m0[0] + (mp[0] - m0[0]) * mt, m0[1] + (mp[1] - m0[1]) * mt], ring)) continue;
        let inner = l.slice(Math.floor(A.t) + 1, Math.floor(B.t) + 1).filter((p) => inRing(p, ring));
        if (Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1]) < 30 && inner.length < 2) continue;
        inner = simp3(A.p, inner, B.p);
        const len = [A.p, ...inner, B.p].reduce((a2, p, i, arr) => a2 + (i ? Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) : 0), 0);
        out.push({ path: [A.p, ...inner, B.p], ea: A.e, eb: B.e, kind: l.kind || 'droga', len });
      }
    }
    return out.sort((a, b) => b.len - a.len).slice(0, 40);
  };
  /* podział wielokąta linią łamaną od brzegu (krawędź ea) do brzegu (krawędź eb) */
  const splitBy = (ring, c) => {
    const n = ring.length, walk = (from, to) => { const o = []; for (let i = (from + 1) % n; ; i = (i + 1) % n) { o.push(ring[i]); if (i === to) break; } return o; };
    return [[...c.path, ...walk(c.eb, c.ea)], [...c.path.slice().reverse(), ...walk(c.ea, c.eb)]];
  };
  const axisCuts = (ring) => {   // prostopadle do dłuższej osi, w 30–70% długości
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), wx = Math.max(...xs) - Math.min(...xs), wy = Math.max(...ys) - Math.min(...ys), out = [];
    for (const f of [0.3, 0.4, 0.5, 0.6, 0.7]) {
      if (wx >= wy) { const x = Math.min(...xs) + wx * f; out.push([[x, Math.min(...ys) - 10], [x, Math.max(...ys) + 10], 'prosta']); }
      else { const y = Math.min(...ys) + wy * f; out.push([[Math.min(...xs) - 10, y], [Math.max(...xs) + 10, y], 'prosta']); }
    }
    return out;
  };
  // zawsze dzielimy kawałek o najdłuższym czasie — przy limicie „max” sektory wychodzą wyrównane, a nie kilka małych i jeden ogromny
  const best = (ring) => {
    let out = null;
    const cands = [...lineCuts(ring).map((c) => [c, c.kind]), ...netCuts(ring).map((c) => [c, c.kind]), ...axisCuts(ring).map(([A, B, kind]) => [[A, B], kind])];
    for (const [c, kind] of cands) {
      const [r1, r2] = c.path ? splitBy(ring, c) : [clipHalf(ring, c[0], c[1], 1), clipHalf(ring, c[0], c[1], -1)];
      if (r1.length < 3 || r2.length < 3 || areaXY(r1) < 5000 || areaXY(r2) < 5000) continue;
      if (c.path && Math.abs(areaXY(r1) + areaXY(r2) - areaXY(ring)) > 0.03 * areaXY(ring)) continue;   // linia wyszła poza kawałek albo się przecina — odrzucamy
      const t1 = est(r1), t2 = est(r2); if (!t1 || !t2) continue;
      const bal = Math.min(t1.min, t2.min) / Math.max(1, t1.min + t2.min);   // 0,5 = równo
      const score = bal + (BONUS[kind] || 0);                                  // granica naturalna (ciek, grzbiet) albo droga wygrywa, jeśli dzieli w miarę równo
      if (bal >= 0.2 && (!out || score > out.score)) out = { parts: [[r1, t1], [r2, t2]], score, kind };
    }
    return out;
  };
  const t0 = est(ring0); if (!t0) return [];
  const leaves = [{ ring: ring0, t: t0, done: false }];
  while (leaves.length < max) {
    const open = leaves.filter((l) => !l.done && l.t.min > target * 1.3 && areaXY(l.ring) >= 20000);
    if (!open.length) break;
    const l = open.sort((x, y) => y.t.min - x.t.min)[0], cut = best(l.ring);
    if (!cut) { l.done = true; continue; }
    leaves.splice(leaves.indexOf(l), 1, ...cut.parts.map(([ring, t]) => ({ ring, t, done: false, by: [...(l.by || []), cut.kind] })));
  }
  const out = leaves.map(({ ring, by }) => { const r = to5(ring), pts = r.map(P.back); return { points: pts, est: sweepTime(g, pts, people, spacing), by: [...new Set(by || [])] }; });
  out.full = leaves.length >= max && leaves.some((l) => l.t.min > target * 1.3);   // limit sektorów — obszar za duży na ten cel
  return out;
}

/* ---------- zasięg radiowy RPT z punktu (8.12.2026; zastąpił „łącze radiowe” między dwoma punktami) ----------
 * Model 1:1 z mapy live.meshcoresouth.pl (repo aventurovan/live-mesh-map-pl, carte-live/src/relief.js: parametres, balayerRayons
 * z „precis”, couverturePng) — ustawiony dla sieci SF6 Południe i skalibrowany pomiarami Mappera SF6:
 *   zapas [dB] = Ptx + Gtx + Grx − straty − czułość − zapas na zaniki − straty środowiska − FSPL − dyfrakcja,
 *   22 dBm, antena RPT 5 dBi, radio ratownika 2,15 dBi, czułość = −174 + 10·log(62,5 kHz) + 6 + SNR(SF6 = −5) ≈ −125 dB,
 *   zaniki 6 dB, środowisko 33 dB (Mapper SF6: companion w samochodzie / w kieszeni), krzywizna k = 4/3,
 *   dyfrakcja ITU-R P.526 na przeszkodzie o największym v w całym profilu (nie tylko najwyższej kątowo).
 * Kolory jak na mapie live: zielony zapas ≥ 10 dB (jest), żółty 0–10 dB (słabo), czerwony −8–0 dB (na granicy), bez koloru — brak.
 * Wysokość: Copernicus GLO-30 (model powierzchni z drzewami i budynkami) z serwera MeSAR, siatka z12 uśredniona 2×2 (≈ 48 m);
 * poza nim Terrarium AWS (bez drzew — panel ostrzega). */
export const RADIO = { fMHz: 869.525, ptx: 22, ga: 5, gb: 2.15, pertes: 0, marge: 6, env: 33, bw: 62.5, snr: -5 };
const ZC = 12, WC = 256 * 2 ** ZC;
const llPxC = (lat, lon) => { const r = lat * rad; return [((lon + 180) / 360) * WC, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * WC]; };
const pxLlC = (x, y) => { const n = Math.PI - (2 * Math.PI * y) / WC; return { lat: Math.atan(Math.sinh(n)) / rad, lon: (x / WC) * 360 - 180 }; };
/** siatka wysokości z12 (Copernicus) wokół punktu: { px0, py0, W, H, elev, m, cop (ułamek z Copernicus) } */
export async function copGrid(lat, lon, rM) {
  const { copTile } = await MAPS();
  const m = (40075016.686 * Math.cos(lat * rad)) / WC, [cx, cy] = llPxC(lat, lon), R = Math.ceil(rM / m) + 4;
  const tx0 = Math.floor((cx - R) / 256), ty0 = Math.floor((cy - R) / 256), tx1 = Math.floor((cx + R) / 256), ty1 = Math.floor((cy + R) / 256);
  const nx = tx1 - tx0 + 1, ny = ty1 - ty0 + 1, W = nx * 256, H = ny * 256, elev = new Float32Array(W * H).fill(NaN);
  let cop = 0, got = 0;
  await Promise.all([...Array(nx * ny)].map(async (_, k) => {
    const i = k % nx, j = Math.floor(k / nx), t = await copTile(ZC, tx0 + i, ty0 + j); if (!t) return;
    got++; if (t.cop) cop++;
    for (let r = 0; r < 256; r++) elev.set(t.E.subarray(r * 256, r * 256 + 256), (j * 256 + r) * W + i * 256);
  }));
  if (!got) return null;
  return { px0: tx0 * 256, py0: ty0 * 256, W, H, elev, m, cop: cop / (nx * ny) };
}
const diffraction = (v) => (v > -0.78 ? 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1) : 0);   // ITU-R P.526
/** zasięg z punktu → { cls (0 brak koloru, 1 jest, 2 słabo, 3 na granicy), g2 (siatka obliczeń), pct, eTx } */
export function coverage(g, lat, lon, { hTx = 3, hRx = 1.5, rM = 10000, radio = RADIO, f = 2 } = {}) {
  // siatka obliczeń: uśrednienie f×f (≈ 48 m) — dokładna dyfrakcja w całym profilu jest O(n²) na promień
  const W = Math.floor(g.W / f), H = Math.floor(g.H / f), z = new Float32Array(W * H).fill(NaN);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let s = 0, n = 0; for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { const e = g.elev[(j * f + b) * g.W + i * f + a]; if (!Number.isNaN(e)) { s += e; n++; } }
    if (n) z[j * W + i] = s / n;
  }
  const m = g.m * f, [x, y] = llPxC(lat, lon), ci = (x - g.px0) / f, cj = (y - g.py0) / f, i0 = Math.floor(ci), j0 = Math.floor(cj);
  if (i0 < 0 || j0 < 0 || i0 >= W || j0 >= H || Number.isNaN(z[j0 * W + i0])) return null;
  const Re = 6371000 * 4 / 3, lam = 299.792458 / radio.fMHz, fspl = (d) => 20 * Math.log10(d / 1000) + 20 * Math.log10(radio.fMHz) + 32.44;
  const seuil = -174 + 10 * Math.log10(radio.bw * 1000) + 6 + radio.snr;
  const budget = radio.ptx + radio.ga + radio.gb - radio.pertes - seuil - radio.marge - radio.env;
  const hS = z[j0 * W + i0] + hTx, nPas = Math.ceil(rM / m), rays = Math.ceil(2 * Math.PI * nPas * 1.3);
  const marg = new Float32Array(W * H).fill(-Infinity), prof = new Float64Array(nPas + 1);
  for (let r = 0; r < rays; r++) {
    const az = (2 * Math.PI * r) / rays, sx = Math.sin(az), sy = -Math.cos(az);
    for (let k = 1; k <= nPas; k++) {
      const i = Math.floor(ci + sx * k), j = Math.floor(cj + sy * k); if (i < 0 || j < 0 || i >= W || j >= H) break;
      const c = j * W + i, e = z[c]; if (Number.isNaN(e)) break;
      const d = k * m, ze = e - (d * d) / (2 * Re), tC = (ze + hRx - hS) / d;
      let vMax = -Infinity;
      for (let o = 1; o < k; o++) { const dO = o * m, v = (prof[o] - tC) * Math.sqrt((2 * d * dO) / (lam * (d - dO))); if (v > vMax) vMax = v; }
      const mg = budget - fspl(d) - (k > 1 ? diffraction(vMax) : 0);
      if (mg > marg[c]) marg[c] = mg;
      prof[k] = (ze - hS) / d;
    }
  }
  const cls = new Uint8Array(W * H); const cnt = [0, 0, 0, 0]; let tot = 0;
  const r2 = nPas * nPas;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i, mg = marg[c], inR = (i - ci) ** 2 + (j - cj) ** 2 <= r2;
    if (inR && !Number.isNaN(z[c])) tot++;
    cls[c] = mg >= 10 ? 1 : mg >= 0 ? 2 : mg >= -8 ? 3 : 0;
    if (inR) cnt[cls[c]]++;
  }
  const pc = (n) => (tot ? Math.round((n / tot) * 100) : 0);
  return { cls, g2: { px0: g.px0, py0: g.py0, W, H, f }, eTx: z[j0 * W + i0], budget, pct: { jest: pc(cnt[1]), slabo: pc(cnt[2]), granica: pc(cnt[3]), brak: pc(cnt[0]) } };
}
/** obraz zasięgu → { url, bounds } (L.imageOverlay); kolory jak na mapie live.meshcoresouth.pl */
export function coverageOverlay(c) {
  const { W, H, px0, py0, f } = c.g2, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d'), im = cx.createImageData(W, H), C = [null, [0, 196, 150, 200], [255, 196, 0, 185], [255, 88, 40, 160]];
  for (let k = 0; k < c.cls.length; k++) { const col = C[c.cls[k]]; if (col) im.data.set(col, k * 4); }
  cx.putImageData(im, 0, 0);
  const nw = pxLlC(px0, py0), se = pxLlC(px0 + W * f, py0 + H * f);
  return { url: cv.toDataURL('image/png'), bounds: [[se.lat, nw.lon], [nw.lat, se.lon]] };
}
