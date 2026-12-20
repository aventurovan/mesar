/* MeSAR — czas pracy zespołów (dowódca): ile zespół jest w terenie bez przerwy i łącznie w akcji, ostrzeżenia zmęczenia.
 * W terenie = status „Przeszukuje” albo „Powrót”; przerwa = „W gotowości” albo „Zakończył”.
 * Historia zmian statusu zapisywana w urządzeniu dowódcy (per akcja), budowana z teamStatus() — działa dla zespołów z radiem i bez.
 * Progi (Zespoły → Czas pracy): ostrzeżenie po N h ciągłej pracy, alarm po M h, łączny limit akcji; krótka przerwa < X min nie zeruje licznika. */
import { store, Emitter } from './util.js';
import { A, sar, teamList, teamStatus } from './sar.js';
import { REPORT } from './sarproto.js';

export const worktime = new Emitter();
export const WT_DEF = { warn: 180, alarm: 240, total: 600, minBreak: 20 }; // minuty
export const wtCfg = () => ({ ...WT_DEF, ...store.get('wtCfg', {}) });
export const setWtCfg = (k, v) => { store.set('wtCfg', { ...store.get('wtCfg', {}), [k]: v }); worktime.emit('change'); };
const FIELD = new Set([REPORT.ST_SEARCHING, REPORT.ST_RETURN]);
const hkey = () => 'wt:' + (A.action ? A.action.id : 'x');
let hist = null, hfor = null; // no → [{st, at}]
const load = () => { if (hfor === hkey()) return; hfor = hkey(); hist = new Map(store.get(hkey(), [])); };
const save = () => store.set(hkey(), [...hist]);
/** po wpisaniu czasu pracy z innego urządzenia konta (zmiany.js) */
export const wtReload = () => { hfor = null; };

function observe() {
  if (!A.action) return; load();
  let ch = false;
  for (const t of teamList()) {
    const s = teamStatus(t), h = hist.get(t.no) || [];
    const last = h[h.length - 1];
    if (!last || last.st !== s.status) { h.push({ st: s.status, at: Math.max(s.at || Date.now(), last ? last.at : 0, A.action.startedAt || 0) }); hist.set(t.no, h.slice(-200)); ch = true; }
  }
  if (ch) { save(); worktime.emit('change'); }
}
sar.on('change', observe);
setInterval(observe, 30000);

/** czas pracy zespołu: {inField, cont (ms ciągłej pracy), total (ms w terenie w akcji), brk (ms bieżącej przerwy), level: '' | 'warn' | 'alarm' | 'total'} */
export function teamWork(no, now = Date.now()) {
  load();
  const c = wtCfg(), h = hist.get(no) || [];
  let total = 0, cont = 0, inField = false, since = 0, brkStart = 0;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[i + 1], end = b ? b.at : now, len = Math.max(0, end - a.at);
    if (FIELD.has(a.st)) {
      total += len;
      // ciągła praca: krótka przerwa (< minBreak) nie zeruje licznika
      if (!since || (brkStart && a.at - brkStart >= c.minBreak * 60e3)) since = a.at;
      brkStart = 0;
    } else if (!brkStart) brkStart = a.at;
    inField = FIELD.has(a.st) && !b;
  }
  if (since && (!brkStart || now - brkStart < c.minBreak * 60e3)) cont = (brkStart || now) - since;
  const brk = brkStart ? now - brkStart : 0;
  const level = total > 0 && total >= c.total * 60e3 ? 'total' : cont > 0 && cont >= c.alarm * 60e3 ? 'alarm' : cont > 0 && cont >= c.warn * 60e3 ? 'warn' : '';
  return { inField, cont, total, brk, level };
}
export const hm = (ms) => { const m = Math.floor(ms / 60e3); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
/** zespoły wymagające uwagi (dla paska alarmów) */
export function tiredTeams() { return teamList().map((t) => ({ t, w: teamWork(t.no) })).filter((x) => x.w.level && (x.w.inField || x.w.level === 'total')); }
export function clearWorktime() { load(); hist = new Map(); save(); }
