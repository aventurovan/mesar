/* MeSAR — moduł BSP (drony grupy) dla dowódcy, od 12.12.2026 (makieta docs/makiety/drony-modul):
 * flota (statki powietrzne), baterie, książka lotów, rejestr zdarzeń i serwisu, misje SAR (plik KMZ/WPML dla DJI Pilot 2).
 *
 * Dane: IndexedDB „mesar-bsp” w laptopie (działa bez internetu) + synchronizacja z serwerem (/auth/bsp, wspólne dla dowódców grupy;
 * ostatni zapis wygrywa po polu upd). Rekordy: {id, kind: 'ac'|'bat'|'fl'|'ev'|'ms', upd, del?, …}.
 *
 * Loty zapisują się same, gdy dron przysyła telemetrię (DJI Cloud API przez serwer bazy — „src":"dji"; dziś w demo) albo gdy
 * dron z floty jest widoczny w Remote ID (numer seryjny = numer z Remote ID). Loty bez łączności dochodzą z logów aparatury
 * (FlightRecord *.txt z DJI Pilot 2): wersja 13+ jest szyfrowana — klucze daje DJI przez serwer MeSAR (sekret DJI_API_KEY);
 * bez nich lot wchodzi z samego nagłówka logu (czas, dystans, wysokość, numery seryjne), bez trasy.
 *
 * Przeglądy wg programu serwisowego DJI: podstawowy 200 h / 6 mies., rozszerzony 400 h / 12 mies., pełny 600 h / 18 mies.
 * (co nastąpi pierwsze); śmigła M300 300 h / 12 mies., Matrice 4T 200 h / 12 mies., Matrice 4TD (Dock 3) 500 h / 12 mies.
 * Wszystkie progi można zmienić w karcie BSP. */
import { Emitter, store } from './util.js';
import { apiCall, apiReady, canCommand } from './account.js';
import { A, label } from './sar.js';
import { DR, drones } from './drones.js';

export const bsp = new Emitter();   // zdarzenia: change
export const B = { ac: new Map(), bat: new Map(), fl: new Map(), ev: new Map(), ms: new Map(), ready: false, sync: { at: 0, err: null }, live: new Map() };
const KINDS = ['ac', 'bat', 'fl', 'ev', 'ms'];
const changed = () => bsp.emit('change');
export const newId = (k) => k + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- modele i normy ---------- */
export const MODELS = {
  M4TD: { name: 'Matrice 4TD (Dock 3)', dock: true, maxMin: 54, cams: { ir: 36, wide: 73 }, props: { h: 500, mo: 12 }, wpml: [100, 1], payload: [99, 0] },
  M4T: { name: 'Matrice 4T', maxMin: 49, cams: { ir: 36, wide: 73 }, props: { h: 200, mo: 12 }, wpml: [99, 1], payload: [89, 0] },
  M300: { name: 'Matrice 300 RTK', maxMin: 55, cams: { ir: 33, wide: 66 }, props: { h: 300, mo: 12 }, wpml: [60, 0], payload: [43, 0] },
  inny: { name: 'Inny', maxMin: 30, cams: { ir: 40, wide: 70 }, props: { h: 200, mo: 12 }, wpml: null, payload: null },
};
/* przeglądy DJI (co nastąpi pierwsze) */
export const SVC = [{ k: 'basic', n: 'podstawowy', h: 200, mo: 6 }, { k: 'std', n: 'rozszerzony', h: 400, mo: 12 }, { k: 'prem', n: 'pełny', h: 600, mo: 18 }];
const MO = 30.44 * 864e5;
export const modelOf = (ac) => MODELS[ac && ac.model] || MODELS.inny;

