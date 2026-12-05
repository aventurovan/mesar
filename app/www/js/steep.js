/* MeSAR — ostrzeżenie przed stromizną u ratownika (od 5.12.2026).
 * Z modelu wysokości (ten sam co warstwa „Nachylenie”, kafelki z=13 zapamiętane offline, ok. 12 m na piksel) liczy
 * nachylenie w punktach 20, 40 i 60 m przed ratownikiem (w kierunku marszu ±30°; bez kierunku — dookoła, 30 m).
 * Powyżej progu (domyślnie 30°) — wibracja i komunikat, najwyżej raz na 2 min dla tego samego miejsca.
 * Model wygładza skarpy, urwiska i jary — strome miejsce bywa bardziej strome niż wynik; brak ostrzeżenia nie znaczy,
 * że jest bezpiecznie. Czyste obliczenia (slopeDeg, aheadPoints) testuje app/tests/steep.test.mjs. */

const R = 6371008.8, rad = Math.PI / 180;
export const offset = (p, brg, d) => ({ lat: p.lat + (d * Math.cos(brg * rad)) / R / rad, lon: p.lon + (d * Math.sin(brg * rad)) / (R * Math.cos(p.lat * rad)) / rad });

/** punkty do sprawdzenia: przed ratownikiem (kierunek ±30°, 20/40/60 m) albo dookoła (8 kierunków, 30 m) */
export function aheadPoints(p, heading) {
  if (heading == null) return [0, 45, 90, 135, 180, 225, 270, 315].map((b) => ({ ...offset(p, b, 30), b, d: 30 }));
  const out = [];
  for (const d of [20, 40, 60]) for (const db of [-30, 0, 30]) { const b = (heading + db + 360) % 360; out.push({ ...offset(p, b, d), b, d }); }
  return out;
}

/** nachylenie [°] w punkcie z różnic wysokości ±h metrów (N–S i W–E); elev(lat, lon) → m albo null */
export async function slopeDeg(elev, p, h = 15) {
  const [n, s, e, w] = await Promise.all([offset(p, 0, h), offset(p, 180, h), offset(p, 90, h), offset(p, 270, h)].map((q) => elev(q.lat, q.lon)));
  if ([n, s, e, w].some((v) => v == null || !isFinite(v))) return null;
  const gy = (n - s) / (2 * h), gx = (e - w) / (2 * h);
  return Math.atan(Math.hypot(gx, gy)) / rad;
}

/** najbardziej strome miejsce wśród punktów: { deg, d, b } albo null */
export async function steepest(elev, p, heading) {
  let best = null;
  for (const q of aheadPoints(p, heading)) {
    const deg = await slopeDeg(elev, q);
    if (deg != null && (!best || deg > best.deg)) best = { deg, d: q.d, b: q.b, lat: q.lat, lon: q.lon };
  }
  return best;
}

/* stan ostrzegania: jedno ostrzeżenie na miejsce (siatka ok. 100 m) na 2 minuty */
const warned = new Map();
export function shouldWarn(hit, limit, now = Date.now()) {
  if (!hit || hit.deg < limit) return false;
  const key = Math.round(hit.lat * 1000) + ':' + Math.round(hit.lon * 700);
  if (warned.has(key) && now - warned.get(key) < 120000) return false;
  warned.set(key, now); if (warned.size > 200) warned.delete(warned.keys().next().value);
  return true;
}
