/* Walidacja modelu wędrówki (MapScore, Koester / Twardy): przypadki tylko w adresie (#[...]) — strona nie zawiera danych akcji.
 * przypadek: [id, kategoria, płeć, transport, [lat, lon] PLS, [lat, lon] odnalezienia, godziny, kierunek odejścia?] */
import * as TER from '../js/teren.js';
import * as WED from '../js/wedrowka.js';
import { ringInfo } from '../js/isrid.js';
import { theoMove } from '../js/plan.js';
import { osmPoints } from '../js/osm.js';
import { MESAR_TILES } from '../js/maps.js';
let C = []; try { C = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { C = []; }
async function bariery(b) {
  const lines = []; const [x0, y0] = TER.llToPx(b.n, b.w).map((v) => Math.floor(v / TER.N)), [x1, y1] = TER.llToPx(b.s, b.e).map((v) => Math.floor(v / TER.N));
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { try { const r = await fetch(`${MESAR_TILES}/osm/bariery_${x}_${y}.json`); if (!r.ok) continue; const j = await r.json(); for (const k of ['d', 'c']) for (const cs of j[k] || []) { const l = []; for (let i = 0; i + 1 < cs.length; i += 2) l.push({ lon: cs[i], lat: cs[i + 1] }); l.kind = k === 'c' ? 'ciek' : 'droga'; lines.push(l); } } catch {} }
  return lines;
}
/* MapScore: (komórek mniej prawdopodobnych − bardziej prawdopodobnych) / wszystkich; 0 = losowo, 1 = idealnie */
function mapscore(vals, kf) { const v = vals[kf]; let lo = 0, hi = 0; for (const x of vals) { if (x < v) lo++; else if (x > v) hi++; } return (lo - hi) / vals.length; }
async function val() {
  const out = [];
  for (const [id, cat, plec, tr, pls, fd, h, dot] of C) {
    document.getElementById('st').textContent = 'liczę ' + id + '…';
    const odj = tr === 'samochód' || tr === 'komunikacja' ? 0.7 : ['depresja', 'kryzys'].includes(cat) && tr === 'nie wiadomo' ? 0.25 : 0;
    const ri = ringInfo(cat, 'gory', '', { plec, transport: tr }), R = ri.r, tm = theoMove(h * 60, cat);
    const rMax = odj ? 9000 : Math.min(9000, Math.max(1500, Math.min(tm.maxKm * 1000, R[3] * 1.1))), box = TER.boxAround(pls[0], pls[1], 10000);
    const bx = TER.boxAround(pls[0], pls[1], rMax + 300), g = await TER.grid(bx, 64); if (!g) { out.push({ id, err: 'brak terenu' }); continue; }
    const gc = TER.coarsen(g, 4), lines = await bariery(bx);
    const nodes = odj ? await osmPoints(bx, ['parking', 'przystanek']).catch((e) => (console.log(e), [])) : [];
    const S = 200, cell = 100, km = Math.cos(pls[0] * Math.PI / 180), ij = (la, lo) => { const i = Math.floor(((lo - pls[1]) * 111320 * km + 10000) / cell), j = Math.floor(((la - pls[0]) * 111320 + 10000) / cell); return i < 0 || j < 0 || i >= S || j >= S ? -1 : j * S + i; };
    const ring = new Float64Array(S * S), MASS = [0.25, 0.25, 0.25, 0.2, 0.05], Rx = [0, ...R, R[3] * 2];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const d = Math.hypot((i + 0.5) * cell - 10000, (j + 0.5) * cell - 10000); let b = 0; while (b < 4 && d >= Rx[b + 1]) b++; const area = Math.PI * (Rx[b + 1] ** 2 - Rx[b] ** 2); ring[j * S + i] = d < Rx[5] ? (MASS[b] * cell * cell) / area : 1e-15; }
    const kf = ij(fd[0], fd[1]), SEEDS = [1, 2, 3, 4, 5], msW = [], msM = []; let cx, W8;
    for (const seed of SEEDS) {   // kilka przebiegów z różnym ziarnem — średnia i rozrzut
      document.getElementById('st').textContent = `liczę ${id} (przebieg ${seed}/${SEEDS.length})…`; await new Promise((r) => setTimeout(r, 0));
      cx = WED.prepare(gc, { lat: pls[0], lon: pls[1], moveMin: tm.moveMin, spd: tm.k, R, mix: WED.mixFor(cat, { targets: 0 }), lines, dot, nodes, odj });
      WED.simulate(cx, 0, WED.agentsFor(cx), { seed }); W8 = WED.weights(cx);
      const wed = new Float64Array(S * S); W8.pts.forEach((p, i) => { const k = ij(p.lat, p.lon); if (k >= 0) wed[k] += W8.w[i]; });
      const bl = new Float64Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = i + dx, b = j + dy; if (a >= 0 && b >= 0 && a < S && b < S) s += wed[b * S + a]; } bl[j * S + i] = s / 9 + 1e-12; }
      msW.push(mapscore(bl, kf)); msM.push(mapscore(bl.map((x, k) => 0.5 * x + 0.5 * ring[k]), kf));
    }
    const st = (a) => ({ sr: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3), min: +Math.min(...a).toFixed(3), max: +Math.max(...a).toFixed(3) });
    out.push({ id, cat, src: ri.src, lines: lines.length, terrain: g.src, dist: Math.round(Math.hypot((fd[0] - pls[0]) * 111320, (fd[1] - pls[1]) * 111320 * km)), ms_rings: +mapscore(ring, kf).toFixed(3), ms_wed: st(msW), ms_mix: st(msM), reachKm: +(Math.max(...W8.d) / 1000).toFixed(1), empty: W8.empty, nodes: nodes.length, agents: WED.agentsFor(cx), missTiles: g.miss, odj: cx.odj, dot: dot ?? null });
  }
  return out;
}

val().then((r) => { document.getElementById('st').textContent = 'gotowe'; document.getElementById('out').textContent = JSON.stringify(r); }, (e) => { document.getElementById('st').textContent = 'błąd: ' + e.message; });
