/* MeSAR — „Cele i trasy”: trasy po drogach i ścieżkach OpenStreetMap od miejsca ostatniego widzenia do celu.
 * Czysta geometria (najkrótsza droga po sieci) — żadnych prawdopodobieństw; te liczy wyłącznie SARIA.
 * Sieć dróg: paczki z serwera MeSAR (tools/osm/roads.py, zapamiętywane w telefonie), poza obszarem — Overpass (internet).
 * Rdzeń (buildGraph, findRoute, simplify) jest bez zależności od przeglądarki — testy: app/tests/routes.test.mjs */

const R = 6371008.8, rad = Math.PI / 180;
const dist = (aLat, aLon, bLat, bLon) => { const k = Math.cos(((aLat + bLat) / 2) * rad); return Math.hypot((bLon - aLon) * rad * R * k, (bLat - aLat) * rad * R); };
/* koszt przejścia względem długości: nic nie jest zakazane, ale ruchliwe drogi są mniej chętnie wybierane niż ścieżki */
const COST = { trunk: 1.6, trunk_link: 1.6, primary: 1.3, primary_link: 1.3, secondary: 1.15, steps: 1.2 };

/** ways: [[id, klasa (napis albo indeks w cls), [lon·1e6, lat·1e6, …]], …] → graf: węzły po współrzędnych, krawędzie między kolejnymi punktami drogi */
export function buildGraph(ways, cls = []) {
  const key = new Map(), lat = [], lon = [], adj = [], seen = new Set();
  const node = (x, y) => { const k = x + ',' + y; let i = key.get(k); if (i === undefined) { i = lat.length; key.set(k, i); lon.push(x / 1e6); lat.push(y / 1e6); adj.push([]); } return i; };
  for (const w of ways) {
    if (seen.has(w[0])) continue; seen.add(w[0]);
    const c = typeof w[1] === 'number' ? cls[w[1]] : w[1], f = COST[c] || 1, p = w[2];
    let prev = -1;
    for (let i = 0; i + 1 < p.length; i += 2) {
      const n = node(p[i], p[i + 1]);
      if (prev >= 0 && prev !== n) { const d = dist(lat[prev], lon[prev], lat[n], lon[n]); adj[prev].push(n, d * f, d); adj[n].push(prev, d * f, d); }
      prev = n;
    }
  }
  return { lat, lon, adj, n: lat.length };
}
/** najbliższy węzeł sieci (do maxM metrów) albo -1 */
export function nearestNode(g, p, maxM = 400) {
  let best = -1, bd = maxM;
  for (let i = 0; i < g.n; i++) { if (Math.abs(g.lat[i] - p.lat) > 0.006) continue; const d = dist(p.lat, p.lon, g.lat[i], g.lon[i]); if (d < bd) { bd = d; best = i; } }
  return best;
}
/** najkrótsza trasa po sieci (A*). Zwraca { pts:[{lat,lon}], len (m), offStart, offEnd (m od punktu do sieci) } albo null, gdy nie ma połączenia */
export function findRoute(g, from, to, maxSnap = 400) {
  const s = nearestNode(g, from, maxSnap), t = nearestNode(g, to, maxSnap);
  if (s < 0 || t < 0) return null;
  const G = new Float64Array(g.n).fill(Infinity), prev = new Int32Array(g.n).fill(-1), done = new Uint8Array(g.n);
  const heap = [[0, s]]; G[s] = 0;   // kopiec binarny [f, węzeł]
  const push = (it) => { let i = heap.push(it) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [, u] = pop(); if (done[u]) continue; done[u] = 1;
    if (u === t) break;
    const a = g.adj[u];
    for (let i = 0; i < a.length; i += 3) {
      const v = a[i], ng = G[u] + a[i + 1];
      if (ng < G[v]) { G[v] = ng; prev[v] = u; push([ng + dist(g.lat[v], g.lon[v], g.lat[t], g.lon[t]), v]); }
    }
  }
  if (!isFinite(G[t])) return null;
  const idx = []; for (let u = t; u >= 0; u = prev[u]) idx.push(u); idx.reverse();
  const pts = idx.map((i) => ({ lat: g.lat[i], lon: g.lon[i] })); let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
  return { pts, len, offStart: dist(from.lat, from.lon, pts[0].lat, pts[0].lon), offEnd: dist(to.lat, to.lon, pts[pts.length - 1].lat, pts[pts.length - 1].lon) };
}
/** uproszczenie linii (Douglas–Peucker, tolerancja w metrach) — żeby pas wzdłuż trasy nie miał setek odcinków */
export function simplify(pts, tol = 20) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const k = Math.cos(pts[0].lat * rad), X = (p) => p.lon * rad * R * k, Y = (p) => p.lat * rad * R, st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1; const ax = X(pts[a]), ay = Y(pts[a]), dx = X(pts[b]) - ax, dy = Y(pts[b]) - ay, l2 = dx * dx + dy * dy || 1;
    for (let i = a + 1; i < b; i++) { const px = X(pts[i]) - ax, py = Y(pts[i]) - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / l2)), d = Math.hypot(px - t * dx, py - t * dy); if (d > md) { md = d; mi = i; } }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/* ---------- sieć dróg: serwer MeSAR albo Overpass ---------- */
