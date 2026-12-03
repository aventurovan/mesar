/* MeSAR — drony (BSP) z odbiornika Remote ID na ESP32 (firmware/rid_esp32).
 * Laptop (Chrome): ESP przez USB (Web Serial). Tablet/telefon: ESP przez Bluetooth (Nordic UART, nazwa „MeSAR-RID”).
 * Odbiornik wysyła linie JSON: {"t":"rid","mac":…,"id":…,"lat":…,"lon":…,"alt":…,"h":…,"spd":…,"dir":…,"plat":…,"plon":…,"rssi":…,"src":…}
 * Dowódca może co minutę przekazywać pozycję drona ratownikom (ramka DRON przez radio i internet — sar.js). */
import { Emitter, store } from './util.js';

export const drones = new Emitter(); // zdarzenia: change
export const DR = { state: 'off', via: null, err: null, list: new Map(), hb: null, name: '' }; // list: mac → dron

const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e', NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e', NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const Ble = window.capacitorCommunityBluetoothLe && window.capacitorCommunityBluetoothLe.BleClient;
const changed = () => drones.emit('change');
const names = store.get('droneNames', {}); // mac → nazwa nadana przez dowódcę (np. „BSP-1 Mavic”)
export const droneName = (d) => names[d.mac] || d.id || 'Dron ' + d.no;
export function setDroneName(mac, n) { if (n) names[mac] = n; else delete names[mac]; store.set('droneNames', names); changed(); }
export const usbAvailable = () => !!navigator.serial;
export const bleAvailable = () => (NATIVE ? !!Ble : !!navigator.bluetooth);
export const activeDrones = (ms = 60000) => [...DR.list.values()].filter((d) => Date.now() - d.seen < ms);

let nextNo = 1;
/* jedna linia z odbiornika */
export function onLine(line) {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.t === 'hb') { DR.hb = { ...m, at: Date.now() }; changed(); return; }
  if (m.t === 'find' || m.t === 'near' || m.t === 'dev') { onFind(m); return; }
  if (m.t !== 'rid' || typeof m.mac !== 'string' || !isFinite(m.lat) || !isFinite(m.lon)) return;
  let d = DR.list.get(m.mac);
  if (!d) { d = { mac: m.mac, no: nextNo++, track: [] }; DR.list.set(m.mac, d); }
  Object.assign(d, { id: m.id || d.id, op: m.op || d.op, lat: m.lat, lon: m.lon, alt: m.alt, h: m.h, spd: m.spd, vs: m.vs, dir: m.dir, rssi: m.rssi, src: m.src, seen: Date.now() });
  if (isFinite(m.plat) && isFinite(m.plon)) { d.plat = m.plat; d.plon = m.plon; }
  const last = d.track[d.track.length - 1];
  if (!last || Math.abs(last[0] - m.lat) + Math.abs(last[1] - m.lon) > 0.00004) d.track.push([m.lat, m.lon, Date.now()]);
  if (d.track.length > 3000) d.track.splice(0, d.track.length - 3000);
  changed();
}
/* ---------- szukanie telefonu zaginionego (ten sam odbiornik ESP32, firmware ≥ 0.2.0) ----------
 * Odbiornik nie wysyła adresów obcych osób — tylko liczby urządzeń w pobliżu i siłę sygnału trafień. */
export const FIND = { on: false, ssid: '', mac: '', ap: false, conf: null, near: null, hits: [], last: null, best: null };
export const finder = new Emitter(); // zdarzenia: change, hit
const fChanged = () => finder.emit('change');
function onFind(m) {
  const now = Date.now();
  if (m.t === 'find') { FIND.conf = { ssid: !!m.ssid, mac: !!m.mac, ap: !!m.ap, on: !!m.on, at: now }; if (!m.on) FIND.on = false; }
  else if (m.t === 'near') FIND.near = { wifi: m.wifi | 0, ble: m.ble | 0, best: m.best, at: now };
  else if (m.t === 'dev' && isFinite(m.rssi)) {
    const h = { k: String(m.k || ''), src: String(m.src || ''), rssi: +m.rssi, at: now };
    FIND.last = h; FIND.hits.push(h); if (FIND.hits.length > 600) FIND.hits.splice(0, FIND.hits.length - 600);
    if (!FIND.best || h.rssi > FIND.best.rssi) FIND.best = h;
    finder.emit('hit', h);
  }
  fChanged();
}
/* rodzaj trafienia po polsku */
export const hitName = (k) => ({ probe: 'telefon szuka sieci domowej', mac: 'znany adres urządzenia', ap: 'telefon połączył się z przynętą' }[k] || k);
/* ocena siły: 0..1 (−95 dBm → 0, −45 dBm → 1) i opis „ciepło/zimno” */
export const rssiLevel = (r) => Math.max(0, Math.min(1, (r + 95) / 50));
export function rssiWord(r) { return r >= -55 ? 'bardzo blisko' : r >= -67 ? 'blisko' : r >= -78 ? 'w zasięgu' : 'daleko / za przeszkodą'; }
/* trafienia z ostatnich ms */
export const recentHits = (ms = 15000) => FIND.hits.filter((h) => Date.now() - h.at < ms);
export const findReady = () => DR.state === 'on';
const cleanMac = (m) => String(m || '').replace(/[^0-9a-f]/gi, '').toLowerCase();
export const macOk = (m) => !m || cleanMac(m).length === 12;
export async function startFind({ ssid = '', pass = '', mac = '' } = {}) {
  if (DR.state !== 'on') throw new Error('Najpierw połącz odbiornik ESP32 (USB albo Bluetooth)');
  ssid = String(ssid).replace(/[\t\n]/g, '').slice(0, 32); pass = String(pass).replace(/[\t\n]/g, '').slice(0, 64);
  const m = cleanMac(mac);
  if (!ssid && m.length !== 12) throw new Error('Podaj nazwę sieci domowej albo adres MAC urządzenia');
  if (pass && pass.length < 8) throw new Error('Hasło Wi-Fi ma co najmniej 8 znaków');
  const parts = ['find'];
  const f = [];
  if (ssid) f.push('ssid=' + ssid);
  if (ssid && pass) f.push('pass=' + pass);
  if (m.length === 12) f.push('mac=' + m);
  await writeLine(parts[0] + ' ' + f.join('\t'));
  Object.assign(FIND, { on: true, ssid, mac: m, ap: !!(ssid && pass), conf: null, near: null, hits: [], last: null, best: null, started: Date.now() });
  fChanged();
}
export async function stopFind() {
  FIND.on = false; fChanged();
  try { await writeLine('find off'); } catch { /* odbiornik rozłączony */ }
}
/* zapis linii do odbiornika: USB albo Bluetooth (zapis na 6E400002 w kawałkach po 20 bajtów) */
let writeFn = null;
export async function writeLine(text) {
  if (!writeFn) throw new Error('Odbiornik nie przyjmuje poleceń — połącz go ponownie');
  const b = new TextEncoder().encode(text + '\n');
  await writeFn(b);
}
export function _setWriter(fn) { writeFn = fn; } // do testów

