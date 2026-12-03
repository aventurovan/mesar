// „Cele i trasy”: graf z dróg OSM, najkrótsza trasa, uproszczenie linii, wybór paczek z serwera.
import { buildGraph, findRoute, nearestNode, simplify, loadRoads, routeBetween } from '../www/js/routes.js';
import assert from 'node:assert/strict';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const P = (lon, lat) => [Math.round(lon * 1e6), Math.round(lat * 1e6)];
// siatka: dwie drogi W–E (południowa ścieżka, północna szosa krajowa), łączniki na końcach; kafel z12 = 2264/1392
const A = P(19.000, 49.800), B = P(19.010, 49.800), C = P(19.020, 49.800), D = P(19.000, 49.803), E = P(19.020, 49.803), X = P(19.050, 49.850);
const ways = [[1, 0, [...A, ...B, ...C]], [2, 14, [...D, ...E]], [3, 2, [...A, ...D]], [4, 2, [...C, ...E]], [5, 0, [...X, ...P(19.051, 49.851)]], [1, 0, [...A, ...B, ...C]]];
const cls = ['path', 'footway', 'track', 'steps', 'bridleway', 'cycleway', 'pedestrian', 'service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk'];
const g = buildGraph(ways, cls);
ok(g.n === 7, 'węzły (duplikat drogi pominięty): ' + g.n);
ok(nearestNode(g, { lat: 49.8001, lon: 19.0101 }) >= 0 && nearestNode(g, { lat: 49.9, lon: 19.3 }) === -1, 'przyciąganie do sieci');
const r = findRoute(g, { lat: 49.8031, lon: 19.0001 }, { lat: 49.8031, lon: 19.0199 });
ok(r && r.pts.length === 5, 'trasa z D do E omija szosę krajową (koszt 1,6) i idzie ścieżką: ' + (r && r.pts.length));
ok(Math.abs(r.len - (2 * 333.6 + 1436)) < 25, 'długość ok. 2,1 km: ' + Math.round(r.len));
ok(r.offStart < 20 && r.offEnd < 20, 'odległość punktów od sieci');
ok(findRoute(g, { lat: 49.8, lon: 19.0 }, { lat: 49.85, lon: 19.05 }) === null, 'brak połączenia → null');
ok(findRoute(g, { lat: 49.7, lon: 19.0 }, { lat: 49.8, lon: 19.02 }) === null, 'start daleko od sieci → null');
const zig = [{ lat: 49.8, lon: 19.0 }, { lat: 49.80002, lon: 19.005 }, { lat: 49.8, lon: 19.01 }, { lat: 49.805, lon: 19.01 }];
ok(simplify(zig, 20).length === 3 && simplify(zig, 1).length === 4, 'uproszczenie linii');
// wczytywanie: z serwera, gdy prostokąt mieści się w obszarze; inaczej Overpass
const store = { drogi: { v: 1, z: 12, bbox: [18.82, 49.66, 19.27, 49.96], tiles: ['drogi_2264_1392'], cls }, drogi_2264_1392: { ways } };
let asked = [], over = 0;
const io = { localJson: async (nm) => { asked.push(nm); if (!store[nm]) throw new Error('404'); return store[nm]; }, getText: async () => { over++; return JSON.stringify({ elements: [{ id: 9, tags: { highway: 'path' }, geometry: [{ lat: 50.2, lon: 19.3 }, { lat: 50.201, lon: 19.301 }] }] }); } };
const rb = await routeBetween({ lat: 49.8031, lon: 19.0001 }, { lat: 49.8031, lon: 19.0199 }, io);
ok(rb && rb.src === 'MeSAR' && asked.includes('drogi_2264_1392') && over === 0, 'trasa z paczek serwera');
const far = await loadRoads({ w: 19.29, s: 50.19, e: 19.31, n: 50.21 }, io);
ok(far.src === 'Overpass' && far.ways.length === 1 && far.ways[0][2].length === 4 && over === 1, 'poza obszarem — Overpass');
await assert.rejects(() => loadRoads({ w: 19.3, s: 50.0, e: 19.6, n: 50.3 }, io)); n++;
console.log(n + ' testów tras OK');
