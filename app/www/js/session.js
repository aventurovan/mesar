/* MeSAR — sesja z radiem companion MeshCore (uproszczona wersja radio.js + chat.js z MeshSpeed).
 * Powitanie, bateria, kanał akcji w radiu, pobieranie i wysyłanie wiadomości kanałowych. */
import { ble, send } from './ble.js';
import { cmd, RESP, PUSH, parseSelfInfo, parseDeviceInfo, parseBattery, parseContactMsg } from './protocol.js';
import { Emitter, store, sleep, hex, s8, cstr } from './util.js';
import { dlog } from './diag.js';
import { isSarText, toAir, fromAir, isDataType, airType } from './sarproto.js';

export const session = new Emitter(); // zdarzenia: change, chmsg, log, cli, ready
export const S = { connected: false, self: null, dev: null, battMv: null, channelIdx: null, channelOk: false, lastRx: 0 };
const log = (m) => session.emit('log', m);
const changed = () => session.emit('change', S);
const enc = new TextEncoder();

/* ---------- pytanie → odpowiedź (jedno naraz, jak w MeshSpeed) ---------- */
const waiters = [];
export function waitFrame(pred, ms = 3000) {
  let w;
  const p = new Promise((res, rej) => { w = { pred, res, t: setTimeout(() => { waiters.splice(waiters.indexOf(w), 1); rej(new Error('brak odpowiedzi radia')); }, ms) }; waiters.push(w); });
  p.catch(() => {});
  p.cancel = () => { clearTimeout(w.t); const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); };
  return p;
}
let chain = Promise.resolve();
export function ask(bytes, codes, ms, extra) {
  const run = async () => { const w = waitFrame((b) => codes.includes(b[0]) && (!extra || extra(b)), ble.device && ble.device.zdalna ? ms * 2 + 2000 : ms); /* radio bazy przez internet: odpowiedź idzie przez chmurę — dłuższy czas */ try { await send(bytes); } catch (e) { w.cancel(); throw e; } return w; };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}
const quiet = async (fn) => { try { return await fn(); } catch { return null; } };

ble.on('frame', (b) => {
  for (const w of waiters.slice()) if (w.pred(b)) { clearTimeout(w.t); waiters.splice(waiters.indexOf(w), 1); w.res(b); }
  switch (b[0]) {
    case RESP.SELF_INFO: { const s = parseSelfInfo(b); if (s) { S.self = s; changed(); } break; }
    case RESP.DEVICE_INFO: S.dev = parseDeviceInfo(b); changed(); break;
    case RESP.BATT_AND_STORAGE: { const x = parseBattery(b); if (x) { S.battMv = x.mv; changed(); } break; }
    case PUSH.MSG_WAITING: syncMessages(); break;
  }
});

/* procent baterii jak w MeshCore: 3,0–4,2 V */
export const battPct = () => (S.battMv ? Math.max(0, Math.min(100, Math.round((S.battMv - 3000) / 12))) : null);

