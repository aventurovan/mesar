/* MeSAR — namiar BTS: gdzie mógł być telefon osoby zaginionej według stacji bazowej, która go obsługiwała (14.12.2026).
 *
 * Dane (współrzędne masztu, azymut sektora anteny, technologia, Timing Advance) przekazuje zwykle Policja albo operator.
 * Zostają tylko w laptopie dowódcy (stan planu) — nie idą do ratowników, na ekrany ani do SARIA.
 *
 * Wiarygodność położenia p dla namiaru:
 *  - wiązka anteny: exp(−ln2·(Δθ/(HPBW/2))²), nie mniej niż 0,05 (listek wsteczny i boczne) — Δθ: kąt od azymutu sektora;
 *  - odległość z Timing Advance: krok TA = c·Δt/2 — GSM 553,5 m (1 bit = 3,69 µs), LTE 78,12 m (16·Ts),
 *    5G NR 39,06 m (30 kHz) albo 78,12 m (15 kHz); środek pasma (TA + 0,5)·krok; rozkład asymetryczny:
 *    sygnał odbity (NLOS, góry) wydłuża drogę, więc bliżej masztu niż TA wskazuje jest bardziej możliwe niż dalej
 *    (σ bliżej = max(250 m, 2,5·krok), σ dalej = max(120 m, krok) — założenie MeSAR);
 *    bez TA: zasięg komórki (połowa wiarygodności ok. 0,8 zasięgu);
 *  - teren: linia wzroku masztu (NMT + wysokość masztu) do telefonu (NMT + 1,5 m) — czysta 1,0; przeszkoda ≤ 25 m
 *    (dyfrakcja na grzbiecie) 0,35; głębiej 0,05. Bez modelu terenu — 1.
 * Aktualizacja POA: POA_s ∝ POA_s · L_s (L_s — średnia wiarygodność w sektorze), ROW ∝ ROW · L_ROW (średnia poza
 * sektorami w kole 95%), potem normalizacja do 100%. Historia POD zostaje (POA jest już po przeszukaniach). */

export const TA_STEP = { GSM: 553.5, LTE: 78.12, NR30: 39.06, NR15: 78.12 };
export const TECH = [['GSM', '2G (GSM)'], ['UMTS', '3G (UMTS) — bez TA'], ['LTE', '4G (LTE)'], ['NR30', '5G (30 kHz)'], ['NR15', '5G (15 kHz)']];
export const OPS = [['260-01', 'Plus'], ['260-02', 'T-Mobile'], ['260-03', 'Orange'], ['260-06', 'Play'], ['', 'inny / nie wiadomo']];
/* identyfikator komórki z danych operatora → stacja + sektor (3GPP: ECI 28 bit = eNB 20 + komórka 8; NCI 36 bit = gNB (22–32 bit) + komórka;
 * UMTS UC-Id 28 bit = RNC 12 + CID 16; GSM CI 16 bit bez podziału). Liczba dziesiętna albo szesnastkowa (0x… lub z literami a–f). */
