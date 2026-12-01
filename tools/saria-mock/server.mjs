#!/usr/bin/env node
/* Atrapa API SARIA dla MeSAR wg umowy docs/saria-api.openapi.yaml (0.1.0-draft; źródło prawdy: repo SARIA).
 * Bez zależności:   node tools/saria-mock/server.mjs [port]      (domyślnie 8790)
 * Adres:            http://127.0.0.1:<port>/api/mesar/v1
 * Klucz testowy:    Authorization: Bearer test-key-mesar
 * Pomocnicze (poza umową):
 *   POST /_bump   — dowódca SARIA zatwierdza skrzynkę i przelicza plan (rośnie plan_version, maleje resztkowe POA)
 *   GET  /_inbox  — co przyszło z MeSAR (obserwacje, meldunki z zadań) */
import http from 'node:http';

const PORT = +process.argv[2] || 8790;
const KEY = 'test-key-mesar';
const START = new Date(Date.now() - 2 * 3600e3);
const PLS = [19.0183, 49.8233]; // [lon, lat] — okolice Bielska-Białej (dane fikcyjne)
const action = { id: 'act_TEST_BESKIDY', name: 'Ćwiczenie Beskidy (test)', profile_category: 'demencja', status: 'active', plan_version: 1, test: true, started_at: START.toISOString() };
const inbox = { observations: [], task_status: [] };
let residual = 1;

