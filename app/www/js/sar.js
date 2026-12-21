/* MeSAR — logika akcji: pozycje, meldunki z potwierdzeniem, SOS, apel, sektory (docs/PROTOKOL-SAR.md).
 * Transport podawany z zewnątrz (radio albo tryb demo): setTransport({send(text)}); odbiór: onText(from, text, meta). */
import { SIGNED, sigOn, hasCmdKey, signFrame, verifyFrame } from './cmdsig.js';
import { T, REPORT, REPORT_LABEL, isStatus, isClue, toText, fromText, encode, b64u, unb64u, PREFIX, isSarText, ACTION_FLAG, POS_FLAG, inRange, TASK_KIND, DEBRIEF_COND, MAX_ID, cutText, POINT_KIND, POINT_DEL, SOS_REASON, SECTOR_STATUS, secLabel } from './sarproto.js';
import { Emitter, store } from './util.js';
import { dlog } from './diag.js';
const TN = Object.fromEntries(Object.entries(T).map(([k, v]) => [v, k]));   // numer ramki → nazwa (dziennik diagnostyczny)
const fd = (f) => ({ ty: TN[f.type] || f.type, ...f, type: undefined });
import { trkAdd, trkAll, qAdd, qList, qDel, setOutboxAction, cleanup } from './outbox.js';

export const sar = new Emitter(); // zdarzenia: change, log(entry), sos(member), alert(text), alarm({kind,id}), czuwak
const now = () => Date.now();

/* rola i tożsamość: id 0 = dowódca/wóz, 1–250 = ratownicy (numer w sieci MeshCore akcji).
 * Numer wybiera się sam (losowo, zapamiętany) albo ręcznie; gdy dwa radia mają ten sam numer, wykrywa to ramka
 * PRZEDSTAWIENIE (znacznik urządzenia) i młodszy numer losuje się od nowa. Zespół przydziela dowódca ramką ZESPÓŁ. */
const randId = () => 10 + Math.floor(Math.random() * (MAX_ID - 10));
if (store.get('myId', null) == null) store.set('myId', randId());
if (!store.get('devTag', 0)) store.set('devTag', 1 + Math.floor(Math.random() * 65534));
{ const t = store.get('myTeam', 0); if (typeof t === 'string') store.set('myTeam', t === 'Z1' ? 1 : t === 'Z2' ? 2 : 0); } // z wersji 0.1
export const me = {
  get id() { return store.get('myId', 1); }, set id(v) { store.set('myId', v); },
  get name() { return store.get('myName', ''); }, set name(v) { store.set('myName', v); },
  get team() { return store.get('myTeam', 0); }, set team(v) { store.set('myTeam', v); },
  get tag() { return store.get('devTag', 1); },
  get isCmd() { return this.id === 0; },
};
export const roster = () => store.get('roster', { 0: 'Dowódca' });
export const setRoster = (r) => { store.set('roster', r); sar.emit('change'); };
export const label = (id) => roster()[id] || (id === 0 ? 'Dowódca' : 'R' + id);

/* stan akcji */
export const A = {
  action: store.get('action', null), // {id, name, baseLat, baseLon, interval, joined, startedAt}
  offered: null, // akcja ogłoszona przez dowódcę, jeszcze nie dołączona
  gaps: [], // przerwy w łączności: {id, from, to, lat, lon} (ostatnia pozycja przed ciszą)
  members: new Map(), // id → {id, lat, lon, alt, acc, bat, flags, sector, status, heard, hops, snr, sos, track:[]}
  log: store.get('log', []), // dziennik: {ts, id, kind, text, code, lat, lon, seq, ack}
  sectors: new Map(store.get('sectors', [])), // nr → {no, mask, points, status, pct}
  myStatus: store.get('myStatus', REPORT.ST_READY),
  mySos: null, // {seq, since, acked}
  apel: null, // {no, at, replies:Set}
  mySector: store.get('mySector', 0),
  air: [], // {ts, ms} — własne nadawanie (szacunek)
  tasks: new Map(store.get('tasks', [])), // nr sektora → {no, kind, prio, due, goal, notes, seq, sentAt, acks:[id], debrief, overdue}
  clueMeta: store.get('clueMeta', {}), // „id:seq” znaleziska → {rating: 0 do sprawdzenia | 1 ważne | 2 odrzucone, note}
  teams: new Map(store.get('teams', [])), // nr → {no, name, kind, unit, phone, comment, ids:[numery z radiem], nav, extra (osoby bez radia), status, statusAt, sectors}
  points: new Map(store.get('points', [])), // nr → {no, kind, lat, lon, radius, name, note}
  drones: new Map(), // u ratownika: nr → {no, lat, lon, h, spd, at} z ramki DRON
  alarms: [], // dowódca: {kind: 'kontakt'|'powrot', id (ratownik albo nr sektora), at, acked}
  approved: new Map(store.get('approved', [])), // dowódca: numer → {tag, code, ts} — zatwierdzeni do akcji
  pending: new Map(), // dowódca: numer → {tag, name, ts} — zgłoszeni, czekają na zatwierdzenie
  myApproval: store.get('myApproval', null), // ratownik: {code, ts, action} — zatwierdzenie od dowódcy
};
const base = () => (A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : null);
/* 20.12.2026 (noc): gdy akcja wystartowała / skończyła się w innej karcie albo na innym urządzeniu, ta karta zaraz się przeładuje.
   Do tego czasu nie wolno jej zapisywać stanu z pamięci — zapisywała starą akcję z powrotem i zakończona akcja „wracała”. */
let frozen = false;
export const freezeState = () => { frozen = true; };
/* Znacznik zakończonej akcji (20.12.2026, noc): „akcję o tym numerze zakończono” — zapisywany przy końcu akcji i synchronizowany jak reszta stanu.
   Karta albo urządzenie, które jeszcze ma tę akcję w pamięci (karta w tle, urządzenie bez sieci), nie może jej już zapisać z powrotem:
   wcześniej wygrywał ostatni zapis i zakończona akcja wracała po kilku–kilkunastu sekundach. Nowa akcja ma inny numer, więc jej to nie dotyczy. */
export const endedId = () => { const e = store.get('actEnded', null); return (e && e.id) || 0; };
if (A.action && me.isCmd && A.action.id === endedId()) { A.action = null; store.set('action', null); }
const save = () => { if (frozen) return; if (A.action && me.isCmd && A.action.id === endedId()) { frozen = true; setTimeout(() => sar.emit('actionGone'), 0); return; } store.set('action', A.action); store.set('log', A.log.slice(-400)); store.set('sectors', [...A.sectors]); store.set('myStatus', A.myStatus); store.set('mySector', A.mySector); store.set('tasks', [...A.tasks]); store.set('clueMeta', A.clueMeta); store.set('teams', [...A.teams]); store.set('points', [...A.points]); store.set('approved', [...A.approved]); store.set('myApproval', A.myApproval); };
const changed = () => { save(); sar.emit('change'); };

/* ---------- transport ---------- */
let transport = null;
/* podgląd wysyłanych ramek (pokaz z radiem: symulowana obsada odpowiada na zadania i apel, a ramki idą normalnie w eter) */
export const txHooks = [];
export const hasTransport = () => !!transport;
/* 20.12.2026: bramka nadawania — urządzenie, które tylko podgląda akcję (stan.js: prowadzi inne urządzenie tego samego konta), nic nie wysyła */
let txGate = null;
export const setTxGate = (f) => { txGate = f; };
/* 20.12.2026, etap 2: urządzenie, które nie nadaje, przekazuje POLECENIA dowódcy (sektor, zadanie, zespół, zatwierdzenie…) urządzeniu nadającemu
 * (kolejka „txq” w stanie konta, zmiany.js). Automaty (potwierdzenia, puls, ponowienia, pozycja) działają tylko na nadającym — „auto” je oznacza. */
let txRelay = null, autoDepth = 0;
export const setTxRelay = (f) => { txRelay = f; };
const auto = (fn) => (...a) => { autoDepth++; try { return fn(...a); } finally { autoDepth--; } };
/* 20.12.2026 (poprawka): każde urządzenie konta wysyła polecenia dowódcy SAMO, swoim łączem (radio albo internet). Tylko automaty działają
 * na jednym, wybieranym przez serwer bez udziału dowódcy (autoOnly = „automaty robi inne urządzenie”). Kolejka txq zostaje jako zapas dla
 * urządzenia, które nie ma żadnego łącza. */
let autoOnly = null;
export const setAutoGate = (f) => { autoOnly = f; };
const follower = () => !!(txGate && txGate()) || !!(autoOnly && autoOnly());
/* numery ramek: każde urządzenie konta ma własną „ścieżkę” (reszta z dzielenia przez 8), żeby dwa urządzenia dowódcy nie użyły tego samego numeru */
let seqSlot = null;
export const setSeqSlot = (n) => { seqSlot = n == null ? null : n & 7; };
const RELAY = new Set([T.SECTOR, T.SECTOR_STATUS, T.TASK, T.TEAM, T.POINT, T.APPROVE, T.APEL, T.GRANT, T.PING, T.NAME, T.SOS_END, T.DRONE]);
export const bumpSeq = (n = 1000) => { seq = (seq + n) & 0xffff; store.set('seq', seq); };
const gated = (t) => t && new Proxy(t, { get(o, k) { const v = o[k]; if (typeof v === 'function' && /^send/.test(String(k))) return (...a) => { const why = txGate && txGate(); return why ? Promise.reject(new Error(why)) : v.apply(o, a); }; return v; } });
export const setTransport = (t) => { transport = gated(t); if (t) flushQueue(); };
/* ramki, które muszą dojść (meldunki, znaleziska, SOS, raport z sektora): bez radia i internetu czekają w lokalnej bazie */
const QUEUE_TYPES = new Set([T.REPORT, T.SOS, T.SOS_END, T.DEBRIEF, T.APEL_REPLY]);
let flushing = false;
export async function flushQueue() {
  if (flushing || !transport) return;
  flushing = true;
  try {
    for (const r of await qList()) {
      if (!transport) break;
      try { await transport.send(r.text, r.t); dlog('tx', { flush: 1, seq: r.seq, raw: r.text, age: Date.now() - (r.t || Date.now()) }); await qDel(r.u); markLog(r.seq, me.isCmd ? 'dowódca' : 'czeka'); }
      catch { break; }   // łącze znów padło — spróbujemy później
    }
  } finally { flushing = false; }
}
setInterval(auto(() => { if (transport) flushQueue(); }), 15000);
let seq = store.get('seq', Math.floor(Math.random() * 60000));
const nextSeq = () => { seq = seqSlot == null ? (seq + 1) & 0xffff : ((((seq >> 3) + 1) << 3) | seqSlot) & 0xffff; store.set('seq', seq); return seq; };
let sigWarned = false;
/* zgodność ze starymi radiami (firmware < 0.15.0): obok podpisanej AKCJI także kopia bez podpisu; wyłączyć po wgraniu 0.15.0 wszędzie */
export const sigCompat = () => store.get('sigCompat', true);
export const setSigCompat = (v) => { store.set('sigCompat', !!v); sar.emit('change'); };
async function tx(frame) {
  { const why = txGate && txGate(); if (why) throw new Error(why); }   // etap 1 (podgląd): bez nadawania
  if (autoOnly && autoOnly()) {
    if (autoDepth) throw new Error('automaty działają na innym urządzeniu konta');
    if (!transport && txRelay && me.isCmd && RELAY.has(frame.type)) { txRelay(JSON.parse(JSON.stringify(frame))); return { id: me.id, seq: 0, ...frame, relayed: true }; }   // bez żadnego łącza: przez inne urządzenie konta
  }
  if (!transport && !QUEUE_TYPES.has(frame.type)) throw new Error('Brak połączenia z radiem');
  const f = { id: me.id, seq: nextSeq(), ...frame };
  let text = toText(f, base()), compat = null;
  // 17.12.2026: AKCJA i ZATWIERDZENIE od dowódcy z podpisem dowództwa (radia 0.15.0+ i aplikacje ratowników sprawdzają go dla ramek z radia)
  if (me.isCmd && sigOn() && SIGNED.has(f.type) && !(f.type === T.ACTION && (f.flags & ACTION_FLAG.NET_BEAT))) {
    const s = await signFrame(encode(f, base()));
    if (s) { if (f.type === T.ACTION && sigCompat()) compat = text; text = PREFIX + b64u(s); }
    else if (!sigWarned) { sigWarned = true; sar.emit('alert', 'Brak klucza dowództwa na tym urządzeniu — radia nie przyjmą AKCJI. Zaloguj się z internetem, żeby go pobrać.'); }
  }
  for (const h of txHooks) { try { h(f, text); } catch { /* pokaz */ } }
  dlog('tx', { ...fd(f), raw: text, act: A.action ? A.action.id : null });
  if (QUEUE_TYPES.has(f.type)) {
    let sent = false;
    if (transport) { try { await transport.send(text); sent = true; } catch { /* do kolejki */ } }
    if (!sent) { await qAdd(text, { seq: f.seq, type: f.type }); f.queued = true; dlog('tx', { q: 1, seq: f.seq, ty: TN[f.type] }); sar.emit('change'); return f; }
  } else {
    await transport.send(text);
    if (compat) { await transport.send(compat).catch(() => {}); A.air.push({ ts: now(), bytes: compat.length + 20 }); }   // radia < 0.15.0 nie czytają ramek > 64 B
  }
  A.air.push({ ts: now(), bytes: text.length + 20 });
  A.air = A.air.filter((x) => now() - x.ts < 3600e3);
  return f;
}

