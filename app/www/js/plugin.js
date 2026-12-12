/* MeSAR — wtyczka MeSAR do DJI Pilot 2 na aparaturze DJI (etap 1, od 12.12.2026).
 * Dowódca paruje aparaturę w panelu BSP: dostaje kod (16 znaków hex), pilot wpisuje go we wtyczce.
 * Wtyczka wysyła przez serwer MeSAR (api.mesar.pl/plug, LTE aparatury) co kilka sekund:
 *   tel   — pozycja i telemetria drona (wysokość, prędkość, kurs, bateria, gimbal, pole widzenia kamery, pozycja pilota),
 *   laser — punkt celu z dalmierza laserowego (Matrice 4T/4TD),
 *   adsb  — samoloty z odbiornika DJI AirSense (poziom ostrzeżenia 0–4).
 * Kod jest jak kod trackera zewnętrznego (ext.js) — rodzaj „dji”; nazwa aparatury jest tylko w aplikacji dowódcy.
 * Telemetria trafia do listy dronów (drones.js, src „dji”), więc działa mapa, kadr kamery i zapis lotu (bsp.js). */
import { Emitter } from './util.js';
import { EXT, ext, extDevs, extName, extAdd, extDel } from './ext.js';
import { onLine as droneLine } from './drones.js';

export const plug = new Emitter();   // change
export const PL = { laser: new Map(), adsb: new Map() };   // laser: kod → ostatni punkt; adsb: icao → samolot
export const plugDevs = () => extDevs().filter((d) => d.kind === 'dji');
export const plugMac = (t) => 'PLG' + t.slice(0, 9).toUpperCase();
export const fmtCode = (t) => t.match(/.{1,4}/g).join('-');
export const plugAdd = (n) => extAdd({ n: n || 'Aparatura ' + (plugDevs().length + 1), kind: 'dji' });
export const plugDel = (t) => { PL.laser.delete(t); return extDel(t); };
/* stan aparatury z ostatniej paczki */
export function plugState(t) {
  const x = EXT.list.get(t), j = x && x.j;
  if (!j) return { st: 'wait', txt: 'czeka na wtyczkę' };
  const age = Date.now() - j.at, tl = j.tel || {};
  if (age > 60e3) return { st: 'old', txt: 'ostatnio ' + Math.round(age / 60e3) + ' min temu', age };
  return { st: 'on', txt: tl.lat == null ? 'połączona · dron bez GPS' : tl.fly ? 'dron w powietrzu' : 'dron na ziemi', age, tel: tl };
}
const seen = new Map();   // kod → znacznik czasu ostatniej przetworzonej paczki
export function plugIngest() {
  const now = Date.now(); let ch = false;
  for (const d of plugDevs()) {
    const x = EXT.list.get(d.t), j = x && x.j; if (!j || seen.get(d.t) === j.at) continue;
    seen.set(d.t, j.at); ch = true;
    const tl = j.tel;
    if (tl && tl.lat != null && now - j.at < 5 * 60e3) {
      const m = { t: 'rid', mac: plugMac(d.t), id: extName(d.t), src: 'dji', lat: tl.lat, lon: tl.lon, alt: tl.alt, h: tl.h, agl: tl.agl ?? tl.h, spd: tl.spd, vs: tl.vs, dir: tl.dir, bat: tl.bat,
        gp: tl.gp, gy: tl.gy, hfov: tl.hfov, vfov: tl.vfov, cam: tl.cam || undefined, model: tl.model || undefined, plat: tl.plat, plon: tl.plon };
      for (const k of Object.keys(m)) if (m[k] == null) delete m[k];
      if (tl.sn) m.id = extName(d.t);
      droneLine(JSON.stringify(m));
    }
    if (j.laser && now - j.laser.at < 10 * 60e3) PL.laser.set(d.t, { ...j.laser, t: d.t });
    for (const a of j.adsb || []) { const k = a.icao || a.lat.toFixed(3) + ',' + a.lon.toFixed(3); PL.adsb.set(k, { ...a, k, at: j.at, by: d.t }); }
  }
  for (const [k, a] of PL.adsb) if (now - a.at > 30e3) { PL.adsb.delete(k); ch = true; }
  for (const [k, l] of PL.laser) if (now - l.at > 10 * 60e3) { PL.laser.delete(k); ch = true; }
  if (ch) plug.emit('change');
}
/* samoloty, o których trzeba wiedzieć: ostrzeżenie AirSense ≥ 2 albo bliżej niż 3 km i ±300 m wysokości */
export const adsbAlerts = () => [...PL.adsb.values()].filter((a) => (a.lvl != null && a.lvl >= 2) || (a.dist != null && a.dist < 3000 && (a.ralt == null || Math.abs(a.ralt) < 300)));
export const ADSB_LVL = ['brak', 'informacja', 'uwaga', 'ostrzeżenie', 'zagrożenie'];
/* wtyczka podłączona i nadaje w ostatnich 5 min — wtedy odpytujemy serwer częściej */
export const plugLive = () => plugDevs().some((d) => { const j = (EXT.list.get(d.t) || {}).j; return j && Date.now() - j.at < 5 * 60e3; });
ext.on('change', plugIngest);
setInterval(plugIngest, 5000);
