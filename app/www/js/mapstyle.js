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
  A: { mw: '#ec7f4f', zb: '#fff3b8', name: 'Topo dzień', bg: '#f3f0e6', forest: '#c9dfb0', young: '#dbe9c4', scrub: '#d5e3bd', grass: '#ecf0d8', crop: '#efe9d2', built: '#e6dfd6', waste: '#e4ddcf',
       water: '#a9cfe8', waterLine: '#3d8fd0', wet: '#7fb3a6', bldg: '#8b8279', road: '#ffffff', roadMid: '#ffffff', roadMinor: '#fbfaf7', roadCase: '#9a958c', main: '#f6b04a', main2: '#fbe08a', dirt: '#9b6b3c',
       path: '#c8372d', rail: '#555555', label: '#2b2b2b', halo: '#ffffff', shade: 0.35, shadeCol: '#3b3324' },
  B: { mw: '#d8714a', zb: '#9c9a7c', name: 'Noc', bg: '#141719', forest: '#1d2e22', young: '#223527', scrub: '#22311f', grass: '#191d1b', crop: '#1b1d19', built: '#24262b', waste: '#22211f',
       water: '#16324a', waterLine: '#2b6596', wet: '#1f4a44', bldg: '#555b66', bldgLine: '#7d838e', road: '#8f959d', roadMid: '#666c74', roadMinor: '#4b5057', roadCase: '#0d0f10', main: '#e0a040', main2: '#d8c070', dirt: '#b58a55',
       path: '#ffd400', rail: '#8a8f96', label: '#e8eaed', halo: '#0d0f10', shade: 0.55, shadeCol: '#000000' },
  /* „Jak OSM” (podobne barwy do OpenStreetMap Carto): jasny i ciemny */
  OSML: { mw: '#e892a2', zb: '#f7fabf', name: 'Jak OSM', bg: '#f2efe9', forest: '#add19e', young: '#c2e0b4', scrub: '#c8d7ab', grass: '#cdebb0', crop: '#eef0d5', built: '#e0dfdf', waste: '#e5ddd2',
       water: '#aad3df', waterLine: '#6fa8dc', wet: '#9fc7b8', bldg: '#d9d0c9', bldgLine: '#c4b6ab', road: '#ffffff', roadMid: '#ffffff', roadMinor: '#ffffff', roadCase: '#c4c0b8', main: '#f9b29c', main2: '#fcd6a4', dirt: '#ac8327',
       path: '#fa8072', rail: '#707070', label: '#333333', halo: '#ffffff', shade: 0.3, shadeCol: '#4a4030' },
  OSMD: { mw: '#b5606f', zb: '#8d8f6e', name: 'Jak OSM (ciemna)', bg: '#1b1e21', forest: '#22352a', young: '#283d2f', scrub: '#26352a', grass: '#1f2a22', crop: '#21241f', built: '#26282c', waste: '#25231f',
       water: '#1b3a4b', waterLine: '#35698f', wet: '#1f4440', bldg: '#4a4e55', bldgLine: '#62666e', road: '#7b8088', roadMid: '#646970', roadMinor: '#4c5157', roadCase: '#0f1112', main: '#b97d63', main2: '#b59a6a', dirt: '#8e7040',
       path: '#c96a5e', rail: '#7d8288', label: '#e3e5e8', halo: '#0f1112', shade: 0.5, shadeCol: '#000000' },
  /* „Turystyczna”: szlaki i ścieżki na czerwono, lasy wyraźne */
  TUR: { mw: '#e8733a', zb: '#fff1b0', name: 'Turystyczna', bg: '#f6f4ea', forest: '#bfdca4', young: '#d4e9bf', scrub: '#cde0b5', grass: '#e9f1d6', crop: '#f1ecd8', built: '#e7e1d8', waste: '#e8e0d2',
       water: '#9ccbe6', waterLine: '#2f7fc4', wet: '#7cb8a4', bldg: '#8b8279', bldgLine: '#6f675f', road: '#fffdf6', roadMid: '#fffdf6', roadMinor: '#fffdf6', roadCase: '#8c867c', main: '#f2a33a', main2: '#f7d66b', dirt: '#8a5a2b',
       path: '#d11f1f', rail: '#4a4a4a', label: '#222222', halo: '#ffffff', shade: 0.45, shadeCol: '#2f2a1f' },
  TURD: { mw: '#c46a43', zb: '#97946f', name: 'Turystyczna (ciemna)', bg: '#16191b', forest: '#1f3324', young: '#253a29', scrub: '#233220', grass: '#1a201b', crop: '#1c1e1a', built: '#25272b', waste: '#232220',
       water: '#16324a', waterLine: '#2b6596', wet: '#1f4a44', bldg: '#4a4f58', bldgLine: '#6a7079', road: '#7f858d', roadMid: '#60666e', roadMinor: '#474c53', roadCase: '#0d0f10', main: '#c08a3e', main2: '#a8935a', dirt: '#9a7548',
       path: '#e0413a', rail: '#8a8f96', label: '#e8eaed', halo: '#0d0f10', shade: 0.6, shadeCol: '#000000' },
  C: { mw: '#e8001c', zb: '#fff08a', name: 'Teren kontrast', bg: '#ffffff', forest: '#d6ead0', young: '#e6f2df', scrub: '#e1eed8', grass: '#ffffff', crop: '#ffffff', built: '#efefef', waste: '#f1ede4',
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
export function bdotStyle(v = 'A', { tiles, dem, glyphs, hier = false, o = null } = {}) {
  const c = VARIANTS[v] || VARIANTS.A;
  const roadLike = ['==', ['geometry-type'], 'LineString'];
  const st = {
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
      /* wydzielenia leśne Lasów Państwowych z Banku Danych o Lasach (od 7.12.2026): młodniki (gęste, trudne do przeszukania),
       * granice wydzieleń i opis „oddział + wydzielenie” (np. 197d) — tak leśnicy, policja i LPR wskazują miejsce w lesie */
      { id: 'lasy-mlodnik', type: 'fill', source: 'bdot', 'source-layer': 'lasy', minzoom: 12, filter: ['all', ['==', ['get', 'typ'], 'D-STAN'], ['<=', ['coalesce', ['get', 'wiek'], 99], 20]], paint: { 'fill-color': c.young, 'fill-opacity': 0.55 } },
      { id: 'lasy-granice', type: 'line', source: 'bdot', 'source-layer': 'lasy', minzoom: 13, paint: { 'line-color': c.forestLine || c.label, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.15, 16, 0.45], 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 17, 1.2] } },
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
      { id: 'lasy-opis', type: 'symbol', source: 'bdot', 'source-layer': 'lasy', minzoom: 15, layout: { 'text-field': ['concat', ['coalesce', ['get', 'oddz'], ''], ['coalesce', ['get', 'wydz'], '']], 'text-font': ['Noto Sans Italic'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 18, 13], 'text-padding': 6 }, paint: { 'text-color': c.label, 'text-opacity': 0.75, 'text-halo-color': c.halo, 'text-halo-width': 1.2 } },
      { id: 'nazwy', type: 'symbol', source: 'bdot', 'source-layer': 'nazwy', layout: { 'text-field': ['get', 'nazwa'], 'text-font': ['Noto Sans Medium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 16] }, paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 2 } },
    ],
  };
  return o ? applyOpts(st, c, o) : hier ? hierRoads(st, c) : st;
}

/* ---------- propozycja 5.12.2026: hierarchia dróg i nazw (makieta, ?h=1) ----------
 * Kłopot: przy z12–13 wszystkie drogi gminne, wewnętrzne, chodniki („aleja lub pasaż”, 132 tys.) i jezdnie (JZ, druga linia
 * tej samej drogi) rysowały się jasno — „spaghetti” zasłaniało teren. Zasada: im mniejsza skala, tym mniej i ciemniej. */
/* klasa techniczna drogi (KLASADROGI): pełna nazwa albo kod A / S / GP / G / Z / L / D / I */
const KL = ['downcase', ['coalesce', ['get', 'klasa'], '']];
const KLASS = (names, codes) => ['any', ...names.map((n) => ['in', n, KL]), ['in', KL, ['literal', codes]]];
const R0 = KLASS(['autostr', 'ekspres', 'przyspiesz'], ['a', 's', 'gp']), R1 = KLASS(['główn'], ['g']), R2 = KLASS(['zbiorcz'], ['z']), R3 = KLASS(['lokaln'], ['l']);
const KAT = ['downcase', ['coalesce', ['get', 'kat'], '']];
const POW = ['any', R2, ['in', 'powiat', KAT]], GMI = ['any', R3, ['in', 'gmin', KAT]];
const RODZ = ['downcase', ['coalesce', ['get', 'rodzaj'], '']];
function hierRoads(st, c, o = DEFAULT_OPTS) {
  const k = o.lineW || 1, br = (o.roads ?? 45) / 100, mz = o.minorZoom || 14;
  const Wk = (a, b) => W(a * k, b * k), WRk = (lo, hi) => WR(lo.map((x) => x * k), hi.map((x) => x * k));
  const op = (lo) => +(lo + (1 - lo) * br).toFixed(2);   // jasność dróg: suwak 0–100 → krycie linii
  const minor = c.roadMinor || '#5d636c', mid = c.roadMid || '#878d96';
  const DRx = ['all', ['==', ['get', 'k'], 'DR'], ['!', DIRT]];
  const L = (id, minzoom, filter, color, w, extra = {}) => ({ id, type: 'line', source: 'bdot', 'source-layer': 'komunikacja', minzoom, filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': w, ...extra } });
  const ROADS = [
    o.lesne !== false && L('h-gruntowe', mz - 1, ['all', ['in', ['get', 'k'], ['literal', ['DR', 'JZ']]], DIRT], c.dirt, Wk(0.6, 2.2), { 'line-dasharray': [4, 2], 'line-opacity': op(0.45) }),
    o.chodniki && L('h-chodniki', Math.max(mz, 15), ['all', ['==', ['get', 'k'], 'RP'], ['in', 'alej', RODZ]], mid, Wk(0.3, 1), { 'line-opacity': op(0.3) }),
    o.sciezki !== false && L('h-sciezki', mz, ['all', ['==', ['get', 'k'], 'RP'], ['in', 'ścieżk', RODZ]], c.path, Wk(0.5, 1.6), { 'line-dasharray': [2, 1.5], 'line-opacity': op(0.55) }),
    o.sciezki !== false && L('h-rowery', mz + 1, ['all', ['==', ['get', 'k'], 'RP'], ['in', 'rower', RODZ]], mid, Wk(0.4, 1.2), { 'line-dasharray': [1, 2], 'line-opacity': op(0.35) }),
    L('h-obrys', 15, DRx, c.roadCase, WRk([2.6, 2.2, 1.4], [12, 10, 6]), { 'line-opacity': op(0.4) }),
    L('h-wewn', mz, ['all', DRx, ['!', ['any', R0, R1, POW, GMI, MAIN, MAIN2]]], minor, Wk(0.4, 2), { 'line-opacity': op(0.35) }),
    L('h-lokalne', mz - 1.5, ['all', DRx, GMI, ['!', ['any', R0, R1, POW, MAIN, MAIN2]]], mid, Wk(0.5, 3), { 'line-opacity': op(0.4) }),
    L('h-zbiorcze', 10.5, ['all', DRx, POW, ['!', ['any', R0, R1, MAIN, MAIN2]]], c.road, Wk(0.6, 4), { 'line-opacity': ['interpolate', ['linear'], ['zoom'], 10.5, op(0.3), 13, op(0.5)] }),
    L('h-glowne', 0, ['all', DRx, ['any', R1, MAIN2], ['!', ['any', R0, MAIN]]], c.main2, Wk(0.9, 6), { 'line-opacity': op(0.6) }),
    L('h-krajowe', 0, ['all', DRx, ['any', R0, MAIN]], c.main, Wk(1.2, 7.5), { 'line-opacity': op(0.7) }),
  ].filter(Boolean);
  if (o.drogi2 !== false) ROADS.splice(ROADS.findIndex((l) => l.id === 'h-obrys'), 99, ...roads2(c, o, br, mz));
  const LABELS = o.drogi2 !== false && o.nazwyUlic !== false ? roadLabels(c, o, br) : [];
  const drop = new Set(['sciezki', 'drogi-gruntowe', 'drogi-obrys', 'drogi', ...(o.drogi2 !== false ? ['mosty'] : []), ...(o.mniejNazw === false ? [] : ['nazwy'])]);
  const out = [];
  for (const l of st.layers) {
    if (l.id === 'drogi') out.push(...ROADS);
    if (l.id === 'nazwy' && o.mniejNazw !== false) {
      const N = (id, minzoom, f, size) => ({ id, type: 'symbol', source: 'bdot', 'source-layer': 'nazwy', minzoom, filter: f, layout: { 'text-field': ['get', 'nazwa'], 'text-font': ['Noto Sans Medium'], 'text-size': size, 'text-padding': 6 }, paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 2 } });
      out.push(N('h-nazwy-czesci', 13.5, ['!', ['any', ['in', 'miasto', RODZ], ['==', RODZ, 'wieś']]], ['interpolate', ['linear'], ['zoom'], 13.5, 11, 16, 13]),
        N('h-nazwy-wsie', 11, ['==', RODZ, 'wieś'], ['interpolate', ['linear'], ['zoom'], 11, 11, 15, 15]),
        N('h-nazwy-miasta', 0, ['all', ['in', 'miasto', RODZ], ['!', ['in', 'część', RODZ]]], ['interpolate', ['linear'], ['zoom'], 9, 13, 14, 18]));
    }
    if (!drop.has(l.id)) out.push(l);
  }
  return { ...st, layers: [...out, ...LABELS] };
}
/* Drogi „jak OSM” (5.12.2026): obwódka + wypełnienie, szerokość w metrach od z14 (na zbliżeniu droga ma prawdziwą szerokość),
 * od z15 rysowane są jezdnie (JZ) zamiast osi (DR) — widać obie jezdnie drogi ekspresowej i łącznice węzłów.
 * Klasa z pola klasa (klasaDrogi BDOT10k); kategoria (kat) tylko jako zapas. Jasność dróg miesza kolor z tłem (nie samo krycie). */
const RCLS = [   // [klucz, filtr, minzoom (względem mz dla drobnych), px na z10, metry jezdni, klucz koloru]
  ['wewn', null, 0, 0.4, 3.5, 'roadMinor'],
  ['doj', KLASS(['dojazd'], ['d']), -1, 0.5, 4.5, 'roadMid'],
  ['lok', ['any', R3, ['in', 'gmin', KAT]], -1.5, 0.6, 5.5, 'road'],
  ['zb', ['any', R2, ['in', 'powiat', KAT]], null, 0.8, 6.5, 'zb'],
  ['gl', ['all', R1, ['!', KLASS(['przyspiesz', 'przyśpiesz'], ['gp'])]], null, 1.1, 7, 'main2'],
  ['gp', KLASS(['przyspiesz', 'przyśpiesz'], ['gp']), null, 1.4, 7.5, 'main'],
  ['mw', KLASS(['autostr', 'ekspres'], ['a', 's']), null, 1.7, 9, 'mw'],
];
function roads2(c, o, br, mz) {
  const k = o.lineW || 1, MPP = 100926;   // m/px na z0 dla ~50°N
  const isE = (x) => Array.isArray(x), mul = (x, f) => (isE(x) ? ['*', x, f] : x * f), add2 = (a, b) => (isE(a) || isE(b) ? ['+', a, b] : a + b), mx = (a, b) => (isE(b) ? ['max', a, b] : Math.max(a, b));
  /* szerokość: px na małych przybliżeniach, od z14 metry (m — liczba albo wyrażenie z pola szer) */
  const wid = (px10, m, ad = 0) => ['interpolate', ['exponential', 2], ['zoom'], 8, add2(px10 * 0.45 * k, mul(ad, 0.5)), 10, add2(px10 * k, mul(ad, 0.6)), 12, add2(mul(mx(px10 * 1.6, mul(m, 4096 / MPP)), k), mul(ad, 0.8)),
    14, add2(mul(mx(px10 * 2.4, mul(m, 16384 / MPP)), k), ad), 16, add2(mul(m, 65536 / MPP * k), mul(ad, 1.2)), 18, add2(mul(m, 262144 / MPP * k), mul(ad, 1.6)), 20, add2(mul(m, 1048576 / MPP * k), mul(ad, 2))];
  const fill = (key) => mix(c.bg, c[key] || c.road, 0.3 + 0.7 * br);
  const higher = (i) => RCLS.slice(i + 1).map((x) => x[1]);
  const filt = (i, g) => { const f = RCLS[i][1], hi = higher(i); return ['all', g, ['!', DIRT], ...(f ? [f] : []), ...(hi.length ? [['!', ['any', ...hi]]] : [])]; };
  const POL = ['downcase', ['coalesce', ['get', 'pol'], '']], BRIDGE = ['any', ['in', 'most', POL], ['in', 'estakad', POL], ['in', 'wiadukt', POL]], TUN = ['in', 'tunel', POL];
  const SZ = (m) => ['case', ['has', 'szer'], ['max', 2.5, ['min', 20, ['to-number', ['get', 'szer'], m]]], m];   // szerokość jezdni z BDOT (pole szer), inaczej typowa dla klasy
  const geoms = [['o', ['==', ['get', 'k'], 'DR'], 0, 15], ['j', ['==', ['get', 'k'], 'JZ'], 15, 24]];
  const minz = (i) => { const m = RCLS[i][2]; return m == null ? (RCLS[i][0] === 'zb' ? 10.5 : RCLS[i][0] === 'gl' ? 8 : 0) : mz + m; };
  const lay = (id, i, g, paint) => ({ id, type: 'line', source: 'bdot', 'source-layer': 'komunikacja', minzoom: Math.max(minz(i), g[2]), maxzoom: g[3], filter: filt(i, g[1]), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
  const bridgeCol = mix(c.label, c.roadCase, 0.25), out = [];
  for (const g of geoms) for (let i = 0; i < RCLS.length; i++) {
    const [key, , , px, m0] = RCLS[i], m = g[0] === 'j' ? SZ(m0) : m0;
    out.push(lay(`r2-${g[0]}-${key}-case`, i, g, { 'line-color': g[0] === 'j' ? ['case', BRIDGE, bridgeCol, c.roadCase] : c.roadCase, 'line-width': wid(px, m, g[0] === 'j' ? ['case', BRIDGE, 5, 2] : 2), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.9] }));
  }
  out.push({ id: 'r2-mosty', type: 'line', source: 'bdot', 'source-layer': 'obiekty', minzoom: 13, maxzoom: 15, filter: ['==', ['get', 'k'], 'IN'], layout: { 'line-cap': 'butt' }, paint: { 'line-color': mix(c.roadCase, c.label, 0.3), 'line-opacity': 0.6, 'line-width': wid(1.7, 11, 5) } });   // z13–15: obiekt mostu z BDOT; od z15 most z położenia jezdni
  for (const g of geoms) for (let i = 0; i < RCLS.length; i++) {
    const [key, , , px, m0, ck] = RCLS[i], m = g[0] === 'j' ? SZ(m0) : m0;
    out.push(lay(`r2-${g[0]}-${key}`, i, g, { 'line-color': fill(ck), 'line-width': wid(px, m), ...(g[0] === 'j' ? { 'line-opacity': ['case', TUN, 0.45, 1] } : {}) }));
  }
  return out;
}
/* nazwy ulic (TERYT ULIC z jezdni i ciągów pieszych) i numery dróg (S52, 1, 942) — tylko w kafelkach z polami ul / nr (bdot.py od 5.12.2026) */
function roadLabels(c, o, br) {
  const fill = (key) => mix(c.bg, c[key] || c.road, 0.3 + 0.7 * br), KL2 = ['downcase', ['coalesce', ['get', 'klasa'], '']];
  const shield = ['case', ['any', ['in', 'autostr', KL2], ['in', 'ekspres', KL2]], fill('mw'), ['any', ['in', 'przyspiesz', KL2], ['in', 'przyśpiesz', KL2]], fill('main'), fill('main2')];
  const dark = /^#[0-3]/.test(c.bg);
  return [
    { id: 'r2-ulice', type: 'symbol', source: 'bdot', 'source-layer': 'komunikacja', minzoom: 15, filter: ['all', ['has', 'ul'], ['in', ['get', 'k'], ['literal', ['JZ', 'RP']]]],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'ul'], 'text-font': ['Noto Sans Medium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 15, 11, 18, 14], 'symbol-spacing': 300, 'text-max-angle': 30, 'text-padding': 2, 'text-letter-spacing': 0.02 },
      paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } },
    { id: 'r2-numery', type: 'symbol', source: 'bdot', 'source-layer': 'komunikacja', minzoom: 10, filter: ['all', ['has', 'nr'], ['==', ['get', 'k'], 'DR'], ['any', ['in', 'autostr', KL2], ['in', 'ekspres', KL2], ['in', 'główn', KL2]]],
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 450, 'text-field': ['get', 'nr'], 'text-font': ['Noto Sans Medium'], 'text-size': 11, 'text-rotation-alignment': 'viewport', 'text-padding': 6 },
      paint: { 'text-color': dark ? '#ffffff' : '#1a1a1a', 'text-halo-color': shield, 'text-halo-width': 3.2 } },
  ];
}
/** pozycje legendy dla stylu (te same kolory co na mapie): [nazwa, rodzaj 'line'|'fill'|'dash'|'dot', kolor, kolor obwódki] */
export function legendItems(v, o = DEFAULT_OPTS) {
  const c = VARIANTS[v] || VARIANTS.A, br = (o.roads ?? 45) / 100, f = Math.max(0, Math.min(1, (o.forest ?? 60) / 100)), rc = (key) => mix(c.bg, c[key] || c.road, 0.3 + 0.7 * br);
  return [
    ['Drogi', null], ['Autostrada, ekspresowa', 'line', rc('mw'), c.roadCase], ['Główna ruchu przyśpieszonego', 'line', rc('main'), c.roadCase], ['Główna', 'line', rc('main2'), c.roadCase],
    ['Zbiorcza (powiatowa)', 'line', rc('zb'), c.roadCase], ['Lokalna (gminna)', 'line', rc('road'), c.roadCase], ['Dojazdowa', 'line', rc('roadMid'), c.roadCase], ['Wewnętrzna', 'line', rc('roadMinor'), c.roadCase],
    ...(o.lesne !== false ? [['Gruntowa, leśna, polna', 'dash', c.dirt]] : []), ...(o.sciezki !== false ? [['Ścieżka', 'dash', c.path]] : []), ['Most, wiadukt', 'line', mix(c.roadCase, c.label, 0.3)], ['Kolej', 'line', c.rail],
    ['Teren', null], ['Las', 'fill', mix(c.bg, c.forest, f)], ['Młodnik, zagajnik', 'fill', mix(c.bg, c.young, f)], ['Zarośla', 'fill', c.scrub], ['Łąka, trawa', 'fill', c.grass], ['Uprawy', 'fill', c.crop],
    ['Zabudowa, teren pod drogami', 'fill', c.built], ...(o.budynki !== false ? [['Budynek', 'fill', o.bldg || c.bldg, o.bldg ? mix(o.bldg, '#000000', 0.25) : c.bldgLine]] : []),
    ['Woda', null], ['Woda stojąca, rzeka', 'fill', c.water], ['Strumień, rów', 'line', c.waterLine], ...(o.bagna !== false ? [['Bagno, teren podmokły', 'fill', c.wet]] : []),
    ...(o.wydzielenia !== false ? [['Lasy Państwowe (BDL)', null], ['Młodnik do 20 lat', 'fill', c.young], ['Granica wydzielenia, opis 197d', 'line', c.forestLine || c.label]] : []),
    ...(o.punkty !== false ? [['Obiekty', null], ['Kapliczka, krzyż, bunkier, wieża', 'dot', c.label]] : []),
  ];
}
/** wzór szrafury bagna (MapLibre: map.addImage) */
export function marshPattern(v = 'A') {
  const c = VARIANTS[v] || VARIANTS.A, n = 16, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'); x.strokeStyle = c.wet; x.lineWidth = 1.5;
  for (const y of [4, 12]) { x.beginPath(); x.moveTo(2, y); x.lineTo(n - 2, y); x.stroke(); x.beginPath(); x.moveTo(n / 2, y); x.lineTo(n / 2, y - 3); x.stroke(); }
  return x.getImageData(0, 0, n, n);
}

/* ---------- gotowe style i ustawienia użytkownika (od 5.12.2026, makieta 4) ----------
 * Styl = paleta (preset, osobna dla dnia i nocy) + suwaki i warstwy. Wszystko w stylu MapLibre — bez przebudowy kafelków.
 * Ustawienia zapamiętane osobno dla motywu dziennego i nocnego (localStorage mesar.bdotSt = { noc: {...}, dzien: {...} }). */
export const PRESETS = {
  mesar: { name: 'MeSAR', dark: 'B', light: 'A' },
  osm: { name: 'Jak OSM', dark: 'OSMD', light: 'OSML' },
  tur: { name: 'Turystyczna', dark: 'TURD', light: 'TUR' },
  kontrast: { name: 'Kontrast / druk', dark: 'C', light: 'C' },
};
export const DEFAULT_OPTS = { preset: 'mesar', roads: 45, minorZoom: 14, lineW: 1, shade: 0, forest: 75, sciezki: true, chodniki: false, lesne: true, budynki: true, bud3d: true, bagna: true, punkty: true, wydzielenia: true, mniejNazw: true, nazwyUlic: true, bldg: '', bldg3d: '', bld3dOp: 0, pitch3d: 60 };   // bld3dOp: przezroczystość budynków 3D w %, pitch3d: maks. nachylenie kamery 3D
/* kolory budynków do wyboru (2D i 3D osobno); '' = kolor stylu */
export const BLDG_COLORS = [['', 'Styl'], ['#9aa0a6', 'Szary'], ['#5b6068', 'Grafit'], ['#d9c9b0', 'Beż'], ['#c8735a', 'Cegła'], ['#e9e6df', 'Biały'], ['#7d6aa8', 'Fiolet'], ['#3d7fbf', 'Niebieski']];
export const BLDG3D_DEFAULT = '#b9b2a8';
const ST_KEY = 'mesar.bdotSt';
const themeNow = () => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dzien' ? 'dzien' : 'noc');
/* 19.12.2026: cieniowanie terenu na mapie wektorowej domyślnie wyłączone (przycinało mapę) — zapisane stare domyślne 55% też na 0;
 * kto chce, włączy suwakiem „Cieniowanie terenu” w stylu mapy */
try {
  if (typeof localStorage !== 'undefined' && !localStorage.getItem(ST_KEY + '.shade0')) {
    const all = JSON.parse(localStorage.getItem(ST_KEY) || '{}') || {};
    for (const t of Object.keys(all)) if (all[t] && all[t].shade === 55) all[t].shade = 0;
    localStorage.setItem(ST_KEY, JSON.stringify(all)); localStorage.setItem(ST_KEY + '.shade0', '1');
  }
} catch { /* brak pamięci */ }
export function styleOpts(t = themeNow()) {
  let all = {}; try { all = JSON.parse(localStorage.getItem(ST_KEY) || '{}') || {}; } catch { /* brak */ }
  return { ...DEFAULT_OPTS, roads: t === 'dzien' ? 85 : 50, ...(all[t] || {}) };   // jasność dróg: w dzień pełne kolory, w nocy przygaszone
}
export function setStyleOpts(patch, t = themeNow()) {
  let all = {}; try { all = JSON.parse(localStorage.getItem(ST_KEY) || '{}') || {}; } catch { /* brak */ }
  all[t] = patch == null ? {} : { ...styleOpts(t), ...patch };
  localStorage.setItem(ST_KEY, JSON.stringify(all));
  return styleOpts(t);
}
/** wariant palety dla podkładu i motywu: bdotd (jasny) zawsze jasny, inaczej wg motywu */
export function variantFor(def = {}, t = themeNow(), o = styleOpts(t)) {
  const p = PRESETS[o.preset] || PRESETS.mesar;
  return def.light || t === 'dzien' ? p.light : p.dark;
}
/** styl podkładu BDOT wg motywu i ustawień użytkownika (maps.js glBase, glmap.js) */
export function bdotStyleFor(def, urls, t = themeNow()) {
  const o = styleOpts(t), v = variantFor(def, t, o);
  /* 19.12.2026: OSM wektorowa (Protomaps) — styl Protomaps, jasny w dzień, ciemny w nocy; plik polska.pmtiles z serwera bazy (zapytania Range) */
  if (def.osmv && typeof window !== 'undefined' && window.basemaps) {
    const fl = t === 'dzien' ? 'light' : 'dark', B = window.basemaps;
    const src = (urls.tiles || '').replace(/\/bdot\/.*$/, '/osmv/polska.pmtiles').replace(/^mesar:/, location.protocol);
    const style = { version: 8, glyphs: urls.glyphs, sprite: `https://protomaps.github.io/basemaps-assets/sprites/v4/${fl}`,
      sources: { protomaps: { type: 'vector', url: 'pmtiles://' + src, attribution: '© OpenStreetMap, Protomaps' } },
      layers: B.layers('protomaps', B.namedFlavor(fl), { lang: 'pl' }) };
    return { style, v: 'osmv', o };
  }
  /* 19.12.2026: nakładka „Cieniowanie terenu” na mapie wektorowej = jej własne cieniowanie z kafelków wysokości (działa bez internetu);
   * siła = przezroczystość nakładki (100% = pełne), suwak w stylu mapy nadal działa, wygrywa większa wartość */
  if (!def.only) { try { const c = JSON.parse(localStorage.getItem('mesar.mapcfg') || 'null'); if (c && (c.over || []).includes('relief')) o.shade = Math.max(o.shade || 0, Math.round(((c.op && c.op.relief) ?? 0.45) * 100)); } catch { /* brak */ } }
  let style = bdotStyle(v, { ...urls, o });
  if (def.only) {   // nakładka z jednej grupy warstw (np. „lasy” nad zdjęciem Esri, 8.12.2026): bez tła, rzeźby i reszty mapy
    const layers = style.layers.filter((l) => l.id.startsWith(def.only + '-')), used = new Set(layers.map((l) => l.source));
    style = { ...style, layers, sources: Object.fromEntries(Object.entries(style.sources).filter(([k]) => used.has(k))) };
    delete style.terrain; delete style.sky;
  }
  return { style, v, o };
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, f) => '#' + hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * f).toString(16).padStart(2, '0')).join('');
function applyOpts(st, c, o) {
  const f = Math.max(0, Math.min(1, (o.forest ?? 60) / 100));
  const st2 = hierRoads(st, c, o);
  const off = new Set([...(!(o.shade > 0) ? ['cieniowanie'] : []), ...(o.budynki === false ? ['budynki', 'budynki-obrys'] : []), ...(o.bagna === false ? ['bagna'] : []), ...(o.punkty === false ? ['punkty', 'punkty-opis'] : []), ...(o.wydzielenia === false ? ['lasy-mlodnik', 'lasy-granice', 'lasy-opis'] : [])]);
  st2.layers = st2.layers.filter((l) => !off.has(l.id)).map((l) => {
    if (o.bldg && l.id === 'budynki') return { ...l, paint: { ...l.paint, 'fill-color': o.bldg } };
    if (o.bldg && l.id === 'budynki-obrys') return { ...l, paint: { ...l.paint, 'line-color': mix(o.bldg, '#000000', 0.25) } };
    if (l.id === 'las') return { ...l, paint: { ...l.paint, 'fill-color': ['case', YOUNG, mix(c.bg, c.young, f), mix(c.bg, c.forest, f)] } };
    if (l.id === 'cieniowanie') return { ...l, paint: { ...l.paint, 'hillshade-exaggeration': +(((o.shade ?? 0) / 100) * 0.9).toFixed(2) } };
    return l;
  });
  return st2;
}
