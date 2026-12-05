/* MeSAR — źródła pozycji: GPS telefonu (także w tle, przy wygaszonym ekranie) i GPS radia Wio.
 *
 * Tryby (Menu → Pozycja):
 *  auto    — GPS Wio, gdy ma świeży fix; w przeciwnym razie GPS telefonu (domyślnie)
 *  wio     — tylko GPS Wio (telefon śledzi się w tle wyłącznie po to, by system nie uśpił aplikacji)
 *  telefon — tylko GPS telefonu
 *
 * W tle: w aplikacji natywnej używa wtyczki @capgo/background-geolocation
 * (Android — usługa pierwszoplanowa z powiadomieniem, iOS — tryb „location” w tle).
 * W przeglądarce działa zwykłe navigator.geolocation (tylko z włączonym ekranem).
 *
 * GPS Wio: co 10 s prośba o telemetrię „self” (CMD 39) — odpowiedź PUSH 0x8B zawiera dane LPP,
 * a w nich pozycję (typ 136) z rozdzielczością 0,0001° (~11 m). Zapytanie jest lokalne, nie zajmuje eteru.
 */
import { ble, send } from './ble.js';
import { session, S, ask, setSarVar } from './session.js';
import { Emitter, store } from './util.js';

export const gps = new Emitter(); // zdarzenia: fix ({lat, lon, alt, acc, src}), change
export const G = { mode: store.get('gpsMode', 'auto'), phone: null, wio: null, src: null, bg: false, wioGpsOn: null, err: null };

const CMD_TELEMETRY_REQ = 39, PUSH_TELEMETRY = 0x8b, CMD_GET_VARS = 40, CMD_SET_VAR = 41;
const WIO_FRESH_MS = 60000;
const now = () => Date.now();
const changed = () => gps.emit('change', G);

export function setMode(m) { G.mode = m; store.set('gpsMode', m); changed(); }

/* ---------- LPP (Cayenne) — rozmiary danych dla typów używanych przez MeshCore ---------- */
const LPP_SIZE = { 0: 1, 1: 1, 2: 2, 3: 2, 100: 4, 101: 2, 102: 1, 103: 2, 104: 1, 113: 6, 115: 2, 116: 2, 117: 2, 118: 4, 120: 1, 121: 2, 125: 2, 128: 2, 130: 4, 131: 4, 132: 2, 133: 4, 134: 6, 135: 3, 136: 9, 142: 1 };
const i24 = (b, i) => { const v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; return v & 0x800000 ? v - 0x1000000 : v; };
export function parseLpp(b) {
  const out = { gps: null, volt: null };
  for (let i = 0; i + 2 <= b.length;) {
    const ch = b[i], type = b[i + 1], n = LPP_SIZE[type];
    if (n == null || i + 2 + n > b.length) break;
    const d = i + 2;
    if (type === 136) {
      const lat = i24(b, d) / 1e4, lon = i24(b, d + 3) / 1e4, alt = i24(b, d + 6) / 100;
      if ((lat || lon) && !out.gps) out.gps = { lat, lon, alt, ch };
    } else if (type === 116 && out.volt == null) out.volt = ((b[d] << 8) | b[d + 1]) / 100;
    i = d + n;
  }
  return out;
}

/* ---------- wybór źródła ---------- */
function pick() {
  const t = now(), wioOk = G.wio && t - G.wio.at < WIO_FRESH_MS, phoneOk = G.phone && t - G.phone.at < WIO_FRESH_MS;
  let p = null;
  if (G.mode === 'telefon') p = G.phone;
  else if (G.mode === 'wio') p = wioOk ? G.wio : null;
  else p = wioOk ? G.wio : phoneOk ? G.phone : null;
  return p;
}
function emitFix(srcWas) {
  const p = pick();
  if (!p) return;
  G.src = p.src;
  if (p.src !== srcWas) changed();
  gps.emit('fix', p);
}

/* ---------- GPS telefonu ---------- */
const BG = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.BackgroundGeolocation;
let webWatch = null, started = false;
function onPhone(lat, lon, alt, acc, crs, spd) {
  const was = G.src;
  G.phone = { lat, lon, alt: alt || 0, acc: acc ?? null, crs: crs ?? null, spd: spd ?? null, at: now(), src: 'telefon' };
  toRadio(G.phone);
  if (G.mode !== 'wio') emitFix(was); else changed();
}
/* GPS telefonu → radio (firmware 0.11.0, zmienna sar_pos): radio w kieszeni albo plecaku nie widzi nieba, a liczy samo
 * strzałkę marszu, „do wozu”, „poza sektorem” i „SOS w pobliżu”. Co 5 s albo po 10 m ruchu; tylko w pamięci radia (bez zapisu do flasha).
 * Kurs tylko w ruchu (> 0,7 m/s), inaczej -1. W trybie „tylko GPS Wio” nie wysyłamy. Stare firmware odrzuca zmienną — bez skutków. */
