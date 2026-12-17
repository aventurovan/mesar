// Realizm ruchu w symulatorze (cwteren.js + cwsim.js z siatką terenu): trasa po terenie, Tobler, pasy wzdłuż poziomic,
// ratownicy osobno i przeszkody (dziury w pokryciu), szybka trójka po ścieżkach, ślady jak z GPS.
import assert from 'node:assert/strict';
import { llToPx, pxToLl, mpp } from '../www/js/teren.js';
import { makeTerrain, tobler } from '../www/js/cwteren.js';
import { createSim, KIND_LINE, KIND_HASTY } from '../www/js/cwsim.js';
import { T, REPORT } from '../www/js/sarproto.js';

const B = { lat: 49.775, lon: 18.973 }, km = Math.cos(B.lat * Math.PI / 180);
const ll = (x, y) => ({ lat: B.lat + y / 111320, lon: B.lon + x / (111320 * km) });
const xy = (p) => ({ x: (p.lon - B.lon) * 111320 * km, y: (p.lat - B.lat) * 111320 });
/* siatka ok. 12 m wokół bazy: cover(x, y), elev(x, y) w metrach od bazy */
function grid(coverF, elevF, R = 2000) {
  const [cx, cy] = llToPx(B.lat, B.lon), m = mpp(B.lat), n = Math.ceil((2 * R) / m), px0 = Math.floor(cx) - (n >> 1), py0 = Math.floor(cy) - (n >> 1);
  const elev = new Float32Array(n * n), cover = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = xy(pxToLl(px0 + i + 0.5, py0 + j + 0.5)); cover[j * n + i] = coverF(q.x, q.y); elev[j * n + i] = elevF(q.x, q.y); }
  return { px0, py0, W: n, H: n, m, elev, cover };
}
const flat = () => 400;

// 1. trasa: jezioro między bazą a celem, ścieżka dookoła — trasa nie wchodzi do wody i trzyma się ścieżki
{
  const lake = (x, y) => Math.hypot(x - 0, y - 400) < 220;
  const path = (x, y) => Math.abs(Math.hypot(x - 0, y - 400) - 260) < 10;
  const g = grid((x, y) => (lake(x, y) ? 3 : path(x, y) ? 7 : 1), flat);
  const TR = makeTerrain(g, xy, (q) => ll(q.x, q.y));
  const r = TR.route({ x: 0, y: 60 }, { x: 0, y: 740 });
  assert.ok(r && r.length > 3, 'trasa istnieje');
  let onPath = 0, tot = 0;
  for (let i = 1; i < r.length; i++) for (let s = 0; s <= 10; s++) { const x = r[i - 1].x + (r[i].x - r[i - 1].x) * s / 10, y = r[i - 1].y + (r[i].y - r[i - 1].y) * s / 10; assert.ok(!lake(x, y), 'trasa omija wodę'); tot++; if (TR.cover(x, y) === 7) onPath++; }
  assert.ok(onPath / tot > 0.5, 'trasa trzyma się ścieżki: ' + Math.round(100 * onPath / tot) + '%');
  // Tobler: pod górę 20% wolniej niż w dół 5%
  assert.ok(tobler(0.2) < 0.6 && tobler(-0.05) > 0.99 && tobler(-0.3) < 0.5);
  // stok ≥ 30° nie do przejścia
  const st = makeTerrain(grid(() => 1, (x) => 400 + Math.max(0, x - 300) * 0.8), xy, (q) => ll(q.x, q.y));
  assert.ok(st.pass(100, 0) && !st.pass(500, 0), 'stromy stok (39°) nieprzejezdny');
}

// 2. pasy wzdłuż poziomic: stok rośnie na północ → pasy wschód–zachód; stok rośnie na wschód → pasy północ–południe
const lineRun = (g, sector, seed = 3, opts = {}) => {
  const sc = { cat: 'demencja', base: B, lkp: ll(0, -900), lastSeenMin: 30, hour: 10, minute: 0, person: { short: 'X' }, level: 'podpowiedzi', clue: null, dusk: 1200, weather: [{ at: 0, temp: 10, wind: 2, rain: false }],
    units: [{ name: 'L', n: 6, at: 0, kind: opts.kind ?? KIND_LINE, names: ['a', 'b', 'c', 'd', 'e', 'f'] }] };
  const pth = [{ m: 0, ...ll(0, -900) }, { m: 600, ...ll(0, -900) }];
  const S = createSim(sc, { seed, path: pth, terrain: g });
  S.step(10); for (let id = 11; id <= 16; id++) S.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
  S.onCmd({ type: T.TEAM, id: 0, no: 1, kind: opts.kind ?? KIND_LINE, ids: [11, 12, 13, 14, 15, 16], name: 'L' });
  S.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 1, points: sector.map((p) => ll(p[0], p[1])) });
  return S;
};
const SQ = [[100, 100], [400, 100], [400, 400], [100, 400]];
{
  const north = lineRun(grid(() => 1, (x, y) => 400 + y * 0.25), SQ);
  assert.ok(Math.abs(north.teams.get(1).ax.y) < 0.2, 'stok na północ → pasy wzdłuż osi wschód–zachód');
  const east = lineRun(grid(() => 1, (x) => 400 + x * 0.25), SQ);
  assert.ok(Math.abs(east.teams.get(1).ax.x) < 0.2, 'stok na wschód → pasy północ–południe');
}