/* ---------- moja pozycja (z telefonu albo radia) ---------- */
export const pos = { lat: null, lon: null, alt: 0, acc: null, at: 0, bat: null, charging: false };
let lastSentPos = null, lastSentAt = 0;
export function setMyPos(p) {
  Object.assign(pos, p, { at: now() });
  const m = member(me.id);
  Object.assign(m, { lat: pos.lat, lon: pos.lon, heard: now(), bat: pos.bat ?? m.bat, pbat: pos.pbat, batRadio: pos.batRadio, sig: pos.sig });
  if (pushTrack(m, pos.lat, pos.lon) && A.action && A.action.joined) trkAdd(actionKey(), pos, !!(transport && transport.netReady && transport.netReady() && netPosIv()));   // ślad do lokalnej bazy (UUID, UTC)
  maybeSendPos();
  sar.emit('change');
}
function moved() {
  if (!lastSentPos || pos.lat == null) return Infinity;
  const dy = (pos.lat - lastSentPos.lat) * 111320, dx = (pos.lon - lastSentPos.lon) * 111320 * Math.cos(pos.lat * Math.PI / 180);
  return Math.hypot(dx, dy);
}
function maybeSendPos(force) {
  if (!A.action || !A.action.joined || pos.lat == null || !transport) return;
  if (!inRange(pos.lat, pos.lon, base())) return;
  const iv = (A.action.interval || 60) * 1000, since = now() - lastSentAt;
  /* 21.12.2026: czas próby zapisany PRZED wysłaniem. Wysyłka przez serwer bazy trwa chwilę, a pozycja przychodziła co sekundę —
     każde wywołanie zaczynało nową wysyłkę, zanim poprzednia się skończyła: dowódca nadawał POS co sekundę i zapychał kanał akcji. */
  if (force || since >= iv * 3 || (since >= iv && moved() > 20)) { lastSentAt = now(); sendPos().catch(() => {}); }
}
export async function sendPos() {
  const flags = (moved() > 20 ? POS_FLAG.MOVING : 0) | (A.mySos ? POS_FLAG.SOS : 0) | (A.mySector ? POS_FLAG.IN_SECTOR : 0) | (pos.src === 'wio' ? POS_FLAG.RADIO_GPS : 0);
  await tx({ type: T.POS, lat: pos.lat, lon: pos.lon, alt: pos.alt, acc: pos.acc, bat: pos.bat ?? 0, charging: pos.charging, flags, sector: A.mySector, pbat: pos.pbat ?? null, batRadio: !!pos.batRadio });
  lastSentPos = { lat: pos.lat, lon: pos.lon }; lastSentAt = now();
}
/* Częsta pozycja przez internet (domyślnie co 5 s): idzie TYLKO internetem (flaga NET_ONLY), radio dostaje pozycję jak dotąd,
   co interwał akcji. Dowódca widzi wtedy ruch prawie na żywo, a kanał LoRa nie jest obciążony. 0 = wyłączone. */
export const NETPOS_OPTS = [0, 5, 15, 30];
export const netPosIv = () => { const v = store.get('netPosIv', 5); return NETPOS_OPTS.includes(v) ? v : 5; };
export const setNetPosIv = (v) => { store.set('netPosIv', NETPOS_OPTS.includes(+v) ? +v : 5); sar.emit('change'); };
let lastNetPos = null, lastNetAt = 0;
function maybeSendNetPos() {
  const iv = netPosIv() * 1000;
  if (!iv || !A.action || !A.action.joined || pos.lat == null || !transport || !transport.sendNet || !transport.netReady || !transport.netReady()) return;
  if (!inRange(pos.lat, pos.lon, base()) || now() - lastNetAt < iv || now() - lastSentAt < 2000) return;
  const mv = lastNetPos ? Math.hypot((pos.lat - lastNetPos.lat) * 111320, (pos.lon - lastNetPos.lon) * 111320 * Math.cos(pos.lat * Math.PI / 180)) : Infinity;
  if (mv < 3 && now() - lastNetAt < 30000) return;   // stoję: nie powtarzam tej samej pozycji częściej niż co 30 s
  const flags = (mv > 3 ? POS_FLAG.MOVING : 0) | (A.mySos ? POS_FLAG.SOS : 0) | (A.mySector ? POS_FLAG.IN_SECTOR : 0) | (pos.src === 'wio' ? POS_FLAG.RADIO_GPS : 0) | POS_FLAG.NET_ONLY;
  const f = { id: me.id, seq: nextSeq(), type: T.POS, lat: pos.lat, lon: pos.lon, alt: pos.alt, acc: pos.acc, bat: pos.bat ?? 0, charging: pos.charging, flags, sector: A.mySector, pbat: pos.pbat ?? null, batRadio: !!pos.batRadio, sig: pos.sig || null };
  lastNetAt = now(); lastNetPos = { lat: pos.lat, lon: pos.lon };
  transport.sendNet(toText(f, base())).catch(() => {});
}
/* ramka tylko-internetowa (częsta pozycja) — most w wozie nie przekazuje jej do radia */
export function isNetOnly(text) { try { const f = fromText(text, base()); return (f.type === T.POS && !!(f.flags & POS_FLAG.NET_ONLY)) || (f.type === T.ACTION && !!(f.flags & ACTION_FLAG.NET_BEAT)) || f.type === T.NAME; } catch { return false; } }   // NAZWA: radiem idzie od dowódcy sama, most jej nie powtarza
setInterval(auto(() => { maybeSendPos(); maybeSendNetPos(); }), 1000);

/* ---------- członkowie ---------- */
function member(id) {
  if (!A.members.has(id)) A.members.set(id, { id, track: [], status: null, heard: 0 });
  return A.members.get(id);
}
function pushTrack(m, lat, lon) {
  if (lat == null) return;
  const t = m.track, last = t[t.length - 1];
  let added = false;
  if (!last || Math.abs(last[0] - lat) + Math.abs(last[1] - lon) > 0.00003) { t.push([lat, lon, now()]); added = true; }
  if (t.length > 2000 && m.id !== me.id) t.splice(0, t.length - 2000);   // własny ślad: cały (jest też w lokalnej bazie)
  return added;
}
/* dosłane internetem punkty śladu (luki, gdy nie było zasięgu): wstawiamy wg czasu, bez powtórek */
export function mergeTrack(id, pts) {
  if (!A.action || !pts || !pts.length) return 0;
  const m = member(id), t = m.track; let n = 0;
  for (const [ts, lat, lon] of pts) {
    if (t.some((q) => Math.abs((q[2] || 0) - ts) < 2000 && Math.abs(q[0] - lat) + Math.abs(q[1] - lon) < 0.00005)) continue;   // ten sam punkt (np. już doszedł jako częsta pozycja)
    t.push([lat, lon, ts]); n++;
  }
  if (n) { t.sort((a, b) => (a[2] || 0) - (b[2] || 0)); m.trackFill = (m.trackFill || 0) + n; sar.emit('change'); }
  return n;
}
/* po ponownym uruchomieniu: własny ślad z lokalnej bazy */
export const actionKey = () => (A.action ? A.action.id ?? A.action.startedAt : null);
async function restoreMyTrack() {
  if (!A.action || !A.action.joined) return;
  setOutboxAction(actionKey());
  const pts = await trkAll(actionKey()); if (!pts.length) return;
  const m = member(me.id), have = m.track.length;
  m.track = [...pts.map((r) => [r.lat, r.lon, r.t]), ...m.track.filter((q) => (q[2] || 0) > pts[pts.length - 1].t)];
  if (m.track.length !== have) sar.emit('change');
}
setTimeout(() => restoreMyTrack().catch(() => {}), 0);
export const membersList = () => [...A.members.values()].filter((m) => m.id !== me.id || me.isCmd).sort((a, b) => a.id - b.id);
export const GAP_MS = 3 * 60e3; // cisza dłuższa niż 3 min = przerwa w łączności
export const silentFor = (m) => (m.heard ? now() - m.heard : Infinity);

function keepMe() { if (pos.lat != null) { const m = member(me.id); Object.assign(m, { lat: pos.lat, lon: pos.lon, heard: now(), bat: pos.bat }); pushTrack(m, pos.lat, pos.lon); } }

/* ---------- dziennik ---------- */
function logEntry(e) { const x = { ts: now(), ...e }; dlog('dz', { id: x.id, kind: x.kind, text: x.text, code: x.code, sector: x.sector, ack: x.ack, via: x.via }); if (x.late && x.text) x.text += ` · z kolejki, doszło ${new Date(x.late).toTimeString().slice(0, 5)}`; A.log.push(x); sar.emit('log', x); }

/* ---------- akcja ---------- */
let beforeStart = null;
export const setBeforeStart = (f) => { beforeStart = f; };
export async function startAction({ name, lat, lon, interval = 60, clearSectors = false, clearTeams = false, no = '' }) {
  if (beforeStart) await beforeStart();   // start akcji = to urządzenie nadaje
  const id = Math.floor(Math.random() * 65535) + 1;
  A.action = { id, name, no, baseLat: +lat.toFixed(6), baseLon: +lon.toFixed(6), interval, joined: true, startedAt: now() };   // no: numer akcji „2026/14” (15.12.2026, tylko u dowódcy)
  if (clearTeams) A.teams.clear();   // 6.12.2026: wybór przy starcie — zespoły z poprzedniej akcji / archiwum
  const planned = clearSectors ? [] : [...A.sectors.values()].filter((s) => s.planned);   // sektory narysowane przed akcją zostają i idą radiem po starcie
  A.log = []; A.gaps = []; A.sectors.clear(); A.members.clear(); A.tasks.clear(); A.clueMeta = {}; A.alarms = []; A.approved.clear(); A.pending.clear(); keepMe();
  for (const s of planned) { delete s.planned; A.sectors.set(s.no, s); }
  for (const t of A.teams.values()) { t.status = REPORT.ST_READY; t.statusAt = now(); } // skład zespołów zostaje z poprzedniej akcji / odprawy
  changed();
  await announce();
  logEntry({ id: me.id, kind: 'akcja', text: `Start akcji „${name}”` });
  changed();
  // zaplanowane sektory: po jednym co 2 s (po ramce AKCJA, żeby radia znały punkt bazowy)
  planned.forEach((s, i) => setTimeout(() => {
    if (!A.action || !A.sectors.has(s.no)) return;
    tx({ type: T.SECTOR, no: s.no, team: s.team || 0, points: s.points, cls: s.cls || 0, cn: s.cn || 0 }).then(() => { if (s.team) sar.emit('assigned', A.sectors.get(s.no)); if (s.status) return tx({ type: T.SECTOR_STATUS, no: s.no, status: s.status, pct: 0 }); }).catch(() => {});
  }, 2000 * (i + 1)));
  if (planned.length) logEntry({ id: me.id, kind: 'akcja', text: `Wysyłam zaplanowane sektory: ${planned.length}` });
}
export async function announce(end = false) {
  if (!A.action) return;
  await tx({ type: T.ACTION, action: A.action.id, baseLat: A.action.baseLat, baseLon: A.action.baseLon, interval: A.action.interval, flags: end ? ACTION_FLAG.END : ACTION_FLAG.ACTIVE });
  if (end || !me.isCmd) return;
  setTimeout(() => sendName(true).catch(() => {}), 1500);
  setTimeout(() => { for (const [id, perms] of A.deputies) tx({ type: T.GRANT, target: id, perms }).catch(() => {}); }, 3000);   // zastępcy po restarcie telefonu
  // przypomnienie składu zespołów (dla radiów, które dołączyły później) — co 2 s, żeby nie zapchać kanału
  const tl = teamList().filter((t) => (t.ids || []).length);
  tl.forEach((t, i) => setTimeout(() => sendTeamFrame(t).catch(() => {}), 2000 * (i + 1)));
  [...A.points.values()].forEach((p, i) => setTimeout(() => sendPointFrame(p).catch(() => {}), 2000 * (tl.length + i + 1)));
}
/* ---------- punkty akcji z promieniem (sztab, dom, pustostan…) ---------- */
export const nextPointNo = () => { for (let n = 1; n < 255; n++) if (!A.points.has(n)) return n; return 254; };
async function sendPointFrame(p) { await tx({ type: T.POINT, no: p.no, kind: p.kind, lat: p.lat, lon: p.lon, radius: p.radius, name: p.name }); }
export async function savePoint(p) {
  const np = { ...A.points.get(p.no), ...p };
  A.points.set(np.no, np); changed();
  if (A.action) { await sendPointFrame(np); logEntry({ id: me.id, kind: 'punkt', text: `Punkt: ${POINT_KIND[np.kind] || ''} „${np.name}”${np.radius ? ' · ' + np.radius + ' m' : ''}` }); changed(); }
}
export async function removePoint(no) {
  const p = A.points.get(no); if (!p) return;
  A.points.delete(no); changed();
  if (A.action) await tx({ type: T.POINT, no, kind: POINT_DEL, lat: p.lat, lon: p.lon, radius: 0, name: '' }).catch(() => {});
}
setInterval(auto(() => { if (me.isCmd && A.action && !follower()) announce().catch(() => {}); }), 10 * 60e3);
/* ---------- puls dowódcy i ping (5.12.2026) ----------
 * Puls przez radio: krótka ramka AKCJA co 1/2/5 min (domyślnie 2) — radio ratownika wie, że słyszy wóz (wcześniej tylko co 10 min).
 * Puls przez internet: ta sama ramka z flagą NET_BEAT co 30 s, tylko internetem (most jej nie przekazuje do radia) — telefon ratownika
 * wie, że łącze internetowe z wozem żyje. */
