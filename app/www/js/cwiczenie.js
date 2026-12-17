/* MeSAR — tryb Ćwiczenie (symulator dowódcy, etap S1, 17.12.2026; plan: docs/SYMULATOR.md).
 *
 * Dowódca prowadzi akcję na zwykłym interfejsie MeSAR, a zespoły w terenie odgrywa silnik (cwsim.js).
 * Izolacja jak w trybie demo: nic nie idzie radiem ani internetem (atrapa transportu, demo.on), akcja ma nazwę „ĆWICZENIE — …”
 * (archiwum oznacza ją jako ćwiczenie). Droga zaginionego: model wędrówki (wedrowka.js) na terenie z teren.js, a bez paczki
 * terenu — teren płaski (las). Czas ćwiczenia może biec szybciej (×1, ×2, ×5) i można go zatrzymać.
 * DOM i mapę obsługuje app.js (pasek, okna, rysowanie podglądu prowadzącego i odprawy). */
import { T, toText, fromText, isSarText } from './sarproto.js';
import { A, me, onText, setTransport, startAction, saveTeam, approve, sar } from './sar.js';
import { createSim, KIND_HASTY, KIND_LINE } from './cwsim.js';
import * as TER from './teren.js';
import * as WED from './wedrowka.js';
import { theoMove } from './plan.js';
import { demo } from './demo.js';

export const SCENARIOS = [{
  id: 'wapienica-demencja',
  name: 'Senior z demencją — zapora Wapienica',
  short: 'Pan Jan (ĆW)',
  cat: 'demencja',
  base: { lat: 49.77455, lon: 18.97335 },                 // sztab: parking przy zaporze
  lkp: { lat: 49.77335, lon: 18.97189 },                  // ostatnio widziany: ścieżka przy zaporze
  lastSeenMin: 95,
  hour: 15, minute: 0,
  night: false,
  person: { name: 'Jan Kowalczyk (postać fikcyjna)', age: 78, sex: 'M', short: 'Pan Jan', look: 'brązowa kurtka, szary kaszkiet, laska' },
  clue: { frac: 0.3, after: 20, code: 0x31, text: 'kaszkiet szary' },
  brief: [
    'Zgłoszenie (Dyżurny PSP, 15:00): zaginął Jan Kowalczyk, 78 lat, choroba Alzheimera (postać fikcyjna — ćwiczenie).',
    'Wyszedł z córką na spacer przy zaporze Wapienica. Ok. 13:25 córka odeszła do samochodu na parkingu; po powrocie (13:35) ojca nie było.',
    'Ostatnio widziany ok. 13:25 na ścieżce przy zaporze, na wschód od parkingu. Córka szukała sama do 14:50.',
    'Ubiór: brązowa kurtka, szary kaszkiet, laska. Bez telefonu. Dobrze chodzi, często „idzie przed siebie”. Nie reaguje na wołanie obcych.',
    'Leki: przyjmuje leki na serce, następna dawka 18:00. Temperatura 6°C, pochmurno, zmrok ok. 15:45.',
    'Siły: zespoły dojeżdżają grupami — pierwsza od razu, kolejne po kilkunastu minutach (wpis w dzienniku przy każdej grupie).',
  ],
  units: [
    { name: 'GPR OSP Stare Bielsko', n: 3, at: 0, kind: KIND_HASTY, names: ['Żbik', 'Ryś', 'Borsuk'] },
    { name: 'OSP Jaworze', n: 6, at: 12, kind: KIND_LINE, names: ['Wilk', 'Sokół', 'Jeż', 'Kuna', 'Orzeł', 'Lis'] },
    { name: 'JRG 1 PSP Bielsko-Biała', n: 6, at: 24, kind: KIND_LINE, names: ['Dąb', 'Buk', 'Jodła', 'Grab', 'Klon', 'Jesion'] },
    { name: 'GOPR Beskidy', n: 3, at: 35, kind: KIND_HASTY, names: ['Kozica', 'Świstak', 'Puchacz'] },
  ],
  stateAt: (m) => (m < 6 * 60 ? 1 : m < 12 * 60 ? 2 : 3),
}];