let radioAt = 0, radioLat = 0, radioLon = 0;
function toRadio(p) {
  if (!S.connected || G.mode === 'wio' || p.acc == null || p.acc > 50) return;
  const t = now(), moved = Math.abs(p.lat - radioLat) + Math.abs(p.lon - radioLon) > 0.00009;
  if (t - radioAt < (moved ? 2000 : 5000)) return;
  radioAt = t; radioLat = p.lat; radioLon = p.lon;
  const crs = p.crs != null && p.crs >= 0 && p.spd != null && p.spd > 0.7 ? Math.round(p.crs) % 360 : -1;
  setSarVar('sar_pos', `${Math.round(p.lat * 1e6)},${Math.round(p.lon * 1e6)},${Math.round(p.acc)},${crs}`).catch(() => {});
}
export async function startPhone() {
  if (started) return;
  started = true;
  const P = BG();
  if (P) {
    try {
      await P.start({
        backgroundTitle: 'MeSAR — akcja',
        backgroundMessage: 'Pozycja wysyłana do dowódcy także przy wygaszonym ekranie',
        requestPermissions: true,
        stale: false,
        distanceFilter: 0,
        locationLog: true, // ślad zapisany natywnie — do raportu po akcji
      }, (l, e) => {
        if (e) { G.err = e.code === 'NOT_AUTHORIZED' ? 'Brak zgody na lokalizację „Zawsze”' : e.message; changed(); return; }
        if (l) onPhone(l.latitude, l.longitude, l.altitude, l.accuracy, l.bearing, l.speed);
      });
      G.bg = true; G.err = null; changed();
      return;
    } catch (e) { G.err = e.message; started = false; changed(); }
  }
  if (!navigator.geolocation) return;
  webWatch = navigator.geolocation.watchPosition(
    (p) => onPhone(p.coords.latitude, p.coords.longitude, p.coords.altitude, p.coords.accuracy, p.coords.heading, p.coords.speed),
    (e) => { G.err = e.code === 1 ? 'Brak zgody na lokalizację' : 'GPS: ' + e.message; changed(); },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
}
export async function stopPhone() {
  started = false;
  const P = BG();
  if (P && G.bg) { try { await P.stop(); } catch {} G.bg = false; }
  if (webWatch != null) { navigator.geolocation.clearWatch(webWatch); webWatch = null; }
  changed();
}
/* otwiera ustawienia systemowe aplikacji (gdy trzeba zmienić zgodę na „Zawsze”) */
export async function openSettings() { try { await BG()?.openSettings(); } catch {} }

/* ---------- GPS radia Wio ---------- */
ble.on('frame', (b) => {
  if (b[0] !== PUSH_TELEMETRY || b.length < 8) return;
  const { gps: g } = parseLpp(b.subarray(8));
  if (!g) { if (G.wio) changed(); return; }
  const was = G.src;
  G.wio = { lat: g.lat, lon: g.lon, alt: g.alt, acc: 11, at: now(), src: 'wio' };
  if (G.mode !== 'telefon') emitFix(was); else changed();
});
let wioTimer = null;
async function pollWio() {
  if (!S.connected || G.mode === 'telefon') return;
  try { await send(Uint8Array.of(CMD_TELEMETRY_REQ, 0, 0, 0)); } catch {}
}
/* sprawdza, czy GPS w radiu jest włączony (zmienna „gps”); na życzenie włącza go */
export async function checkWioGps() {
  try {
    const b = await ask(Uint8Array.of(CMD_GET_VARS), [21, 1], 3000);
    if (b[0] !== 21) { G.wioGpsOn = null; changed(); return null; }
    const txt = new TextDecoder().decode(b.subarray(1));
    const m = /(?:^|,)gps:([^,]*)/.exec(txt);
    G.wioGpsOn = m ? m[1].trim() === '1' : null; // null — radio bez modułu GPS
    changed();
    return G.wioGpsOn;
  } catch { return null; }
}
export async function enableWioGps() {
  const r = await ask(new Uint8Array([CMD_SET_VAR, ...new TextEncoder().encode('gps:1')]), [0, 1], 3000);
  if (r[0] !== 0) throw new Error('Radio nie przyjęło ustawienia GPS');
  G.wioGpsOn = true; changed();
}
session.on('ready', () => { checkWioGps(); pollWio(); });
ble.on('state', (s) => {
  clearInterval(wioTimer); wioTimer = null;
  if (s === 'on') wioTimer = setInterval(pollWio, 10000);
  else { G.wioGpsOn = null; changed(); }
});

/* źródło i wiek ostatniej pozycji — do paska stanu */
export function status() {
  const p = pick();
  if (!p) return { text: G.mode === 'wio' ? 'Brak fixa GPS w radiu LoRa' : 'Szukam GPS…', ok: false };
  const age = Math.round((now() - p.at) / 1000);
  return { text: `${p.src === 'wio' ? 'GPS LoRa' : 'GPS telefonu'}${G.bg && p.src === 'telefon' ? ' (w tle)' : ''} · ${age} s`, ok: age < 30 };
}
