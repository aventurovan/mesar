// Planowanie P1: źródło planu, wspólny model, podpowiedź kategorii, pilność.
import assert from 'node:assert/strict';
import { effSrc, mesarPlan, zonesOf, suggestCat, urgency } from '../www/js/plan.js';
import { rings } from '../www/js/isrid.js';

const now = 1_800_000_000_000, ok = { on: true, plan: {}, at: now - 60e3, err: null };
assert.deepEqual(effSrc('mesar', ok, now), { src: 'mesar', fallback: false, why: '' });
assert.equal(effSrc('saria', ok, now).src, 'saria');
assert.equal(effSrc('zapas', ok, now).src, 'saria');
const off = effSrc('zapas', { ...ok, at: now - 11 * 60e3 }, now); assert.equal(off.src, 'mesar'); assert.equal(off.fallback, true); assert.match(off.why, /10 min/);
assert.equal(effSrc('zapas', { on: false }, now).why, 'SARIA nie jest połączona');
const st = effSrc('saria', { ...ok, err: 'HTTP 503' }, now); assert.equal(st.src, 'saria'); assert.equal(st.stale, true);   // źródło SARIA zostaje SARIA — bez cichego przejęcia

const R = rings('demencja', 'gory');
const p = mesarPlan({ lkp: { lat: 49.78, lon: 19.0 }, profile: 'demencja', terrain: 'gory', rings: R, w: { wiek: '78' }, now });
assert.equal(p.type, 'FeatureCollection'); assert.equal(p.source, 'mesar');
assert.equal(p.features.filter((f) => f.properties.kind === 'zone').length, 4);
const z = zonesOf(p); assert.deepEqual(z.map((x) => x.percentile), [25, 50, 75, 95]); assert.equal(z[3].radius_m, R[3]); assert.equal(z[0].lat, 49.78);
// plan z SARIA (umowa: percentile_max) czytany tak samo
const sar = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [19, 49.7] }, properties: { kind: 'zone', percentile_max: 50, radius_m: 900 } }] };
assert.deepEqual(zonesOf(sar).map((x) => [x.percentile, x.radius_m, x.source]), [[50, 900, 'saria']]);
assert.equal(p.mesar.profile.age, 78);

assert.equal(suggestCat({ zdrowie: 'Alzheimer, cukrzyca', wiek: '80' }).cat, 'demencja');
assert.equal(suggestCat({ wiek: '5' }).cat, 'dziecko46');
assert.equal(suggestCat({ wiek: '14' }).cat, 'mlodziez');
assert.equal(suggestCat({ wiek: '45', kierunek: 'do lasu na grzyby' }).cat, 'grzybiarz');
assert.equal(suggestCat({ wiek: '45' }), null);

