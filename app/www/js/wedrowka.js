/* MeSAR — model wędrówki na „wirtualnych osobach” (planowanie, 14.12.2026; makieta docs/makiety/wedrowka/).
 *
 * Podejście jak w modelu agentowym Hashimoto, Heintzman, Koester, Abaid (Scientific Reports 12, 2022,
 * doi:10.1038/s41598-022-09502-4): każda wirtualna osoba porusza się po prawdziwym terenie, a jej zachowanie jest
 * zmienną losową — strategia z rozkładu znanych strategii osób zaginionych (Koester, Lost Person Behavior):
 * trzymanie się drogi/ścieżki, marsz w jednym kierunku, błądzenie, wchodzenie wyżej, zawracanie, pozostanie w miejscu;
 * do tego zatrzymanie przy barierze i dojście do miejsca ważnego dla osoby (miejsca z wywiadu).
 * Strategia trwa kilkadziesiąt kroków i bywa losowana od nowa (w publikacji — w każdym kroku).
 *
 * Teren: siatka MeSAR (teren.js — NMT + pokrycie BDOT10k), drogi i cieki z warstwy barier (linie). Czas w ruchu
 * i tempo kategorii jak w obszarze teoretycznym (plan.js theoMove). Na końcu odległości od PLS są dopasowane wagami
 * do pierścieni kategorii (Grampian / ISRID): teren decyduje, KTÓRĘDY i GDZIE osoby się zatrzymują, statystyka —
 * JAK DALEKO. Udziały strategii dla kategorii innych niż turysta to założenia MeSAR (do sprawdzenia, PLANOWANIE.md P6).
 * Bez DOM — rysuje app.js. Test: app/tests/plan.test.mjs (świat syntetyczny). */
import { WALK, UNKNOWN, llToPx, pxToLl } from './teren.js';

export const STRAT = {
  droga: 'Idzie drogą lub ścieżką', bariera: 'Staje przy barierze (ciek, woda, stromizna)', kierunek: 'Idzie prosto w jednym kierunku',
  bladzi: 'Błądzi', wyzej: 'Wchodzi wyżej, żeby się rozejrzeć', zawraca: 'Zawraca w stronę, skąd przyszedł', cel: 'Idzie do miejsca ważnego dla siebie', zostaje: 'Zostaje w miejscu',
};
/* udziały strategii [%] dla kategorii — założenia MeSAR na podstawie opisów Koestera (turysta: zbliżone do profilu dopasowanego w publikacji) */
export const MIX = {
  demencja: { droga: 40, bariera: 20, kierunek: 15, bladzi: 15, zostaje: 10 },
  turysta: { droga: 45, wyzej: 15, kierunek: 15, zawraca: 10, bladzi: 10, zostaje: 5 },
  grzybiarz: { bladzi: 35, droga: 25, kierunek: 15, zawraca: 10, wyzej: 5, zostaje: 10 },
  mysliwy: { kierunek: 25, droga: 25, bladzi: 20, wyzej: 10, zawraca: 10, zostaje: 10 },
  dziecko13: { bladzi: 45, zostaje: 35, droga: 10, bariera: 10 },
  dziecko46: { bladzi: 40, zostaje: 25, droga: 20, bariera: 15 },
  dziecko79: { bladzi: 30, droga: 30, zostaje: 20, bariera: 10, wyzej: 10 },
  autyzm: { bariera: 30, bladzi: 30, droga: 25, zostaje: 15 },
  kryzys: { cel: 30, kierunek: 20, bariera: 20, droga: 20, zostaje: 10 },
  depresja: { cel: 25, droga: 30, kierunek: 20, bariera: 15, zostaje: 10 },
  psych: { kierunek: 30, bladzi: 25, droga: 25, bariera: 10, zostaje: 10 },
  inny: { droga: 35, kierunek: 20, bladzi: 20, bariera: 10, zawraca: 5, zostaje: 10 },
};
/* udziały dla kategorii; bez miejsc z wywiadu strategia „cel” przechodzi na „kierunek” */
export function mixFor(cat, { targets = 0, own = null } = {}) {
  const m = { ...(own || MIX[cat] || MIX.inny) };
  if (!targets && m.cel) { m.kierunek = (m.kierunek || 0) + m.cel; delete m.cel; }
  const s = Object.values(m).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(m).filter(([, v]) => v > 0).map(([k, v]) => [k, v / s]));
}

