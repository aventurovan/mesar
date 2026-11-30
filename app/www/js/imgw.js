/* MeSAR — warunki dla dowódcy: dane IMGW-PIB (danepubliczne.imgw.pl), ostrzeżenia meteo dla powiatu,
 * słońce (wschód, zachód, zmierzch cywilny) liczone w telefonie.
 * Dane: najbliższa stacja automatyczna IMGW (temperatura, wiatr, porywy, opad 10 min, wilgotność),
 * powiat z usługi ULDK GUGiK (do ostrzeżeń). Ostatni wynik zostaje w pamięci, więc offline widać ostatni odczyt. */
import { store, distBearing } from './util.js';

const API = 'https://danepubliczne.imgw.pl/api/data';
const nat = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
async function getJson(url) {
  if (nat()) { const r = await window.Capacitor.Plugins.CapacitorHttp.get({ url, responseType: 'json' }); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
}
async function getText(url) {
  if (nat()) { const r = await window.Capacitor.Plugins.CapacitorHttp.get({ url, responseType: 'text' }); return String(r.data); }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text();
}
const num = (v) => (v == null || v === '' ? null : Number(v));

export async function loadConditions(lat, lon) {
  const out = { at: Date.now(), lat, lon, station: null, warnings: [], county: null, err: null };
  try {
    const st = await getJson(`${API}/meteo`);
    let best = null;
    for (const s of st) {
      const la = num(s.lat), lo = num(s.lon); if (la == null || lo == null) continue;
      const d = distBearing({ lat, lon }, { lat: la, lon: lo }).dist;
      if (num(s.temperatura_powietrza) == null && num(s.wiatr_srednia_predkosc) == null) continue;
      if (!best || d < best.d) best = { s, d };
    }
    if (best) {
      const s = best.s;
      out.station = {
        name: s.nazwa_stacji, dist: best.d, alt: num(s.wysokosc_npm),
        temp: num(s.temperatura_powietrza), tempAt: s.temperatura_powietrza_data,
        ground: num(s.temperatura_gruntu), wind: num(s.wiatr_srednia_predkosc), gust: num(s.wiatr_poryw_10min) ?? num(s.wiatr_predkosc_maksymalna),
        dir: num(s.wiatr_kierunek), hum: num(s.wilgotnosc_wzgledna), rain10: num(s.opad_10min),
      };
    }
  } catch (e) { out.err = 'Stacje IMGW: ' + e.message; }
  try {
    // powiat (TERYT 4 cyfry) z ULDK GUGiK: „0\n2402011|bielski”
    const t = await getText(`https://uldk.gugik.gov.pl/?request=GetCountyByXY&xy=${lon},${lat},4326&result=teryt,name`);
    const m = /(\d{4})\|([^\n]+)/.exec(t);
    if (m) out.county = { teryt: m[1], name: m[2].trim() };
  } catch { /* bez powiatu */ }
  try {
    const w = await getJson(`${API}/warningsmeteo`);
    out.warnings = (Array.isArray(w) ? w : []).filter((x) => !out.county || (x.teryt || []).includes(out.county.teryt))
      .filter((x) => !out.county ? false : true)
      .map((x) => ({ name: x.nazwa_zdarzenia, level: x.stopien, prob: x.prawdopodobienstwo, from: x.obowiazuje_od, to: x.obowiazuje_do, text: x.tresc }));
  } catch (e) { out.err = (out.err ? out.err + '; ' : '') + 'Ostrzeżenia: ' + e.message; }
  store.set('conditions', out);
  return out;
}
export const lastConditions = () => store.get('conditions', null);

/* odczuwalna (wind chill, wzór kanadyjski; dla T ≤ 10 °C i wiatru > 4,8 km/h) */
export function windChill(t, ms) {
  if (t == null || ms == null) return null;
  const v = ms * 3.6;
  if (t > 10 || v <= 4.8) return t;
  return 13.12 + 0.6215 * t - 11.37 * v ** 0.16 + 0.3965 * t * v ** 0.16;
}
export const dirName = (d) => (d == null ? '—' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8]);

/* słońce: wschód, zachód i koniec zmierzchu cywilnego (−6°) */
export function sunInfo(lat, lon, d = new Date()) {
  const r = Math.PI / 180, sin = (x) => Math.sin(x * r), cos = (x) => Math.cos(x * r);
  const n = Math.ceil(d.getTime() / 864e5 + 2440587.5 - 2451545 + 0.0008), js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * js) % 360, C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const lam = (M + C + 282.9372) % 360, jt = 2451545 + js + 0.0053 * sin(M) - 0.0069 * sin(2 * lam);
  const decl = Math.asin(sin(lam) * sin(23.44)) / r;
  const at = (h) => { const cw = (sin(h) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl)); if (Math.abs(cw) > 1) return null; const w = Math.acos(cw) / r; return [(jt - w / 360 - 2440587.5) * 864e5, (jt + w / 360 - 2440587.5) * 864e5]; };
  const s = at(-0.833), c = at(-6);
  return { rise: s && s[0], set: s && s[1], dawn: c && c[0], dusk: c && c[1] };
}
