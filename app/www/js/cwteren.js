/* MeSAR — teren dla symulatora ćwiczeń (realizm ruchu, 17.12.2026; docs/SYMULATOR.md „Realizm ruchu”).
 *
 * Bez DOM. Dostaje siatkę terenu z teren.js (pokrycie BDOT10k + wysokość z NMT) i przeliczniki współrzędnych silnika
 * (metry od bazy: x na wschód, y na północ), a daje:
 *  - rodzaj terenu, nachylenie, przejezdność i prędkość marszu w punkcie (Tobler: pod górę i w dół inaczej),
 *  - trasę pieszą o najkrótszym czasie (A*): drogi i ścieżki chętniej, las tylko gdzie trzeba, bez wody, bez stoków ≥ 30°, zabudowa omijana,
 *  - kierunek poziomic w sektorze (pasy tyraliery wzdłuż stoku),
 *  - punkty charakterystyczne w sektorze dla szybkiej trójki (ścieżki, drogi, brzegi cieków i wód, skały). */
import { llToPx, pxToLl, slopeAt, COVER, WALK, UNKNOWN } from './teren.js';

const WATER = 3, BOG = 4, BUILT = 5, ROAD = 6, PATH = 7, ROCK = 8, STREAM = 9;
const STEEP = 30;
const TOBLER0 = Math.exp(-3.5 * 0.05);
/* współczynnik Toblera względem marszu po płaskim; grade = dh / d (dodatni pod górę) */
export const tobler = (grade) => Math.exp(-3.5 * Math.abs(grade + 0.05)) / TOBLER0;

