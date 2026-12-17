// Silnik symulatora ćwiczeń (cwsim.js, S1): przyjazd grup, zatwierdzenie, zespół, sektor, ruch, wykrycie, znalezisko, raport.
import assert from 'node:assert/strict';
import { createSim, KIND_HASTY, KIND_LINE } from '../www/js/cwsim.js';
import { T, REPORT } from '../www/js/sarproto.js';

const B = { lat: 49.775, lon: 18.973 };
const ll = (x, y) => ({ lat: B.lat + y / 111320, lon: B.lon + x / (111320 * Math.cos(B.lat * Math.PI / 180)) });
/* zaginiony idzie 300 m na wschód od PLS (190 m na północ od bazy, na drodze jednego z ratowników tyraliery) i tam zostaje */
const path = []; for (let m = 0; m <= 60; m += 2) path.push({ m, ...ll(m * 5, 190) });
const sc0 = { name: 'test', cat: 'demencja', base: B, lkp: ll(0, 200), lastSeenMin: 90, hour: 15, minute: 0, person: { short: 'X' }, level: 'podpowiedzi',
  clue: { frac: 0.5, after: 0, code: REPORT.CL_ITEM, text: 'kaszkiet' }, stateAt: () => 1,
  units: [{ name: 'A', n: 3, at: 0, kind: KIND_HASTY, names: ['a1', 'a2', 'a3'] }, { name: 'B', n: 6, at: 5, kind: KIND_LINE, names: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'] }] };
const sc = () => ({ ...sc0, units: sc0.units.map((u) => ({ ...u })) });
const S = createSim(sc(), { seed: 7, path });
let out = S.step(10);
const hello = out.filter((f) => f.type === T.HELLO);
assert.equal(hello.length, 3, 'pierwsza grupa od razu');
assert.ok(out.some((f) => f.type === T.POS), 'pozycje');
out = S.step(6 * 60);
assert.equal(out.filter((f) => f.type === T.HELLO).length, 6, 'druga grupa po 5 min');

// dowódca: zatwierdza, tyraliera B jako zespół 1, sektor wokół miejsca zaginionego (200–400 m na wschód, ±80 m)
for (let id = 11; id <= 19; id++) S.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
S.onCmd({ type: T.TEAM, id: 0, no: 1, kind: KIND_LINE, ids: [14, 15, 16, 17, 18, 19], name: 'B', nav: 14 });
S.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 1, points: [ll(180, 120), ll(420, 120), ll(420, 280), ll(180, 280)] });
assert.equal(S.teams.get(1).phase, 'dojazd');
S.onCmd({ type: T.TASK, id: 0, seq: 501, no: 1, kind: 1 });

let found = null, searching = false, all = [];
for (let i = 0; i < 400 && !found; i++) {
  const o = S.step(30); all = all.concat(o);
  if (o.some((f) => f.type === T.REPORT && f.code === REPORT.ST_SEARCHING)) searching = true;
  found = o.find((f) => f.type === T.REPORT && f.code === REPORT.FOUND);
}
assert.ok(searching, 'zespół zaczął przeszukanie');
assert.ok(all.filter((f) => f.type === T.ACK && f.ackSeq === 501).length >= 5, 'potwierdzenia zadania');
assert.ok(found, 'tyraliera znajduje osobę w sektorze');
assert.equal(found.ref & 63, 1); assert.equal(found.ref >> 6, 1);
const sm = S.summary();
assert.equal(sm.found.team, 1); assert.equal(sm.firstDispatchMin, 6);
assert.ok(sm.personDistM > 250 && sm.personDistM < 350, 'osoba ok. 300 m od PLS: ' + sm.personDistM);
assert.ok(S.personPath().length > 5 && S.tracksLL().length >= 6);

// sektor obok (bez osoby): szybka trójka kończy, raport po powrocie, powrót do bazy
const S2 = createSim(sc(), { seed: 3, path });
S2.step(10); for (const id of [11, 12, 13]) S2.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true });
S2.onCmd({ type: T.TEAM, id: 0, no: 2, kind: KIND_HASTY, ids: [11, 12, 13], name: 'A', nav: 11 });
S2.onCmd({ type: T.SECTOR, id: 0, no: 4, team: 2, cls: 2, points: [ll(-400, -300), ll(-200, -300), ll(-200, -100), ll(-400, -100)] });
let deb = null, ready = false;
for (let i = 0; i < 300 && !ready; i++) { const o = S2.step(30); deb = deb || o.find((f) => f.type === T.DEBRIEF); ready = o.some((f) => f.type === T.REPORT && f.code === REPORT.ST_READY); }
assert.ok(deb && deb.no === 4 && deb.pct >= 95, 'raport po powrocie z sektora');
assert.ok(ready, 'zespół wrócił i jest gotowy');
assert.equal(S2.found, null);

// powtarzalność: to samo ziarno = ten sam wynik
const run = (seed) => { const X = createSim(sc(), { seed, path }); X.step(10); for (let id = 11; id <= 19; id++) X.onCmd({ type: T.APPROVE, id: 0, target: id, ok: true }); X.step(400); X.onCmd({ type: T.TEAM, id: 0, no: 1, kind: KIND_LINE, ids: [14, 15, 16, 17, 18, 19], name: 'B', nav: 14 }); X.onCmd({ type: T.SECTOR, id: 0, no: 1, team: 1, cls: 1, points: [ll(180, 120), ll(420, 120), ll(420, 280), ll(180, 280)] }); for (let i = 0; i < 400 && !X.found; i++) X.step(30); return X.found && X.found.t; };
assert.equal(run(11), run(11));
console.log('SYMULATOR S1 OK');
