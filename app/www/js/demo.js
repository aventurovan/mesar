/* MeSAR — tryb demo: symulowana obsada (5 ratowników + dowódca) bez radia.
 * Ramki idą tą samą drogą co z radia (tekst kanału → sar.onText), więc demo sprawdza też kodek i logikę. */
import { T, REPORT, toText, fromText, isSarText, ACTION_FLAG } from './sarproto.js';
import { sar, A, me, onText, setTransport, setMyPos, sendSector, saveTeam, approve } from './sar.js';
import { guestDemoTick } from './guests.js';
import { store } from './util.js';
import { onLine as droneLine } from './drones.js';

/* Miejsce demo można przenieść (zrzuty do instrukcji, pokaz w terenie jednostki): store 'demoBase' = { lat, lon, sy, name }.
 * sy = -1 odwraca układ: sektory na południe od wozu. */
const DB = store.get('demoBase', null) || {};
export const DEMO_BASE = { lat: +DB.lat || 49.7838, lon: +DB.lon || 19.0581, sy: DB.sy === -1 ? -1 : 1, name: DB.name || 'DEMO — ćwiczenie Beskidy' }; // domyślnie okolice Bielska-Białej — tylko do pokazu
const BASE = DEMO_BASE, SY = BASE.sy;
let timer = null, t0 = 0, seqs = {};
const sims = [];
const nseq = (id) => (seqs[id] = ((seqs[id] || 100) + 1) & 0xffff);
const base = () => (A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : BASE);
const inject = (f) => onText('demo', toText({ seq: nseq(f.id), ...f }, base()), { hops: 1 + (f.id % 3), snr: 4 - f.id });

export const demo = { on: false, full: false };
const done = new Set();
const once = (k, cond, f) => { if (cond && !done.has(k)) { done.add(k); f(); } };
/** full = „Demo akcji”: także zgłoszenia do zatwierdzenia, nowi ratownicy bez zespołu, SOS, raport z sektora, punkty, apel, goście */
export function startDemo(full = false) {
  if (demo.on) return;
  demo.on = true; demo.full = full; t0 = Date.now(); done.clear(); tick.secs = tick.done1 = tick.done2 = tick.done3 = false;
  sims.length = 0;
  for (let id = 0; id <= 6; id++) {
    if (id === me.id) continue;
    const lane = id - 3;
    sims.push({ id, lat: BASE.lat + SY * (0.004 + lane * 0.0006), lon: BASE.lon - 0.0054 + id * 0.0008, dir: 1, bat: 95 - id * 7, silentAfter: id === 4 ? store.get('demoSilent', 120) : 0 });
  }
  if (full && me.isCmd) for (const id of [7, 8]) sims.push({ id, lat: BASE.lat + SY * (0.001 + (id - 7) * 0.0005), lon: BASE.lon - 0.001, dir: 1, bat: 80, silentAfter: 0, late: 20 });
  // transport demo: wysłane przez nas ramki „słyszy” symulowana obsada
  setTransport({
    async send(text) {
      if (!isSarText(text)) return;
      let f; try { f = fromText(text, base()); } catch { return; }
      if (f.type === T.REPORT && !me.isCmd) setTimeout(() => inject({ type: T.ACK, id: 0, ackId: me.id, ackSeq: f.seq }), 1500);
      if (f.type === T.SOS && !me.isCmd) setTimeout(() => inject({ type: T.ACK, id: 0, ackId: me.id, ackSeq: f.seq }), 6000);
      if (f.type === T.TASK && me.isCmd) { const sec = A.sectors.get(f.no), ids = sec && sec.team ? (A.teams.get(sec.team) || {}).ids || [] : []; for (const x of sims) if (x.id && ids.includes(x.id)) setTimeout(() => inject({ type: T.ACK, id: x.id, ackId: 0, ackSeq: f.seq }), 800 + x.id * 400); }
      if (f.type === T.DEBRIEF && !me.isCmd) setTimeout(() => inject({ type: T.ACK, id: 0, ackId: me.id, ackSeq: f.seq }), 1500);
      if (f.type === T.APEL) for (const s of sims) if (s.id !== 0 && !s.gone && !(s.silentAfter && (Date.now() - t0) / 1000 > s.silentAfter)) setTimeout(() => inject({ type: T.APEL_REPLY, id: s.id, apel: f.apel, lat: s.lat, lon: s.lon, bat: s.bat }), s.id * 600);
    },
  });
  // ratownik: dowódca ogłasza akcję; dowódca: sam ją zakłada w aplikacji
  if (!me.isCmd && !A.action) setTimeout(() => inject({ type: T.ACTION, id: 0, action: 777, baseLat: BASE.lat, baseLon: BASE.lon, interval: 30, flags: ACTION_FLAG.ACTIVE }), 800);
  // moja pozycja: telefon bez GPS w przeglądarce — ratownik stoi w środku obszaru, dowódca w demo akcji przy wozie
  setMyPos(me.isCmd && full ? { lat: BASE.lat, lon: BASE.lon, acc: 5, bat: 88 } : { lat: BASE.lat + SY * 0.0035, lon: BASE.lon - 0.003, acc: 5, bat: 88 });
  timer = setInterval(tick, 3000);
}
export function stopDemo() { demo.on = false; demo.full = false; clearInterval(timer); }

