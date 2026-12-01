/* MeSAR — połączenie z SARIA (planowanie akcji). Umowa: docs/saria-api.openapi.yaml.
 *
 * Tryby:
 *  - „przez serwer MeSAR” (docelowo): aplikacja dowódcy → https://api.<domena>/saria/… z tokenem X-MeSAR-Token,
 *    serwer dokłada klucz SARIA (sekret) — klucz nigdy nie trafia do telefonu;
 *  - „bezpośrednio” (tylko testy, atrapa tools/saria-mock): adres API i klucz testowy wpisane w Ustawieniach.
 * Plan pobierany co 90 s z ETag (bez zmian → 304). Plan zawiera tylko geometrię i profil, bez danych osobowych;
 * punkty „istotne” (sensitive) widzi wyłącznie dowódca — MeSAR nie rozsyła ich ratownikom. */
import { Emitter, store } from './util.js';
import { netUrl } from './net.js';

export const saria = new Emitter(); // zdarzenia: change, plan(nowa wersja)
export const SP = { actions: null, plan: null, version: 0, at: 0, err: null, busy: false };
export const sariaCfg = () => store.get('saria', { mode: 'proxy', token: '', url: 'http://127.0.0.1:8790/api/v1', key: '', actionId: '', show: true, auto: true });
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
async function call(path, { method = 'GET', body, etag } = {}) {
  const h = headers(!!body); if (etag) h['If-None-Match'] = etag;
  const r = await fetch(apiBase() + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 304) return { status: 304 };
  let data = null; try { data = r.status === 204 ? null : await r.json(); } catch { /* bez treści */ }
  if (!r.ok) throw new Error(data && data.message ? data.message : `SARIA: błąd ${r.status}`);
  return { status: r.status, data, etag: r.headers.get('ETag') };
}

export async function listActions() {
  SP.busy = true; changed();
  try { SP.actions = (await call('/actions?status=active')).data || []; SP.err = null; }
  catch (e) { SP.err = e.message; SP.actions = null; }
  SP.busy = false; changed();
  return SP.actions;
}
export async function loadPlan(force = false) {
  const c = sariaCfg(); if (!c.actionId || !sariaOn()) return null;
  try {
    const r = await call(`/actions/${encodeURIComponent(c.actionId)}/plan`, { etag: !force && SP.plan ? SP.etag : null });
    SP.at = Date.now(); SP.err = null;
    if (r.status === 304) { changed(); return SP.plan; }
    const prev = SP.version;
    SP.plan = r.data; SP.etag = r.etag; SP.version = (r.data.properties || {}).plan_version || 0;
    store.set('sariaPlan', { plan: SP.plan, etag: SP.etag, at: SP.at });
    if (prev && SP.version !== prev) saria.emit('plan', SP.version);
  } catch (e) { SP.err = e.message; }
  changed();
  return SP.plan;
}
{ const s = store.get('sariaPlan', null); if (s && s.plan) { SP.plan = s.plan; SP.etag = s.etag; SP.at = s.at; SP.version = (s.plan.properties || {}).plan_version || 0; } }
let timer = null;
function restartPoll() { clearInterval(timer); if (sariaCfg().actionId) { loadPlan(); timer = setInterval(() => { if (navigator.onLine !== false) loadPlan(); }, 90e3); } }
restartPoll();

/* elementy planu */
export const planFeatures = (kind) => (SP.plan && SP.plan.features ? SP.plan.features.filter((f) => f.properties && f.properties.kind === kind) : []);
export const planPls = () => { const f = planFeatures('pls')[0]; return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], time: f.properties.time, source: f.properties.source } : null; };
export const planZones = () => planFeatures('zone').map((f) => ({ ...f.properties, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] })).sort((a, b) => a.radius_m - b.radius_m);

/* z terenu do SARIA */
const OBS_TYPE = { 0x30: 'odziez', 0x31: 'przedmiot', 0x32: 'slady_stop', 0x33: 'swiadek', 0x34: 'pies', 0x35: 'slady_pobytu', 0x36: 'inne', 0x03: 'inne', 0x05: 'odnaleziono' };
const sentObs = new Set(store.get('sariaSent', []));
export async function sendObservation(e, team = '') {
  const c = sariaCfg(); if (!c.actionId || !sariaOn() || e.lat == null) return false;
  const external_id = `${e.id}:${e.seq}`; if (sentObs.has(external_id)) return true;
  try {
    await call(`/actions/${encodeURIComponent(c.actionId)}/observations`, { method: 'POST', body: { external_id, type: OBS_TYPE[e.code] || 'inne', time: new Date(e.ts || Date.now()).toISOString(), lat: e.lat, lon: e.lon, text: e.text, team, source: 'MeSAR' } });
    sentObs.add(external_id); store.set('sariaSent', [...sentObs].slice(-500));
    return true;
  } catch (err) { SP.err = err.message; changed(); return false; }
}
export async function sendTaskStatus(taskId, s) {
  const c = sariaCfg(); if (!c.actionId || !sariaOn()) return false;
  await call(`/actions/${encodeURIComponent(c.actionId)}/tasks/${encodeURIComponent(taskId)}/status`, { method: 'POST', body: { ...s, time: new Date().toISOString(), source: 'MeSAR' } });
  return true;
}

/* podział strefy (pierścień między poprzednim a tym promieniem) na n wycinków; każdy ≤ 5 narożników (limit ramki SEKTOR) */
export function zoneSectors(zone, n = 6, startBearing = 0) {
  const zs = planZones(), i = zs.findIndex((z) => z.id === zone.id);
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
