/* MeSAR — „Nowa mapa (test)”: mapa MapLibre GL (obrót, pochylenie, wektor) z interfejsem mapy Leaflet.
 *
 * Aplikacja dalej tworzy zwykłe warstwy Leaflet (L.polygon, L.circleMarker, L.marker z L.divIcon, L.layerGroup, L.geoJSON,
 * L.imageOverlay, L.popup, bindTooltip) i dodaje je do mapy przez addTo / addLayer. Ten moduł czyta z nich geometrię, styl,
 * podpisy i zdarzenia i rysuje je w MapLibre:
 *   kształty (wielokąty, linie, kółka, okręgi w metrach) → wspólne źródła GeoJSON z warstwami fill / line / circle,
 *   znaczniki z divIcon i stałe podpisy → maplibregl.Marker z tym samym HTML i klasami CSS co w Leaflet,
 *   kliknięcia → zdarzenie 'click' na warstwie Leaflet (L.DomEvent.stop działa jak w Leaflet), przeciąganie znacznika → 'drag' / 'dragend'.
 * Poziom przybliżenia: jak w Leaflet (kafelki 256 px) — MapLibre liczy o 1 mniej, przeliczamy tutaj.
 * Podkład i nakładki z maps.js (BASES / OVERLAYS) → źródła rastrowe (kafelki XYZ i WMS przez protokół mesar:// z pamięcią offline)
 * albo mapa wektorowa BDOT10k (mapstyle.js). Wymaga window.maplibregl (index.html wczytuje go przy włączonej nowej mapie). */
import { BASES, applyLayers as mapsApplyLayers, glSetup, glUrls, osmvReady } from './maps.js';
import { bdotStyleFor, styleOpts, marshPattern, BLDG3D_DEFAULT } from './mapstyle.js';

const Z = 1;   // Leaflet z = MapLibre z + 1
const ll = (a) => (Array.isArray(a) ? { lat: a[0], lng: a[1] } : a.lng != null ? a : { lat: a.lat, lng: a.lon });
const coord = (a) => { const p = ll(a); return [p.lng, p.lat]; };
let seq = 0;

/* przerywana linia Leaflet ("6 4", px) → line-dasharray MapLibre (w szerokościach linii) */
const dashOf = (d, w) => (d ? String(d).split(/[\s,]+/).map(Number).filter((x) => x > 0).map((x) => Math.max(0.1, x / Math.max(1, w))) : null);
function circleRing(c, m) {   // okrąg w metrach → pierścień (64 punkty)
  const p = ll(c), out = [], k = 111320, kx = k * Math.cos(p.lat * Math.PI / 180);
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; out.push([p.lng + (Math.sin(a) * m) / kx, p.lat + (Math.cos(a) * m) / k]); }
  return out;
}
const rings = (lls) => { // L.Polygon.getLatLngs(): [ring] albo [[ring]] (multi) → [[ [lng,lat] … ]]
  const flat = (r) => r.map(coord);
  if (!lls.length) return [];
  if (lls[0] && lls[0].lat != null) return [[flat(lls)]];
  if (lls[0][0] && lls[0][0].lat != null) return [lls.map(flat)];
  return lls.map((p) => p.map(flat));
};
const closeRing = (r) => (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1]) ? [...r, r[0]] : r);

/* ciemny podkład rastrowy (jak filtr .basedark w app.css): odwrócona i przygaszona jasność, obrót barw o 180° — zieleń zostaje zielenią, woda niebieska */
/* szare cieniowanie na ciemnym podkładzie: przyciemnione, żeby nie zamglić mapy (MapLibre nie ma mieszania warstw) */
const BLEND_RASTER = { 'raster-brightness-max': 0.45, 'raster-saturation': -1 };
const DARK_RASTER = { 'raster-brightness-min': 0.62, 'raster-brightness-max': 0, 'raster-hue-rotate': 180, 'raster-saturation': -0.65, 'raster-contrast': 0.15 };

