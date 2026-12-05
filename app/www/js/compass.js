/* MeSAR — kierunek ratownika (od 5.12.2026): kompas telefonu i kurs z GPS.
 * W ruchu (ślad przesunął się o ≥ 10 m w ostatnich 30 s) liczy się kurs z GPS — kompas w kieszeni i przy metalu kłamie;
 * w miejscu — kompas (iPhone: webkitCompassHeading, Android: deviceorientationabsolute). Na iPhonie kompas wymaga
 * zgody, o którą można zapytać tylko po dotknięciu przycisku (startCompass z obsługi kliknięcia). */
import { Emitter } from './util.js';
export const compass = new Emitter();   // change
export const COMP = { deg: null, at: 0, on: false, denied: false };
let last = 0;
function onOri(e) {
  let d = null;
  if (typeof e.webkitCompassHeading === 'number') d = e.webkitCompassHeading;
  else if (e.absolute && typeof e.alpha === 'number') d = 360 - e.alpha;
  if (d == null || !isFinite(d)) return;
  const so = (screen.orientation && screen.orientation.angle) || 0;
  COMP.deg = (d + so + 360) % 360; COMP.at = Date.now();
  if (COMP.at - last > 150) { last = COMP.at; compass.emit('change', COMP); }
}
export async function startCompass() {
  if (COMP.on) return true;
  try {
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') { try { COMP.denied = (await D.requestPermission()) !== 'granted'; } catch { COMP.denied = true; } }   // iPhone; nasłuch i tak dodajemy (bez zgody po prostu nic nie przyjdzie)
    window.addEventListener('deviceorientationabsolute', onOri, true);
    window.addEventListener('deviceorientation', onOri, true);
    COMP.on = true; return !COMP.denied;
  } catch (e) { COMP.denied = true; COMP.err = e && e.message; return false; }
}
/* kurs z GPS z własnego śladu: [lat, lon, t] — kierunek ostatnich ≥ 10 m z ostatnich 30 s */
export function gpsCourse(track, now = Date.now()) {
  if (!track || track.length < 2) return null;
  const b = track[track.length - 1]; if (!b[2] || now - b[2] > 30000) return null;
  for (let i = track.length - 2; i >= 0; i--) {
    const a = track[i]; if (a[2] && b[2] - a[2] > 30000) break;
    const dy = (b[0] - a[0]) * 111320, dx = (b[1] - a[1]) * 111320 * Math.cos(b[0] * Math.PI / 180);
    if (dx * dx + dy * dy >= 100) return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  }
  return null;
}
/** kierunek ratownika: kurs z GPS w ruchu, inaczej kompas (świeży, < 5 s); null — nie wiadomo */
export function myHeading(track) {
  const g = gpsCourse(track); if (g != null) return { deg: g, src: 'gps' };
  if (COMP.deg != null && Date.now() - COMP.at < 5000) return { deg: COMP.deg, src: 'kompas' };
  return null;
}