export const BEAT_OPTS = [1, 2, 5];
export const beatMin = () => { const v = store.get('beatMin', 2); return BEAT_OPTS.includes(v) ? v : 2; };
export const setBeatMin = (v) => { store.set('beatMin', BEAT_OPTS.includes(+v) ? +v : 2); sar.emit('change'); };
let beatAt = 0, netBeatAt = 0;
const actFrame = (flags) => ({ type: T.ACTION, action: A.action.id, baseLat: A.action.baseLat, baseLon: A.action.baseLon, interval: A.action.interval, flags: flags | (A.preset ? ACTION_FLAG.SF9 : 0) });
setInterval(auto(() => {
  if (!me.isCmd || !A.action || !transport || follower()) return;
  if (now() - beatAt >= beatMin() * 60e3) { beatAt = now(); tx(actFrame(ACTION_FLAG.ACTIVE)).catch(() => {}); }
  if (transport.sendNet && transport.netReady && transport.netReady() && now() - netBeatAt >= 30e3) {
    netBeatAt = now(); transport.sendNet(toText({ id: me.id, seq: nextSeq(), ...actFrame(ACTION_FLAG.ACTIVE | ACTION_FLAG.NET_BEAT) }, base())).catch(() => {});
    if (A.action.name) transport.sendNet(toText({ id: me.id, seq: nextSeq(), type: T.NAME, action: A.action.id, name: A.action.name }, base())).catch(() => {});   // 6.12.2026: nazwa akcji co 30 s tylko internetem — ratownik, który przegapił ogłoszenie, nie czeka 10 min
  }
}), 5000);
/* ---------- tryb awaryjny SF9 — USUNIĘTY 15.12.2026 (decyzja: zbyt ryzykowny) ----------
 * Radia (firmware 0.14.0 / RPT 0.5.0) zawsze pracują na SF6. Aplikacja nie wysyła już ramki PRZEŁĄCZ PRESET.
 * Gdy zostało coś po starszej wersji (zapisane A.preset = 1, ramka SF9 od starej aplikacji), radio jest przestawiane z powrotem na SF6. */
A.preset = 0;
if (store.get('preset', 0)) { store.set('preset', 0); setTimeout(() => sar.emit('preset', 0), 0); }
function followPreset(p) {   // wszystko, co przyjdzie z eteru albo internetu, kończy się na SF6
  if (p && !me.isCmd) dlog('sf9', { ignored: 1 });
  if (A.preset) { A.preset = 0; store.set('preset', 0); sar.emit('preset', 0); }
}
/* ---------- zastępca dowódcy (6.12.2026, makieta zaakceptowana) ----------
 * Dowódca nadaje ratownikowi rolę zastępcy i uprawnienia (ramka NADAJ). Zastępca wysyła POLECENIE; dowódca (aplikacja w bazie)
 * sprawdza uprawnienia i wykonuje je jako nr 0 — radia i telefony ratowników słuchają tylko dowódcy, więc jest jedno źródło prawdy.
 * Sektor narysowany przez zastępcę bez uprawnienia „od razu do zespołów” czeka u dowódcy jako projekt do zatwierdzenia. */
export const PERM = { APPROVE: 0, ASSIGN: 1, TASK: 2, MSG: 3, STATUS: 4, DRAW: 5, DRAW_DIRECT: 6, REMOVE: 7, SF9: 8, END: 9 };
export const PERM_LABEL = ['Zatwierdzanie ratowników', 'Przydział zespołów do sektorów', 'Zadania dla zespołów', 'Wiadomości i apel', 'Status sektorów', 'Rysowanie sektorów', 'Sektory z telefonu idą od razu do zespołów', 'Usuwanie ratowników z akcji', 'Tryb SF9 / SF6', 'Zakończenie akcji'];
export const PERM_DEFAULT = 0b111111;   // bez: od razu do zespołów, usuwania, SF9, końca akcji
export const ALL_PERMS = 0b1111111111;
A.deputies = new Map(); A.drafts = []; A.permAsks = []; A.myPerms = 0;
export const can = (bit) => me.isCmd || !!(A.myPerms & (1 << bit));
export const isDeputy = () => !me.isCmd && !!A.myPerms;
export async function grantDeputy(id, perms) {
  if (!me.isCmd) return;
  if (perms) A.deputies.set(id, perms); else A.deputies.delete(id);
  A.permAsks = A.permAsks.filter((x) => x.id !== id || (perms & (1 << x.bit)) === 0);
  logEntry({ id: me.id, kind: 'akcja', text: perms ? `Zastępca ${label(id)}: uprawnienia ${PERM_LABEL.filter((_, i) => perms & (1 << i)).length} z ${PERM_LABEL.length}` : `Odebrano rolę zastępcy: ${label(id)}` });
  changed();
  if (A.action) await tx({ type: T.GRANT, target: id, perms });
}
/* zastępca (albo dowódca na telefonie — wtedy od razu): polecenie */
export async function deputyOp(op) {
  if (me.isCmd) return execOp(me.id, op);
  if (!A.action) throw new Error('Brak akcji');
  await sendWithAck({ type: T.CMDREQ, ...op });
  logEntry({ id: me.id, kind: 'akcja', text: 'Do dowódcy: ' + opText(op) }); changed();
}
const opText = (o) => o.op === 1 ? `zatwierdź ${label(o.who)}` : o.op === 2 ? `przydział ${secNm(o.no)} → ${o.team ? teamName(o.team) : 'bez zespołu'}` : o.op === 3 ? `${secNm(o.no)}: ${(SECTOR_STATUS[o.status] || '').toLowerCase()}` : o.op === 4 ? `zadanie ${secNm(o.no)}` : o.op === 5 ? `wiadomość „${o.text}”` : o.op === 6 ? 'apel' : o.op === 7 ? `projekt sektora (${(o.points || []).length} narożn.)` : o.op === 8 ? `prośba o: ${PERM_LABEL[o.bit] || ''}` : o.op === 9 ? `usuń z akcji ${label(o.who)}` : o.op === 10 ? (o.preset ? 'tryb SF9' : 'powrót na SF6') : o.op === 11 ? 'koniec akcji' : '?';
const OP_PERM = { 1: PERM.APPROVE, 2: PERM.ASSIGN, 3: PERM.STATUS, 4: PERM.TASK, 5: PERM.MSG, 6: PERM.MSG, 7: PERM.DRAW, 9: PERM.REMOVE, 10: PERM.SF9, 11: PERM.END };
export const nextSectorNo = () => Math.max(0, ...A.sectors.keys()) + 1;
async function execOp(from, o) {
  dlog('op', { from, ...o, perms: from === me.id ? 'cmd' : A.deputies.get(from) || 0 });
  const self = from === me.id, who = self ? '' : `Zastępca ${label(from)}: `;
  if (o.op === 8) { if (!A.permAsks.some((x) => x.id === from && x.bit === o.bit)) A.permAsks.push({ id: from, bit: o.bit, at: now() }); sar.emit('alert', `${label(from)} prosi o uprawnienie: ${PERM_LABEL[o.bit] || ''}`); changed(); return; }
  const perms = self ? ALL_PERMS : A.deputies.get(from) || 0, bit = OP_PERM[o.op];
  if (bit == null || !(perms & (1 << bit))) { logEntry({ id: from, kind: 'akcja', text: `${who}brak uprawnienia — ${opText(o)}` }); changed(); if (!self && A.action) tx({ type: T.GRANT, target: from, perms }).catch(() => {}); return; }
  if (o.op === 1) await approve(o.who);
  else if (o.op === 2) { const sc = A.sectors.get(o.no); if (sc) await sendSector({ ...sc, team: o.team || 0 }); }
  else if (o.op === 3) await sectorStatus(o.no, o.status);
  else if (o.op === 4) await sendTask({ no: o.no, kind: o.kind, prio: o.prio, due: o.dueH == null ? null : dueTs(o.dueH, o.dueM), goal: o.goal || '' });
  else if (o.op === 5) await broadcast(o.text);
  else if (o.op === 6) await apel();
  else if (o.op === 7) {
    if (!o.points || o.points.length < 3) return;
    if (self || perms & (1 << PERM.DRAW_DIRECT)) await sendSector({ no: nextSectorNo(), team: 0, points: o.points });
    else { A.drafts.push({ key: 'd' + now() + from, from, points: o.points, at: now() }); sar.emit('alert', `Projekt sektora od ${label(from)}`); }
  }
  else if (o.op === 9) { if (!o.who || o.who === from) return; if (!self) logEntry({ id: from, kind: 'akcja', text: who + opText(o) }); await removeMember(o.who); changed(); return; }
  else if (o.op === 10) { /* SF9 usunięty 15.12.2026 — polecenie zastępcy ignorowane */ }
  else if (o.op === 11) { if (!A.action) return; logEntry({ id: from, kind: 'akcja', text: who + opText(o) }); if (!self) sar.emit('alert', `${label(from)} zakończył akcję`); await endAction(); changed(); return; }
  if (!self) logEntry({ id: from, kind: 'akcja', text: who + opText(o) });
  changed();
}
export async function approveDraft(key, points) { const d = A.drafts.find((x) => x.key === key); if (!d) return; A.drafts = A.drafts.filter((x) => x !== d); const no = nextSectorNo(); await sendSector({ no, team: 0, points: points && points.length >= 3 ? points : d.points }); logEntry({ id: me.id, kind: 'akcja', text: `Zatwierdzono projekt ${label(d.from)}${points ? ' (poprawiony)' : ''} → ${secNm(no)}` }); changed(); return no; }
export function rejectDraft(key) { const d = A.drafts.find((x) => x.key === key); A.drafts = A.drafts.filter((x) => x.key !== key); if (d) logEntry({ id: me.id, kind: 'akcja', text: `Odrzucono projekt sektora od ${label(d.from)}` }); changed(); }

/* Ping radia ratownika: odpowiada samo radio (PONG), więc to sprawdza zasięg radiowy, nie internet.
 * Do jednej osoby: 3 próby co 10 s. Do wszystkich: jedna ramka (radia odpowiadają po kolei, do ok. 20 s), wynik po 25 s. */
const pings = new Map();   // nonce → {target, ids:Set, at, tries, timer}
let pingNo = Math.floor(Math.random() * 60000);
const PING_TRIES = 3, PING_EVERY = 10e3, PING_ALL_WAIT = 25e3;
export const pingTargets = () => [...A.members.values()].filter((m) => m.id >= 1 && m.id <= MAX_ID && m.heard && now() - m.heard < 30 * 60e3).map((m) => m.id);
/* 20.12.2026 — ping radiów bez akcji: każde radio MeSAR w zasięgu (firmware 0.8.0+) odpowiada samo, także gdy nie ma akcji i nikt nic nie potwierdza.
   Wynik: PINGR.res (nr radia → SNR w obie strony, skoki, bateria, czas odpowiedzi). Radia odpowiadają po kolei wg numeru (do ok. 20 s). */
