/* MeSAR — podkłady i warstwy mapy, zapis kafelków offline.
 *
 * Podkłady: OpenStreetMap, mapa topograficzna GUGiK, ortofotomapa GUGiK (standard i wysoka rozdzielczość),
 * OpenTopoMap, Mapy.com turystyczna (wymaga własnego klucza API), bez podkładu.
 * Nakładki: cieniowanie terenu (NMT GUGiK), działki ewidencyjne (KIEG), Bank Danych o Lasach (oddziały i drogi leśne,
 * mapa turystyczna z parkingami i wiatami, zakazy wstępu), hydranty i punkty czerpania wody (OpenStreetMap / Overpass),
 * siatka 250 m / 1 km, radar opadów (RainViewer), repeatery sieci SF6 (stats.meshcoresouth.pl).
 *
 * Offline: każdy obejrzany kafelek trafia do IndexedDB (działa bez sieci w tych samych miejscach).
 * „Pobierz obszar” zapisuje z góry tylko warstwy GUGiK (otwarte dane państwowe). Serwery OSM, OpenTopoMap i Mapy.com
 * zabraniają hurtowego pobierania — dla nich zostaje pamięć obejrzanych kafelków albo własne paczki PMTiles (etap 2). */
import { store } from './util.js';
import { NET_URL, BAZA } from './config.js';

const L = window.L;
const GUGIK = 'https://mapy.geoportal.gov.pl/wss/service';
const BDL = 'https://mapserver.bdl.lasy.gov.pl/ArcGIS/services'; // Bank Danych o Lasach (usługi OGC, dane publiczne)
/* własny serwer podkładów (api.<domena>/tiles): ortofotomapa i mapa topograficzna GUGiK dla obszaru działania grupy;
 * poza tym obszarem kafelek bierzemy prosto z GUGiK */