export function makeTerrain(g, toXY, toLL) {
  if (!g || !g.W) return null;
  const W = g.W, H = g.H, f = g.f || 1;
  const slope = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) slope[j * W + i] = slopeAt(g, i, j);
  const cellOf = (x, y) => {
    const ll = toLL({ x, y }), [px, py] = llToPx(ll.lat, ll.lon), i = Math.floor(px / f - g.px0), j = Math.floor(py / f - g.py0);
    return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
  };
  const center = (k) => { const i = k % W, j = (k - i) / W; return toXY(pxToLl((i + 0.5 + g.px0) * f, (j + 0.5 + g.py0) * f)); };
  const coverK = (k) => (k < 0 ? UNKNOWN : g.cover[k]);
  const passK = (k) => k >= 0 && g.cover[k] !== WATER && slope[k] < STEEP && (g.cover[k] === UNKNOWN || WALK[g.cover[k]] > 0);
  const walkK = (k) => { const c = coverK(k); return c === UNKNOWN ? 3 : WALK[c]; };
  const elevK = (k) => { const e = k >= 0 ? g.elev[k] : NaN; return Number.isFinite(e) ? e : null; };
  const T = {
    g, cell: cellOf, center, m: g.m, flat: !!g.flat,
    cover: (x, y) => coverK(cellOf(x, y)),
    coverName: (x, y) => { const c = coverK(cellOf(x, y)); return c === UNKNOWN ? 'las' : COVER[c]; },
    pass: (x, y) => passK(cellOf(x, y)),
    slope: (x, y) => { const k = cellOf(x, y); return k < 0 ? 0 : slope[k]; },
    elev: (x, y) => elevK(cellOf(x, y)),
    dense: (x, y) => { const c = coverK(cellOf(x, y)); return c === 2 || c === BOG || c === ROCK; },
    forest: (x, y) => { const c = coverK(cellOf(x, y)); return c === 1 || c === 2 || c === UNKNOWN; },
  };
  /* prędkość marszu [km/h] w punkcie w kierunku (dx, dy): rodzaj terenu × Tobler; 0 = nie do przejścia */
  T.speed = (x, y, dx = 0, dy = 0) => {
    const k = cellOf(x, y); if (!passK(k)) return 0;
    const L = Math.hypot(dx, dy); let gr = 0;
    if (L > 0) { const e0 = elevK(k), e1 = elevK(cellOf(x + (dx / L) * 10, y + (dy / L) * 10)); if (e0 != null && e1 != null) gr = (e1 - e0) / 10; }
    return walkK(k) * tobler(gr);
  };
  /* odcinek bez przeszkód (próbki co ~6 m) */
  T.clear = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 6)); for (let s = 1; s <= n; s++) if (!T.pass(a.x + ((b.x - a.x) * s) / n, a.y + ((b.y - a.y) * s) / n)) return false; return true; };
  /* najbliższa przejezdna komórka (pierścienie do r komórek) */
  const snap = (k, r = 6) => {
    if (passK(k)) return k; if (k < 0) return -1;
    const i0 = k % W, j0 = (k - i0) / W;
    for (let d = 1; d <= r; d++) for (let j = j0 - d; j <= j0 + d; j++) for (let i = i0 - d; i <= i0 + d; i++) {
      if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== d || i < 0 || j < 0 || i >= W || j >= H) continue;
      if (passK(j * W + i)) return j * W + i;
    }
    return -1;
  };
  T.snapXY = (x, y, r = 6) => { const k = snap(cellOf(x, y), r); return k < 0 ? null : center(k); };
  /* koszt planowania: drogi i ścieżki chętnie, las i krzaki tylko gdzie trzeba, ciek i zabudowa niechętnie */
  const PREF = { [ROAD]: 1, [PATH]: 1, 0: 0.85, 1: 0.7, 2: 0.6, [BOG]: 0.5, [BUILT]: 0.35, [ROCK]: 0.6, [STREAM]: 0.4, [UNKNOWN]: 0.7 };
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  const vmax = 5 * 1.2;   // górna granica prędkości (heurystyka A* dopuszczalna)
  /** trasa piesza o najkrótszym czasie z a do b: [{x, y}] (od a do b) albo null */
  T.route = (a, b, maxExp = 160000) => {
    const s = snap(cellOf(a.x, a.y)), t = snap(cellOf(b.x, b.y));
    if (s < 0 || t < 0) return null;
    if (s === t) return [a, b];
    const ti = t % W, tj = (t - ti) / W, m = g.m;
    const G = new Map(), from = new Map(), heap = [];
    const h = (k) => { const i = k % W, j = (k - i) / W; return (Math.hypot(i - ti, j - tj) * m) / 1000 / vmax; };
    const push = (k, p) => { heap.push([p, k]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let q = i; if (l < heap.length && heap[l][0] < heap[q][0]) q = l; if (r < heap.length && heap[r][0] < heap[q][0]) q = r; if (q === i) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } } return top; };
    G.set(s, 0); push(s, h(s));
    let n = 0, found = false;
    while (heap.length && n++ < maxExp) {
      const [, k] = pop(); if (k === t) { found = true; break; }
      const gk = G.get(k), i = k % W, j = (k - i) / W, e0 = g.elev[k];
      for (const [dx, dy, fd] of NB) {
        const ni = i + dx, nj = j + dy; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const nk = nj * W + ni; if (!passK(nk)) continue;
        const c = g.cover[nk], d = fd * m, dh = (g.elev[nk] - e0) || 0;
        const v = walkK(nk) * tobler(dh / d) * (PREF[c] ?? 0.7);
        const ng = gk + d / 1000 / Math.max(0.15, v);
        if (ng < (G.get(nk) ?? Infinity)) { G.set(nk, ng); from.set(nk, k); push(nk, ng + h(nk)); }
      }
    }
    if (!found) return null;
    const cells = []; for (let k = t; k !== undefined; k = from.get(k)) cells.push(k);
    cells.reverse();
    const pts = [a, ...cells.slice(1, -1).map(center), b];
    return simplify(pts);
  };
  /* uproszczenie: wyrzuca punkty, jeśli odcinek z pominięciem jest wolny i nie zmienia rodzaju terenu po drodze (trasa trzyma się ścieżek) */
  function simplify(pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let j = Math.min(pts.length - 1, i + 6);
      while (j > i + 1 && !(T.clear(pts[i], pts[j]) && sameCover(pts[i], pts[j]))) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  const sameCover = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 8)), c0 = T.cover(a.x, a.y); for (let s = 1; s < n; s++) if (T.cover(a.x + ((b.x - a.x) * s) / n, a.y + ((b.y - a.y) * s) / n) !== c0) return false; return true; };
  /** kierunek poziomic w wielokącie (radiany od osi x) albo null, gdy płasko (< 3°) */
  T.contourAngle = (poly, inPolyXY) => {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    let sxx = 0, sxy = 0, n = 0, sl = 0;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 25) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 25) {
      if (!inPolyXY(x, y, poly)) continue;
      const ex1 = T.elev(x + 12, y), ex0 = T.elev(x - 12, y), ey1 = T.elev(x, y + 12), ey0 = T.elev(x, y - 12);
      if (ex1 == null || ex0 == null || ey1 == null || ey0 == null) continue;
      const gx = (ex1 - ex0) / 24, gy = (ey1 - ey0) / 24;
      sxx += gx * gx - gy * gy; sxy += 2 * gx * gy; n++; sl += Math.hypot(gx, gy);
    }
    if (!n || Math.atan(sl / n) * 57.3 < 3) return null;
    return 0.5 * Math.atan2(sxy, sxx) + Math.PI / 2;   // spadek → prostopadle = poziomica
  };
  /** punkty charakterystyczne w wielokącie: ścieżki, drogi, cieki, brzegi wód i bagien, skały — co ≥ minD m */
  T.features = (poly, inPolyXY, minD = 35) => {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), out = [];
    for (let x = Math.min(...xs) + 6; x <= Math.max(...xs); x += 12) for (let y = Math.min(...ys) + 6; y <= Math.max(...ys); y += 12) {
      if (!inPolyXY(x, y, poly) || !T.pass(x, y)) continue;
      const c = T.cover(x, y);
      let kind = c === ROAD || c === PATH ? 'ścieżka' : c === STREAM ? 'ciek' : c === ROCK ? 'skały' : '';
      if (!kind) for (const [dx, dy] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) { const n = T.cover(x + dx, y + dy); if (n === WATER || n === STREAM) { kind = 'brzeg'; break; } if (n === BOG) { kind = 'skraj bagna'; break; } }
      if (!kind) continue;
      if (out.some((q) => Math.hypot(q.x - x, q.y - y) < minD)) continue;
      out.push({ x, y, kind });
    }
    return out;
  };
  return T;
}