export const PINGR = { nonce: null, at: 0, until: 0, res: new Map(), err: '', on: new Map() };   // on: radia, które same zgłosiły się po włączeniu (firmware 0.15.3, PONG z numerem 0xFFFF)
export async function pingRadios() {
  const nonce = (pingNo = (pingNo + 1) & 0xffff);
  Object.assign(PINGR, { nonce, at: now(), until: now() + PING_ALL_WAIT, res: new Map(), err: '' });
  try { await tx({ type: T.PING, target: 255, nonce }); } catch (e) { PINGR.err = e.message; PINGR.until = 0; }
  changed();
  setTimeout(() => changed(), PING_ALL_WAIT + 200);
}
export async function ping(target) {
  if (!A.action) return;
  const nonce = (pingNo = (pingNo + 1) & 0xffff), ids = new Set(target === 255 ? pingTargets() : [target]);
  const p = { target, ids, at: now(), tries: 0, timer: null };
  pings.set(nonce, p);
  for (const id of ids) member(id).ping = { state: 'wait', at: now(), nonce };
  const fire = async () => {
    p.tries++; p.at = now();
    try { await tx({ type: T.PING, target, nonce }); } catch (e) { for (const id of p.ids) member(id).ping = { state: 'err', at: now(), err: e.message }; pings.delete(nonce); changed(); return; }
    const last = target === 255 || p.tries >= PING_TRIES;
    p.timer = setTimeout(() => { if (!p.ids.size) return; if (last) { for (const id of p.ids) member(id).ping = { state: 'none', at: now(), tries: p.tries }; pings.delete(nonce); changed(); } else fire(); }, target === 255 ? PING_ALL_WAIT : PING_EVERY);
    changed();
  };
  await fire();
}
function onPong(f, meta) {
  const p = pings.get(f.nonce); if (!p || !p.ids.has(f.id)) return;
  p.ids.delete(f.id);
  member(f.id).ping = { state: 'ok', at: now(), rtt: now() - p.at, snrUp: f.snr, snrDown: meta.snr ?? null, hops: meta.hops ?? null, bat: f.bat, tries: p.tries, preset: f.preset };
  if (!p.ids.size) { clearTimeout(p.timer); pings.delete(f.nonce); }
}
export function joinOffered() {
  if (!A.offered) return;
  const back = store.get('leftAct', null), same = back && back.action && back.action.id === A.offered.id;   // powrót do akcji, z której wyszedłem: wracają moje dane
  A.action = { ...A.offered, joined: true, startedAt: same ? back.action.startedAt : now() };
  A.offered = null; A.log = []; A.gaps = []; A.members.clear(); A.tasks.clear(); A.alarms = []; A.points.clear(); A.myApproval = null; keepMe();
  A.inbox = [];
  if (same) {
    A.log = back.log || []; A.sectors = new Map(back.sectors || []); A.teams = new Map(back.teams || []); A.tasks = new Map(back.tasks || []); A.points = new Map(back.points || []);
    A.mySector = back.mySector || 0; me.team = back.team || 0; A.inbox = back.inbox || []; A.clueMeta = back.clueMeta || {};
    if (back.myApproval && back.myApproval.action === A.action.id) A.myApproval = back.myApproval;
  }
  store.set('leftAct', null);
  inboxAdd({ key: same ? 'start' + now() : 'start', kind: 'sys', title: same ? `Powrót do akcji „${A.action.name}”` : `Dołączono do akcji „${A.action.name}”`, via: 'radio', read: true });
  setOutboxAction(actionKey()); cleanup().catch(() => {});
  logEntry({ id: me.id, kind: 'akcja', text: 'Dołączono do akcji' });
  changed();
  hello().catch(() => {});
  setTimeout(() => setStatus(REPORT.ST_READY).catch(() => {}), 1500);
  setTimeout(() => maybeSendPos(true), 3000);
}
export async function endAction() {
  if (A.preset) { A.preset = 0; store.set('preset', 0); }   // koniec akcji: radia same wracają na SF6
  const koniec = me.isCmd && A.action ? { id: A.action.id, at: now() } : null;
  if (me.isCmd) await announce(true).catch(() => {});
  if (!me.isCmd && A.action) {
    /* ratownik wychodzi z akcji (5.12.2026): ekrany od razu puste, ale dane zostają w telefonie (leftAct) — przy powrocie do tej samej akcji wracają.
     * Akcja dalej trwa, więc od razu jest w menu do ponownego dołączenia (bez czekania na ogłoszenie dowódcy, które idzie co 10 min). */
    const { joined, ...act } = A.action;
    store.set('leftAct', { action: A.action, log: A.log, sectors: [...A.sectors], teams: [...A.teams], tasks: [...A.tasks], points: [...A.points], mySector: A.mySector, team: me.team, inbox: A.inbox, myApproval: A.myApproval, clueMeta: A.clueMeta, at: now() });
    A.offered = { ...act, back: true };
    A.log = []; A.gaps = []; A.sectors.clear(); A.teams.clear(); A.tasks.clear(); A.members.clear(); A.drones.clear(); A.alarms = []; A.mySector = 0; me.team = 0; A.inbox = []; saveInbox(); A.myApproval = null; A.clueMeta = {}; A.myPerms = 0;
  }
  if (me.isCmd) {
    /* dowódca kończy akcję (6.12.2026): archiwum jest już zapisane — zespoły (z osobami), sektory, zadania, obsada i dziennik znikają,
     * żeby nowa akcja zaczynała się od zera (wcześniej zespoły zostawały na mapie i trzeba było je usuwać ręcznie) */
    A.log = []; A.gaps = []; A.sectors.clear(); A.teams.clear(); A.tasks.clear(); A.members.clear(); A.drones.clear(); A.alarms = [];
    A.approved.clear(); A.pending.clear(); A.clueMeta = {}; for (const t of taskTimers.values()) clearTimeout(t); taskTimers.clear(); keepMe();
    A.deputies.clear(); A.drafts = []; A.permAsks = [];
  }
  A.points.clear();
  A.action = null; A.mySos = null;
  if (koniec) store.set('actEnded', koniec);   // po wyczyszczeniu stanu w pamięci, tuż przed zapisem — patrz endedId
  changed();
}

/* ---------- meldunki z potwierdzeniem ---------- */
const pending = new Map(); // seq → {frame, tries, timer}
async function sendWithAck(frame, { tries = 3, every = 20000 } = {}) {
  const f = await tx(frame);
  const p = { frame: f, tries: 1, timer: null };
  pending.set(f.seq, p);
  const again = async () => {
    if (!pending.has(f.seq)) return;
    if (p.tries >= tries && frame.type !== T.SOS) { pending.delete(f.seq); markLog(f.seq, 'brak potwierdzenia'); dlog('retry', { seq: f.seq, ty: TN[f.type], fail: 1 }); return; }
    p.tries++;
    dlog('retry', { seq: f.seq, ty: TN[f.type], try: p.tries });
    try { await transport.send(toText(f, base())); } catch { /* następna próba */ }
    const wait = frame.type === T.SOS && A.mySos && A.mySos.acked ? 120000 : every;
    if (frame.type === T.SOS && A.mySos && A.mySos.seq === f.seq) { A.mySos.sent = p.tries; A.mySos.nextAt = now() + wait; sar.emit('change'); }
    p.timer = setTimeout(again, wait);
  };
  p.timer = setTimeout(again, every);
  return f;
}
function markLog(seqNo, ack) { const e = A.log.find((x) => x.id === me.id && x.seq === seqNo); if (e) { e.ack = ack; changed(); } }

export async function report(code, text = '', state = 0, refTo = null) {
  const ref = refTo != null ? refTo : code === REPORT.FOUND && state ? ((state & 3) << 6) | (A.mySector < 64 ? A.mySector : 0) : A.mySector;   // ODNALEZIONO: stan osoby w dwóch górnych bitach
  const f = await sendWithAck({ type: T.REPORT, lat: pos.lat ?? base()?.lat, lon: pos.lon ?? base()?.lon, code, ref, text });
  logEntry({ id: me.id, kind: isStatus(code) ? 'status' : 'meldunek', code, text: REPORT_LABEL[code] + (code === REPORT.GOING && refTo ? ` → ${label(refTo)}` : '') + (text ? ` „${text}”` : ''), note: f.text || '', lat: pos.lat, lon: pos.lon, acc: pos.acc, seq: f.seq, sector: A.mySector, state: code === REPORT.FOUND ? state : undefined, ack: me.isCmd ? 'dowódca' : f.queued ? 'w kolejce' : 'czeka' });
  poke();
  changed();
  return f;
}
export async function setStatus(code) { A.myStatus = code; member(me.id).status = code; changed(); return report(code); }
export const setMySector = (no) => { A.mySector = no; changed(); };
/* pierwszy nieprzeszukany sektor mojego zespołu */
function myNextSector() { const l = [...A.sectors.values()].filter((s) => s.team && s.team === me.team).sort((a, b) => a.no - b.no); return (l.find((s) => s.status !== 2) || l[0] || { no: 0 }).no; }

/* ---------- SOS ---------- */
export async function sos(reason = 0) {
  const f = await sendWithAck({ type: T.SOS, lat: pos.lat ?? base()?.lat, lon: pos.lon ?? base()?.lon, reason }, { every: 30000 });
  A.mySos = { seq: f.seq, since: now(), acked: false, reason, sent: 1, nextAt: now() + 30000 };
  logEntry({ id: me.id, kind: 'sos', text: 'SOS wysłane', seq: f.seq, ack: 'czeka' });
  changed();
}
export async function cancelSos(target = me.id) {
  await tx({ type: T.SOS_END, target });
  if (target === me.id && A.mySos) { const p = pending.get(A.mySos.seq); if (p) { clearTimeout(p.timer); pending.delete(A.mySos.seq); } A.mySos = null; }
  const m = A.members.get(target); if (m) m.sos = null;
  logEntry({ id: me.id, kind: 'sos', text: `Koniec SOS ${label(target)}` });
  changed();
}
/* dowódca przyjmuje SOS / meldunek */
export async function ack(id, seqNo) {
  await tx({ type: T.ACK, ackId: id, ackSeq: seqNo });
  const e = A.log.find((x) => x.id === id && x.seq === seqNo); if (e) e.ack = 'przyjęte';
  const m = A.members.get(id); if (m && m.sos && m.sos.seq === seqNo) m.sos.acked = true;
  changed();
}

/* ---------- wiadomość dowódcy do wszystkich (bez potwierdzeń, do 12 znaków) ---------- */
export async function broadcast(text) {
  const f = await tx({ type: T.REPORT, lat: pos.lat ?? base()?.lat, lon: pos.lon ?? base()?.lon, code: REPORT.TEXT, ref: 0, text });
  logEntry({ id: me.id, kind: 'meldunek', code: REPORT.TEXT, text: `Do wszystkich: „${f.text ?? text}”`, seq: f.seq, ack: 'dowódca' });
  changed();
}

/* ---------- zespoły (dowolna liczba) ----------
 * Zespół: kryptonim, rodzaj (pieszy, pies, dron…), jednostka, telefon, ratownicy z radiem (numery w sieci) i osoby bez radia.
 * Do radiów idzie ramka ZESPÓŁ (nr, rodzaj, nawigator, numery, nazwa) — ratownik wie, w którym jest zespole.
 * Sektor przydziela się zespołowi (bajt „zespół” w ramce SEKTOR). Zespoły bez radia prowadzi dowódca ręcznie. */
export const teamList = () => [...A.teams.values()].sort((a, b) => a.no - b.no);
export const teamOf = (id) => { if (id === me.id && !me.isCmd) return me.team || null; const t = teamList().find((x) => (x.ids || []).includes(id)); return t ? t.no : null; };
export const teamName = (no) => (A.teams.get(no) || {}).name || (no ? 'Zespół ' + no : '—');
export const teamSectors = (no) => [...A.sectors.values()].filter((s) => s.team === no);
export const nextTeamNo = () => Math.max(0, ...A.teams.keys()) + 1;
export async function saveTeam(t, send = true) {
  const old = A.teams.get(t.no) || {};
  const nt = { status: REPORT.ST_READY, statusAt: now(), ids: [], extra: 0, ...old, ...t };
  if (nt.ids.length && !nt.ids.includes(nt.nav)) nt.nav = nt.ids[0];
  // ratownik może być tylko w jednym zespole
  for (const o of A.teams.values()) if (o.no !== nt.no && (o.ids || []).some((i) => nt.ids.includes(i))) { o.ids = o.ids.filter((i) => !nt.ids.includes(i)); if (send && A.action) await sendTeamFrame(o).catch(() => {}); }
  A.teams.set(nt.no, nt);
  changed();
  if (send && A.action && (nt.ids.length || (old.ids || []).length)) await sendTeamFrame(nt);
  // nowa osoba w zespole: sektor zespołu jeszcze raz — samo radio (bez telefonu) bierze obrys tylko z ramki SEKTOR po ramce ZESPÓŁ (7.12.2026)
  const added = (nt.ids || []).filter((i) => !(old.ids || []).includes(i));
  if (send && A.action && added.length) for (const sc of A.sectors.values()) if (sc.team === nt.no) await tx({ type: T.SECTOR, no: sc.no, team: sc.team, points: sc.points, cls: sc.cls || 0, cn: sc.cn || 0 }).catch(() => {});
}
export async function removeTeam(no) {
  const t = A.teams.get(no); if (!t) return;
  for (const s of A.sectors.values()) if (s.team === no) { s.team = 0; if (A.action) await tx({ type: T.SECTOR, no: s.no, team: 0, points: s.points, cls: s.cls || 0, cn: s.cn || 0 }).catch(() => {}); }
  const had = (t.ids || []).length;
  A.teams.delete(no); changed();
  if (had && A.action) await tx({ type: T.TEAM, no, kind: t.kind, nav: 0, ids: [], name: '' }).catch(() => {});
}
export function setTeamStatus(no, status) { const t = A.teams.get(no); if (t) { t.status = status; t.statusAt = now(); changed(); } }
async function sendTeamFrame(t) { await tx({ type: T.TEAM, no: t.no, kind: t.kind || 0, nav: t.nav || 0, ids: (t.ids || []).slice(0, 8), name: t.name || '' }); }
/* status zespołu z radiem = ostatni status któregoś z jego ratowników */
export function teamStatus(t) {
  if (!(t.ids || []).length) return { status: t.status ?? REPORT.ST_READY, at: t.statusAt || 0 };
  let best = { status: t.status ?? REPORT.ST_READY, at: t.statusAt || 0 };
  for (const e of A.log) if (e.kind === 'status' && t.ids.includes(e.id) && e.ts >= best.at) best = { status: e.code, at: e.ts };
  return best;
}
/* 21.12.2026: dane nawigatora wpisane przy dołączaniu — do zatwierdzenia i raportu (u dowódcy: A.pending / A.approved[id].nav) */
export const navInfo = () => store.get('navInfo', null);
export const setNavInfo = (v) => store.set('navInfo', v);
const navOf = (f) => (f.full ? { full: f.full, phone: f.phone || '', unit: f.unit || '', persons: f.persons || 1 } : null);
/* ratownik przedstawia się dowódcy: numer, zespół, kryptonim, znacznik urządzenia */
export async function hello() {
  if (me.isCmd || !A.action) return;
  const nav = amApproved() ? null : navInfo();   // 21.12.2026: dane nawigatora (imię i nazwisko, telefon, liczba osób) idą tylko do zatwierdzenia
  await tx({ type: T.HELLO, team: me.team || 0, flags: (pos.src === 'wio' ? 1 : 0) | (amApproved() ? 0 : 2), tag: me.tag, name: roster()[me.id] || me.name || '', ...(nav && nav.full ? { full: nav.full, phone: nav.phone, unit: nav.unit, persons: nav.persons } : {}) });
}
/* przedstawienie co 10 min; dopóki dowódca nie zatwierdzi — co minutę (zgłoszenie do akcji) */
let helloAt = 0;
setInterval(auto(() => {
  if (me.isCmd || !A.action || !A.action.joined) return;
  if (now() - helloAt > (amApproved() ? 10 * 60e3 : 60e3)) { helloAt = now(); hello().catch(() => {}); }
}), 15e3);

