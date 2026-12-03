/* MeSAR — odtwarzanie akcji (dowódca) i zapis śladów.
 * Ślady ratowników i przerwy w łączności zapisywane w IndexedDB co minutę (per akcja) — po przeładowaniu aplikacji wracają na mapę.
 * Odtwarzanie: pozycje i ślady do chwili T, tropy i dziennik do T; sektory pokazane w obecnym stanie (historii obrysów nie ma). */
import { A, sar } from './sar.js';
import { Emitter } from './util.js';

export const replay = new Emitter(); // change
export const RP = { on: false, t: 0, playing: false, speed: 60 }; // speed: sekundy akcji na sekundę
let dbp = null;
const db = () => (dbp ||= new Promise((res, rej) => { const r = indexedDB.open('mesar-replay', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const idb = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
const key = () => (A.action ? 'akcja:' + A.action.id : null);

export async function saveTracks() {
  const k = key(); if (!k) return;
  const tracks = [...A.members.values()].filter((m) => m.track && m.track.length).map((m) => [m.id, m.track]);
  try { await idb('readwrite', (s) => s.put({ tracks, gaps: A.gaps, at: Date.now() }, k)); } catch { /* brak IndexedDB */ }
}
/** po starcie aplikacji: dołóż zapisane ślady do ratowników (nowsze punkty z pamięci zostają) */
export async function restoreTracks() {
  const k = key(); if (!k) return;
  let v; try { v = await idb('readonly', (s) => s.get(k)); } catch { return; }
  if (!v) return;
  for (const [id, tr] of v.tracks || []) {
    let m = A.members.get(id);
    if (!m) { m = { id, track: [], status: null, heard: 0 }; A.members.set(id, m); }
    const first = m.track.length ? m.track[0][2] : Infinity;
    m.track = [...tr.filter((p) => p[2] < first), ...m.track].slice(-2000);
    if (m.lat == null && m.track.length) { const l = m.track[m.track.length - 1]; m.lat = l[0]; m.lon = l[1]; }
  }
  if (Array.isArray(v.gaps) && !A.gaps.length) A.gaps = v.gaps;
  sar.emit('change');
}
setInterval(saveTracks, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveTracks(); });
export async function dropTracks(actionId) { try { await idb('readwrite', (s) => s.delete('akcja:' + actionId)); } catch { /* nic */ } }

/* ---------- odtwarzanie ---------- */
export const rpStart = () => (A.action ? A.action.startedAt : Date.now() - 3600e3);
export function rpOpen() { RP.on = true; RP.t = rpStart(); RP.playing = false; replay.emit('change'); }
export function rpClose() { RP.on = false; RP.playing = false; replay.emit('change'); }
export function rpSet(t) { RP.t = Math.max(rpStart(), Math.min(Date.now(), t)); replay.emit('change'); }
let last = 0;
setInterval(() => {
  if (!RP.on || !RP.playing) { last = 0; return; }
  const n = Date.now(), dt = last ? n - last : 0; last = n;
  RP.t += dt * RP.speed;
  if (RP.t >= n) { RP.t = n; RP.playing = false; }
  replay.emit('change');
}, 250);
/** pozycja ratownika w chwili t (ostatni punkt śladu ≤ t) */
export function posAt(m, t) { const tr = m.track || []; let p = null; for (const x of tr) { if (x[2] <= t) p = x; else break; } return p; }
export const trackTo = (m, t) => (m.track || []).filter((x) => x[2] <= t);
