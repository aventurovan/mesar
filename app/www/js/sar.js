/* MeSAR — logika akcji: pozycje, meldunki z potwierdzeniem, SOS, apel, sektory (docs/PROTOKOL-SAR.md).
 * Transport podawany z zewnątrz (radio albo tryb demo): setTransport({send(text)}); odbiór: onText(from, text, meta). */
import { T, REPORT, REPORT_LABEL, isStatus, toText, fromText, isSarText, ACTION_FLAG, POS_FLAG, inRange } from './sarproto.js';
import { Emitter, store } from './util.js';

export const sar = new Emitter(); // zdarzenia: change, log(entry), sos(member), alert(text)
const now = () => Date.now();

/* rola i tożsamość: id 0 = dowódca/wóz, 1–6 = ratownicy */
export const me = {
  get id() { return store.get('myId', 1); }, set id(v) { store.set('myId', v); },
  get name() { return store.get('myName', ''); }, set name(v) { store.set('myName', v); },
  get team() { return store.get('myTeam', 'Z1'); }, set team(v) { store.set('myTeam', v); },
  get isCmd() { return this.id === 0; },
};
export const roster = () => store.get('roster', { 0: 'Dowódca', 1: 'R1', 2: 'R2', 3: 'R3', 4: 'R4', 5: 'R5', 6: 'R6' });
export const setRoster = (r) => { store.set('roster', r); sar.emit('change'); };
export const label = (id) => roster()[id] || (id === 0 ? 'Dowódca' : 'R' + id);

/* stan akcji */
export const A = {
  action: store.get('action', null), // {id, name, baseLat, baseLon, interval, joined, startedAt}
  offered: null, // akcja ogłoszona przez dowódcę, jeszcze nie dołączona
  members: new Map(), // id → {id, lat, lon, alt, acc, bat, flags, sector, status, heard, hops, snr, sos, track:[]}
  log: store.get('log', []), // dziennik: {ts, id, kind, text, code, lat, lon, seq, ack}
  sectors: new Map(store.get('sectors', [])), // nr → {no, mask, points, status, pct}
  myStatus: store.get('myStatus', REPORT.ST_READY),
  mySos: null, // {seq, since, acked}
  apel: null, // {no, at, replies:Set}
  mySector: store.get('mySector', 0),
  air: [], // {ts, ms} — własne nadawanie (szacunek)
};
const base = () => (A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : null);
const save = () => { store.set('action', A.action); store.set('log', A.log.slice(-400)); store.set('sectors', [...A.sectors]); store.set('myStatus', A.myStatus); store.set('mySector', A.mySector); };
const changed = () => { save(); sar.emit('change'); };

/* ---------- transport ---------- */
let transport = null;
export const setTransport = (t) => { transport = t; };
let seq = store.get('seq', Math.floor(Math.random() * 60000));
const nextSeq = () => { seq = (seq + 1) & 0xffff; store.set('seq', seq); return seq; };
async function tx(frame) {
  if (!transport) throw new Error('Brak połączenia z radiem');
  const f = { id: me.id, seq: nextSeq(), ...frame };
  const text = toText(f, base());
  await transport.send(text);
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
  Object.assign(m, { lat: pos.lat, lon: pos.lon, heard: now(), bat: pos.bat ?? m.bat });
  pushTrack(m, pos.lat, pos.lon);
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
  if (force || since >= iv * 3 || (since >= iv && moved() > 20)) sendPos().catch(() => {});
}
export async function sendPos() {
  const flags = (moved() > 20 ? POS_FLAG.MOVING : 0) | (A.mySos ? POS_FLAG.SOS : 0) | (A.mySector ? POS_FLAG.IN_SECTOR : 0) | (pos.src === 'wio' ? POS_FLAG.RADIO_GPS : 0);
  await tx({ type: T.POS, lat: pos.lat, lon: pos.lon, alt: pos.alt, acc: pos.acc, bat: pos.bat ?? 0, charging: pos.charging, flags, sector: A.mySector });
  lastSentPos = { lat: pos.lat, lon: pos.lon }; lastSentAt = now();
}
setInterval(() => maybeSendPos(), 5000);

/* ---------- członkowie ---------- */
function member(id) {
  if (!A.members.has(id)) A.members.set(id, { id, track: [], status: null, heard: 0 });
  return A.members.get(id);
}
function pushTrack(m, lat, lon) {
  if (lat == null) return;
  const t = m.track, last = t[t.length - 1];
  if (!last || Math.abs(last[0] - lat) + Math.abs(last[1] - lon) > 0.00003) t.push([lat, lon, now()]);
  if (t.length > 2000) t.splice(0, t.length - 2000);
}
export const membersList = () => [...A.members.values()].filter((m) => m.id !== me.id || me.isCmd).sort((a, b) => a.id - b.id);
export const silentFor = (m) => (m.heard ? now() - m.heard : Infinity);

function keepMe() { if (pos.lat != null) { const m = member(me.id); Object.assign(m, { lat: pos.lat, lon: pos.lon, heard: now(), bat: pos.bat }); pushTrack(m, pos.lat, pos.lon); } }

