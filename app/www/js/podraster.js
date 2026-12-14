/* MeSAR — POD przeszukania sektora liczone na siatce ze śladów GPS (14.12.2026; zamiast C = W·L/A).
 *
 * Każdy odcinek śladu (podzielony na kawałki ≤ W/3) daje komórce siatki ekspozycję (Δl / W)·exp(−π·(d/W)²),
 * gdzie d — odległość komórki od kawałka. Dla jednego prostego przejścia ekspozycja w odległości x od śladu wynosi
 * exp(−π·x²/W²), a jej całka w poprzek = W — czyli średnio to samo pokrycie, co Koopman (C = W·L/A), ale:
 *  - powrót tą samą drogą podnosi POD tylko w pasie ~W wzdłuż śladu, a nie w całym sektorze,
 *  - wynik nie zależy od tego, jak gęsto telefon zapisuje punkty.
 * POD komórki = 1 − e^(−E) (Koopman, bez dodatkowych mnożników), POD sektora = średnia POD komórek ważona
 * prawdopodobieństwem (POA) w komórce — przeszukanie miejsc, gdzie osoba jest bardziej prawdopodobna, liczy się bardziej.
 * Ślad przed liczeniem: odrzucone punkty postoju (krok < 2 m albo < 0,15 m/s — dryf GPS) i skoki (> 12 m/s).
 *
 * Sensory: pieszy — W z tabeli albo z pomiaru Rd (Koester i in. 2014: W = 1,8 / 1,6 / 1,1 × Rd dla widoczności
 * wysokiej / średniej / niskiej), w nocy ×0,5, tempo powyżej 3 km/h obniża W (×3/v, najmniej ×0,55 — założenie MeSAR);
 * dron z termowizją — W z wysokości lotu, skuteczność zależna od zadrzewienia, w nocy lepsza niż w dzień (założenia MeSAR,
 * do sprawdzenia); pies — POD podaje przewodnik (tu nie liczony). */

export const RD_K = { wysoka: 1.8, srednia: 1.6, niska: 1.1 };   // Koester, Chiacchia, Twardy, Cooper, Frost, Robe (2014), Wilderness & Environmental Medicine 25:132–142
export const wFromRd = (rd, vis = 'srednia') => (RD_K[vis] || 1.6) * Math.max(1, +rd || 0);

const R = 6371000, rad = Math.PI / 180;
const hav = (a, b) => { const dLa = (b[0] - a[0]) * rad, dLo = (b[1] - a[1]) * rad, s = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)); };

/* ślad [[lat, lon, t_ms], …] → odcinki ruchu (postoje i skoki wycięte), średnia prędkość w ruchu */
export function cleanTrack(tr) {
  const out = [], segs = []; let cur = null, prev = null, dist = 0, time = 0;
  for (const p of tr || []) {
    if (!cur) { cur = [p]; prev = p; continue; }
    const dr = hav(prev, p), dtr = p[2] && prev[2] ? Math.max(1, (p[2] - prev[2]) / 1000) : dr, v = dr / dtr; prev = p;   // prędkość chwilowa (do poprzedniego punktu)
    if (v > 12) { if (cur.length > 1) segs.push(cur); cur = [p]; continue; }   // skok — nowy odcinek
    const q = cur[cur.length - 1], d = hav(q, p);
    if (v < 0.15) { if (d > 25) { if (cur.length > 1) segs.push(cur); cur = [p]; } continue; }   // postój / dryf (po długim dryfie — nowy odcinek)
    if (d < 2) continue;
    cur.push(p); dist += d; time += Math.max(1, (p[2] && q[2] ? (p[2] - q[2]) / 1000 : d));
  }
  if (cur && cur.length > 1) segs.push(cur);
  for (const s of segs) out.push(s);
  return { segs: out, km: dist / 1000, kmh: time ? (dist / 1000) / (time / 3600) : 0 };
}
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y + 1e-12) + a.x) c = !c; } return c; };

