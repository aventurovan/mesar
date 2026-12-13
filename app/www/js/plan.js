/* MeSAR — planowanie poszukiwań, etap P1 (docs/PLANOWANIE.md, 13.12.2026).
 *
 * - Źródło planu: MeSAR / SARIA / SARIA z zapasem. W akcji zawsze działa jedno źródło (effSrc).
 * - Wspólny model planu: ten sam kształt co plan z SARIA (GeoJSON FeatureCollection, properties.kind = pls | zone),
 *   plus pola MeSAR w `mesar` (profil, pilność, źródło pierścieni), których SARIA nie musi rozumieć.
 * - Kategoria zachowania: podpowiedź z wywiadu (wiek, zdrowie, cel wyjścia); dowódca zawsze może ją zmienić.
 * - Pilność: skala czynników 1–3 jak w znanej tabeli pilności poszukiwań (niższa suma = pilniej), z wyjaśnieniem.
 * Bez DOM — liczone tu, rysowane w app.js. Test: app/tests/plan.test.mjs. */
import { PROFILES, RING_PCT } from './isrid.js';

export const PLAN_SRC = [['mesar', 'MeSAR'], ['saria', 'SARIA'], ['zapas', 'SARIA z zapasem']];
export const SRC_TXT = Object.fromEntries(PLAN_SRC);
export const STALE_MS = 10 * 60e3;   // plan z SARIA starszy niż 10 min przy braku odpowiedzi = SARIA niedostępna

/* które źródło liczy plan teraz: src = ustawienie dowódcy; sa = stan SARIA { on, plan, at, err } */
export function effSrc(src, sa, now = Date.now()) {
  if (src === 'mesar') return { src: 'mesar', fallback: false, why: '' };
  const ok = sa.on && sa.plan && !sa.err && now - (sa.at || 0) < STALE_MS;
  const why = !sa.on ? 'SARIA nie jest połączona' : !sa.plan ? 'brak planu z SARIA' : sa.err ? 'SARIA nie odpowiada' : 'SARIA nie odpowiada od ponad 10 min';
  if (src === 'saria') return { src: 'saria', fallback: false, why: ok ? '' : why, stale: !ok };
  return ok ? { src: 'saria', fallback: false, why: '' } : { src: 'mesar', fallback: true, why };
}

/* ---------- wspólny model planu (jak kontrakt SARIA↔MeSAR) ---------- */
export function mesarPlan({ lkp, profile, terrain, own, rings, urg, w = {}, version = 1, now = Date.now() }) {
  const features = [];
  if (lkp) {
    features.push({ type: 'Feature', id: 'pls', geometry: { type: 'Point', coordinates: [lkp.lon, lkp.lat] }, properties: { kind: 'pls', last_seen_at: w.lkpTime || null } });
    rings.forEach((r, i) => features.push({ type: 'Feature', id: 'zone-' + RING_PCT[i], geometry: { type: 'Point', coordinates: [lkp.lon, lkp.lat] },
      properties: { kind: 'zone', percentile: RING_PCT[i], radius_m: r, source: own ? 'own' : 'isrid' } }));
  }
  return {
    type: 'FeatureCollection', source: 'mesar', plan_version: version, generated_at: new Date(now).toISOString(), features,
    mesar: { profile: { category: profile, label: catLabel(profile), age: num(w.wiek), sex: w.plec || null, transport: w.transport || 'pieszo', terrain },
      rings_source: own ? 'własne promienie jednostki' : `ISRID (Koester), teren ${terrain === 'plaski' ? 'płaski' : 'górzysty'}`, urgency: urg || null },
  };
}
/* strefy z dowolnego planu (MeSAR albo SARIA) w jednym kształcie */
export const zonesOf = (plan) => (plan && plan.features ? plan.features.filter((f) => f.properties && f.properties.kind === 'zone')
  .map((f) => ({ percentile: f.properties.percentile_max ?? f.properties.percentile, radius_m: f.properties.radius_m, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], source: f.properties.source || 'saria' }))
  .sort((a, b) => a.radius_m - b.radius_m) : []);