/* ---------- zgłoszenie i zatwierdzenie do akcji ----------
 * Ratownik po dołączeniu wysyła PRZEDSTAWIENIE z flagą „czekam” (bit 2). Dowódca widzi go na liście oczekujących i zatwierdza
 * (ramka ZATWIERDZENIE: numer, znacznik urządzenia, 4-cyfrowy kod) albo zatwierdza automatycznie. Niezatwierdzeni są na mapie
 * szarzy, ale ich ramki (pozycja, meldunki, SOS) są normalnie obsługiwane — SOS nigdy nie jest pomijany. */
export const amApproved = () => !!(A.myApproval && A.action && A.myApproval.action === A.action.id);
export const isApproved = (id) => id === 0 || A.approved.has(id);
export const autoApprove = () => store.get('autoApprove', false);
export const setAutoApprove = (v) => { store.set('autoApprove', !!v); if (v) for (const id of [...A.pending.keys()]) approve(id).catch(() => {}); changed(); };
export async function approve(id) {
  const p = A.pending.get(id), m = A.members.get(id) || {};
  const tag = (p && p.tag) || m.tag || 0, code = 1000 + Math.floor(Math.random() * 9000);
  A.approved.set(id, { tag, code, ts: now(), ...(p && p.nav ? { nav: p.nav } : {}) }); A.pending.delete(id);
  logEntry({ id, kind: 'zatwierdzenie', text: `Zatwierdzono ${label(id)} do akcji (kod ${code})` });
  changed();
  await tx({ type: T.APPROVE, target: id, tag, code, ok: true });
  setTimeout(() => sendName().catch(() => {}), 2500);   // nowy ratownik dostaje nazwę akcji
}
export async function revoke(id) {
  const a = A.approved.get(id); A.approved.delete(id); A.pending.delete(id);
  logEntry({ id, kind: 'zatwierdzenie', text: `Odebrano dostęp: ${label(id)}` });
  changed();
  await tx({ type: T.APPROVE, target: id, tag: (a && a.tag) || 0, code: 0, ok: false });
}
/** zmiana nazwy trwającej akcji (dowódca): nazwa jest w aplikacji, raporcie, archiwum i na ekranach sztabu */
export function renameAction(name) { if (!A.action) return; A.action.name = name; logEntry({ id: me.id, kind: 'akcja', text: `Nazwa akcji: „${name}”` }); changed(); if (me.isCmd) sendName(true).catch(() => {}); }
/* nazwa akcji do ratowników (radiem i internetem; radia z firmware 0.10.1 pokazują ją same) — przy zmianie, ogłoszeniu i zatwierdzeniu */
let nameAt = 0;
export async function sendName(force = false) {
  if (!me.isCmd || !A.action || !A.action.name || (!force && now() - nameAt < 60e3)) return;
  nameAt = now(); await tx({ type: T.NAME, action: A.action.id, name: A.action.name });
}
/** dowódca usuwa osobę z akcji: odebranie dostępu (ramka ZATWIERDZENIE „nie”), wypisanie z zespołu, zniknięcie z mapy i obsady.
 * Telefon ratownika dostaje „Dowódca odebrał Ci dostęp do akcji”; gdy znów się zgłosi — trafi do oczekujących. */
export async function removeMember(id) {
  if (!id) return;
  for (const t of [...A.teams.values()]) if ((t.ids || []).includes(id)) await saveTeam({ ...t, ids: t.ids.filter((x) => x !== id) }).catch(() => {});
  const a = A.approved.get(id); A.approved.delete(id); A.pending.delete(id);
  A.members.delete(id); A.alarms = A.alarms.filter((x) => x.id !== id);
  logEntry({ id, kind: 'zatwierdzenie', text: `Usunięto z akcji: ${label(id)}` });
  changed();
  await tx({ type: T.APPROVE, target: id, tag: (a && a.tag) || 0, code: 0, ok: false }).catch(() => {});
}
const reApproveAt = new Map();

/* ---------- apel ----------
 * Każdy odpowiada w swoim oknie: (numer mod 20) × 3 s + losowo do 2 s — przy wielu ratownikach odpowiedzi się nie zderzają. */
export const APEL_WAIT = 65000;
export const apelSlot = (id) => (id % 20) * 3000 + Math.floor(Math.random() * 2000);
export async function apel() {
  const no = ((A.apel && A.apel.no) || 0) % 255 + 1;
  A.apel = { no, at: now(), replies: new Set() };
  await tx({ type: T.APEL, apel: no });
  logEntry({ id: me.id, kind: 'apel', text: `Apel nr ${no}` });
  changed();
  setTimeout(() => {
    const miss = membersList().filter((m) => m.id !== 0 && !A.apel.replies.has(m.id)).map((m) => label(m.id));
    logEntry({ id: me.id, kind: 'apel', text: `Apel nr ${no}: ${A.apel.replies.size} odpowiedzi${miss.length ? ', brak: ' + miss.join(', ') : ''}` });
    if (miss.length) sar.emit('alert', `Apel: brak odpowiedzi od ${miss.join(', ')}`);
    changed();
  }, APEL_WAIT);
}

/* ---------- sektory (dowódca) ---------- */
/* Sektory można rysować przed startem akcji (planowanie): bez akcji nie ma punktu bazowego, od którego ramka SEKTOR liczy
   narożniki, więc sektor zostaje tylko w aplikacji (planned) i idzie radiem zaraz po rozpoczęciu akcji (startAction). */
export const hasAction = () => !!A.action;
/* numer w rodzaju: kolejny wolny (A-01, A-02…; Q-01…) */
export const nextClsNo = (cls, skip = 0) => Math.max(0, ...[...A.sectors.values()].filter((x) => x.cls === cls && x.no !== skip).map((x) => x.cn || 0)) + 1;
export async function sendSector(sec) {
  const prev = A.sectors.get(sec.no), prevTeam = (prev || {}).team || 0;
  sec = { ...sec };
  if (!prev && sec.cls == null) sec.cls = 1;   // nowy sektor bez wskazanego rodzaju = obszarowy (A)
  if (sec.cls && (!prev || prev.cls !== sec.cls) && !sec.cn) sec.cn = nextClsNo(sec.cls, sec.no);
  A.sectors.set(sec.no, { status: 0, pct: 0, ...prev, ...sec, ...(A.action ? {} : { planned: true }) });
  changed();
  if (!A.action) return;
  if ((sec.team || 0) && (sec.team || 0) !== prevTeam) sar.emit('assigned', A.sectors.get(sec.no));
  const s = A.sectors.get(sec.no);
  await tx({ type: T.SECTOR, no: s.no, team: s.team || 0, points: s.points, cls: s.cls || 0, cn: s.cn || 0 });
}
/* usunięcie sektora: ramka SEKTOR bez narożników i bez zespołu (odbiorcy kasują sektor; radio zwalnia przydział) */
export async function deleteSector(no) {
  if (!A.sectors.has(no)) return;
  A.sectors.delete(no); A.tasks.delete(no); changed();
  if (!A.action) return;
  await tx({ type: T.SECTOR, no, team: 0, points: [] });
}
export async function sectorStatus(no, status, pct = 0) {
  const s = A.sectors.get(no); if (s) { if (status === 6 && s.status !== 6) s.startAt = now(); s.status = status; s.pct = pct; }
  changed();
  if (!A.action) return;
  await tx({ type: T.SECTOR_STATUS, no, status, pct });
}

/* ---------- karty zadań (dowódca → zespół) i raport po powrocie (zespół → dowódca) ---------- */
const hm = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
/* godzina powrotu „HH:MM” → najbliższy taki moment (dziś albo jutro, jeśli minął ponad 6 h temu) */
export function dueTs(h, m) {
  if (h == null) return null;
  const d = new Date(); d.setHours(h, m || 0, 0, 0);
  if (d.getTime() < now() - 6 * 3600e3) d.setDate(d.getDate() + 1);
  return d.getTime();
}
/* zadanie: ponawianie (5.12.2026) — gdy nikt z zespołu nie potwierdzi, 3 razy co minutę ta sama treść z nowym numerem;
 * potwierdzenie dowolnego z wysłanych numerów (seqs) zamyka zadanie jako przyjęte */
const TASK_RETRY = 3, TASK_EVERY = 60e3;
const taskTimers = new Map();
const taskFrame = (t) => { const due = t.due ? new Date(t.due) : null; return { type: T.TASK, no: t.no, kind: t.kind || 0, prio: t.prio || 2, dueH: due ? due.getHours() : null, dueM: due ? due.getMinutes() : null, goal: t.goal || '' }; };
function taskRetry(no, n) {
  clearTimeout(taskTimers.get(no));
  taskTimers.set(no, setTimeout(auto(async () => {
    const t = A.tasks.get(no);
    if (!A.action || !t || (t.acks || []).length || follower()) return;
    if (n >= TASK_RETRY) { logEntry({ id: me.id, kind: 'zadanie', text: `Zadanie ${secNm(no)}: brak potwierdzenia po ${TASK_RETRY} ponowieniach` }); sar.emit('alert', `Zadanie ${secNm(no)}: zespół nie potwierdził`); changed(); return; }
    try { const f = await tx(taskFrame(t)); t.seq = f.seq; t.seqs = [...(t.seqs || []), f.seq]; logEntry({ id: me.id, kind: 'zadanie', text: `Zadanie ${secNm(no)}: ponowienie ${n + 1}/${TASK_RETRY} (brak potwierdzenia)` }); changed(); } catch { /* brak łącza — spróbujemy za minutę */ }
    taskRetry(no, n + 1);
  }), TASK_EVERY));
}
export async function sendTask(t) {
  const f = await tx(taskFrame(t));
  const old = A.tasks.get(t.no) || {};
  A.tasks.set(t.no, { ...old, ...t, seq: f.seq, seqs: [f.seq], sentAt: now(), acks: [], overdue: null });
  taskRetry(t.no, 0);
  A.alarms = A.alarms.filter((a) => !(a.kind === 'powrot' && a.id === t.no));
  logEntry({ id: me.id, kind: 'zadanie', text: `Zadanie dla sektora ${t.no}: ${TASK_KIND[t.kind] || ''}${t.goal ? ' – ' + f.goal : ''}${t.due ? ' · powrót ' + hm(t.due) : ''}` });
  changed();
}
export const saveTaskDraft = (t) => { A.tasks.set(t.no, { acks: [], ...A.tasks.get(t.no), ...t }); changed(); };
export const myTask = () => (A.mySector ? A.tasks.get(A.mySector) || null : null);
export const myClues = (no) => A.log.filter((e) => e.id === me.id && isClue(e.code) && (!no || e.sector === no));
export async function debrief({ pct, cond, text = '' }) {
  const no = A.mySector;
  if (!no) throw new Error('Brak przydzielonego sektora');
  const clues = myClues(no).length;
  const f = await sendWithAck({ type: T.DEBRIEF, no, pct, cond, clues, text });
  const t = A.tasks.get(no) || { no, acks: [] };
  t.debrief = { id: me.id, ts: now(), pct, cond, clues, text: f.text, seq: f.seq };
  A.tasks.set(no, t);
  logEntry({ id: me.id, kind: 'raport', text: `Raport z sektora ${no}: ${pct}% · warunki ${(DEBRIEF_COND[cond] || '').toLowerCase()} · znalezisk ${clues}`, seq: f.seq, ack: 'czeka' });
  changed();
}
export const setClueMeta = (key, v) => { A.clueMeta[key] = { ...(A.clueMeta[key] || {}), ...v }; changed(); };
export const clues = () => A.log.filter((e) => !e.deleted && (isClue(e.code) || e.code === REPORT.FOUND));
/** dowódca usuwa trop (pomyłka, zdublowany, wykluczony bez wartości): wpis zostaje w dzienniku jako usunięty — ślad decyzji w raporcie */
export function removeClue(key) {
  const e = A.log.find((x) => x.id + ':' + x.seq === key); if (!e || e.deleted) return false;
  e.deleted = now(); delete A.clueMeta[key];
  logEntry({ id: me.id, kind: 'trop', text: `Usunięto trop: ${e.text || REPORT_LABEL[e.code] || ''} (${label(e.id)}, ${hm(e.ts)})` });
  changed(); return true;
}

