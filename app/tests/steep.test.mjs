// Ostrzeżenie przed stromizną: nachylenie z modelu wysokości (sztuczny stok o znanym kącie), punkty przed ratownikiem, powtórki.
import { slopeDeg, steepest, aheadPoints, shouldWarn, offset } from '../www/js/steep.js';
import assert from 'node:assert/strict';
const P = { lat: 49.75, lon: 19.05 }, rad = Math.PI / 180;
// stok rośnie na wschód: tan(35°) m na metr, zaczyna się 30 m na wschód od P
const east = (lat, lon) => (lon - P.lon) * rad * 6371008.8 * Math.cos(lat * rad);
const elev = async (lat, lon) => 500 + Math.max(0, east(lat, lon) - 30) * Math.tan(35 * rad);
let n = 0;
const flat = await slopeDeg(elev, P); assert.ok(flat < 1, 'płasko w punkcie'); n++;
const s = await slopeDeg(elev, offset(P, 90, 80)); assert.ok(Math.abs(s - 35) < 0.5, 'stok 35°: ' + s); n++;
const ahead = await steepest(elev, P, 90); assert.ok(ahead.deg > 30 && ahead.b >= 60 && ahead.b <= 120, JSON.stringify(ahead)); n++;
const back = await steepest(elev, P, 270); assert.ok(back.deg < 5, 'za plecami płasko: ' + back.deg); n++;
const around = await steepest(elev, P, null); assert.ok(around.deg > 15, 'dookoła widać stok'); n++;
assert.equal(aheadPoints(P, 0).length, 9); assert.equal(aheadPoints(P, null).length, 8); n += 2;
assert.equal(await slopeDeg(async () => null, P), null); n++;
const hit = { deg: 34, lat: 49.75, lon: 19.05 };
assert.equal(shouldWarn(hit, 30, 1000), true); assert.equal(shouldWarn(hit, 30, 60000), false); assert.equal(shouldWarn(hit, 30, 130000), true); assert.equal(shouldWarn({ ...hit, deg: 20 }, 30, 999999), false); n += 4;
console.log(`stromizna: ${n} sprawdzeń OK`);