let buf = '';
function onText(t) { buf += t; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) onLine(l); } if (buf.length > 4000) buf = ''; }

/* ---------- USB (Web Serial) ---------- */
let port = null, reader = null;
export async function connectUsb() {
  if (!navigator.serial) throw new Error('Ta przeglądarka nie ma Web Serial — użyj Chrome lub Edge');
  port = await navigator.serial.requestPort();
  await port.open({ baudRate: 115200 });
  DR.state = 'on'; DR.via = 'usb'; DR.name = 'ESP32 (USB)'; DR.err = null; changed();
  writeFn = async (b) => { const w = port.writable.getWriter(); try { await w.write(b); } finally { w.releaseLock(); } };
  const dec = new TextDecoder();
  (async () => {
    try {
      reader = port.readable.getReader();
      for (;;) { const { value, done } = await reader.read(); if (done) break; onText(dec.decode(value, { stream: true })); }
    } catch (e) { DR.err = e.message; }
    finally { try { reader.releaseLock(); } catch { /* nic */ } DR.state = 'off'; changed(); }
  })();
}

/* ---------- Bluetooth ---------- */
let bleId = null, webDev = null;
export async function connectBle() {
  const dec = new TextDecoder();
  if (NATIVE && Ble) {
    await Ble.initialize({ androidNeverForLocation: false });
    const dev = await Ble.requestDevice({ namePrefix: 'MeSAR-RID', optionalServices: [NUS] });
    bleId = dev.deviceId;
    await Ble.connect(bleId, () => { DR.state = 'off'; changed(); });
    await Ble.startNotifications(bleId, NUS, NUS_TX, (v) => onText(dec.decode(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))));
    DR.name = dev.name || 'MeSAR-RID';
    writeFn = async (b) => { for (let i = 0; i < b.length; i += 20) { const c = b.slice(i, i + 20); await Ble.write(bleId, NUS, NUS_RX, new DataView(c.buffer, c.byteOffset, c.byteLength)); } };
  } else if (navigator.bluetooth) {
    webDev = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'MeSAR-RID' }], optionalServices: [NUS] });
    const srv = await webDev.gatt.connect();
    const ch = await (await srv.getPrimaryService(NUS)).getCharacteristic(NUS_TX);
    ch.addEventListener('characteristicvaluechanged', (e) => onText(dec.decode(e.target.value)));
    await ch.startNotifications();
    webDev.addEventListener('gattserverdisconnected', () => { DR.state = 'off'; changed(); });
    DR.name = webDev.name || 'MeSAR-RID';
    const rx = await (await srv.getPrimaryService(NUS)).getCharacteristic(NUS_RX);
    writeFn = async (b) => { for (let i = 0; i < b.length; i += 20) await rx.writeValue(b.slice(i, i + 20)); };
  } else throw new Error('Brak Bluetooth w tej przeglądarce');
  DR.state = 'on'; DR.via = 'ble'; DR.err = null; changed();
}
export async function disconnectDrones() {
  try { if (reader) await reader.cancel(); if (port) await port.close(); } catch { /* nic */ }
  try { if (bleId && Ble) await Ble.disconnect(bleId); if (webDev && webDev.gatt.connected) webDev.gatt.disconnect(); } catch { /* nic */ }
  port = reader = null; bleId = webDev = null; writeFn = null; DR.state = 'off'; FIND.on = false; changed(); fChanged();
}
export function clearDrones() { DR.list.clear(); nextNo = 1; changed(); }

/* ---------- ocena: wysokość względem limitu kategorii otwartej (120 m nad terenem) ---------- */
export const tooHigh = (d) => isFinite(d.h) && d.h > 120;
