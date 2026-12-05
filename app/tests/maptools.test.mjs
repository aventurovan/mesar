// Testy narzędzi mapy: UTM/MGRS względem pyproj i biblioteki mgrs (wartości wzorcowe wpisane poniżej), pas wzdłuż linii, profil.
import { toPUWG92, fromPUWG92, toUTM, fromUTM, toMGRS, fromMGRS, fmtLL, parseGrid, corridorSectors, areaHa, distM, lineLen, sampleLine, profileStats, bearing } from '../www/js/maptools.js';
import assert from 'node:assert/strict';
const REF = [{"lat": 49.7805, "lon": 18.9752, "zone": 34, "e": 354233.91008815536, "n": 5516193.23217901, "mgrs": "34UCA5423316193"}, {"lat": 50.23623, "lon": 19.33868, "zone": 34, "e": 381525.4719603719, "n": 5566216.8503913, "mgrs": "34UCA8152566216"}, {"lat": 54.35, "lon": 18.65, "zone": 34, "e": 347267.325306028, "n": 6025009.759656059, "mgrs": "34UCF4726725009"}, {"lat": 49.2, "lon": 22.9, "zone": 34, "e": 638409.8356885465, "n": 5451426.760392395, "mgrs": "34UFV3840951426"}, {"lat": 52.23, "lon": 21.01, "zone": 34, "e": 500682.98158323986, "n": 5786620.016394134, "mgrs": "34UEC0068286620"}, {"lat": 51.1, "lon": 17.03, "zone": 33, "e": 642131.6140306586, "n": 5662905.248573477, "mgrs": "33UXS4213162905"}, {"lat": 49.66, "lon": 18.82, "zone": 34, "e": 342672.84780308127, "n": 5503110.889439145, "mgrs": "34UCA4267203110"}, {"lat": -33.9, "lon": 151.2, "zone": 56, "e": 333568.9410115521, "n": 6247473.33684402, "mgrs": "56HLH3356847473"}, {"lat": 60.5, "lon": 5.3, "zone": 32, "e": 296817.4246798286, "n": 6712810.071865152, "mgrs": "32VKN9681712810"}];
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
for (const r of REF) {
  const u = toUTM(r.lat, r.lon);
  ok(u.zone === r.zone && Math.abs(u.e - r.e) < 0.05 && Math.abs(u.n - r.n) < 0.05, `UTM ${r.lat},${r.lon}: ${u.zone} ${u.e} ${u.n} zamiast ${r.zone} ${r.e} ${r.n}`);
  const b = fromUTM(u.zone, u.e, u.n, r.lat < 0); ok(Math.abs(b.lat - r.lat) < 1e-7 && Math.abs(b.lon - r.lon) < 1e-7, 'UTM odwrotnie');
  ok(toMGRS(r.lat, r.lon).replace(/\s/g, '') === r.mgrs, `MGRS ${r.lat},${r.lon}: ${toMGRS(r.lat, r.lon)} zamiast ${r.mgrs}`);
  const g = fromMGRS(r.mgrs); ok(g && distM(g, r) < 1.6, `MGRS odwrotnie ${r.mgrs}: ${JSON.stringify(g)}`);
  const p = parseGrid(fmtLL(r.lat, r.lon, 'utm')); ok(p && distM(p, r) < 1.2, 'parseGrid UTM');
  const p2 = parseGrid(fmtLL(r.lat, r.lon, 'mgrs')); ok(p2 && distM(p2, r) < 1.6, 'parseGrid MGRS');
}
ok(fmtLL(49.7805, 18.9752, 'dd') === 'N49.78050, E18.97520', fmtLL(49.7805, 18.9752, 'dd'));
ok(fmtLL(49.7805, 18.9752, 'dms') === 'N49°46\'49.8", E18°58\'30.7"', fmtLL(49.7805, 18.9752, 'dms'));
ok(parseGrid('Tartaczna 5') === null && parseGrid('49.78 18.97') === null, 'parseGrid nie łapie adresów ani stopni');
// pas wzdłuż linii: 1 km prosto na północ, potem 500 m na wschód; pas 100 m, odcinki do 300 m
const A = { lat: 49.78, lon: 18.975 }, B = { lat: 49.78 + 1000 / 111195, lon: 18.975 }, C = { lat: B.lat, lon: 18.975 + 500 / (111195 * Math.cos(B.lat * Math.PI / 180)) };
const S = corridorSectors([A, B, C], 100, 300);
ok(S.length === 4 + 2, 'liczba odcinków: ' + S.length);
ok(S.every((q) => q.length === 4), 'każdy sektor ma 4 narożniki (≤ 5 w ramce radiowej)');
const total = S.reduce((s, q) => s + areaHa(q), 0); ok(Math.abs(total - 15) < 0.6, 'powierzchnia pasa ok. 15 ha: ' + total.toFixed(2));
for (let i = 0; i < S.length - 1; i++) ok(distM(S[i][1], S[i + 1][0]) < 0.01 && distM(S[i][2], S[i + 1][3]) < 0.01, 'sąsiednie sektory mają wspólny bok');
ok(Math.abs(distM(S[0][0], S[0][3]) - 100) < 0.5, 'szerokość pasa 100 m');
ok(corridorSectors([A], 100, 300).length === 0 && corridorSectors([A, A], 100, 300).length === 0, 'za krótka linia');
ok(Math.abs(lineLen([A, B, C]) - 1500) < 2 && Math.abs(bearing(A, B)) < 0.01 && Math.abs(bearing(B, C) - 90) < 0.5, 'długość i azymut');
const sm = sampleLine([A, B, C], 25); ok(sm.length >= 60 && sm.length <= 62 && Math.abs(sm[sm.length - 1].d - 1500) < 2, 'próbkowanie: ' + sm.length);
const ps = profileStats([400, 401, 410, 405, 430, null, 420]); ok(ps.min === 400 && ps.max === 430 && ps.up === 35 && ps.down === 15 && ps.partial, JSON.stringify(ps));
console.log(n + ' testów narzędzi mapy OK');

// PUWG 1992 (EPSG:2180) względem pyproj: x = północ, y = wschód; dokładność < 5 cm także 4,5° od południka 19°
const P92 = [[49.7805, 18.9752, 212571.519, 498215.113], [52.2297, 21.0122, 486757.209, 637382.204], [54.35, 18.65, 720712.953, 477257.412], [49.2, 22.9, 155375.625, 783994.751], [51.1, 14.5, 368879.761, 185079.021], [53.9, 23.4, 679574.859, 788935.15]];
for (const [la, lo, x, y] of P92) {
  const q = toPUWG92(la, lo); ok(Math.abs(q.x - x) < 0.05 && Math.abs(q.y - y) < 0.05, `PUWG92 ${la},${lo}: ${q.x},${q.y}`);
  const b = fromPUWG92(x, y); ok(distM(b, { lat: la, lon: lo }) < 0.05, `PUWG92 wstecz ${la},${lo}`);
}
ok(fmtLL(52.2297, 21.0122, 'puwg') === 'x 486757  y 637382', fmtLL(52.2297, 21.0122, 'puwg'));
for (const t of ['x 486757 y 637382', 'X=486757,21; Y=637382,2', 'PUWG 1992: 486757 637382']) { const r = parseGrid(t); ok(r && distM(r, { lat: 52.2297, lon: 21.0122 }) < 2, t); }
ok(parseGrid('486757 937382') === null, 'PUWG poza Polską');
console.log(`PUWG 1992: OK (${n} sprawdzeń łącznie)`);
