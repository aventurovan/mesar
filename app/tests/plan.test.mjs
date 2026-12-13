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
