#!/usr/bin/env node
/* Atrapa API SARIA (docs/saria-api.openapi.yaml) do pracy nad MeSAR, zanim SARIA wystawi prawdziwe API.
 * Bez zależności:   node tools/saria-mock/server.mjs [port]      (domyślnie 8790)
 * Klucz testowy:    Authorization: Bearer test-key-mesar
 * Pomocnicze (poza umową):
 *   POST /_bump   — dowódca SARIA „przelicza plan” (rośnie plan_version, punkt odniesienia przesuwa się po obserwacji)
 *   GET  /_inbox  — co przyszło z MeSAR (obserwacje, statusy zadań) */
import http from 'node:http';

const PORT = +process.argv[2] || 8790;
const KEY = 'test-key-mesar';
const START = new Date(Date.now() - 2 * 3600e3);
const PLS = [19.0183, 49.8233]; // [lon, lat] — okolice Bielska-Białej (dane fikcyjne)

const action = { id: 'op_test_beskidy', name: 'Ćwiczenie Beskidy (test)', status: 'active', profile: 'demencja', created_at: START.toISOString(), updated_at: new Date().toISOString(), plan_version: 1, test: true };
const inbox = { observations: [], task_status: [] };
let anchor = { coords: PLS, time: START.toISOString(), source: 'pls' };

const pt = (lon, lat) => ({ type: 'Point', coordinates: [lon, lat] });
const off = ([lon, lat], dE, dN) => [+(lon + dE / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(6), +(lat + dN / 111320).toFixed(6)];
function wedge(c, bearing, spread, r) {
  const ring = [c];
  for (let a = bearing - spread / 2; a <= bearing + spread / 2 + 0.01; a += spread / 8) { const t = a * Math.PI / 180; ring.push(off(c, Math.sin(t) * r, Math.cos(t) * r)); }
  ring.push(c);
  return { type: 'Polygon', coordinates: [ring] };
}
function plan() {
  const c = anchor.coords;
  const zones = [[25, 300, 0.25], [50, 800, 0.25], [75, 1900, 0.25], [95, 8200, 0.2]]; // demencja, teren górzysty (ISRID, orientacyjnie)
  return {
    type: 'FeatureCollection',
    properties: { action_id: action.id, plan_version: action.plan_version, generated_at: action.updated_at, profile: action.profile, last_seen_at: START.toISOString() },
    features: [
      { type: 'Feature', geometry: pt(...c), properties: { kind: 'pls', id: 'pls', time: anchor.time, source: anchor.source } },
      ...zones.map(([p, r, poa]) => ({ type: 'Feature', geometry: pt(...c), properties: { kind: 'zone', id: 'z' + p, name: p <= 50 ? 'Strefa rdzenna' : p === 75 ? 'Strefa rozszerzona' : 'Strefa zewnętrzna', percentile: p, radius_m: r, poa } })),
      { type: 'Feature', geometry: wedge(c, 215, 70, 1900), properties: { kind: 'wedge', id: 'w1', bearing_deg: 215, spread_deg: 70, radius_m: 1900 } },
      { type: 'Feature', geometry: pt(...off(c, -420, -610)), properties: { kind: 'point', id: 'p_osm_w1', subtype: 'woda', name: 'Potok', source: 'osm' } },
      { type: 'Feature', geometry: pt(...off(c, 650, -150)), properties: { kind: 'point', id: 'p_osm_w2', subtype: 'woda', name: 'Staw', source: 'osm' } },
      { type: 'Feature', geometry: pt(...off(c, 120, 90)), properties: { kind: 'point', id: 'p_s0_dom', subtype: 'istotny', sensitive: true } },
      { type: 'Feature', geometry: pt(...off(c, -60, 200)), properties: { kind: 'point', id: 'p_koncentracja', subtype: 'koncentracja', name: 'Punkt koncentracji' } },
      { type: 'Feature', geometry: null, properties: { kind: 'task', id: 'tsk_a1', zone_id: 'z50', name: 'Rdzeń: zabudowania i rowy', priority: 1, status: 'in_progress', pod: 0.4, team: 'STP-01' } },
      { type: 'Feature', geometry: null, properties: { kind: 'task', id: 'tsk_b2', zone_id: 'z75', name: 'Klin SW wzdłuż potoku', priority: 2, status: 'todo' } },
    ],
  };
}

const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-None-Match', 'Access-Control-Expose-Headers': 'ETag', ...headers });
  res.end(body == null ? '' : JSON.stringify(body));
};
const readJson = (req) => new Promise((ok) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok(null); } }); });

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (u.pathname === '/_inbox') return send(res, 200, inbox);
  if (u.pathname === '/_bump' && req.method === 'POST') {
    const last = inbox.observations.slice(-1)[0]; // jakby dowódca zatwierdził ostatnią obserwację
    if (last) anchor = { coords: [last.lon, last.lat], time: last.time, source: 'obserwacja' };
    action.plan_version++; action.updated_at = new Date().toISOString();
    return send(res, 200, { plan_version: action.plan_version });
  }
  if ((req.headers.authorization || '') !== 'Bearer ' + KEY) return send(res, 401, { error: 'unauthorized', message: 'Zły klucz API' });
  const m = u.pathname.match(/^\/api\/v1\/actions(?:\/([^/]+)(\/plan|\/observations|\/tasks\/([^/]+)\/status)?)?$/);
  if (!m) return send(res, 404, { error: 'not_found' });
  const [, id, sub, taskId] = m;
  if (!id && req.method === 'GET') { const st = u.searchParams.get('status') || 'active'; return send(res, 200, st === 'closed' ? [] : [action]); }
  if (id !== action.id) return send(res, 404, { error: 'not_found', message: 'Nie ma takiej akcji' });
  if (sub === '/plan' && req.method === 'GET') {
    const etag = `"${action.plan_version}"`;
    if (req.headers['if-none-match'] === etag) return send(res, 304, null, { ETag: etag });
    return send(res, 200, plan(), { ETag: etag, 'Content-Type': 'application/geo+json; charset=utf-8' });
  }
  if (sub === '/observations' && req.method === 'POST') {
    const o = await readJson(req);
    if (!o || !o.external_id || !isFinite(o.lat) || !isFinite(o.lon) || !o.type) return send(res, 400, { error: 'bad_request', message: 'Wymagane: external_id, type, time, lat, lon, source' });
    const old = inbox.observations.find((x) => x.external_id === o.external_id);
    if (old) return send(res, 200, { id: old.id, state: old.state });
    const rec = { ...o, id: 'obs_' + (inbox.observations.length + 1), state: 'pending', received_at: new Date().toISOString() };
    inbox.observations.push(rec);
    return send(res, 201, { id: rec.id, state: rec.state });
  }
  if (taskId && req.method === 'POST') {
    const s = await readJson(req);
    if (!s || !s.status) return send(res, 400, { error: 'bad_request' });
    inbox.task_status.push({ task_id: taskId, ...s, received_at: new Date().toISOString() });
    return send(res, 204, null);
  }
  return send(res, 405, { error: 'method_not_allowed' });
}).listen(PORT, () => console.log(`Atrapa SARIA: http://127.0.0.1:${PORT}/api/v1  (klucz: ${KEY})`));
