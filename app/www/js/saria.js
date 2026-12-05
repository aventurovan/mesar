/* MeSAR — połączenie z SARIA (planowanie akcji). Umowa: docs/saria-api.openapi.yaml (źródło prawdy: repo lczernik/saria-mesar, wersja 0.2-draft).
 * Zasady umowy: strefy, klin i POA liczy wyłącznie SARIA — MeSAR je tylko wyświetla; uproszczenie zadania do 10 narożników (SEC_MAX) to transport;
 * obszary dowódcy z MeSAR nie mają POA i nie wracają do SARIA; wszystko z MeSAR trafia do skrzynki „do zatwierdzenia”.
 *
 * Tryby:
 *  - „przez serwer MeSAR” (docelowo): aplikacja dowódcy → https://api.<domena>/saria/… z tokenem X-MeSAR-Token,
 *    serwer dokłada klucz SARIA (sekret) — klucz nigdy nie trafia do telefonu;
 *  - „bezpośrednio” (tylko testy, atrapa tools/saria-mock): adres API i klucz testowy wpisane w Ustawieniach.
 * Plan pobierany co 90 s z ETag (bez zmian → 304). Plan zawiera tylko geometrię i profil, bez danych osobowych;
 * punkty „istotne” (sensitive) widzi wyłącznie dowódca — MeSAR nie rozsyła ich ratownikom. */
import { Emitter, store } from './util.js';
import { netUrl } from './net.js';
import { SEC_MAX } from './sarproto.js';

export const saria = new Emitter(); // zdarzenia: change, plan(nowa wersja)
export const SP = { actions: null, plan: null, version: 0, at: 0, err: null, busy: false };
export const sariaCfg = () => store.get('saria', { mode: 'proxy', token: '', url: 'http://127.0.0.1:8790/api/mesar/v1', key: '', actionId: '', show: true, auto: true });
export const setSariaCfg = (c) => { store.set('saria', { ...sariaCfg(), ...c }); restartPoll(); saria.emit('change'); };
export const sariaOn = () => { const c = sariaCfg(); return c.mode === 'direct' ? !!(c.url && c.key) : !!(c.token && apiBase()); };
const changed = () => saria.emit('change');

function apiBase() {
  const c = sariaCfg();
  if (c.mode === 'direct') return c.url.replace(/\/$/, '');
  const n = netUrl(); if (!n) return '';
  return n.replace(/^ws/, 'http').replace(/\/$/, '') + '/saria';
}
function headers(json) {
  const c = sariaCfg(), h = {};
  if (c.mode === 'direct') h.Authorization = 'Bearer ' + c.key; else h['X-MeSAR-Token'] = c.token;
  if (json) h['Content-Type'] = 'application/json';
  return h;
}
let retryAt = 0; // po 429 (limit 120 zapytań/min na klucz) czekamy tyle, ile każe Retry-After
async function call(path, { method = 'GET', body, etag } = {}) {
  if (Date.now() < retryAt) throw new Error(`SARIA: limit zapytań, ponowię za ${Math.ceil((retryAt - Date.now()) / 1000)} s`);
  const h = headers(!!body); if (etag) h['If-None-Match'] = etag;
  const r = await fetch(apiBase() + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 304) return { status: 304 };
  if (r.status === 429) { const ra = parseInt(r.headers.get('Retry-After'), 10); retryAt = Date.now() + (ra > 0 ? Math.min(ra, 600) : 60) * 1000; throw new Error('SARIA: limit zapytań — chwilowa przerwa'); }
  let data = null; try { data = r.status === 204 ? null : await r.json(); } catch { /* bez treści */ }
  if (!r.ok) throw new Error(data && data.message ? data.message : `SARIA: błąd ${r.status}`);
  return { status: r.status, data, etag: r.headers.get('ETag') };
}