export class GLMap {
  constructor(el, opts = {}) {
    glSetup();
    this._el = typeof el === 'string' ? document.getElementById(el) : el;
    this.options = { crs: L.CRS.EPSG3857, zoomControl: false };
    this._ev = {}; this._shapes = new Map(); this._marks = new Map(); this._dash = new Set(); this._dirty = false; this._layers = new Set();
    this.gl = new maplibregl.Map({ container: this._el, style: { version: 8, glyphs: glUrls().glyphs, sources: {}, layers: [] }, center: [19, 50], zoom: 5, attributionControl: false,
      dragRotate: !opts.print, pitchWithRotate: !opts.flat, maxPitch: opts.flat ? 0 : 70, fadeDuration: 0,
      ...(opts.still ? { interactive: false } : {}),
      ...(opts.print ? { interactive: false, canvasContextAttributes: { preserveDrawingBuffer: true }, preserveDrawingBuffer: true } : {}) });
    this._snap = opts.zoomSnap || 1;   // jak zoomSnap w Leaflet (podgląd wydruku: 0,25)
    this._flat = !!opts.flat;   // ratownik (telefon): mapa zawsze płaska, bez 3D
    this._pending = [];
    this.gl.on('load', () => { this._ready = true; this._setupShapes(); for (const l of this._pending.splice(0)) if (this._layers.has(l)) this._gpu(l); this._flush(); this.fire('load'); });
    this.gl.on('styleimagemissing', (e) => { if (e.id.startsWith('bagno-') && !this.gl.hasImage(e.id)) this.gl.addImage(e.id, marshPattern(e.id.slice(6))); });
    for (const [a, b] of [['moveend', 'moveend'], ['move', 'move'], ['resize', 'resize'], ['zoomend', 'zoomend'], ['movestart', 'movestart'], ['zoomstart', 'zoomstart'], ['dragstart', 'dragstart'], ['rotate', 'rotate'], ['pitch', 'rotate']]) this.gl.on(a, (ev) => this.fire(b, { originalEvent: ev && ev.originalEvent }));
    this.gl.on('click', (e) => this._click(e));
    this.gl.on('mousemove', (e) => this._hover(e));
    this._el.classList.add('glmap');
  }
  /* ---------- zdarzenia (jak L.Evented) ---------- */
  on(t, f, ctx) { if (typeof t === 'object') { for (const k in t) this.on(k, t[k], f); return this; } for (const k of t.split(' ')) (this._ev[k] ||= []).push({ f, ctx }); return this; }
  once(t, f, ctx) { const g = (e) => { this.off(t, g); f.call(ctx, e); }; return this.on(t, g); }
  off(t, f, ctx) { if (typeof t === 'object') { for (const k in t) this.off(k, t[k], f); return this; } for (const k of t.split(' ')) this._ev[k] = (this._ev[k] || []).filter((x) => f && !(x.f === f && (ctx === undefined || x.ctx === ctx))); return this; }
  fire(t, e = {}) { for (const x of (this._ev[t] || []).slice()) x.f.call(x.ctx || this, { type: t, target: this, ...e }); return this; }
  whenReady(f, ctx) { if (this._ready) f.call(ctx || this, { target: this }); else this.once('load', f, ctx); return this; }
  /* ---------- widok ---------- */
  setView(c, z, o = {}) { const p = ll(c); this.gl.jumpTo({ center: [p.lng, p.lat], zoom: (z ?? this.getZoom()) - Z }); if (o.animate) this.fire('moveend'); return this; }
  getZoom() { return this.gl.getZoom() + Z; }
  getCenter() { const c = this.gl.getCenter(); return L.latLng(c.lat, c.lng); }
  getBounds() { const b = this.gl.getBounds(); return L.latLngBounds([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]); }
  fitBounds(b, o = {}) {
    const B = b.getSouthWest ? b : L.latLngBounds(b), pad = o.padding ? (Array.isArray(o.padding) ? o.padding[0] : o.padding) : 20;
    // jak Leaflet (zoomSnap 1): całkowite przybliżenie — ten sam kadr co na starej mapie i ostre kafelki rastrowe
    const cam = this.gl.cameraForBounds([[B.getWest(), B.getSouth()], [B.getEast(), B.getNorth()]], { padding: pad, maxZoom: o.maxZoom != null ? o.maxZoom - Z : 22, bearing: this.gl.getBearing() });
    if (!cam) return this;
    cam.zoom = Math.floor((cam.zoom + Z) / this._snap + 1e-6) * this._snap - Z;
    if (o.animate === false) this.gl.jumpTo(cam); else this.gl.easeTo({ ...cam, duration: 400 });
    return this;
  }
  panTo(c, o = {}) { this.gl.panTo(coord(c), { animate: o.animate !== false }); return this; }
  zoomIn() { this.gl.zoomIn(); return this; }
  zoomOut() { this.gl.zoomOut(); return this; }
  stop() { this.gl.stop(); return this; }
  invalidateSize() { this.gl.resize(); return this; }
  latLngToLayerPoint(a) { const p = this.gl.project(coord(L.latLng(a))); return L.point(p.x, p.y); }
  latLngToContainerPoint(a) { return this.latLngToLayerPoint(a); }
  layerPointToLatLng(p) { const q = L.point(p), c = this.gl.unproject([q.x, q.y]); return L.latLng(c.lat, c.lng); }
  containerPointToLatLng(p) { return this.layerPointToLatLng(p); }
  getContainer() { return this._el; }
  distance(a, b) { return L.CRS.Earth.distance(L.latLng(a), L.latLng(b)); }
  /* kontrolki Leaflet (np. L.control.scale) w rogach mapy — te same klasy CSS co w Leaflet */
  get _controlCorners() {   // L.Control.addTo wstawia kontrolkę do map._controlCorners[pozycja]
    if (!this._corners) {
      const box = document.createElement('div'); box.className = 'leaflet-control-container'; this._el.appendChild(box); this._corners = {};
      for (const v of ['top', 'bottom']) for (const h of ['left', 'right']) { const d = document.createElement('div'); d.className = `leaflet-${v} leaflet-${h}`; box.appendChild(d); this._corners[v + h] = d; }
    }
    return this._corners;
  }
  addControl(c) { c.addTo(this); return this; }
  removeControl(c) { if (c._container) c._container.remove(); if (c.onRemove) c.onRemove(this); c._map = null; return this; }
  project(a, z) { return L.CRS.EPSG3857.latLngToPoint(L.latLng(a), z ?? this.getZoom()); }
  unproject(p, z) { return L.CRS.EPSG3857.pointToLatLng(L.point(p), z ?? this.getZoom()); }
  getPixelOrigin() { return L.point(0, 0); }
  getSize() { return L.point(this._el.clientWidth, this._el.clientHeight); }
  remove() { for (const m of this._marks.values()) for (const x of m) x.remove(); this._marks.clear(); this.gl.remove(); this._el.classList.remove('glmap'); this._removed = true; return this; }
  get _animatingZoom() { return this.gl.isZooming(); }
  set _animatingZoom(v) { /* Leaflet: obejście animacji zoomu — w MapLibre bez znaczenia */ }
  /* ---------- widok 3D: teren z wysokości (NMT MeSAR / Terrarium), budynki BDOT10k podniesione wg kondygnacji, niebo ----------
   * Kształty i znaczniki aplikacji leżą na terenie (MapLibre). Włącz/wyłącz: set3D(true|false); stan w is3D(). */
  is3D() { return !!this._3d; }
  set3D(on) {
    if (this._flat) on = false;
    this._3d = !!on;
    if (!this._ready) { this.gl.once('load', () => this.set3D(this._3d)); return this; }
    const gl = this.gl, U = glUrls();
    if (on) {
      if (!gl.getSource('dem3d')) gl.addSource('dem3d', { type: 'raster-dem', tiles: [U.dem], encoding: 'terrarium', tileSize: 256, maxzoom: 13 });
      if (!gl.getSource('bud3d')) gl.addSource('bud3d', { type: 'vector', tiles: [U.bdot], minzoom: 8, maxzoom: 15 });
      if (styleOpts().bud3d === false) { if (gl.getLayer('bud3d')) gl.removeLayer('bud3d'); } else if (!gl.getLayer('bud3d')) gl.addLayer({ id: 'bud3d', type: 'fill-extrusion', source: 'bud3d', 'source-layer': 'budynki', minzoom: 15, paint: {   // od z15 i pełne krycie (półprzezroczyste bryły rysują się dodatkowym przejściem)
        'fill-extrusion-color': styleOpts().bldg3d || BLDG3D_DEFAULT, 'fill-extrusion-opacity': 1 - Math.min(90, styleOpts().bld3dOp || 0) / 100, 'fill-extrusion-base': 0,
        'fill-extrusion-height': ['*', 3.2, ['max', 1, ['to-number', ['coalesce', ['get', 'kond'], 1], 1]]] } });   // na samej górze, NAD sektorami i śladami (s-*): przy terenie 3D warstwy płaskie nad bryłą trafiają do osobnej tekstury terenu, którą bryły przesłaniają w całości — ślad pod budynkiem znikał nawet przy 90% przezroczystości (5.12.2026)
      if (gl.getLayer('bud3d')) gl.setPaintProperty('bud3d', 'fill-extrusion-color', styleOpts().bldg3d || BLDG3D_DEFAULT); if (gl.getLayer('bud3d')) gl.setPaintProperty('bud3d', 'fill-extrusion-opacity', 1 - Math.min(90, styleOpts().bld3dOp || 0) / 100);   // zmiana koloru z panelu stylu
      gl.setTerrain({ source: 'dem3d', exaggeration: 1.4 });
      gl.setMaxPitch(Math.min(85, Math.max(45, +styleOpts().pitch3d || 60))); this._flatBld(true);   // nachylenie z panelu stylu: 60° (mniej kafelków) … 85° (widać horyzont); płaskie budynki pod bryłami 3D niepotrzebne
      const night = document.documentElement.dataset.theme !== 'dzien';   // niebo przy dużym nachyleniu (horyzont): w nocy ciemne, w dzień jasne
      try { gl.setSky(night ? { 'sky-color': '#0b1320', 'horizon-color': '#1d2834', 'fog-color': '#161e27', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.6 } : { 'sky-color': '#9cc9ef', 'horizon-color': '#dfeefa', 'fog-color': '#dfeefa', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.6 }); } catch { /* starsze MapLibre */ }
      /* przy dużym przybliżeniu (z17+) kamera 3D wchodziła tuż nad teren i widać było kilka metrów mapy — oddalamy do z16, nachylenie 55° (5.12.2026) */
      if (gl.getPitch() < 30 || gl.getZoom() > 16.5) gl.easeTo({ pitch: Math.max(gl.getPitch(), 55), zoom: Math.min(gl.getZoom(), 16), duration: 700 });
    } else {
      gl.setTerrain(null); gl.setMaxPitch(70); this._flatBld(false);
      if (gl.getLayer('bud3d')) gl.removeLayer('bud3d');
      gl.easeTo({ pitch: 0, duration: 400 });
    }
    this.fire('rotate');
    return this;
  }
  /* płaskie budynki pod bryłami 3D: w 3D tylko poniżej z15 (bryły są od z15) — wyżej znikają, żeby nie rysować podwójnie.
   * (5.12.2026: wcześniej ukrywane całkiem — poniżej z15 nie było wtedy żadnych budynków) */
  _flatBld(hide) {
    const on = hide && this.gl.getLayer('bud3d');
    for (const l of this.gl.getStyle().layers || []) if (/-budynki(-obrys)?$/.test(l.id)) {
      const ly = this.gl.getLayer(l.id); this.gl.setLayoutProperty(l.id, 'visibility', 'visible');
      this.gl.setLayerZoomRange(l.id, ly.minzoom || 0, on ? 15 : 24);
    }
  }
  getBearing() { return this.gl.getBearing(); }
  resetNorth() { this.gl.easeTo({ bearing: 0, pitch: 0, duration: 400 }); return this; }
  /* ---------- podkład i nakładki: te same warstwy co w Leaflet (maps.js applyLayers), tu zamieniane na źródła MapLibre ---------- */
  applyLayers() { mapsApplyLayers(this, this._hold ||= {}); }
  _gpu(l) {   // warstwy wymagające stylu MapLibre (rastry, mapa wektorowa, obraz) — po wczytaniu mapy
    if (!this._ready) { if (!this._pending.includes(l)) this._pending.push(l); return; }
    if (l.__glBaseDef) this._vectorBase(l);
    else if (l instanceof L.TileLayer) this._tiles(l);
    else if (l instanceof L.ImageOverlay) this._image(l);
  }
  _before() { return this.gl.getLayer('s-fill') ? 's-fill' : undefined; }
  /* podkład i nakładki rastrowe idą POD bryły 3D — inaczej po zmianie stylu albo podkładu w trakcie 3D nowe warstwy (tło, lasy) przykrywały budynki */
  _baseBefore() { return this.gl.getLayer('s-fill') ? 's-fill' : this.gl.getLayer('bud3d') ? 'bud3d' : undefined; }   // podkład zawsze na samym dole: pod kształtami aplikacji i pod bryłami 3D
  _dropGpu(l) { l.__dropped = true; for (const id of (l.__glIds || []).slice().reverse()) if (this.gl.getLayer(id)) this.gl.removeLayer(id); for (const id of l.__glSrc || []) if (this.gl.getSource(id)) this.gl.removeSource(id); l.__glIds = []; l.__glSrc = []; }
  _vectorBase(l) {
    if (l.__glBaseDef.osmv && !window.basemaps) { l.__dropped = false; osmvReady().then(() => { if (!l.__dropped && this.gl) this._vectorBase(l); }).catch((e) => console.warn('[MeSAR] OSM wektorowa:', e.message)); return; }   // biblioteki Protomaps dopiero przy pierwszym użyciu
    if (l.__glBaseDef.osmv) osmvReady();   // protokół pmtiles:// (nowa mapa mogła wczytać MapLibre po bibliotekach)
    const U = glUrls(), st = bdotStyleFor(l.__glBaseDef, { tiles: U.bdot, dem: U.dem, glyphs: U.glyphs }).style, p = 'v' + (l.__glId ||= ++seq) + '-';
    l.__glIds = []; l.__glSrc = [];
    if (st.sprite && this.gl.setSprite && this._sprite !== st.sprite) { try { this.gl.setSprite(st.sprite); this._sprite = st.sprite; } catch { /* bez ikon */ } }   // ikony stylu Protomaps (z internetu)
    for (const [k, src] of Object.entries(st.sources)) { this.gl.addSource(p + k, src); l.__glSrc.push(p + k); }
    for (const x of st.layers) { const id = p + x.id; this.gl.addLayer({ ...x, id, ...(x.source ? { source: p + x.source } : {}) }, x.type === 'symbol' ? this._before() : this._baseBefore()); l.__glIds.push(id); }   // napisy nad bryłami
    if (this._3d) this._flatBld(true);   // nowy styl podkładu w trakcie 3D
  }
  _tiles(l) {   // L.TileLayer (XYZ, WMS, CachedXYZ/CachedWMS z maps.js) → źródło rastrowe
    const o = l.options || {}, id = 't' + (l.__glId ||= ++seq);
    let url;
    if (l.wmsParams) {
      const q = { ...l.wmsParams }, v = q.version || '1.1.1'; delete q.crs; delete q.srs; delete q.bbox; q.width = q.height = 256;
      const qs = Object.entries(q).map(([k, x]) => `${k}=${encodeURIComponent(x)}`).join('&');
      url = `${l._url}${l._url.includes('?') ? '&' : '?'}service=WMS&request=GetMap&${qs}&${v === '1.3.0' ? 'crs' : 'srs'}=EPSG:3857&bbox={bbox-epsg-3857}`;
    } else url = l._url.replace('{s}', (o.subdomains || 'abc')[0]).replace('{r}', '');
    if (/\{[a-z]+\}/i.test(url.replace(/\{(z|x|y|bbox-epsg-3857)\}/g, ''))) { console.info('[MeSAR] nowa mapa: adres kafelków z nieznanym polem —', url); return; }
    const cached = l.constructor !== L.TileLayer && l.constructor !== L.TileLayer.WMS;   // CachedXYZ / CachedWMS: przez pamięć offline
    const fb = o.fallback && BASES[o.fallback] ? glUrls().raster(BASES[o.fallback]) : null;
    const tiles = cached ? url.replace(/^https?:/, 'mesar:') + (fb ? '#fb=' + fb.replace(/^mesar:/, 'https:').split('#')[0] : '') : url;
    this.gl.addSource(id, { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom: o.maxNativeZoom || o.maxZoom || 19, ...(o.bounds ? {} : {}) });
    this.gl.addLayer({ id, type: 'raster', source: id, ...(o.minZoom ? { minzoom: Math.max(0, o.minZoom - Z) } : {}), paint: { 'raster-opacity': o.opacity ?? 1, 'raster-fade-duration': 0, ...(o.dark ? DARK_RASTER : o.blend && document.documentElement.dataset.basemap === 'dark' ? BLEND_RASTER : {}) } }, this._baseBefore());
    l.__glIds = [id]; l.__glSrc = [id];
    l.fire('loading'); this.gl.once('idle', () => l.fire('load'));   // jak Leaflet: koniec wczytywania kafelków (podgląd wydruku czeka na „load”)
    l.setOpacity = (v) => { o.opacity = v; if (this.gl.getLayer(id)) this.gl.setPaintProperty(id, 'raster-opacity', v); return l; };
    l.setZIndex = () => l;
  }
  /* ---------- warstwy Leaflet ---------- */
  addLayer(l) {
    if (!l || this._layers.has(l)) return this;
    this._layers.add(l); l._map = this; l._mapToAdd = this;
    if (l.__glBaseDef || l instanceof L.TileLayer) { this._gpu(l); l.fire && l.fire('add'); return this; }
    if (l instanceof L.LayerGroup) {   // L.layerGroup, L.geoJSON, L.featureGroup; grupy z własnym onAdd (siatka, radar, repeatery…) — przez ich onAdd
      if (l.onAdd !== L.LayerGroup.prototype.onAdd && l.onAdd !== L.FeatureGroup.prototype.onAdd) l.onAdd(this); else l.eachLayer((c) => this.addLayer(c));
      return this;
    }
    l._renderer = { _updatePath: () => this._shape(l), _updateStyle: () => this._shape(l), _removePath: () => {}, _initPath: () => {}, _addPath: () => {} };
    if (l instanceof L.Marker) this._marker(l);
    else if (l instanceof L.ImageOverlay) this._gpu(l);
    else if (l instanceof L.Tooltip) this._tooltipLayer(l);
    else if (l instanceof L.Path) { if (l instanceof L.Circle) try { l._project(); } catch { /* bez rzutu */ } this._shape(l); }
    l.on && l.on('move', l.__glMove ||= () => (l instanceof L.Marker ? this._marker(l) : null));
    l.fire && l.fire('add');   // Leaflet otwiera wtedy stałe podpisy (bindTooltip permanent) — przez addLayer(L.Tooltip)
    return this;
  }
  removeLayer(l) {
    if (!l || !this._layers.has(l)) return this;
    this._layers.delete(l);
    if (l instanceof L.LayerGroup) { if (l.onRemove !== L.LayerGroup.prototype.onRemove && l.onRemove !== L.FeatureGroup.prototype.onRemove) l.onRemove(this); else l.eachLayer((c) => this.removeLayer(c)); }
    if (l.__glIds || l.__glSrc) this._dropGpu(l);
    this._pending = this._pending.filter((x) => x !== l);
    if (this._shapes.delete(l)) this._dirty = true;
    const ms = this._marks.get(l); if (ms) { for (const m of ms) this._recycle(m); this._marks.delete(l); }
    if (l.__glMove) l.off('move', l.__glMove);
    l._map = null; this._kick();
    l.fire && l.fire('remove');   // Leaflet zamyka wtedy podpisy warstwy
    return this;
  }
  hasLayer(l) { return this._layers.has(l); }
  openPopup(p) {
    this.closePopup();
    const o = p.options || {}, c = p._content, html = typeof c === 'function' ? c(p) : c;
    this._popup = new maplibregl.Popup({ className: 'leaflet-popup ' + (o.className || ''), maxWidth: (o.maxWidth || 300) + 'px', closeButton: o.closeButton !== false, closeOnClick: o.closeOnClick !== false, offset: 8 })
      .setLngLat(coord(p.getLatLng())).setHTML(typeof html === 'string' ? html : '').addTo(this.gl);
    if (html && typeof html !== 'string') this._popup.setDOMContent(html);
    const el = this._popup.getElement(); p._container = el; p._map = this;
    // treść podmieniana później (np. „co tu jest” po odczycie kafelka) — bez tego Leaflet sięgał do nieistniejącego węzła
    const gp = this._popup; p.setContent = (h) => { p._content = h; if (this._popup === gp) { if (typeof h === 'string') gp.setHTML(h); else if (h) gp.setDOMContent(h); } return p; };
    if (o.minWidth) { const ct = el.querySelector('.maplibregl-popup-content'); if (ct) ct.style.minWidth = o.minWidth + 'px'; }
    return this;
  }
  closePopup() { if (this._popup) { this._popup.remove(); this._popup = null; } return this; }
  /* ---------- kształty: jedno źródło na rodzaj, styl w właściwościach obiektów ---------- */
  _setupShapes() {
    const gl = this.gl, empty = { type: 'FeatureCollection', features: [] };
    for (const s of ['s-fill', 's-line', 's-circle', 's-img']) if (s !== 's-img') gl.addSource(s, { type: 'geojson', data: empty });
    gl.addLayer({ id: 's-fill', type: 'fill', source: 's-fill', layout: { 'fill-sort-key': ['get', 'z'] }, paint: { 'fill-color': ['get', 'fc'], 'fill-opacity': ['get', 'fo'] } });
    gl.addLayer({ id: 's-line', type: 'line', source: 's-line', filter: ['!', ['has', 'dk']], layout: { 'line-sort-key': ['get', 'z'], 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'o'] } });
    gl.addLayer({ id: 's-circle', type: 'circle', source: 's-circle', layout: { 'circle-sort-key': ['get', 'z'] }, paint: { 'circle-radius': ['get', 'r'], 'circle-color': ['get', 'fc'], 'circle-opacity': ['get', 'fo'], 'circle-stroke-color': ['get', 'c'], 'circle-stroke-width': ['get', 'w'], 'circle-stroke-opacity': ['get', 'o'], 'circle-pitch-alignment': 'map' } });
  }
  _dashLayer(dk) {   // osobna warstwa na każdy wzór przerywanej linii
    if (this._dash.has(dk) || !this._ready) return; this._dash.add(dk);
    const [d, w] = dk.split('|');
    this.gl.addLayer({ id: 's-line-' + dk, type: 'line', source: 's-line', filter: ['==', ['get', 'dk'], dk], layout: { 'line-sort-key': ['get', 'z'] }, paint: { 'line-color': ['get', 'c'], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'o'], 'line-dasharray': dashOf(d, +w) } }, 's-circle');
  }
  _shape(l) {
    if (!this._layers.has(l)) return;
    const o = l.options || {}, id = (l.__glId ||= ++seq), z = id, color = o.color || '#3388ff', stroke = o.stroke !== false, fill = o.fill ?? (l instanceof L.Polygon || l instanceof L.CircleMarker);
    const base = { id, z, i: o.interactive === false ? 0 : 1, c: color, w: stroke ? (o.weight ?? 3) : 0, o: stroke ? (o.opacity ?? 1) : 0, fc: o.fillColor || color, fo: fill ? (o.fillOpacity ?? 0.2) : 0 };
    if (o.dashArray && stroke) { base.dk = String(o.dashArray).trim() + '|' + base.w; this._dashLayer(base.dk); }
    const f = [];
    if (l instanceof L.Circle) {   // promień w metrach
      const r = closeRing(circleRing(l.getLatLng(), l.getRadius()));
      if (base.fo) f.push(['fill', { type: 'Polygon', coordinates: [r] }]);
      if (base.w) f.push(['line', { type: 'LineString', coordinates: r }]);
    } else if (l instanceof L.CircleMarker) {
      f.push(['circle', { type: 'Point', coordinates: coord(l.getLatLng()) }, { r: l.getRadius() }]);
    } else if (l instanceof L.Polygon) {
      for (const poly of rings(l.getLatLngs())) {
        const rr = poly.map(closeRing).filter((r) => r.length > 3);
        if (!rr.length) continue;
        if (base.fo) f.push(['fill', { type: 'Polygon', coordinates: rr }]);
        if (base.w) for (const r of rr) f.push(['line', { type: 'LineString', coordinates: r }]);
      }
    } else if (l instanceof L.Polyline) {
      const lls = l.getLatLngs(), parts = lls.length && lls[0].lat == null ? lls : [lls];
      for (const p of parts) if (p.length > 1) f.push(['line', { type: 'LineString', coordinates: p.map(coord) }]);
    }
    this._shapes.set(l, f.map(([kind, geometry, extra]) => ({ kind, feature: { type: 'Feature', id, geometry, properties: { ...base, ...(extra || {}) } } })));
    this._dirty = true; this._kick();
  }
  _kick() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = null; this._flush(); }); }
  _flush() {
    if (!this._ready || !this._dirty || this._removed) return; this._dirty = false;
    const by = { fill: [], line: [], circle: [] };
    for (const arr of this._shapes.values()) for (const x of arr) by[x.kind].push(x.feature);
    for (const k of Object.keys(by)) this.gl.getSource('s-' + k).setData({ type: 'FeatureCollection', features: by[k] });
  }
  _hit(e) {   // najwyżej narysowany klikalny kształt pod kursorem
    if (!this._ready) return null;
    const ids = ['s-fill', 's-line', 's-circle', ...[...this._dash].map((d) => 's-line-' + d)].filter((x) => this.gl.getLayer(x));
    const pad = 6, bb = [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]];
    const hits = this.gl.queryRenderedFeatures(bb, { layers: ids }).filter((f) => f.properties.i);
    if (!hits.length) return null;
    hits.sort((a, b) => b.properties.z - a.properties.z);
    const id = hits[0].properties.id;
    for (const l of this._shapes.keys()) if (l.__glId === id) return l;
    return null;
  }
  _evt(e, target) {
    const latlng = L.latLng(e.lngLat.lat, e.lngLat.lng), oe = e.originalEvent || {};
    return { latlng, layerPoint: L.point(e.point.x, e.point.y), containerPoint: L.point(e.point.x, e.point.y), originalEvent: oe, target, sourceTarget: target };
  }
  _click(e) {
    if (performance.now() - (this._markClick || 0) < 350) return;   // klik w znacznik HTML — nie przekazujemy mapie
    const l = this._hit(e);
    if (l) { const ev = this._evt(e, l); l.fire('click', ev, true); if (ev.originalEvent._stopped || ev.originalEvent.defaultPrevented) return; }
    this.fire('click', this._evt(e, this));
  }
  _hover(e) {   // najechanie na kształt: mouseover / mouseout jak w Leaflet (podpisy „po najechaniu” otwiera sam Leaflet)
    const l = this._hit(e);
    this.gl.getCanvas().style.cursor = l ? 'pointer' : '';
    if (l === this._hovL) { if (l && l._tooltip && l._tooltip.options.sticky) l.fire('mousemove', this._evt(e, l)); return; }
    if (this._hovL && this._layers.has(this._hovL)) this._hovL.fire('mouseout', this._evt(e, this._hovL));
    this._hovL = l;
    if (l) l.fire('mouseover', this._evt(e, l));
  }
  _tooltipLayer(t) {   // L.Tooltip (z bindTooltip albo samodzielny) → znacznik HTML; Leaflet przesuwa go przez setLatLng / setContent
    const draw = () => { const old = this._marks.get(t); if (old) for (const x of old) x.remove(); this._marks.delete(t); if (this._layers.has(t) && t.getLatLng()) this._tip(t, t, t.getLatLng()); };
    t._updatePosition = () => { const ms = this._marks.get(t); if (ms && ms[0] && t.getLatLng()) ms[0].setLngLat(coord(t.getLatLng())); else draw(); };
    t._adjustPan = () => {};
    t.update = () => { if (this._layers.has(t)) draw(); return t; };
    t.bringToFront = t.bringToBack = () => t;
    draw();
  }
  /* ---------- znaczniki HTML (divIcon) i podpisy ----------
   * app.js przebudowuje warstwy znaczników przy każdej ramce (clearLayers + nowe). Zamiast niszczyć i tworzyć elementy strony,
   * zdjęty znacznik czeka do końca bieżącego zadania w puli i jest użyty ponownie przez identyczny (ten sam HTML, klasa, rozmiar) —
   * przeglądarka nie buduje DOM od nowa, a w 3D mapa nie przelicza nowych znaczników (5.12.2026, płynność 3D). */
  _recycle(m) {
    if (!m.__key) { m.remove(); return; }
    (this._pool ||= new Map()); const a = this._pool.get(m.__key) || []; a.push(m); this._pool.set(m.__key, a);
    if (!this._poolFlush) { this._poolFlush = true; queueMicrotask(() => { this._poolFlush = false; for (const a2 of this._pool.values()) for (const x of a2) x.remove(); this._pool.clear(); }); }
  }
  _reuse(key) { const a = key && this._pool && this._pool.get(key); return a && a.length ? a.pop() : null; }
  _marker(l) {
    if (!this._layers.has(l)) return;
    const old = this._marks.get(l); if (old && old[0] && old[0]._mesarMarker) { old[0].setLngLat(coord(l.getLatLng())); return; }
    const o = l.options || {}, ic = (o.icon && o.icon.options) || {};
    const key = !o.draggable && typeof ic.html === 'string' ? ['m', ic.className, ic.html, ic.iconSize, ic.iconAnchor, o.interactive, o.zIndexOffset].join('|') : null;
    const re = this._reuse(key);
    if (re) { re.setLngLat(coord(l.getLatLng())); re.getElement().__l = l; l.__glEl = re.getElement(); if (old) for (const x of old) this._recycle(x); this._marks.set(l, [re]); return; }
    const el = document.createElement('div');
    el.className = 'leaflet-marker-icon ' + (ic.className || '') + (o.interactive === false ? '' : ' leaflet-interactive') + (o.draggable ? ' leaflet-marker-draggable' : '');
    if (ic.html != null) { if (typeof ic.html === 'string') el.innerHTML = ic.html; else el.appendChild(ic.html); }
    const sz = ic.iconSize ? L.point(ic.iconSize) : null, an = ic.iconAnchor ? L.point(ic.iconAnchor) : sz ? sz.divideBy(2) : L.point(0, 0);
    if (sz) { el.style.width = sz.x + 'px'; el.style.height = sz.y + 'px'; }
    if (o.zIndexOffset) el.style.zIndex = String(1000 + o.zIndexOffset);
    const m = new maplibregl.Marker({ element: el, anchor: 'top-left', offset: [-an.x, -an.y], draggable: !!o.draggable, pitchAlignment: 'viewport', rotationAlignment: 'viewport' }).setLngLat(coord(l.getLatLng())).addTo(this.gl);
    m._mesarMarker = true; m.__key = key; el.__l = l; l.__glEl = el;   // element znacznika (app.js oznacza znaczniki ratowników); nie _icon — Leaflet wtedy psuje podpisy
    if (o.interactive !== false) el.addEventListener('click', (ev) => { this._markClick = performance.now(); ev.stopPropagation(); const lt = m.getLngLat(); el.__l.fire('click', { latlng: L.latLng(lt.lat, lt.lng), originalEvent: ev, target: el.__l }, true); });
    if (o.draggable) {
      m.on('drag', () => { const lt = m.getLngLat(); l._latlng = L.latLng(lt.lat, lt.lng); l.fire('drag', { latlng: l._latlng, target: l }); });
      m.on('dragend', () => { const lt = m.getLngLat(); l._latlng = L.latLng(lt.lat, lt.lng); this._markClick = performance.now(); l.fire('dragend', { target: l }); });
    }
    if (o.interactive !== false) {
      el.addEventListener('mouseenter', (ev) => { const lt = m.getLngLat(); el.__l.fire('mouseover', { latlng: L.latLng(lt.lat, lt.lng), originalEvent: ev, target: el.__l }); });
      el.addEventListener('mouseleave', (ev) => { const lt = m.getLngLat(); el.__l.fire('mouseout', { latlng: L.latLng(lt.lat, lt.lng), originalEvent: ev, target: el.__l }); });
    }
    if (old) for (const x of old) this._recycle(x);
    this._marks.set(l, [m]);
  }
  _tip(owner, t, at, ret) {
    const o = t.options || {};
    let pos = at;
    if (!pos) { try { pos = owner.getBounds ? owner.getBounds().getCenter() : owner.getLatLng(); } catch { return null; } }
    const dir = o.direction || 'auto', off = o.offset ? L.point(o.offset) : L.point(0, 0);
    const c0 = t._content, html0 = typeof c0 === 'function' ? c0(t._source || owner) : (c0 ?? '');
    const key = typeof html0 === 'string' && !o.interactive ? ['t', o.className, html0, dir, off.x, off.y].join('|') : null, re = this._reuse(key);
    if (re) { re.setLngLat(coord(pos)); if (ret) return re; const list = this._marks.get(owner) || []; list.push(re); this._marks.set(owner, list); return re; }
    const el = document.createElement('div');
    const d = dir === 'auto' ? 'right' : dir;
    el.className = `leaflet-tooltip leaflet-tooltip-${d} ${o.className || ''}`;
    const c = t._content; el.innerHTML = typeof c === 'function' ? c(t._source || owner) : (c ?? '');
    const anchor = { top: 'bottom', bottom: 'top', left: 'right', right: 'left', center: 'center' }[d] || 'left';
    const extra = { top: [0, -8], bottom: [0, 8], left: [-8, 0], right: [8, 0], center: [0, 0] }[d] || [0, 0];
    const m = new maplibregl.Marker({ element: el, anchor, offset: [off.x + extra[0], off.y + extra[1]], pitchAlignment: 'viewport', rotationAlignment: 'viewport' }).setLngLat(coord(pos)).addTo(this.gl);
    m.__key = key;
    el.style.pointerEvents = o.interactive ? '' : 'none';
    if (ret) return m;
    const list = this._marks.get(owner) || []; list.push(m); this._marks.set(owner, list);
    return m;
  }
  _image(l) {
    const b = l.getBounds(), id = 'img-' + (l.__glId ||= ++seq); l.__glIds = [id]; l.__glSrc = [id];
    if (this.gl.getSource(id)) return;
    if (!l.__glUrl) {   // MapLibre rysuje obraz o bokach 2^n jako czarny prostokąt (filtr z mipmapami bez mipmap) — wtedy poszerzamy go o 1 px
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { let u = l._url; const p2 = (n) => n > 0 && (n & (n - 1)) === 0;
        if (p2(im.naturalWidth) && p2(im.naturalHeight)) try { const cv = document.createElement('canvas'); cv.width = im.naturalWidth + 1; cv.height = im.naturalHeight; const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false; cx.drawImage(im, 0, 0, cv.width, cv.height); u = cv.toDataURL('image/png'); } catch { /* obraz z innej domeny bez CORS */ }
        l.__glUrl = u; if (this._layers.has(l)) this._image(l); };
      im.onerror = () => { l.__glUrl = l._url; if (this._layers.has(l)) this._image(l); };
      im.src = l._url; l.__glIds = []; l.__glSrc = []; return;
    }
    this.gl.addSource(id, { type: 'image', url: l.__glUrl, coordinates: [[b.getWest(), b.getNorth()], [b.getEast(), b.getNorth()], [b.getEast(), b.getSouth()], [b.getWest(), b.getSouth()]] });
    this.gl.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': l.options.opacity ?? 1, 'raster-fade-duration': 0, 'raster-resampling': l.options.smooth ? 'linear' : 'nearest' } }, this._baseBefore());
  }
}
export const glMap = (el, opts) => new GLMap(el, opts);