/* ---------- pamięć (IndexedDB) ---------- */
let dbp = null;
const db = () => (dbp ||= new Promise((res, rej) => { const r = indexedDB.open('mesar-bsp', 1); r.onupgradeneeded = () => r.result.createObjectStore('rec', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
async function idbAll() { const d = await db(); return new Promise((res, rej) => { const q = d.transaction('rec').objectStore('rec').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); }); }
async function idbPut(recs) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('rec', 'readwrite'); const o = t.objectStore('rec'); for (const r of recs) o.put(r); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
const place = (r) => { const m = B[r.kind]; if (!m) return; if (r.del) m.delete(r.id); else m.set(r.id, r); };

export async function initBsp() {
  if (B.ready) return;
  try { (await idbAll()).forEach(place); } catch { /* bez IndexedDB (prywatne okno) — tylko w pamięci */ }
  B.ready = true; changed();
  setInterval(syncBsp, 60e3); setTimeout(syncBsp, 3000);
  drones.on('change', recordTick); setInterval(recordTick, 5000);
}

/** zapis rekordu (nowy albo zmiana); zwraca rekord */
export function save(kind, rec) {
  const r = { ...rec, kind, id: rec.id || newId(kind), upd: Date.now(), dirty: 1 };
  place(r); idbPut([r]).catch(() => {}); changed(); clearTimeout(save.t); save.t = setTimeout(syncBsp, 1500);
  return r;
}
export function remove(id) { for (const k of KINDS) { const r = B[k].get(id); if (r) { save(k, { ...r, del: 1 }); return; } } }

/* ---------- synchronizacja z serwerem ---------- */
let syncing = false;
export async function syncBsp() {
  if (syncing || !apiReady() || !canCommand() || navigator.onLine === false) return;
  syncing = true;
  try {
    const all = await idbAll().catch(() => []);
    const dirty = all.filter((r) => r.dirty);
    if (dirty.length) {
      for (let i = 0; i < dirty.length; i += 100) {
        const part = dirty.slice(i, i + 100).map(({ dirty: _d, ...r }) => r);
        const j = await apiCall('/auth/bsp', { method: 'POST', body: { items: part } });
        if (!j.ok) throw new Error(j.message || 'zapis na serwerze: ' + j.status);
      }
      const clean = dirty.map(({ dirty: _d, ...r }) => r);
      await idbPut(clean); clean.forEach((r) => { const m = B[r.kind]; if (m && m.has(r.id)) m.set(r.id, r); });
    }
    let since = store.get('bspSince', 0), more = true;
    while (more) {
      const j = await apiCall('/auth/bsp?since=' + since);
      if (!j.ok) throw new Error(j.message || 'odczyt z serwera: ' + j.status);
      const take = [];
      for (const it of j.items || []) { const cur = B[it.kind] && (B[it.kind].get(it.id) || null); if (!cur || cur.upd < it.upd) take.push(it); }
      if (take.length) { await idbPut(take); take.forEach(place); }
      since = j.now || since; more = !!j.more;
    }
    store.set('bspSince', since);
    B.sync = { at: Date.now(), err: null };
  } catch (e) { B.sync = { at: B.sync.at, err: e.message }; }
  syncing = false; changed();
}

/* ---------- lista i obliczenia ---------- */
export const aircraft = () => [...B.ac.values()].sort((a, b) => String(a.name).localeCompare(b.name, 'pl', { numeric: true }));
export const batteries = () => [...B.bat.values()].sort((a, b) => String(a.name).localeCompare(b.name, 'pl', { numeric: true }));
export const flights = () => [...B.fl.values()].sort((a, b) => b.start - a.start);
export const events = (acId) => [...B.ev.values()].filter((e) => !acId || e.ac === acId).sort((a, b) => b.at - a.at);
export const acFlights = (acId) => flights().filter((f) => f.ac === acId);
/* nalot w minutach (z lotów + nalot sprzed MeSAR wpisany przy dodaniu) */
export const acMinutes = (ac) => (+ac.minutes0 || 0) + acFlights(ac.id).reduce((s, f) => s + (f.dur || 0) / 60, 0);
export const acCount = (ac) => (+ac.flights0 || 0) + acFlights(ac.id).length;
const minutesBetween = (ac, from) => acFlights(ac.id).filter((f) => f.start >= from).reduce((s, f) => s + (f.dur || 0) / 60, 0);
/* następny przegląd: najbliższy z progów godzin i miesięcy od ostatniego przeglądu (albo od dodania drona) */
export function nextService(ac) {
  const lim = ac.svc || {};
  const out = [];
  for (const s of SVC) {
    const h = lim[s.k + 'H'] ?? s.h, mo = lim[s.k + 'Mo'] ?? s.mo, last = (ac.last || {})[s.k] || ac.since || ac.upd;
    const usedH = minutesBetween(ac, last) / 60, leftH = h - usedH, due = last + mo * MO;
    out.push({ ...s, h, mo, last, leftH, due, leftD: (due - Date.now()) / 864e5 });
  }
  const p = modelOf(ac).props, pl = (ac.last || {}).props || ac.since || ac.upd, ph = lim.propsH ?? p.h, pm = lim.propsMo ?? p.mo;
  out.push({ k: 'props', n: 'śmigła', h: ph, mo: pm, last: pl, leftH: ph - minutesBetween(ac, pl) / 60, due: pl + pm * MO, leftD: (pl + pm * MO - Date.now()) / 864e5 });
  return out;
}
/* najpilniejszy przegląd i stan: ok | soon (≤ 10% godzin albo ≤ 14 dni) | due */
export function acState(ac) {
  if (ac.off) return { st: 'off', txt: 'wyłączony' };
  const l = nextService(ac).filter((s) => s.k === 'basic' || s.k === 'props');
  const worst = l.map((s) => ({ s, r: Math.min(s.leftH / s.h, s.leftD / (s.mo * 30.44)) })).sort((a, b) => a.r - b.r)[0];
  const s = worst.s, st = s.leftH <= 0 || s.leftD <= 0 ? 'due' : s.leftH <= s.h * 0.1 || s.leftD <= 14 ? 'soon' : 'ok';
  return { st, s, txt: `${s.k === 'props' ? 'śmigła' : 'przegląd ' + s.n}: ${s.leftH <= 0 || s.leftD <= 0 ? 'teraz' : s.leftD < s.leftH * 30 ? 'za ' + Math.max(0, Math.round(s.leftD)) + ' dni' : 'za ' + fmtH(s.leftH * 60)}` };
}
export const fmtH = (min) => { const m = Math.round(min); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };
export const batCycles = (b) => (+b.cycles0 || 0) + flights().filter((f) => (f.bats || []).some((x) => x.id === b.id)).length;
export const batLast = (b) => { const f = flights().find((x) => (x.bats || []).some((y) => y.id === b.id)); return f ? f.end || f.start : 0; };
/* stan baterii: wpisany przez dowódcę albo podpowiedź z kondycji (< 75% → tylko szkolenia, < 60% → wycofać) */
export const batState = (b) => b.state || (b.health && b.health < 60 ? 'off' : b.health && b.health < 75 ? 'train' : 'ok');
export const BAT_ST = { ok: 'OK', train: 'TYLKO SZKOLENIA', off: 'WYCOFANA' };

/* lista „przed następną akcją” */
export function readiness() {
  const out = [];
  for (const ac of aircraft()) { const s = acState(ac); if (s.st === 'due') out.push(`${ac.name}: ${s.txt} — nie do akcji`); else if (s.st === 'soon') out.push(`${ac.name}: ${s.txt}`); }
  for (const b of batteries()) {
    const st = batState(b), lf = flights().find((f) => (f.bats || []).some((x) => x.id === b.id));
    const end = lf && (lf.bats.find((x) => x.id === b.id) || {}).to;
    if (st === 'ok' && end != null && end < 50 && Date.now() - (lf.end || lf.start) < 7 * 864e5) out.push(`Naładować ${b.name} (po locie ${end}%)`);
    if (st === 'train') out.push(`${b.name} tylko na szkolenia`);
  }
  const miss = flights().filter((f) => !f.action || (!f.pilot && !f.dock)).length;
  if (miss) out.push(`${miss} ${miss === 1 ? 'lot czeka' : 'lotów czeka'} na uzupełnienie (akcja lub pilot)`);
  return out;
}

/* ---------- rodzaj akcji: akcja / ćwiczenie / szkolenie ---------- */
export const actionKind = (name) => (/szkol/i.test(name || '') ? 'sz' : /ćwicz|cwicz|trening|demo/i.test(name || '') ? 'cw' : 'ak');
export const KIND_TXT = { ak: 'AKCJA', cw: 'ĆWICZENIE', sz: 'SZKOLENIE' };
const actionRef = () => (A.action ? { id: A.action.id, name: A.action.name || 'Akcja', at: A.action.startedAt, k: actionKind(A.action.name) } : null);
/* piloci: osoby w akcji, które mają MeSAR (dołączone) — [{id, name}] */
export const pilotsInAction = () => (A.action ? [...A.members.keys()].filter((id) => id > 0).map((id) => ({ id, name: label(id) })).sort((a, b) => a.name.localeCompare(b.name, 'pl')) : []);

/* ---------- zapis lotów z telemetrii ---------- */
const R = Math.PI / 180;
export const distM = (a, b) => { const x = (b[1] - a[1]) * Math.cos(((a[0] + b[0]) / 2) * R) * 111320, y = (b[0] - a[0]) * 110540; return Math.hypot(x, y); };
export const acForDrone = (d) => aircraft().find((a) => (a.sn && d.id && String(d.id).toUpperCase() === String(a.sn).toUpperCase()) || (a.mac && a.mac === d.mac));
let sectorOf = () => null;
export const setSectorOf = (f) => (sectorOf = f);
export function recordTick() {
  const now = Date.now();
  for (const d of DR.list.values()) {
    const ac = acForDrone(d);
    if (d.src !== 'dji' && !ac) continue;                     // obcy dron z Remote ID — nie nasz lot
    const seen = now - d.seen < 15e3, agl = isFinite(d.agl) ? d.agl : isFinite(d.h) ? d.h : 0, moving = agl > 1.5 || (isFinite(d.spd) && d.spd > 0.7);
    let L = B.live.get(d.mac);
    if (!L && seen && moving) {
      L = { id: newId('fl'), mac: d.mac, ac: ac ? ac.id : null, acName: ac ? ac.name : d.id || d.model || 'Dron', model: d.model || (ac && ac.model) || '', sn: d.id || '', dock: !!d.dock,
        start: d.seen, end: d.seen, track: [], maxAgl: 0, dist: 0, batFrom: isFinite(d.bat) ? Math.round(d.bat) : null, batTo: null, action: actionRef(), sectors: [], src: d.src === 'dji' ? (d.dock ? 'dock' : 'auto') : 'rid', still: 0 };
      B.live.set(d.mac, L);
    }
    if (!L) continue;
    if (!L.ac && ac) { L.ac = ac.id; L.acName = ac.name; L.model = L.model || ac.model; }   // dron dopisany do floty w trakcie lotu
    if (seen) {
      L.end = d.seen; L.maxAgl = Math.max(L.maxAgl, agl);
      if (isFinite(d.bat)) L.batTo = Math.round(d.bat);
      const p = [+d.lat.toFixed(6), +d.lon.toFixed(6), Math.round(agl), Math.round((d.seen - L.start) / 1000)], last = L.track[L.track.length - 1];
      if (!last || distM(last, p) > 12 || p[3] - last[3] > 20) { if (last) L.dist += distM(last, p); L.track.push(p); }
      const sec = sectorOf(d); if (sec && !L.sectors.includes(sec)) L.sectors.push(sec);
      L.still = moving ? 0 : L.still || now;
    }
    const landed = L.still && now - L.still > 25e3, lost = now - d.seen > 60e3;
    if (landed || lost) finishLive(L);
  }
  for (const L of B.live.values()) if (!DR.list.has(L.mac)) finishLive(L);
}
function finishLive(L) {
  B.live.delete(L.mac);
  const dur = Math.round((L.end - L.start) / 1000);
  if (dur < 30) return;                                       // krótki skok — nie lot
  const tr = thin(L.track, 600);
  save('fl', { id: L.id, ac: L.ac, acName: L.acName, model: L.model, sn: L.sn, dock: L.dock, start: L.start, end: L.end, dur, maxAgl: Math.round(L.maxAgl), dist: Math.round(L.dist),
    bats: L.batFrom != null ? [{ id: null, from: L.batFrom, to: L.batTo }] : [], action: L.action, sectors: L.sectors, src: L.src, track: tr, pilot: (B.pilotFor || {})[L.ac] || null });
}
/* wybór pilota przed lotem (z misji albo z listy) — zapamiętany dla drona do końca akcji */
export function setPilotFor(acId, p) { B.pilotFor = { ...(B.pilotFor || {}), [acId]: p }; }
export const thin = (t, n) => { if (!t || t.length <= n) return t || []; const k = t.length / n, o = []; for (let i = 0; i < n; i++) o.push(t[Math.floor(i * k)]); o.push(t[t.length - 1]); return o; };

/* ---------- import logów DJI (FlightRecord *.txt z DJI Pilot 2) ---------- */
let parserP = null;
const parser = () => (parserP ||= import('../vendor/dji-log-parser.js'));
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
/** jeden plik → lot (albo błąd); bez kluczy DJI (wersja 13+, brak sekretu albo internetu) lot powstaje z samego nagłówka */
export async function importLog(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { DJILog } = await parser();
  const log = new DJILog(bytes);
  const d = log.details, ver = log.version;
  const start = Date.parse(d.startTime) || file.lastModified || Date.now();
  const id = 'fl-imp-' + hashStr((d.aircraftSn || '') + start + d.totalTime);
  if (B.fl.has(id)) return { dup: true, f: B.fl.get(id) };
  let frames = null, note = '';
  try {
    if (ver >= 13) {
      if (!apiReady()) throw new Error('bez konta i internetu nie da się pobrać kluczy DJI');
      const j = await apiCall('/auth/bsp/keys', { method: 'POST', body: log.keychainsRequest() });
      if (!j.ok) throw new Error(j.message || 'DJI: ' + j.status);
      frames = log.frames(j.data);
    } else frames = log.frames();
  } catch (e) { note = 'Bez trasy: ' + e.message; }
  const sn = String(d.aircraftSn || '').trim(), ac = aircraft().find((a) => a.sn && a.sn.toUpperCase() === sn.toUpperCase());
  const bsn = String(d.batterySn || '').trim(), bat = bsn && batteries().find((b) => b.sn && b.sn.toUpperCase() === bsn.toUpperCase());
  let track = [], maxAgl = d.maxHeight || 0, batFrom = null, batTo = null;
  if (frames && frames.length) {
    const t0 = frames[0].custom && frames[0].custom.dateTime ? Date.parse(frames[0].custom.dateTime) : start;
    for (const f of frames) {
      const o = f.osd || {}; if (!o.latitude || !o.longitude) continue;
      const t = f.custom && f.custom.dateTime ? Math.round((Date.parse(f.custom.dateTime) - t0) / 1000) : Math.round(o.flyTime || 0);
      const p = [+o.latitude.toFixed(6), +o.longitude.toFixed(6), Math.round(o.height || 0), t], last = track[track.length - 1];
      if (!last || distM(last, p) > 12) track.push(p);
      maxAgl = Math.max(maxAgl, o.height || 0);
      const cl = f.battery && f.battery.chargeLevel; if (cl) { if (batFrom == null) batFrom = Math.round(cl); batTo = Math.round(cl); }
    }
  }
  const f = save('fl', { id, ac: ac ? ac.id : null, acName: ac ? ac.name : d.aircraftName || 'Dron', model: ac ? ac.model : '', sn, start, end: start + (d.totalTime || 0) * 1000, dur: Math.round(d.totalTime || 0),
    maxAgl: Math.round(maxAgl), dist: Math.round(d.totalDistance || 0), bats: [{ id: bat ? bat.id : null, sn: bsn, from: batFrom, to: batTo }], action: null, sectors: [], src: 'import', track: thin(track, 600), pilot: null, note, logVer: ver });
  return { f, note };
}

/* ---------- eksport książki lotów (CSV, średnik — Excel po polsku) ---------- */
export function flightsCsv(list = flights()) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const d = (t) => (t ? new Date(t).toLocaleString('pl-PL') : '');
  const rows = [['Data i godzina startu', 'Lądowanie', 'BSP', 'Model', 'Nr seryjny', 'Pilot', 'Rodzaj', 'Akcja', 'Sektory', 'Czas [min]', 'Maks. wys. nad terenem [m]', 'Trasa [km]', 'Baterie', 'Źródło', 'Uwagi']];
  for (const f of list) rows.push([d(f.start), d(f.end), f.acName, f.model, f.sn, f.pilot ? f.pilot.name : f.dock ? 'Dock 3 (automat)' : '', f.action ? KIND_TXT[f.action.k] : '', f.action ? f.action.name : '', (f.sectors || []).join(' '), Math.round((f.dur || 0) / 6) / 10, f.maxAgl, ((f.dist || 0) / 1000).toFixed(2).replace('.', ','),
    (f.bats || []).map((b) => `${b.id ? (B.bat.get(b.id) || {}).name || '' : b.sn || '?'} ${b.from ?? '?'}→${b.to ?? '?'}%`).join(', '), SRC_TXT[f.src] || f.src, f.note || '']);
  return '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n');
}
export const SRC_TXT = { auto: 'auto · Pilot 2', dock: 'auto · Dock 3', rid: 'auto · Remote ID', import: 'import · log', manual: 'ręcznie' };

/* ---------- misje SAR: trasy dla jednego albo kilku dronów ---------- */
const mLat = 110540, mLon = (lat) => 111320 * Math.cos(lat * R);
const toXY = (o, p) => [(p.lon - o.lon) * mLon(o.lat), (p.lat - o.lat) * mLat];
const toLL = (o, x, y) => ({ lat: o.lat + y / mLat, lon: o.lon + x / mLon(o.lat) });
/* szerokość kadru na ziemi i odstęp pasów */
export function swath(model, cam, agl, overlap) { const hf = (MODELS[model] || MODELS.inny).cams[cam] || 60; const w = 2 * agl * Math.tan((hf * R) / 2); return { w, sp: Math.max(5, w * (1 - overlap / 100)) }; }
/* najdłuższy bok wielokąta — kierunek pasów (wzdłuż dłuższego boku, mniej nawrotów) */
function mainAngle(xy) { let best = 0, ang = 0; for (let i = 0; i < xy.length; i++) { const a = xy[i], b = xy[(i + 1) % xy.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } } return ang; }
/* pasy równoległe przez wielokąt: odcinki [[x,y],[x,y]] w kolejności przesuwania */
function lanes(xy, ang, sp) {
  const u = [Math.cos(ang), Math.sin(ang)], v = [-u[1], u[0]];
  const vs = xy.map((p) => p[0] * v[0] + p[1] * v[1]), lo = Math.min(...vs), hi = Math.max(...vs), out = [];
  for (let s = lo + sp / 2; s < hi; s += sp) {
    const cut = [];
    for (let i = 0; i < xy.length; i++) { const a = xy[i], b = xy[(i + 1) % xy.length], da = a[0] * v[0] + a[1] * v[1] - s, db = b[0] * v[0] + b[1] * v[1] - s; if ((da < 0) !== (db < 0)) { const t = da / (da - db); cut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    if (cut.length < 2) continue;
    cut.sort((p, q) => p[0] * u[0] + p[1] * u[1] - (q[0] * u[0] + q[1] * u[1]));
    out.push([cut[0], cut[cut.length - 1]]);
  }
  return out;
}
const pathLen = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
/** plan: {pattern: 'pasy'|'kwadrat'|'linia'|'obwod', poly:[{lat,lon}], center:{lat,lon}, line:[{lat,lon}], drones:[{acId, model}], cam, agl, overlap, speed, radius}
 *  → {parts: [{acId, path:[{lat,lon}], len, min, batPct}], sp, w} */
export function planMission(o) {
  const ref = o.poly && o.poly.length ? o.poly[0] : o.center || (o.line && o.line[0]);
  if (!ref) return null;
  const n = Math.max(1, o.drones.length), model = (o.drones[0] || {}).model || 'M4T';
  const { w, sp } = swath(model, o.cam, o.agl, o.overlap);
  let groups = [];
  if (o.pattern === 'pasy' && o.poly && o.poly.length > 2) {
    const xy = o.poly.map((p) => toXY(ref, p)), L = lanes(xy, mainAngle(xy), sp);
    const per = Math.ceil(L.length / n);
    for (let k = 0; k < n; k++) { const part = L.slice(k * per, (k + 1) * per), pts = []; part.forEach((s, i) => { const a = i % 2 ? [s[1], s[0]] : s; pts.push(a[0], a[1]); }); if (pts.length) groups.push(pts); }
  } else if (o.pattern === 'obwod' && o.poly && o.poly.length > 2) {
    const xy = o.poly.map((p) => toXY(ref, p)), c = xy.reduce((a, p) => [a[0] + p[0] / xy.length, a[1] + p[1] / xy.length], [0, 0]);
    const rings = []; for (let k = 0; k < 3; k++) { const f = Math.max(0.15, 1 - ((k + 0.5) * sp) / Math.max(...xy.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))); rings.push([...xy, xy[0]].map((p) => [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f])); }
    for (let k = 0; k < n; k++) groups.push(rings.filter((_, i) => i % n === k).flat());
  } else if (o.pattern === 'kwadrat' && o.center) {
    const R0 = o.radius || 300, pts = [[0, 0]]; let x = 0, y = 0, l = sp, dir = 0;
    while (Math.max(Math.abs(x), Math.abs(y)) < R0) { for (let r = 0; r < 2; r++) { const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][dir % 4]; x += d[0] * l; y += d[1] * l; pts.push([x, y]); dir++; } l += sp; }
    groups = [pts]; // kwadrat rozszerzający — jeden dron (od punktu)
  } else if (o.pattern === 'linia' && o.line && o.line.length > 1) {
    const xy = o.line.map((p) => toXY(ref, p)), off = (k) => { const out = []; for (let i = 0; i < xy.length; i++) { const a = xy[Math.max(0, i - 1)], b = xy[Math.min(xy.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; out.push([xy[i][0] - ((b[1] - a[1]) / l) * k, xy[i][1] + ((b[0] - a[0]) / l) * k]); } return out; };
    const offs = n > 1 ? [-sp / 2, sp / 2] : [0]; groups = offs.slice(0, n).map((k, i) => (i % 2 ? off(k).reverse() : off(k)));
  }
  const parts = groups.map((g, k) => {
    const d = o.drones[k] || o.drones[0] || {}, len = pathLen(g), min = len / Math.max(1, o.speed) / 60 + 1.5 + (g.length / 2) * 0.08;   // + start/lądowanie i nawroty
    const max = (MODELS[d.model] || MODELS.inny).maxMin;
    return { acId: d.acId, model: d.model, path: g.map((p) => toLL(ref, p[0], p[1])), len, min, batPct: Math.round((min / (max * 0.8)) * 100) };
  });
  return { parts, w, sp };
}
/* punkty co ok. 50 m z wysokością względem startu (stała wysokość nad terenem z NMT: elev(punkt) − elev(start) + agl);
 * elevAt(lat, lon) → Promise<m n.p.m. | null> (bez NMT: stała wysokość względem startu) */
export async function waypoints(path, agl, elevAt, start) {
  const pts = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[i + 1]; pts.push(a);
    if (b) { const d = distM([a.lat, a.lon], [b.lat, b.lon]), k = Math.floor(d / 50); for (let j = 1; j < k; j++) pts.push({ lat: a.lat + ((b.lat - a.lat) * j) / k, lon: a.lon + ((b.lon - a.lon) * j) / k }); }
  }
  const safe = async (p) => { try { const e = await elevAt(p.lat, p.lon); return isFinite(e) ? e : null; } catch { return null; } };
  const e0 = start ? await safe(start) : null, es = await Promise.all(pts.map(safe));
  return pts.map((p, i) => ({ lat: p.lat, lon: p.lon, h: Math.max(15, Math.round(agl + (es[i] != null && e0 != null ? es[i] - e0 : 0))) }));
}

/* ---------- plik KMZ (DJI WPML) dla DJI Pilot 2: wpmz/template.kml + wpmz/waylines.wpml ---------- */
export function kmz({ name, model, wps, speed, cam }) {
  const M = MODELS[model] || MODELS.M4T, [de, ds] = M.wpml || [99, 1], [pe, ps] = M.payload || [89, 0], now = Date.now();
  const pm = (p, i) => `
      <Placemark><Point><coordinates>${p.lon.toFixed(7)},${p.lat.toFixed(7)}</coordinates></Point>
        <wpml:index>${i}</wpml:index><wpml:executeHeight>${p.h}</wpml:executeHeight><wpml:waypointSpeed>${speed}</wpml:waypointSpeed>
        <wpml:waypointHeadingParam><wpml:waypointHeadingMode>followWayline</wpml:waypointHeadingMode></wpml:waypointHeadingParam>
        <wpml:waypointTurnParam><wpml:waypointTurnMode>toPointAndStopWithDiscontinuityCurvature</wpml:waypointTurnMode><wpml:waypointTurnDampingDist>0</wpml:waypointTurnDampingDist></wpml:waypointTurnParam>
        <wpml:useStraightLine>1</wpml:useStraightLine>${i === 0 ? `
        <wpml:actionGroup><wpml:actionGroupId>0</wpml:actionGroupId><wpml:actionGroupStartIndex>0</wpml:actionGroupStartIndex><wpml:actionGroupEndIndex>${wps.length - 1}</wpml:actionGroupEndIndex><wpml:actionGroupMode>sequence</wpml:actionGroupMode>
          <wpml:actionTrigger><wpml:actionTriggerType>reachPoint</wpml:actionTriggerType></wpml:actionTrigger>
          <wpml:action><wpml:actionId>0</wpml:actionId><wpml:actionActuatorFunc>gimbalRotate</wpml:actionActuatorFunc><wpml:actionActuatorFuncParam><wpml:gimbalRotateMode>absoluteAngle</wpml:gimbalRotateMode><wpml:gimbalPitchRotateEnable>1</wpml:gimbalPitchRotateEnable><wpml:gimbalPitchRotateAngle>-90</wpml:gimbalPitchRotateAngle><wpml:gimbalRollRotateEnable>0</wpml:gimbalRollRotateEnable><wpml:gimbalRollRotateAngle>0</wpml:gimbalRollRotateAngle><wpml:gimbalYawRotateEnable>0</wpml:gimbalYawRotateEnable><wpml:gimbalYawRotateAngle>0</wpml:gimbalYawRotateAngle><wpml:gimbalRotateTimeEnable>0</wpml:gimbalRotateTimeEnable><wpml:gimbalRotateTime>0</wpml:gimbalRotateTime><wpml:payloadPositionIndex>0</wpml:payloadPositionIndex></wpml:actionActuatorFuncParam></wpml:action>
          <wpml:action><wpml:actionId>1</wpml:actionId><wpml:actionActuatorFunc>startRecord</wpml:actionActuatorFunc><wpml:actionActuatorFuncParam><wpml:payloadPositionIndex>0</wpml:payloadPositionIndex><wpml:useGlobalPayloadLensIndex>0</wpml:useGlobalPayloadLensIndex><wpml:payloadLensIndex>${cam === 'ir' ? 'ir' : 'wide'}</wpml:payloadLensIndex></wpml:actionActuatorFuncParam></wpml:action>
        </wpml:actionGroup>` : ''}
      </Placemark>`;
  const cfg = `<wpml:missionConfig><wpml:flyToWaylineMode>safely</wpml:flyToWaylineMode><wpml:finishAction>goHome</wpml:finishAction><wpml:exitOnRCLost>executeLostAction</wpml:exitOnRCLost><wpml:executeRCLostAction>goBack</wpml:executeRCLostAction><wpml:takeOffSecurityHeight>${Math.max(20, Math.min(120, wps[0] ? wps[0].h : 50))}</wpml:takeOffSecurityHeight><wpml:globalTransitionalSpeed>${speed}</wpml:globalTransitionalSpeed><wpml:droneInfo><wpml:droneEnumValue>${de}</wpml:droneEnumValue><wpml:droneSubEnumValue>${ds}</wpml:droneSubEnumValue></wpml:droneInfo><wpml:payloadInfo><wpml:payloadEnumValue>${pe}</wpml:payloadEnumValue><wpml:payloadSubEnumValue>${ps}</wpml:payloadSubEnumValue><wpml:payloadPositionIndex>0</wpml:payloadPositionIndex></wpml:payloadInfo></wpml:missionConfig>`;
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="http://www.dji.com/wpmz/1.0.2">\n  <Document>';
  const template = `${head}
    <wpml:author>MeSAR</wpml:author><wpml:createTime>${now}</wpml:createTime><wpml:updateTime>${now}</wpml:updateTime>
    ${cfg}
    <Folder><wpml:templateType>waypoint</wpml:templateType><wpml:templateId>0</wpml:templateId>
      <wpml:waylineCoordinateSysParam><wpml:coordinateMode>WGS84</wpml:coordinateMode><wpml:heightMode>relativeToStartPoint</wpml:heightMode></wpml:waylineCoordinateSysParam>
      <wpml:autoFlightSpeed>${speed}</wpml:autoFlightSpeed><wpml:globalHeight>${wps[0] ? wps[0].h : 60}</wpml:globalHeight><wpml:caliFlightEnable>0</wpml:caliFlightEnable><wpml:gimbalPitchMode>usePointSetting</wpml:gimbalPitchMode>
      <wpml:globalWaypointHeadingParam><wpml:waypointHeadingMode>followWayline</wpml:waypointHeadingMode></wpml:globalWaypointHeadingParam><wpml:globalWaypointTurnMode>toPointAndStopWithDiscontinuityCurvature</wpml:globalWaypointTurnMode><wpml:globalUseStraightLine>1</wpml:globalUseStraightLine>${wps.map((p, i) => pm(p, i).replace(/<wpml:executeHeight>/, '<wpml:height>').replace(/<\/wpml:executeHeight>/, '</wpml:height><wpml:useGlobalHeight>0</wpml:useGlobalHeight><wpml:useGlobalSpeed>1</wpml:useGlobalSpeed><wpml:useGlobalHeadingParam>1</wpml:useGlobalHeadingParam><wpml:useGlobalTurnParam>1</wpml:useGlobalTurnParam>')).join('')}
    </Folder>
  </Document>
</kml>
`;
  const waylines = `${head}
    ${cfg}
    <Folder><wpml:templateId>0</wpml:templateId><wpml:executeHeightMode>relativeToStartPoint</wpml:executeHeightMode><wpml:waylineId>0</wpml:waylineId><wpml:distance>0</wpml:distance><wpml:duration>0</wpml:duration><wpml:autoFlightSpeed>${speed}</wpml:autoFlightSpeed>${wps.map(pm).join('')}
    </Folder>
  </Document>
</kml>
`;
  return zipStore([['wpmz/template.kml', template], ['wpmz/waylines.wpml', waylines]], name);
}
/* ZIP bez kompresji (STORE) — tyle wystarczy na KMZ */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const [n, txt] of files) {
    const name = enc.encode(n), data = typeof txt === 'string' ? enc.encode(txt) : txt, c = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const z = new DataView(new ArrayBuffer(46)); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x0800, true); z.setUint32(16, c, true); z.setUint32(20, data.length, true); z.setUint32(24, data.length, true); z.setUint16(28, name.length, true); z.setUint32(42, off, true);
    cen.push(new Uint8Array(z.buffer), name); off += 30 + name.length + data.length;
  }
  const csz = cen.reduce((s, a) => s + a.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/vnd.google-earth.kmz' });
}