const rad = Math.PI / 180;
const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];   // 0 = wschód, zgodnie z ruchem wskazówek (y w dół)
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* przygotowanie: siatka g (teren.js, zwykle po coarsen), linie [{kind:'droga'|'ciek', [{lat,lon}]}], PLS i czas */
/* dot — znany kierunek odejścia (azymut, 0 = północ); nodes — miejsca odjazdu (przystanki, parkingi) przy trybie odjazdu, odj — część osób, która odjechała */
export function prepare(g, { lat, lon, moveMin, spd = 1, R = [], mix, targets = [], lines = [], dot = null, nodes = [], odj = 0 }) {
  const W = g.W, H = g.H, n = W * H, f = g.f || 1;
  const cell = (la, lo) => { const [x, y] = llToPx(la, lo), i = Math.floor(x / f - g.px0), j = Math.floor(y / f - g.py0); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const s0 = cell(lat, lon); if (s0 < 0) throw new Error('Ostatnie znane miejsce poza modelem terenu.');
  /* prędkość bazowa komórki [km/h]; 0 = nie do przejścia */
  const v = new Float32Array(n), line = new Uint8Array(n), bar = new Uint8Array(n);
  for (let k = 0; k < n; k++) { const c = g.cover[k]; v[k] = c === UNKNOWN ? 3 : WALK[c]; if (c === 6 || c === 7) line[k] = 1; if (c === 9 || c === 3 || c === 4) bar[k] = 1; }
  const nw = pxToLl(g.px0 * f, g.py0 * f), se = pxToLl((g.px0 + W) * f, (g.py0 + H) * f);   // tylko linie w siatce (paczka barier obejmuje cały kafelek)
  const inBox = (p) => p.lat <= nw.lat && p.lat >= se.lat && p.lon >= nw.lon && p.lon <= se.lon;
  for (const l of lines) if (l.some(inBox)) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], d = Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * rad)), m = Math.max(1, Math.ceil(d / (g.m * 0.5)));
    for (let s = 0; s <= m; s++) { const k = cell(a.lat + ((b.lat - a.lat) * s) / m, a.lon + ((b.lon - a.lon) * s) / m); if (k < 0) continue; if (l.kind === 'ciek') { bar[k] = 1; v[k] = Math.min(v[k] || 0, 0.8); } else { line[k] = 1; if (v[k]) v[k] = Math.max(v[k], 4.5); } }
  }
  /* nachylenie i bariera: stromo (> 30°) też zatrzymuje */
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i, E = g.elev, dx = (E[k + 1] - E[k - 1]) / (2 * g.m), dy = (E[k + W] - E[k - W]) / (2 * g.m), s = Math.atan(Math.hypot(dx || 0, dy || 0)) / rad;
    if (s > 30) bar[k] = 1;
  }
  /* pole „do najbliższej drogi”: BFS od komórek linii, do ok. 60 komórek; nxt[k] = następna komórka w stronę drogi */
  const dist = new Uint16Array(n).fill(65535), nxt = new Int32Array(n).fill(-1), q = new Int32Array(n); let qh = 0, qt = 0;
  for (let k = 0; k < n; k++) if (line[k] && v[k]) { dist[k] = 0; q[qt++] = k; }
  while (qh < qt) { const k = q[qh++], i = k % W, j = (k - i) / W; if (dist[k] >= 60) continue;
    for (const [dx, dy] of DIR) { const a = i + dx, b = j + dy; if (a < 0 || b < 0 || a >= W || b >= H) continue; const t = b * W + a; if (!v[t] || dist[t] !== 65535) continue; dist[t] = dist[k] + 1; nxt[t] = k; q[qt++] = t; } }
  const tg = targets.map((t) => ({ ...t, k: cell(t.lat, t.lon) })).filter((t) => t.k >= 0);
  const mx = mix || mixFor('inny'), keys = Object.keys(mx), cum = []; let c = 0; for (const k of keys) { c += mx[k]; cum.push(c); }
  const nd = nodes.map((p) => cell(p.lat, p.lon)).filter((k) => k >= 0 && v[k]);
  const dh = dot != null && dot !== '' && isFinite(+dot) ? Math.atan2(-Math.cos(+dot * rad), Math.sin(+dot * rad)) : null;   // azymut → kąt siatki (x na wschód, y na południe)
  return { g, W, H, f, v, line, bar, nxt, s0, lat, lon, moveMin, spd, R, mix: mx, keys, cum, tg, cell, agents: [], trails: [], km: Math.cos(lat * rad), dh, nd, odj: nd.length ? odj : 0, starts: [], od: [] };
}

