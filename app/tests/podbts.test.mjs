import assert from 'node:assert/strict';
import { rasterPod, cleanTrack, wFromRd, droneSensor, speedFactor } from '../www/js/podraster.js';
import * as BTS from '../www/js/bts.js';
import { clueUpdate, poaDensity } from '../www/js/plan.js';
import * as WED from '../www/js/wedrowka.js';
const LAT = 49.8, LON = 19.0, m2la = (m) => m / 111320, m2lo = (m) => m / (111320 * Math.cos(LAT * Math.PI / 180));
const sq = [{ lat: LAT, lon: LON }, { lat: LAT + m2la(200), lon: LON }, { lat: LAT + m2la(200), lon: LON + m2lo(200) }, { lat: LAT, lon: LON + m2lo(200) }];
/* ślad wężykiem co `sp` m, 1,2 m/s */
function snake(sp, t0 = 0) { const out = []; let t = t0; for (let x = sp / 2, k = 0; x < 200; x += sp, k++) for (let i = 0; i <= 40; i++) { const y = k % 2 ? 200 - i * 5 : i * 5; out.push([LAT + m2la(y), LON + m2lo(x), t]); t += 5000 / 1.2; } return out; }
/* POD z siatki */
{
  const W = 18, a = rasterPod(sq, [snake(36)], { W }), b = rasterPod(sq, [snake(18)], { W });
  assert.ok(a.pod > 0.33 && a.pod < 0.6, 'POD przy odstępie 2W ≈ 0,4 (W·L/A = 0,54) ' + a.pod);
  assert.ok(b.pod > a.pod && b.pod < 0.9, 'gęściej → wyżej ' + b.pod);
  const two = rasterPod(sq, [snake(36), snake(36, 1e7)], { W });   // ten sam przebieg drugi raz
  assert.ok(Math.abs(two.pod - (1 - (1 - a.pod) ** 2)) < 0.08, 'drugie przejście tą samą ścieżką ≈ 1−(1−POD)² ' + two.pod);
  const half = [snake(36).filter((p) => (p[1] - LON) < m2lo(100))];
  const r1 = rasterPod(sq, half, { W }), r2 = rasterPod(sq, half, { W, weightAt: (la, lo) => (lo - LON < m2lo(100) ? 9 : 1) });
  assert.ok(r2.pod > r1.pod * 1.6, 'gęstość POA w przeszukanej połowie podnosi POD ' + r1.pod + ' ' + r2.pod);
  assert.ok(r1.covered > 0.15 && r1.covered < 0.55, 'pokrycie ≈ połowa ' + r1.covered);
  const nocny = rasterPod(sq, [snake(36)], { W: W * 0.5 }); assert.ok(nocny.pod < a.pod);
  const c = cleanTrack([[LAT, LON, 0], [LAT, LON, 60000], [LAT + 0.0000001, LON, 120000], [LAT + m2la(100), LON, 200000], [LAT + 0.1, LON, 201000]]);
  assert.ok(c.km < 0.12 && c.segs.length === 1, 'postój i skok wycięte ' + JSON.stringify(c));
  assert.equal(Math.round(wFromRd(20, 'wysoka')), 36); assert.equal(Math.round(wFromRd(20, 'niska')), 22);
  assert.ok(droneSensor('las', true).eta > droneSensor('las', false).eta, 'noc nie karze termowizji');
  assert.equal(speedFactor(2.5), 1); assert.ok(speedFactor(6) < 0.6);
}
/* BTS */
{
  const b = { lat: LAT, lon: LON, az: 90, hpbw: 65, tech: 'LTE', ta: 10, maxR: 6000 };   // TA 10 → ~820 m
  const at = (d, deg) => ({ lat: LAT + m2la(d * Math.cos(deg * Math.PI / 180)), lon: LON + m2lo(d * Math.sin(deg * Math.PI / 180)) });
  assert.ok(BTS.btsLike(at(820, 90), b) > 0.9, 'w wiązce i w paśmie TA');
  assert.ok(BTS.btsLike(at(820, 270), b) < 0.2 && BTS.btsLike(at(820, 270), b) >= BTS.BTS_MISS, 'za anteną nisko, ale nie zero (namiar może mylić)');
  assert.ok(BTS.btsLike(at(820 - 200, 90), b) > BTS.btsLike(at(820 + 200, 90), b), 'TA asymetryczne: bliżej bardziej prawdopodobne (odbicia)');
  const box = (d) => { const c = at(d, 90); return [{ lat: c.lat - m2la(60), lon: c.lon - m2lo(60) }, { lat: c.lat + m2la(60), lon: c.lon - m2lo(60) }, { lat: c.lat + m2la(60), lon: c.lon + m2lo(60) }, { lat: c.lat - m2la(60), lon: c.lon + m2lo(60) }]; };
  const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], q = poly[j]; if ((a.lat > p.lat) !== (q.lat > p.lat) && p.lon < ((q.lon - a.lon) * (p.lat - a.lat)) / (q.lat - a.lat) + a.lon) c = !c; } return c; };
  const secs = [{ no: 1, points: box(820) }, { no: 2, points: box(2500) }], P = { poa: { 1: 0.3, 2: 0.3 }, row: 0.4 };
  const r = BTS.applyBts(P, secs, b, { inPoly, lkp: at(1500, 90), rOut: 3000 });
  const s = r.P.poa[1] + r.P.poa[2] + r.P.row; assert.ok(Math.abs(s - 1) < 1e-9, 'Bayes BTS sumuje się do 1');
  assert.ok(r.P.poa[1] > 0.6 && r.P.poa[2] < 0.15, JSON.stringify(r.P));
  const flat = () => 300, hill = (la, lo) => (Math.abs(lo - (LON + m2lo(400))) < m2lo(50) ? 500 : 300);
  assert.equal(BTS.losFactor(b, at(820, 90), flat), 1); assert.ok(BTS.losFactor(b, at(820, 90), hill) < 0.1, 'grzbiet zasłania');
  const sh = BTS.btsShapes(b); assert.ok(sh.beam.length > 20 && sh.band && sh.band.r0 > 800 && sh.band.r0 < 840);
}
/* poszlaka */
{
  const P = { poa: { 1: 0.2, 2: 0.3 }, row: 0.5 }, Q = clueUpdate(P, 1, 'potwierdzona');
  assert.ok(Math.abs(Q.poa[1] + Q.poa[2] + Q.row - 1) < 1e-9 && Q.poa[1] > 0.9, JSON.stringify(Q));
  const N = clueUpdate(P, 1, 'niepewna'); assert.ok(N.poa[1] > 0.2 && N.poa[1] < Q.poa[1]);
  assert.ok(Math.abs(N.poa[2] / N.row - 0.6) < 1e-9, 'pozostałe w tej samej proporcji');
  const d = poaDensity({ lkp: { lat: LAT, lon: LON }, R: [500, 1000, 2000, 4000] });
  assert.ok(d(LAT + m2la(100), LON) > d(LAT + m2la(1500), LON) && d(LAT + m2la(1500), LON) > d(LAT + m2la(9000), LON));
}
console.log('POD/BTS/POSZLAKA OK');
/* wędrówka: kierunek odejścia i tryb odjazdu */
import { llToPx, mpp } from '../www/js/teren.js';
{
  const LAT = 49.785, LON = 19.0513, [x, y] = llToPx(LAT, LON), W = 700, H = 700, m = mpp(LAT), K = Math.cos(LAT * Math.PI / 180);
  const g = { px0: Math.floor(x) - 350, py0: Math.floor(y) - 350, W, H, m, elev: new Float32Array(W * H).fill(400), cover: new Uint8Array(W * H).fill(0) };
  const R = [630, 1600, 5300, 10000], east = (W8) => W8.pts.reduce((a, p, i) => a + ((p.lon - LON) * K > Math.abs(p.lat - LAT) ? W8.w[i] : 0), 0);
  const run = (o) => { const cx = WED.prepare(g, { lat: LAT, lon: LON, moveMin: 160, spd: 0.75, R, mix: WED.mixFor('turysta'), ...o }); WED.simulate(cx, 0, 3000); return [cx, WED.weights(cx)]; };
  const [, a] = run({}), [, b] = run({ dot: 90 });
  assert.ok(east(b) > east(a) + 0.15, 'kierunek wschód: więcej osób na wschodzie ' + east(a) + ' ' + east(b));
  const node = { lat: LAT - 0.02, lon: LON - 0.02 }, [cx, c] = run({ nodes: [node], odj: 0.7 });
  const nd = c.pts.reduce((s, p, i) => s + (cx.od[i] ? c.w[i] : 0), 0);
  assert.ok(Math.abs(nd - 0.7) < 0.05, 'masa odjazdu ≈ 0,7 ' + nd);
  assert.ok(Math.abs(c.w.reduce((s, v) => s + v, 0) - 1) < 1e-6);
}
console.log('KIERUNEK / ODJAZD OK');