export async function listActions() {
  SP.busy = true; changed();
  try { const d = (await call('/actions?status=active')).data; SP.actions = Array.isArray(d) ? d : (d && d.actions) || []; SP.err = null; }
  catch (e) { SP.err = e.message; SP.actions = null; }
  SP.busy = false; changed();
  return SP.actions;
}
const planVersion = (p) => (p && ((p.saria && p.saria.plan_version) || (p.properties && p.properties.plan_version))) || 0;
/** nagłówek planu: wersja, ostrzeżenia metodyczne (pokazywać bez skracania), blokada (np. scenariusz „osoby trzecie”) */
export const planInfo = () => (SP.plan && SP.plan.saria) || null;
export async function loadPlan(force = false) {
  const c = sariaCfg(); if (!c.actionId || !sariaOn()) return null;
  try {
    const r = await call(`/actions/${encodeURIComponent(c.actionId)}/plan`, { etag: !force && SP.plan ? SP.etag : null });
    SP.at = Date.now(); SP.err = null;
    if (r.status === 304) { changed(); return SP.plan; }
    const prev = SP.version;
    SP.plan = r.data; SP.etag = r.etag; SP.version = planVersion(r.data);
    store.set('sariaPlan', { plan: SP.plan, etag: SP.etag, at: SP.at });
    if (prev && SP.version !== prev) saria.emit('plan', SP.version);
  } catch (e) { SP.err = e.message; }
  changed();
  return SP.plan;
}
{ const s = store.get('sariaPlan', null); if (s && s.plan) { SP.plan = s.plan; SP.etag = s.etag; SP.at = s.at; SP.version = planVersion(s.plan); } }
let timer = null;
function restartPoll() { clearInterval(timer); if (sariaCfg().actionId) { loadPlan(); timer = setInterval(() => { if (navigator.onLine !== false) loadPlan(); }, 90e3); } }
restartPoll();

/* elementy planu */
export const planFeatures = (kind) => (SP.plan && SP.plan.features ? SP.plan.features.filter((f) => f.properties && f.properties.kind === kind) : []);
export const planPls = () => { const f = planFeatures('pls')[0]; return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], time: f.properties.last_seen_at || f.properties.time } : null; };
/* strefy: pierścienie (wielokąty) wokół PLS; środek = PLS */
export const planZones = () => {
  const pls = planPls();
  return planFeatures('zone').map((f) => {
    const p = f.properties, c = f.geometry && f.geometry.type === 'Point' ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] } : pls || {};
    return { ...p, id: f.id || p.id, percentile: p.percentile_max ?? p.percentile, track: p.track || 't1', geometry: f.geometry && f.geometry.type !== 'Point' ? f.geometry : null, lat: c.lat, lon: c.lon };
  }).sort((a, b) => (a.track > b.track ? 1 : a.track < b.track ? -1 : a.radius_m - b.radius_m));
};
/* Zadania SARIA (umowa 0.2): zadania panelu dowódcy — strefy (`t{tor}s{nr}`) i punkty (`s0` dom/praca, `cel{nr}`) z polem task_id.
 * Zadania o własnym kształcie (kind: task) są zarezerwowane na wersję 2 — obsługujemy je, gdy się pojawią. */