/* tracks: lista śladów (każdy [[lat, lon, t]]); W: szerokość w m albo funkcja (lat, lon) → W; weightAt: POA w punkcie (względne) */
export function rasterPod(poly, tracks, { W = 18, cell = 12, weightAt = () => 1, eta = 1 } = {}) {
  if (!poly || poly.length < 3) return null;
  const lat0 = poly.reduce((s, p) => s + p.lat, 0) / poly.length, lon0 = poly.reduce((s, p) => s + p.lon, 0) / poly.length;
  const mx = 111320 * Math.cos(lat0 * rad), my = 111320, xy = (la, lo) => ({ x: (lo - lon0) * mx, y: (la - lat0) * my });
  const P = poly.map((p) => xy(p.lat, p.lon)), Wf = typeof W === 'function' ? W : () => W;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const Wmax = Math.max(4, Wf(lat0, lon0));
  /* kawałki śladu ≤ W/3, tylko w pobliżu sektora */
  const pcs = []; let km = 0, kmhN = 0, kmhS = 0;
  for (const tr of tracks) {
    const c = cleanTrack(tr); km += c.km; if (c.kmh) { kmhS += c.kmh * c.km; kmhN += c.km; }
    for (const s of c.segs) for (let i = 0; i + 1 < s.length; i++) {
      const a = xy(s[i][0], s[i][1]), b = xy(s[i + 1][0], s[i + 1][1]), L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / (Wmax / 3)));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; if (x < x0 - 3 * Wmax || x > x1 + 3 * Wmax || y < y0 - 3 * Wmax || y > y1 + 3 * Wmax) continue; pcs.push([x, y, L / n]); }
    }
  }
  /* indeks kawałków w kubełkach 2W */
  const B = 2 * Wmax, grid = new Map(), key = (i, j) => i * 100003 + j;
  for (const p of pcs) { const k = key(Math.floor(p[0] / B), Math.floor(p[1] / B)); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(p); }
  let sw = 0, sp = 0, n = 0, cov = 0;
  for (let y = y0 + cell / 2; y <= y1; y += cell) for (let x = x0 + cell / 2; x <= x1; x += cell) {
    if (!inPoly(x, y, P)) continue;
    const la = lat0 + y / my, lo = lon0 + x / mx, w = Math.max(0, weightAt(la, lo) ?? 1), Wc = Math.max(2, Wf(la, lo)), r2 = (2 * Wc) ** 2;
    let E = 0; const bi = Math.floor(x / B), bj = Math.floor(y / B);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const a = grid.get(key(bi + di, bj + dj)); if (!a) continue; for (const p of a) { const d2 = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d2 < r2) E += (p[2] / Wc) * Math.exp(-Math.PI * d2 / (Wc * Wc)); } }
    const pod = 1 - Math.exp(-eta * E); n++; if (E > 0.2) cov++;   // „pokryte”: POD komórki ≥ 18%
    sw += w; sp += w * pod;
  }
  return { pod: n ? Math.min(0.99, sp / (sw || 1)) : 0, cells: n, covered: n ? cov / n : 0, km: Math.round(km * 100) / 100, kmh: kmhN ? Math.round((kmhS / kmhN) * 10) / 10 : 0 };
}

/* pieszy: tempo powyżej 3 km/h obniża W (×3/v, najmniej ×0,55) — założenie MeSAR */
export const speedFactor = (kmh) => (kmh > 3 ? Math.max(0.55, 3 / kmh) : 1);
/* dron z termowizją: W i skuteczność wg pokrycia terenu i pory (założenia MeSAR, do sprawdzenia na lotach grupy) */
export function droneSensor(cover, night, altM = 60) {
  const W0 = Math.max(20, Math.min(120, altM * 1.0));   // pas skuteczny ~ wysokość lotu (kamera termo, nadir)
  if (/las|młodnik/.test(cover || '')) return { W: W0 * 0.7, eta: night ? 0.5 : 0.3 };
  return { W: W0, eta: night ? 0.95 : 0.75 };
}
