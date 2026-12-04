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
import { BASES, OVERLAYS, mapCfg, mapyKey, overlayOpacity, glSetup, glUrls } from './maps.js';
import { bdotStyle, marshPattern } from './mapstyle.js';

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

export class GLMap {
  constructor(el, opts = {}) {
    glSetup();
    this._el = typeof el === 'string' ? document.getElementById(el) : el;
    this.options = { crs: L.CRS.EPSG3857, zoomControl: false };
    this._ev = {}; this._shapes = new Map(); this._marks = new Map(); this._dash = new Set(); this._dirty = false; this._layers = new Set();
    this.gl = new maplibregl.Map({ container: this._el, style: { version: 8, glyphs: glUrls().glyphs, sources: {}, layers: [] }, center: [19, 50], zoom: 5, attributionControl: false,
      dragRotate: true, pitchWithRotate: true, maxPitch: 70, fadeDuration: 0 });
    this.gl.on('load', () => { this._ready = true; this._setupShapes(); this._applyBase(); this._flush(); this.fire('load'); });
    this.gl.on('styleimagemissing', (e) => { if (e.id.startsWith('bagno-') && !this.gl.hasImage(e.id)) this.gl.addImage(e.id, marshPattern(e.id.slice(6))); });
    for (const [a, b] of [['moveend', 'moveend'], ['zoomend', 'zoomend'], ['movestart', 'movestart'], ['zoomstart', 'zoomstart'], ['dragstart', 'dragstart'], ['rotateend', 'rotateend']]) this.gl.on(a, () => this.fire(b));
    this.gl.on('click', (e) => this._click(e));
    this.gl.on('mousemove', (e) => this._hover(e));
    this._el.classList.add('glmap');
  }
  /* ---------- zdarzenia (jak L.Evented) ---------- */
  on(t, f) { for (const k of t.split(' ')) (this._ev[k] ||= []).push(f); return this; }
  once(t, f) { const g = (e) => { this.off(t, g); f(e); }; return this.on(t, g); }
  off(t, f) { for (const k of t.split(' ')) this._ev[k] = (this._ev[k] || []).filter((x) => f && x !== f); return this; }
  fire(t, e = {}) { for (const f of (this._ev[t] || []).slice()) f({ type: t, target: this, ...e }); return this; }
  /* ---------- widok ---------- */
  setView(c, z, o = {}) { const p = ll(c); this.gl.jumpTo({ center: [p.lng, p.lat], zoom: (z ?? this.getZoom()) - Z }); if (o.animate) this.fire('moveend'); return this; }
  getZoom() { return this.gl.getZoom() + Z; }
  getCenter() { const c = this.gl.getCenter(); return L.latLng(c.lat, c.lng); }
  getBounds() { const b = this.gl.getBounds(); return L.latLngBounds([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]); }
  fitBounds(b, o = {}) {
    const B = b.getSouthWest ? b : L.latLngBounds(b), pad = o.padding ? (Array.isArray(o.padding) ? o.padding[0] : o.padding) : 20;
    this.gl.fitBounds([[B.getWest(), B.getSouth()], [B.getEast(), B.getNorth()]], { padding: pad, maxZoom: o.maxZoom != null ? o.maxZoom - Z : 22, animate: o.animate !== false, duration: o.animate === false ? 0 : 400 });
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
  project(a, z) { return L.CRS.EPSG3857.latLngToPoint(L.latLng(a), z ?? this.getZoom()); }
  unproject(p, z) { return L.CRS.EPSG3857.pointToLatLng(L.point(p), z ?? this.getZoom()); }
  getPixelOrigin() { return L.point(0, 0); }
  getSize() { return L.point(this._el.clientWidth, this._el.clientHeight); }
  remove() { for (const m of this._marks.values()) for (const x of m) x.remove(); this._marks.clear(); this.gl.remove(); this._el.classList.remove('glmap'); this._removed = true; return this; }
  get _animatingZoom() { return this.gl.isZooming(); }
  /* ---------- podkład i nakładki (maps.js) ---------- */
  applyLayers() { this._baseDirty = true; if (this._ready) this._applyBase(); }
  _applyBase() {
    if (!this._baseDirty && this._baseDone) return; this._baseDirty = false; this._baseDone = true;
    const gl = this.gl, cfg = mapCfg();
    for (const id of (this._baseIds || [])) { if (gl.getLayer(id)) gl.removeLayer(id); }
    for (const id of (this._baseSrc || [])) { if (gl.getSource(id)) gl.removeSource(id); }
    this._baseIds = []; this._baseSrc = [];
    const before = gl.getLayer('s-fill') ? 's-fill' : undefined, U = glUrls();
    let base = BASES[cfg.base] || BASES.osm; if (base.needsKey && !mapyKey()) base = BASES.osm;
    document.documentElement.dataset.basemap = base.dark ? 'dark' : 'photo';
    const raster = (id, def, opacity = 1) => {
      const tiles = U.raster(def); if (!tiles) return;
      gl.addSource(id, { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom: Math.max(0, (def.max || 19) - Z) }); this._baseSrc.push(id);
      gl.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': opacity, 'raster-fade-duration': 0 }, ...(def.minZoom ? { minzoom: def.minZoom - Z } : {}) }, before); this._baseIds.push(id);
    };
    if (base.kind === 'maplibre') {
      const st = bdotStyle(base.variant, { tiles: U.bdot, dem: U.dem, glyphs: U.glyphs });
      for (const [k, s] of Object.entries(st.sources)) { gl.addSource('b-' + k, s); this._baseSrc.push('b-' + k); }
      for (const l of st.layers) { const L2 = { ...l, id: 'b-' + l.id, ...(l.source ? { source: 'b-' + l.source } : {}) }; gl.addLayer(L2, before); this._baseIds.push(L2.id); }
    } else if (base.kind !== 'none') raster('base', base);
    for (const k of cfg.over || []) {
      const d = OVERLAYS[k]; if (!d || (k === 'relief' && base.kind === 'maplibre')) continue;
      if (d.kind === 'wms' || d.kind === 'xyz' || d.kind === 'wmsauto') raster('o-' + k, d, overlayOpacity(k));
      else console.info('[MeSAR] nowa mapa: nakładka jeszcze nieobsługiwana —', d.name);
    }
  }
  /* ---------- warstwy Leaflet ---------- */
  addLayer(l) {
    if (!l || this._layers.has(l)) return this;
    this._layers.add(l); l._map = this; l._mapToAdd = this;
    if (l instanceof L.LayerGroup) { l.eachLayer((c) => this.addLayer(c)); return this; }   // L.layerGroup, L.geoJSON, L.featureGroup
    l._renderer = { _updatePath: () => this._shape(l), _updateStyle: () => this._shape(l), _removePath: () => {}, _initPath: () => {}, _addPath: () => {} };
    if (l instanceof L.Marker) this._marker(l);
    else if (l instanceof L.ImageOverlay) this._image(l);
    else if (l instanceof L.Tooltip) this._tooltipLayer(l);
    else if (l instanceof L.Path) { if (l instanceof L.Circle) try { l._project(); } catch { /* bez rzutu */ } this._shape(l); }
    l.on && l.on('move', l.__glMove ||= () => (l instanceof L.Marker ? this._marker(l) : null));
    l.fire && l.fire('add');   // Leaflet otwiera wtedy stałe podpisy (bindTooltip permanent) — przez addLayer(L.Tooltip)
    return this;
  }
  removeLayer(l) {
    if (!l || !this._layers.has(l)) return this;
    this._layers.delete(l);
    if (l instanceof L.LayerGroup) l.eachLayer((c) => this.removeLayer(c));
    if (this._shapes.delete(l)) this._dirty = true;
    const ms = this._marks.get(l); if (ms) { for (const m of ms) m.remove(); this._marks.delete(l); }
    if (l.__glImg) { const id = l.__glImg; if (this.gl.getLayer(id)) this.gl.removeLayer(id); if (this.gl.getSource(id)) this.gl.removeSource(id); l.__glImg = null; }
    if (l.__glMove) l.off('move', l.__glMove);
    l._map = null; this._kick();
    l.fire && l.fire('remove');   // Leaflet zamyka wtedy podpisy warstwy
    return this;
  }
  hasLayer(l) { return this._layers.has(l); }
  openPopup(p) {
    this.closePopup();
    const o = p.options || {}, c = p._content, html = typeof c === 'function' ? c(p) : c;
    this._popup = new maplibregl.Popup({ className: 'leaflet-popup ' + (o.className || ''), maxWidth: (o.maxWidth || 300) + 'px', closeButton: o.closeButton !== false, offset: 8 })
      .setLngLat(coord(p.getLatLng())).setHTML(typeof html === 'string' ? html : '').addTo(this.gl);
    if (html && typeof html !== 'string') this._popup.setDOMContent(html);
    const el = this._popup.getElement(); p._container = el; p._map = this;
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
  /* ---------- znaczniki HTML (divIcon) i podpisy ---------- */
  _marker(l) {
    if (!this._layers.has(l)) return;
    const old = this._marks.get(l); if (old && old[0] && old[0]._mesarMarker) { old[0].setLngLat(coord(l.getLatLng())); return; }
    const o = l.options || {}, ic = (o.icon && o.icon.options) || {}, el = document.createElement('div');
    el.className = 'leaflet-marker-icon ' + (ic.className || '') + (o.interactive === false ? '' : ' leaflet-interactive');
    if (ic.html != null) { if (typeof ic.html === 'string') el.innerHTML = ic.html; else el.appendChild(ic.html); }
    const sz = ic.iconSize ? L.point(ic.iconSize) : null, an = ic.iconAnchor ? L.point(ic.iconAnchor) : sz ? sz.divideBy(2) : L.point(0, 0);
    if (sz) { el.style.width = sz.x + 'px'; el.style.height = sz.y + 'px'; }
    if (o.zIndexOffset) el.style.zIndex = String(1000 + o.zIndexOffset);
    const m = new maplibregl.Marker({ element: el, anchor: 'top-left', offset: [-an.x, -an.y], draggable: !!o.draggable, pitchAlignment: 'viewport', rotationAlignment: 'viewport' }).setLngLat(coord(l.getLatLng())).addTo(this.gl);
    m._mesarMarker = true;
    if (o.interactive !== false) el.addEventListener('click', (ev) => { this._markClick = performance.now(); ev.stopPropagation(); const lt = m.getLngLat(); l.fire('click', { latlng: L.latLng(lt.lat, lt.lng), originalEvent: ev, target: l }, true); });
    if (o.draggable) {
      m.on('drag', () => { const lt = m.getLngLat(); l._latlng = L.latLng(lt.lat, lt.lng); l.fire('drag', { latlng: l._latlng, target: l }); });
      m.on('dragend', () => { const lt = m.getLngLat(); l._latlng = L.latLng(lt.lat, lt.lng); this._markClick = performance.now(); l.fire('dragend', { target: l }); });
    }
    if (o.interactive !== false) {
      el.addEventListener('mouseenter', (ev) => { const lt = m.getLngLat(); l.fire('mouseover', { latlng: L.latLng(lt.lat, lt.lng), originalEvent: ev, target: l }); });
      el.addEventListener('mouseleave', (ev) => { const lt = m.getLngLat(); l.fire('mouseout', { latlng: L.latLng(lt.lat, lt.lng), originalEvent: ev, target: l }); });
    }
    if (old) for (const x of old) x.remove();
    this._marks.set(l, [m]);
  }
  _tip(owner, t, at, ret) {
    const o = t.options || {};
    let pos = at;
    if (!pos) { try { pos = owner.getBounds ? owner.getBounds().getCenter() : owner.getLatLng(); } catch { return null; } }
    const dir = o.direction || 'auto', off = o.offset ? L.point(o.offset) : L.point(0, 0), el = document.createElement('div');
    const d = dir === 'auto' ? 'right' : dir;
    el.className = `leaflet-tooltip leaflet-tooltip-${d} ${o.className || ''}`;
    const c = t._content; el.innerHTML = typeof c === 'function' ? c(t._source || owner) : (c ?? '');
    const anchor = { top: 'bottom', bottom: 'top', left: 'right', right: 'left', center: 'center' }[d] || 'left';
    const extra = { top: [0, -8], bottom: [0, 8], left: [-8, 0], right: [8, 0], center: [0, 0] }[d] || [0, 0];
    const m = new maplibregl.Marker({ element: el, anchor, offset: [off.x + extra[0], off.y + extra[1]], pitchAlignment: 'viewport', rotationAlignment: 'viewport' }).setLngLat(coord(pos)).addTo(this.gl);
    el.style.pointerEvents = o.interactive ? '' : 'none';
    if (ret) return m;
    const list = this._marks.get(owner) || []; list.push(m); this._marks.set(owner, list);
    return m;
  }
  _image(l) {
    if (!this._ready) { this.gl.once('load', () => this._image(l)); return; }
    if (!this._layers.has(l)) return;
    const b = l.getBounds(), id = 'img-' + (l.__glId ||= ++seq); l.__glImg = id;
    if (this.gl.getSource(id)) return;
    this.gl.addSource(id, { type: 'image', url: l._url, coordinates: [[b.getWest(), b.getNorth()], [b.getEast(), b.getNorth()], [b.getEast(), b.getSouth()], [b.getWest(), b.getSouth()]] });
    this.gl.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': l.options.opacity ?? 1, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } }, 's-fill');
  }
}
export const glMap = (el, opts) => new GLMap(el, opts);