export const EX = { on: false, paused: false, speed: 2, sc: null, sim: null, timer: null, last: 0, level: 'podpowiedzi', seed: 1, show: false, aar: null, terrain: '' };

/* droga zaginionego: kilkanaście osób z modelu wędrówki, wybrana ta, która odeszła na typową odległość (ziarno → powtarzalnie) */
async function personPath(sc, seed, g) {
  const tm = theoMove(sc.lastSeenMin + 8 * 60, sc.cat), mix = WED.mixFor(sc.cat);
  const cx = WED.prepare(g, { lat: sc.lkp.lat, lon: sc.lkp.lon, moveMin: Math.min(tm.moveMin, 240), spd: tm.k, mix });
  const runs = [];
  for (let a = 0; a < 24; a++) {
    const pts = [];
    WED.simulate(cx, a, a + 1, { seed, trailEvery: 1e9, onStep: (_, k, m) => pts.push({ m, ...WED.cellLL(cx, k) }) });
    const end = pts[pts.length - 1] || { ...sc.lkp }, d = Math.hypot((end.lat - sc.lkp.lat) * 111320, (end.lon - sc.lkp.lon) * 111320 * Math.cos(sc.lkp.lat * Math.PI / 180));
    runs.push({ pts, d });
  }
  runs.sort((a, b) => a.d - b.d);
  const ok = runs.filter((x) => x.d > 350 && x.d < 2600);
  const pick = (ok.length ? ok : runs)[seed % (ok.length || runs.length)];
  return [{ m: 0, ...sc.lkp }, ...pick.pts];
}
/* teren płaski (las) wokół PLS, gdy nie ma paczki terenu ani internetu */
function flatGrid(lat, lon, rM) {
  const [x, y] = TER.llToPx(lat, lon), m = TER.mpp(lat), n = Math.ceil((2 * rM) / m), g = { px0: Math.floor(x) - (n >> 1), py0: Math.floor(y) - (n >> 1), W: n, H: n, m, elev: new Float32Array(n * n).fill(400), cover: new Uint8Array(n * n).fill(1), flat: true };
  return TER.coarsen(g, 2);
}

/** start ćwiczenia; ui = { isolate(), restore(), log(text), changed() } z app.js */
export async function startExercise({ id = SCENARIOS[0].id, level = 'podpowiedzi', speed = 2, seed = (Date.now() % 9973) + 1 } = {}, ui) {
  if (A.action) throw new Error('Najpierw zakończ bieżącą akcję — ćwiczenie zakłada własną.');
  if (!me.isCmd) throw new Error('Ćwiczenie prowadzi dowódca.');
  const sc = { ...SCENARIOS.find((s) => s.id === id), level };
  ui.busy && ui.busy('liczę drogę zaginionego…');
  let g = null;
  try { g = await TER.grid(TER.boxAround(sc.lkp.lat, sc.lkp.lon, 3200), 36); } catch { g = null; }
  const gc = g ? TER.coarsen(g, 2) : flatGrid(sc.lkp.lat, sc.lkp.lon, 3200);
  EX.terrain = g ? 'teren z NMT i BDOT10k' : 'teren uproszczony (brak paczki terenu — las, płasko)';
  const path = await personPath(sc, seed, gc);
  const cov = (la, lo) => { const k = TER.idxOf(gc, la, lo); const c = k >= 0 ? gc.cover[k] : 1; return TER.COVER[c] || 'las'; };
  const spd = (la, lo) => { const k = TER.idxOf(gc, la, lo); const c = k >= 0 ? gc.cover[k] : 1; const w = TER.WALK[c]; return w ? w / 4 : 0.3; };
  Object.assign(EX, { on: true, starting: true, paused: false, speed, sc, seed, level, show: false, aar: null, last: Date.now() });
  EX.sim = createSim(sc, { seed, path, coverAt: cov, speedAt: spd });
  ui.isolate();
  demo.ex = true;
  setTransport({ async send(text) { if (!EX.sim || !isSarText(text)) return; let f; try { f = fromText(text, base()); } catch { return; } EX.sim.onCmd(f); }, async sendNet() {} });
  try { await startAction({ name: 'ĆWICZENIE — ' + sc.name, lat: sc.base.lat, lon: sc.base.lon, interval: 60 }); }
  finally { EX.starting = false; }
  A.action.ex = { id: sc.id, seed, level };
  ui.log(`Ćwiczenie: ${sc.name} · ziarno ${seed} · ${level === 'realizm' ? 'pełny realizm' : 'z podpowiedziami'} · ${EX.terrain}`);
  EX.ui = ui;
  EX.timer = setInterval(() => step(), 1000);
  step();
  return EX;
}
const base = () => (A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : EX.sc.base);
let seqs = {};
const inject = (f) => { seqs[f.id] = ((seqs[f.id] || 300) + 1) & 0xffff; onText('ćwiczenie', toText({ seq: seqs[f.id], ...f }, base()), { via: 'radio', hops: 1, snr: 5, sigOk: true }); };