/* ---------- kategoria zachowania: podpowiedź z wywiadu ---------- */
export const catLabel = (k) => (PROFILES.find((x) => x[0] === k) || [])[1] || '';
const num = (v) => { const n = parseInt(String(v || '').replace(/[^\d]/g, ''), 10); return isFinite(n) ? n : null; };
export function suggestCat(w) {
  const z = String(w.zdrowie || '').toLowerCase(), k = String(w.kierunek || '').toLowerCase(), age = num(w.wiek), why = [];
  const hit = (re, txt, cat, msg) => (re.test(txt) ? (why.push(msg), cat) : null);
  let c = hit(/demencj|alzheim|otępien|zaburzenia pamięci/, z, 'demencja', '„demencja” w zdrowiu')
    || hit(/autyzm|autysty|spektrum/, z, 'autyzm', '„autyzm” w zdrowiu')
    || hit(/depres|samobój|kryzys|myśli rezygnac|list pożegn/, z + ' ' + k, 'kryzys', 'oznaki kryzysu psychicznego')
    || hit(/schizofr|psychoz|choroba psych|dwubieg/, z, 'psych', 'choroba psychiczna w zdrowiu');
  if (!c && age != null && age < 16) {
    c = age <= 3 ? 'dziecko13' : age <= 6 ? 'dziecko46' : age <= 9 ? 'dziecko79' : age <= 12 ? 'dziecko1012' : 'mlodziez';
    why.push(`wiek ${age} lat`);
  }
  if (!c) c = hit(/grzyb|jagod|borówk|zbiera/, k, 'grzybiarz', 'cel wyjścia: zbieranie runa')
    || hit(/polow|myśliw|ambon|odstrzał/, k, 'mysliwy', 'cel wyjścia: polowanie')
    || hit(/szlak|wędrów|wycieczk|schronisk|szczyt|turyst/, k, 'turysta', 'cel wyjścia: wycieczka');
  return c ? { cat: c, label: catLabel(c), why: why.join(', ') } : null;
}

/* ---------- pilność (1 = najpilniej w danym czynniku) ---------- */
export const URG_F = [
  ['wiek', 'Wiek'], ['zdrowie', 'Stan zdrowia'], ['kat', 'Kategoria zachowania'], ['pogoda', 'Pogoda'],
  ['pora', 'Pora dnia'], ['wypos', 'Wyposażenie'], ['teren', 'Teren i zagrożenia'],
];
export const EQUIP = [['tel', 'telefon'], ['ciepl', 'ciepłe ubranie'], ['lat', 'latarka'], ['jedz', 'jedzenie / picie']];
const VULN = new Set(['demencja', 'dziecko13', 'dziecko46', 'dziecko79', 'autyzm', 'kryzys', 'psych']);
/* inp: { w, cat, tempC, rain, sunsetH (godziny do zachodu, < 0 = po zachodzie), terrain } */
export function urgency(inp) {
  const w = inp.w || {}, age = num(w.wiek), z = String(w.zdrowie || '').trim(), eq = new Set(w.wypos || []), ov = w.urgOv || {};
  const f = [];
  const add = (k, v, why) => { const o = ov[k]; f.push({ k, label: (URG_F.find((x) => x[0] === k) || [])[1], v: o || v, why: o ? 'ustawione ręcznie' : why, auto: v }); };
  add('wiek', age == null ? 2 : age < 13 || age >= 75 ? 1 : age < 18 || age >= 60 ? 2 : 3, age == null ? 'wiek nieznany' : `${age} lat`);
  add('zdrowie', !z ? 2 : /zdrow|bez chorób|brak/i.test(z) && !/demencj|cukrzyc|serce|leki|padacz|astm/i.test(z) ? 3 : 1, z ? z.slice(0, 60) : 'brak informacji');
  add('kat', VULN.has(inp.cat) ? 1 : inp.cat === 'mysliwy' ? 3 : 2, catLabel(inp.cat) || '—');
  const t = inp.tempC;
  add('pogoda', t == null ? 2 : t < 5 || inp.rain ? 1 : t < 12 ? 2 : t > 28 ? 1 : 3, t == null ? 'brak prognozy' : `${Math.round(t)} °C${inp.rain ? ', opady' : ''}`);
  const s = inp.sunsetH;
  add('pora', s == null ? 2 : s < 2 ? 1 : s < 5 ? 2 : 3, s == null ? '—' : s < 0 ? 'po zachodzie słońca' : `zachód za ${s < 1 ? Math.round(s * 60) + ' min' : Math.round(s * 10) / 10 + ' h'}`);
  add('wypos', eq.size === 0 ? 1 : eq.has('ciepl') && eq.has('tel') ? 3 : 2, eq.size ? EQUIP.filter(([k]) => eq.has(k)).map((x) => x[1]).join(', ') : 'bez wyposażenia albo nieznane');
  add('teren', w.zagrozenia ? 1 : inp.terrain === 'gory' ? 2 : 3, w.zagrozenia ? 'woda, urwiska albo inne zagrożenia' : inp.terrain === 'gory' ? 'teren górzysty' : 'teren płaski');
  const score = f.reduce((a, x) => a + x.v, 0);
  const level = score <= 11 ? 'wysoka' : score <= 15 ? 'średnia' : 'niska';
  return { score, max: f.length * 3, level, f, reasons: f.filter((x) => x.v === 1).map((x) => `${x.label.toLowerCase()}: ${x.why}`) };
}
export const URG_TXT = { wysoka: 'Pilność wysoka — działanie natychmiast, także w nocy', średnia: 'Pilność średnia — działanie szybkie, planowe', niska: 'Pilność niska — ocena i rozpytanie, działanie planowe' };

