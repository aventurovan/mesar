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
