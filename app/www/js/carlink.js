/* MeSAR — łączność z przekaźnikiem wozu i stan radia.
 *
 * Przekaźnik (RPT) wozu musi być kontaktem w companionie; wybiera się go w Ustawieniach → Przekaźnik bazy.
 * Co 60 s w trakcie akcji:
 *  - Discovery (CMD 55, zero-hop, tylko repeatery): jeśli wóz odpowie, mamy SNR w obie strony (↓ my słyszymy wóz, ↑ wóz słyszy nas);
 *  - gdy wóz nie odpowie bezpośrednio, a kontakt ma zapamiętaną trasę — Trace (CMD 36) tam i z powrotem: czas i SNR na końcu;
 *  - statystyki radia (CMD 56 typ 1): poziom szumu.
 * Ramki są krótkie i lokalne (discovery: 0 hopów), więc nie obciążają sieci SAR. */
import { ble } from './ble.js';
import { session, S, ask } from './session.js';
import { RESP, parseContact, parseStats } from './protocol.js';
import { Emitter, store, hex, s8 } from './util.js';

export const car = new Emitter(); // zdarzenie: change
export const C = {
  rpt: store.get('carRpt', null), // {pk, name}
  last: null, // {at, ok, via:'discovery'|'trace', snrDown, snrUp, ms, hops}
  lastOk: 0, noise: null, rssi: null, contacts: [], busy: false,
};
const changed = () => car.emit('change', C);
const rnd32 = () => (Math.random() * 0xffffffff) >>> 0;
const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; };
const keyB = (pk) => pk.match(/../g).map((x) => parseInt(x, 16));

export function setCarRpt(c) { C.rpt = c ? { pk: c.pubKey || c.pk, name: c.name } : null; store.set('carRpt', C.rpt); C.last = null; changed(); }

/* pozycja wozu z advertu przekaźnika wozu (repeater z GPS i „advert.loc share”, MeshCore 1.19); null, gdy advert nie niesie pozycji */
export function carRptPos() {
  const c = C.rpt && C.contacts.find((x) => x.pubKey === C.rpt.pk);
  return c && (c.lat || c.lon) ? { lat: c.lat, lon: c.lon, at: (c.lastAdvert || 0) * 1000 } : null;
}

/* lista repeaterów zapisanych w companionie */
export async function loadRepeaters() {
  if (!S.connected) throw new Error('Połącz najpierw radio');
  const list = [];
  const onF = (b) => { if (b[0] === RESP.CONTACT) { const c = parseContact(b); if (c) { c.raw = b.slice(); list.push(c); } } };
  const off = ble.on('frame', onF);
  try { await ask(Uint8Array.of(4), [RESP.END_OF_CONTACTS, RESP.ERR], 15000); } finally { off(); }
  C.contacts = list; C.contactsAt = Date.now();
  changed();
  return list.filter((c) => c.type === 2).sort((a, b) => b.lastAdvert - a.lastAdvert);
}