/* ---------- kanał akcji ---------- */
/* kanał #hashtag: klucz = pierwsze 16 B SHA-256 z nazwy (zgodnie z MeshCore) */
export async function hashtagSecret(name) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(name)));
  return hex(d.subarray(0, 16));
}
/* Kanał akcji jest zawsze prywatny (losowy klucz 16 B). Kanały #hashtag — klucz wynika z nazwy, więc odczyta je każdy — są wyłączone. */
export const channelCfg = () => { const c = store.get('channel', null); return c && c.secret && !c.name.startsWith('#') ? c : { name: '', secret: null }; };
export async function setChannelCfg(name, secret) {
  name = String(name || '').trim().replace(/^#+/, '') || 'mesar';
  if (!secret || !/^[0-9a-f]{32}$/.test(secret)) throw new Error('Kanał prywatny wymaga klucza (32 znaki hex)');
  store.set('channel', { name, secret });
  if (S.connected) await ensureChannel();
}
async function readSlot(i) {
  for (let a = 0; a < 3; a++) {
    const b = await quiet(() => ask(Uint8Array.of(31, i), [RESP.CHANNEL_INFO, RESP.ERR], 2500, (f) => f[0] === RESP.ERR || f[1] === i));
    if (b && b[0] === RESP.CHANNEL_INFO) return { name: cstr(b.subarray(2, 34)), secret: hex(b.subarray(34, 50)) };
    await sleep(300);
  }
  return null;
}
/* stare kanały MeSAR do usunięcia z radia: testowe #hashtagi i poprzednie nazwy kanału grupy z innym kluczem */
const OLD_CH = (name) => /^#mesar/i.test(name) || /^(mesar|mesar-gpr|mesar-nettest)$/i.test(name);
async function writeSlot(i, name, secretHex) {
  const f = new Uint8Array(50);
  f[0] = 32; f[1] = i; f.set(enc.encode(name).subarray(0, 31), 2);
  if (secretHex) f.set(secretHex.match(/../g).map((x) => parseInt(x, 16)), 34);
  const r = await ask(f, [RESP.OK, RESP.ERR], 4000);
  if (r[0] !== RESP.OK) throw new Error('Radio odrzuciło zmianę kanału');
}
/* znajdź kanał akcji w radiu; usuń stare kanały MeSAR; gdy kanału nie ma — dodaj w pierwszym wolnym miejscu */
export async function ensureChannel() {
  const cfg = channelCfg();
  if (!cfg.secret) { S.channelOk = false; changed(); throw new Error('Brak klucza kanału grupy — zaloguj się albo wpisz klucz od dowódcy (Ustawienia → Kanał akcji)'); }
  const max = (S.dev && S.dev.maxChannels) || 8;
  let free = -1, found = -1;
  for (let i = 0; i < max; i++) {
    const s = await readSlot(i);
    if (!s) break;
    if (s.secret === cfg.secret) {
      if (found >= 0) { await writeSlot(i, '', null); log(`Usunięto zdublowany kanał w miejscu ${i}`); if (free < 0) free = i; continue; }
      found = i;
      if (s.name !== cfg.name) await writeSlot(i, cfg.name, cfg.secret);
      if (ble.device && ble.device.zdalna) break;   // radio bazy przez internet: każde polecenie to ok. 0,7 s — nie przeglądamy pozostałych 40 miejsc (porządki robi karta w sieci wozu)
      continue;
    }
    if (s.name && OLD_CH(s.name)) { await writeSlot(i, '', null); log(`Usunięto stary kanał ${s.name} (miejsce ${i})`); if (free < 0) free = i; continue; }
    if (free < 0 && !s.name && /^0+$/.test(s.secret)) free = i;
  }
  if (found >= 0) { S.channelIdx = found; S.channelOk = true; changed(); return found; }
  if (free < 0) { S.channelOk = false; changed(); throw new Error('Brak wolnego miejsca na kanał akcji w radiu'); }
  await writeSlot(free, cfg.name, cfg.secret);
  S.channelIdx = free; S.channelOk = true; changed();
  log(`Dodano kanał ${cfg.name} w miejscu ${free}`);
  return free;
}

/* firmware MeSAR w companionie: rola (0–6) i numer kanału akcji (zmienne sar_id / sar_ch; zwykły firmware odpowie błędem — bez znaczenia) */
/* nazwa akcji dla radia: najwyżej 26 bajtów UTF-8, bez ucinania znaku w połowie */
const cutName = (t) => { const e = new TextEncoder(); let o = ''; for (const ch of String(t || '')) { if (e.encode(o + ch).length > 26) break; o += ch; } return o; };
export async function pushSarVars(id, team = 0) {
  if (!S.connected || S.channelIdx == null) return;
  const enc = new TextEncoder();
  // czuwak w radiu (gdy telefon odłączony): te same minuty co w aplikacji, 0 = wyłączony
  const cz = (() => { try { const on = JSON.parse(localStorage.getItem('mesar.czuwakOn') ?? 'true'); return on ? JSON.parse(localStorage.getItem('mesar.czuwakMin') ?? '20') : 0; } catch { return 20; } })();
  // przekaźnik bazy: początek jego klucza — radio bierze pozycję wozu z advertu tego przekaźnika (firmware 0.3.0, MeshCore 1.19)
  const car = (() => { try { const r = JSON.parse(localStorage.getItem('mesar.carRpt') ?? 'null'); return r && /^[0-9a-f]{12}/i.test(r.pk) ? r.pk.slice(0, 12) : '0'; } catch { return '0'; } })();
  // akcja (5.12.2026): radio wie po Bluetooth, że telefon jest w akcji, nawet gdy nie słyszało ramki AKCJA (np. dołączenie przez internet);
  // sar_act: numer akcji (0 = brak), sar_base: punkt bazowy do odczytu współrzędnych sektorów — obsługa od firmware 0.7.0
  const act = (() => { try { return JSON.parse(localStorage.getItem('mesar.action') ?? 'null'); } catch { return null; } })();
  const actV = act && act.joined ? [`sar_base:${(+act.baseLat).toFixed(6)},${(+act.baseLon).toFixed(6)}`, `sar_act:${act.id},${act.interval || 60}`, `sar_name:${cutName(act.name)}`] : ['sar_act:0'];   // sar_name: nazwa akcji na ekran radia (firmware 0.9.0)   // najpierw punkt bazowy, potem akcja (firmware 0.7.0)
  for (const v of [`sar_id:${id}`, `sar_ch:${S.channelIdx}`, `sar_team:${team || 0}`, `sar_czuwak:${cz}`, `sar_car:${car}`, ...actV]) await quiet(() => ask(Uint8Array.of(41, ...enc.encode(v)), [RESP.OK, RESP.ERR], 2500));
}

/* jedna zmienna firmware MeSAR (np. sar_net: telefon ma łączność z wozem przez internet, firmware 0.8.0) */
export async function setSarVar(name, value) {   // true = radio przyjęło
  if (!S.connected) return false;
  const r = await quiet(() => ask(Uint8Array.of(41, ...new TextEncoder().encode(`${name}:${value}`)), [RESP.OK, RESP.ERR], 2500));
  dlog('ble', { var: name, val: String(value).slice(0, 80), ok: !!r && r[0] === RESP.OK ? 1 : 0 });
  return !!r && r[0] === RESP.OK;
}

/* region (scope) MeshCore w companionie (5.12.2026): pakiety radia idą z kodem regionu — przekazują je tylko przekaźniki z tym regionem.
 * Klucz regionu jak w MeshCore: SHA-256("#" + nazwa)[0..15]. Pusta nazwa = bez regionu. */
export async function getRegion() {
  if (!S.connected) return null;
  const r = await quiet(() => ask(Uint8Array.of(64), [28, RESP.ERR], 2500));
  if (!r || r[0] !== 28) return null;
  if (r.length < 2) return '';
  const raw = r.subarray(1, 32); const z = raw.indexOf(0);
  return new TextDecoder().decode(z >= 0 ? raw.subarray(0, z) : raw);
}
export async function setRegion(name) {
  if (!S.connected) throw new Error('Brak połączenia z radiem');
  name = String(name || '').trim().replace(/^#/, '');
  let f;
  if (!name) f = Uint8Array.of(63);
  else {
    const nb = new TextEncoder().encode(name); if (nb.length > 30) throw new Error('Nazwa regionu za długa (do 30 znaków)');
    const key = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('#' + name))).subarray(0, 16);
    f = new Uint8Array(1 + 31 + 16); f[0] = 63; f.set(nb, 1); f.set(key, 32);
  }
  const r = await ask(f, [RESP.OK, RESP.ERR], 3000);
  if (r[0] !== RESP.OK) throw new Error('Radio nie przyjęło regionu (firmware MeshCore 1.19+?)');
}

