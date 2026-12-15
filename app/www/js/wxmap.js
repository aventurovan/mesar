/* MeSAR — pogoda na mapie dowódcy w stylu Windy (makieta docs/makiety/pogoda, zaakceptowana 11.12.2026).
 * Siatka prognozy godzinowej (Open-Meteo, bez klucza) 9×7 punktów wokół akcji (ok. 80×65 km), −6 h … +48 h, modele ICON (DWD: D2 2,2 km do ok. 18,5°E, dalej ICON-EU 7 km — sam icon_d2 nie obejmuje Beskidów) / ECMWF / GFS.
 * Kolorowe pole (wiatr, porywy, opady, temperatura, chmury, burze z CAPE) + cząstki wiatru na kanwie nad mapą, oś czasu z odtwarzaniem,
 * meteogram w punkcie (z porównaniem trzech modeli), ostrzeżenia liczone dla miejsca akcji. Ostatnia siatka zostaje w pamięci (bez internetu).
 * Bez internetu w aplikacji serwowanej z serwera bazy: to samo zapytanie idzie do /api/wx/v1/forecast na serwerze bazy
 * (pośrednik Open-Meteo z pamięcią podręczną przez łącze LTE — docs/serwer-bazy/POGODA.md). */
import { store } from './util.js';

const nat = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
async function getJson(url) {
  if (nat()) { const r = await window.Capacitor.Plugins.CapacitorHttp.get({ url, responseType: 'json' }); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; }
  try { return await get(url); }
  catch (e) {
    const b = baseUrl(url); if (!b) throw e;
    return get(b);
  }
}
async function get(url) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
/* aplikacja z serwera bazy (nie z *.mesar.pl, nie z pliku testów) → ten sam adres Open-Meteo przez pośrednika bazy */
export function baseUrl(url, loc = location) {
  if (!/^https?:$/.test(loc.protocol) || /(^|\.)mesar\.pl$/.test(loc.hostname) || !url.startsWith('https://api.open-meteo.com/v1/forecast')) return null;
  return loc.origin + '/api/wx/v1/forecast' + url.slice(url.indexOf('?'));
}
export const MODELS = { icon_seamless: 'ICON · 2,2–7 km', ecmwf_ifs025: 'ECMWF · 9 km', gfs_seamless: 'GFS · 13 km' };
const VARS = ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation', 'temperature_2m', 'cloud_cover', 'cape'];
const KEYS = ['spd', 'dir', 'gust', 'pr', 'tmp', 'cl', 'cape'];
const NX = 9, NY = 7, DLON = 0.14, DLAT = 0.1;   // siatka akcji: punkt co ok. 10 km