function step() {
  if (!EX.on || !EX.sim) return;
  const now = Date.now(), dt = (now - EX.last) / 1000; EX.last = now;
  if (EX.paused || !A.action) return;
  const before = new Set([...EX.sim.people.values()].filter((p) => p.here).map((p) => p.id));
  const out = EX.sim.step(Math.min(30, dt) * EX.speed);
  for (const f of out) inject(f);
  /* przybycie grupy: wpis w dzienniku; z podpowiedziami — zatwierdzenie i zespół od razu */
  for (const u of EX.sc.units) {
    const arrived = u.ids.filter((id) => EX.sim.people.get(id).here && !before.has(id));
    if (!arrived.length || arrived.length !== u.ids.length) continue;
    EX.ui.log(`Przybyła grupa: ${u.name}, ${u.n} os. (${u.names.join(', ')}) — ${u.kind === KIND_LINE ? 'do tyraliery' : 'szybka trójka'}`);
    if (EX.level !== 'realizm') {
      u.ids.forEach((id, i) => setTimeout(() => approve(id).catch(() => {}), 500 + i * 300));
      setTimeout(() => { const no = Math.max(0, ...A.teams.keys()) + 1; saveTeam({ no, name: u.name.split(' ').slice(0, 2).join(' '), kind: u.kind, unit: u.name, ids: u.ids, nav: u.ids[0] }); }, 900 + u.ids.length * 300);
    }
  }
  if (EX.sim.found && !EX.aar) { EX.aar = aar(); EX.ui.found && EX.ui.found(EX.aar); }
  EX.ui.changed && EX.ui.changed();
}

export const exClock = () => { if (!EX.sim) return ''; const t = EX.sim.t, h = EX.sc.hour + Math.floor((EX.sc.minute + t / 60) / 60), m = Math.floor((EX.sc.minute + t / 60) % 60); return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
export const exElapsed = () => { if (!EX.sim) return '0:00'; const m = Math.floor(EX.sim.t / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export function setPaused(v) { EX.paused = !!v; EX.last = Date.now(); }
export function setSpeed(v) { EX.speed = v; }

/* odprawa S1: liczby z silnika + drogi do mapy */
export function aar() {
  const s = EX.sim.summary();
  return { ...s, path: EX.sim.personPath(), tracks: EX.sim.tracksLL(), clueLL: EX.sim.clueLL(), lkp: EX.sc.lkp, log: EX.sim.log.slice(), sc: EX.sc.name, seed: EX.seed, level: EX.level, terrain: EX.terrain };
}
export function stopExercise() {
  if (!EX.on) return null;
  const r = EX.aar || aar();
  clearInterval(EX.timer); EX.timer = null; EX.on = false; EX.paused = false;
  demo.ex = false;
  if (EX.ui) EX.ui.restore();
  EX.last_aar = r; EX.sim = null; seqs = {};
  return r;
}
sar.on('change', () => { if (EX.on && !EX.starting && !A.action) stopExercise(); });   // akcję ćwiczenia zakończono zwykłym „Zakończ akcję”