const DOM = /^app\./.test(location.hostname) ? location.hostname.replace(/^app\./, '') : (NET_URL.match(/^wss?:\/\/api\.([^/]+)/) || [])[1] || 'mesar.pl';
/* serwer bazy w wozie (BAZA): mapy z jego dysku (kopia R2 + ortofoto), a czego nie ma — serwer bazy sam bierze z api.<domena> (17.12.2026) */
export const MESAR_TILES = BAZA ? `${location.origin}/tiles` : `https://api.${DOM}/tiles`;
const wms = (url, layers, extra = {}) => ({ kind: 'wms', url, opts: { layers, format: 'image/png', transparent: !!extra.transparent, version: '1.3.0', crs: extra.crs || L.CRS.EPSG4326, ...extra } });
export const BASES = {
  osm: { name: 'OpenStreetMap (online)', kind: 'xyz', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, dark: true, themed: true, attr: '© OpenStreetMap' },
  osmm: { name: 'Miasto (OSM MeSAR)', kind: 'xyz', url: `${MESAR_TILES}/mapa/{z}/{x}/{y}.png`, max: 17, dark: true, themed: true, offline: true, fallback: 'osm', attr: '© OpenStreetMap' },
  // 9.12.2026: zestawy Dzień / Noc — OSM MeSAR na stałe jasna albo ciemna, niezależnie od motywu (poza listami podkładów)
  osmmL: { name: 'Miasto (OSM) — jasna', kind: 'xyz', url: `${MESAR_TILES}/mapa/{z}/{x}/{y}.png`, max: 17, light: true, offline: true, fallback: 'osm', hidden: true, attr: '© OpenStreetMap' },
  osmmD: { name: 'Miasto (OSM) — ciemna', kind: 'xyz', url: `${MESAR_TILES}/mapa/{z}/{x}/{y}.png`, max: 17, dark: true, forceDark: true, offline: true, fallback: 'osm', hidden: true, attr: '© OpenStreetMap' },
  topo: { name: 'Topograficzna GUGiK (online)', ...wms(`${GUGIK}/img/guest/TOPO/MapServer/WMSServer`, 'Raster'), max: 18, dark: false, gugik: true, attr: 'GUGiK' },
  topom: { name: 'Topograficzna MeSAR', kind: 'xyz', url: `${MESAR_TILES}/topo/{z}/{x}/{y}.jpg`, max: 17, dark: false, gugik: true, fallback: 'topo', attr: 'GUGiK' },
  orto: { name: 'Ortofotomapa', ...wms(`${GUGIK}/PZGIK/ORTO/WMS/StandardResolution`, 'Raster', { crs: L.CRS.EPSG3857 }), max: 19, dark: false, photo: true, gugik: true, attr: 'GUGiK' },
  // 17.12.2026: ortofotomapa z dysku serwera bazy (cała Polska z16, powiat bielski z18) — tylko w wersji z serwera bazy
  /* ortofotomapa z paczek: tylko serwer bazy — w chmurze jej nie ma (R2 wyczyszczone 11.12.2026), więc na app.mesar.pl „Lotnicza” to Esri */
  ortom: { name: 'Ortofotomapa (serwer bazy)', kind: 'xyz', url: `${MESAR_TILES}/orto/{z}/{x}/{y}.jpg`, max: 18, dark: false, photo: true, offline: true, fallback: 'orto', hidden: !BAZA, attr: 'GUGiK' },
  ortohr: { name: 'Orto – wysoka rozdz.', ...wms(`${GUGIK}/PZGIK/ORTO/WMS/HighResolution`, 'Raster', { crs: L.CRS.EPSG3857 }), max: 20, dark: false, photo: true, gugik: true, attr: 'GUGiK' },
  otm: { name: 'OpenTopoMap', kind: 'xyz', url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png', max: 17, dark: true, attr: '© OpenTopoMap (CC-BY-SA)' },
  mapycz: { name: 'Mapy.com turystyczna', kind: 'xyz', url: 'https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey={key}', max: 19, dark: true, needsKey: true, attr: '© Seznam.cz, OpenStreetMap' },
  mapyzima: { name: 'Mapy.com zimowa', kind: 'xyz', url: 'https://api.mapy.com/v1/maptiles/winter/256/{z}/{x}/{y}?apikey={key}', max: 19, dark: true, needsKey: true, attr: '© Seznam.cz, OpenStreetMap' },
  esri: { name: 'Zdjęcia satelitarne Esri', kind: 'xyz', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 19, dark: false, photo: true, attr: 'Esri, Maxar, Earthstar Geographics' },
  esritopo: { name: 'Esri Topo', kind: 'xyz', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', max: 19, dark: true, attr: 'Esri' },
  cyclosm: { name: 'CyclOSM (ścieżki, drogi leśne)', kind: 'xyz', url: 'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', max: 20, dark: true, attr: '© CyclOSM, OpenStreetMap' },
  hot: { name: 'OSM Humanitarian (miasto)', kind: 'xyz', url: 'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', max: 19, dark: true, attr: '© OpenStreetMap, HOT' },
  bdot: { name: 'Mapa wektorowa BDOT (noc)', kind: 'maplibre', variant: 'B', max: 20, offline: true, dark: true, attr: 'BDOT10k © GUGiK, wysokość © Mapzen' },
  /* jedyny jasny podkład (od 5.12.2026): mapa dzienna BDOT — u ratownika sama w motywie dziennym, u dowódcy do wyboru */
  bdotd: { name: 'Mapa wektorowa BDOT (dzień)', kind: 'maplibre', variant: 'A', max: 20, offline: true, dark: false, light: true, attr: 'BDOT10k © GUGiK, wysokość © Mapzen' },
  // 19.12.2026: OSM wektorowa (Protomaps, cała Polska z dysku serwera bazy) — do oceny; tylko w wersji z serwera bazy
  osmv: { name: 'OSM wektorowa (Protomaps, test)', kind: 'maplibre', osmv: true, max: 20, offline: true, dark: false, light: true, hidden: !BAZA, attr: '© OpenStreetMap, Protomaps' },
  none: { name: 'Bez podkładu', kind: 'none' },
};
/* 19.12.2026: serwer bazy — kafle tile.openstreetmap.org / openstreetmap.fr odpowiadają 403 „Access blocked” (aplikacja z adresu w sieci lokalnej),
 * a w wozie i tak nie ma internetu: te podkłady chowamy, a mapy z serwera nie sięgają po nie zastępczo (brakujące kafle serwer bazy bierze sam z api.<domena>) */
export const BAZA_BEZ = ['osm', 'hot', 'cyclosm'];
if (BAZA) {
  for (const k of BAZA_BEZ) BASES[k].hidden = true;
  for (const d of Object.values(BASES)) if (BAZA_BEZ.includes(d.fallback)) delete d.fallback;
}
/* domyślny podkład: w wersji z serwera bazy mapa z jego dysku */
export const BASE_DEF = BAZA ? 'osmm' : 'osm';
const wms3 = (url, layers, extra = {}) => ({ kind: 'wms', url, opts: { layers, format: 'image/png', transparent: true, version: '1.1.1', crs: L.CRS.EPSG3857, ...extra } });
const GEXT = 'https://mapy.geoportal.gov.pl/wss/ext', PLK = 'https://mapa.plk-sa.pl/geoserver/wektory/ows', PANSA = 'https://maps-mp.uav.pansa.pl/utm/wms';
/* grp = sekcja w arkuszu warstw; cmd = tylko dla dowódcy (ratownik ma krótką listę) */
export const OVERLAY_GROUPS = ['Teren', 'Las', 'Drogi, adresy, szlaki', 'Woda i ogień', 'Dron i lotnictwo', 'Pogoda i łączność'];   // 9.12.2026: 6 grup z ikonami (makieta mapy/A)
export const OVERLAYS = {
  relief: { grp: 'Teren', name: 'Cieniowanie terenu', ...wms(`${GUGIK}/PZGIK/NMT/GRID1/WMS/ShadedRelief`, 'Raster', { transparent: true, opacity: 0.45 }), gugik: true, blend: true },
  slope: { grp: 'Teren', name: 'Nachylenie terenu (strome stoki)', kind: 'dem', mode: 'slope' },
  aspect: { grp: 'Teren', name: 'Ekspozycja stoków (strona świata)', kind: 'dem', mode: 'aspect', cmd: true },
  contour: { grp: 'Teren', name: 'Poziomice', kind: 'dem', mode: 'contour' },
  doly: { grp: 'Teren', name: 'Zagłębienia terenu (doły, rowy, koryta potoków)', kind: 'xyz', url: `${MESAR_TILES}/doly/{z}/{x}/{y}.png`, max: 16, overlay: true, cmd: true, opacity: 0.85, offline: true },
  szczyty: { grp: 'Teren', name: 'Szczyty (Geoportal)', ...wms3(`${GUGIK}/img/guest/WMS/Szczyty`, 'szczyty'), cmd: true },
  grid250: { grp: 'Teren', name: 'Siatka 250 m', kind: 'grid', step: 250 },
  grid1k: { grp: 'Teren', name: 'Siatka 1 km', kind: 'grid', step: 1000 },
  lasy: { grp: 'Las', name: 'Wydzielenia leśne, młodniki — offline (mapa MeSAR)', kind: 'maplibre', only: 'lasy', variant: 'B', offline: true },   // z naszych kafelków BDOT — nad każdym podkładem, bez internetu (8.12.2026)
  bdl: { grp: 'Las', name: 'Las: oddziały, drogi (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_BDL/MapServer/WMSServer`, minZoom: 12, opacity: 0.85 },
  bdlTur: { grp: 'Las', name: 'Las: parkingi, szlaki, wiaty (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_BDL_Mapa_turystyczna/MapServer/WMSServer`, minZoom: 12, opacity: 0.9 },
  bdlZakaz: { grp: 'Las', name: 'Zakazy wstępu do lasu (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_zakazy_wstepu_do_lasu/MapServer/WMSServer`, minZoom: 9, opacity: 0.6 },
  bdlLow: { grp: 'Las', name: 'Obwody łowieckie (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_Obwody_lowieckie/MapServer/WMSServer`, minZoom: 9, opacity: 0.7, cmd: true },
  parcels: { grp: 'Drogi, adresy, szlaki', name: 'Działki ewidencyjne', ...wms('https://integracja.gugik.gov.pl/cgi-bin/KrajowaIntegracjaEwidencjiGruntow', 'dzialki,numery_dzialek', { transparent: true, crs: L.CRS.EPSG3857, version: '1.1.1' }), minZoom: 15 },
  adresy: { grp: 'Drogi, adresy, szlaki', name: 'Adresy — numery domów (Geoportal)', kind: 'wmsauto', url: `${GEXT}/KrajowaIntegracjaNumeracjiAdresowej`, minZoom: 16, opacity: 1, cmd: true },
  esrinames: { grp: 'Drogi, adresy, szlaki', name: 'Nazwy miejscowości na zdjęciu (Esri)', kind: 'xyz', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', max: 19, overlay: true, cmd: true },
  esriroads: { grp: 'Drogi, adresy, szlaki', name: 'Drogi na zdjęciu (Esri)', kind: 'xyz', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', max: 19, overlay: true, cmd: true },
  hike: { grp: 'Drogi, adresy, szlaki', name: 'Szlaki piesze', kind: 'xyz', url: 'https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', max: 18, overlay: true },
  mtb: { grp: 'Drogi, adresy, szlaki', name: 'Szlaki rowerowe / MTB', kind: 'xyz', url: 'https://tile.waymarkedtrails.org/mtb/{z}/{x}/{y}.png', max: 18, overlay: true },
  ski: { grp: 'Drogi, adresy, szlaki', name: 'Trasy narciarskie', kind: 'xyz', url: 'https://tile.waymarkedtrails.org/slopes/{z}/{x}/{y}.png', max: 18, overlay: true },
  water: { grp: 'Woda i ogień', name: 'Hydranty, punkty czerpania wody', kind: 'water', minZoom: 12 },
  powodz: { grp: 'Woda i ogień', name: 'Obszary zagrożenia powodzią (ISOK)', kind: 'wmsauto', url: 'https://wody.isok.gov.pl/gpservices/KZGW/MZP20_ObszarySzczegolnegoZagrozeniaPowodzia/MapServer/WMSServer', minZoom: 10, opacity: 0.6, cmd: true },
  bdlPoz: { grp: 'Woda i ogień', name: 'Dojazdy pożarowe w lasach (BDL)', kind: 'xyz', url: 'https://mapserver.bdl.lasy.gov.pl/arcgis/rest/services/Mobile/Mapa_dojazdy_pozarowe_mBDL/MapServer/tile/{z}/{y}/{x}', max: 16, overlay: true, cmd: true },
  bdlZagr: { grp: 'Woda i ogień', name: 'Zagrożenie pożarowe lasów (BDL)', kind: 'wmsauto', url: `${BDL}/WMS_zagrozenie_pozarowe_w_lasach/MapServer/WMSServer`, minZoom: 6, opacity: 0.6, cmd: true },
  plkLinie: { grp: 'Drogi, adresy, szlaki', name: 'Linie kolejowe (PLK)', ...wms3(PLK, 'LINIE_UZYTKOWANE'), cmd: true },
  plkPrzej: { grp: 'Drogi, adresy, szlaki', name: 'Przejazdy kolejowe z numerem (PLK)', ...wms3(PLK, 'PRZEJAZDY112_WSZYSTKIE'), minZoom: 11, cmd: true },
  plkPkt: { grp: 'Drogi, adresy, szlaki', name: 'Stacje i przystanki (PLK)', ...wms3(PLK, 'PUNKTY_EKSPLOATACYJNE_WSZYSTKIE'), minZoom: 10, cmd: true },
  air: { grp: 'Dron i lotnictwo', name: 'Przestrzeń powietrzna (openAIP)', kind: 'xyz', url: 'https://api.tiles.openaip.net/api/data/openaip/{z}/{x}/{y}.png?apiKey={aip}', max: 14, overlay: true, needsKey: 'openaipKey' },
  pansa: { grp: 'Dron i lotnictwo', name: 'Strefy dla dronów (PANSA)', ...wms3('https://maps.uav.pansa.pl/utm/wms', 'dats-airspace', { opacity: 0.6 }), cmd: true },
  pansaDss: { grp: 'Dron i lotnictwo', name: 'Strefy DSS / CAA (PANSA)', ...wms3(PANSA, 'dss,caa', { opacity: 0.6 }), cmd: true },
  pansaTwr: { grp: 'Dron i lotnictwo', name: 'Drone Tower (PANSA)', ...wms3(PANSA, 'drone-tower', { opacity: 0.6 }), cmd: true },
  pansaObst: { grp: 'Dron i lotnictwo', name: 'Przeszkody lotnicze (PANSA)', ...wms3(PANSA, 'obstacles-dtms'), minZoom: 10, cmd: true },
  radar: { grp: 'Pogoda i łączność', name: 'Radar opadów', kind: 'radar' },
};
/** czy nakładce da się ustawić przezroczystość, i jaka jest teraz (0–1) */
export const overlayHasOpacity = (k) => { const d = OVERLAYS[k]; return !!d && !['grid', 'water', 'rpt', 'radar'].includes(d.kind); };
export const overlayOpacity = (k) => { const d = OVERLAYS[k] || {}, o = (mapCfg().op || {})[k]; return o != null ? o : d.opacity ?? d.opts?.opacity ?? (d.mode === 'slope' ? 0.85 : d.mode === 'aspect' ? 0.6 : d.kind === 'dem' ? 1 : 0.9); };
export const overlaysFor = (isCmd) => Object.entries(OVERLAYS).filter(([, d]) => isCmd || !d.cmd);

/* ratownik ma jeden podkład (OSM z serwera MeSAR, jasny w dzień i ciemny w nocy); wybór podkładów jest dla dowódcy */
let simpleMaps = false;
export const setSimpleMaps = (v) => { simpleMaps = !!v; };
/* ratownik na nowej mapie (MapLibre, płaska): podkład wektorowy BDOT10k (ciemny), gdy obszar akcji leży w zbudowanym
 * województwie (manifest z serwera, zapamiętany do pracy bez internetu); poza nim — OSM MeSAR jak dotąd */
let rescVec = false;
export const setRescVec = (v) => { const c = rescVec !== !!v; rescVec = !!v; return c; };
export const rescVecOn = () => rescVec;
export async function bdotCovers(lat, lon) {
  let m = null;
  try { const r = await fetch(`${MESAR_TILES}/bdot/manifest.json`, { cache: 'no-cache' }); if (r.ok) { m = await r.json(); store.set('bdotMan', m); } } catch { /* offline */ }
  m ||= store.get('bdotMan', null);
  if (!m || !m.woj || lat == null) return false;
  return Object.values(m.woj).some((w) => (w.parts || []).some(({ bounds: b }) => b && lon >= b[0] && lat >= b[1] && lon <= b[2] && lat <= b[3]));
}
/* ortofotomapa MeSAR (ortom) usunięta z serwera 4.12.2026 — zapisane ustawienia przenosimy na ortofotomapę Geoportalu */
const OLD_BASE = { ...(BAZA ? Object.fromEntries(BAZA_BEZ.map((k) => [k, BASE_DEF])) : { ortom: 'esri' }), bdotn: 'bdot', bdotc: 'bdot' };   // serwer bazy: ortom zostaje, podkłady OSM online → mapa z serwera   // bdotn/bdotc: od 12.2026 ciemny wariant wektorowy; jasny = bdotd
/* jednorazowo (20.12.2026, decyzja: Esri domyślną „Lotniczą” na app.mesar.pl): zapisany wybór GUGiK albo ortofotomapy z serwera → Esri,
 * także w podkładzie pamiętanym osobno dla dnia i nocy (stąd po odświeżeniu wracał GUGiK). GUGiK zostaje do wyboru w panelu warstw. */
if (!BAZA && !store.get('ortoMig3', false)) {
  const c = store.get('mapcfg', null), by = store.get('baseBy', null), sw = (k) => (k === 'ortom' || k === 'orto' ? 'esri' : k);
  if (c) { c.base = sw(c.base); if (c.fav) c.fav = [...new Set(c.fav.map(sw))]; store.set('mapcfg', c); }
  if (by) store.set('baseBy', Object.fromEntries(Object.entries(by).map(([k, v]) => [k, sw(v)])));
  store.set('ortoMig3', true);
}
export const mapCfg = () => { const c = store.get('mapcfg', { base: BASE_DEF, over: [] }); if (OLD_BASE[c.base]) c.base = OLD_BASE[c.base]; if (c.fav) c.fav = c.fav.map((k) => OLD_BASE[k] || k); if (c.over) c.over = c.over.filter((k) => OVERLAYS[k] || String(k).startsWith('user:')); return c; };   // usunięte nakładki (np. „Repeatery SF6”, 9.12.2026) znikają z zapisanych ustawień
/* podkład pamiętany osobno dla motywu dziennego i nocnego (od 5.12.2026): wybór w dzień nie przechodzi na noc */
const themeKey = () => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dzien' ? 'dzien' : 'noc');
export const setMapCfg = (c) => {
  const prev = store.get('mapcfg', null);
  if (c && c.base && (!prev || prev.base !== c.base)) store.set('baseBy', { ...store.get('baseBy', {}), [themeKey()]: c.base });
  store.set('mapcfg', c);
};
/** po zmianie motywu: podkład zapamiętany dla nowego motywu; w nocy bez zapamiętanego — jasny BDOT zamienia się na ciemny */
export function baseForTheme(t, cur) {
  const want = store.get('baseBy', {})[t];
  if (want && BASES[want]) return OLD_BASE[want] || want;
  if (t === 'noc' && BASES[cur] && BASES[cur].light) return 'bdot';
  return cur;
}
export const mapyKey = () => store.get('mapyKey', '');
export const aipKey = () => store.get('openaipKey', '');

/* ---------- IndexedDB: kafelki ---------- */
let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('mesar-tiles', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('t', mode); const r = fn(t.objectStore('t')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
export const tileGet = (k) => tx('readonly', (s) => s.get(k)).catch(() => null);
export const tilePut = (k, blob) => tx('readwrite', (s) => s.put(blob, k)).catch(() => null);
export const tileCount = () => tx('readonly', (s) => s.count()).catch(() => 0);
export const tileClear = () => tx('readwrite', (s) => s.clear());
const keyOf = (url) => url.replace(/apikey=[^&]+/i, 'apikey=');
const natHttp = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
/* ---------- diagnostyka map (Warstwy → Diagnostyka map, 19.12.2026): skąd i jak szybko przychodzą kafelki ---------- */
export const TILE_DIAG = { start: Date.now(), warstwy: {}, bledy: [], zPamieci: 0, zapas: 0 };
const diagLayer = (url) => { try { const u = new URL(url); const m = u.pathname.match(/\/tiles\/([a-z0-9_]+)\//); return m ? (u.origin === location.origin ? '' : 'api:') + m[1] : u.hostname; } catch { return '?'; } };
export function diagNote(url, co, ms, err) {
  const k = diagLayer(url), w = TILE_DIAG.warstwy[k] ||= { n: 0, ms: 0, max: 0, co: {} };
  w.n++; w.ms += ms; w.max = Math.max(w.max, ms); w.co[co] = (w.co[co] || 0) + 1;
  if (err) { TILE_DIAG.bledy.unshift({ at: Date.now(), url: url.replace(/apikey=[^&]+/i, 'apikey=…'), err }); TILE_DIAG.bledy.length = Math.min(TILE_DIAG.bledy.length, 30); }
}
async function fetchTile(url) {
  if (natHttp()) { // w aplikacji natywnej: pobranie przez warstwę natywną (bez ograniczeń CORS serwerów map)
    const r = await natHttp().get({ url, responseType: 'blob' });
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    const ct = (r.headers && (r.headers['Content-Type'] || r.headers['content-type'])) || 'image/png';
    if (!/^image\//.test(ct)) throw new Error('to nie obraz');
    const bin = atob(r.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: ct });
  }
  /* 19.12.2026: własny serwer (serwer bazy: /tiles za logowaniem) — z ciasteczkiem sesji; bez niego 401, dwie próby z przerwą 2 s
   * i dopiero zwykły obrazek (wolno, bez zapisu offline) */
  const same = url.startsWith(location.origin + '/');
  const t0 = performance.now();
  let r;
  /* 20.12.2026: limit 12 s — wiszące pobranie (wolny GUGiK, Esri) nie blokuje kolejki kafli tego serwera; po limicie idzie źródło zapasowe */
  try { r = await fetch(url, { mode: same ? 'same-origin' : 'cors', credentials: same ? 'same-origin' : 'omit', ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {}) }); }
  catch (e) { diagNote(url, 'siec', performance.now() - t0, String(e && e.message || e)); throw e; }
  diagNote(url, r.ok ? (r.headers.get('x-mesar-zrodlo') || (same ? 'serwer' : 'internet')) : 'http' + r.status, performance.now() - t0, r.ok ? '' : 'HTTP ' + r.status);
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
  const b = await r.blob();
  if (!/^image\//.test(b.type) || b.size < 80) throw new Error('to nie obraz');
  return b;
}
/* Ogranicznik zapytań na serwer: GUGiK przy zbyt wielu naraz odrzuca zapytania (a ponowienia tylko pogarszają sprawę).
 * Najwyżej 4 pobrania naraz na host, reszta czeka w kolejce. */
const slots = new Map();
async function limited(url, fn) {
  const h = (url.match(/^https?:\/\/([^/]+)/) || [])[1] || '';
  const q = slots.get(h) || { n: 0, wait: [] }; slots.set(h, q);
  if (q.n >= 4) await new Promise((r) => q.wait.push(r));
  q.n++;
  try { return await fn(); } finally { q.n--; const nx = q.wait.shift(); if (nx) nx(); }
}
/* kafelek: najpierw pamięć, potem sieć (i zapis); nieudane pobranie ponawiamy raz po 2 s.
 * Gdy pobranie z CORS się nie uda — zwykły obrazek bez CORS (jedna próba, bez zapisu offline). */
function cachedCreateTile(coords, done) {
  const img = document.createElement('img');
  img.alt = ''; img.setAttribute('role', 'presentation');
  const url = this.getTileUrl(coords), k = keyOf(url);
  (async () => {
    let b = await tileGet(k);
    if (b) TILE_DIAG.zPamieci++;
    let st = 0;
    for (let i = 0; !b && navigator.onLine !== false && i < 2; i++) {
      try { b = await limited(url, () => fetchTile(url)); tilePut(k, b); } catch (e) { b = null; st = e && e.status || 0; if (st === 404 || st === 401) break; if (i === 0) await new Promise((r) => setTimeout(r, 2000)); }   // 404 = nie ma takiego kafelka — bez ponawiania
    }
    if (b) { img.onload = () => { URL.revokeObjectURL(img.src); done(null, img); }; img.onerror = () => done(new Error('kafelek'), img); img.src = URL.createObjectURL(b); }
    else if (this.options.fallback) { // poza obszarem własnego serwera — kafelek ze źródła (GUGiK / publiczny OSM)
      TILE_DIAG.zapas++;
      const fd = BASES[this.options.fallback], fb = fd.kind === 'xyz' ? L.Util.template(fd.url, { x: coords.x, y: coords.y, z: coords.z }) : wmsTileUrl(fd, coords);
      img.onload = () => done(null, img); img.onerror = () => done(new Error('kafelek'), img);
      img.src = (await tileGet(keyOf(fb))) ? URL.createObjectURL(await tileGet(keyOf(fb))) : fb;
    }
    else if (st === 404 && url.startsWith(location.origin + '/')) done(new Error('brak kafelka'), img);   // serwer już powiedział „nie ma” — nie pytamy drugi raz
    else { img.onload = () => done(null, img); img.onerror = () => done(new Error('kafelek'), img); img.src = url; }
  })();
  return img;
}
/* adres kafelka WMS (EPSG:3857) bez warstwy Leaflet — dla zastępczego kafelka GUGiK */
function wmsTileUrl(def, c) {
  const O = 20037508.342789244, size = 2 * O / 2 ** c.z, minx = -O + c.x * size, maxy = O - c.y * size;
  return `${def.url}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${def.opts.layers}&STYLES=&CRS=EPSG:3857&BBOX=${minx},${maxy - size},${minx + size},${maxy}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=false`;
}
const CachedXYZ = L.TileLayer.extend({ createTile: cachedCreateTile });
const CachedWMS = L.TileLayer.WMS.extend({ createTile: cachedCreateTile });

/* podkład do oglądania: każdy poza zdjęciami (orto, Esri) jest ciemny — odwrócone jasności, barwy obrócone o 180°
 * (Leaflet: klasa .basedark w app.css, nowa mapa: DARK_RASTER w glmap.js). Wydruk bierze makeTileLayer — jasny. */
/* OSM (themed): ciemny tylko w motywie nocnym, w dziennym jasny jak w oryginale (od 5.12.2026) */
const isDay = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dzien';
export const baseDark = (def) => !(def.photo || def.light || def.kind === 'maplibre' || (isDay() && !def.forceDark));   // 9.12.2026: wszystkie mapy rastrowe jasne w dzień, ciemne w nocy (poza „Noc” = osmmD)
export const baseTileLayer = (def, extra = {}) => makeTileLayer(def, baseDark(def) ? { className: 'basedark', dark: true, ...extra } : extra);
export function makeTileLayer(def, extra = {}) {
  if (def.kind === 'xyz') return new CachedXYZ(def.url.replace('{key}', mapyKey()).replace('{aip}', aipKey()), { maxZoom: 20, maxNativeZoom: def.max, fallback: def.fallback, ...extra });
  if (def.kind === 'wms') return new CachedWMS(def.url, { ...def.opts, maxZoom: 20, maxNativeZoom: def.max || 19, minZoom: def.minZoom || 0, ...extra });
  if (def.kind === 'maplibre') return glBase(def);
  return null;
}

/* ---------- mapa wektorowa BDOT10k (MapLibre jako warstwa Leaflet) — etap przejściowy przed pełną mapą MapLibre ----------
 * Biblioteki (ok. 1 MB) wczytujemy dopiero, gdy ktoś wybierze ten podkład. Styl: js/mapstyle.js (warianty z makiety). */
let glLibs = null;
const loadScript = (src) => new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => err(new Error('Nie wczytano ' + src)); document.head.appendChild(s); });
function glLoad() {
  glLibs ||= (async () => {
    if (!document.querySelector('link[data-mlgl]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/maplibre-gl.css'; l.dataset.mlgl = '1'; document.head.appendChild(l); }
    if (!window.maplibregl) await loadScript('vendor/maplibre-gl.js');
    if (!L.maplibreGL) await loadScript('vendor/leaflet-maplibre-gl.js');
    glProtocol();
    return import('./mapstyle.js');
  })().catch((e) => { glLibs = null; throw e; });
  return glLibs;
}
/* protokół mesar://… — kafelki wektorowe i wysokości przez pamięć offline (ta sama baza co kafelki rastrowe):
 * najpierw IndexedDB, potem sieć z zapisem; 204 z serwera (brak danych) zapisujemy jako pusty kafelek. */
const GL_TILES = () => MESAR_TILES.replace(/^https?:/, 'mesar:') + '/bdot/{z}/{x}/{y}.pbf';
/* wysokość: kafelki z NMT GUGiK z serwera MeSAR (województwa zbudowane w ustawieniach, z12–13), poza nimi Terrarium z AWS */
const GL_DEM = () => MESAR_TILES.replace(/^https?:/, 'mesar:') + '/nmt/{z}/{x}/{y}.png#fb=' + DEM;
const GLYPHS = () => new URL('vendor/glyphs/{fontstack}/{range}.pbf', document.baseURI).href.replace(/%7B/g, '{').replace(/%7D/g, '}');
let glProto = false;
async function fetchBin(url, signal) {
  if (natHttp()) {
    const r = await natHttp().get({ url, responseType: 'arraybuffer' });
    if (r.status === 204 || r.status === 404) return new ArrayBuffer(0);
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    const bin = atob(r.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }
  const t0 = performance.now(), same = url.startsWith(location.origin + '/');
  let r;
  try { r = await fetch(url, { signal, credentials: same ? 'same-origin' : 'omit' }); }
  catch (e) { if (!(signal && signal.aborted)) diagNote(url, 'siec', performance.now() - t0, String(e && e.message || e)); throw e; }
  diagNote(url, r.ok || r.status === 404 ? (r.headers.get('x-mesar-zrodlo') || (r.status === 404 ? 'brak' : same ? 'serwer' : 'internet')) : 'http' + r.status, performance.now() - t0, r.ok || r.status === 404 || r.status === 204 ? '' : 'HTTP ' + r.status);
  if (r.status === 204 || r.status === 404) return new ArrayBuffer(0);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.arrayBuffer();
}
/* kafelek wektorowy spakowany gzipem bez nagłówka (błąd serwera do 5.12.2026, mógł trafić do pamięci telefonu) → rozpakuj */
async function ungz(buf) {
  const u8 = new Uint8Array(buf);
  if (u8.length < 3 || u8[0] !== 0x1f || u8[1] !== 0x8b || typeof DecompressionStream === 'undefined') return buf;
  try { return await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch { return buf; }
}
async function glTile(url, signal) {
  const [u, fb] = url.split('#fb=');   // #fb=<adres zapasowy> — gdy serwer MeSAR nie ma kafelka (poza obszarem paczki)
  const k = keyOf(u), hit = await tileGet(k);
  if (hit && hit.size) { const raw = await hit.arrayBuffer(), b = await ungz(raw); if (b !== raw) tilePut(k, new Blob([b])); return b; }
  if (fb) { const k2 = keyOf(decodeURIComponent(fb)), h2 = await tileGet(k2); if (h2 && h2.size) return h2.arrayBuffer(); }
  let buf, netErr = false; try { buf = await fetchBin(u, signal); } catch (e) { if (signal && signal.aborted) throw e; netErr = true; buf = new ArrayBuffer(0); }   // brak sieci: pusty kafelek (bez zapisu — spróbujemy, gdy wróci)
  if (!buf.byteLength && fb) { const f = decodeURIComponent(fb); try { buf = await fetchBin(f, signal); } catch (e) { if (signal && signal.aborted) throw e; return new ArrayBuffer(0); } if (buf.byteLength) tilePut(keyOf(f), new Blob([buf])); return buf; }
  buf = await ungz(buf);
  if (!netErr) tilePut(k, new Blob([buf]));
  return buf;
}
/* surowy kafelek BDOT (MVT) — z pamięci offline albo z serwera; używa forest.js (adres leśny niezależnie od tego, co widać na mapie) */
export const bdotTileBuf = (z, x, y) => glTile(`${MESAR_TILES}/bdot/${z}/${x}/${y}.pbf`);
/* dla nowej mapy (glmap.js): rejestracja protokołu i adresy kafelków w postaci szablonów MapLibre */
export function glSetup() { glProtocol(); }
function wmsTpl(def) {
  const o = def.opts || {}, q = `service=WMS&request=GetMap&version=1.3.0&layers=${encodeURIComponent(o.layers || '')}&styles=&format=${encodeURIComponent(o.format || 'image/png')}&transparent=${o.transparent ? 'true' : 'false'}&crs=EPSG:3857&width=256&height=256&bbox={bbox-epsg-3857}`;
  return def.url + (def.url.includes('?') ? '&' : '?') + q;
}
const toProto = (u) => u.replace(/^https?:/, 'mesar:');
export function glUrls() {
  const raster = (def) => {
    let t = def.kind === 'xyz' ? def.url.replace('{key}', mapyKey()).replace('{aip}', aipKey()) : def.kind === 'wms' ? wmsTpl(def) : null;
    if (!t) return null;
    const fb = def.fallback && BASES[def.fallback] ? raster(BASES[def.fallback]) : null;
    return toProto(t) + (fb ? '#fb=' + fb.replace(/^mesar:/, 'https:') : '');
  };
  return { raster, bdot: GL_TILES(), dem: GL_DEM(), glyphs: GLYPHS() };
}
function glProtocol() {
  if (glProto || !window.maplibregl) return; glProto = true;
  const own = location.origin.replace(/^https?:/, 'mesar:');   // serwer bazy po http (adres IP): kafle też po http, nie https
  maplibregl.addProtocol('mesar', async (p, ctl) => ({ data: await glTile(p.url.startsWith(own + '/') ? location.origin + p.url.slice(own.length) : p.url.replace(/^mesar:/, 'https:'), ctl && ctl.signal) }));
}
/* OSM wektorowa (Protomaps): biblioteki pmtiles + style Protomaps dopiero, gdy ktoś wybierze ten podkład */
let osmvLibs = null, pmProto = null;
export function osmvReady() {
  osmvLibs ||= (async () => {
    if (!window.pmtiles) await loadScript('vendor/pmtiles.js');
    if (!window.basemaps) await loadScript('vendor/protomaps-basemaps.js');
    if (window.maplibregl && !pmProto) { pmProto = new pmtiles.Protocol(); maplibregl.addProtocol('pmtiles', pmProto.tile); }
  })().catch((e) => { osmvLibs = null; throw e; });
  return osmvLibs;
}
export const OSMV_URL = () => `${MESAR_TILES}/osmv/polska.pmtiles`;
function glBase(def) {
  const outer = L.layerGroup(); let inner = null, alive = false;
  outer.__glBaseDef = def;   // nowa mapa (glmap.js) rysuje ten podkład sama, bez warstwy Leaflet
  outer.onAdd = function (m) {
    L.LayerGroup.prototype.onAdd.call(this, m); alive = true;
    glLoad().then(async (S) => { if (def.osmv) await osmvReady(); return S; }).then((S) => {
      if (!alive) return;
      const style = S.bdotStyleFor(def, { tiles: GL_TILES(), dem: GL_DEM(), glyphs: GLYPHS() }).style;
      inner = L.maplibreGL({ style, interactive: false, attribution: def.attr });
      inner.addTo(this);
      const gl = inner.getMaplibreMap && inner.getMaplibreMap();
      if (gl) gl.on('styleimagemissing', (e) => { if (e.id.startsWith('bagno-') && !gl.hasImage(e.id)) gl.addImage(e.id, S.marshPattern(e.id.slice(6))); });
    }).catch((e) => console.warn('[MeSAR] mapa wektorowa:', e.message));
  };
  outer.onRemove = function (m) { alive = false; inner = null; L.LayerGroup.prototype.onRemove.call(this, m); };
  return outer;
}

/* ---------- siatka w metrach (wokół środka widoku) ---------- */
function gridLayer(map, step) {
  const g = L.layerGroup();
  const draw = () => {
    g.clearLayers();
    const z = map.getZoom(); if (step === 250 && z < 14) return; if (step === 1000 && z < 11) return;
    const b = map.getBounds(), c = map.getCenter(), k = 111320, kx = k * Math.cos(c.lat * Math.PI / 180);
    const dLat = step / k, dLon = step / kx;
    const lat0 = Math.floor(b.getSouth() / dLat) * dLat, lon0 = Math.floor(b.getWest() / dLon) * dLon;
    const col = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
    for (let la = lat0; la <= b.getNorth(); la += dLat) L.polyline([[la, b.getWest()], [la, b.getEast()]], { color: col, weight: 1, opacity: 0.45, interactive: false }).addTo(g);
    for (let lo = lon0; lo <= b.getEast(); lo += dLon) L.polyline([[b.getSouth(), lo], [b.getNorth(), lo]], { color: col, weight: 1, opacity: 0.45, interactive: false }).addTo(g);
  };
  g.onAdd = function (m) { L.LayerGroup.prototype.onAdd.call(this, m); m.on('moveend', draw); draw(); };
  g.onRemove = function (m) { m.off('moveend', draw); L.LayerGroup.prototype.onRemove.call(this, m); };
  return g;
}
/* ---------- radar opadów (RainViewer, ostatnia klatka) ---------- */
function radarLayer() {
  const g = L.layerGroup();
  fetch('https://api.rainviewer.com/public/weather-maps.json').then((r) => r.json()).then((j) => {
    const f = j.radar && j.radar.past && j.radar.past[j.radar.past.length - 1];
    if (f) L.tileLayer(`${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0.6, maxNativeZoom: 7, maxZoom: 20 }).addTo(g);
  }).catch(() => {});
  return g;
}
/* ---------- repeatery SF6 ---------- */
let rptCache = null;
function rptLayer() {
  const g = L.layerGroup();
  const put = (list) => {
    const c = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim();
    for (const n of list) if (n.lat && n.lon && /repeat/i.test(n.role || '')) L.circleMarker([n.lat, n.lon], { radius: 4, color: c, weight: 2, fillOpacity: 0.6 }).bindTooltip(`${n.name || '?'}${n.city ? ' · ' + n.city : ''}`, { className: 'mlbox' }).addTo(g);
  };
  if (rptCache) put(rptCache);
  else fetch('https://stats.meshcoresouth.pl/nodes.json?t=' + Date.now()).then((r) => r.json()).then((j) => { rptCache = Array.isArray(j) ? j : j.nodes || []; store.set('rptNodes', rptCache.filter((n) => /repeat/i.test(n.role || '')).map((n) => ({ name: n.name, city: n.city, lat: n.lat, lon: n.lon, role: n.role }))); put(rptCache); })
    .catch(() => { rptCache = store.get('rptNodes', []); put(rptCache); });
  return g;
}

/* ---------- WMS ArcGIS (BDL): nazwy warstw z GetCapabilities (zapamiętane), w razie braku — warstwa „0” ---------- */
export async function getText(url) {
  if (natHttp()) { const r = await natHttp().get({ url, responseType: 'text' }); return String(r.data); }
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text();
}
function wmsAutoLayer(def) {
  const g = L.layerGroup(), key = 'wmsLayers:' + def.url;
  const add = (layers) => { const l = new CachedWMS(def.url, { layers, format: 'image/png', transparent: true, version: '1.1.1', crs: L.CRS.EPSG3857, maxZoom: 20, minZoom: def.minZoom || 0, opacity: def.opacity ?? 0.8, zIndex: def.zIndex || 1, className: 'ovl' }); g.addLayer(l); };
  const known = store.get(key, null);
  if (known) add(known);
  else getText(def.url + '?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.1.1').then((x) => {
    const doc = new DOMParser().parseFromString(x, 'text/xml');
    const names = [...doc.querySelectorAll('Layer')].filter((l) => !l.querySelector('Layer')).map((l) => l.querySelector(':scope > Name')?.textContent).filter(Boolean).filter((n) => !/copyright|attribution|licen[cs]/i.test(n)); // bez warstwy z napisem o prawach na każdym kafelku
    const v = names.length ? names.join(',') : '0'; store.set(key, v); add(v);
  }).catch(() => add('0'));
  return g;
}
/* ---------- hydranty i punkty czerpania wody z OpenStreetMap (Overpass), od zbliżenia 12 ----------
 * 9.12.2026: znikały przy przybliżaniu — każde przesunięcie najpierw czyściło warstwę, a potem pytało Overpass osobno o każde
 * pole siatki (przy wielu polach serwer odmawiał i pola były pomijane). Teraz: jedno zapytanie o wszystkie brakujące pola,
 * stare punkty zostają do czasu, aż nowe są gotowe, a spóźniona odpowiedź z poprzedniego widoku jest pomijana. */
const waterCache = new Map(); // klucz siatki 0,05° → lista punktów
export const WATER_MINZ = 12;
function waterLayer(map) {
  const g = L.layerGroup();
  const KIND = { fire_hydrant: 'Hydrant', water_tank: 'Zbiornik wody', suction_point: 'Punkt czerpania wody', fire_water_pond: 'Staw ppoż.' };
  let gen = 0, shown = '';
  const draw = async () => {
    const my = ++gen;
    if (map.getZoom() < WATER_MINZ) { g.clearLayers(); shown = ''; return; }
    const b = map.getBounds(), S = 0.05, cells = [], miss = [];
    for (let la = Math.floor(b.getSouth() / S) * S; la < b.getNorth(); la += S) for (let lo = Math.floor(b.getWest() / S) * S; lo < b.getEast(); lo += S) {
      const k = la.toFixed(2) + ',' + lo.toFixed(2); cells.push(k);
      if (!waterCache.has(k)) { const saved = store.get('water:' + k, null); if (saved) waterCache.set(k, saved); else miss.push([la, lo, k]); }
    }
    if (miss.length) {
      const s0 = Math.min(...miss.map((m) => m[0])), w0 = Math.min(...miss.map((m) => m[1])), n0 = Math.max(...miss.map((m) => m[0])) + S, e0 = Math.max(...miss.map((m) => m[1])) + S;
      try {
        const q = `[out:json][timeout:25];node["emergency"~"^(fire_hydrant|water_tank|suction_point|fire_water_pond)$"](${s0.toFixed(4)},${w0.toFixed(4)},${n0.toFixed(4)},${e0.toFixed(4)});out;`;
        const j = JSON.parse(await getText('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)));
        const by = new Map(miss.map((m) => [m[2], []]));
        for (const e of j.elements || []) {
          const k = (Math.floor(e.lat / S) * S).toFixed(2) + ',' + (Math.floor(e.lon / S) * S).toFixed(2);
          if (by.has(k)) by.get(k).push({ lat: e.lat, lon: e.lon, k: e.tags?.emergency, d: e.tags?.['fire_hydrant:diameter'] || e.tags?.diameter || '', t: e.tags?.['fire_hydrant:type'] || '' });
        }
        for (const [k, pts] of by) { waterCache.set(k, pts); store.set('water:' + k, pts); }
      } catch { /* brak sieci albo Overpass zajęty — zostają punkty, które już są; spróbujemy przy następnym ruchu mapy */ }
    }
    if (my !== gen) return;   // w międzyczasie mapa się przesunęła — ten widok jest nieaktualny
    const out = cells.flatMap((k) => waterCache.get(k) || []), sig = out.length + ':' + cells.join('|');
    if (sig === shown || (!out.length && miss.length && g.getLayers().length)) return;
    const c = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim();
    g.clearLayers(); shown = sig;
    for (const p of out) L.circleMarker([p.lat, p.lon], { radius: p.k === 'fire_hydrant' ? 4 : 6, color: c, weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(`${KIND[p.k] || p.k}${p.t ? ' · ' + p.t : ''}${p.d ? ' · DN' + p.d : ''}`, { className: 'mlbox' }).addTo(g);
  };
  g.onAdd = function (m) { L.LayerGroup.prototype.onAdd.call(this, m); m.on('moveend', draw); draw(); };
  g.onRemove = function (m) { m.off('moveend', draw); gen++; L.LayerGroup.prototype.onRemove.call(this, m); };
  return g;
}

/* ---------- nachylenie i poziomice z modelu wysokości (tile Terrarium: AWS Open Data, w Polsce EU-DEM ok. 25–30 m) ----------
 * Liczone w telefonie z kafelka wysokości (zapamiętanego offline jak inne kafelki). Rozdzielczość ok. 30 m wygładza
 * skarpy i urwiska — strome miejsca mogą być bardziej strome niż na mapie. */
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const SLOPE_COL = [[15, null], [25, [255, 214, 0, 120]], [35, [255, 140, 0, 150]], [45, [230, 30, 30, 170]], [90, [140, 0, 170, 190]]];
export const SLOPE_LEGEND = [['15–25°', '#ffd600'], ['25–35°', '#ff8c00'], ['35–45°', '#e61e1e'], ['> 45°', '#8c00aa']];
// ekspozycja: N, NE, E, SE, S, SW, W, NW — zimne barwy na północy (cień, dłużej leży śnieg), ciepłe na południu
const ASPECT_COL = [[60, 90, 220], [70, 170, 230], [70, 200, 120], [190, 215, 60], [245, 200, 40], [245, 140, 40], [220, 70, 60], [150, 80, 200]];
export const DOLY_LEGEND = [['0,6–1 m', '#e6d71e'], ['1–2 m', '#ff9b14'], ['2–3 m', '#f0321e'], ['3 m i więcej', '#8c23b9']];
export const ASPECT_LEGEND = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((n, i) => [n, `rgb(${ASPECT_COL[i].join(',')})`]);
/* ---------- wysokość w punkcie (profil pomiaru): ten sam model co nachylenie, kafelki z=13 zapamiętane offline ---------- */
const demMem = new Map();
/* wysokość Copernicus GLO-30 (model powierzchni, cała Polska, z8–z12) z serwera MeSAR — do zasięgu radiowego (8.12.2026); poza nią Terrarium AWS */
export const COP_DEM = `${MESAR_TILES}/cop/{z}/{x}/{y}.png`;
export async function copTile(z, x, y) { const E = await demTile(z, x, y, COP_DEM); if (E) return { E, cop: true }; const F = await demTile(z, x, y); return F ? { E: F, cop: false } : null; }
export async function demTile(z, x, y, tpl = DEM) {
  const url = tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  if (demMem.has(url)) return demMem.get(url);
  const p = (async () => {
    let b = await tileGet(url);
    if (!b && navigator.onLine !== false) { b = await fetchTile(url); tilePut(url, b); }
    if (!b) return null;
    const bmp = await createImageBitmap(b), sc = document.createElement('canvas'); sc.width = sc.height = 256;
    const cx = sc.getContext('2d'); cx.drawImage(bmp, 0, 0);
    const src = cx.getImageData(0, 0, 256, 256).data, E = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) E[i] = src[i * 4] * 256 + src[i * 4 + 1] + src[i * 4 + 2] / 256 - 32768;
    return E;
  })().catch(() => null);
  demMem.set(url, p); if (demMem.size > 40) demMem.delete(demMem.keys().next().value);
  return p;
}
/** wysokość terenu [m n.p.m.] albo null, gdy brak danych (bez internetu i bez zapisanego kafelka) */
export async function elevAt(lat, lon, z = 13) {
  const n = 2 ** z, fx = ((lon + 180) / 360) * n, r = lat * Math.PI / 180, fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const E = await demTile(z, Math.floor(fx), Math.floor(fy)); if (!E) return null;
  const px = Math.min(255, Math.floor((fx % 1) * 256)), py = Math.min(255, Math.floor((fy % 1) * 256));
  return E[py * 256 + px];
}
const DemLayer = L.GridLayer.extend({
  createTile(coords, done) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const z = Math.min(coords.z, 15), k = 2 ** (coords.z - z), px = Math.floor(coords.x / k), py = Math.floor(coords.y / k);
    const url = DEM.replace('{z}', z).replace('{x}', px).replace('{y}', py);
    (async () => {
      try {
        let b = await tileGet(url);
        if (!b && navigator.onLine !== false) { b = await fetchTile(url); tilePut(url, b); }
        if (!b) throw new Error('brak kafelka');
        const bmp = await createImageBitmap(b), sc = document.createElement('canvas'); sc.width = sc.height = 256;
        const sx = sc.getContext('2d'); sx.drawImage(bmp, 0, 0);
        const src = sx.getImageData(0, 0, 256, 256).data, E = new Float32Array(256 * 256);
        for (let i = 0; i < E.length; i++) E[i] = src[i * 4] * 256 + src[i * 4 + 1] + src[i * 4 + 2] / 256 - 32768;
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * (py + 0.5) / 2 ** z))) * 180) / Math.PI;
        const mpp = (40075016 * Math.cos(lat * Math.PI / 180)) / (256 * 2 ** z); // metrów na piksel kafelka źródłowego
        const ctx = c.getContext('2d'), out = ctx.createImageData(256, 256), o = out.data;
        const ox = (coords.x % k) * (256 / k), oy = (coords.y % k) * (256 / k);
        const at = (x, y) => E[Math.max(0, Math.min(255, y)) * 256 + Math.max(0, Math.min(255, x))];
        const iv = this.options.mode === 'contour' ? (z >= 15 ? 10 : z >= 14 ? 20 : z >= 12 ? 50 : 100) : 0;
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
          const sx2 = Math.floor(ox + x / k), sy2 = Math.floor(oy + y / k), j = (y * 256 + x) * 4;
          if (this.options.mode === 'aspect') {
            // ekspozycja: w którą stronę świata opada stok (tylko stoki powyżej 5°)
            const dzx = (at(sx2 + 1, sy2) - at(sx2 - 1, sy2)) / (2 * mpp), dzy = (at(sx2, sy2 + 1) - at(sx2, sy2 - 1)) / (2 * mpp);
            if (Math.hypot(dzx, dzy) > 0.0875) {
              const az = (Math.atan2(-dzx, dzy) * 180 / Math.PI + 360) % 360, col = ASPECT_COL[Math.round(az / 45) % 8];
              o[j] = col[0]; o[j + 1] = col[1]; o[j + 2] = col[2]; o[j + 3] = 200;
            }
          } else if (this.options.mode === 'slope') {
            const dzx = (at(sx2 + 1, sy2) - at(sx2 - 1, sy2)) / (2 * mpp), dzy = (at(sx2, sy2 + 1) - at(sx2, sy2 - 1)) / (2 * mpp);
            const deg = (Math.atan(Math.hypot(dzx, dzy)) * 180) / Math.PI;
            const col = SLOPE_COL.find(([lim]) => deg < lim)[1];
            if (col) { o[j] = col[0]; o[j + 1] = col[1]; o[j + 2] = col[2]; o[j + 3] = col[3]; }
          } else {
            // poziomica: piksel, w którym przekraczamy wielokrotność cięcia względem sąsiada w prawo lub w dół
            const fx = ox + x / k, fy = oy + y / k, step = 1 / k;
            const e0 = at(Math.floor(fx), Math.floor(fy)), e1 = at(Math.floor(fx + step), Math.floor(fy)), e2 = at(Math.floor(fx), Math.floor(fy + step));
            const b0 = Math.floor(e0 / iv), b1 = Math.floor(e1 / iv), b2 = Math.floor(e2 / iv);
            if (b0 !== b1 || b0 !== b2) { const main = Math.max(b0, b1, b2) % 5 === 0; o[j] = 225; o[j + 1] = 150; o[j + 2] = 60; o[j + 3] = main ? 230 : 150; }
          }
        }
        ctx.putImageData(out, 0, 0);
        if (this.options.mode === 'contour' && coords.z >= 13) { // opis wysokości grubych poziomic co kilka kafelków
          ctx.font = '600 11px Inter, sans-serif'; ctx.fillStyle = 'rgba(235,170,80,.95)';
          const e = at(Math.floor(ox + 128 / k), Math.floor(oy + 128 / k)); ctx.fillText(Math.round(e) + ' m', 110, 132);
        }
        done(null, c);
      } catch (e) { done(e, c); }
    })();
    return c;
  },
});
function demLayer(def) { return new DemLayer({ mode: def.mode, maxNativeZoom: 18, maxZoom: 20, opacity: def.mode === 'slope' ? 0.85 : def.mode === 'aspect' ? 0.6 : 1, className: 'ovl' }); }

/* ---------- własne warstwy dowódcy (KML, GeoJSON, GPX): strefy z DroneMap, plany z SARIA itp. ---------- */
export const userLayers = () => store.get('userLayers', []); // [{id, name, gj, color}]
export function addUserLayer(name, gj) {
  const l = userLayers(); const id = 'u' + Date.now().toString(36);
  const COLS = ['#e5484d', '#5aa9ff', '#ffb224', '#30a46c', '#a463f2'];
  l.push({ id, name, gj, color: COLS[l.length % COLS.length] });
  store.set('userLayers', l);
  const c = mapCfg(); c.over = [...new Set([...(c.over || []), 'user:' + id])]; setMapCfg(c);
  return id;
}
export function removeUserLayer(id) { store.set('userLayers', userLayers().filter((x) => x.id !== id)); const c = mapCfg(); c.over = (c.over || []).filter((k) => k !== 'user:' + id); setMapCfg(c); }
function userLayer(u) {
  return L.geoJSON(u.gj, {
    style: () => ({ color: u.color, weight: 2, fillOpacity: 0.12, dashArray: '6 4' }),
    pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 5, color: u.color, weight: 2, fillColor: '#fff', fillOpacity: 1 }),
    onEachFeature: (f, l) => { const p = f.properties || {}; const t = p.name || p.Name || p.title || p.description || ''; if (t) l.bindTooltip(String(t).slice(0, 120), { className: 'mlbox' }); },
  });
}
/* KML / GPX / GeoJSON → GeoJSON */
export function parseGeoFile(name, text) {
  const t = text.trim();
  if (/\.(geo)?json$/i.test(name) || t.startsWith('{')) { const j = JSON.parse(t); return j.type === 'FeatureCollection' ? j : j.type === 'Feature' ? { type: 'FeatureCollection', features: [j] } : { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: j }] }; }
  const doc = new DOMParser().parseFromString(t, 'text/xml'), feats = [];
  const num = (s) => s.trim().split(/\s+/).map((c) => c.split(',').map(Number)).filter((a) => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])).map((a) => [a[0], a[1]]);
  const txt = (el, sel) => el.querySelector(sel)?.textContent?.trim() || '';
  if (doc.querySelector('kml, Placemark')) {
    for (const pm of doc.querySelectorAll('Placemark')) {
      const props = { name: txt(pm, 'name'), description: txt(pm, 'description') };
      for (const g of pm.querySelectorAll('Point')) feats.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: num(txt(g, 'coordinates'))[0] } });
      for (const g of pm.querySelectorAll('LineString')) feats.push({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: num(txt(g, 'coordinates')) } });
      for (const g of pm.querySelectorAll('Polygon')) feats.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [num(txt(g, 'outerBoundaryIs coordinates') || txt(g, 'coordinates'))] } });
    }
  } else if (doc.querySelector('gpx')) {
    const pt = (e) => [+e.getAttribute('lon'), +e.getAttribute('lat')];
    for (const w of doc.querySelectorAll('wpt')) feats.push({ type: 'Feature', properties: { name: txt(w, 'name'), description: txt(w, 'desc') }, geometry: { type: 'Point', coordinates: pt(w) } });
    for (const r of doc.querySelectorAll('trk, rte')) {
      const pts = [...r.querySelectorAll('trkpt, rtept')].map(pt); if (pts.length < 2) continue;
      const closed = pts.length > 3 && Math.abs(pts[0][0] - pts[pts.length - 1][0]) + Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-5;
      feats.push({ type: 'Feature', properties: { name: txt(r, 'name') }, geometry: closed ? { type: 'Polygon', coordinates: [pts] } : { type: 'LineString', coordinates: pts } });
    }
  } else throw new Error('Nieznany format — obsługuję KML, GPX i GeoJSON');
  if (!feats.length) throw new Error('W pliku nie ma punktów, linii ani obszarów');
  return { type: 'FeatureCollection', features: feats };
}

/* ---------- zastosowanie do mapy ---------- */
/* opts.fast (20.12.2026): mała mapa na Pulpicie — zawsze najszybszy podkład rastrowy (serwer bazy: „Miasto” z dysku, internet: OSM), bez nakładek */
export function applyLayers(map, holder, opts = {}) {
  for (const l of holder.list || []) map.removeLayer(l);
  holder.list = [];
  const cfg = mapCfg();
  let base = simpleMaps ? (rescVec ? (document.documentElement.dataset.theme === 'dzien' ? BASES.bdotd : BASES.bdot) : BASES.osmm) : BASES[cfg.base] || BASES.osm; // ratownik: BDOT wektor (w dzień jasny) albo OSM z naszego serwera
  if (base.needsKey && !mapyKey()) base = BASES.osm;
  if (opts.fast) base = BASES[BASE_DEF] || BASES.osm;
  const bl = baseTileLayer(base);
  if (bl) { bl.addTo(map); holder.list.push(bl); }
  if (!opts.fast) document.documentElement.dataset.basemap = base.light || (base.kind !== 'maplibre' && !baseDark(base)) ? 'photo' : 'dark';
  for (const k of opts.fast ? [] : cfg.over || []) {
    if (k.startsWith('user:')) { const u = userLayers().find((x) => 'user:' + x.id === k); if (u) { const l = userLayer(u); l.addTo(map); holder.list.push(l); } continue; }
    const d = OVERLAYS[k]; if (!d) continue;
    if (k === 'relief' && base.kind === 'maplibre') continue;   // podkład wektorowy ma własne cieniowanie z kafelków wysokości
    if (d.only && base.kind === 'maplibre') continue;   // podkład BDOT już ma te warstwy (np. lasy)
    if (d.needsKey && !store.get(d.needsKey, '')) continue;
    if (d.cmd && simpleMaps) continue;
    const op = overlayOpacity(k), zi = 20 + holder.list.length; // kolejność na liście = kolejność rysowania (późniejsze wyżej)
    const l = d.kind === 'grid' ? gridLayer(map, d.step) : d.kind === 'radar' ? radarLayer() : d.kind === 'rpt' ? rptLayer() : d.kind === 'wmsauto' ? wmsAutoLayer({ ...d, opacity: op, zIndex: zi }) : d.kind === 'water' ? waterLayer(map) : d.kind === 'dem' ? demLayer(d) : makeTileLayer(d, { opacity: op, className: d.blend ? 'ovl ovlblend' : 'ovl', blend: d.blend, minZoom: d.minZoom || 0 });
    if (l) { if (l.setOpacity && overlayHasOpacity(k)) l.setOpacity(op); if (l.setZIndex) l.setZIndex(zi); l.addTo(map); holder.list.push(l); }
  }
}

/* ---------- pobieranie obszaru offline (tylko GUGiK) ---------- */
const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z); };
export function tilesFor(bounds, zmin, zmax) {
  const out = [];
  for (let z = zmin; z <= zmax; z++) {
    const x0 = lon2x(bounds.w, z), x1 = lon2x(bounds.e, z), y0 = lat2y(bounds.n, z), y1 = lat2y(bounds.s, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ x, y, z });
  }
  return out;
}
export const OFFLINE_KEYS = ['orto', 'topom', 'osmm', 'doly', 'relief', 'bdot'];
export async function downloadArea(center, radiusKm, keys, onProgress) {
  const k = 111.32, kx = k * Math.cos(center.lat * Math.PI / 180);
  const b = { n: center.lat + radiusKm / k, s: center.lat - radiusKm / k, w: center.lon - radiusKm / kx, e: center.lon + radiusKm / kx };
  const tiles = tilesFor(b, 12, 17);
  // ukryta mapa 1×1 px — warstwa liczy adresy kafelków tak samo jak na zwykłej mapie (te same klucze w pamięci)
  const div = document.createElement('div'); div.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px';
  document.body.appendChild(div);
  const fake = L.map(div, { zoomControl: false, attributionControl: false }).setView([center.lat, center.lon], 1);
  const jobs = [];
  const bin = [];   // kafelki binarne (mapa wektorowa BDOT10k i wysokość do cieniowania): z8–15
  for (const key of keys) {
    const def = BASES[key] || OVERLAYS[key]; if (!def || !(def.gugik || def.offline)) continue;
    if (def.kind === 'maplibre') {
      for (const t of tilesFor(b, 8, 15)) bin.push(`${MESAR_TILES}/bdot/${t.z}/${t.x}/${t.y}.pbf`);
      for (const t of tilesFor(b, 8, 13)) bin.push(GL_DEM().replace(/^mesar:/, 'https:').replace(/\{z\}/g, t.z).replace(/\{x\}/g, t.x).replace(/\{y\}/g, t.y));
      continue;
    }
    const lyr = makeTileLayer(def); lyr.addTo(fake);
    for (const t of tiles) { if (def.max && t.z > def.max) continue; const c = L.point(t.x, t.y); c.z = t.z; jobs.push(lyr.getTileUrl(c)); }
    fake.removeLayer(lyr);
  }
  fake.remove(); div.remove();
  const total = jobs.length + bin.length;
  let done = 0, ok = 0, fail = 0;
  const run = async () => {
    while (jobs.length) {
      const url = jobs.shift();
      if (!(await tileGet(keyOf(url)))) { try { await tilePut(keyOf(url), await fetchTile(url)); ok++; } catch { fail++; } } else ok++;
      done++; onProgress && onProgress(done, total, fail);
    }
    while (bin.length) {
      const url = bin.shift();
      try { await glTile(url); ok++; } catch { fail++; }   // z zapisem w pamięci; wysokość: NMT MeSAR, a poza nim Terrarium
      done++; onProgress && onProgress(done, total, fail);
    }
  };
  await Promise.all([run(), run(), run(), run()]);
  return { ok, fail, total };
}
export const estimateTiles = (radiusKm, keys) => tilesFor({ n: 50 + radiusKm / 111.32, s: 50 - radiusKm / 111.32, w: 19 - radiusKm / 71.6, e: 19 + radiusKm / 71.6 }, 12, 17).length * keys.length;
