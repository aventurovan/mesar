// Testy modelu terenu (teren.js) na sztucznej siatce: zagrożenia, czas przeszukania, czas dojścia, widoczność, łącze radiowe, podział obszaru.
import assert from 'node:assert/strict';
import * as T from '../www/js/teren.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// siatka 400 × 400 px (~12 m) wokół Starego Bielska; płasko 400 m, z „górą” i jeziorem
const lat0 = 49.78, lon0 = 18.99, [cx, cy] = T.llToPx(lat0, lon0), W = 400, H = 400, px0 = Math.floor(cx) - 200, py0 = Math.floor(cy) - 200;
const elev = new Float32Array(W * H).fill(400), cover = new Uint8Array(W * H).fill(0);
const m = T.mpp(lat0);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const k = j * W + i;
  if (i > 300) elev[k] = 400 + (i - 300) * m * 0.8;        // stok ok. 39° na wschodzie
  if (i < 60 && j < 60) cover[k] = 3;                       // jezioro w rogu NW
  if (i >= 200 && i < 300 && j >= 200) cover[k] = 1;        // las w SE
}
const g = { px0, py0, W, H, elev, cover, m, src: 'test', hasCover: true };
const ll = (i, j) => T.pxToLl(px0 + i + 0.5, py0 + j + 0.5);

// zagrożenia
const hz = T.hazards(g, 30);
ok(hz[100 * W + 350] === 1, 'stok > 30° to zagrożenie'); ok(hz[30 * W + 30] === 2, 'jezioro to woda'); ok(hz[150 * W + 150] === 0, 'płasko bez zagrożenia');
const nh = T.nearestHazard(g, hz, ll(290, 100).lat, ll(290, 100).lon, 300);
ok(nh && nh.kind === 1 && nh.d > 100 && nh.d < 160, 'najbliższy stok ok. 11 px: ' + JSON.stringify(nh));

// czas przeszukania: 1 km² łąki, 6 os. co 15 m przy 2 km/h → 1e6 / (2000 × 90) h ≈ 5,6 h
const sq = (i0, j0, s) => [ll(i0, j0), ll(i0 + s, j0), ll(i0 + s, j0 + s), ll(i0, j0 + s)];
const side = Math.round(1000 / m), e1 = T.sweepTime(g, sq(80, 80, side), 6, 15);
ok(e1 && Math.abs(e1.min - 333) < 25, 'łąka 1 km²: ' + e1.min + ' min'); ok(e1.main === 'otwarty teren', e1.main);
const e2 = T.sweepTime(g, sq(200, 200, 90), 6, 15), e3 = T.sweepTime(g, sq(80, 200, 90), 6, 15);
ok(e2.min > e3.min * 1.5, `las wolniej niż łąka: ${e2.min} vs ${e3.min}`);
ok(T.sweepTime(g, sq(80, 200, 90), 12, 15).min < e3.min * 0.6, 'dwa razy więcej ludzi — mniej czasu');

// czas dojścia: 1 km po płaskim ok. 15 min, jezioro omijane, pod górę wolniej
const st = ll(150, 150), tt = T.travelTime(g, st.lat, st.lon, 60);
const at = (i, j) => tt[j * W + i];
const flat1k = at(150 + Math.round(1000 / m), 150);
ok(flat1k > 12 && flat1k < 18, 'płasko 1 km: ' + flat1k.toFixed(1));
ok(!Number.isFinite(at(30, 30)), 'do wody nie dojdziesz');
ok(at(310, 150) - at(300, 150) > 10, `10 px pod górę 39° to ponad 10 min: ${(at(310, 150) - at(300, 150)).toFixed(1)}`);

// widoczność: z płaskiego widać płaskie, za grzbietem nie
const vs = T.viewshed(g, st.lat, st.lon, 1.7, 1.7, 2000);
ok(vs.mask[150 * W + 250] === 1, 'płasko widać'); ok(vs.pct > 50, 'pct ' + vs.pct);

// łącze radiowe: po płaskim 2 km z antenami 2 m — Fresnel zasłonięty, z masztem 15 m czysto
const a = ll(100, 250), b = ll(100 + Math.round(2000 / m), 250);
const l1 = T.linkProfile(g, a, b, 2, 2), l2 = T.linkProfile(g, a, b, 15, 15);
ok(!l1.clear && Math.abs(l1.D - 2000) < 30, 'nisko: strefa Fresnela zasłonięta'); ok(l2.clear, 'maszt 15 m: czysto');