export function decodeCell(raw, tech, gnbLen = 24) {
  const t = String(raw || '').trim().toLowerCase(); if (!t) return null;
  const hex = /^0x[0-9a-f]+$/.test(t) || /^[0-9a-f]*[a-f][0-9a-f]*$/.test(t);
  if (!hex && !/^\d+$/.test(t)) return { err: 'Identyfikator to jedna liczba (dziesiętna albo szesnastkowa)' };
  const n = hex ? parseInt(t.replace(/^0x/, ''), 16) : Number(t);
  if (!Number.isSafeInteger(n) || n < 0) return { err: 'Za duża liczba' };
  if (tech === 'LTE') return n >= 2 ** 28 ? { err: 'ECI ma najwyżej 28 bitów' } : { id: n, site: Math.floor(n / 256), cell: n % 256, txt: `eNB ${Math.floor(n / 256)} · komórka ${n % 256}` };
  if (tech === 'NR30' || tech === 'NR15') { const L = Math.max(22, Math.min(32, gnbLen | 0)), k = 2 ** (36 - L); return n >= 2 ** 36 ? { err: 'NCI ma najwyżej 36 bitów' } : { id: n, site: Math.floor(n / k), cell: n % k, txt: `gNB ${Math.floor(n / k)} (${L} bit) · komórka ${n % k}` }; }
  if (tech === 'UMTS') return n >= 2 ** 28 ? { err: 'UC-Id ma najwyżej 28 bitów' } : n < 65536 ? { id: n, cell: n, txt: `CI ${n}` } : { id: n, site: Math.floor(n / 65536), cell: n % 65536, txt: `RNC ${Math.floor(n / 65536)} · CI ${n % 65536}` };
  return n >= 65536 ? { err: 'CI w GSM ma najwyżej 16 bitów' } : { id: n, cell: n, txt: `CI ${n}` };
}
/* zgodność kilku namiarów: iloczyn wiarygodności (bez terenu — szybki podgląd) na siatce obejmującej wiązki; null, gdy < 2 namiarów */
export function btsAgreement(list, N = 140) {
  if (!list || list.length < 2) return null;
  let s = 90, n = -90, w = 180, e = -180;
  for (const b of list) { const r = (b.maxR || 6000) * 1.1, dl = r / 111320, dn = r / (111320 * Math.cos(b.lat * rad)); s = Math.min(s, b.lat - dl); n = Math.max(n, b.lat + dl); w = Math.min(w, b.lon - dn); e = Math.max(e, b.lon + dn); }
  const v = new Float32Array(N * N); let mx = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = { lat: n - ((j + 0.5) / N) * (n - s), lon: w + ((i + 0.5) / N) * (e - w) }; let x = 1; for (const b of list) x *= btsLike(p, b); v[j * N + i] = x; if (x > mx) mx = x; }
  return { v, N, s, n, w, e, mx };
}
const rad = Math.PI / 180;
const dist = (a, b) => Math.hypot((b.lat - a.lat) * 111320, (b.lon - a.lon) * 111320 * Math.cos(((a.lat + b.lat) / 2) * rad));
const bearing = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos(a.lat * rad), b.lat - a.lat) / rad + 360) % 360;
const wrap = (d) => ((d + 540) % 360) - 180;