export const planTasks = () => [
  ...planZones().filter((z) => z.task_id).map((z) => ({ id: z.task_id, kind: 'zone', zoneId: z.id, name: `${z.code ? z.code + ' · ' : ''}strefa ${z.percentile_min != null ? z.percentile_min + '–' : ''}${z.percentile}%`, status: z.status, pod_pct: z.pod_pct, poa_residual: z.poa_residual })),
  ...planPoints().filter((p) => p.task_id).map((p) => ({ id: p.task_id, kind: 'point', name: p.sensitive ? 'punkt istotny (tylko dowódca)' : p.label || p.category, status: p.status, sensitive: !!p.sensitive, lat: p.lat, lon: p.lon, radius_m: p.radius_m })),
  ...planFeatures('task').filter((f) => f.geometry).map((f) => ({ id: f.id || f.properties.id, kind: 'shape', ...f.properties, geometry: f.geometry })),
];
export const TASK_ID_RE = /^(s0|t[0-9]+s[0-9]+|cel[0-9]+|T-[\w-]+)$/;
export const planPoints = () => planFeatures('point').map((f) => ({ id: f.id || f.properties.id, ...f.properties, category: f.properties.category || f.properties.subtype, label: f.properties.label ?? f.properties.name ?? null, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }));
/** cele z planu (cel{nr}) w kolejności SARIA: priority 1 = sprawdzić najpierw; poa i priority to założenie projektowe SARIA, niezwalidowane na danych PL */
export const planCele = () => planPoints().filter((p) => p.category === 'cel' && p.task_id && !p.sensitive).sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
/** punkty blokad/obserwacji z modułu SARIA „Rozstaw teraz” (umowa 0.4, kind: post) wg rankingu; MeSAR nie liczy własnej listy blokad */
export const planPosts = () => planFeatures('post').map((f) => ({ id: f.id || 'post-' + f.properties.post_id, ...f.properties, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
/** uproszczenie wielokąta do ≤ n narożników (tylko na potrzeby ramki SEKTOR — transport, nie zmiana planu): usuwa wierzchołki o najmniejszym polu trójkąta */
export function simplifyRing(geom, n = SEC_MAX) {
  if (!geom || !geom.coordinates || !geom.coordinates[0]) return [];
  let r = geom.coordinates[0].map(([lon, lat]) => ({ lat: +lat.toFixed(6), lon: +lon.toFixed(6) }));
  if (r.length > 1 && r[0].lat === r[r.length - 1].lat && r[0].lon === r[r.length - 1].lon) r.pop();
  const area = (a, b, c) => Math.abs((b.lon - a.lon) * (c.lat - a.lat) - (c.lon - a.lon) * (b.lat - a.lat));
  while (r.length > n) {
    let bi = 0, bv = Infinity;
    for (let i = 0; i < r.length; i++) { const v = area(r[(i + r.length - 1) % r.length], r[i], r[(i + 1) % r.length]); if (v < bv) { bv = v; bi = i; } }
    r.splice(bi, 1);
  }
  return r;
}

/* z terenu do SARIA */
/* typy umowy: znalezisko | slad | swiadek | zagrozenie | inne | odnaleziono_osobe (od 0.3; w SARIA alarm na górze skrzynki) */
const OBS_TYPE = { 0x30: 'znalezisko', 0x31: 'znalezisko', 0x32: 'slad', 0x33: 'swiadek', 0x34: 'slad', 0x35: 'slad', 0x36: 'inne', 0x03: 'inne', 0x05: 'odnaleziono_osobe' };
const OBS_PREFIX = { 0x30: 'Odzież', 0x31: 'Przedmiot', 0x32: 'Ślady stóp', 0x33: 'Świadek', 0x34: 'Wskazanie psa', 0x35: 'Ślady pobytu', 0x05: 'ODNALEZIONO OSOBĘ' };
const sentObs = new Set(store.get('sariaSent', []));
export async function sendObservation(e, team = '') {
  const c = sariaCfg(); if (!c.actionId || !sariaOn() || e.lat == null) return false;
  const external_id = `${e.id}:${e.seq}`; if (sentObs.has(external_id)) return true;
  try {
    const description = [OBS_PREFIX[e.code], e.text].filter(Boolean).join(': ').slice(0, 280);
    const body = { external_id: 'mesar-' + external_id.replace(':', '-'), type: OBS_TYPE[e.code] || 'inne', observed_at: new Date(e.ts || Date.now()).toISOString(), lat: e.lat, lon: e.lon, team_name: (team || 'MeSAR').slice(0, 40), source: 'MeSAR' };
    if (description) body.description = description;
    if (e.acc != null) body.accuracy_m = e.acc;
    await call(`/actions/${encodeURIComponent(c.actionId)}/observations`, { method: 'POST', body });
    sentObs.add(external_id); store.set('sariaSent', [...sentObs].slice(-500));
    return true;
  } catch (err) { SP.err = err.message; changed(); return false; }
}
/** obsadzenie posta blokady (umowa v0.5): typ post_obsadzony z post_id, plan_version i współrzędnymi posta.
 *  W SARIA trafia tylko do chronologii sztabu — nie do zeszytu obserwacji i nie zmienia planu. Jeden meldunek na post w danej wersji planu. */
export async function sendPostManned({ post_id, lat, lon, team = '', at }) {
  const c = sariaCfg(); if (!c.actionId || !sariaOn() || lat == null) return false;
  const id = `mesar-post-${post_id}-v${SP.version}`.slice(0, 64); if (sentObs.has(id)) return true;
  try {
    await call(`/actions/${encodeURIComponent(c.actionId)}/observations`, { method: 'POST', body: { external_id: id, type: 'post_obsadzony', post_id: String(post_id), plan_version: SP.version, observed_at: new Date(at || Date.now()).toISOString(), lat, lon, team_name: (team || 'MeSAR').slice(0, 40), source: 'MeSAR' } });
    sentObs.add(id); store.set('sariaSent', [...sentObs].slice(-500));
    return true;
  } catch (err) { SP.err = err.message; changed(); return false; }
}
/** notatka z terenu jako obserwacja typu „inne” */
export async function sendNote({ external_id, lat, lon, description, team = '', at }) {
  const c = sariaCfg(); if (!c.actionId || !sariaOn() || lat == null) return false;
  const id = String(external_id).slice(0, 64); if (sentObs.has(id)) return true;
  try {
    await call(`/actions/${encodeURIComponent(c.actionId)}/observations`, { method: 'POST', body: { external_id: id, type: 'inne', observed_at: new Date(at || Date.now()).toISOString(), lat, lon, team_name: (team || 'MeSAR').slice(0, 40), source: 'MeSAR', description: String(description).slice(0, 280) } });
    sentObs.add(id); store.set('sariaSent', [...sentObs].slice(-500));
    return true;
  } catch (err) { SP.err = err.message; changed(); return false; }
}
/** meldunek z zadania SARIA (status: w_toku | zakonczone | do_ponowienia, % pokrycia, POD w %) — do skrzynki „do zatwierdzenia”; POA przelicza dopiero SARIA */
const sentTask = new Set(store.get('sariaTaskSent', []));
export async function sendTaskStatus(taskId, s) {
  const c = sariaCfg(); if (!c.actionId || !sariaOn() || !taskId || !TASK_ID_RE.test(taskId)) return false;
  const external_id = String(s.external_id).slice(0, 64); if (sentTask.has(external_id)) return true;
  const body = { external_id, status: s.status, team_name: (s.team_name || 'MeSAR').slice(0, 40), reported_at: new Date(s.at || Date.now()).toISOString(), source: 'MeSAR' };
  if (s.coverage_pct != null) body.coverage_pct = Math.max(0, Math.min(100, s.coverage_pct));
  if (s.pod_pct != null) body.pod_pct = Math.max(0, Math.min(100, Math.round(s.pod_pct)));
  if (s.note) body.note = s.note.slice(0, 280);
  try {
    await call(`/actions/${encodeURIComponent(c.actionId)}/tasks/${encodeURIComponent(taskId)}/status`, { method: 'POST', body });
    sentTask.add(external_id); store.set('sariaTaskSent', [...sentTask].slice(-500));
    return true;
  } catch (err) { SP.err = err.message; changed(); return false; }
}

/* podział strefy (pierścień między poprzednim a tym promieniem) na n wycinków; każdy ≤ SEC_MAX narożników (limit ramki SEKTOR) */
export function zoneSectors(zone, n = 6, startBearing = 0) {
  const zs = planZones().filter((z) => z.track === zone.track), i = zs.findIndex((z) => z.id === zone.id);
  const rIn = i > 0 ? zs[i - 1].radius_m : 0, rOut = zone.radius_m;
  const k = 111320, kx = k * Math.cos(zone.lat * Math.PI / 180);
  const at = (deg, r) => { const t = deg * Math.PI / 180; return { lat: +(zone.lat + Math.cos(t) * r / k).toFixed(6), lon: +(zone.lon + Math.sin(t) * r / kx).toFixed(6) }; };
  const step = 360 / n, out = [];
  for (let j = 0; j < n; j++) {
    const a0 = startBearing + j * step, a1 = a0 + step;
    out.push(rIn > 0
      ? [at(a0, rIn), at(a0, rOut), at(a0 + step / 2, rOut), at(a1, rOut), at(a1, rIn)]
      : [{ lat: zone.lat, lon: zone.lon }, at(a0, rOut), at(a0 + step / 3, rOut), at(a0 + 2 * step / 3, rOut), at(a1, rOut)]);
  }
  return { rIn, rOut, polys: out };
}
