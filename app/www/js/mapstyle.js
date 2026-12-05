/* MeSAR — styl mapy wektorowej (MapLibre) z BDOT10k z serwera MeSAR + cieniowanie z kafelków wysokości.
 * Warianty do wyboru (makieta 4.12.2026): A „Topo dzień”, B „Noc”, C „Teren kontrast”.
 * Kafelki BDOT10k (tools/tiles/bdot.py): warstwy pokrycie / budynki / komunikacja / wody / nazwy, pole k = kod klasy BDOT10k
 *   pokrycie: LZ las · RK krzewy · TR roślinność trawiasta · UT uprawy trwałe · PL plac · KM komunikacja · GN grunt nieużytkowy ·
 *             SO składowisko · WZ wyrobisko · ZB zabudowa · NZ teren techniczny · WP woda · MK mokradło (bagno, teren podmokły)
 *   komunikacja: DR droga · JZ jezdnia · RP ciąg pieszy/rowerowy (ścieżka, alejka, droga dla rowerów) · TR tor kolejowy
 * Atrybuty dróg (Vademecum BDOT10k): kat = kategoriaZarzadzania (krajowa…wewnętrzna), klasa = klasaDrogi, naw = materialNawierzchni.
 *   wody: RS rzeka/strumień · KN kanał · RM rów
 * Pola: rodzaj, kat (kategoria), klasa, naw (nawierzchnia), nazwa, kond, fun. */

export const VARIANTS = {
  A: { name: 'Topo dzień', bg: '#f3f0e6', forest: '#c9dfb0', young: '#dbe9c4', scrub: '#d5e3bd', grass: '#ecf0d8', crop: '#efe9d2', built: '#e6dfd6', waste: '#e4ddcf',
       water: '#a9cfe8', waterLine: '#3d8fd0', wet: '#7fb3a6', bldg: '#8b8279', road: '#ffffff', roadCase: '#9a958c', main: '#f6b04a', main2: '#fbe08a', dirt: '#9b6b3c',
       path: '#c8372d', rail: '#555555', label: '#2b2b2b', halo: '#ffffff', shade: 0.35, shadeCol: '#3b3324' },
  B: { name: 'Noc', bg: '#141719', forest: '#1d2e22', young: '#223527', scrub: '#22311f', grass: '#191d1b', crop: '#1b1d19', built: '#24262b', waste: '#22211f',
       water: '#16324a', waterLine: '#3b8fd1', wet: '#1f4a44', bldg: '#555b66', bldgLine: '#7d838e', road: '#c9ccd1', roadCase: '#0d0f10', main: '#e0a040', main2: '#d8c070', dirt: '#b58a55',
       path: '#ffd400', rail: '#8a8f96', label: '#e8eaed', halo: '#0d0f10', shade: 0.55, shadeCol: '#000000' },
  C: { name: 'Teren kontrast', bg: '#ffffff', forest: '#d6ead0', young: '#e6f2df', scrub: '#e1eed8', grass: '#ffffff', crop: '#ffffff', built: '#efefef', waste: '#f1ede4',
       water: '#9fd3ff', waterLine: '#0072ce', wet: '#5fb8a6', bldg: '#555555', road: '#ffffff', roadCase: '#333333', main: '#ff8a00', main2: '#ffd34d', dirt: '#7a4a1e',
       path: '#e00000', rail: '#222222', label: '#111111', halo: '#ffffff', shade: 0.6, shadeCol: '#1a1a1a' },
};
const WET = ['==', ['get', 'k'], 'MK'];   // OT_OIMK_A mokradło: bagno, teren podmokły
const YOUNG = ['any', ['in', 'zagajnik', ['downcase', ['coalesce', ['get', 'rodzaj'], '']]], ['in', 'młodnik', ['downcase', ['coalesce', ['get', 'rodzaj'], '']]]];
const DIRT = ['any', ['in', 'grunt', ['downcase', ['coalesce', ['get', 'naw'], ''], ]], ['in', 'grunt', ['downcase', ['coalesce', ['get', 'kat'], '']]], ['in', 'leśn', ['downcase', ['coalesce', ['get', 'kat'], '']]], ['in', 'poln', ['downcase', ['coalesce', ['get', 'kat'], '']]]];
const MAIN = ['any', ['in', 'krajow', ['downcase', ['coalesce', ['get', 'kat'], '']]], ['in', 'ekspres', ['downcase', ['coalesce', ['get', 'klasa'], '']]], ['in', 'autostr', ['downcase', ['coalesce', ['get', 'klasa'], '']]]];
const MAIN2 = ['any', ['in', 'wojew', ['downcase', ['coalesce', ['get', 'kat'], '']]], ['in', 'główn', ['downcase', ['coalesce', ['get', 'klasa'], '']]]];
const W = (a, b) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, a, 16, b];
/* szerokość zależna od klasy drogi: [główna, wojewódzka, inna] na z10 i z16 */
const WR = (lo, hi) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, ['case', MAIN, lo[0], MAIN2, lo[1], lo[2]], 16, ['case', MAIN, hi[0], MAIN2, hi[1], hi[2]]];