function tick() {
  if (!A.action) return;
  const t = (Date.now() - t0) / 1000;
  for (const s of sims) {
    if (s.id === 0) { s.lat = A.action.baseLat; s.lon = A.action.baseLon; }
    else {
      s.lat += SY * s.dir * 0.00018; if (Math.abs(s.lat - (BASE.lat + SY * 0.004)) > 0.004) { s.dir *= -1; s.lon += 0.00025; }
      s.bat = Math.max(5, s.bat - 0.05);
    }
    if (s.silentAfter && t > s.silentAfter) continue; // R4 traci zasięg po 2 min
    if (s.late && t < s.late) continue;              // demo akcji: dwóch ratowników dojeżdża później
    inject({ type: T.POS, id: s.id, lat: s.lat, lon: s.lon, alt: 520 + s.id * 10, acc: 4 + s.id, bat: Math.round(s.bat), flags: 1, sector: s.id <= 3 ? 1 : 2 });
  }
  if (me.isCmd) { // symulowany dron z odbiornika Remote ID: krąży nad sektorami
    const a = t / 40;
    droneLine(JSON.stringify({ t: 'rid', mac: '60601F00D3M0', id: '1581F5FKD23A0012', lat: BASE.lat + SY * (0.0045 + 0.003 * Math.sin(a)), lon: BASE.lon - 0.002 + 0.004 * Math.cos(a), h: 85, alt: 610, spd: 6.5, dir: 90, rssi: -71, src: 'wifi', plat: A.action.baseLat, plon: A.action.baseLon }));
  }
  if (t > 4 && !tick.secs) { // sektory od dowódcy: S-01 dla Z1, S-02 dla Z2
    tick.secs = true;
    const q = (a, b, c, d) => [a, b, c, d].map(([dy, dx]) => ({ lat: BASE.lat + SY * dy, lon: BASE.lon + dx }));
    const T1 = me.isCmd ? [1, 2, 3] : [me.id, 2, 3], T2 = [4, 5, 6];
    const NAMES = { 1: 'Żbik', 2: 'Ryś', 3: 'Borsuk', 4: 'Wilk', 5: 'Sokół', 6: 'Jeż' };
    for (const x of sims) if (x.id && !x.late) inject({ type: T.HELLO, id: x.id, team: x.id <= 3 ? 1 : 2, flags: demo.full ? 2 : 0, tag: 1000 + x.id, name: NAMES[x.id] });
    if (me.isCmd) { saveTeam({ no: 1, name: 'STP-01', kind: 0, unit: 'OSP', ids: T1, nav: 1 }, false); saveTeam({ no: 2, name: 'STP-02', kind: 0, unit: 'OSP', ids: T2, nav: 4 }, false); saveTeam({ no: 3, name: 'P-01 PSP', kind: 1, unit: 'PSP', ids: [], extra: 2, phone: '' }, false); }
    else { inject({ type: T.TEAM, id: 0, no: 1, kind: 0, nav: me.id, ids: T1, name: 'STP-01' }); inject({ type: T.TEAM, id: 0, no: 2, kind: 0, nav: 4, ids: T2, name: 'STP-02' }); }
    const s1 = { no: 1, team: 1, points: q([-0.0003, -0.0062], [0.0085, -0.0058], [0.0087, -0.0024], [0.0000, -0.0027]) };
    const s2 = { no: 2, team: 2, points: q([0.0000, -0.0027], [0.0087, -0.0024], [0.0090, 0.0012], [0.0003, 0.0009]) };
    if (me.isCmd) { sendSector(s1).catch(() => {}); sendSector(s2).catch(() => {}); }
    else {
      inject({ type: T.SECTOR, id: 0, ...s1 }); inject({ type: T.SECTOR, id: 0, ...s2 });
      const due = new Date(Date.now() + 90 * 60e3);
      inject({ type: T.TASK, id: 0, no: 1, kind: 1, prio: 1, dueH: due.getHours(), dueM: due.getMinutes(), goal: 'potok i ambony' });
    }
  }
  if (demo.full) fullTick(t);
  if (Math.round(t) % 45 < 3 && t > 10 && !tick.done1) { tick.done1 = true; const s = sims.find((x) => x.id === 2); if (s) inject({ type: T.REPORT, id: 2, lat: s.lat, lon: s.lon, code: REPORT.CL_CLOTH, ref: 1, text: 'but, rozm. 42' }); }
  if (t > 18 && !tick.done3) { tick.done3 = true; const s = sims.find((x) => x.id === 5); if (s) inject({ type: T.REPORT, id: 5, lat: s.lat, lon: s.lon, code: REPORT.CL_PRINT, ref: 2, text: 'ślady w błocie' }); }
  if (t > 25 && !tick.done2) { tick.done2 = true; for (const s of sims) if (s.id && !(s.silentAfter && t > s.silentAfter)) inject({ type: T.REPORT, id: s.id, lat: s.lat, lon: s.lon, code: REPORT.ST_SEARCHING, ref: s.id <= 3 ? 1 : 2, text: '' }); }
}

