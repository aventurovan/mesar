/* Obiekty OpenStreetMap do planowania (dowódca): miejsca odpoczynku, punkty widokowe, cmentarze, miejsca kultu,
 * zagrożenia (ruiny, bunkry, jaskinie, sztolnie, maszty, linie wysokiego napięcia, urwiska, kamieniołomy),
 * przejazdy kolejowe (numer PLK z naklejki: tag „ref”), stacje paliw (telefon, godziny), parkingi, mosty.
 * Pobierane z Overpass dla bieżącego widoku mapy; po kliknięciu — wszystkie znaczniki OSM. Dowódca sam wybiera, co wysłać
 * zespołom jako punkt akcji (radiem i internetem), żeby nie zasypywać ratowników. Dane OSM są otwarte (ODbL) i można je
 * poprawiać na openstreetmap.org. */
import { store, Emitter } from './util.js';
import { getText, MESAR_TILES } from './maps.js';

export const osm = new Emitter();
export const OSM_CATS = [
  // [klucz, nazwa, grupa, zagrożenie, kolor, znak, filtry Overpass]
  ['odpoczynek', 'Ławki, wiaty, schrony', 'Odpoczynek', false, '#46c37b', 'Ł', ['nwr["amenity"="bench"]', 'nwr["amenity"="shelter"]', 'nwr["tourism"~"^(picnic_site|wilderness_hut|alpine_hut)$"]', 'nwr["leisure"="picnic_table"]']],
  ['widok', 'Punkty widokowe, szczyty', 'Odpoczynek', false, '#5aa9ff', 'W', ['nwr["tourism"="viewpoint"]', 'node["natural"="peak"]', 'nwr["man_made"="tower"]["tower:type"="observation"]']],
  ['cmentarz', 'Cmentarze', 'Miejsca', false, '#9aa0a6', '†', ['nwr["landuse"="cemetery"]', 'nwr["amenity"="grave_yard"]']],
  ['kult', 'Kościoły, kapliczki, krzyże', 'Miejsca', false, '#c8a2ff', '✝', ['nwr["amenity"="place_of_worship"]', 'nwr["historic"="wayside_shrine"]', 'nwr["historic"="wayside_cross"]']],
  ['ambona', 'Ambony myśliwskie', 'Miejsca', false, '#8d6e3f', 'A', ['nwr["amenity"="hunting_stand"]']],
  ['dzialki', 'Ogródki działkowe', 'Miejsca', false, '#46c37b', 'D', ['nwr["landuse"="allotments"]']],
  ['pomnik', 'Pomniki, miejsca pamięci', 'Miejsca', false, '#9aa0a6', 'T', ['nwr["historic"~"^(memorial|monument)$"]']],
  ['przystanek', 'Przystanki, dworce', 'Miejsca', false, '#ffd400', 'P', ['node["highway"="bus_stop"]', 'nwr["railway"~"^(station|halt)$"]']],
  ['ruiny', 'Ruiny, opuszczone budynki', 'Zagrożenia', true, '#e5484d', 'R', ['nwr["historic"="ruins"]', 'nwr["ruins"="yes"]', 'nwr["abandoned:building"]', 'nwr["building"="ruins"]']],
  ['bunkier', 'Bunkry, schrony wojskowe', 'Zagrożenia', true, '#e5484d', 'B', ['nwr["military"="bunker"]', 'nwr["building"="bunker"]']],
  ['jaskinia', 'Jaskinie, sztolnie, szyby', 'Zagrożenia', true, '#e5484d', 'J', ['nwr["natural"="cave_entrance"]', 'nwr["man_made"~"^(adit|mineshaft)$"]', 'nwr["historic"="mine"]']],
  ['urwisko', 'Urwiska, kamieniołomy', 'Zagrożenia', true, '#e5484d', 'U', ['way["natural"="cliff"]', 'nwr["landuse"="quarry"]']],
  ['maszt', 'Maszty, wieże, kominy, słupy WN', 'Zagrożenia', true, '#ff8c00', 'M', ['nwr["man_made"~"^(mast|tower|chimney)$"]', 'node["power"="tower"]']],
  ['woda', 'Zbiorniki, jazy, mosty', 'Zagrożenia', true, '#2f6f9f', 'H', ['nwr["waterway"~"^(dam|weir)$"]', 'way["bridge"="yes"]["highway"]', 'nwr["natural"="water"]["water"~"^(pond|reservoir|lake)$"]']],
  ['bagno', 'Bagna, tereny podmokłe', 'Zagrożenia', true, '#2f6f9f', '≈', ['nwr["natural"="wetland"]']],
  ['przepust', 'Przepusty pod drogami i torami', 'Zagrożenia', true, '#2f6f9f', 'O', ['way["tunnel"="culvert"]']],
  ['energia', 'Stacje energetyczne, elektrownie, wiatraki', 'Zagrożenia', true, '#ff8c00', 'E', ['nwr["power"~"^(substation|plant|generator)$"]']],
  ['kolej', 'Przejazdy i przejścia kolejowe', 'Infrastruktura', true, '#ff2d2d', 'K', ['node["railway"~"^(level_crossing|crossing)$"]']],
  ['paliwo', 'Stacje paliw, sklepy', 'Infrastruktura', false, '#ffd400', '⛽', ['nwr["amenity"="fuel"]', 'nwr["shop"~"^(convenience|supermarket)$"]']],
  ['parking', 'Parkingi', 'Infrastruktura', false, '#5aa9ff', 'P', ['nwr["amenity"="parking"]["access"!="private"]']],
];
export const OSM_PRESETS = {
  kryzys: ['widok', 'urwisko', 'kolej', 'cmentarz', 'kult', 'maszt', 'woda', 'ruiny', 'bunkier'],
  psych: ['ruiny', 'bunkier', 'jaskinia', 'odpoczynek', 'kult', 'przystanek', 'woda', 'ambona', 'dzialki'],
  demencja: ['odpoczynek', 'przystanek', 'kult', 'cmentarz', 'woda', 'paliwo', 'przepust', 'dzialki', 'bagno'],
  dziecko: ['odpoczynek', 'ruiny', 'bunkier', 'jaskinia', 'woda', 'urwisko', 'ambona', 'przepust'],
  zagrozenia: ['ruiny', 'bunkier', 'jaskinia', 'urwisko', 'maszt', 'woda', 'kolej', 'bagno', 'przepust', 'energia'],
  logistyka: ['paliwo', 'parking', 'przystanek'],
};
export const presetFor = (profile) => (profile === 'kryzys' || profile === 'depresja' ? 'kryzys' : profile === 'psych' || profile === 'autyzm' ? 'psych' : profile === 'demencja' ? 'demencja' : /^dziecko|mlodziez/.test(profile) ? 'dziecko' : 'zagrozenia');

