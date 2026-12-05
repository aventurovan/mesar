// Ostatni punkt z kanału KML Garmin MapShare (inReach) — kolejność, prędkość, odrzucenie linii trasy
import { parseInreachKml } from '../src/inreach.js';
import assert from 'node:assert/strict';
const x = `<kml><Document><Folder><Placemark><TimeStamp><when>2026-12-05T05:10:00Z</when></TimeStamp><ExtendedData><Data name="Velocity"><value>3.6 km/h</value></Data></ExtendedData><Point><coordinates>19.0123,49.7012,812.5</coordinates></Point></Placemark><Placemark><TimeStamp><when>2026-12-05T05:20:00Z</when></TimeStamp><Point><coordinates>19.0200,49.7100,820</coordinates></Point></Placemark><Placemark><LineString><coordinates>1,2 3,4</coordinates></LineString></Placemark></Folder></Document></kml>`;
const r = parseInreachKml(x);
assert.equal(r.lat, 49.71); assert.equal(r.lon, 19.02); assert.equal(r.alt, 820); assert.equal(r.at, Date.parse('2026-12-05T05:20:00Z'));
assert.equal(parseInreachKml('<kml></kml>'), null);
const v = parseInreachKml(x.replace('05:20:00Z', '04:00:00Z')); assert.equal(v.lat, 49.7012); assert.ok(Math.abs(v.spd - 1) < 1e-9);
console.log('inReach KML OK');
