/* MeSAR — drony (BSP) z odbiornika Remote ID na ESP32 (firmware/rid_esp32).
 * Laptop (Chrome): ESP przez USB (Web Serial). Tablet/telefon: ESP przez Bluetooth (Nordic UART, nazwa „MeSAR-RID”).
 * Odbiornik wysyła linie JSON: {"t":"rid","mac":…,"id":…,"lat":…,"lon":…,"alt":…,"h":…,"spd":…,"dir":…,"plat":…,"plon":…,"rssi":…,"src":…}
 * Dowódca może co minutę przekazywać pozycję drona ratownikom (ramka DRON przez radio i internet — sar.js).
 * Pełna telemetria (DJI Cloud API przez serwer bazy; dziś tylko w demo) przychodzi tą samą linią z "src":"dji" i polami:
 *   bat (%), agl (m nad terenem), gp / gy (gimbal: pochylenie i obrót, °), hfov / vfov (pole widzenia, °), cam ("ir" | "wide"), model, dock. */
import { Emitter, store } from './util.js';
import { addCover } from './dronview.js';

export const drones = new Emitter(); // zdarzenia: change
export const DR = { state: 'off', via: null, err: null, list: new Map(), hb: null, name: '' }; // list: mac → dron

const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e', NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const Ble = window.capacitorCommunityBluetoothLe && window.capacitorCommunityBluetoothLe.BleClient;
const changed = () => drones.emit('change');
const names = store.get('droneNames', {}); // mac → nazwa nadana przez dowódcę (np. „BSP-1 Mavic”)
export const droneName = (d) => names[d.mac] || d.nazwa || d.id || 'Dron ' + d.no;
export function setDroneName(mac, n) { if (n) names[mac] = n; else delete names[mac]; store.set('droneNames', names); changed(); }
export const usbAvailable = () => !!navigator.serial;
export const bleAvailable = () => (NATIVE ? !!Ble : !!navigator.bluetooth);
export const activeDrones = (ms = 60000) => [...DR.list.values()].filter((d) => Date.now() - d.seen < ms);

let nextNo = 1;
/* jedna linia z odbiornika */
export function onLine(line) {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.t === 'hb') { DR.hb = { ...m, at: Date.now() }; changed(); return; }
  if (m.t !== 'rid' || typeof m.mac !== 'string' || !isFinite(m.lat) || !isFinite(m.lon)) return;
  let d = DR.list.get(m.mac);
  if (!d) { d = { mac: m.mac, no: nextNo++, track: [] }; DR.list.set(m.mac, d); }
  Object.assign(d, { id: m.id || d.id, op: m.op || d.op, lat: m.lat, lon: m.lon, alt: m.alt, h: m.h, spd: m.spd, vs: m.vs, dir: m.dir, rssi: m.rssi, src: m.src, seen: Date.now() - (m.wiek > 0 ? m.wiek * 1000 : 0) });
  if (m.nazwa !== undefined) { d.nazwa = String(m.nazwa).slice(0, 24); d.czyj = m.czyj === 'nasz' || m.czyj === 'obcy' ? m.czyj : ''; }   // nadane w panelu serwera bazy
  for (const k of ['bat', 'agl', 'gp', 'gy', 'hfov', 'vfov']) d[k] = isFinite(m[k]) ? +m[k] : undefined;
  for (const k of ['cam', 'model', 'dock']) d[k] = typeof m[k] === 'string' ? m[k].slice(0, 40) : undefined;
  addCover(d);
  if (isFinite(m.plat) && isFinite(m.plon)) { d.plat = m.plat; d.plon = m.plon; }
  const last = d.track[d.track.length - 1];
  if (!last || Math.abs(last[0] - m.lat) + Math.abs(last[1] - m.lon) > 0.00004) d.track.push([m.lat, m.lon, Date.now()]);
  if (d.track.length > 3000) d.track.splice(0, d.track.length - 3000);
  changed();
}
let buf = '';
function onText(t) { buf += t; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) onLine(l); } if (buf.length > 4000) buf = ''; }

/* ---------- USB (Web Serial) ---------- */
let port = null, reader = null;
export async function connectUsb() {
  if (!navigator.serial) throw new Error('Ta przeglądarka nie ma Web Serial — użyj Chrome lub Edge');
  port = await navigator.serial.requestPort();
  await port.open({ baudRate: 115200 });
  DR.state = 'on'; DR.via = 'usb'; DR.name = 'ESP32 (USB)'; DR.err = null; changed();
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
  } else if (navigator.bluetooth) {
    webDev = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'MeSAR-RID' }], optionalServices: [NUS] });
    const srv = await webDev.gatt.connect();
    const ch = await (await srv.getPrimaryService(NUS)).getCharacteristic(NUS_TX);
    ch.addEventListener('characteristicvaluechanged', (e) => onText(dec.decode(e.target.value)));
    await ch.startNotifications();
    webDev.addEventListener('gattserverdisconnected', () => { DR.state = 'off'; changed(); });
    DR.name = webDev.name || 'MeSAR-RID';
  } else throw new Error('Brak Bluetooth w tej przeglądarce');
  DR.state = 'on'; DR.via = 'ble'; DR.err = null; changed();
}
export async function disconnectDrones() {
  try { if (reader) await reader.cancel(); if (port) await port.close(); } catch { /* nic */ }
  try { if (bleId && Ble) await Ble.disconnect(bleId); if (webDev && webDev.gatt.connected) webDev.gatt.disconnect(); } catch { /* nic */ }
  port = reader = null; bleId = webDev = null; DR.state = 'off'; changed();
}
/* odbiornik wpięty w serwer bazy (21.12.2026): aplikacja co 2 s pobiera listę; własny odbiornik (USB / Bluetooth) ma pierwszeństwo w opisie stanu */
export function fromServer(j) {
  if (!j || !j.jest) { if (DR.via === 'serwer') { DR.state = 'off'; DR.via = null; DR.hb = null; changed(); } return; }
  if (DR.state !== 'on') { DR.state = 'on'; DR.via = 'serwer'; DR.name = 'serwer bazy'; DR.err = null; }
  if (DR.via === 'serwer' && j.hb) DR.hb = { ...j.hb, at: Date.now() };
  for (const m of j.drony || []) onLine(JSON.stringify(m));
  changed();
}
export function clearDrones() { DR.list.clear(); nextNo = 1; changed(); }
/* usuń wybrane drony z listy (np. drony ćwiczenia po jego zakończeniu, 19.12.2026) */
export function removeDrones(fn) { let n = 0; for (const [k, d] of DR.list) if (fn(d)) { DR.list.delete(k); n++; } if (n) changed(); return n; }

/* ---------- ocena: wysokość względem limitu kategorii otwartej (120 m nad terenem) ---------- */
export const tooHigh = (d) => isFinite(d.h) && d.h > 120;
