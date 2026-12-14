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
export function mesarPlan({ lkp, profile, terrain, own, rings, ringsSrc = '', urg, w = {}, version = 1, now = Date.now() }) {
  const features = [];
  if (lkp) {
    features.push({ type: 'Feature', id: 'pls', geometry: { type: 'Point', coordinates: [lkp.lon, lkp.lat] }, properties: { kind: 'pls', last_seen_at: w.lkpTime || null } });
    rings.forEach((r, i) => features.push({ type: 'Feature', id: 'zone-' + RING_PCT[i], geometry: { type: 'Point', coordinates: [lkp.lon, lkp.lat] },
      properties: { kind: 'zone', percentile: RING_PCT[i], radius_m: r, source: own ? 'own' : 'isrid' } }));
  }
  return {
    type: 'FeatureCollection', source: 'mesar', plan_version: version, generated_at: new Date(now).toISOString(), features,
    mesar: { profile: { category: profile, label: catLabel(profile), age: num(w.wiek), sex: w.plec || null, transport: w.transport || 'pieszo', terrain },
      rings_source: ringsSrc || (own ? 'własne promienie jednostki' : `ISRID (Koester), teren ${terrain === 'plaski' ? 'płaski' : 'górzysty'}`), urgency: urg || null },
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
    || hit(/samobój|kryzys|myśli rezygnac|list pożegn|zamiar odebr/, z + ' ' + k, 'kryzys', 'oznaki kryzysu, ryzyko samobójstwa')
    || hit(/depres/, z, 'depresja', '„depresja” w zdrowiu')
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
const VULN = new Set(['demencja', 'dziecko13', 'dziecko46', 'dziecko79', 'autyzm', 'kryzys', 'depresja', 'psych']);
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
  add('pora', s == null ? 2 : s < 2 ? 1 : s < 5 ? 2 : 3, s == null ? '—' : s < 0 ? 'po zachodzie słońca' : `zachód za ${s < 1 ? Math.round(s * 60) + ' min' : String(Math.round(s * 10) / 10).replace('.', ',') + ' h'}`);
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
export const SPEED_K = { demencja: 0.55, dziecko13: 0.35, dziecko46: 0.5, dziecko79: 0.65, dziecko1012: 0.8, mlodziez: 0.95, grzybiarz: 0.8, turysta: 1.0, mysliwy: 1.0, kryzys: 0.85, depresja: 0.85, psych: 0.8, autyzm: 0.75, inny: 0.85 };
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

/* ================= etap P3: POA — model, konsensus Mattsona, ROW ================= */
/* Model: masa prawdopodobieństwa w pierścieniach (25% w każdym z czterech pierścieni do 95%, 5% dalej),
 * w pierścieniu równo na powierzchnię, z wagami terenu: poza zasięgiem teoretycznym ×0,3, blisko dróg, ścieżek i cieków ×1,5
 * (wyznaczniki — zaginieni idą wzdłuż linii i przy nich się zatrzymują). Sektor = suma punktów siatki w środku.
 * pts: lista punktów {lat, lon} siatki; sectors: [{no, points}]; R: [r25, r50, r75, r95] m; opt: { reach(p) → bool|null, nearLine(p) → bool } */
export function poaModel({ lkp, R, sectors, step = 0, reach = null, nearLine = null, targets = [], share = 0.2 }) {
  if (!lkp || !R || R.length < 4 || !sectors.length) return null;
  const k = Math.cos(lkp.lat * Math.PI / 180), rOut = R[3];
  const st = step || Math.max(15, rOut / 120);   // ~ 45 tys. punktów w kole 95%
  const ann = (d) => (d <= R[0] ? 0 : d <= R[1] ? 1 : d <= R[2] ? 2 : d <= R[3] ? 3 : 4);
  const mass = [0, 0, 0, 0], pts = [];
  for (let y = -rOut; y <= rOut; y += st) for (let x = -rOut; x <= rOut; x += st) {
    const d = Math.hypot(x, y); if (d > rOut) continue;
    const p = { lat: lkp.lat + y / 111320, lon: lkp.lon + x / (111320 * k) }, a = ann(d);
    let w = 1; if (reach) { const r = reach(p); if (r === false) w *= 0.3; } if (nearLine && nearLine(p)) w *= 1.5;
    mass[a] += w; pts.push([p, a, w]);
  }
  const bb = sectors.map((s) => { const la = s.points.map((q) => q.lat), lo = s.points.map((q) => q.lon); return [Math.min(...la), Math.max(...la), Math.min(...lo), Math.max(...lo)]; });
  const poa = {}; for (const s of sectors) poa[s.no] = 0;
  for (const [p, a, w] of pts) {
    const v = (0.25 * w) / (mass[a] || 1);
    for (let i = 0; i < sectors.length; i++) { const b = bb[i]; if (p.lat < b[0] || p.lat > b[1] || p.lon < b[2] || p.lon > b[3]) continue; if (inPoly(p, sectors[i].points)) { poa[sectors[i].no] += v; break; } }   // sektory się nie nakładają
  }
  /* miejsca z wywiadu (14.12.2026): część masy `share` w kołach r wokół miejsc, wg wag; reszta pierścieni skalowana do (1 − share) */
  const tg = (targets || []).filter((t) => t && t.lat != null), tw = tg.reduce((a, t) => a + (t.w || 1), 0);
  if (tg.length && tw > 0) {
    for (const k of Object.keys(poa)) poa[k] *= 1 - share;
    for (const t of tg) {
      const r = t.r || 200, s2 = Math.max(8, r / 12), kt = Math.cos(t.lat * Math.PI / 180), cell = [];
      for (let y = -r; y <= r; y += s2) for (let x = -r; x <= r; x += s2) if (Math.hypot(x, y) <= r) cell.push({ lat: t.lat + y / 111320, lon: t.lon + x / (111320 * kt) });
      const v = (share * (t.w || 1)) / tw / (cell.length || 1);
      for (const p of cell) for (let i = 0; i < sectors.length; i++) { const b = bb[i]; if (p.lat < b[0] || p.lat > b[1] || p.lon < b[2] || p.lon > b[3]) continue; if (inPoly(p, sectors[i].points)) { poa[sectors[i].no] += v; break; } }
    }
  }
  const sum = Object.values(poa).reduce((x, y) => x + y, 0);
  return { poa, row: Math.max(0, 1 - sum) };
}
/* Konsensus Mattsona: każdy oceniający rozdziela 100 punktów (albo dowolne wagi) na sektory i ROW; normalizacja do 1,
 * średnia z oceniających, rozrzut (max − min) pokazuje, gdzie oceny najbardziej się różnią */
export function mattson(raters, nos) {
  const ok = raters.filter((r) => r && r.scores && Object.values(r.scores).some((v) => +v > 0));
  if (!ok.length) return null;
  const norm = ok.map((r) => { const keys = [...nos.map(String), 'ROW'], tot = keys.reduce((a, k) => a + Math.max(0, +r.scores[k] || 0), 0) || 1; return Object.fromEntries(keys.map((k) => [k, Math.max(0, +r.scores[k] || 0) / tot])); });
  const poa = {}, spread = {};
  for (const no of nos) { const v = norm.map((n) => n[String(no)]); poa[no] = v.reduce((a, b) => a + b, 0) / v.length; spread[no] = Math.max(...v) - Math.min(...v); }
  const rv = norm.map((n) => n.ROW);
  return { poa, row: rv.reduce((a, b) => a + b, 0) / rv.length, spread, spreadRow: Math.max(...rv) - Math.min(...rv), n: ok.length };
}
/* ręczna zmiana POA jednego sektora: reszta (z ROW) skaluje się proporcjonalnie, suma = 1 */
export function setOne(P, no, v) {
  v = Math.min(0.99, Math.max(0, v));
  const others = Object.keys(P.poa).filter((k) => +k !== +no), rest = others.reduce((a, k) => a + P.poa[k], 0) + P.row, f = rest > 0 ? (1 - v) / rest : 0;
  const poa = { ...P.poa, [no]: v }; for (const k of others) poa[k] = P.poa[k] * f;
  return { poa, row: P.row * f };
}
export const blend = (a, b) => { const poa = {}; for (const k of Object.keys(a.poa)) poa[k] = ((a.poa[k] || 0) + (b.poa[k] || 0)) / 2; return { poa, row: (a.row + b.row) / 2 }; };

/* ================= etap P4: POD i aktualizacja ================= */
/* szerokość przeszukania W [m] dla pieszych ratowników, wg pokrycia terenu (szacunek z literatury teorii poszukiwań, do korekty po ćwiczeniach grupy);
 * mnożniki: noc ×0,5, osoba, która może nie reagować na wołanie (demencja, autyzm, kryzys, małe dziecko) ×0,7 */
export const SWEEP_W = { 'otwarty teren': 40, las: 18, 'młodnik / krzewy': 8, bagno: 10, zabudowa: 15, droga: 30, 'droga gruntowa / ścieżka': 25, 'nieużytek / skały': 20, ciek: 12, nieznany: 18, '': 18 };
export const NOREACT = new Set(['demencja', 'autyzm', 'kryzys', 'depresja', 'dziecko13', 'psych']);
export function sweepW({ cover = '', night = false, cat = '' } = {}) {
  let w = SWEEP_W[cover] ?? 18; if (night) w *= 0.5; if (NOREACT.has(cat)) w *= 0.7; return w;
}
export const podFromC = (c) => 1 - Math.exp(-Math.max(0, c));
/* metody: gps (W·L/A), odstep (W/S × część przeszukana), zespol (ocena zespołu: % × skuteczność warunków), przewodnik (pies — POD podaje przewodnik) */
export function podCalc(m, { W, L, A, S, pct, condEff = 0.6, pod }) {
  if (m === 'gps') { const c = (W * L) / Math.max(1, A); return { pod: podFromC(c), c }; }
  if (m === 'odstep') { const c = (W / Math.max(1, S)) * (pct / 100); return { pod: podFromC(c), c }; }
  if (m === 'zespol') return { pod: (pct / 100) * condEff, c: null };
  return { pod: Math.min(0.99, Math.max(0, (pod ?? pct) / 100)), c: null };
}
export const cumPod = (passes) => 1 - (passes || []).reduce((m, p) => m * (1 - p.pod), 1);
/* aktualizacja po przeszukaniu bez wyniku: POA_k' = POA_k(1 − POD)/(1 − POA_k·POD), pozostałe i ROW: /(1 − POA_k·POD) */
export function bayes(P, no, pod) {
  const pk = P.poa[no] || 0, den = 1 - pk * pod; if (den <= 0) return P;
  const poa = {}; for (const k of Object.keys(P.poa)) poa[k] = +k === +no ? (pk * (1 - pod)) / den : P.poa[k] / den;
  return { poa, row: P.row / den };
}
/* długość śladu wewnątrz sektora [m] (punkty [lat, lon, t]) */
export function trackLenIn(track, poly) {
  const line = Object.assign(track.map((x) => ({ lat: x[0], lon: x[1] })), { kind: 't' });
  return lenIn(poly, [line], 't');
}

/* ================= etap P5: ranking i rekomendacje ================= */
export const POD_NEXT = podFromC(1);   // standardowe zadanie: pokrycie 1 → POD ≈ 63%
/* szansa na godzinę pracy: POA × POD następnego zadania / (czas przeszukania + dojście) */
export function rank(P, secs, { hoursOf, travelH = () => 0, boost = () => 1 } = {}) {
  return secs.map((s) => {
    const poa = P.poa[s.no] || 0, h = Math.max(0.25, (hoursOf(s) || 1) + travelH(s)), pos = poa * POD_NEXT;
    return { no: s.no, poa, pos, h, rate: (pos / h) * boost(s) };
  }).sort((a, b) => b.rate - a.rate);
}
/* faza początkowa (pierwsze 3 h akcji): szybkie zadania — rdzeń, ścieżki, cieki, cele mają pierwszeństwo */
export const EARLY_H = 3;
export const earlyBoost = (type, early) => (early && ['rdzen', 'droga', 'woda', 'cel'].includes(type) ? 1.5 : 1);

/* ================= 14.12.2026: poszlaka, gęstość POA w punkcie ================= */
/* poszlaka w sektorze (ślad, przedmiot, świadek): P(poszlaka | osoba w sektorze) i P(poszlaka | osoba gdzie indziej) — wybór dowódcy */
export const CLUE = { potwierdzona: [0.9, 0.01, 'potwierdzona'], prawdopodobna: [0.7, 0.1, 'prawdopodobna'], niepewna: [0.5, 0.3, 'niepewna'] };
export function clueUpdate(P, no, conf = 'prawdopodobna') {
  const [pin, pout] = CLUE[conf] || CLUE.prawdopodobna, a = P.poa[no] || 0, pc = a * pin + (1 - a) * pout;
  if (!(pc > 0)) return P;
  const post = (a * pin) / pc, sc = 1 - a > 0 ? (1 - post) / (1 - a) : 0, poa = {};
  for (const k of Object.keys(P.poa)) poa[k] = +k === +no ? post : P.poa[k] * sc;
  return { poa, row: P.row * sc };
}
/* względna gęstość POA w punkcie (jak w poaModel): pierścienie po 25% masy na powierzchnię, 5% za 95%, mnożniki obszaru i linii */
export function poaDensity({ lkp, R, reach = null, nearLine = null }) {
  if (!lkp || !R || R.length < 4) return () => 1;
  const k = Math.cos(lkp.lat * Math.PI / 180), Rx = [0, ...R, R[3] * 2], M = [0.25, 0.25, 0.25, 0.2, 0.05];
  const dens = M.map((m, i) => m / (Math.PI * (Rx[i + 1] ** 2 - Rx[i] ** 2)));
  return (lat, lon) => {
    const d = Math.hypot((lat - lkp.lat) * 111320, (lon - lkp.lon) * 111320 * k); let i = 0; while (i < 4 && d > Rx[i + 1]) i++;
    let w = d > Rx[5] ? dens[4] * 0.2 : dens[i]; const p = { lat, lon };
    if (reach && reach(p) === false) w *= 0.3; if (nearLine && nearLine(p)) w *= 1.5; return w;
  };
}