const tileOf = (lon, lat, z = 12) => { const n = 2 ** z, r = lat * rad; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)]; };
let idxP = null;
/** drogi dla prostokąta { w, s, e, n }: { ways, cls, src } — src: 'MeSAR' (działa z pamięci telefonu) albo 'Overpass' */
export async function loadRoads(b, { localJson, getText }) {
  idxP ||= localJson('drogi').catch(() => { idxP = null; return null; });
  const ix = await idxP;
  if (ix && ix.tiles && b.w >= ix.bbox[0] && b.s >= ix.bbox[1] && b.e <= ix.bbox[2] && b.n <= ix.bbox[3]) {
    const [x0, y0] = tileOf(b.w, b.n, ix.z), [x1, y1] = tileOf(b.e, b.s, ix.z), names = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (ix.tiles.includes(`drogi_${x}_${y}`)) names.push(`drogi_${x}_${y}`);
    if (names.length > 12) throw new Error('Cel jest za daleko — wybierz bliższy albo przybliż miejsce ostatniego widzenia.');
    const parts = await Promise.all(names.map((nm) => localJson(nm)));
    return { ways: parts.flatMap((p) => p.ways), cls: ix.cls, src: 'MeSAR' };
  }
  if ((b.e - b.w) * (b.n - b.s) > 0.02) throw new Error('Poza obszarem z serwera MeSAR trasy liczę tylko dla celów do kilku kilometrów.');
  const q = `[out:json][timeout:40];way["highway"]["highway"!~"^(motorway|motorway_link|construction|proposed)$"](${b.s},${b.w},${b.n},${b.e});out geom qt;`;
  const j = JSON.parse(await getText('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)));
  return { ways: (j.elements || []).filter((el) => el.geometry).map((el) => [el.id, (el.tags || {}).highway, el.geometry.flatMap((p) => [Math.round(p.lon * 1e6), Math.round(p.lat * 1e6)])]), cls: [], src: 'Overpass' };
}
/** trasa od a do b po sieci dróg; margines wokół obu punktów, żeby trasa mogła obejść przeszkodę */
export async function routeBetween(a, b, io) {
  const m = Math.max(0.006, Math.abs(a.lat - b.lat) * 0.35, Math.abs(a.lon - b.lon) * 0.35);
  const box = { w: Math.min(a.lon, b.lon) - m * 1.5, e: Math.max(a.lon, b.lon) + m * 1.5, s: Math.min(a.lat, b.lat) - m, n: Math.max(a.lat, b.lat) + m };
  const rd = await loadRoads(box, io), g = buildGraph(rd.ways, rd.cls), r = findRoute(g, a, b);
  return r ? { ...r, src: rd.src } : null;
}