const pick = (cx, r) => { const u = r(); for (let i = 0; i < cx.cum.length; i++) if (u <= cx.cum[i]) return cx.keys[i]; return cx.keys[cx.keys.length - 1]; };
const flat = Math.exp(-3.5 * 0.05);
/* symulacja agentów [from, to) — kroki po komórkach, czas z prędkości (Tobler × pokrycie × tempo kategorii) */
/** liczba wirtualnych osób: 5000, a w trybie odjazdu tyle, żeby każdy parking i przystanek dostał co najmniej jedną osobę (najwyżej 20 000) — inaczej wynik zależy od losowania węzłów */
export const agentsFor = (cx) => (cx.odj && cx.nd && cx.nd.length ? Math.min(20000, Math.max(5000, Math.ceil(cx.nd.length / cx.odj))) : 5000);
export function simulate(cx, from, to, { seed = 1, trailEvery = 125, onStep = null } = {}) {   // onStep(a, k, min) — każdy krok osoby a (symulator ćwiczeń, 17.12.2026)
  const { W, H, v, line, bar, nxt, g } = cx;
  for (let a = from; a < to; a++) {
    const r = rng(seed * 7919 + a * 104729 + 1);
    const gs = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
    let k = cx.s0, h = cx.dh != null ? cx.dh + gs() * 45 * rad : r() * 2 * Math.PI, st = pick(cx, r), left = cx.moveMin * (0.25 + 0.75 * r()), out = 0, stepN = 0, lastDir = -1, done = st === 'zostaje';
    if (cx.odj && r() < cx.odj) { cx.odN = (cx.odN || 0) + 1; k = cx.nd[Math.floor((((cx.odN * 0.6180339887 + seed * 0.2113) % 1) + 1) % 1 * cx.nd.length)];   // węzły po kolei ciągiem złotego podziału — równomiernie, bez skupisk z losowania
      left *= 0.5; h = r() * 2 * Math.PI; if (st === 'zawraca') st = 'bladzi'; }   // odjazd: wysiadł / zaparkował przy węźle, dalej pieszo
    cx.starts.push(k); cx.od.push(k !== cx.s0);
    const tr = a % trailEvery === 0 ? [k] : null, tgt = cx.tg.length ? cx.tg[Math.floor(r() * cx.tg.length)] : null;
    const back = st === 'zawraca' ? left * (0.35 + 0.3 * r()) : 0; let el = 0;
    if (onStep) onStep(a, k, 0);
    while (!done && left > 0 && stepN < 4000) {
      stepN++;
      if (r() < 0.02) { st = pick(cx, r); if (st === 'zostaje') break; }
      const i = k % W, j = (k - i) / W;
      let d = -1;
      const toward = (t) => { const ti = t % W, tj = (t - ti) / W; return Math.atan2(tj - j, ti - i); };
      if (st === 'droga') {
        if (line[k]) {   // na drodze: dalej przed siebie, po komórkach drogi
          let best = -1, bs = -9;
          for (let o = 0; o < 8; o++) { const a2 = i + DIR[o][0], b2 = j + DIR[o][1]; if (a2 < 0 || b2 < 0 || a2 >= W || b2 >= H) continue; const t = b2 * W + a2; if (!line[t] || !v[t]) continue; const sc = Math.cos(Math.atan2(DIR[o][1], DIR[o][0]) - h) + r() * 0.3; if (lastDir >= 0 && o === (lastDir + 4) % 8) continue; if (sc > bs) { bs = sc; best = o; } }
          if (best < 0) { h += Math.PI; lastDir = -1; continue; }   // koniec drogi — zawraca
          d = best;
        } else if (nxt[k] >= 0) { h = toward(nxt[k]); }
        else st = 'kierunek';
      } else if (st === 'bladzi') h += (r() - 0.5) * 1.6;
      else if (st === 'kierunek' || st === 'bariera') h += (r() - 0.5) * 0.25;
      else if (st === 'zawraca') { if (out >= back) h = Math.atan2((cx.s0 - (cx.s0 % W)) / W - j, (cx.s0 % W) - i) + (r() - 0.5) * 0.4; else h += (r() - 0.5) * 0.3; }
      else if (st === 'cel' && tgt) { if (Math.abs((tgt.k % W) - i) + Math.abs((tgt.k - (tgt.k % W)) / W - j) <= 2) break; h = toward(tgt.k) + (r() - 0.5) * 0.3; }
      else if (st === 'wyzej') { let best = -1, be = g.elev[k]; for (let o = 0; o < 8; o++) { const a2 = i + DIR[o][0], b2 = j + DIR[o][1]; if (a2 < 0 || b2 < 0 || a2 >= W || b2 >= H) continue; const t = b2 * W + a2; if (v[t] && g.elev[t] > be + 0.5) { be = g.elev[t]; best = o; } } if (best < 0) break; d = best; }
      if (d < 0) {   // kierunek z kursu; przeszkoda — odbicie w bok
        const o0 = ((Math.round(h / (Math.PI / 4)) % 8) + 8) % 8;
        for (const dd of [0, 1, -1, 2, -2, 3, -3]) { const o = (o0 + dd + 8) % 8, a2 = i + DIR[o][0], b2 = j + DIR[o][1]; if (a2 < 0 || b2 < 0 || a2 >= W || b2 >= H) continue; const t = b2 * W + a2;
          if (st === 'bariera' && dd === 0 && (bar[t] || !v[t])) { done = true; break; }
          if (!v[t] || (bar[t] && st !== 'bladzi' && r() < 0.85)) continue;   // cieku / stromizny zwykle nie pokonuje
          d = o; break; }
        if (done || d < 0) break;
      }
      const a2 = i + DIR[d][0], b2 = j + DIR[d][1], t = b2 * W + a2, dm = (d % 2 ? Math.SQRT2 : 1) * g.m, dh = (g.elev[t] - g.elev[k]) || 0;
      const sp = Math.max(0.2, v[t] * Math.exp(-3.5 * Math.abs(dh / dm + 0.05)) / flat * cx.spd);
      left -= (dm / 1000 / sp) * 60; out += (dm / 1000 / sp) * 60; k = t; lastDir = d; if (d >= 0) h = Math.atan2(DIR[d][1], DIR[d][0]) * 0.5 + h * 0.5;
      if (onStep) onStep(a, k, (el += (dm / 1000 / sp) * 60));
      if (tr && stepN % 3 === 0) tr.push(k);
    }
    cx.agents.push(k);
    if (tr) { tr.push(k); cx.trails.push(tr); }
  }
}

