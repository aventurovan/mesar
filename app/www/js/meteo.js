/* MeSAR — warunki dla lotów BSP i prognoza godzinowa (Open-Meteo, model najlepszy dla punktu, bez klucza).
 * Wiatr na 10/80/120 m, porywy (10 m, wyżej szacowane współczynnikiem porywistości), widoczność, zachmurzenie niskie,
 * podstawa chmur (spread temperatury i punktu rosy × 125 m), izoterma 0°C, oblodzenie (szacunek), opad.
 * Ocena lot / ograniczenia / nie lot jest orientacyjna — decyduje operator wg instrukcji swojego drona. */
import { store } from './util.js';

const nat = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
async function getJson(url) {
  if (nat()) { const r = await window.Capacitor.Plugins.CapacitorHttp.get({ url, responseType: 'json' }); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
}
const H = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'precipitation', 'precipitation_probability', 'weather_code',
  'cloud_cover', 'cloud_cover_low', 'visibility', 'freezing_level_height', 'wind_speed_10m', 'wind_speed_80m', 'wind_speed_120m', 'wind_direction_10m', 'wind_direction_120m', 'wind_gusts_10m'];

let last = store.get('meteo', null);
export const lastMeteo = () => last;

export async function loadMeteo(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=${H.join(',')}&wind_speed_unit=ms&timezone=auto&forecast_days=3&past_hours=48`;
  try {
    const j = await getJson(url);
    const h = j.hourly, rows = h.time.map((t, i) => { const o = { t: new Date(t).getTime() }; for (const k of H) o[k] = h[k]?.[i] ?? null; return o; });
    last = { at: Date.now(), lat, lon, elev: j.elevation, rows, err: null };
  } catch (e) { last = { ...(last || {}), at: Date.now(), err: 'Brak danych Open-Meteo: ' + e.message }; }
  store.set('meteo', last);
  return last;
}

/* wiersz dla bieżącej godziny */
export function nowRow(m = last) { if (!m || !m.rows) return null; const t = Date.now(); let best = m.rows[0]; for (const r of m.rows) if (r.t <= t) best = r; return best; }
export const next = (m = last, n = 12) => (m && m.rows ? m.rows.filter((r) => r.t > Date.now() - 3600e3).slice(0, n) : []);

/* parametry lotu i ocena; progi orientacyjne dla dronów kategorii otwartej (DJI: odporność na wiatr ok. 10–12 m/s) */
export function bsp(r) {
  if (!r) return null;
  const w10 = r.wind_speed_10m, w120 = r.wind_speed_120m ?? r.wind_speed_80m ?? w10, w80 = r.wind_speed_80m ?? w10;
  const gf = w10 > 0.5 && r.wind_gusts_10m != null ? Math.min(2.5, r.wind_gusts_10m / w10) : 1.5;
  const gust120 = w120 != null ? w120 * gf : null;
  const base = r.temperature_2m != null && r.dew_point_2m != null ? Math.max(0, Math.round((r.temperature_2m - r.dew_point_2m) * 125)) : null;
  const t120 = r.temperature_2m != null ? r.temperature_2m - 0.78 : null; // gradient 6,5°C/km
  const icing = t120 != null && t120 <= 3 && t120 >= -12 && ((r.relative_humidity_2m ?? 0) >= 85 || (base != null && base <= 150) || (r.precipitation ?? 0) > 0);
  const vis = r.visibility; // m
  const why = [];
  let lvl = 0; // 0 dobre, 1 ograniczenia, 2 nie lot
  const up = (l, t) => { lvl = Math.max(lvl, l); why.push(t); };
  if (w120 >= 12 || gust120 >= 15) up(2, `wiatr na 120 m ${w120?.toFixed(1)} m/s, porywy ~${gust120?.toFixed(0)} m/s`);
  else if (w120 >= 8 || gust120 >= 11) up(1, `wiatr na 120 m ${w120?.toFixed(1)} m/s, porywy ~${gust120?.toFixed(0)} m/s`);
  if (vis != null && vis < 1000) up(2, `widoczność ${Math.round(vis)} m`); else if (vis != null && vis < 3000) up(1, `widoczność ${(vis / 1000).toFixed(1)} km`);
  if (icing) up(2, 'możliwe oblodzenie (zimno i wilgotno na wysokości lotu)');
  if ((r.precipitation ?? 0) >= 1) up(2, `opad ${r.precipitation} mm/h`); else if ((r.precipitation ?? 0) > 0) up(1, `słaby opad ${r.precipitation} mm/h`);
  if (base != null && base < 150) up(1, `niska podstawa chmur ~${base} m`);
  if (r.temperature_2m != null && r.temperature_2m < -10) up(1, `mróz ${r.temperature_2m.toFixed(0)}°C — krótszy czas na baterii`);
  return { w10, w80, w120, gust10: r.wind_gusts_10m, gust120, dir: r.wind_direction_10m, base, t120, icing, vis, freeze: r.freezing_level_height, lvl, why };
}
export const BSP_LVL = [['DOBRE', 'ok'], ['OGRANICZENIA', 'warn'], ['NIE LOT', 'bad']];
const WMO = { 0: 'bezchmurnie', 1: 'prawie bezchmurnie', 2: 'częściowe zachmurzenie', 3: 'pochmurno', 45: 'mgła', 48: 'mgła szadziowa', 51: 'mżawka', 53: 'mżawka', 55: 'gęsta mżawka', 56: 'marznąca mżawka', 57: 'marznąca mżawka', 61: 'słaby deszcz', 63: 'deszcz', 65: 'silny deszcz', 66: 'marznący deszcz', 67: 'marznący deszcz', 71: 'słaby śnieg', 73: 'śnieg', 75: 'silny śnieg', 77: 'ziarna lodowe', 80: 'przelotny deszcz', 81: 'przelotny deszcz', 82: 'ulewa', 85: 'przelotny śnieg', 86: 'przelotny śnieg', 95: 'burza', 96: 'burza z gradem', 99: 'burza z gradem' };
export const wmo = (c) => WMO[c] ?? '';