const u = urgency({ w: { wiek: '78', zdrowie: 'demencja, cukrzyca' }, cat: 'demencja', tempC: 3, sunsetH: 0.5, terrain: 'gory' });
assert.equal(u.level, 'wysoka'); assert.ok(u.reasons.some((r) => r.startsWith('pogoda')), u.reasons);
const lo = urgency({ w: { wiek: '35', zdrowie: 'zdrowy', wypos: ['tel', 'ciepl', 'lat'] }, cat: 'mysliwy', tempC: 18, sunsetH: 8, terrain: 'plaski' });
assert.equal(lo.level, 'niska', JSON.stringify(lo.f));
const ov = urgency({ w: { wiek: '35', zdrowie: 'zdrowy', wypos: ['tel', 'ciepl'], urgOv: { pogoda: 1 } }, cat: 'turysta', tempC: 18, sunsetH: 8, terrain: 'plaski' });
assert.equal(ov.f.find((x) => x.k === 'pogoda').v, 1); assert.equal(ov.f.find((x) => x.k === 'pogoda').why, 'ustawione ręcznie');
console.log('PLAN OK');
// P2: obszar teoretyczny, typowanie sektorów
import { theoMove, inPoly, lenIn, secType } from '../www/js/plan.js';
assert.equal(theoMove(0, 'demencja'), null);
const tm = theoMove(180, 'demencja'); assert.equal(tm.moveMin, 90); assert.equal(tm.k, 0.55);
assert.equal(theoMove(24 * 60, 'turysta').moveMin, 480);
const sq = [{ lat: 0, lon: 0 }, { lat: 0, lon: 0.01 }, { lat: 0.01, lon: 0.01 }, { lat: 0.01, lon: 0 }];
assert.ok(inPoly({ lat: 0.005, lon: 0.005 }, sq)); assert.ok(!inPoly({ lat: 0.02, lon: 0.005 }, sq));
const river = Object.assign([{ lat: 0.005, lon: -0.01 }, { lat: 0.005, lon: 0.02 }], { kind: 'ciek' });
assert.ok(Math.abs(lenIn(sq, [river], 'ciek') - 1113) < 100, lenIn(sq, [river], 'ciek'));   // jeden długi odcinek: liczy się tylko część w środku
const river2 = Object.assign([...Array(31)].map((_, i) => ({ lat: 0.005, lon: -0.01 + i * 0.001 })), { kind: 'ciek' });
assert.ok(Math.abs(lenIn(sq, [river2], 'ciek') - 1113) < 150, lenIn(sq, [river2], 'ciek'));
assert.equal(secType(sq, { lkp: { lat: 0.001, lon: 0.001 } }), 'rdzen');
assert.equal(secType(sq, { lines: [river2], ha: 120 }), 'woda');
assert.equal(secType(sq, { lines: [], ha: 120 }), 'teren');
console.log('PLAN P2 OK');
// P2: zasięg marszu na siatce terenu — ciek (woda) jako bariera, wolniejsze tempo kategorii
import * as TER from '../www/js/teren.js';
{
  const [cx, cy] = TER.llToPx(49.785, 19.05).map(Math.floor), N = 1024, x0 = cx - 512, y0 = cy - 512;
  const g = { px0: x0, py0: y0, W: N, H: N, elev: new Float32Array(N * N).fill(400), cover: new Uint8Array(N * N).fill(1), m: TER.mpp(49.785) };
  for (let j = 0; j < N; j++) for (let i = 562; i < 566; i++) g.cover[j * N + i] = 3;   // ciek 50 komórek (~600 m) na wschód
  const gc = TER.coarsen(g, 2), T = TER.travelTime(gc, 49.785, 19.05, 90, 0.55), ring = TER.reachRing(gc, T, 49.785, 19.05, 90, 4000, 4);
  const [n, e, s, w] = ring.map((p) => p.d);
  assert.ok(e < 700 && w > 2000, JSON.stringify({ n, e, s, w }));   // na wschód kończy się na cieku, na zachód ~2,5 km (las 3 km/h × 0,55 × 1,5 h)
  assert.ok(w < 2800, w);
  const fast = TER.reachRing(gc, TER.travelTime(gc, 49.785, 19.05, 90, 1), 49.785, 19.05, 90, 8000, 4)[3].d;
  assert.ok(fast > w * 1.5, [fast, w]);
}
console.log('PLAN P2 TEREN OK');
// P3–P5
import { poaModel, mattson, setOne, blend, sweepW, podCalc, cumPod, bayes, rank, trackLenIn } from '../www/js/plan.js';
{
  const lkp = { lat: 49.78, lon: 19.0 }, R = [300, 800, 1900, 3200], k = Math.cos(49.78 * Math.PI / 180);
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ lat: lkp.lat + y / 111320, lon: lkp.lon + x / (111320 * k) }));
  const secs = [{ no: 1, points: box(-200, -200, 200, 200) }, { no: 2, points: box(1000, -200, 1400, 200) }];
  const m = poaModel({ lkp, R, sectors: secs, step: 20 });
  assert.ok(m.poa[1] > m.poa[2] * 3, m);   // rdzeń bliżej ostatniego miejsca = więcej
  assert.ok(Math.abs(m.poa[1] + m.poa[2] + m.row - 1) < 1e-9);
  assert.ok(m.poa[1] > 0.1 && m.poa[1] < 0.2, m.poa[1]);   // kwadrat 400 m: ~ 25% × (0,16 km² / 0,28 km²) ≈ 0,14
  const c = mattson([{ scores: { 1: 60, 2: 20, ROW: 20 } }, { scores: { 1: 30, 2: 50, ROW: 20 } }], [1, 2]);
  assert.equal(c.n, 2); assert.ok(Math.abs(c.poa[1] - 0.45) < 1e-9); assert.ok(Math.abs(c.spread[2] - 0.3) < 1e-9);
  const s1 = setOne({ poa: { 1: 0.4, 2: 0.4 }, row: 0.2 }, 1, 0.6); assert.ok(Math.abs(s1.poa[2] - 0.2667) < 1e-3 && Math.abs(s1.poa[1] + s1.poa[2] + s1.row - 1) < 1e-9);
  assert.ok(Math.abs(blend({ poa: { 1: 0.4 }, row: 0.6 }, { poa: { 1: 0.2 }, row: 0.8 }).poa[1] - 0.3) < 1e-9);
  assert.equal(sweepW({ cover: 'las' }), 18); assert.equal(sweepW({ cover: 'las', night: true, cat: 'demencja' }), 18 * 0.5 * 0.7);
  const g = podCalc('gps', { W: 20, L: 5000, A: 100000 }); assert.ok(Math.abs(g.c - 1) < 1e-9 && Math.abs(g.pod - 0.632) < 1e-3);
  assert.ok(Math.abs(podCalc('zespol', { pct: 80, condEff: 0.8 }).pod - 0.64) < 1e-9);
  assert.ok(Math.abs(cumPod([{ pod: 0.5 }, { pod: 0.5 }]) - 0.75) < 1e-9);
  const b = bayes({ poa: { 1: 0.5, 2: 0.3 }, row: 0.2 }, 1, 0.6);
  assert.ok(Math.abs(b.poa[1] - 0.2 / 0.7) < 1e-9 && Math.abs(b.poa[1] + b.poa[2] + b.row - 1) < 1e-9 && b.row > 0.2);
  const r = rank({ poa: { 1: 0.3, 2: 0.3 }, row: 0.4 }, [{ no: 1 }, { no: 2 }], { hoursOf: (s) => (s.no === 1 ? 3 : 1) });
  assert.equal(r[0].no, 2);   // ta sama POA, krótsza praca = więcej na godzinę
  const L = trackLenIn([[0.005, -0.01, 0], [0.005, 0.02, 0]], [{ lat: 0, lon: 0 }, { lat: 0, lon: 0.01 }, { lat: 0.01, lon: 0.01 }, { lat: 0.01, lon: 0 }]);
  assert.ok(Math.abs(L - 1113) < 100, L);
}
console.log('PLAN P3–P5 OK');

