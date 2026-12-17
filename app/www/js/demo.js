/* MeSAR — tryb demo: symulowana obsada (5 ratowników + dowódca) bez radia.
 * Ramki idą tą samą drogą co z radia (tekst kanału → sar.onText), więc demo sprawdza też kodek i logikę. */
import { T, REPORT, toText, fromText, isSarText, ACTION_FLAG } from './sarproto.js';
import { sar, A, me, onText, setTransport, setMyPos, sendSector, saveTeam, approve, sendTask, txHooks } from './sar.js';
import { guestDemoTick } from './guests.js';
import { store } from './util.js';
import { onLine as droneLine } from './drones.js';
import { camState } from './dronview.js';

/* Miejsce demo można przenieść (zrzuty do instrukcji, pokaz w terenie jednostki): store 'demoBase' = { lat, lon, sy, name }.
 * sy = -1 odwraca układ: sektory na południe od wozu. */
const DB = store.get('demoBase', null) || {};
export const DEMO_BASE = { lat: +DB.lat || 49.7838, lon: +DB.lon || 19.0581, sy: DB.sy === -1 ? -1 : 1, name: DB.name || 'DEMO — ćwiczenie Beskidy' }; // domyślnie okolice Bielska-Białej — tylko do pokazu
const BASE = DEMO_BASE, SY = BASE.sy;
let timer = null, t0 = 0, seqs = {};
const sims = [];
const nseq = (id) => (seqs[id] = ((seqs[id] || 100) + 1) & 0xffff);
const base = () => (A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : BASE);
export const inject = (f) => onText('demo', toText({ seq: nseq(f.id), ...f }, base()), { hops: 1 + (f.id % 3), snr: 4 - f.id, sigOk: true });   // demo: ramki tworzone w aplikacji — bez sprawdzania podpisu dowództwa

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
    if (s.gone) continue;                             // usunięty z akcji przez dowódcę — jego radio milknie
    if (s.silentAfter && t > s.silentAfter) continue; // R4 traci zasięg po 2 min
    if (s.late && t < s.late) continue;              // demo akcji: dwóch ratowników dojeżdża później
    inject({ type: T.POS, id: s.id, lat: s.lat, lon: s.lon, alt: 520 + s.id * 10, acc: 4 + s.id, bat: Math.round(s.bat), flags: 1, sector: s.id <= 3 ? 1 : 2 });
  }
  if (me.isCmd) { // symulowany dron z odbiornika Remote ID: krąży nad sektorami
    const a = t / 40;
    droneLine(JSON.stringify({ t: 'rid', mac: '60601F00D3M0', id: '1581F5FKD23A0012', lat: BASE.lat + SY * (0.0045 + 0.003 * Math.sin(a)), lon: BASE.lon - 0.002 + 0.004 * Math.cos(a), h: 85, alt: 610, spd: 6.5, dir: 90, rssi: -71, src: 'wifi', plat: A.action.baseLat, plon: A.action.baseLon }));
  }
  if (me.isCmd && t > 6) { // dron DJI z doku (pełna telemetria jak przez serwer bazy): zygzak nad S-02 z kamerą termowizyjną, punkt ciepła do znalezienia
    const L = 0.005, gap = 0.0012, v = 8 / 72000, k = (t - 6) * v / L, leg = Math.floor(k) % 4, f = k - Math.floor(k), dirE = leg % 2 === 0;
    const lat = BASE.lat + SY * (0.0032 + leg * gap), lon = BASE.lon + 0.0008 + (dirE ? f : 1 - f) * L;
    if (!tick.heat) { tick.heat = true; camState.heat = [{ lat: BASE.lat + SY * (0.0032 + 2 * gap + 0.0004), lon: BASE.lon + 0.0008 + 0.6 * L }]; camState.closed = false; }
    droneLine(JSON.stringify({ t: 'rid', mac: 'D1D0C3M4TD01', id: 'BSP-2', model: 'M4TD', dock: 'Dock 3', src: 'dji', lat, lon, h: 120, agl: 120, alt: 640, spd: 8, dir: dirE ? 90 : 270,
      bat: Math.max(30, Math.round(85 - (t - 6) / 20)), gp: -50, gy: dirE ? 90 : 270, hfov: 61, vfov: 48, cam: 'ir' }));
  }
  if (t > 4 && !tick.secs) { // sektory od dowódcy: S-01 dla Z1, S-02 dla Z2
    tick.secs = true;
    const q = (a, b, c, d) => [a, b, c, d].map(([dy, dx]) => ({ lat: BASE.lat + SY * dy, lon: BASE.lon + dx }));
    const T1 = me.isCmd ? [1, 2, 3] : [me.id, 2, 3], T2 = [4, 5, 6];
    const NAMES = { 1: 'Żbik', 2: 'Ryś', 3: 'Borsuk', 4: 'Wilk', 5: 'Sokół', 6: 'Jeż' };
    for (const x of sims) if (x.id && !x.late) inject({ type: T.HELLO, id: x.id, team: x.id <= 3 ? 1 : 2, flags: demo.full ? 2 : 0, tag: 1000 + x.id, name: NAMES[x.id] });
    if (me.isCmd) { saveTeam({ no: 1, name: 'STP-01', kind: 0, unit: 'OSP', ids: T1, nav: 1 }, false); saveTeam({ no: 2, name: 'STP-02', kind: 0, unit: 'OSP', ids: T2, nav: 4 }, false); saveTeam({ no: 3, name: 'P-01 PSP', kind: 1, unit: 'PSP', ids: [], extra: 2, phone: '' }, false); }
    else { inject({ type: T.TEAM, id: 0, no: 1, kind: 0, nav: me.id, ids: T1, name: 'STP-01' }); inject({ type: T.TEAM, id: 0, no: 2, kind: 0, nav: 4, ids: T2, name: 'STP-02' }); }
    const s1 = { no: 1, team: 1, cls: 1, cn: 1, points: q([-0.0003, -0.0062], [0.0085, -0.0058], [0.0087, -0.0024], [0.0000, -0.0027]) };
    const s2 = { no: 2, team: 2, cls: 2, cn: 1, points: q([0.0000, -0.0027], [0.0087, -0.0024], [0.0090, 0.0012], [0.0003, 0.0009]) };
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

/* ---------- POKAZ (10 min) z prawdziwym radiem — 7.12.2026 ----------
 * Dowódca na laptopie z radiem USB zakłada akcję normalnie (idzie w eter), a obok niej działa symulowana obsada:
 * 6 ratowników (nr 11–16, żeby nie wejść w drogę prawdziwym Ratownikom 1–6), 3 zespoły w trzech kierunkach
 * (tyraliera na północ, szybka trójka na wschód, pies tropiący na zachód) i dron nad sektorem południowym.
 * Ramki symulowanych ratowników trafiają tylko do aplikacji dowódcy — nie zajmują eteru. Prawdziwy ratownik z radiem
 * (companion, z telefonem albo bez) dołącza do tej samej akcji: dowódca zatwierdza go i przydziela na oczach widzów.
 * Scenariusz (sekundy od startu): SHOW_PLAN niżej. */
export const SHOW_LEN = 600;
export const show = { on: false, t0: 0, base: null, step: '' };
let showTimer = null, showHook = null;
const SHOW_SIMS = [
  { id: 11, name: 'Żbik', team: 1 }, { id: 12, name: 'Ryś', team: 1 }, { id: 13, name: 'Borsuk', team: 1 },
  { id: 14, name: 'Wilk', team: 2 }, { id: 15, name: 'Sokół', team: 2 }, { id: 16, name: 'Kuna', team: 3 },
];
/* sektory wokół bazy (metry: wschód, północ) — cztery strony świata */
const SHOW_SEC = {
  1: [[-350, 150], [350, 150], [350, 950], [-350, 950]],      // A-01 północ — tyraliera
  2: [[200, -300], [950, -300], [950, 300], [200, 300]],      // Q-01 wschód — szybka trójka
  3: [[-950, -300], [-200, -300], [-200, 350], [-950, 350]],  // P-01 zachód — pies tropiący
  4: [[-400, -950], [400, -950], [400, -200], [-400, -200]],  // DRON-01 południe — dron
};
const SHOW_PLAN = [   // [s, krok, opis dla prowadzącego]
  [0, 'start', 'Akcja założona i ogłoszona radiem. Wywiad: Pan Jan, 78 lat, demencja — kręgi ISRID wokół domu.'],
  [6, 'hello', 'Ratownicy się zgłaszają (Zespoły). Sektory i zadania idą do zespołów — też radiem do prawdziwego radia.'],
  [45, 'clue1', 'Ryś: ślady stóp na ścieżce (Tropy, kropla na mapie).'],
  [90, 'clue2', 'Wilk: czerwona czapka — pasuje do opisu.'],
  [140, 'dog', 'Kuna (pies): pies podjął trop na zachód.'],
  [190, 'bat', 'Borsuk: niska bateria radia.'],
  [230, 'silent', 'Sokół traci zasięg — po 3 min alarm „brak kontaktu”, ostatnia znana pozycja.'],
  [300, 'apel', 'Czas na apel (przycisk Apel) — każde radio odpowiada samo.'],
  [350, 'sos', 'SOS od Żbika (przycisk na radiu) — alarm, „Idę na pomoc”.'],
  [420, 'sosEnd', 'SOS odwołane — Żbik: skręcona kostka, idzie do bazy.'],
  [430, 'back', 'Sokół wraca do zasięgu.'],
  [460, 'debrief', 'Raport z sektora Q-01: przeszukany w 70%, 1 znalezisko.'],
  [510, 'found', 'Kuna: ODNALEZIONO — osoba przytomna (gwiazda z literą P).'],
  [545, 'return', 'Wszystkie zespoły: powrót do bazy.'],
  [600, 'end', 'Koniec scenariusza. Raport akcji, GPX, ekran sztabu.'],
];
export const m2ll = (b, e, n) => ({ lat: b.lat + n / 111320, lon: b.lon + e / (111320 * Math.cos(b.lat * Math.PI / 180)) });
/* trasa przeszukania w sektorze: pasy co `gap` m w kierunku `dir` (N/E/W) — zygzak */
export function lawn(rect, dir, gap, off = 0) {
  const [[x0, y0], , [x1, y1]] = rect, pts = [];
  if (dir === 'N') { for (let x = x0 + 40 + off, k = 0; x < x1 - 20; x += gap, k++) pts.push(k % 2 ? [x, y1 - 30] : [x, y0 + 30], k % 2 ? [x, y0 + 30] : [x, y1 - 30]); }
  else { const toE = dir === 'E'; for (let y = y0 + 40 + off, k = 0; y < y1 - 20; y += gap, k++) { const a = toE ? x0 + 30 : x1 - 30, b2 = toE ? x1 - 30 : x0 + 30; pts.push(k % 2 ? [b2, y] : [a, y], k % 2 ? [a, y] : [b2, y]); } }
  return pts;
}
export function showStep() { const t = (Date.now() - show.t0) / 1000; let cur = SHOW_PLAN[0]; for (const p of SHOW_PLAN) if (t >= p[0]) cur = p; const nxt = SHOW_PLAN.find((p) => p[0] > t); return { t, cur, nxt }; }
export function startShow(b) {
  if (show.on) return;
  show.on = true; show.t0 = Date.now(); show.base = b; demo.on = true; demo.show = true; done.clear(); sims.length = 0;
  const walk = { 1: ['N', 1, 0], 2: ['E', 2, 0], 3: ['W', 3, 0] };
  for (const x of SHOW_SIMS) {
    const [dir, sec] = walk[x.team], k = SHOW_SIMS.filter((y) => y.team === x.team).indexOf(x);
    // tyraliera: trzy osoby obok siebie co 60 m; szybka trójka: dwie co 120 m; pies: szybszy zygzak co 150 m
    const route = x.team === 1 ? lawn(SHOW_SEC[1], 'N', 190, k * 60) : x.team === 2 ? lawn(SHOW_SEC[2], 'E', 240, k * 120) : lawn(SHOW_SEC[3], 'W', 150);
    const start = m2ll(b, 0, -60 + k * 15);
    sims.push({ id: x.id, name: x.name, team: x.team, sec, route, leg: 0, e: 0, n: -60 + k * 15, speed: x.team === 3 ? 9 : 6, bat: 96 - k * 9 - x.team * 3, lat: start.lat, lon: start.lon });
  }
  showHook = (f) => {   // symulowana obsada odpowiada na ramki dowódcy (prawdziwe radio też je dostaje)
    if (f.type === T.TASK) { const sec = A.sectors.get(f.no), ids = sec && sec.team ? (A.teams.get(sec.team) || {}).ids || [] : []; for (const x of sims) if (ids.includes(x.id)) setTimeout(() => inject({ type: T.ACK, id: x.id, ackId: 0, ackSeq: f.seq }), 1500 + (x.id % 10) * 500); }
    if (f.type === T.APEL) for (const x of sims) if (!x.silent) setTimeout(() => inject({ type: T.APEL_REPLY, id: x.id, apel: f.apel, lat: x.lat, lon: x.lon, bat: Math.round(x.bat) }), 800 + (x.id % 10) * 700);
    if (f.type === T.PING) { const x = sims.find((y) => y.id === f.target); if (x && !x.silent) setTimeout(() => inject({ type: T.PONG, id: x.id, nonce: f.nonce, snr: 6.5, bat: Math.round(x.bat) }), 1200); }
  };
  txHooks.push(showHook);
  showTimer = setInterval(showTick, 3000);
  setTimeout(showTick, 500);
}
// usunięcie z akcji (APPROVE ok:false): symulowany ratownik przestaje nadawać, jak prawdziwy po zamknięciu akcji w aplikacji
txHooks.push((f) => { if (f.type === T.APPROVE && f.ok === false) for (const x of sims) if (x.id === f.target) x.gone = true; });
export function stopShow() { show.on = false; demo.on = false; demo.show = false; clearInterval(showTimer); const i = txHooks.indexOf(showHook); if (i >= 0) txHooks.splice(i, 1); sims.length = 0; }
function walkSim(x, dt) {
  if (x.hold) return;
  let left = x.speed * dt;
  while (left > 0 && x.leg < x.route.length) {
    const [te, tn] = x.route[x.leg], de = te - x.e, dn = tn - x.n, d = Math.hypot(de, dn);
    if (d <= left) { x.e = te; x.n = tn; x.leg++; left -= d; } else { x.e += de / d * left; x.n += dn / d * left; left = 0; }
  }
  if (x.leg >= x.route.length) { x.leg = 0; x.route = x.route.slice().reverse(); }
  const p = m2ll(show.base, x.e, x.n); x.lat = p.lat; x.lon = p.lon; x.bat = Math.max(8, x.bat - 0.04);
}
const say = (id, code, text = '', ref = null) => { const x = sims.find((y) => y.id === id); if (x) inject({ type: T.REPORT, id, lat: x.lat, lon: x.lon, code, ref: ref ?? x.sec, text }); };
async function showTick() {
  if (!show.on || !A.action) return;
  const b = show.base, t = (Date.now() - show.t0) / 1000, at = (k, s, f) => once('show-' + k, t >= s, f);
  show.step = showStep().cur[1];
  at('hello', 6, async () => {
    for (const x of SHOW_SIMS) { inject({ type: T.HELLO, id: x.id, team: x.team, flags: 0, tag: 2000 + x.id, name: x.name }); A.approved.set(x.id, { tag: 2000 + x.id, code: 0, ts: Date.now() }); A.pending.delete(x.id); }   // symulowanych zatwierdzamy u siebie (bez ramek w eter)
    await saveTeam({ no: 1, name: 'TYR-1', kind: 8, unit: 'GPR', ids: [11, 12, 13], nav: 11 }).catch(() => {});
    await saveTeam({ no: 2, name: 'ST-2', kind: 7, unit: 'GPR', ids: [14, 15], nav: 14 }).catch(() => {});
    await saveTeam({ no: 3, name: 'K9-3', kind: 9, unit: 'GPR', ids: [16], nav: 16 }).catch(() => {});
    for (const no of [1, 2, 3, 4]) await sendSector({ no, team: no < 4 ? no : 0, points: SHOW_SEC[no].map(([e, n]) => m2ll(b, e, n)), cls: [0, 1, 2, 4, 3][no], cn: 1 }).catch(() => {});
    const due = new Date(Date.now() + 75 * 60e3);
    const goals = { 1: 'las do grzbietu', 2: 'potok i szałasy', 3: 'od domu na zachód' };
    for (const no of [1, 2, 3]) await sendTask({ no, kind: no === 1 ? 1 : 0, prio: 1, due: +due, dueH: due.getHours(), dueM: due.getMinutes(), goal: goals[no] }).catch(() => {});
  });
  for (const x of sims) {
    if (t < 8) continue;
    walkSim(x, Math.min(240, Math.max(0, t - (x.lastT ?? t - 3)))); x.lastT = t;   // czas pokazu (przewijany w teście)
    if (x.silent || x.gone) continue;
    inject({ type: T.POS, id: x.id, lat: x.lat, lon: x.lon, alt: 380 + (x.n > 0 ? x.n / 8 : 0), acc: 4 + (x.id % 4), bat: Math.round(x.bat), flags: 1, sector: x.sec });
  }
  // dron (odbiornik Remote ID): przelot zygzakiem nad S-04
  if (t > 15) {
    const route = lawn(SHOW_SEC[4], 'E', 150), L2 = route.length, ph = ((t - 15) / 18) % L2, i = Math.floor(ph), f = ph - i;
    const [e1, n1] = route[i], [e2, n2] = route[(i + 1) % L2], p = m2ll(b, e1 + (e2 - e1) * f, n1 + (n2 - n1) * f);
    droneLine(JSON.stringify({ t: 'rid', mac: '60601F00D3M0', id: '1581F5FKD23A0012', lat: p.lat, lon: p.lon, h: 80, alt: 450, spd: 8, dir: e2 > e1 ? 90 : 270, rssi: -68, src: 'wifi', plat: b.lat, plon: b.lon }));
  }
  at('st', 20, () => { for (const x of sims) say(x.id, REPORT.ST_SEARCHING); });
  at('clue1', 45, () => say(12, REPORT.CL_PRINT, 'ślady na ścieżce'));
  at('clue2', 90, () => say(14, REPORT.CL_CLOTH, 'czerwona czapka'));
  at('dog', 140, () => say(16, REPORT.CL_DOG, 'pies podjął trop'));
  at('bat', 190, () => { const x = sims.find((y) => y.id === 13); if (x) x.bat = 14; say(13, REPORT.LOW_BATT); });
  at('silent', 230, () => { const x = sims.find((y) => y.id === 15); if (x) x.silent = true; });
  at('sos', 350, () => { const x = sims.find((y) => y.id === 11); if (x) { x.hold = true; inject({ type: T.SOS, id: 11, lat: x.lat, lon: x.lon, reason: 1 }); } });
  at('sosEnd', 420, () => { inject({ type: T.SOS_END, id: 11 }); say(11, REPORT.TEXT, 'skręcona kostka, schodzę'); const x = sims.find((y) => y.id === 11); if (x) { x.hold = false; x.route = [[0, 0]]; x.leg = 0; x.speed = 2; } });
  at('back', 430, () => { const x = sims.find((y) => y.id === 15); if (x) x.silent = false; });
  at('debrief', 460, () => inject({ type: T.DEBRIEF, id: 14, no: 2, pct: 70, cond: 1, clues: 1, text: 'potok OK' }));
  at('found', 510, () => { const x = sims.find((y) => y.id === 16); if (x) { x.hold = true; say(16, REPORT.FOUND, 'przy szałasie', (1 << 6) | 3); } });
  at('return', 545, () => { for (const x of sims) { if (x.id === 16) continue; x.hold = false; x.route = [[0, -40]]; x.leg = 0; x.speed = 7; say(x.id, REPORT.ST_RETURN); } });
}