// podział obszaru: 1 km² na cel 60 min → kilka sektorów, każdy ≤ 5 narożników, suma czasu ≈ całość
const parts = T.splitArea(g, sq(80, 80, side), [], { people: 6, spacing: 15, target: 60 });
ok(parts.length >= 4 && parts.length <= 8, 'liczba sektorów ' + parts.length);
ok(parts.every((p) => p.points.length >= 3 && p.points.length <= 5), 'maks. 5 narożników');
ok(parts.every((p) => p.est.min <= 60 * 1.3 + 5), 'każdy sektor blisko celu: ' + parts.map((p) => p.est.min));
const sum = parts.reduce((s, p) => s + p.est.min, 0); ok(Math.abs(sum - e1.min) < e1.min * 0.12, `suma ${sum} ≈ ${e1.min}`);
// z barierą (droga przez środek) pierwsze cięcie idzie po drodze
const road = [ll(80 + side / 2 + 3, 60), ll(80 + side / 2 - 3, 80 + side + 20)];
const p2 = T.splitArea(g, sq(80, 80, side), [road], { people: 6, spacing: 15, target: 200 });
ok(p2.length === 2, 'jedno cięcie po drodze: ' + p2.length);

// 19.12.2026: cięcie po linii łamanej — potok z zakolem dzieli obszar wzdłuż koryta, nie prostą
const bend = Object.assign([ll(80 + side / 2, 60), ll(80 + side / 2 + 8, 80 + side / 2), ll(80 + side / 2, 80 + side + 20)], { kind: 'ciek' });
const p3 = T.splitArea(g, sq(80, 80, side), [bend], { people: 6, spacing: 15, target: 200 });
const bp = bend[1], hasBend = p3.filter((q) => q.points.some((p) => Math.hypot((p.lat - bp.lat) * 111320, (p.lon - bp.lon) * 111320 * Math.cos(lat0 * Math.PI / 180)) < 5));
ok(p3.length === 2 && hasBend.length === 2, 'cięcie po zakolu potoku w obu sektorach: ' + p3.length + '/' + hasBend.length);
ok(p3.every((q) => (q.by || []).includes('ciek')), 'sektor wie, że granicą jest ciek');
// grzbiety: siatka z grzbietem N–S (stoki ok. 9°) — linia grzbietu blisko środka
const Wr = 240, Hr = 240, er = new Float32Array(Wr * Hr), cr = new Uint8Array(Wr * Hr);
for (let j = 0; j < Hr; j++) for (let i = 0; i < Wr; i++) er[j * Wr + i] = 400 + 240 - Math.abs(i - 120) * 2 + j * 0.05;
const gr = { px0, py0, W: Wr, H: Hr, elev: er, cover: cr, m, src: 'test', hasCover: true };
const rl = T.ridges(gr);
const cxr = T.pxToLl(px0 + 120, py0 + 120).lon, km0 = 111320 * Math.cos(lat0 * Math.PI / 180);
ok(rl.length >= 1 && rl.some((l) => l.length >= 2 && l.every((p) => Math.abs(p.lon - cxr) * km0 < 40)), 'grzbiet wzdłuż osi: ' + rl.length + ' linii');
const flat = T.ridges({ ...gr, elev: new Float32Array(Wr * Hr).fill(300) });
ok(flat.length === 0, 'na płaskim nie ma grzbietów');

// 19.12.2026: sieć pocięta na odcinki 100 m (jak BDOT10k) — cięcia idą po sieci, nie prostą
const mk = (x, y) => T.pxToLl(px0 + 80 + x / m + 0.5, py0 + 80 + y / m + 0.5), net = [];
for (let k = 1; k <= 3; k++) for (let y = -200; y < 1200; y += 100) net.push(Object.assign([mk(k * 250 + 30 * Math.sin(y / 200), y), mk(k * 250 + 30 * Math.sin((y + 100) / 200), y + 100)], { kind: 'droga' }));
const p4 = T.splitArea(g, sq(80, 80, side), net, { people: 6, spacing: 15, target: 150 });
ok(p4.length >= 2 && p4.every((q) => (q.by || []).includes('droga')), 'cięcia po sieci dróg z krótkich odcinków: ' + p4.map((q) => q.by.join('+')));

console.log(`teren: ${n} sprawdzeń OK`);