/* ---------- wiadomości ---------- */
let syncing = false, again = false;
export async function syncMessages() {
  if (syncing) { again = true; return; }
  syncing = true;
  try {
    for (let n = 0; n < 500 && S.connected; n++) {
      const b = await ask(Uint8Array.of(10), [RESP.CONTACT_MSG_V3, RESP.CHANNEL_MSG_V3, RESP.NO_MORE_MESSAGES, RESP.ERR, 7, 8, 27], 6000);
      if (b[0] === RESP.CHANNEL_MSG_V3) onChannelMsg(b);
      else if (b[0] === RESP.CONTACT_MSG_V3) { const m = parseContactMsg(b); if (m && m.type === 1) session.emit('cli', m); } // odpowiedź CLI przekaźnika (Ustawienia → Przekaźnik bazy); zwykłych wiadomości prywatnych MeSAR nie używa
      else if (b[0] === 27) onChannelData(b);
      else if (b[0] === 7 || b[0] === 8) continue;
      else break;
    }
  } catch (e) { log('Pobieranie wiadomości: ' + e.message); }
  syncing = false;
  if (again) { again = false; syncMessages(); }
}
function onChannelMsg(b) {
  // [17][snr×4][0][0][kanał][dł. ścieżki][typ][czas 4][tekst „Nadawca: treść”]
  const idx = b[4], pathLen = b[5], ts = new DataView(b.buffer, b.byteOffset).getUint32(7, true);
  const raw = new TextDecoder().decode(b.subarray(11));
  const cut = raw.indexOf(': ');
  const from = cut > 0 ? raw.slice(0, cut) : '?', text = cut > 0 ? raw.slice(cut + 2) : raw;
  S.lastRx = Date.now();
  session.emit('chmsg', { idx, from, text, ts, snr: s8(b[1]) / 4, hops: pathLen === 0xff ? null : pathLen & 63, mine: false });
}
/* ramka SAR z radia jako GRP_DATA (od 10.12.2026): [27][snr×4][0][0][kanał][dł. ścieżki][typ danych 2][dł. 1][dane] */
function onChannelData(b) {
  if (b.length < 9) return;
  const idx = b[4], pathLen = b[5], dt = b[6] | (b[7] << 8), n = Math.min(b[8], b.length - 9);
  if (!isDataType(dt) || n < 4) return;
  S.lastRx = Date.now();
  session.emit('chmsg', { idx, from: 'radio', text: fromAir(b.subarray(9, 9 + n)), ts: Math.floor(Date.now() / 1000), snr: s8(b[1]) / 4, hops: pathLen === 0xff ? null : pathLen & 63, mine: false });
}
/* numer próby: ta sama ramka wysłana ponownie (meldunek do potwierdzenia, SOS) dostaje kolejny numer, inaczej sieć uzna ją za duplikat */
const tries = new Map();
function tryNo(text) {
  const t = Date.now(), e = tries.get(text);
  const n = e && t - e.t < 600000 ? e.n + 1 : 0;
  tries.set(text, { n, t });
  if (tries.size > 64) tries.delete(tries.keys().next().value);
  return n;
}
/* wysłanie na kanał akcji: ramka SAR („§…”) jako GRP_DATA, inny tekst jako zwykła wiadomość kanału */
export async function sendChannel(text) {
  if (!S.connected) throw new Error('Radio rozłączone');
  if (S.channelIdx == null) await ensureChannel();
  let f;
  if (isSarText(text)) {
    const n = tryNo(text), d = toAir(text, n), dt = airType(n);
    f = new Uint8Array(5 + d.length);
    f[0] = 62; f[1] = S.channelIdx; f[2] = 0xff; f[3] = dt & 255; f[4] = dt >> 8; f.set(d, 5);   // CMD_SEND_CHANNEL_DATA, flood
  } else {
    const ts = Math.floor(Date.now() / 1000), tsb = new Uint8Array(4);
    new DataView(tsb.buffer).setUint32(0, ts, true);
    f = Uint8Array.of(3, 0, S.channelIdx, ...tsb, ...enc.encode(text));
  }
  const r = await ask(f, [RESP.OK, RESP.ERR], 4000);
  if (r[0] !== RESP.OK) throw new Error(isSarText(text) ? 'Radio nie przyjęło ramki (firmware MeSAR 0.13.0+?)' : 'Radio nie przyjęło wiadomości');
}