const pt = (lon, lat) => ({ type: 'Point', coordinates: [lon, lat] });
const off = ([lon, lat], dE, dN) => [+(lon + dE / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(6), +(lat + dN / 111320).toFixed(6)];
const disk = (c, r, n = 24) => { const ring = []; for (let i = 0; i <= n; i++) { const t = (i / n) * 2 * Math.PI; ring.push(off(c, Math.sin(t) * r, Math.cos(t) * r)); } return { type: 'Polygon', coordinates: [ring] }; };
function wedge(c, bearing, half, r) {
  const ring = [c];
  for (let a = bearing - half; a <= bearing + half + 0.01; a += half / 4) { const t = a * Math.PI / 180; ring.push(off(c, Math.sin(t) * r, Math.cos(t) * r)); }
  ring.push(c); return { type: 'Polygon', coordinates: [ring] };
}
const poly = (c, pts) => ({ type: 'Polygon', coordinates: [[...pts.map(([e, n]) => off(c, e, n)), off(c, ...pts[0])]] });
function plan() {
  const c = PLS, zones = [[0, 50, 800, 0.45], [50, 75, 1900, 0.25], [75, 95, 8200, 0.2]];
  return {
    type: 'FeatureCollection',
    saria: { action_id: action.id, plan_version: action.plan_version, generated_at: new Date().toISOString(), engine: 'atrapa', twin_track: false, blocked: false,
      notices: ['Krzywe z regionu UK (GRAMPIAN_2007) użyte w warunkach polskich — przybliżenie, weryfikować lokalnie.', 'NIEZWALIDOWANY na danych PL — narzędzie wspomagające, obszar zatwierdza dowódca akcji.'] },
    features: [
      { type: 'Feature', id: 'pls', geometry: pt(...c), properties: { kind: 'pls', last_seen_at: START.toISOString() } },
      ...zones.map(([a, b, r, poa]) => ({ type: 'Feature', id: `zone-t1-${b}`, geometry: disk(c, r), properties: { kind: 'zone', track: 't1', percentile_min: a, percentile_max: b, radius_m: r, poa, poa_residual: +(poa * residual).toFixed(2), source: 'GRAMPIAN_2007 / UK' } })),
      { type: 'Feature', id: 'wedge-1', geometry: wedge(c, 215, 35, 1900), properties: { kind: 'wedge', bearing_deg: 215, half_angle_deg: 35, length_m: 1900, basis: 'cel z wywiadu' } },
      { type: 'Feature', id: 'T-0001', geometry: poly(c, [[-300, 100], [0, 350], [300, 150], [380, -200], [100, -420], [-250, -300], [-380, -50]]), properties: { kind: 'task', name: 'Rdzeń: zabudowania i rowy', priority: 1, status: 'w_toku', area_ha: 52, poa_residual: +(0.3 * residual).toFixed(2), vertex_count: 7 } },
      { type: 'Feature', id: 'T-0002', geometry: poly(c, [[-500, -600], [-200, -700], [-400, -1500], [-800, -1300]]), properties: { kind: 'task', name: 'Klin SW wzdłuż potoku', priority: 2, status: 'nowe', area_ha: 31, poa_residual: 0.12, vertex_count: 4 } },
      { type: 'Feature', id: 'pt-woda-1', geometry: pt(...off(c, -420, -610)), properties: { kind: 'point', category: 'woda', sensitive: false, label: 'Potok' } },
      { type: 'Feature', id: 'pt-koncentracja-1', geometry: pt(...off(c, -60, 200)), properties: { kind: 'point', category: 'koncentracja', sensitive: false, label: 'Punkt koncentracji' } },
      { type: 'Feature', id: 'pt-istotny-1', geometry: pt(...off(c, 120, 90)), properties: { kind: 'point', category: 'istotny', sensitive: true, label: null } },
    ],
  };
}
const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-None-Match', 'Access-Control-Expose-Headers': 'ETag', ...headers });
  res.end(body == null ? '' : JSON.stringify(body));
};
const readJson = (req) => new Promise((ok) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok(null); } }); });
const iso = (v) => typeof v === 'string' && !isNaN(Date.parse(v));

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (u.pathname === '/_inbox') return send(res, 200, inbox);
  if (u.pathname === '/_bump' && req.method === 'POST') { residual *= 0.7; action.plan_version++; return send(res, 200, { plan_version: action.plan_version }); }
  if ((req.headers.authorization || '') !== 'Bearer ' + KEY) return send(res, 401, { error: 'unauthorized', details: 'Zły klucz API' });
  const m = u.pathname.match(/^\/api\/mesar\/v1\/actions(?:\/([^/]+)(\/plan|\/observations|\/tasks\/([^/]+)\/status)?)?$/);
  if (!m) return send(res, 404, { error: 'not_found' });
  const [, id, sub, taskId] = m;
  if (!id && req.method === 'GET') { const st = u.searchParams.get('status') || 'active'; return send(res, 200, { actions: st === 'closed' ? [] : [action] }); }
  if (id !== action.id) return send(res, 404, { error: 'not_found', details: 'Nie ma takiej akcji' });
  if (sub === '/plan' && req.method === 'GET') {
    const etag = `"${action.id}-v${action.plan_version}"`;
    if (req.headers['if-none-match'] === etag) return send(res, 304, null, { ETag: etag });
    return send(res, 200, plan(), { ETag: etag, 'Content-Type': 'application/geo+json; charset=utf-8' });
  }
  if (sub === '/observations' && req.method === 'POST') {
    const o = await readJson(req);
    const bad = !o || !o.external_id || !['znalezisko', 'slad', 'swiadek', 'zagrozenie', 'inne'].includes(o.type) || !iso(o.observed_at) || !isFinite(o.lat) || !isFinite(o.lon) || !o.team_name || o.source !== 'MeSAR' || (o.description && o.description.length > 280);
    if (bad) return send(res, 422, { error: 'invalid', details: 'Wymagane: external_id, type (enum), observed_at, lat, lon, team_name, source=MeSAR' });
    const old = inbox.observations.find((x) => x.external_id === o.external_id);
    if (old) return send(res, 200, { id: old.id, status: 'do_zatwierdzenia', duplicate: true });
    const rec = { ...o, id: 'obs_' + (inbox.observations.length + 1) }; inbox.observations.push(rec);
    return send(res, 201, { id: rec.id, status: 'do_zatwierdzenia', duplicate: false });
  }
  if (taskId && req.method === 'POST') {
    if (!plan().features.some((f) => f.id === taskId && f.properties.kind === 'task')) return send(res, 404, { error: 'not_found', details: 'Nie ma takiego zadania' });
    const s = await readJson(req);
    const bad = !s || !s.external_id || !['przydzielone', 'w_toku', 'zakonczone', 'przerwane'].includes(s.status) || !s.team_name || !iso(s.reported_at) || s.source !== 'MeSAR' || (s.pod != null && (s.pod < 0 || s.pod > 1));
    if (bad) return send(res, 422, { error: 'invalid', details: 'Wymagane: external_id, status (enum), team_name, reported_at, source=MeSAR; pod 0–1' });
    const old = inbox.task_status.find((x) => x.external_id === s.external_id);
    if (old) return send(res, 200, { id: old.id, status: 'do_zatwierdzenia', duplicate: true });
    const rec = { task_id: taskId, ...s, id: 'tst_' + (inbox.task_status.length + 1) }; inbox.task_status.push(rec);
    return send(res, 201, { id: rec.id, status: 'do_zatwierdzenia', duplicate: false });
  }
  return send(res, 405, { error: 'method_not_allowed' });
}).listen(PORT, () => console.log(`Atrapa SARIA: http://127.0.0.1:${PORT}/api/mesar/v1  (klucz: ${KEY})`));