/* ---------- discovery ---------- */
let pend = null;
async function discovery() {
  const tag = rnd32();
  pend = { tag, hit: null };
  const r = await ask(Uint8Array.of(55, 0x80 | 1, 1 << 2, ...u32(tag)), [RESP.OK, RESP.ERR], 3000);
  if (r[0] !== RESP.OK) { pend = null; throw new Error('radio bez discovery (stary firmware)'); }
  for (let i = 0; i < 16 && !pend.hit; i++) await new Promise((res) => setTimeout(res, 500));   // do 8 s (przekaźnik w trakcie akcji odpowiada z opóźnieniem)
  const hit = pend.hit; pend = null;
  return hit;
}
/* ---------- trace do wozu po zapamiętanej trasie ---------- */
let tpend = null;
async function traceCar(contact) {
  if (!contact || contact.outPathLen < 0) return null; // trasa nieznana (flood)
  const raw = contact.raw, pl = raw[35], hs = (pl >> 6) + 1, hops = pl & 63;
  const path = Array.from(raw.subarray(36, 36 + hops * hs));
  const carHash = keyB(C.rpt.pk).slice(0, hs);
  const out = [];
  for (let i = 0; i < hops; i++) out.push(path.slice(i * hs, (i + 1) * hs));
  const route = [...out, carHash, ...out.slice().reverse()].flat();
  const tag = rnd32(), t0 = Date.now();
  const r = await ask(Uint8Array.of(36, ...u32(tag), ...u32(0), hs === 1 ? 0 : 1, ...route), [RESP.SENT, RESP.ERR], 3000);
  if (r[0] !== RESP.SENT) return null;
  const b = await new Promise((res) => { tpend = { tag, res }; setTimeout(() => { if (tpend && tpend.tag === tag) { tpend = null; res(null); } }, 20000); });
  if (!b) return { ok: false, via: 'trace', hops: hops + 1 };
  const len = b[2], sz = 1 << (b[3] & 3), n = len / sz;
  const snrs = []; for (let i = 0; i < n; i++) snrs.push(s8(b[12 + len + i]) / 4);
  return { ok: true, via: 'trace', ms: Date.now() - t0, hops: hops + 1, snrUp: snrs[hops] ?? null, snrDown: s8(b[12 + len + n]) / 4 };
}
ble.on('frame', (b) => {
  if (b[0] === 0x8e && pend && b.length >= 18) {
    const p = b.subarray(4);
    if ((p[0] & 0xf0) !== 0x90) return;
    if (new DataView(b.buffer, b.byteOffset).getUint32(6, true) !== pend.tag) return;
    const key = hex(p.subarray(6, 14));
    if (C.rpt && C.rpt.pk.startsWith(key)) pend.hit = { snrDown: s8(b[1]) / 4, snrUp: s8(p[1]) / 4, rssi: s8(b[2]) };
  }
  if (b[0] === 0x89 && tpend && b.length >= 13 && new DataView(b.buffer, b.byteOffset).getUint32(4, true) === tpend.tag) { const t = tpend; tpend = null; t.res(b); }
});

/* jeden pomiar łączności z wozem */
export async function pingCar() {
  if (!S.connected || !C.rpt || C.busy) return C.last;
  C.busy = true; changed();
  const t0 = Date.now();
  try {
    const hit = await discovery();
    if (hit) C.last = { at: Date.now(), ok: true, via: 'discovery', hops: 0, ms: Date.now() - t0, ...hit };
    else {
      if (!C.contacts.length) await loadRepeaters().catch(() => {});
      const c = C.contacts.find((x) => x.pubKey === C.rpt.pk);
      C.last = { at: Date.now(), ...((await traceCar(c)) || { ok: false, via: 'discovery' }) };
    }
    if (C.last.ok) C.lastOk = C.last.at;
    // kontakty (a z nimi pozycja przekaźnika z advertu) odświeżamy najwyżej co 15 min
    if (!C.contactsAt || Date.now() - C.contactsAt > 15 * 60e3) await loadRepeaters().catch(() => {});
  } catch (e) { C.last = { at: Date.now(), ok: false, err: e.message }; }
  C.busy = false; changed();
  return C.last;
}

/* statystyki radia: szum */
export async function radioStats() {
  if (!S.connected) return;
  try {
    const b = await ask(Uint8Array.of(56, 1), [24, RESP.ERR], 3000);
    if (b[0] === 24) { const x = parseStats(b); if (x.noise != null) { C.noise = x.noise; C.rssi = x.lastRssi; C.radio = x; changed(); } }
    // stan urządzenia i liczniki pakietów (zakładka Łączność)
    const c = await ask(Uint8Array.of(56, 0), [24, RESP.ERR], 3000); if (c[0] === 24) { const x = parseStats(c); if (x.uptime != null) C.core = { ...x, at: Date.now() }; }
    const p = await ask(Uint8Array.of(56, 2), [24, RESP.ERR], 3000); if (p[0] === 24) { const x = parseStats(p); if (x.recv != null) C.packets = x; }
    changed();
  } catch { /* stary firmware */ }
}

let timers = [];
export function startCarLink(isActive) {
  timers.forEach(clearInterval);
  timers = [setInterval(() => radioStats(), 30000), setInterval(() => { if (isActive()) pingCar(); }, 60000)];
}
session.on('ready', () => { radioStats(); setTimeout(() => pingCar(), 4000); });

export const snrClass = (snr) => (snr == null ? '' : snr >= 0 ? 'ok' : snr >= -7 ? 'warn' : 'bad');
export const fmtDb = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('pl-PL', { maximumFractionDigits: 1 }).replace('-', '−'));