/* ---------- kontrola czasu (dowódca): brak kontaktu z ratownikiem i spóźniony powrót zespołu ---------- */
export const watchMin = () => store.get('watchMin', 10);
/* ---------- reguły akcji i alarmów (Ustawienia dowódcy → Reguły akcji i alarmy) ---------- */
export const RULES_DEF = { lateMin: 3, lowBat: 15, batAlarm: true, geoOn: false, geoTol: 30, geoN: 3, covDone: 90, autoApelMin: 0, stillOn: true, stillMin: 5, hazOn: true, hazSlope: 30, hazM: 80, workOn: true, workPct: 20 };
export const rules = () => ({ ...RULES_DEF, ...store.get('rules', {}) });
export const setRules = (patch, quiet = false) => { store.set('rules', { ...store.get('rules', {}), ...patch }); if (!quiet) changed(); };
/* odległość punktu od wielokąta w metrach (0 = w środku) */
function outsideM(p, poly) {
  const k = Math.cos(p.lat * Math.PI / 180) * 111320, X = (q) => (q.lon - p.lon) * k, Y = (q) => (q.lat - p.lat) * 111320;
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = X(poly[i]), ay = Y(poly[i]), bx = X(poly[j]), by = Y(poly[j]);
    if ((ay > 0) !== (by > 0) && 0 < ((bx - ax) * (0 - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, (-ax * dx - ay * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return inside ? 0 : best;
}
export const setWatchMin = (v) => { store.set('watchMin', v); changed(); };
const alarmOf = (kind, id) => A.alarms.find((a) => a.kind === kind && a.id === id);
/** demo: czyści cały stan akcji w tym urządzeniu (nic nie wysyła) */
export function resetLocal() {
  A.action = null; A.offered = null; A.log = []; A.gaps = []; A.sectors.clear(); A.members.clear(); A.tasks.clear(); A.teams.clear(); A.points.clear();
  A.approved.clear(); A.pending.clear(); A.alarms = []; A.myApproval = null; A.mySos = null; A.mySector = 0; A.clueMeta = {}; me.team = 0;
  changed();
}
export function raiseAlarm(kind, id, text, extra = {}) { if (alarmOf(kind, id)) return; raise(kind, id, text, extra); changed(); }
export function clearAlarm(kind, id, text) { if (!alarmOf(kind, id)) return; clear(kind, id, text); changed(); }
export function addLog(e) { logEntry(e); changed(); }
function raise(kind, id, text, extra = {}) {
  if (alarmOf(kind, id)) return;
  A.alarms.push({ kind, id, at: now(), acked: false, text, ...extra });
  logEntry({ id: kind === 'kontakt' ? id : 0, kind: 'alarm', text });
  sar.emit('alarm', { kind, id });
}
function clear(kind, id, text) {
  if (!alarmOf(kind, id)) return;
  A.alarms = A.alarms.filter((a) => !(a.kind === kind && a.id === id));
  if (text) logEntry({ id: kind === 'kontakt' ? id : 0, kind: 'alarm', text });
}
export function ackAlarm(kind, id) { const a = alarmOf(kind, id); if (a) { a.acked = true; a.ackedAt = now(); changed(); } }
export const activeAlarms = () => A.alarms.filter((a) => !a.acked);
function watchTick() {
  if (!me.isCmd || !A.action) return;
  const thr = watchMin() * 60e3, t = now();
  let ch = false;
  for (const m of A.members.values()) {
    if (!m.id || !m.heard || m.status === REPORT.ST_DONE) { if (m.id && alarmOf('kontakt', m.id)) { clear('kontakt', m.id); ch = true; } continue; }
    const s = t - m.heard, a = alarmOf('kontakt', m.id);
    if (s > thr && !a) { raise('kontakt', m.id, `Brak kontaktu: ${label(m.id)} od ${Math.max(1, Math.round(s / 60e3))} min`, { since: m.heard }); ch = true; }
    else if (s <= thr && a) { clear('kontakt', m.id, `${label(m.id)} znów w kontakcie (cisza ${Math.max(1, Math.round((m.heard - a.since) / 60e3))} min)`); ch = true; }
    else if (a && a.acked && t - a.ackedAt > thr) { a.acked = false; a.at = t; sar.emit('alarm', { kind: 'kontakt', id: m.id }); ch = true; } // przypomnienie po kolejnym progu ciszy
  }
  const R = rules();
  for (const m of A.members.values()) {   // bateria i wyjście poza sektor
    if (!m.id) continue;
    const lo = Math.min(m.bat || 101, m.pbat ?? 101), ab = alarmOf('bat', m.id);
    if (R.batAlarm && lo < R.lowBat && m.heard && t - m.heard < thr && !ab) { raise('bat', m.id, `Słaba bateria: ${label(m.id)} ${lo}%`); ch = true; }
    else if (ab && (lo >= R.lowBat + 5 || !R.batAlarm)) { clear('bat', m.id); ch = true; }
    const ag = alarmOf('geo', m.id);
    if (!R.geoOn || m.lat == null || m.status === REPORT.ST_DONE || m.status === REPORT.ST_BREAK) { if (ag) { clear('geo', m.id); ch = true; } m._out = 0; continue; }
    const tm = teamList().find((x) => (x.ids || []).includes(m.id)), secs = tm ? [...A.sectors.values()].filter((x) => x.team === tm.no && x.points && x.points.length >= 3) : [];
    if (!secs.length) { if (ag) { clear('geo', m.id); ch = true; } continue; }
    if (m._geoAt === m.heard) continue;   // liczymy kolejne NOWE pozycje
    m._geoAt = m.heard;
    const d = Math.min(...secs.map((x) => outsideM(m, x.points)));
    if (d > R.geoTol) { m._out = (m._out || 0) + 1; if (m._out >= R.geoN && !ag) { raise('geo', m.id, `Poza sektorem: ${label(m.id)} · ${Math.round(d)} m od granicy`); ch = true; } }
    else { m._out = 0; if (ag) { clear('geo', m.id, `${label(m.id)} wrócił do sektora`); ch = true; } }
  }
  for (const m of A.members.values()) {   // bezruch w trakcie przeszukania: pozycje dochodzą, ale ratownik stoi w miejscu
    if (!m.id) continue;
    const ast = alarmOf('bezruch', m.id), tm = teamList().find((x) => (x.ids || []).includes(m.id));
    const searching = m.status === REPORT.ST_SEARCHING || (!m.status && tm && teamStatus(tm).status === REPORT.ST_SEARCHING);
    if (!R.stillOn || !searching || m.sos || m.lat == null || !m.posAt || t - m.heard > thr) { m._anc = null; if (ast) { clear('bezruch', m.id); ch = true; } continue; }
    const tol = Math.max(25, (m.acc || 0) * 1.5);
    if (!m._anc) { m._anc = { lat: m.lat, lon: m.lon, at: m.posAt }; continue; }
    const d = Math.hypot((m.lat - m._anc.lat) * 111320, (m.lon - m._anc.lon) * 111320 * Math.cos(m.lat * Math.PI / 180));
    if (d > tol) { m._anc = { lat: m.lat, lon: m.lon, at: m.posAt }; if (ast) { clear('bezruch', m.id, `${label(m.id)} znów w ruchu`); ch = true; } continue; }
    const still = m.posAt - m._anc.at;   // ile czasu kolejne pozycje stoją w miejscu (liczone z pozycji, które naprawdę doszły)
    if (still >= R.stillMin * 60e3 && !ast) { raise('bezruch', m.id, `Bez ruchu: ${label(m.id)} od ${Math.round(still / 60e3)} min (status „Szuka”)`, { since: m._anc.at }); ch = true; }
  }
  if (R.autoApelMin > 0 && !follower() && t - Math.max((A.apel && A.apel.at) || 0, A.action.startedAt || 0) > R.autoApelMin * 60e3) apel().catch(() => {});   // automatyczna kontrola „czy wszystko OK?”
  for (const k of A.tasks.values()) {
    if (!k.due || k.debrief || !k.sentAt) continue;
    if (t > k.due && !alarmOf('powrot', k.no)) { k.overdue = { at: t }; raise('powrot', k.no, `Sektor ${k.no}: minął czas powrotu ${hm(k.due)}, brak raportu`); ch = true; }
  }
  if (ch) changed();
}
setInterval(auto(watchTick), 5000);

/* ---------- czuwak (ratownik): brak ruchu i brak obsługi telefonu w trakcie przeszukania ---------- */
export const czuwak = { get on() { return store.get('czuwakOn', true); }, set on(v) { store.set('czuwakOn', !!v); }, get min() { return store.get('czuwakMin', 20); }, set min(v) { store.set('czuwakMin', v); }, asked: 0 };
let anchor = null, lastPoke = now();
export function poke() { lastPoke = now(); if (pos.lat != null) anchor = { lat: pos.lat, lon: pos.lon, at: now() }; }
function czuwakTick() {
  if (me.isCmd || !A.action || !A.action.joined || A.mySos || !czuwak.on || czuwak.asked) return;
  if (A.myStatus !== REPORT.ST_SEARCHING || pos.lat == null) return;
  if (!anchor) { anchor = { lat: pos.lat, lon: pos.lon, at: now() }; return; }
  const dy = (pos.lat - anchor.lat) * 111320, dx = (pos.lon - anchor.lon) * 111320 * Math.cos(pos.lat * Math.PI / 180);
  if (Math.hypot(dx, dy) > Math.max(25, (pos.acc || 0) * 1.5)) { anchor = { lat: pos.lat, lon: pos.lon, at: now() }; return; }
  const lim = czuwak.min * 60e3;
  if (now() - anchor.at > lim && now() - lastPoke > lim) { czuwak.asked = now(); sar.emit('czuwak'); }
}
export function czuwakOk() { czuwak.asked = 0; poke(); }
setInterval(auto(czuwakTick), 10000);

/* ---------- dron: dowódca przekazuje pozycję BSP zespołom ---------- */
export async function sendDrone(d) {
  if (!A.action) return;
  await tx({ type: T.DRONE, no: d.no, lat: d.lat, lon: d.lon, h: d.h, spd: d.spd });
}

/* ---------- odbiór ---------- */
const seen = new Set();
export const onText = auto(onTextIn);
function onTextIn(fromName, text, meta = {}) {
  if (!isSarText(text)) return false;
  let f;
  try {
    // AKCJA nie potrzebuje bazy — pozostałe ramki dekodujemy względem bazy znanej akcji
    f = fromText(text, base());
  } catch (e) { dlog('rxerr', { via: meta.via, from: fromName, raw: text, err: e.message }); return false; }
  // 17.12.2026: AKCJA / ZATWIERDZENIE od dowódcy z radia — tylko z ważnym podpisem dowództwa (z internetu ufamy serwerowi z kontami)
  if (sigOn() && !me.isCmd && f.id === 0 && SIGNED.has(f.type) && meta.via !== 'net' && !meta.sigOk) {
    let bytes; try { bytes = unb64u(text.slice(PREFIX.length)); } catch { return false; }
    verifyFrame(bytes).then((ok) => {
      if (ok) onText(fromName, text, { ...meta, sigOk: true });
      else dlog('rxsig', { via: meta.via || 'radio', raw: text, ty: TN[f.type], why: 'brak lub zły podpis dowództwa' });
    }).catch(() => {});
    return true;
  }
  dlog('rx', { via: meta.via || 'radio', from: fromName, snr: meta.snr, hops: meta.hops, raw: text, dup: seen.has(f.id + ':' + f.seq) ? 1 : 0, own: f.id === me.id ? 1 : 0, ...(f.type === T.POS ? { ty: 'POS', id: f.id, seq: f.seq, lat: f.lat != null ? +f.lat.toFixed(5) : null, lon: f.lon != null ? +f.lon.toFixed(5) : null, bat: f.bat, fl: f.flags } : fd(f)) });
  if (f.type === T.HELLO && f.id === me.id && !me.isCmd && f.tag !== me.tag && store.get('fixedId', false)) { // numer z konta jest stały — tylko ostrzeżenie
    sar.emit('alert', `Uwaga: inne urządzenie używa Twojego numeru ${me.id} — zgłoś dowódcy`);
    return true;
  }
  if (f.type === T.HELLO && f.id === me.id && !me.isCmd && f.tag !== me.tag) { // ktoś inny ma mój numer — losuję nowy
    const old = me.id; let n; do { n = randId(); } while (A.members.has(n)); me.id = n;
    sar.emit('alert', `Numer ${old} był zajęty — Twój nowy numer: ${n}`); sar.emit('idChanged', n);
    setTimeout(auto(() => hello().catch(() => {})), 1000 + Math.random() * 3000);
    return true;
  }
  if (f.id === me.id && f.type !== T.ACTION) return true; // własna ramka (echo)
  if (f.type === T.PONG && me.isCmd && meta.via !== 'net' && f.nonce === 0xffff) { PINGR.on.set(f.id, { at: now(), snrDown: meta.snr ?? null, hops: meta.hops ?? null, bat: f.bat }); if (A.action) member(f.id).heard = now(); sar.emit('alert', `Radio ${f.id} (${label(f.id)}) włączone`); changed(); return true; }
  if (f.type === T.PONG && me.isCmd && meta.via !== 'net' && PINGR.nonce === f.nonce && !PINGR.res.has(f.id)) { PINGR.res.set(f.id, { at: now(), rtt: now() - PINGR.at, snrUp: f.snr, snrDown: meta.snr ?? null, hops: meta.hops ?? null, bat: f.bat }); changed(); }   // ping bez akcji
  const key = f.id + ':' + f.seq;
  if (seen.has(key)) { inboxVia(key, meta.via); const d = A.action && A.members.get(f.id); if (d) d[meta.via === 'net' ? 'rxNet' : 'rxRadio'] = now(); return true; }   // ta sama ramka drugą drogą: ta droga też żyje
  seen.add(key); if (seen.size > 3000) seen.clear();
  if (meta.via === 'net' && !me.isCmd) sar.emit('netFrame', f);   // 0.12.0: ramka doszła internetem — aplikacja przekaże ją radiu przez Bluetooth
  if (f.type === T.NAME && !A.action && A.offered && f.id === 0 && f.name && f.action === A.offered.id) { A.offered.name = f.name; changed(); return true; }
  if (f.type === T.ACTION) { if (A.action && f.id === 0 && !me.isCmd && !(f.flags & ACTION_FLAG.END)) followPreset(!!(f.flags & ACTION_FLAG.SF9));
    if (A.action && f.id === 0 && !me.isCmd) { const c = member(0); c.heard = now(); if (meta.via === 'net') c.rxNet = now(); else { c.rxRadio = now(); c.snr = meta.snr ?? c.snr; c.hops = meta.hops ?? c.hops; } } return onAction(f, meta), true; }   // puls dowódcy = kontakt z wozem
  if (!A.action) return true;
  const m = member(f.id);
  // przerwa w łączności (do mapy „gdzie brakowało radia”): ostatnia pozycja przed ciszą i pierwsza po niej
  if (m.heard && now() - m.heard >= GAP_MS && m.lat != null && f.id !== me.id) { A.gaps.push({ id: f.id, from: m.heard, to: now(), lat: m.lat, lon: m.lon }); if (A.gaps.length > 500) A.gaps.splice(0, A.gaps.length - 500); }
  m.heard = now(); m.hops = meta.via === 'net' ? m.hops : meta.hops ?? m.hops; m.snr = meta.via === 'net' ? m.snr : meta.snr ?? m.snr;
  if (meta.via === 'net') m.rxNet = now(); else m.rxRadio = now();   // którą drogą ostatnio słyszany (ramka idzie obiema — liczy się pierwsza)
  const ib = (o) => { if (!me.isCmd) inboxAdd({ key, via: meta.via === 'net' ? 'net' : 'radio', from: f.id, seq: f.seq, ...o }); };
  switch (f.type) {
    case T.POS:
      Object.assign(m, { lat: f.lat, lon: f.lon, alt: f.alt, acc: f.acc, bat: f.bat, charging: f.charging, flags: f.flags, sector: f.sector, pbat: f.pbat, batRadio: f.batRadio, ...(f.sig ? { sig: f.sig, sigAt: now() } : {}), gpsSrc: f.flags & POS_FLAG.RADIO_GPS ? 'radio' : 'tel', posVia: meta.via === 'net' ? 'net' : 'radio', posAt: now() });
      pushTrack(m, f.lat, f.lon);
      break;
    case T.REPORT:
      if (isStatus(f.code)) m.status = f.code;
      if (f.lat != null) { m.lat = m.lat ?? f.lat; m.lon = m.lon ?? f.lon; }
      logEntry({ ...(meta.t && now() - meta.t > 60000 ? { ts: meta.t, late: now() } : {}), id: f.id, kind: isStatus(f.code) ? 'status' : 'meldunek', code: f.code, text: (REPORT_LABEL[f.code] || 'Meldunek') + (f.code === REPORT.GOING && f.ref ? ` → ${label(f.ref)}` : '') + (f.text ? ` „${f.text}”` : ''), note: f.text || '', lat: f.lat, lon: f.lon, seq: f.seq, sector: f.code === REPORT.GOING ? 0 : f.code === REPORT.FOUND ? f.ref & 63 : f.ref, state: f.code === REPORT.FOUND ? f.ref >> 6 : undefined, ack: me.isCmd ? 'przyjęte' : undefined });
      if (me.isCmd && isClue(f.code)) sar.emit('alert', `${label(f.id)}: ${REPORT_LABEL[f.code]}${f.text ? ' „' + f.text + '”' : ''}`);
      if (me.isCmd) tx({ type: T.ACK, ackId: f.id, ackSeq: f.seq }).catch(() => {}); // dowódca potwierdza meldunki od razu
      if (f.code === REPORT.TEXT && f.id === 0) { sar.emit('alert', `Dowódca: ${f.text}`); const call = /odezwij\s*$/i.test(f.text || ''); ib({ kind: 'cmd', title: call ? `Wywołanie: „${f.text}”` : `„${f.text}”`, text: call ? '' : 'do wszystkich', need: true, ack: true }); }
      if (f.id !== 0 && (f.code === REPORT.FOUND || f.code === REPORT.NEED_HELP || f.code === REPORT.GOING)) ib({ kind: 'alarm', title: `${REPORT_LABEL[f.code]} — ${label(f.id)}${f.code === REPORT.GOING && f.ref ? ` → ${label(f.ref)}` : ''}`, text: f.text || '', need: f.code !== REPORT.GOING, member: f.id });
      if (f.code === REPORT.FOUND || f.code === REPORT.NEED_HELP) sar.emit('alert', `${label(f.id)}: ${REPORT_LABEL[f.code]}`);
      break;
    case T.ACK:
      if (f.ackId === me.id && me.isCmd) for (const t of A.tasks.values()) if ((t.seq === f.ackSeq || (t.seqs || []).includes(f.ackSeq)) && !t.acks.includes(f.id)) { t.acks.push(f.id); clearTimeout(taskTimers.get(t.no)); }
      if (f.ackId === me.id) {
        const p = pending.get(f.ackSeq);
        if (me.isCmd && f.ackId === me.id) { const e = A.log.find((x) => x.id === me.id && x.seq === f.ackSeq); if (e && !(e.acks || []).includes(f.id)) { e.acks = [...(e.acks || []), f.id]; changed(); } }   // „Przyjąłem” ratowników przy wiadomościach dowódcy
      if (A.mySos && A.mySos.seq === f.ackSeq) { A.mySos.acked = true; logEntry({ id: f.id, kind: 'sos', text: 'Dowódca przyjął SOS' }); sar.emit('alert', 'Dowódca przyjął SOS – pomoc w drodze'); }
        else if (p) { clearTimeout(p.timer); pending.delete(f.ackSeq); }
        markLog(f.ackSeq, 'dowódca');
      }
      break;
    case T.APEL:
      ib({ kind: 'cmd', title: 'Apel — odpowiedziano automatycznie', text: 'pozycja i bateria wysłane' });
      if (!me.isCmd) setTimeout(() => tx({ type: T.APEL_REPLY, apel: f.apel, lat: pos.lat ?? base().lat, lon: pos.lon ?? base().lon, bat: pos.bat ?? 0 }).catch(() => {}), apelSlot(me.id));
      break;
    case T.APEL_REPLY:
      if (A.apel && A.apel.no === f.apel) A.apel.replies.add(f.id);
      Object.assign(m, { lat: f.lat, lon: f.lon, bat: f.bat });
      break;
    case T.SOS:
      m.sos = { seq: f.seq, since: m.sos?.since || now(), acked: false, reason: f.reason };
      Object.assign(m, { lat: f.lat, lon: f.lon });
      logEntry({ id: f.id, kind: 'sos', text: 'SOS', lat: f.lat, lon: f.lon, seq: f.seq, ack: 'czeka' });
      ib({ kind: 'alarm', title: `SOS — ${label(f.id)}`, text: SOS_REASON[f.reason] ? SOS_REASON[f.reason].toLowerCase() : '', need: true, member: f.id });
      sar.emit('sos', m);
      break;
    case T.SOS_END: {
      const t = A.members.get(f.target); if (t) t.sos = null;
      if (f.target === me.id && A.mySos) A.mySos = null;
      if (f.target !== me.id) ib({ kind: 'alarm', title: `Koniec SOS — ${label(f.target)}`, text: '' });
      logEntry({ id: f.id, kind: 'sos', text: `Koniec SOS ${label(f.target)}` });
      break;
    }
    case T.SECTOR: {
      if (!(f.points || []).length && !f.team) {   // sektor usunięty przez dowódcę
        A.sectors.delete(f.no); A.tasks.delete(f.no);
        if (!me.isCmd && A.mySector === f.no) { A.mySector = myNextSector(); sar.emit('alert', `Sektor ${f.no} usunięty`); ib({ kind: 'task', title: `Sektor ${secNm(f.no)} usunięty`, text: 'przez dowódcę' }); }
        break;
      }
      const prev = A.sectors.get(f.no);
      A.sectors.set(f.no, { ...(prev || { status: 0, pct: 0 }), no: f.no, team: f.team, points: f.points, ...(f.cls ? { cls: f.cls, cn: f.cn } : {}) });
      if (!me.isCmd && f.team && f.team === me.team) { if (A.mySector !== f.no || !prev || prev.team !== f.team) { sar.emit('alert', `Przydział: sektor ${f.no}`); ib({ kind: 'task', title: `Przydział: sektor ${secNm(f.no)}`, text: `zespół ${(A.teams.get(f.team) || {}).name || f.team}`, need: true, sector: f.no }); } A.mySector = f.no; }
      else if (!me.isCmd && A.mySector === f.no && f.team !== me.team) A.mySector = myNextSector();
      break;
    }
    case T.TEAM: {
      const t = { ...(A.teams.get(f.no) || {}), no: f.no, kind: f.kind, nav: f.nav, ids: f.ids, name: f.name };
      if (!f.ids.length && !f.name) A.teams.delete(f.no); else A.teams.set(f.no, t);
      if (!me.isCmd) {
        if (f.ids.includes(me.id) && me.team !== f.no) { me.team = f.no; A.mySector = myNextSector(); sar.emit('alert', `Twój zespół: ${f.name || f.no}${f.nav === me.id ? ' (nawigator)' : ''}`); ib({ kind: 'sys', title: `Twój zespół: ${f.name || f.no}`, text: f.nav === me.id ? 'jesteś nawigatorem' : '' }); }
        else if (!f.ids.includes(me.id) && me.team === f.no) { me.team = 0; A.mySector = 0; sar.emit('alert', 'Dowódca wypisał Cię z zespołu'); ib({ kind: 'sys', title: 'Dowódca wypisał Cię z zespołu' }); }
      }
      break;
    }
    case T.PRESET: if (f.id === 0) followPreset(f.preset, f.delay); break;
    case T.GRANT: if (f.id === 0 && !me.isCmd && f.target === me.id) { const was = A.myPerms; A.myPerms = f.perms; if (was !== f.perms) { inboxAdd({ key: 'grant' + now(), kind: 'cmd', title: f.perms ? (was ? 'Dowódca zmienił Twoje uprawnienia zastępcy' : 'Jesteś zastępcą dowódcy') : 'Dowódca odebrał Ci rolę zastępcy', via: meta.via === 'net' ? 'net' : 'radio', read: false }); sar.emit('alert', f.perms ? 'Uprawnienia zastępcy' : 'Koniec roli zastępcy'); } } break;
    case T.CMDREQ: if (me.isCmd && f.id !== me.id && !follower()) { tx({ type: T.ACK, ackId: f.id, ackSeq: f.seq }).catch(() => {}); execOp(f.id, f).catch((e) => logEntry({ id: f.id, kind: 'akcja', text: 'Polecenie zastępcy nie wykonane: ' + e.message })); } break;
    case T.NAME: if (f.id === 0 && !me.isCmd && f.name && A.action && f.action === A.action.id && f.name !== A.action.name) { const old = A.action.name; A.action.name = f.name; inboxAdd({ key: 'name' + f.seq, kind: 'sys', title: `Nazwa akcji: „${f.name}”`, text: old ? `wcześniej „${old}”` : '', via: meta.via === 'net' ? 'net' : 'radio', read: true }); } break;
    case T.PING: break;   // odpowiada samo radio ratownika (firmware 0.8.0), aplikacja nie
    case T.PONG: if (me.isCmd && meta.via !== 'net') onPong(f, meta); break;
    case T.HELLO: {
      const r = roster();
      if (f.name && r[f.id] !== f.name) { r[f.id] = f.name; store.set('roster', r); }
      m.tag = f.tag; m.helloTeam = f.team;
      if (!me.isCmd) m.wantsIn = f.flags & 2 && !m.okAt ? now() : 0;   // zastępca widzi, kto czeka na zatwierdzenie (HELLO z flagą „niezatwierdzony”)
      if (me.isCmd) {
        const ap = A.approved.get(f.id);
        if (ap && ap.tag && f.tag && ap.tag !== f.tag) { A.approved.delete(f.id); }            // inne urządzenie z tym numerem — od nowa
        if (A.approved.has(f.id)) {
          if ((f.flags & 2) && now() - (reApproveAt.get(f.id) || 0) > 30e3) { reApproveAt.set(f.id, now()); const a = A.approved.get(f.id); tx({ type: T.APPROVE, target: f.id, tag: a.tag || f.tag, code: a.code, ok: true }).catch(() => {}); }
        } else if (autoApprove() && !follower()) { A.pending.set(f.id, { tag: f.tag, name: f.name, ts: now(), nav: navOf(f) }); approve(f.id).catch(() => {}); }
        else { const old = A.pending.get(f.id), isNew = !old; A.pending.set(f.id, { tag: f.tag, name: f.name, ts: old ? old.ts : now(), nav: navOf(f) || (old && old.nav) || null }); if (isNew) sar.emit('pending', f.id); }
        const t = teamOf(f.id);
        if (f.team && t && t !== f.team) { const tt = A.teams.get(t); if (tt) sendTeamFrame(tt).catch(() => {}); } // radio ma stary skład — przypomnij
      }
      break;
    }
    case T.APPROVE: {
      if (!me.isCmd && f.ok && f.target !== me.id) { const t = member(f.target); t.okAt = now(); }
      if (me.isCmd || f.target !== me.id || (f.tag && f.tag !== me.tag)) break;
      if (f.ok) {
        const was = amApproved();
        A.myApproval = { code: f.code, ts: now(), action: A.action.id };
        if (!was) { logEntry({ id: f.id, kind: 'zatwierdzenie', text: `Dowódca zatwierdził Cię do akcji · kod ${f.code}` }); sar.emit('alert', `Zatwierdzony do akcji · kod ${f.code}`); ib({ kind: 'sys', title: 'Zatwierdzony w akcji', text: `kod ${f.code}` }); }
      } else if (amApproved()) { A.myApproval = null; logEntry({ id: f.id, kind: 'zatwierdzenie', text: 'Dowódca odebrał dostęp do akcji' }); sar.emit('alert', 'Dowódca odebrał Ci dostęp do akcji'); }
      break;
    }
    case T.SECTOR_STATUS: { const s = A.sectors.get(f.no) || { no: f.no, points: [] }; const ch = s.status !== f.status; s.status = f.status; s.pct = f.pct; A.sectors.set(f.no, s); if (ch && f.no === A.mySector) ib({ kind: 'task', title: `${secNm(f.no)} → ${(SECTOR_STATUS[f.status] || '').toLowerCase()}`, text: 'status sektora zmieniony przez dowódcę', sector: f.no }); break; }
    case T.POINT:
      if (f.kind === POINT_DEL) A.points.delete(f.no);
      else { const isNew = !A.points.has(f.no); A.points.set(f.no, { no: f.no, kind: f.kind, lat: f.lat, lon: f.lon, radius: f.radius, name: f.name }); if (isNew && !me.isCmd) { sar.emit('alert', `Nowy punkt: ${f.name || POINT_KIND[f.kind]}`); ib({ kind: 'cmd', title: `Nowy punkt: ${f.name || POINT_KIND[f.kind]}`, text: POINT_KIND[f.kind] || '', point: f.no }); } }
      break;
    case T.DRONE: A.drones.set(f.no, { no: f.no, lat: f.lat, lon: f.lon, h: f.h, spd: f.spd, at: now() }); break;
    case T.TASK: {
      const old = A.tasks.get(f.no) || {};
      const rep = !me.isCmd && old.seq != null && old.kind === f.kind && old.goal === f.goal && old.due === dueTs(f.dueH, f.dueM);   // ponowienie tego samego zadania przez dowódcę
      if (rep) { old.seq = f.seq; const sec0 = A.sectors.get(f.no); if (A.mySector === f.no || (sec0 && sec0.team && sec0.team === me.team)) tx({ type: T.ACK, ackId: f.id, ackSeq: f.seq }).catch(() => {}); break; }
      const t = { ...old, no: f.no, kind: f.kind, prio: f.prio, goal: f.goal, due: dueTs(f.dueH, f.dueM), seq: f.seq, sentAt: now(), acks: [], debrief: null };
      A.tasks.set(f.no, t);
      const sec = A.sectors.get(f.no), mine = A.mySector === f.no || (sec && sec.team && sec.team === me.team);
      if (mine && !me.isCmd) {
        tx({ type: T.ACK, ackId: f.id, ackSeq: f.seq }).catch(() => {});
        logEntry({ id: f.id, kind: 'zadanie', text: `Zadanie ${f.no}: ${TASK_KIND[f.kind] || ''}${f.goal ? ' – ' + f.goal : ''}${t.due ? ' · powrót ' + hm(t.due) : ''}` });
        sar.emit('alert', `Zadanie: sektor ${f.no}${t.due ? ', powrót ' + hm(t.due) : ''}`);
        ib({ kind: 'task', title: `Zadanie: ${secNm(f.no)} · ${TASK_KIND[f.kind] || ''}`, text: [f.goal ? 'cel: ' + f.goal : '', PRIO_N[f.prio] ? 'priorytet ' + PRIO_N[f.prio] : '', t.due ? 'powrót do ' + hm(t.due) : ''].filter(Boolean).join(' · '), need: true, sector: f.no });
      }
      break;
    }
    case T.DEBRIEF: {
      const t = A.tasks.get(f.no) || { no: f.no, kind: 0, prio: 2, goal: '', acks: [] };
      t.debrief = { id: f.id, ts: now(), pct: f.pct, cond: f.cond, clues: f.clues, text: f.text, seq: f.seq };
      t.overdue = null; A.alarms = A.alarms.filter((a) => !(a.kind === 'powrot' && a.id === f.no));
      A.tasks.set(f.no, t);
      logEntry({ id: f.id, kind: 'raport', text: `Raport z sektora ${f.no}: ${f.pct}% · warunki ${(DEBRIEF_COND[f.cond] || '').toLowerCase()} · znalezisk ${f.clues}${f.text ? ' · „' + f.text + '”' : ''}`, seq: f.seq, ack: me.isCmd ? 'przyjęte' : undefined });
      if (me.isCmd) {
        tx({ type: T.ACK, ackId: f.id, ackSeq: f.seq }).catch(() => {});
        const st = f.pct >= 90 && f.cond === 0 ? 2 : 1, s = A.sectors.get(f.no);
        if (s && s.status !== 5) sectorStatus(f.no, st, f.pct).catch(() => {});
        sar.emit('debrief', { no: f.no, id: f.id, seq: f.seq, pct: f.pct, cond: f.cond, clues: f.clues, text: f.text });
        sar.emit('alert', `${label(f.id)}: raport z sektora ${f.no} (${f.pct}%)`);
      }
      break;
    }
  }
  changed();
  return true;
}
/* koniec akcji u ratownika (6.12.2026): wszystko z tej akcji znika z telefonu (sektory, zespoły, zadania, meldunki, wiadomości),
 * ratownik jest wylogowany z akcji, radio dostaje sar_act:0 i samo się czyści. Zostaje jeden wpis „Dowódca zakończył akcję”. */
function closeAction(why, via) {
  const name = A.action ? A.action.name : '';
  A.log = []; A.gaps = []; A.sectors.clear(); A.teams.clear(); A.tasks.clear(); A.members.clear(); A.drones.clear(); A.points.clear();
  A.alarms = []; A.mySector = 0; me.team = 0; A.myApproval = null; A.mySos = null; A.clueMeta = {}; A.myPerms = 0;
  for (const p of pending.values()) clearTimeout(p.timer); pending.clear();
  if (A.preset) { A.preset = 0; store.set('preset', 0); }
  store.set('leftAct', null);
  A.inbox = []; inboxAdd({ key: 'end' + now(), kind: 'cmd', title: why, text: name ? `„${name}”` : '', via, read: false });
  A.action = null;
  sar.emit('alert', why); sar.emit('actionClosed');
}
function onAction(f, meta = {}) {
  const via = meta.via === 'net' ? 'net' : 'radio';
  if (f.flags & ACTION_FLAG.END) {
    if (A.action && A.action.id === f.action && !me.isCmd) closeAction('Dowódca zakończył akcję', via);
    if (A.offered && A.offered.id === f.action) A.offered = null;
    const back = store.get('leftAct', null); if (back && back.action && back.action.id === f.action) store.set('leftAct', null);
    changed();
    return;
  }
  if (A.action && A.action.id === f.action) return; // już w tej akcji
  if (me.isCmd) return;
  if (A.action && f.id === 0) closeAction('Poprzednia akcja zakończona — dowódca prowadzi nową', via);   // przegapiony koniec akcji: nowa akcja od dowódcy = stara się skończyła
  if (A.offered && A.offered.id === f.action) return;   // już proponowana (też: akcja, z której wyszedłem — zostaje jej nazwa)
  A.offered = { id: f.action, name: 'Akcja ' + f.action, baseLat: f.baseLat, baseLon: f.baseLon, interval: f.interval };
  sar.emit('alert', 'Nowa akcja od dowódcy');
  changed();
}

/* ---------- Wiadomości ratownika (zakładka „Wiadomości”, makieta zaakceptowana 5.12.2026) ----------
 * Wszystko, co przyszło do ratownika radiem albo internetem: od dowódcy, zadania, alarmy, system. Zostaje w telefonie do końca akcji.
 * kind: cmd | task | alarm | sys; need = trzeba potwierdzić „Przyjąłem” (ack = wysyła potwierdzenie do dowódcy); via: radio | net | oba */
const secNm = (no) => secLabel(A.sectors.get(no) || { no });
const PRIO_N = { 1: 'wysoki', 2: 'normalny', 3: 'niski' };
A.inbox = store.get('inbox', []);
const saveInbox = () => store.set('inbox', A.inbox.slice(-300));
export function inboxAdd(o) {
  if (me.isCmd) return;
  if (A.inbox.some((x) => x.key === o.key)) return;
  const x = { ts: now(), read: false, ackAt: null, ...o }; A.inbox.push(x); saveInbox(); sar.emit('inbox', x);
}
function inboxVia(key, via) {
  const x = A.inbox.find((y) => y.key === key); if (!x) return;
  const v = via === 'net' ? 'net' : 'radio'; if (x.via !== v && x.via !== 'oba') { x.via = 'oba'; saveInbox(); sar.emit('inbox'); }
}
export const inboxUnread = () => A.inbox.filter((x) => !x.read || (x.need && !x.ackAt)).length;
export function inboxSeen() { let ch = false; for (const x of A.inbox) if (!x.read && !x.need) { x.read = true; ch = true; } if (ch) { saveInbox(); sar.emit('inbox'); } }
/** „Przyjąłem”: oznacza jako przeczytane; przy wiadomości dowódcy wysyła potwierdzenie (ramka POTWIERDZENIE do dowódcy, widać w jego Dzienniku) */
export async function inboxAck(key) {
  const x = A.inbox.find((y) => y.key === key); if (!x || x.ackAt) return;
  x.ackAt = now(); x.read = true; saveInbox(); sar.emit('inbox'); sar.emit('change');
  if (x.ack && x.seq != null) await tx({ type: T.ACK, ackId: x.from ?? 0, ackSeq: x.seq }).catch(() => {});
}

/* zajętość kanału przez moje nadawanie w ostatniej godzinie (szacunek do bezpiecznika) */
export const myAirPct = (msPerPacket = 120) => (A.air.length * msPerPacket) / 36000;

/* ---------- dziennik: meldunki od zespołów, które dowódca musi kliknąć (potwierdzić) ---------- */
export const logKey = (e) => `${e.ts}:${e.id || 0}`;
export const logNeedsAck = (e) => me.isCmd && !!e.id && e.id !== me.id && ['meldunek', 'raport', 'sos'].includes(e.kind) && !e.seen;
export const logUnacked = () => A.log.filter(logNeedsAck).length;
export function ackLog(key) { let n = 0; for (const e of A.log) if (logNeedsAck(e) && (key == null || logKey(e) === key)) { e.seen = true; n++; } if (n) changed(); return n; }

/* ---------- etap 2 synchronizacji: stan z innego urządzenia konta, polecenia przekazane do nadania ---------- */
/** po wpisaniu rekordów z konta do magazynu: odświeża pamięć (bez przeładowania strony). Pozycje, alarmy i oczekujący zostają. */
export function reloadState() {
  const map = (m, k) => { m.clear(); for (const e of store.get(k, [])) if (Array.isArray(e)) m.set(e[0], e[1]); };
  const act = store.get('action', null);
  if (A.action && act && A.action.id === act.id) Object.assign(A.action, act);
  A.log = store.get('log', []);
  map(A.sectors, 'sectors'); map(A.tasks, 'tasks'); map(A.teams, 'teams'); map(A.points, 'points'); map(A.approved, 'approved');
  A.clueMeta = store.get('clueMeta', {});
  for (const id of A.approved.keys()) A.pending.delete(id);
  /* zadanie wysłane z innego urządzenia konta: ponowienia przy braku potwierdzenia robi urządzenie z automatami */
  if (me.isCmd && A.action && !follower()) for (const t of A.tasks.values()) if (t.sentAt && now() - t.sentAt < 4 * 60e3 && !(t.acks || []).length && !t.debrief && !taskTimers.has(t.no)) taskRetry(t.no, 0);
  sar.emit('change');
}
/** urządzenie nadające: wysyła polecenie odłożone przez inne urządzenie konta */
export async function txRelayed(frame) {
  const f = await tx(frame);
  if (frame.type === T.TASK) { const t = A.tasks.get(frame.no); if (t) { t.seq = f.seq; t.seqs = [...(t.seqs || []), f.seq]; t.sentAt = now(); taskRetry(frame.no, 0); changed(); } }
  if (frame.type === T.APEL && (!A.apel || A.apel.no !== frame.apel)) A.apel = { no: frame.apel, at: now(), replies: new Set() };
  return f;
}