/* ---------- połączenie ---------- */
/** ponowne powitanie radia (radio bazy przez serwer: po restarcie / wgraniu firmware pierwsze powitanie mogło trafić w startujące radio) */
export const rehandshake = () => handshake();
async function handshake() {
  await quiet(() => ask(cmd.deviceQuery(), [RESP.DEVICE_INFO], 3000));
  await sleep(100);
  const ok = await quiet(() => ask(cmd.appStart('MeSAR'), [RESP.SELF_INFO], 4000));
  if (!ok) { log('Radio nie odpowiada na powitanie'); return; }
  await quiet(() => ask(cmd.setTime(), [RESP.OK, RESP.ERR], 3000));
  await quiet(() => ask(cmd.battery(), [RESP.BATT_AND_STORAGE, RESP.ERR], 3000));
  try { await ensureChannel(); } catch (e) { log(e.message); }
  syncMessages();
  session.emit('ready');
}
let timers = [];
ble.on('state', async (s) => {
  timers.forEach(clearInterval); timers = [];
  S.connected = s === 'on';
  if (!S.connected) { S.channelIdx = null; S.channelOk = false; }
  changed();
  if (!S.connected) return;
  store.set('device', ble.device && { id: ble.device.id, name: ble.device.name });
  await handshake();
  timers.push(setInterval(() => quiet(() => ask(cmd.battery(), [RESP.BATT_AND_STORAGE, RESP.ERR], 3000)), 60000));
  timers.push(setInterval(() => syncMessages(), 30000));
});
ble.on('log', (m) => log(m));