/* ---------- „Demo akcji”: wszystkie funkcje po kolei ---------- */
function fullTick(t) {
  const sim = (id) => sims.find((x) => x.id === id);
  if (me.isCmd) {
    once('appr', t > 7, () => { for (const id of [1, 2, 3]) approve(id).catch(() => {}); });          // pierwsza trójka zatwierdzona, reszta czeka na Ciebie
    once('late', t > 22, () => { for (const [id, n] of [[7, 'Kuna'], [8, 'Orzeł']]) inject({ type: T.HELLO, id, team: 0, flags: 2, tag: 1000 + id, name: n }); });
    once('sos', t > 75, () => { const s = sim(6); if (s) inject({ type: T.SOS, id: 6, lat: s.lat, lon: s.lon, reason: 1 }); });
    once('sosEnd', t > 140, () => inject({ type: T.SOS_END, id: 6 }));
    once('deb', t > 95, () => inject({ type: T.DEBRIEF, id: 1, no: 1, pct: 80, cond: 1, clues: 1, text: 'potok OK' }));
    once('clue3', t > 55, () => { const s = sim(3); if (s) inject({ type: T.REPORT, id: 3, lat: s.lat, lon: s.lon, code: REPORT.CL_ITEM, ref: 1, text: 'okulary' }); });
  } else {
    once('pts', t > 5, () => {
      inject({ type: T.POINT, id: 0, no: 1, kind: 0, lat: BASE.lat - SY * 0.0005, lon: BASE.lon - 0.0002, radius: 0, name: 'Sztab' });
      inject({ type: T.POINT, id: 0, no: 2, kind: 1, lat: BASE.lat + SY * 0.0012, lon: BASE.lon - 0.0068, radius: 150, name: 'Dom' });
      inject({ type: T.POINT, id: 0, no: 3, kind: 2, lat: BASE.lat + SY * 0.0062, lon: BASE.lon - 0.0041, radius: 80, name: 'Szałas' });
    });
    once('appr', t > 12 && A.action && A.action.joined, () => inject({ type: T.APPROVE, id: 0, target: me.id, tag: me.tag, code: 4821, ok: true }));
    once('apel', t > 60 && A.action && A.action.joined, () => inject({ type: T.APEL, id: 0, apel: 1 }));
    once('bc', t > 35 && A.action && A.action.joined, () => inject({ type: T.REPORT, id: 0, lat: BASE.lat, lon: BASE.lon, code: REPORT.TEXT, ref: 0, text: 'Uwaga na potok' }));
  }
  guestDemoTick(t, { ...base(), sy: SY });
}