/* ---------- 14.12.2026: Grampian (płeć, transport), depresja, miejsca z wywiadu, nazwy sektorów ---------- */
import { ringInfo } from '../www/js/isrid.js';
import { questions, answered, placeTargets, warnings } from '../www/js/wywiad.js';
import { secLabel, secShort, encode as encF, decode as decF, T as TF } from '../www/js/sarproto.js';
{
  const k = ringInfo('demencja', 'gory', '', { plec: 'K', transport: 'pieszo' }), m = ringInfo('demencja', 'gory', '', { plec: 'M', transport: 'pieszo' });
  assert.deepEqual(k.r, [190, 700, 1600, 5800]); assert.deepEqual(m.r, [630, 1600, 5300, 10000]);
  assert.ok(/Grampian/.test(m.src));
  assert.deepEqual(ringInfo('demencja', 'gory', '', { transport: 'pieszo' }).r, m.r);   // płeć nieznana → szersze
  assert.ok(ringInfo('demencja', 'gory', '', { plec: 'M', transport: 'rower' }).src.startsWith('ISRID'));
  assert.ok(ringInfo('depresja', 'gory', '', { plec: 'M', transport: 'samochód' }).r[1] >= 20000);
  assert.ok(/nieznany/.test(ringInfo('demencja', 'gory', '', { plec: 'M' }).note));
  assert.equal(suggestCat({ zdrowie: 'depresja, leczy się' }).cat, 'depresja');
  assert.equal(suggestCat({ zdrowie: 'depresja', kierunek: 'zostawił list pożegnalny' }).cat, 'kryzys');
  const q = questions('demencja'); assert.ok(q[0].star && q.some((x) => x.id === 'okres') && q.some((x) => x.id === 'telefon'));
  assert.ok(questions('depresja').some((x) => x.id === 'smierc'));
  assert.equal(answered('demencja', { okres: 'lata 70.' }).n, 1);
  assert.ok(warnings({ wiek: '78', transport: 'pieszo' }, 'demencja').some((x) => x.k === 'samob'));
  assert.ok(!warnings({ wiek: '50', transport: 'pieszo' }, 'demencja').some((x) => x.k === 'samob'));
  assert.ok(warnings({ odp: { smierc: 'tak, pisał SMS' }, transport: 'pieszo' }, 'depresja').some((x) => x.k === 'pilne'));
  // miejsca z wywiadu: sektor z domem dostaje część POA
  const lkp = { lat: 50, lon: 19 }, dom = { lat: 50.02, lon: 19 };   // dom 2,2 km na północ (poza 95% = 2 km)
  const sq = (la, lo, d) => [{ lat: la - d, lon: lo - d }, { lat: la - d, lon: lo + d }, { lat: la + d, lon: lo + d }, { lat: la + d, lon: lo - d }];
  const secs = [{ no: 1, points: sq(50, 19, 0.003) }, { no: 2, points: sq(50.02, 19, 0.004) }];
  const a = poaModel({ lkp, R: [200, 500, 1000, 2000], sectors: secs }), b = poaModel({ lkp, R: [200, 500, 1000, 2000], sectors: secs, targets: placeTargets([{ typ: 'dom', ...dom }]), share: 0.2 });
  assert.ok(b.poa[2] - a.poa[2] * 0.8 > 0.18, JSON.stringify([a, b]));
  assert.ok(b.poa[1] < a.poa[1] && Math.abs(b.poa[1] - a.poa[1] * 0.8) < 0.01);
  // nazwy sektorów: rodzaj w ramce, stare ramki bez rodzaju
  assert.equal(secLabel({ no: 3 }), 'S-03'); assert.equal(secLabel({ no: 3, cls: 3, cn: 2 }), 'DRON-02'); assert.equal(secShort({ no: 3, cls: 3, cn: 2 }), 'D2');
  const base = { lat: 49.8, lon: 19 }, pts = sq(49.801, 19.001, 0.001);
  const f = decF(encF({ type: TF.SECTOR, id: 0, seq: 1, no: 4, team: 2, points: pts, cls: 5, cn: 1 }, base), base);
  assert.equal(f.cls, 5); assert.equal(f.cn, 1); assert.equal(f.points.length, 4);
  const g = decF(encF({ type: TF.SECTOR, id: 0, seq: 1, no: 4, team: 2, points: pts }, base), base);
  assert.equal(g.cls, undefined);
}
console.log('WYWIAD / GRAMPIAN / NAZWY SEKTORÓW OK');