/* ---------- dziennik ---------- */
function logEntry(e) { A.log.push({ ts: now(), ...e }); sar.emit('log', e); }

/* ---------- akcja ---------- */
export async function startAction({ name, lat, lon, interval = 60 }) {
  const id = Math.floor(Math.random() * 65535) + 1;
  A.action = { id, name, baseLat: +lat.toFixed(6), baseLon: +lon.toFixed(6), interval, joined: true, startedAt: now() };
  A.log = []; A.sectors.clear(); A.members.clear(); keepMe();
  changed();
  await announce();
  logEntry({ id: me.id, kind: 'akcja', text: `Start akcji „${name}”` });
  changed();
}
export async function announce(end = false) {
  if (!A.action) return;
  await tx({ type: T.ACTION, action: A.action.id, baseLat: A.action.baseLat, baseLon: A.action.baseLon, interval: A.action.interval, flags: end ? ACTION_FLAG.END : ACTION_FLAG.ACTIVE });
}
setInterval(() => { if (me.isCmd && A.action) announce().catch(() => {}); }, 10 * 60e3);
export function joinOffered() {
  if (!A.offered) return;
  A.action = { ...A.offered, joined: true, startedAt: now() };
  A.offered = null; A.log = []; A.members.clear(); keepMe();
  logEntry({ id: me.id, kind: 'akcja', text: 'Dołączono do akcji' });
  changed();
  setStatus(REPORT.ST_READY).catch(() => {});
  maybeSendPos(true);
}
export async function endAction() {
  if (me.isCmd) await announce(true).catch(() => {});
  A.action = null; A.mySos = null; changed();
}

/* ---------- meldunki z potwierdzeniem ---------- */
const pending = new Map(); // seq → {frame, tries, timer}
async function sendWithAck(frame, { tries = 3, every = 20000 } = {}) {
  const f = await tx(frame);
  const p = { frame: f, tries: 1, timer: null };
  pending.set(f.seq, p);
  const again = async () => {
    if (!pending.has(f.seq)) return;
    if (p.tries >= tries && frame.type !== T.SOS) { pending.delete(f.seq); markLog(f.seq, 'brak potwierdzenia'); return; }
    p.tries++;
    try { await transport.send(toText(f, base())); } catch { /* następna próba */ }
    const wait = frame.type === T.SOS && A.mySos && A.mySos.acked ? 120000 : every;
    if (frame.type === T.SOS && A.mySos && A.mySos.seq === f.seq) { A.mySos.sent = p.tries; A.mySos.nextAt = now() + wait; sar.emit('change'); }
    p.timer = setTimeout(again, wait);
  };
  p.timer = setTimeout(again, every);
  return f;
}
function markLog(seqNo, ack) { const e = A.log.find((x) => x.id === me.id && x.seq === seqNo); if (e) { e.ack = ack; changed(); } }

export async function report(code, text = '') {
  const f = await sendWithAck({ type: T.REPORT, lat: pos.lat ?? base()?.lat, lon: pos.lon ?? base()?.lon, code, ref: A.mySector, text });
  logEntry({ id: me.id, kind: isStatus(code) ? 'status' : 'meldunek', code, text: REPORT_LABEL[code] + (text ? ` „${text}”` : ''), lat: pos.lat, lon: pos.lon, seq: f.seq, ack: me.isCmd ? 'dowódca' : 'czeka' });
  changed();
  return f;
}
export async function setStatus(code) { A.myStatus = code; member(me.id).status = code; changed(); return report(code); }
export const setMySector = (no) => { A.mySector = no; changed(); };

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

/* zespoły: Z1 = R1–R3, Z2 = R4–R6 (jak maski sektorów); nawigator = pierwszy w zespole */
export const TEAMS = { Z1: [1, 2, 3], Z2: [4, 5, 6] };
export const teamOf = (id) => Object.keys(TEAMS).find((k) => TEAMS[k].includes(id)) || null;
export const teamMask = (t) => (TEAMS[t] || []).reduce((m, id) => m | (1 << id), 0);

/* ---------- apel ---------- */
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
  }, 25000);
}

/* ---------- sektory (dowódca) ---------- */
export async function sendSector(sec) {
  A.sectors.set(sec.no, { status: 0, pct: 0, ...sec });
  changed();
  await tx({ type: T.SECTOR, no: sec.no, mask: sec.mask || 0, points: sec.points });
}
export async function sectorStatus(no, status, pct = 0) {
  const s = A.sectors.get(no); if (s) { s.status = status; s.pct = pct; }
  changed();
  await tx({ type: T.SECTOR_STATUS, no, status, pct });
}

