// Silnik symulatora, etap S2: pies tropiący, pies rewirowy, dron z termowizją i baterią, zmierzch, pogoda, przerwy, błędy zespołów, POD przy osobie.
import assert from 'node:assert/strict';
import { createSim, KIND_TRACK, KIND_AREADOG, KIND_DRONE, KIND_LINE } from '../www/js/cwsim.js';
import { T, REPORT } from '../www/js/sarproto.js';

const B = { lat: 49.775, lon: 18.973 };
const ll = (x, y) => ({ lat: B.lat + y / 111320, lon: B.lon + x / (111320 * Math.cos(B.lat * Math.PI / 180)) });
const path = []; for (let m = 0; m <= 60; m += 2) path.push({ m, ...ll(m * 5, 190) });
const unit = (name, n, kind, at = 0) => ({ name, n, at, kind, names: Array.from({ length: n }, (_, i) => name + (i + 1)) });
const base = (o = {}) => ({ name: 't', cat: 'demencja', base: B, lkp: ll(0, 200), lastSeenMin: 40, hour: 12, minute: 0, person: { short: 'X' }, level: 'podpowiedzi',
  clue: null, stateAt: () => 1, dusk: 16 * 60 + 20, weather: [{ at: 0, temp: 8, wind: 3, rain: false }], ...o });
const SQ = [ll(180, 120), ll(420, 120), ll(420, 280), ll(180, 280)];
function go(sc, team, sector, seed, maxMin = 300, cover = 'otwarty teren') {
  const S = createSim(sc, { seed, path, coverAt: () => cover });
  S.step(10);
  for (const id of sc.units[0].ids) S.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
  S.onCmd({ type: T.TEAM, id: 0, no: 1, ids: sc.units[0].ids, name: 'Z', nav: sc.units[0].ids[0], ...team });
  S.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, points: SQ, ...sector });
  let all = [];
  for (let i = 0; i < maxMin * 2 && !S.found; i++) all = all.concat(S.step(30));
  return { S, all };
}

// 1. pies tropiący, świeży ślad: podejmuje trop i dochodzi do osoby
{
  let ok = 0, notTaken = 0;
  for (let s = 1; s <= 12; s++) {
    const { S, all } = go(base({ units: [unit('K9', 2, KIND_TRACK)] }), { kind: KIND_TRACK }, { cls: 4 }, s, 240);
    if (S.found) ok++;
    if (all.some((f) => f.type === T.REPORT && f.code === REPORT.TEXT && /nie podjął/.test(f.text))) notTaken++;
  }
  assert.ok(ok >= 6, 'pies tropiący przy świeżym śladzie zwykle odnajduje: ' + ok + '/12');
  // stary ślad i deszcz: zwykle nie podejmuje
  let no = 0;
  for (let s = 1; s <= 12; s++) {
    const { all } = go(base({ lastSeenMin: 8 * 60, units: [unit('K9', 2, KIND_TRACK)], weather: [{ at: 0, temp: 5, wind: 4, rain: true }] }), { kind: KIND_TRACK }, { cls: 4 }, s, 30);
    if (all.some((f) => f.type === T.REPORT && f.code === REPORT.TEXT && /nie podjął/.test(f.text))) no++;
  }
  assert.ok(no >= 9, 'ślad 8 h w deszczu — pies zwykle nie podejmuje: ' + no + '/12');
  void notTaken;
}

// 2. pies rewirowy: pasy co 70 m, przeszukuje szybciej niż tyraliera i znajduje
{
  let ok = 0;
  for (let sd = 1; sd <= 8; sd++) { const { S } = go(base({ units: [unit('PR', 2, KIND_AREADOG)] }), { kind: KIND_AREADOG }, { cls: 4 }, sd, 300, 'las'); assert.equal(S.teams.get(1).mode, 'areadog'); if (S.found) ok++; }
  assert.ok(ok >= 3, 'pies rewirowy zwykle znajduje osobę w sektorze: ' + ok + '/8');
}

