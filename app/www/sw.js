/* MeSAR — service worker wersji przeglądarkowej (PWA na komputerze dowódcy).
 * Pliki aplikacji z pamięci (działa bez internetu), w tle pobiera nowszą wersję.
 * Kafelki map i dane IMGW idą osobno (mapy: IndexedDB w maps.js). */
const VERSION = 'mesar-dev';   // workflow wpisuje tu numer wersji
const FILES = ['./', './index.html', './manifest.webmanifest', './icon.png', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './css/app.css', './vendor/leaflet.css', './vendor/leaflet.js', './vendor/capacitor-core.js', './vendor/bluetooth-le.js',
  './js/app.js', './js/dialog.js', './js/archive.js', './js/forest.js', './js/tour.js', './js/plandemo.js', './js/ble.js', './js/carlink.js', './js/demo.js', './js/export.js', './js/gps.js', './js/imgw.js', './js/maps.js', './js/net.js', './js/notify.js', './js/config.js',
  './js/protocol.js', './js/radiocfg.js', './js/pulpit.js', './js/symbols.js', './js/teren.js', './js/outbox.js', './js/sync.js', './js/ext.js', './js/compass.js', './js/steep.js', './js/mapstyle.js',
  './img/mapy/bdot.jpg', './img/mapy/bdotd.jpg', './img/mapy/topo.jpg', './img/mapy/photo.jpg', './img/mapy/osm.jpg', './img/mapy/tur.jpg', './img/mapy/none.svg', './js/glmap.js', './vendor/maplibre-gl.js', './vendor/maplibre-gl.css', './vendor/leaflet-maplibre-gl.js', './vendor/pmtiles.js', './vendor/jsQR.js', './js/gosc.js', './js/stan.js', './js/zmiany.js', './js/archsync.js', './vendor/protomaps-basemaps.js', './vendor/glyphs/Noto Sans Regular/0-255.pbf', './vendor/glyphs/Noto Sans Regular/256-511.pbf', './vendor/glyphs/Noto Sans Regular/8192-8447.pbf', './vendor/glyphs/Noto Sans Medium/0-255.pbf', './vendor/glyphs/Noto Sans Medium/256-511.pbf', './vendor/glyphs/Noto Sans Medium/8192-8447.pbf', './vendor/glyphs/Noto Sans Italic/0-255.pbf', './vendor/glyphs/Noto Sans Italic/256-511.pbf', './vendor/glyphs/Noto Sans Italic/8192-8447.pbf', './js/sar.js', './js/cmdsig.js', './js/cwiczenie.js', './js/cwsim.js', './js/cwteren.js', './js/cmdkey.js', './vendor/noble-ed25519.js', './js/diag.js', './js/sarproto.js', './js/session.js', './js/util.js', './js/isrid.js', './js/photos.js', './js/drones.js', './js/dronview.js', './js/wxmap.js', './js/bsp.js', './js/plugin.js', './js/plan.js', './js/wywiad.js', './js/wedrowka.js', './js/podraster.js', './js/bts.js', './vendor/dji-log-parser.js', './js/meteo.js', './js/hypo.js', './js/saria.js', './js/account.js', './js/guests.js', './js/osm.js', './js/maptools.js', './js/routes.js', './js/geosearch.js', './js/screens.js', './js/chat.js', './js/worktime.js', './js/replay.js', './js/handover.js', './js/voice.js', './js/scrwire.js', './js/ekran.js', './ekran.html', './vendor/qrcode.js',
  './vendor/fonts/inter-latin-400-normal.woff2', './vendor/fonts/inter-latin-600-normal.woff2', './vendor/fonts/inter-latin-700-normal.woff2', './vendor/fonts/inter-latin-800-normal.woff2',
  './vendor/fonts/inter-latin-ext-400-normal.woff2', './vendor/fonts/inter-latin-ext-600-normal.woff2', './vendor/fonts/inter-latin-ext-700-normal.woff2', './vendor/fonts/inter-latin-ext-800-normal.woff2'];
const UNIQUE = [...new Set(FILES)];
/* instalacja nie może się wywrócić przez jeden plik — każdy osobno (Cache.addAll odrzuca całość przy duplikacie albo błędzie) */
/* 15.12.2026: bez samoczynnego skipWaiting — nowa wersja czeka, aż strona sama ją przyjmie (poza akcją i bez radia, albo przyciskiem
   „Odśwież” na pasku), żeby nie przeładować aplikacji dowódcy w trakcie akcji i nie zerwać połączenia z radiem */
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => Promise.all(UNIQUE.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))); });
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
/* 20.12.2026 (noc): po włączeniu nowej wersji service worker sam przeładowuje WSZYSTKIE otwarte karty aplikacji (także te ze starym kodem,
   które same by się nie przeładowały). Karty z różnymi wersjami kodu dzielą dane i psuły je sobie nawzajem (zakończona akcja wracała).
   Tylko przy podmianie wersji — przy pierwszej instalacji nic nie przeładowujemy. */
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(async (k) => {
  const stare = k.filter((x) => x !== VERSION && !x.startsWith('mesar-g-') && !/^mesar-(osm|teren)/.test(x) && x.startsWith('mesar-'));
  await Promise.all(k.filter((x) => x !== VERSION && !x.startsWith('mesar-g-')).map((x) => caches.delete(x)));
  await self.clients.claim();
  /* BEZ czekania na przeładowanie kart: dopóki trwa „activate”, przeglądarka wstrzymuje wszystkie zapytania stron — czekanie tutaj
     na ich przeładowanie zawieszało aplikację na kilka minut (wersja d487eb2, poprawione w następnej). */
  if (stare.length) self.clients.matchAll({ type: 'window' }).then((cs) => { for (const c of cs) c.navigate(c.url).catch(() => {}); }).catch(() => {});
})); });
/* 15.12.2026: pliki tej wersji od razu z pamięci (start bez czekania na słabe LTE); wersja zmienia się tylko przez nowy
   service worker, więc pliki z różnych wydań nigdy się nie mieszają. Inne pliki — sieć, a bez sieci kopia z pamięci. */
const OWN = new Set(UNIQUE.map((f) => new URL(f, self.location).pathname));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  /* 20.12.2026 (noc): strumień radia bazy (/radio/strumien) to zapytanie, które nigdy się nie kończy. Gdy szło przez service workera,
     stara wersja nigdy nie była „bezczynna” i nowa nie mogła się włączyć (aplikacja z serwera bazy zostawała ze starym kodem),
     a kopia odpowiedzi rosła bez końca w pamięci. Zapytania do usług serwera idą więc prosto do sieci, bez udziału service workera. */
  if (/^\/(radio|auth|admin|net|tiles|api)\//.test(u.pathname)) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && OWN.has(u.pathname)) return hit;
    const net = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    return hit ? net.catch(() => hit) : net;
  }));
});