/* ---------- odbiór ---------- */
const seen = new Set();
export function onText(fromName, text, meta = {}) {
  if (!isSarText(text)) return false;
  let f;
  try {
    // AKCJA nie potrzebuje bazy — pozostałe ramki dekodujemy względem bazy znanej akcji
    f = fromText(text, base());
  } catch { return false; }
  if (f.id === me.id && f.type !== T.ACTION) return true; // własna ramka (echo)
  const key = f.id + ':' + f.seq;
  if (seen.has(key)) return true;
  seen.add(key); if (seen.size > 3000) seen.clear();
  if (f.type === T.ACTION) return onAction(f), true;
  if (!A.action) return true;
  const m = member(f.id);
  m.heard = now(); m.hops = meta.hops ?? m.hops; m.snr = meta.snr ?? m.snr;
  switch (f.type) {
    case T.POS:
      Object.assign(m, { lat: f.lat, lon: f.lon, alt: f.alt, acc: f.acc, bat: f.bat, charging: f.charging, flags: f.flags, sector: f.sector });
      pushTrack(m, f.lat, f.lon);
      break;
    case T.REPORT:
      if (isStatus(f.code)) m.status = f.code;
      if (f.lat != null) { m.lat = m.lat ?? f.lat; m.lon = m.lon ?? f.lon; }
      logEntry({ id: f.id, kind: isStatus(f.code) ? 'status' : 'meldunek', code: f.code, text: REPORT_LABEL[f.code] + (f.text ? ` „${f.text}”` : ''), lat: f.lat, lon: f.lon, seq: f.seq, ack: me.isCmd ? 'przyjęte' : undefined });
      if (me.isCmd) tx({ type: T.ACK, ackId: f.id, ackSeq: f.seq }).catch(() => {}); // dowódca potwierdza meldunki od razu
      if (f.code === REPORT.TEXT && f.id === 0) sar.emit('alert', `Dowódca: ${f.text}`);
      if (f.code === REPORT.FOUND || f.code === REPORT.NEED_HELP) sar.emit('alert', `${label(f.id)}: ${REPORT_LABEL[f.code]}`);
      break;
    case T.ACK:
      if (f.ackId === me.id) {
        const p = pending.get(f.ackSeq);
        if (A.mySos && A.mySos.seq === f.ackSeq) { A.mySos.acked = true; logEntry({ id: f.id, kind: 'sos', text: 'Dowódca przyjął SOS' }); sar.emit('alert', 'Dowódca przyjął SOS – pomoc w drodze'); }
        else if (p) { clearTimeout(p.timer); pending.delete(f.ackSeq); }
        markLog(f.ackSeq, 'dowódca');
      }
      break;
    case T.APEL:
      if (!me.isCmd) setTimeout(() => tx({ type: T.APEL_REPLY, apel: f.apel, lat: pos.lat ?? base().lat, lon: pos.lon ?? base().lon, bat: pos.bat ?? 0 }).catch(() => {}), me.id * 3000);
      break;
    case T.APEL_REPLY:
      if (A.apel && A.apel.no === f.apel) A.apel.replies.add(f.id);
      Object.assign(m, { lat: f.lat, lon: f.lon, bat: f.bat });
      break;
    case T.SOS:
      m.sos = { seq: f.seq, since: m.sos?.since || now(), acked: false, reason: f.reason };
      Object.assign(m, { lat: f.lat, lon: f.lon });
      logEntry({ id: f.id, kind: 'sos', text: 'SOS', lat: f.lat, lon: f.lon, seq: f.seq, ack: 'czeka' });
      sar.emit('sos', m);
      break;
    case T.SOS_END: {
      const t = A.members.get(f.target); if (t) t.sos = null;
      if (f.target === me.id && A.mySos) A.mySos = null;
      logEntry({ id: f.id, kind: 'sos', text: `Koniec SOS ${label(f.target)}` });
      break;
    }
    case T.SECTOR:
      A.sectors.set(f.no, { ...(A.sectors.get(f.no) || { status: 0, pct: 0 }), no: f.no, mask: f.mask, points: f.points });
      if (f.mask & (1 << me.id)) { A.mySector = f.no; sar.emit('alert', `Przydział: sektor ${f.no}`); }
      break;
    case T.SECTOR_STATUS: { const s = A.sectors.get(f.no) || { no: f.no, points: [] }; s.status = f.status; s.pct = f.pct; A.sectors.set(f.no, s); break; }
  }
  changed();
  return true;
}
function onAction(f) {
  if (f.flags & ACTION_FLAG.END) {
    if (A.action && A.action.id === f.action && !me.isCmd) { logEntry({ id: f.id, kind: 'akcja', text: 'Dowódca zakończył akcję' }); sar.emit('alert', 'Akcja zakończona'); }
    if (A.offered && A.offered.id === f.action) A.offered = null;
    changed();
    return;
  }
  if (A.action && A.action.id === f.action) return; // już w tej akcji
  if (me.isCmd) return;
  A.offered = { id: f.action, name: 'Akcja ' + f.action, baseLat: f.baseLat, baseLon: f.baseLon, interval: f.interval };
  sar.emit('alert', 'Nowa akcja od dowódcy');
  changed();
}

/* zajętość kanału przez moje nadawanie w ostatniej godzinie (szacunek do bezpiecznika) */
export const myAirPct = (msPerPacket = 120) => (A.air.length * msPerPacket) / 36000;
