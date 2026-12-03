/* MeSAR — service worker wersji przeglądarkowej (PWA na komputerze dowódcy).
 * Pliki aplikacji z pamięci (działa bez internetu), w tle pobiera nowszą wersję.
 * Kafelki map i dane IMGW idą osobno (mapy: IndexedDB w maps.js). */
const VERSION = 'mesar-dev';   // workflow wpisuje tu numer wersji
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.png', './icon-192.png', './icon-512.png',
  './css/app.css', './vendor/leaflet.css', './vendor/leaflet.js', './vendor/capacitor-core.js', './vendor/bluetooth-le.js',
  './js/app.js', './js/ble.js', './js/carlink.js', './js/demo.js', './js/export.js', './js/gps.js', './js/imgw.js', './js/maps.js', './js/net.js', './js/config.js',
  './js/protocol.js', './js/sar.js', './js/sarproto.js', './js/session.js', './js/util.js', './js/isrid.js', './js/photos.js', './js/drones.js', './js/meteo.js', './js/hypo.js', './js/isrid.js', './js/saria.js', './js/account.js', './js/guests.js', './js/osm.js', './js/maptools.js', './js/routes.js', './js/screens.js', './js/scrwire.js', './js/ekran.js', './ekran.html', './vendor/qrcode.js',
  './vendor/fonts/inter-latin-400-normal.woff2', './vendor/fonts/inter-latin-600-normal.woff2', './vendor/fonts/inter-latin-700-normal.woff2', './vendor/fonts/inter-latin-800-normal.woff2',
  './vendor/fonts/inter-latin-ext-400-normal.woff2', './vendor/fonts/inter-latin-ext-600-normal.woff2', './vendor/fonts/inter-latin-ext-700-normal.woff2', './vendor/fonts/inter-latin-ext-800-normal.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