/* środek komórki → lat/lon */
export const cellLL = (cx, k) => { const i = k % cx.W, j = (k - i) / cx.W; return pxToLl((i + cx.g.px0 + 0.5) * cx.f, (j + cx.g.py0 + 0.5) * cx.f); };
const dMeters = (cx, p) => Math.hypot((p.lat - cx.lat) * 111320, (p.lon - cx.lon) * 111320 * cx.km);
const MASS = [0.25, 0.25, 0.25, 0.2, 0.05];
/* wagi: masa w pierścieniach jak w statystyce kategorii; puste pierścienie (teren / czas nie pozwala) — reszta przeskalowana */
export function weights(cx) {
  const n = cx.agents.length, pts = cx.agents.map((k) => cellLL(cx, k)), d = pts.map((p) => dMeters(cx, p));
  const R = cx.R && cx.R.length === 4 ? cx.R : null, b = d.map((x) => (R ? (x < R[0] ? 0 : x < R[1] ? 1 : x < R[2] ? 2 : x < R[3] ? 3 : 4) : 0));
  const cnt = [0, 0, 0, 0, 0]; b.forEach((x) => cnt[x]++);
  /* tryb odjazdu: osoby od węzłów (przystanek, parking) nie podlegają pierścieniom odległości od PLS — mają łącznie masę odj, reszta pierścienie × (1 − odj) */
  const od = cx.odj && cx.od && cx.od.length === n ? cx.od : null, nOd = od ? od.filter(Boolean).length : 0;
  if (od) { cnt.fill(0); b.forEach((x, i) => { if (!od[i]) cnt[x]++; }); }
  const fOd = nOd ? cx.odj : 0, mOk = R ? MASS.reduce((a, m, i) => a + (cnt[i] ? m : 0), 0) || 1 : 1;
  const raw = b.map((x, i) => (od && od[i] ? fOd / nOd : R ? ((1 - fOd) * MASS[x]) / mOk / cnt[x] : (1 - fOd) / (n - nOd))), cap = 25 / n, w = raw.map((x) => Math.min(x, cap)), s = w.reduce((a, x) => a + x, 0);
  const empty = R ? [0, 1, 2, 3].filter((i) => !cnt[i]) : [];
  const sorted = [...d].sort((x, y) => x - y), pq = (p) => sorted[Math.min(n - 1, Math.floor(p * n))] || 0;
  return { pts, d, w: w.map((x) => x / s), empty, raw: [pq(0.25), pq(0.5), pq(0.75), pq(0.95)] };
}
/* gęstość na siatce (rozmyta 2× 3×3), maksimum */
export function density(cx, W8) {
  const { W, H } = cx, a = new Float32Array(W * H), b = new Float32Array(W * H);
  cx.agents.forEach((k, i) => (a[k] += W8.w[i]));
  const blur = (s, t) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let x = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = i + dx, z = j + dy; if (u < 0 || z < 0 || u >= W || z >= H) continue; x += s[z * W + u]; c++; } t[j * W + i] = x / c; } };
  blur(a, b); blur(b, a); blur(a, b);
  let mx = 0; for (let k = 0; k < b.length; k++) if (b[k] > mx) mx = b[k];
  return { d: b, mx };
}
const COMPASS = ['na północ', 'na północny wschód', 'na wschód', 'na południowy wschód', 'na południe', 'na południowy zachód', 'na zachód', 'na północny zachód'];
const kmT = (m) => (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km');
/* gdzie najwięcej osób: grupy wg otoczenia końcowego miejsca (przy PLS / droga / bariera / teren) i kierunku od PLS;
 * opis z przedziałem odległości (10–90% osób z grupy), masa = suma wag, etykieta w punkcie najbliższym środka grupy */
export function hotspots(cx, W8, D, nMax = 3) {
  const { W, H } = cx, G = new Map();
  const near = (k, arr, r) => { const i0 = k % W, j0 = (k - i0) / W; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const a = i0 + dx, b = j0 + dy; if (a >= 0 && b >= 0 && a < W && b < H && arr[b * W + a]) return true; } return false; };
  cx.agents.forEach((k, i) => {
    const p = W8.pts[i], dist = W8.d[i], o = Math.round(((Math.atan2((p.lon - cx.lon) * cx.km, p.lat - cx.lat) / rad + 360) % 360) / 45) % 8;
    const typ = dist < 200 ? 'pls' : near(k, cx.bar, 2) ? 'bariera' : near(k, cx.line, 1) ? 'droga' : 'teren', key = typ === 'pls' ? 'pls' : typ + o;
    let x = G.get(key); if (!x) G.set(key, (x = { typ, o, w: 0, ds: [], la: 0, lo: 0, idx: [] })); x.w += W8.w[i]; x.ds.push(dist); x.la += p.lat * W8.w[i]; x.lo += p.lon * W8.w[i]; x.idx.push(i);
  });
  const NAME = { pls: 'Przy miejscu ostatniego widzenia', droga: 'Droga lub ścieżka', bariera: 'Brzeg cieku, wody albo stromizna', teren: 'Teren' };
  return [...G.values()].filter((x) => x.typ !== 'teren' || x.w > 0.12).sort((a, b) => b.w - a.w).slice(0, nMax).map((x) => {
    const ds = x.ds.sort((a, b) => a - b), q = (f) => ds[Math.min(ds.length - 1, Math.floor(f * ds.length))], c = { lat: x.la / x.w, lon: x.lo / x.w };
    const at = x.idx.reduce((b, i) => { const p = W8.pts[i], e = Math.hypot((p.lat - c.lat) * 111320, (p.lon - c.lon) * 111320 * cx.km); return e < b.e ? { e, p } : b; }, { e: Infinity, p: c }).p;
    const dir = COMPASS[x.o], rng2 = `${kmT(q(0.1)).replace(' km', '')}–${kmT(q(0.9))}`;
    return { lat: at.lat, lon: at.lon, mass: x.w, dist: q(0.5), typ: x.typ, txt: x.typ === 'pls' ? `${NAME.pls}, do 200 m` : `${NAME[x.typ]} ${dir}, ${rng2} od PLS`, short: x.typ === 'pls' ? 'przy PLS' : `${{ droga: 'droga', bariera: 'brzeg', teren: 'teren' }[x.typ]} ${dir.replace('na ', '')}` };
  });
}
/* POA sektorów z wag osób (ROW = poza sektorami) */
export function sectorPoa(W8, sectors, inPoly) {
  const poa = Object.fromEntries(sectors.map((s) => [s.no, 0])); let row = 0;
  W8.pts.forEach((p, i) => { const s = sectors.find((x) => inPoly(p, x.points)); if (s) poa[s.no] += W8.w[i]; else row += W8.w[i]; });
  return { poa, row };
}
