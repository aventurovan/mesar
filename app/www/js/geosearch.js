/* MeSAR — wyszukiwanie adresów i nazw bez internetu (10.12.2026).
 * Adresy: punkty adresowe PRG (GUGiK) w kaflach z10 (osm/adr_<x>_<y>, spis osm/adr), nazwy: miejscowości, przysiółki, szczyty,
 * przełęcze, potoki, lasy… z OpenStreetMap (osm/nazwy). Pliki leżą na serwerze MeSAR (workflow „Adresy PRG na serwer” i „Obiekty OSM
 * na serwer”), a raz pobrane zostają w pamięci podręcznej — dowódca ściąga z wyprzedzeniem okolicę remizy i akcji (prefetchGeo). */
import { localJson } from './osm.js';

export const norm = (s) => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const rad = Math.PI / 180;
const tileOf = (lon, lat, z) => { const n = 2 ** z, r = lat * rad; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)]; };
const km = (a, b) => Math.hypot((a.lon - b.lon) * 111.32 * Math.cos(a.lat * rad), (a.lat - b.lat) * 111.32);

let namesP = null, adrP = null;
const cells = new Map();   // nazwa kafla → { m, u, a, mn, un }
const names = () => (namesP ||= localJson('nazwy').then((j) => ({ kinds: j.kinds, n: j.n.map((r) => [r[0], r[1], r[2] / 1e5, r[3] / 1e5, norm(r[0])]), date: j.date })).catch(() => { namesP = null; return null; }));
const adrMan = () => (adrP ||= localJson('adr').then((j) => ({ ...j, set: new Set(j.cells) })).catch(() => { adrP = null; return null; }));
async function cellsAround(c, r = 1) {
  const man = await adrMan(); if (!man) return [];
  const [x0, y0] = tileOf(c.lon, c.lat, man.grid), out = [];
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    const nm = `adr_${x0 + dx}_${y0 + dy}`; if (!man.set.has(nm)) continue;
    if (!cells.has(nm)) {
      const j = await localJson(nm).catch(() => null); if (!j) continue;
      cells.set(nm, { ...j, mn: j.m.map(norm), un: j.u.map(norm) });
    }
    out.push(cells.get(nm));
  }
  return out;
}

/** pobiera z wyprzedzeniem adresy wokół punktu (3×3 kafle, ok. 75 × 75 km) i nazwy całej Polski — do pracy bez zasięgu */
export async function prefetchGeo(c) {
  if (!c || !isFinite(c.lat)) return;
  await Promise.all([names(), cellsAround(c, 1)]).catch(() => {});
}

/** [{ label, sub, lat, lon, src }] — najpierw dokładne, potem najbliżej punktu c */
export async function offlineSearch(q, c, limit = 8) {
  const qn = norm(q); if (!qn) return [];
  const toks = qn.split(' ');
  const numTok = toks.find((t) => /^\d+[a-z]?(\/\d+[a-z]?)?$/.test(t));
  const words = toks.filter((t) => t !== numTok);
  const out = [];
  // adresy PRG
  if (words.length) {
    const seenStreet = new Set();
    for (const cell of await cellsAround(c, 1)) {
      for (const r of cell.a) {
        const hay = cell.mn[r[0]] + ' ' + (r[1] >= 0 ? cell.un[r[1]] : '');
        if (!words.every((w) => hay.includes(w))) continue;
        if (numTok) { if (norm(r[2]) !== numTok) continue; }
        else { const k = r[0] + ':' + r[1]; if (seenStreet.has(cell.m[r[0]] + k)) continue; seenStreet.add(cell.m[r[0]] + k); }
        const p = { lat: r[4] / 1e5, lon: r[3] / 1e5 };
        const street = r[1] >= 0 ? cell.u[r[1]] : '';
        out.push({ label: numTok ? `${street ? street + ' ' : ''}${r[2]}, ${cell.m[r[0]]}` : (street ? `${street}, ${cell.m[r[0]]}` : cell.m[r[0]]),
          sub: numTok ? 'adres (PRG)' : 'ulica / miejscowość (PRG)', ...p, d: km(c, p), src: 'PRG', exact: 1 });
        if (out.length > 400) break;
      }
    }
  }
  // nazwy geograficzne (cała Polska)
  if (!numTok) {
    const nm = await names();
    if (nm) for (const r of nm.n) {
      if (!words.every((w) => r[4].includes(w))) continue;
      const p = { lat: r[3], lon: r[2] };
      out.push({ label: r[0], sub: nm.kinds[r[1]], ...p, d: km(c, p), src: 'OSM', exact: r[4] === qn ? 0 : r[4].startsWith(qn) ? 0.5 : 1 });
    }
  }
  out.sort((a, b) => a.exact - b.exact || a.d - b.d);
  return out.slice(0, limit);
}
export const distTxt = (d) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d < 10 ? d.toFixed(1).replace('.', ',') : Math.round(d)} km`);