/** styl MapLibre; tiles = adres kafelków BDOT10k, dem = adres kafelków wysokości Terrarium */
export function bdotStyle(v = 'A', { tiles, dem, glyphs } = {}) {
  const c = VARIANTS[v] || VARIANTS.A;
  const roadLike = ['==', ['geometry-type'], 'LineString'];
  return {
    version: 8, name: 'MeSAR BDOT10k ' + c.name,
    glyphs: glyphs || 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',   // w aplikacji: vendor/glyphs (Noto Sans, offline)
    sources: {
      bdot: { type: 'vector', tiles: [tiles], minzoom: 8, maxzoom: 15, attribution: 'BDOT10k © GUGiK' },
      dem: { type: 'raster-dem', tiles: [dem], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: 'wysokość: NMT GUGiK / Mapzen Terrarium' },
    },
    layers: [
      { id: 'tlo', type: 'background', paint: { 'background-color': c.bg } },
      { id: 'uprawy', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: ['in', ['get', 'k'], ['literal', ['UT', 'TR']]], paint: { 'fill-color': ['match', ['get', 'k'], 'UT', c.crop, c.grass] } },
      { id: 'zabudowa', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: ['in', ['get', 'k'], ['literal', ['ZB', 'PL', 'KM', 'NZ']]], paint: { 'fill-color': c.built } },
      { id: 'nieuzytki', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: ['in', ['get', 'k'], ['literal', ['GN', 'SO', 'WZ']]], paint: { 'fill-color': c.waste } },
      { id: 'krzewy', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: ['==', ['get', 'k'], 'RK'], paint: { 'fill-color': c.scrub } },
      { id: 'las', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: ['==', ['get', 'k'], 'LZ'], paint: { 'fill-color': ['case', YOUNG, c.young, c.forest] } },
      { id: 'bagna', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: WET, paint: { 'fill-pattern': 'bagno-' + v } },
      { id: 'cieniowanie', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': c.shade, 'hillshade-shadow-color': c.shadeCol, 'hillshade-highlight-color': 'rgba(255,255,255,0.25)', 'hillshade-accent-color': c.shadeCol } },
      { id: 'woda', type: 'fill', source: 'bdot', 'source-layer': 'pokrycie', filter: ['==', ['get', 'k'], 'WP'], paint: { 'fill-color': c.water } },
      { id: 'rowy', type: 'line', source: 'bdot', 'source-layer': 'wody', minzoom: 12, filter: ['==', ['get', 'k'], 'RM'], paint: { 'line-color': c.waterLine, 'line-width': W(0.4, 1.4), 'line-dasharray': [3, 2] } },
      { id: 'cieki', type: 'line', source: 'bdot', 'source-layer': 'wody', filter: ['!=', ['get', 'k'], 'RM'], paint: { 'line-color': c.waterLine, 'line-width': W(0.8, 3) } },
      { id: 'budynki', type: 'fill', source: 'bdot', 'source-layer': 'budynki', minzoom: 14, paint: { 'fill-color': c.bldg } },
      /* obrys budynku (od 5.12.2026): w nocnym wariancie sam kolor ginął na tle zabudowy */
      { id: 'budynki-obrys', type: 'line', source: 'bdot', 'source-layer': 'budynki', minzoom: 15, paint: { 'line-color': c.bldgLine || c.bldg, 'line-width': 0.6 } },
      { id: 'tory', type: 'line', source: 'bdot', 'source-layer': 'komunikacja', filter: ['==', ['get', 'k'], 'TR'], paint: { 'line-color': c.rail, 'line-width': W(1, 2.5), 'line-dasharray': [4, 2] } },
      { id: 'sciezki', type: 'line', source: 'bdot', 'source-layer': 'komunikacja', minzoom: 12, filter: ['==', ['get', 'k'], 'RP'], paint: { 'line-color': c.path, 'line-width': W(0.8, 2.4), 'line-dasharray': [2, 1.5] } },
      { id: 'drogi-gruntowe', type: 'line', source: 'bdot', 'source-layer': 'komunikacja', minzoom: 11, filter: ['all', ['in', ['get', 'k'], ['literal', ['DR', 'JZ']]], DIRT], paint: { 'line-color': c.dirt, 'line-width': W(0.8, 3), 'line-dasharray': [5, 2] } },
      { id: 'drogi-obrys', type: 'line', source: 'bdot', 'source-layer': 'komunikacja', filter: ['all', ['in', ['get', 'k'], ['literal', ['DR', 'JZ']]], ['!', DIRT]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.roadCase, 'line-width': WR([2.6, 2.2, 1.4], [12, 10, 7]) } },
      { id: 'drogi', type: 'line', source: 'bdot', 'source-layer': 'komunikacja', filter: ['all', ['in', ['get', 'k'], ['literal', ['DR', 'JZ']]], ['!', DIRT]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['case', MAIN, c.main, MAIN2, c.main2, c.road], 'line-width': WR([1.6, 1.3, 0.7], [9, 7.5, 5]) } },
      /* obiekty orientacyjne (od 5.12.2026): ogrodzenia trwałe i wały (bariera dla tyraliery), mosty / kładki / przepusty (przejścia przez cieki), ambony i inne punkty */
      { id: 'ogrodzenia', type: 'line', source: 'bdot', 'source-layer': 'obiekty', minzoom: 14, filter: ['==', ['get', 'k'], 'OR'], paint: { 'line-color': c.label, 'line-opacity': 0.6, 'line-width': W(0.6, 1.6), 'line-dasharray': [1, 1.5] } },
      { id: 'mosty', type: 'line', source: 'bdot', 'source-layer': 'obiekty', minzoom: 13, filter: ['==', ['get', 'k'], 'IN'], layout: { 'line-cap': 'butt' }, paint: { 'line-color': c.label, 'line-opacity': 0.85, 'line-width': W(2, 5) } },
      { id: 'punkty', type: 'circle', source: 'bdot', 'source-layer': 'punkty', minzoom: 14, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 2.5, 17, 5], 'circle-color': ['case', ['in', 'ambon', ['downcase', ['coalesce', ['get', 'rodzaj'], '']]], c.dirt, c.label], 'circle-stroke-color': c.halo, 'circle-stroke-width': 1 } },
      { id: 'punkty-opis', type: 'symbol', source: 'bdot', 'source-layer': 'punkty', minzoom: 15, filter: ['has', 'rodzaj'], layout: { 'text-field': ['get', 'rodzaj'], 'text-font': ['Noto Sans Italic'], 'text-size': 10, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-max-width': 8 }, paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'nazwy-ciekow', type: 'symbol', source: 'bdot', 'source-layer': 'wody', minzoom: 13, filter: ['has', 'nazwa'], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'nazwa'], 'text-font': ['Noto Sans Italic'], 'text-size': 12 }, paint: { 'text-color': c.waterLine, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'nazwy', type: 'symbol', source: 'bdot', 'source-layer': 'nazwy', layout: { 'text-field': ['get', 'nazwa'], 'text-font': ['Noto Sans Medium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 16] }, paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 2 } },
    ],
  };
}
/** wzór szrafury bagna (MapLibre: map.addImage) */
export function marshPattern(v = 'A') {
  const c = VARIANTS[v] || VARIANTS.A, n = 16, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'); x.strokeStyle = c.wet; x.lineWidth = 1.5;
  for (const y of [4, 12]) { x.beginPath(); x.moveTo(2, y); x.lineTo(n - 2, y); x.stroke(); x.beginPath(); x.moveTo(n / 2, y); x.lineTo(n / 2, y - 3); x.stroke(); }
  return x.getImageData(0, 0, n, n);
}