// 3. ratownicy osobno, staw w sektorze: nikt nie wchodzi do wody, linia nie jest idealna, zostaje dziura w pokryciu
{
  const pond = (x, y) => Math.hypot(x - 250, y - 250) < 45;
  const g = grid((x, y) => (pond(x, y) ? 3 : (x > 150 && x < 200 ? 2 : 1)), flat);
  const S = lineRun(g, SQ, 5), TRp = makeTerrain(g, xy, (q) => ll(q.x, q.y));
  let spreadVar = 0, n = 0, inWater = 0, deb = null;
  for (let i = 0; i < 600 && !deb; i++) {
    const out = S.step(15); deb = out.find((f) => f.type === T.DEBRIEF);
    const t = S.teams.get(1);
    if (t.phase === 'szuka') {
      const ps = [11, 12, 13, 14, 15, 16].map((id) => S.people.get(id));
      for (const p of ps) if (TRp.cover(p.x, p.y) === 3) inWater++;
      // odchylenie od idealnej linii prostopadłej do kierunku pasa
      for (const p of ps) { const a = (p.x - t.x) * t.ax.x + (p.y - t.y) * t.ax.y; spreadVar += a * a; n++; }
    }
  }
  assert.equal(inWater, 0, 'nikt nie wchodzi do stawu');
  assert.ok(Math.sqrt(spreadVar / n) > 1.5, 'linia nie jest prosta jak z linijki: ' + (Math.sqrt(spreadVar / n)).toFixed(1) + ' m');
  assert.ok(deb, 'sektor skończony');
  const pct = S.teams.get(1).pct;
  assert.ok(pct >= 60 && pct < 100, 'pokrycie z dziurami za przeszkodą i w gęstwinie: ' + pct + '%');
  // postoje i różne tempo: ślad GPS ma rozrzut
  const tr = S.tracksLL().find((x) => x.id === 11).pts.map(xy);
  assert.ok(tr.length > 20, 'ślad z pozycji co minutę');
}

// 4. szybka trójka po ścieżkach i brzegach w sektorze
{
  const g = grid((x, y) => (Math.abs(y - 250) < 6 && x > 120 && x < 380 ? 7 : Math.abs(x - 320) < 5 && y > 120 && y < 380 ? 9 : 1), flat);
  const sc = { cat: 'demencja', base: B, lkp: ll(0, -900), lastSeenMin: 30, hour: 10, minute: 0, person: { short: 'X' }, level: 'podpowiedzi', clue: null, dusk: 1200, weather: [{ at: 0, temp: 10, wind: 2, rain: false }],
    units: [{ name: 'H', n: 3, at: 0, kind: KIND_HASTY, names: ['a', 'b', 'c'] }] };
  const S = createSim(sc, { seed: 2, path: [{ m: 0, ...ll(0, -900) }], terrain: g });
  S.step(10); for (const id of [11, 12, 13]) S.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
  S.onCmd({ type: T.TEAM, id: 0, no: 1, kind: KIND_HASTY, ids: [11, 12, 13], name: 'H' });
  S.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 2, points: SQ.map((p) => ll(p[0], p[1])) });
  const t = S.teams.get(1), w = t.route.filter((q) => q.w);
  const onFeat = w.filter((q) => q.kind).length;
  assert.ok(onFeat >= w.length * 0.8, 'szybka trójka idzie po ścieżce i cieku: ' + onFeat + '/' + w.length);
  assert.ok(S.log.some((l) => /trasa po ścieżkach/.test(l.text)));
}

// 5. ślad jak z GPS: pozycje w POS różnią się od prawdziwych o kilka metrów, czasem skok w lesie
{
  const S = lineRun(grid(() => 1, flat), SQ, 7);
  const errs = []; let acc25 = 0;
  for (let i = 0; i < 300; i++) for (const f of S.step(15)) if (f.type === T.POS && f.id === 12) { const p = S.people.get(12), q = xy(f); errs.push(Math.hypot(q.x - p.x, q.y - p.y)); if (f.acc >= 25) acc25++; }
  const med = errs.slice().sort((a, b) => a - b)[errs.length >> 1];
  assert.ok(med > 1 && med < 12, 'typowy błąd GPS kilka metrów: ' + med.toFixed(1));
  assert.ok(acc25 >= 1 && acc25 < errs.length * 0.15, 'czasem skok przy słabym sygnale w lesie: ' + acc25 + '/' + errs.length);
}
console.log('REALIZM RUCHU OK');