/* ---------- dane ---------- */
export async function loadGrid(lat, lon, model = 'icon_seamless') {
  const lat0 = +(lat - (DLAT * (NY - 1)) / 2).toFixed(3), lon0 = +(lon - (DLON * (NX - 1)) / 2).toFixed(3);
  const g = await fetchGrid(lat0, lon0, NX, NY, DLAT, DLON, model);
  g.c = [lat, lon]; store.set('wxGrid', g);
  return g;
}
/* siatka regionalna — gdy widok wychodzi poza obszar akcji (mapa oddalona); 12×9 punktów na cały widok, rzadsze */
const RX = 12, RY = 9;
export async function loadRegion(b, model) {
  const dlon = +((b.e - b.w) / (RX - 1)).toFixed(4), dlat = +((b.n - b.s) / (RY - 1)).toFixed(4);
  const g = await fetchGrid(+b.s.toFixed(3), +b.w.toFixed(3), RX, RY, dlat, dlon, model);
  store.set('wxGridR', g);
  return g;
}
async function fetchGrid(lat0, lon0, nx, ny, dlat, dlon, model) {
  const la = [], lo = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { la.push((lat0 + j * dlat).toFixed(3)); lo.push((lon0 + i * dlon).toFixed(3)); }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${la.join(',')}&longitude=${lo.join(',')}&hourly=${VARS.join(',')}&models=${model}&wind_speed_unit=ms&timeformat=unixtime&past_hours=6&forecast_hours=48`;
  const j = await getJson(url), arr = Array.isArray(j) ? j : [j];
  const t = arr[0].hourly.time.map((s) => s * 1000), V = {};
  KEYS.forEach((k, n) => { V[k] = t.map((_, h) => arr.map((p) => { const v = p.hourly[VARS[n]][h]; return v == null ? null : Math.round(v * 10) / 10; })); });
  return { at: Date.now(), model, lat0, lon0, nx, ny, dlat, dlon, t, V };
}
export const cachedGrid = () => store.get('wxGrid', null);

/* wartość w punkcie (dwuliniowo w przestrzeni, liniowo w czasie); h — indeks godziny z ułamkiem */
export function sample(g, k, lat, lon, h) {
  const NX = g.nx || 9, NY = g.ny || 7, fx = (lon - g.lon0) / (g.dlon || DLON), fy = (lat - g.lat0) / (g.dlat || DLAT);
  if (fx < -0.5 || fy < -0.5 || fx > NX - 0.5 || fy > NY - 0.5) return null;
  const x = Math.max(0, Math.min(NX - 1.001, fx)), y = Math.max(0, Math.min(NY - 1.001, fy)), i = Math.floor(x), j = Math.floor(y), dx = x - i, dy = y - j;
  const h0 = Math.max(0, Math.min(g.t.length - 1, Math.floor(h))), h1 = Math.min(g.t.length - 1, h0 + 1), dh = Math.max(0, Math.min(1, h - h0));
  const at = (hh) => { const a = g.V[k][hh]; const v = (ii, jj) => a[jj * NX + ii] ?? 0; return v(i, j) * (1 - dx) * (1 - dy) + v(i + 1, j) * dx * (1 - dy) + v(i, j + 1) * (1 - dx) * dy + v(i + 1, j + 1) * dx * dy; };
  if (k === 'dir') {   // kierunek: przez składowe
    const vec = (hh) => { const a = g.V.dir[hh], s = g.V.spd[hh]; let u = 0, w = 0; for (const [ii, jj, wt] of [[i, j, (1 - dx) * (1 - dy)], [i + 1, j, dx * (1 - dy)], [i, j + 1, (1 - dx) * dy], [i + 1, j + 1, dx * dy]]) { const d = (a[jj * NX + ii] || 0) * Math.PI / 180, sp = s[jj * NX + ii] || 0; u += -Math.sin(d) * sp * wt; w += -Math.cos(d) * sp * wt; } return [u, w]; };
    const [u0, w0] = vec(h0), [u1, w1] = vec(h1), u = u0 + (u1 - u0) * dh, w = w0 + (w1 - w0) * dh;
    return ((Math.atan2(-u, -w) * 180) / Math.PI + 360) % 360;
  }
  return at(h0) + (at(h1) - at(h0)) * dh;
}
export const hourIdx = (g, ts = Date.now()) => { if (!g) return 0; const n = g.t.findIndex((x) => x > ts); return n <= 0 ? (n === 0 ? 0 : g.t.length - 1) : n - 1 + (ts - g.t[n - 1]) / (g.t[n] - g.t[n - 1]); };

/* ---------- kolory jak w Windy ---------- */
export const PAL = {
  wind: { k: 'spd', n: 'Wiatr', s: '10 m', u: 'm/s', st: [[0, [98, 113, 183]], [3, [57, 97, 159]], [6, [74, 148, 169]], [9, [77, 141, 123]], [12, [83, 165, 83]], [15, [195, 163, 38]], [18, [205, 99, 43]], [22, [180, 45, 75]], [28, [125, 40, 130]]], tk: [0, 5, 10, 15, 20, 25] },
  gust: { k: 'gust', n: 'Porywy', s: '', u: 'm/s', st: [[0, [98, 113, 183]], [5, [57, 97, 159]], [10, [77, 141, 123]], [15, [83, 165, 83]], [20, [195, 163, 38]], [25, [205, 99, 43]], [30, [180, 45, 75]], [40, [125, 40, 130]]], tk: [0, 10, 20, 30, 40] },
  rain: { k: 'pr', n: 'Opady', s: 'deszcz, śnieg', u: 'mm/h', st: [[0, [40, 40, 50, 0]], [0.2, [60, 110, 200, 0.45]], [1, [50, 150, 210]], [2, [60, 180, 110]], [4, [220, 200, 50]], [7, [230, 110, 40]], [10, [200, 40, 60]]], tk: [0, 1, 2, 4, 7, 10] },
  temp: { k: 'tmp', n: 'Temperatura', s: '2 m', u: '°C', st: [[-15, [120, 60, 180]], [-7, [70, 90, 200]], [0, [60, 160, 210]], [4, [70, 180, 140]], [8, [110, 190, 80]], [14, [210, 200, 60]], [20, [230, 140, 50]], [28, [210, 60, 50]]], tk: [-15, -7, 0, 7, 14, 21, 28] },
  cloud: { k: 'cl', n: 'Chmury', s: 'pokrycie', u: '%', st: [[0, [30, 40, 60, 0]], [40, [140, 150, 165, 0.35]], [70, [190, 195, 205, 0.6]], [100, [230, 232, 238, 0.8]]], tk: [0, 25, 50, 75, 100] },
  storm: { k: 'cape', n: 'Burze', s: 'energia CAPE', u: 'J/kg', st: [[0, [40, 40, 40, 0]], [100, [150, 150, 60, 0.3]], [400, [230, 200, 50]], [800, [235, 110, 40]], [1500, [210, 40, 60]], [2500, [150, 30, 150]]], tk: [0, 400, 800, 1500, 2500] },
};
export function col(p, v) {
  const s = p.st; if (v <= s[0][0]) return s[0][1]; if (v >= s[s.length - 1][0]) return s[s.length - 1][1];
  for (let i = 1; i < s.length; i++) if (v <= s[i][0]) { const f = (v - s[i - 1][0]) / (s[i][0] - s[i - 1][0]), a = s[i - 1][1], b = s[i][1]; return [0, 1, 2, 3].map((j) => (a[j] ?? 1) + ((b[j] ?? 1) - (a[j] ?? 1)) * f); }
  return s[0][1];
}

/* ---------- ostrzeżenia dla akcji (z siatki w promieniu ~10 km od akcji, najbliższe 24 h) ---------- */
const hh = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
export function alerts(g, lat, lon) {
  if (!g) return [];
  const out = [], h0 = Math.max(0, Math.floor(hourIdx(g))), hN = Math.min(g.t.length - 1, h0 + 24);
  const pts = [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.09], [0, -0.09]].map(([a, b]) => [lat + a, lon + b]);
  const series = (k, f = Math.max) => { const r = []; for (let h = h0; h <= hN; h++) r.push(f(...pts.map(([a, b]) => sample(g, k, a, b, h) ?? 0))); return r; };
  const win = (arr, test) => { const i = arr.findIndex(test); if (i < 0) return null; let e = i; while (e + 1 < arr.length && test(arr[e + 1])) e++; return [g.t[h0 + i], g.t[h0 + e] + 3600e3, Math.max(...arr.slice(i, e + 1))]; };
  const pr = series('pr'), tmp = series('tmp', Math.min), gust = series('gust'), spd = series('spd'), cape = series('cape');
  const w = win(pr, (v) => v >= 1);
  if (w) { const snow = tmp[Math.round((w[0] - g.t[h0]) / 3600e3)] < 1; out.push({ k: 'pr', f: w[0], c: '#3b82f6', b: `${snow ? 'Śnieg' : 'Opady'} nad akcją ${hh(w[0])}–${hh(w[1])}`, t: `do ${w[2].toFixed(1).replace('.', ',')} mm/h. Ślady i tropy mogą zniknąć — priorytet dla sektorów przy wodzie i ścieżkach.` }); }
  const gw = win(gust, (v) => v >= 15);
  if (gw) out.push({ k: 'gust', f: gw[0], c: '#ff6b6b', b: `Porywy do ${Math.round(gw[2])} m/s ${hh(gw[0])}–${hh(gw[1])}`, t: 'Na grzbietach silniej. Uwaga na łamiące się gałęzie.' });
  const dw = win(spd, (v) => v * 1.35 >= 12);
  if (dw) out.push({ k: 'dron', f: dw[0], c: '#ff6b6b', b: `Dron: wiatr na 120 m powyżej 12 m/s ${hh(dw[0])}–${hh(dw[1])}`, t: 'Szacunek z wiatru przy ziemi; lot wg limitów drona.' });
  const mn = Math.min(...tmp), mi = tmp.indexOf(mn);
  if (mn <= 2) out.push({ k: 'tmp', f: g.t[h0 + mi], c: '#a78bfa', b: `Spadek do ${Math.round(mn)} °C ok. ${hh(g.t[h0 + mi])}`, t: 'Rośnie ryzyko wychłodzenia — sprawdź model wychłodzenia w Warunkach.' });
  const sw = win(cape, (v) => v >= 600);
  if (sw) out.push({ k: 'cape', f: sw[0], c: '#f59e0b', b: `Możliwe burze ${hh(sw[0])}–${hh(sw[1])}`, t: `CAPE do ${Math.round(sw[2])} J/kg. Wycofaj zespoły z grzbietów i otwartego terenu.` });
  return out;
}

/* ---------- nakładka na mapie ---------- */
export const WX = { layer: store.get('wxLayer', 'wind'), model: ((m) => (m === 'icon_d2' ? 'icon_seamless' : m))(store.get('wxModel', 'icon_seamless')), h: null, play: false, g: cachedGrid(), gr: store.get('wxGridR', null), err: '', loading: false, cmp: false };
let host = null, fhost = null, mapRef = null, fld = null, prt = null, small = null, grid = null, GW = 0, GH = 0, P = [], raf = 0, playT = 0, dirty = true, hooks = {};
const $ = (s) => host && host.querySelector(s);

export function wxAttach(map, el, h = {}) {
  hooks = h;
  if (host && host.parentElement === el && mapRef === map) return;
  wxDetach(); mapRef = map;
  host = document.createElement('div'); host.className = 'wxov';
  host.innerHTML = `<div class="wxlyr"></div><div class="wxleg"></div>
    <div class="wxtl"><button class="wxpl" aria-label="Odtwarzaj prognozę">▶</button><div class="wxtr"><div class="wxdays"></div><div class="wxln"></div><div class="wxpast"></div><div class="wxnow"></div><div class="wxknob"></div></div><div class="wxmd"></div></div>`;
  el.appendChild(host);
  // pole i cząstki pod znacznikami mapy: MapLibre — zaraz za kanwą mapy; Leaflet — własna warstwa między podkładem a obiektami
  fhost = document.createElement('div'); fhost.className = 'wxfld';
  fhost.innerHTML = '<canvas class="wxf"></canvas><canvas class="wxp"></canvas>';
  if (map.gl) map.gl.getCanvas().after(fhost);
  else { const pane = map.getPane('wxPane') || map.createPane('wxPane'); pane.style.zIndex = 350; pane.style.pointerEvents = 'none'; pane.appendChild(fhost); }
  fld = fhost.querySelector('.wxf'); prt = fhost.querySelector('.wxp'); small = document.createElement('canvas');
  document.body.classList.add('wxon');
  $('.wxpl').onclick = () => { WX.play = !WX.play; $('.wxpl').textContent = WX.play ? '❚❚' : '▶'; };
  $('.wxtr').onclick = (e) => { if (!WX.g) return; const r = e.currentTarget.getBoundingClientRect(); WX.h = Math.max(0, Math.min(WX.g.t.length - 1, ((e.clientX - r.left) / r.width) * (WX.g.t.length - 1))); dirty = true; tl(); hooks.onHour && hooks.onHour(); };
  $('.wxlyr').onclick = (e) => { e.stopPropagation(); const b = e.target.closest('[data-wxl]'); if (!b) return; const k = b.dataset.wxl; if (k === 'radar') { hooks.radar && hooks.radar(); lyr(); return; } WX.layer = k; store.set('wxLayer', k); lyr(); dirty = true; };
  map.on('move', onMove); map.on('resize', onMove);
  lyr(); size(); tl(); ensure().then(region);
  raf = requestAnimationFrame(loop);
}
export function wxDetach() {
  if (!host) return;
  cancelAnimationFrame(raf); raf = 0;
  if (mapRef) { try { mapRef.off('move', onMove); mapRef.off('resize', onMove); } catch { /* mapa już zamknięta */ } }
  host.remove(); host = null; if (fhost) fhost.remove(); fhost = null; mapRef = null; P = []; document.body.classList.remove('wxon');
}
export const wxActive = () => !!host;
let regT = 0;
function onMove() { clearTimeout(regT); regT = setTimeout(region, 900); dirty = true; P = []; if (prt) prt.getContext('2d').clearRect(0, 0, prt.width, prt.height); }
function place() {   // Leaflet: warstwa przesuwa się z mapą — kanwa zawsze w lewym górnym rogu widoku
  if (fhost && mapRef && !mapRef.gl && window.L) L.DomUtil.setPosition(fhost, mapRef.containerPointToLayerPoint([0, 0]));
}
function size() {
  if (!host) return; const ct = mapRef.getContainer(), w = ct.clientWidth, h = ct.clientHeight; place();
  for (const c of [fld, prt]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  GW = Math.max(8, Math.ceil(w / 8)); GH = Math.max(8, Math.ceil(h / 8)); small.width = GW; small.height = GH; grid = new Float32Array(GW * GH * 2);
}
export const REFRESH_MS = 30 * 60e3;   // prognoza odświeżana sama co 30 min (13.12.2026; wcześniej po 3 h)
export async function ensure(force, center) {
  const c = center || (hooks.center ? hooks.center() : null); if (!c) return;
  const g = WX.g, far = !g || Math.abs(g.c[0] - c[0]) > 0.15 || Math.abs(g.c[1] - c[1]) > 0.2;
  if (!force && g && g.model === WX.model && !far && Date.now() - g.at < REFRESH_MS) return;
  if (WX.loading) return; WX.loading = true; WX.err = ''; hooks.onData && hooks.onData();
  try { WX.g = await loadGrid(c[0], c[1], WX.model); WX.h = null; } catch (e) { WX.err = navigator.onLine === false ? 'bez internetu — ostatnia zapisana prognoza' : 'nie udało się pobrać prognozy (' + e.message + ')'; }
  WX.loading = false; dirty = true; if (host) tl(); hooks.onData && hooks.onData();
}
/* ostrzeżenia, które zaczynają się w ciągu `ms` (albo już trwają) — do „Wymaga uwagi” */
export function soonAlerts(lat, lon, ms = 2 * 3600e3) {
  const now = Date.now();
  return alerts(WX.g, lat, lon).filter((a) => a.f != null && a.f <= now + ms).map((a) => ({ ...a, key: a.k + ':' + Math.floor(a.f / 3600e3) }));
}
export function setModel(m) { WX.model = m; store.set('wxModel', m); WX.gr = null; ensure(true).then(region); }

/* widok mapy w stopniach (cztery rogi — też przy obróconej mapie GL) */
function viewBox() {
  if (!mapRef) return null; const ct = mapRef.getContainer(), w = ct.clientWidth, h = ct.clientHeight; if (!w || !h) return null;
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map((p) => mapRef.containerPointToLatLng(p)).map((ll) => [ll.lat, ll.lng ?? ll.lon]);
  const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
  const c = mapRef.containerPointToLatLng([w / 2, h / 2]);
  return { s: Math.min(...la), n: Math.max(...la), w: Math.min(...lo), e: Math.max(...lo), cy: c.lat, cx: c.lng ?? c.lon };
}
const box = (g) => ({ s: g.lat0, n: g.lat0 + ((g.ny || NY) - 1) * (g.dlat || DLAT), w: g.lon0, e: g.lon0 + ((g.nx || NX) - 1) * (g.dlon || DLON) });
const inside = (v, b, tol) => v.s >= b.s - tol * (v.n - v.s) && v.n <= b.n + tol * (v.n - v.s) && v.w >= b.w - tol * (v.e - v.w) && v.e <= b.e + tol * (v.e - v.w);
/* po oddaleniu mapy: pobierz rzadszą siatkę na cały widok (akcja zostaje w gęstej siatce) */
export async function region() {
  const v = viewBox(); if (!v || !WX.g || regBusy) return;
  if (inside(v, box(WX.g), 0.15)) return;                                   // widok mieści się w obszarze akcji
  const gr = WX.gr, fresh = gr && gr.model === WX.model && Date.now() - gr.at < 3 * 3600e3;
  if (fresh && inside(v, box(gr), 0) && (box(gr).e - box(gr).w) < 3 * (v.e - v.w)) return;   // obecna siatka regionu wystarcza
  const mw = (v.e - v.w) * 0.25, mh = (v.n - v.s) * 0.25, cx = v.cx, cy = v.cy;   // środek ekranu (nie środek prostokąta — w Merkatorze przy dużym oddaleniu to nie to samo)
  const hw = Math.min(16, (v.e - v.w) / 2 + mw), hh = Math.min(10, (v.n - v.s) / 2 + mh);   // najwyżej ok. 32°×20° (Europa Środkowa)
  regBusy = true;
  try { WX.gr = await loadRegion({ s: Math.max(-80, cy - hh), n: Math.min(80, cy + hh), w: cx - hw, e: cx + hw }, WX.model); dirty = true; tl(); } catch { /* bez regionu — zostaje siatka akcji */ }
  regBusy = false;
}
let regBusy = false;
/* godzina siatki regionu odpowiadająca godzinie siatki akcji */
const rH = (h) => (WX.gr && WX.g ? h + (WX.g.t[0] - WX.gr.t[0]) / 3600e3 : h);
const smp = (k, lat, lon, h) => { const v = sample(WX.g, k, lat, lon, h); return v != null || !WX.gr ? v : sample(WX.gr, k, lat, lon, rH(h)); };
const curH = () => (WX.h == null ? hourIdx(WX.g) : WX.h);

function lyr() {
  const el = $('.wxlyr'); if (!el) return;
  el.innerHTML = Object.entries(PAL).map(([k, p]) => `<button data-wxl="${k}" class="${k === WX.layer ? 'on' : ''}"><small>${p.s}</small>${p.n}</button>`).join('')
    + `<button data-wxl="radar" class="${hooks.radarOn && hooks.radarOn() ? 'on' : ''}"><small>na żywo</small>Radar</button>`;
  const p = PAL[WX.layer], g = p.st;
  $('.wxleg').innerHTML = `<b>${p.n}</b> · ${p.u}<div class="bar" style="background:linear-gradient(90deg,${g.map(([v, c]) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${c[3] ?? 1}) ${(((v - g[0][0]) / (g[g.length - 1][0] - g[0][0])) * 100).toFixed(0)}%`).join(',')})"></div><div class="tk">${p.tk.map((t) => `<span>${t}</span>`).join('')}</div>`;
}
function tl() {
  if (!host) return; const g = WX.g, md = $('.wxmd');
  if (!g) { md.innerHTML = WX.loading ? 'pobieram prognozę…' : WX.err || 'brak prognozy'; return; }
  const n = g.t.length - 1, x = (i) => (i / n) * 100, now = hourIdx(g), h = curH();
  const days = []; let d0 = 0; for (let i = 1; i <= n; i++) if (new Date(g.t[i]).getDate() !== new Date(g.t[i - 1]).getDate() || i === n) { days.push([d0, i]); d0 = i; }
  $('.wxdays').innerHTML = days.map(([a, b]) => `<div style="width:${x(b) - x(a)}%">${new Date(g.t[a]).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' })}</div>`).join('');
  $('.wxnow').style.left = x(now) + '%'; $('.wxpast').style.width = x(now) + '%';
  const k = $('.wxknob'), ts = g.t[0] + h * 3600e3, dh = Math.round(h - now);
  k.style.left = x(h) + '%'; k.textContent = new Date(ts).toLocaleString('pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) + (dh === 0 ? ' · teraz' : dh > 0 ? ` · +${dh} h` : ` · ${dh} h`);
  const v = viewBox(), reg = WX.gr && v && !inside(v, box(g), 0.15) ? ` · poza akcją co ~${Math.round(WX.gr.dlat * 111)} km` : '';
  md.innerHTML = `${MODELS[g.model] || g.model}${reg}<br><span>${WX.err ? WX.err : 'z ' + new Date(g.at).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>`;
}
function draw() {
  size(); const g = WX.g; const fx = fld.getContext('2d'); fx.clearRect(0, 0, fld.width, fld.height);
  if (!g || !mapRef) return;
  const p = PAL[WX.layer], sx = small.getContext('2d'), id = sx.createImageData(GW, GH), h = curH();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const ll = mapRef.containerPointToLatLng([(i + 0.5) * (fld.width / GW), (j + 0.5) * (fld.height / GH)]);
    const lat = ll.lat, lon = ll.lng ?? ll.lon, v = smp(p.k, lat, lon, h), o = (j * GW + i) * 4, k = (j * GW + i) * 2;
    if (v == null) { id.data[o + 3] = 0; grid[k] = grid[k + 1] = 0; continue; }
    const c = col(p, v); id.data[o] = c[0]; id.data[o + 1] = c[1]; id.data[o + 2] = c[2]; id.data[o + 3] = 255 * (c[3] ?? 1) * 0.6;
    const s = smp('spd', lat, lon, h), d = (smp('dir', lat, lon, h) * Math.PI) / 180;
    grid[k] = -Math.sin(d) * s; grid[k + 1] = Math.cos(d) * s;   // ekran: x w prawo, y w dół (wiatr „skąd” → ruch „dokąd”)
  }
  sx.putImageData(id, 0, 0); fx.imageSmoothingEnabled = true; fx.drawImage(small, 0, 0, fld.width, fld.height);
}
const WIND = new Set(['wind', 'gust']);
const DAY = () => document.documentElement.dataset.theme === 'dzien';
function particles() {
  const c = prt.getContext('2d'), W = prt.width, H = prt.height; if (!W || !WX.g) return;
  if (!WIND.has(WX.layer)) { if (P.length) { c.clearRect(0, 0, W, H); P = []; } return; }   // smugi wiatru tylko przy Wietrze i Porywach
  if (!P.length) P = Array.from({ length: Math.min(3000, Math.round((W * H) / 450)) }, () => ({ x: Math.random() * W, y: Math.random() * H, a: Math.random() * 80 }));
  c.globalCompositeOperation = 'destination-in'; c.fillStyle = 'rgba(0,0,0,0.9)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  c.strokeStyle = DAY() ? 'rgba(20,20,20,0.7)' : 'rgba(255,255,255,0.75)'; c.lineWidth = 1.1; c.beginPath();   // motyw dzienny: ciemne smugi na jasnej mapie
  for (const q of P) {
    const i = Math.min(GW - 1, Math.max(0, ((q.x / W) * GW) | 0)), j = Math.min(GH - 1, Math.max(0, ((q.y / H) * GH) | 0)), k = (j * GW + i) * 2;
    const nx = q.x + grid[k] * 0.5, ny = q.y + grid[k + 1] * 0.5;
    c.moveTo(q.x, q.y); c.lineTo(nx, ny); q.x = nx; q.y = ny; q.a++;
    if (q.a > 90 || nx < 0 || ny < 0 || nx > W || ny > H) { q.x = Math.random() * W; q.y = Math.random() * H; q.a = 0; }
  }
  c.stroke();
}
let lastDraw = 0;
function loop(t) {
  if (!host) return; raf = requestAnimationFrame(loop);
  if (!host.isConnected) { wxDetach(); return; }
  if (WX.play && WX.g && t - playT > 600) { playT = t; WX.h = (curH() + 1) % WX.g.t.length; dirty = true; tl(); hooks.onHour && hooks.onHour(); }
  if (dirty && t - lastDraw > 120) { dirty = false; lastDraw = t; draw(); }
  if (!document.hidden) particles();
}

/* ---------- meteogram w punkcie ---------- */
export async function meteogram(lat, lon, title) {
  if (!host || !mapRef) return;
  host.querySelectorAll('.wxpop').forEach((e) => e.remove());
  const pt = mapRef.latLngToContainerPoint([lat, lon]), W = 492, H = 150, L = 34;
  const pop = document.createElement('div'); pop.className = 'wxpop';
  const left = pt.x + 16 + 540 > host.clientWidth - 200 ? Math.max(10, pt.x - 556) : pt.x + 16;
  pop.style.left = left + 'px'; pop.style.top = Math.min(host.clientHeight - 330, Math.max(60, pt.y - 250)) + 'px';
  pop.innerHTML = `<div class="h">${title}<span>48 h</span><label><input type="checkbox" class="wxcmp" ${WX.cmp ? 'checked' : ''}> porównaj modele</label><button aria-label="Zamknij">✕</button></div><canvas width="${W}" height="${H}"></canvas><div class="row"></div>`;
  host.appendChild(pop);
  pop.querySelector('button').onclick = () => pop.remove();
  pop.querySelector('.wxcmp').onchange = (e) => { WX.cmp = e.target.checked; meteogram(lat, lon, title); };
  const c = pop.querySelector('canvas').getContext('2d'), g = WX.g;
  const fromGrid = () => { if (!g) return null; const h0 = Math.max(0, Math.floor(hourIdx(g))), n = Math.min(48, g.t.length - h0); return Array.from({ length: n }, (_, i) => ({ t: g.t[h0 + i], tmp: sample(g, 'tmp', lat, lon, h0 + i), pr: sample(g, 'pr', lat, lon, h0 + i), spd: sample(g, 'spd', lat, lon, h0 + i), gust: sample(g, 'gust', lat, lon, h0 + i), dir: sample(g, 'dir', lat, lon, h0 + i) })); };
  let d = fromGrid(), cmp = null;
  if (WX.cmp) {
    try {
      const ms = Object.keys(MODELS), j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=temperature_2m&models=${ms.join(',')}&timeformat=unixtime&forecast_hours=48`);
      cmp = ms.map((m) => j.hourly['temperature_2m_' + m] || []);
    } catch { cmp = null; }
  }
  if (!d || !d.length || d.some((r) => r.tmp == null)) { pop.querySelector('.row').textContent = 'Punkt poza obszarem prognozy — przesuń akcję albo odśwież prognozę.'; return; }
  const n = d.length - 1, X = (h) => L + (h / n) * (W - L - 6), all = d.map((r) => r.tmp).concat(cmp ? cmp.flat().filter((v) => v != null) : []);
  const tmin = Math.min(...all) - 1, tmax = Math.max(...all) + 1, Y = (t) => 10 + (1 - (t - tmin) / (tmax - tmin)) * 80;
  const day = DAY(); c.fillStyle = day ? '#f2f2f2' : '#151515'; c.fillRect(0, 0, W, H);
  d.forEach((r, h) => { if (new Date(r.t).getHours() % 6 === 0) { c.strokeStyle = day ? '#cfcfcf' : '#2a2a2a'; c.beginPath(); c.moveTo(X(h), 6); c.lineTo(X(h), 120); c.stroke(); c.fillStyle = day ? '#3d3d3d' : '#888'; c.font = '10px Inter, sans-serif'; c.fillText(String(new Date(r.t).getHours()).padStart(2, '0'), X(h) - 6, 146); } });
  d.forEach((r, h) => { if (r.pr > 0.1) { c.fillStyle = '#3b82f6'; const bh = Math.min(30, r.pr * 5); c.fillRect(X(h) - 3, 120 - bh, 6, bh); } });
  if (cmp) (day ? [['#1f6fd1', 1], ['#7c3aed', 2]] : [['#9ccaff', 1], ['#c4b5fd', 2]]).forEach(([cc, m]) => { c.strokeStyle = cc; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.beginPath(); (cmp[m] || []).forEach((v, h) => { if (v == null || h > n) return; h ? c.lineTo(X(h), Y(v)) : c.moveTo(X(h), Y(v)); }); c.stroke(); c.setLineDash([]); });
  c.strokeStyle = '#ff9b4a'; c.lineWidth = 2; c.beginPath(); d.forEach((r, h) => (h ? c.lineTo(X(h), Y(r.tmp)) : c.moveTo(X(h), Y(r.tmp)))); c.stroke();
  c.fillStyle = '#ff9b4a'; c.font = 'bold 10px Inter, sans-serif'; c.fillText(Math.round(tmax - 1) + '°', 4, Y(tmax - 1) + 4); c.fillText(Math.round(tmin + 1) + '°', 4, Y(tmin + 1) + 4);
  d.forEach((r, h) => { if (h % 3) return; const cc = col(PAL.wind, r.spd); c.save(); c.translate(X(h), 132); c.rotate((r.dir * Math.PI) / 180 + Math.PI); c.fillStyle = `rgb(${cc[0] | 0},${cc[1] | 0},${cc[2] | 0})`; c.beginPath(); c.moveTo(0, -7); c.lineTo(4, 5); c.lineTo(0, 2); c.lineTo(-4, 5); c.closePath(); c.fill(); c.restore(); });
  const mx = Math.max(...d.map((r) => r.gust)), tot = d.reduce((a, r) => a + r.pr, 0);
  pop.querySelector('.row').innerHTML = `<span>temp. <b>${Math.round(Math.min(...d.map((r) => r.tmp)))}…${Math.round(Math.max(...d.map((r) => r.tmp)))} °C</b></span><span>porywy max <b>${Math.round(mx)} m/s</b></span><span>opady 48 h <b>${tot.toFixed(0)} mm</b></span><span>wiatr na 120 m teraz ~<b>${Math.round(d[0].spd * 1.35)} m/s</b></span>`
    + (cmp ? '<span style="width:100%"><b style="color:#ff9b4a">—</b> ' + (MODELS[g.model] || '') + ' · <b style="color:#9ccaff">- -</b> ECMWF · <b style="color:#c4b5fd">- -</b> GFS</span>' : '');
}