/* b: { lat, lon, az, hpbw = 65, tech = 'LTE', ta = null, mast = 30, maxR = 6000 }; elevAt(lat, lon) → m n.p.m. albo null */
export function btsLike(p, b, elevAt = null) {
  const d = dist(b, p), maxR = b.maxR || 6000;
  if (d > maxR * 1.5) return BTS_MISS;
  let ang = 1;
  if (b.az != null && b.az !== '' && isFinite(+b.az)) { const h = (b.hpbw || 65) / 2; ang = Math.max(0.05, Math.exp(-Math.LN2 * (wrap(bearing(b, p) - +b.az) / h) ** 2)); }
  let rd;
  if (b.ta != null && b.ta !== '' && isFinite(+b.ta) && TA_STEP[b.tech]) {
    const st = TA_STEP[b.tech] || 78.12, r0 = (+b.ta + 0.5) * st, df = d - r0, sg = df < 0 ? Math.max(250, 2.5 * st) : Math.max(120, st);
    rd = Math.max(0.02, Math.exp(-0.5 * (df / sg) ** 2));
  } else rd = Math.exp(-0.5 * (d / (maxR * 0.7)) ** 2);
  let ter = 1;
  if (elevAt && d > 100) ter = losFactor(b, p, elevAt);
  /* ~15% szans, że namiar myli (telefon zalogowany do dalszego masztu, odbicia, przełączenie komórki) — założenie; bez tego ROW spada prawie do zera */
  return BTS_MISS + (1 - BTS_MISS) * ang * rd * ter;
}
export const BTS_MISS = 0.15;
export function losFactor(b, p, elevAt) {
  const z0 = elevAt(b.lat, b.lon), z1 = elevAt(p.lat, p.lon); if (z0 == null || z1 == null || !isFinite(z0) || !isFinite(z1)) return 1;
  const a = z0 + (b.mast || 30), c = z1 + 1.5, n = Math.max(8, Math.min(40, Math.round(dist(b, p) / 100)));
  let worst = 0;
  for (let i = 1; i < n; i++) { const t = i / n, g = elevAt(b.lat + (p.lat - b.lat) * t, b.lon + (p.lon - b.lon) * t); if (g == null || !isFinite(g)) continue; worst = Math.max(worst, g - (a + (c - a) * t)); }
  return worst <= 0 ? 1 : worst <= 25 ? 0.35 : 0.05;
}
/* średnia wiarygodność w wielokącie (siatka punktów ~ 12 × 12) */
export function polyLike(poly, b, elevAt, inPoly) {
  const la = poly.map((q) => q.lat), lo = poly.map((q) => q.lon), s = Math.min(...la), n = Math.max(...la), w = Math.min(...lo), e = Math.max(...lo);
  let sum = 0, k = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const p = { lat: s + ((i + 0.5) / 12) * (n - s), lon: w + ((j + 0.5) / 12) * (e - w) }; if (!inPoly(p, poly)) continue; sum += btsLike(p, b, elevAt); k++; }
  if (!k) { const c = { lat: la.reduce((a, x) => a + x, 0) / la.length, lon: lo.reduce((a, x) => a + x, 0) / lo.length }; return btsLike(c, b, elevAt); }
  return sum / k;
}
/* Bayes: P = { poa: { no: p }, row }; sectors [{ no, points }]; lkp + rOut — koło, w którym liczy się wiarygodność ROW */
export function applyBts(P, sectors, b, { elevAt = null, inPoly, lkp = null, rOut = 5000 } = {}) {
  const L = {}; for (const s of sectors) L[s.no] = polyLike(s.points, b, elevAt, inPoly);
  let lr = 0, kr = 0;
  if (lkp) { const k = Math.cos(lkp.lat * rad), st = rOut / 15; for (let y = -rOut; y <= rOut; y += st) for (let x = -rOut; x <= rOut; x += st) { if (Math.hypot(x, y) > rOut) continue; const p = { lat: lkp.lat + y / 111320, lon: lkp.lon + x / (111320 * k) }; if (sectors.some((s) => inPoly(p, s.points))) continue; lr += btsLike(p, b, elevAt); kr++; } }
  const Lrow = kr ? lr / kr : 0.5;
  const poa = {}; let sum = P.row * Lrow; for (const s of sectors) { poa[s.no] = (P.poa[s.no] || 0) * L[s.no]; sum += poa[s.no]; }
  if (!(sum > 0)) return { P, L, Lrow };
  for (const k of Object.keys(poa)) poa[k] /= sum;
  return { P: { poa, row: (P.row * Lrow) / sum }, L, Lrow };
}
/* kształty na mapę: wycinek wiązki i pasmo TA */
export function btsShapes(b) {
  const k = Math.cos(b.lat * rad), at = (r, deg) => ({ lat: b.lat + (r * Math.cos(deg * rad)) / 111320, lon: b.lon + (r * Math.sin(deg * rad)) / (111320 * k) });
  const maxR = b.maxR || 6000, hasAz = b.az != null && b.az !== '' && isFinite(+b.az), h = (b.hpbw || 65) / 2, a0 = hasAz ? +b.az - h : 0, a1 = hasAz ? +b.az + h : 360;
  const arc = (r) => { const out = []; for (let i = 0; i <= 24; i++) out.push(at(r, a0 + ((a1 - a0) * i) / 24)); return out; };
  const beam = hasAz ? [{ lat: b.lat, lon: b.lon }, ...arc(maxR)] : arc(maxR);
  let band = null;
  if (b.ta != null && b.ta !== '' && isFinite(+b.ta) && TA_STEP[b.tech]) { const st = TA_STEP[b.tech] || 78.12, r0 = (+b.ta + 0.5) * st, r1 = Math.max(10, r0 - Math.max(250, 2.5 * st)), r2 = r0 + Math.max(120, st); band = [...arc(r2), ...arc(r1).reverse()]; band.r0 = r0; band.r1 = r1; band.r2 = r2; }
  return { beam, band };
}