/* ---------- model wędrówki (wedrowka.js): świat syntetyczny — las, droga wschód–zachód 55 m na północ, ciek 600 m na wschód ---------- */
import * as WED from '../www/js/wedrowka.js';
import { llToPx, mpp } from '../www/js/teren.js';
{
  const LAT = 49.785, LON = 19.0513, [x, y] = llToPx(LAT, LON), W = 700, H = 700, m = mpp(LAT), K = Math.cos(LAT * Math.PI / 180);
  const g = { px0: Math.floor(x) - 350, py0: Math.floor(y) - 350, W, H, m, elev: new Float32Array(W * H).fill(400), cover: new Uint8Array(W * H).fill(1) };
  for (let j = 0; j < H; j++) for (let i = 350 + Math.round(600 / m); i < 350 + Math.round(600 / m) + 3; i++) g.cover[j * W + i] = 3;
  const road = Object.assign([...Array(41)].map((_, i) => ({ lat: LAT + 0.0005, lon: LON - 0.05 + i * 0.0025 })), { kind: 'droga' });
  const t0 = Date.now(), cx = WED.prepare(g, { lat: LAT, lon: LON, moveMin: 160, spd: 0.75, R: [630, 1600, 5300, 10000], mix: WED.mixFor('demencja'), lines: [road] });
  WED.simulate(cx, 0, 5000); const W8 = WED.weights(cx), D = WED.density(cx, W8), hs = WED.hotspots(cx, W8, D);
  assert.ok(Date.now() - t0 < 5000, 'za wolno');
  assert.equal(W8.pts.filter((p) => (p.lon - LON) * 111320 * K > 640).length, 0, 'ktoś przeszedł przez ciek');
  assert.ok(Math.abs(W8.w.reduce((a, b) => a + b, 0) - 1) < 1e-6);
  assert.ok(hs[0].typ === 'droga' && /zachód/.test(hs[0].txt) && hs[0].mass > 0.2, JSON.stringify(hs));
  assert.ok(hs.some((h) => h.typ === 'pls'));
  // dopasowanie do pierścieni: ważona mediana odległości blisko 50% statystyki
  const ord = W8.d.map((d, i) => [d, W8.w[i]]).sort((a, b) => a[0] - b[0]); let c = 0, med = 0; for (const [d, w] of ord) { c += w; if (c >= 0.5) { med = d; break; } }
  assert.ok(med > 1100 && med < 2100, 'mediana ' + med);
  const P = WED.sectorPoa(W8, [{ no: 1, points: [{ lat: LAT, lon: LON - 0.03 }, { lat: LAT + 0.002, lon: LON - 0.03 }, { lat: LAT + 0.002, lon: LON - 0.005 }, { lat: LAT, lon: LON - 0.005 }] }], inPoly);
  assert.ok(P.poa[1] > 0.1 && Math.abs(P.poa[1] + P.row - 1) < 1e-6, JSON.stringify(P));
  assert.ok(!WED.mixFor('kryzys').cel && WED.mixFor('kryzys', { targets: 2 }).cel > 0);
}
console.log('WĘDRÓWKA OK');