// 3. dron: termowizja nad otwartym terenem → punkt ciepła; bateria → wymiana; zdarzenia drona
{
  let hits = 0;
  for (let sd = 1; sd <= 8; sd++) {
    const { S, all } = go(base({ units: [unit('BSP', 2, KIND_DRONE)] }), { kind: KIND_DRONE }, { cls: 3, points: [ll(180, 160), ll(420, 160), ll(420, 220), ll(180, 220)] }, sd, 60);   // jeden pas nad osobą
    assert.equal(S.found, null, 'dron sam nie „odnajduje” — melduje punkt ciepła');
    assert.ok(all.some((f) => f.ev === 'drone' && f.h === 60), 'pozycje drona');
    if (all.some((f) => f.type === T.REPORT && f.code === REPORT.CL_OTHER && f.text === 'punkt ciepła') && S.heat.some((h) => h.real)) hits++;
  }
  assert.ok(hits >= 5, 'punkt ciepła z termowizji: ' + hits + '/8');
  // duży sektor: po 25 min lotu wymiana baterii
  const big = [ll(-1200, 500), ll(1200, 500), ll(1200, 1500), ll(-1200, 1500)];
  const sc = base({ units: [unit('BSP', 2, KIND_DRONE)] });
  const D = createSim(sc, { seed: 4, path, coverAt: () => 'las' });
  D.step(10); for (const id of sc.units[0].ids) D.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
  D.onCmd({ type: T.TEAM, id: 0, no: 1, kind: KIND_DRONE, ids: sc.units[0].ids, name: 'BSP' });
  D.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 3, points: big });
  let swap = false; for (let i = 0; i < 90 && !swap; i++) { D.step(30); swap = D.teams.get(1).phase === 'wymiana'; }
  assert.ok(swap, 'wymiana baterii po ok. 25 min');
  // deszcz: dron nie startuje
  const { S: R, all: ar } = go(base({ units: [unit('BSP', 2, KIND_DRONE)], weather: [{ at: 0, temp: 6, wind: 4, rain: true }] }), { kind: KIND_DRONE }, { cls: 3 }, 1, 5);
  assert.ok(ar.some((f) => f.type === T.REPORT && /deszcz/.test(f.text)) && R.teams.get(1).phase === 'gotowy', 'w deszczu dron nie lata');
}

// 4. zmierzch i zmiana pogody trafiają do dziennika; wychłodzenie pogarsza stan
{
  const sc = base({ hour: 16, minute: 0, units: [unit('L', 6, KIND_LINE)], weather: [{ at: 0, temp: 4, wind: 3, rain: false }, { at: 30, temp: 2, wind: 9, rain: true, note: 'front' }] });
  const S = createSim(sc, { seed: 1, path });
  S.step(60 * 60);
  assert.ok(S.nightAt != null && Math.round(S.nightAt / 60) === 20, 'zmierzch o 16:20');
  assert.ok(S.log.some((l) => /Pogoda: 2°C/.test(l.text)), 'zmiana pogody w dzienniku');
  S.step(6 * 3600);
  assert.ok(S.state() >= 2, 'po kilku godzinach w zimnie i deszczu stan się pogarsza');
}

// 5. przerwa po 2 h przeszukania; POD przy osobie w odprawie
{
  const big = [ll(-1500, -1500), ll(-300, -1500), ll(-300, -300), ll(-1500, -300)];
  const sc = base({ units: [unit('L', 6, KIND_LINE)] });
  const S = createSim(sc, { seed: 9, path });
  S.step(10); for (const id of sc.units[0].ids) S.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
  S.onCmd({ type: T.TEAM, id: 0, no: 1, kind: KIND_LINE, ids: sc.units[0].ids, name: 'L' });
  S.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 1, points: big });
  let br = false; for (let i = 0; i < 400 && !br; i++) br = S.step(30).some((f) => f.type === T.REPORT && f.code === REPORT.ST_BREAK);
  assert.ok(br, 'przerwa po 2 h');
  const sm = S.summary();
  assert.ok(sm.podAtPerson === 0, 'sektor daleko od osoby — POD przy osobie 0%');
  const { S: N } = go(base({ units: [unit('L', 6, KIND_LINE)] }), { kind: KIND_LINE }, { cls: 1 }, 3);
  assert.ok(N.summary().podAtPerson > 0, 'przejście obok osoby podnosi POD');
}

// 6. pełny realizm: zdarzają się błędy (fałszywe znaleziska / zejście z sektora / zawyżone pokrycie)
{
  let errs = 0;
  for (let s = 1; s <= 15; s++) {
    const far = [ll(-600, -600), ll(-300, -600), ll(-300, -300), ll(-600, -300)];
    const sc = base({ level: 'realizm', units: [unit('L', 6, KIND_LINE)] });
    const S = createSim(sc, { seed: s, path });
    S.step(10); for (const id of sc.units[0].ids) S.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
    S.onCmd({ type: T.TEAM, id: 0, no: 1, kind: KIND_LINE, ids: sc.units[0].ids, name: 'L' });
    S.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 1, points: far });
    for (let i = 0; i < 400 && S.teams.get(1).phase !== 'gotowy'; i++) S.step(30);
    if (S.falseClues.length || S.teams.get(1).drift || S.log.some((l) => /zgłoszone/.test(l.text))) errs++;
  }
  assert.ok(errs >= 3 && errs <= 12, 'błędy zespołów zdarzają się, ale nie zawsze: ' + errs + '/15');
}
console.log('SYMULATOR S2 OK');