export const OS = { src: store.get('osmSrc', ''), cats: store.get('osmCats', OSM_PRESETS.zagrozenia), list: store.get('osmObjs', []), on: store.get('osmOn', false), busy: false, err: '' };
export const catOf = (k) => OSM_CATS.find((c) => c[0] === k);
export const setOsmCats = (c) => { OS.cats = c; store.set('osmCats', c); osm.emit('change'); };
export const setOsmOn = (v) => { OS.on = !!v; store.set('osmOn', OS.on); osm.emit('change'); };
export function clearOsm() { OS.list = []; store.set('osmObjs', []); osm.emit('change'); }

/* Obiekty dla całej Polski (od 10.12.2026; wcześniej obszar grupy) leżą na naszym serwerze (workflow „Obiekty OSM na serwer”, co tydzień) — szybko i bez Overpass.
 * Kopia zostaje w pamięci podręcznej telefonu, więc działa też bez internetu. Poza obszarem — Overpass. */
const CACHE = 'mesar-osm-v1', mem = new Map();
let manP = null;
export async function localJson(name) {
  const url = `${MESAR_TILES}/osm/${name}.json`;
  const c = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => null) : null;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
    const r = await fetch(url, { signal: ctl.signal }); clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (c) c.put(url, r.clone()).catch(() => {});
    return await r.json();
  } catch (e) {
    const hit = c && await c.match(url); if (hit) return hit.json();
    throw e;
  }
}
async function localObjs(b, keys) {
  manP ||= localJson('manifest').catch(() => { manP = null; return null; });
  const man = await manP; if (!man || !man.bbox) return null;
  const [w, s, e, n] = man.bbox; if (b.w < w || b.e > e || b.s < s || b.n > n) return null;
  const out = [];
  // od 10.12.2026 cała Polska w kaflach (spis: grid + cells) — wczytuję tylko kafle widoku; starszy spis: jeden plik na kategorię
  const files = man.grid ? (() => {
    const z = man.grid, n = 2 ** z, tx = (lon) => Math.floor(((lon + 180) / 360) * n), ty = (lat) => { const r = lat * Math.PI / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
    const list = [];
    for (const k of keys) { const set = new Set((man.cells || {})[k] || []); for (let x = tx(b.w); x <= tx(b.e); x++) for (let y = ty(b.n); y <= ty(b.s); y++) if (set.has(`${k}_${x}_${y}`)) list.push(`${k}_${x}_${y}`); }
    if (list.length > 60) throw new Error('Za duży obszar — przybliż mapę');
    return list;
  })() : keys;
  for (const k of files) {
    if (!mem.has(k)) mem.set(k, await localJson(k));
    for (const o of mem.get(k)) if (o.lat >= b.s && o.lat <= b.n && o.lon >= b.w && o.lon <= b.e) out.push(o);
  }
  OS.src = 'serwer MeSAR · stan ' + (man.date || '');
  return out;
}
/** pobiera wybrane kategorie dla prostokąta (s, w, n, e); z Overpass największy obszar ok. 15 × 15 km */
export async function loadOsm(b) {
  const cats = OSM_CATS.filter((c) => OS.cats.includes(c[0]));
  if (!cats.length) throw new Error('Wybierz przynajmniej jedną kategorię');
  OS.busy = true; OS.err = ''; osm.emit('change');
  try {
    const loc = await localObjs(b, cats.map((c) => c[0])).catch(() => null);
    OS.err = '';
    if (loc && loc.length > 1500) { OS.err = `Za dużo obiektów w widoku (${loc.length}) — przybliż mapę albo wybierz mniej kategorii`; throw new Error(OS.err); }
    if (loc) return keep(loc.map((e) => ({ type: e.type, id: e.id, lat: e.lat, lon: e.lon, tags: e.tags })));
  } finally { OS.busy = false; }
  const area = (b.n - b.s) * 111 * (b.e - b.w) * 111 * Math.cos(((b.n + b.s) / 2) * Math.PI / 180);
  if (area > 250) { osm.emit('change'); throw new Error('Za duży obszar — przybliż mapę (do ok. 15 × 15 km)'); }
  const bb = `(${b.s.toFixed(5)},${b.w.toFixed(5)},${b.n.toFixed(5)},${b.e.toFixed(5)})`;
  const parts = cats.flatMap((c) => c[6].map((f) => f + bb + ';'));
  const q = `[out:json][timeout:40];(${parts.join('')});out center tags 800;`;
  OS.busy = true; osm.emit('change');
  try {
    const j = JSON.parse(await getText('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)));
    OS.src = 'Overpass (na żywo)';
    return keep((j.elements || []).map((e) => ({ type: e.type, id: e.id, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, tags: e.tags })));
  } catch (e) { OS.err = e.message || 'Błąd Overpass'; throw e; }
  finally { OS.busy = false; osm.emit('change'); }
}
function keep(els) {
  const seen = new Set(), out = [];
  for (const e of els) {
    if (e.lat == null) continue;
    const id = e.type[0] + e.id; if (seen.has(id)) continue; seen.add(id);
    const cat = classify(e.tags || {}); if (!cat || !OS.cats.includes(cat)) continue;
    out.push({ id, type: e.type, osmId: e.id, lat: e.lat, lon: e.lon, tags: e.tags || {}, cat });
  }
  OS.list = out; store.set('osmObjs', out); store.set('osmSrc', OS.src); OS.on = true; store.set('osmOn', true); OS.busy = false; osm.emit('change');
  return out.length;
}
function classify(t) {
  const v = (k) => t[k] || '';
  if (/^(level_crossing|crossing)$/.test(v('railway'))) return 'kolej';
  if (v('military') === 'bunker' || v('building') === 'bunker') return 'bunkier';
  if (v('natural') === 'cave_entrance' || /^(adit|mineshaft)$/.test(v('man_made')) || v('historic') === 'mine') return 'jaskinia';
  if (v('historic') === 'ruins' || v('ruins') === 'yes' || t['abandoned:building'] || v('building') === 'ruins') return 'ruiny';
  if (v('natural') === 'cliff' || v('landuse') === 'quarry') return 'urwisko';
  if (v('tourism') === 'viewpoint' || v('natural') === 'peak' || v('tower:type') === 'observation') return 'widok';
  if (/^(mast|tower|chimney)$/.test(v('man_made')) || v('power') === 'tower') return 'maszt';
  if (/^(dam|weir)$/.test(v('waterway')) || (v('bridge') === 'yes' && v('highway')) || v('natural') === 'water') return 'woda';
  if (v('landuse') === 'cemetery' || v('amenity') === 'grave_yard') return 'cmentarz';
  if (v('amenity') === 'place_of_worship' || /^wayside_(shrine|cross)$/.test(v('historic'))) return 'kult';
  if (/^(bench|shelter)$/.test(v('amenity')) || /^(picnic_site|wilderness_hut|alpine_hut)$/.test(v('tourism')) || v('leisure') === 'picnic_table') return 'odpoczynek';
  if (v('highway') === 'bus_stop' || /^(station|halt)$/.test(v('railway'))) return 'przystanek';
  if (v('amenity') === 'fuel' || /^(convenience|supermarket)$/.test(v('shop'))) return 'paliwo';
  if (v('amenity') === 'parking') return 'parking';
  return null;
}
/** nazwa do listy i do ramki PUNKT */
export function osmTitle(o) {
  const t = o.tags, c = catOf(o.cat);
  if (o.cat === 'kolej') return `Przejazd${t.ref ? ' ' + t.ref : ''}`;
  if (o.cat === 'maszt') return t.name || ({ mast: 'Maszt', tower: 'Wieża', chimney: 'Komin' }[t.man_made] || (t.power === 'tower' ? 'Słup WN' : 'Maszt'));
  return t.name || t['name:pl'] || ({ bench: 'Ławka', shelter: 'Wiata' }[t.amenity]) || (t.natural === 'cave_entrance' ? 'Jaskinia' : t.man_made === 'adit' ? 'Sztolnia' : t.military === 'bunker' ? 'Bunkier' : t.historic === 'ruins' ? 'Ruiny' : t.tourism === 'viewpoint' ? 'Punkt widokowy' : c ? c[1].split(',')[0] : 'Obiekt');
}
/* czytelne nazwy najważniejszych znaczników */
export const TAG_PL = { name: 'Nazwa', ref: 'Numer / oznaczenie', operator: 'Zarządca', phone: 'Telefon', 'contact:phone': 'Telefon', opening_hours: 'Godziny otwarcia', height: 'Wysokość [m]', material: 'Materiał', 'tower:construction': 'Konstrukcja', ele: 'Wysokość n.p.m.', 'crossing:barrier': 'Rogatki', 'crossing:light': 'Światła', 'crossing:bell': 'Dzwonek', 'railway:crossing:category': 'Kategoria przejazdu', website: 'Strona', brand: 'Marka', access: 'Dostęp', capacity: 'Miejsca', fee: 'Opłata', voltage: 'Napięcie [V]', depth: 'Głębokość', description: 'Opis', note: 'Uwagi' };
export const osmUrl = (o) => `https://www.openstreetmap.org/${o.type}/${o.osmId}`;
export const osmEditUrl = (o) => `https://www.openstreetmap.org/edit?${o.type}=${o.osmId}`;
/** punkty wybranych kategorii z paczek serwera (bez zmiany listy obiektów na mapie) — np. przystanki i parkingi do modelu wędrówki */
export async function osmPoints(b, keys) {
  const src = OS.src, loc = await localObjs(b, keys).catch(() => null); OS.src = src;
  return (loc || []).map((e) => ({ lat: e.lat, lon: e.lon, cat: classify(e.tags || {}) })).filter((p) => p.lat != null && keys.includes(p.cat));
}
