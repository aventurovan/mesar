/* MeSAR — archiwum akcji (dowódca): zakładka „Akcje”.
 * Zdjęcie stanu akcji zapisywane w IndexedDB co 2 min w trakcie i przy zakończeniu. Bez danych osobowych z wywiadu —
 * tylko nazwa akcji, czasy, sektory, zespoły, punkty, zadania, dziennik, ślady (kryptonimy) i LKP (same współrzędne).
 * Raport i GPX z archiwum: chwilowo podstawiamy zapisany stan pod A i używamy tych samych eksportów co w trakcie akcji. */
import { A, me, label, roster } from './sar.js';
import { REPORT, isClue } from './sarproto.js';
import { store } from './util.js';

let dbp = null;
const db = () => (dbp ||= new Promise((res, rej) => { const r = indexedDB.open('mesar-archive', 1); r.onupgradeneeded = () => r.result.createObjectStore('akcje'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const idb = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('akcje', mode); const q = fn(t.objectStore('akcje')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };

export const isDrill = (name) => /ćwicz|cwicz|trening|demo/i.test(name || '');
const keyOf = (a, isDemo) => (isDemo ? 'demo' : 'a' + a.id + '-' + a.startedAt);

/** zdjęcie bieżącej akcji; lkp — {lat, lon} z wywiadu (bez reszty wywiadu) */
export function snapshot({ ended = false, isDemo = false, lkp = null, coverage = () => 0 } = {}) {
  const a = A.action; if (!a) return null;
  const ids = new Set([...A.members.keys()]);
  const r = roster(), names = {}; for (const id of ids) names[id] = label(id);
  const found = A.log.find((e) => e.code === REPORT.FOUND);
  return {
    key: keyOf(a, isDemo), demo: isDemo, drill: isDemo || isDrill(a.name),
    action: { ...a }, name: a.name || 'Akcja', startedAt: a.startedAt, endedAt: ended ? Date.now() : null, savedAt: Date.now(),
    lkp: lkp && lkp.lat != null ? { lat: lkp.lat, lon: lkp.lon } : null,
    sectors: [...A.sectors.values()].map((s) => ({ ...s, cov: Math.round(coverage(s)) })),
    teams: [...A.teams.values()].map((t) => ({ ...t })),
    tasks: [...A.tasks.values()].map((t) => ({ ...t })),
    points: [...A.points.values()].map((p) => ({ ...p })),
    log: A.log.map((e) => ({ ...e })), clueMeta: { ...A.clueMeta },
    members: [...A.members.values()].filter((m) => m.id !== undefined).map((m) => ({ id: m.id, track: (m.track || []).slice() })),
    names: { ...r, ...names },
    result: found ? { ts: found.ts, lat: found.lat, lon: found.lon } : null,
  };
}
export async function archiveNow(opts = {}) {
  if (!me.isCmd) return null;
  const s = snapshot(opts); if (!s) return null;
  try { await idb('readwrite', (st) => st.put(s, s.key)); } catch (e) { console.warn('[MeSAR] archiwum:', e && e.message); return null; }
  return s;
}
export async function listArchive() {
  try { return ((await idb('readonly', (st) => st.getAll())) || []).sort((a, b) => b.startedAt - a.startedAt); } catch { return []; }
}
export const getArchive = (key) => idb('readonly', (st) => st.get(key)).catch(() => null);
/** wpisanie gotowej akcji (pobranej z konta — archsync.js) */
export const putArchive = (s) => idb('readwrite', (st) => st.put(s, s.key));
export const delArchive = (key) => idb('readwrite', (st) => st.delete(key)).catch(() => null);

/** stan zapisany pod A na czas fn (raport, GPX) — potem przywrócony */
export async function withArchived(s, fn) {
  const keep = { action: A.action, sectors: A.sectors, teams: A.teams, tasks: A.tasks, points: A.points, log: A.log, clueMeta: A.clueMeta, members: A.members };
  const roster0 = store.get('roster', null);
  try {
    A.action = { ...s.action, endedAt: s.endedAt || s.savedAt };
    A.sectors = new Map(s.sectors.map((x) => [x.no, x])); A.teams = new Map(s.teams.map((x) => [x.no, x]));
    A.tasks = new Map(s.tasks.map((x) => [x.no, x])); A.points = new Map(s.points.map((x) => [x.no ?? x.id, x]));
    A.log = s.log; A.clueMeta = s.clueMeta || {}; A.members = new Map(s.members.map((m) => [m.id, { id: m.id, track: m.track }]));
    if (s.names) store.set('roster', { ...(roster0 || {}), ...s.names });
    return await fn();
  } finally {
    Object.assign(A, keep);
    if (roster0) store.set('roster', roster0);
  }
}

/** liczby do kafelków */
export function kpis(s) {
  const end = s.endedAt || s.savedAt, km = s.members.reduce((acc, m) => { let d = 0; for (let i = 1; i < m.track.length; i++) { const [a, b] = [m.track[i - 1], m.track[i]], k = Math.cos(a[0] * Math.PI / 180); d += Math.hypot((b[0] - a[0]) * 111.32, (b[1] - a[1]) * 111.32 * k); } return acc + d; }, 0);
  const cov = s.sectors.length ? Math.round(s.sectors.reduce((a, x) => a + (x.cov || 0), 0) / s.sectors.length) : 0;
  return { min: Math.round((end - s.startedAt) / 60000), teams: s.teams.length, people: s.members.length, sectors: s.sectors.length, cov, clues: s.log.filter((e) => !e.deleted && isClue(e.code) || e.code === REPORT.FOUND).length, km: Math.round(km * 10) / 10 };
}