/* ---------- etap P2: obszar teoretyczny i typowane sektory ---------- */
/* mnożnik prędkości marszu względem dorosłego ratownika (model terenu: tempo z rodzaju terenu i nachylenia, Tobler)
 * i część czasu od zaginięcia spędzona w ruchu — założenia planistyczne, widoczne w panelu */
export const SPEED_K = { demencja: 0.55, dziecko13: 0.35, dziecko46: 0.5, dziecko79: 0.65, dziecko1012: 0.8, mlodziez: 0.95, grzybiarz: 0.8, turysta: 1.0, mysliwy: 1.0, kryzys: 0.85, psych: 0.8, autyzm: 0.75, inny: 0.85 };
export const MOVE_FRAC = 0.5, MOVE_MAX_H = 8;
export function theoMove(elapsedMin, cat) {
  if (!(elapsedMin > 0)) return null;
  const moveMin = Math.min(elapsedMin * MOVE_FRAC, MOVE_MAX_H * 60), k = SPEED_K[cat] ?? 0.85;
  return { moveMin, k, maxKm: (4 * k * moveMin) / 60 };   // 4 km/h po płaskim, otwartym terenie × k — górna granica do wielkości siatki
}
/* punkt w wielokącie (lat/lon) */
export function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.lat > p.lat) !== (b.lat > p.lat) && p.lon < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) c = !c;
  }
  return c;
}
const dM = (a, b) => { const k = Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180); return Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * k); };
/* długość linii danego rodzaju wewnątrz wielokąta, m */
export function lenIn(poly, lines, kind) {
  let m = 0;
  for (const l of lines) if (!kind || l.kind === kind) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], d = dM(a, b), n = Math.max(1, Math.ceil(d / 50));   // długie odcinki dzielone co ≤ 50 m
    for (let s = 0; s < n; s++) { const t = (s + 0.5) / n; if (inPoly({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t }, poly)) m += d / n; }
  }
  return m;
}
export const SEC_TYPE = { rdzen: 'rdzeń statystyczny', woda: 'przy wodzie', droga: 'wzdłuż dróg i ścieżek', teren: 'teren otwarty / las', cel: 'kierunek do celu' };
/* powód sektora (jak typowane sektory w SARIA): ostatnie znane miejsce → rdzeń; dużo cieków → woda; dużo dróg i ścieżek → droga; cel w środku → cel */
export function secType(poly, { lkp, lines = [], cele = [], ha = null } = {}) {
  if (lkp && inPoly(lkp, poly)) return 'rdzen';
  if (cele.some((c) => inPoly(c, poly))) return 'cel';
  const side = Math.sqrt((ha || 1) * 1e4), w = lenIn(poly, lines, 'ciek'), r = lenIn(poly, lines, 'droga');   // długość linii względem boku sektora
  if (w >= 0.4 * side) return 'woda';
  if (r >= 0.8 * side) return 'droga';
  return 'teren';
}
