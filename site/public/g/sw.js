/* MeSAR — strona gościa (/g/): powłoka strony w pamięci telefonu, żeby otworzyła się bez zasięgu (20.12.2026, etap 2).
 * Strona: najpierw sieć (świeża wersja), bez sieci — kopia. Biblioteka mapy, czcionki, ikona: kopia, w tle odświeżenie.
 * Kafle mapy i zapytania do serwera gości NIE idą przez ten plik — kafle trzyma sama strona (Cache API „mesar-g-kafle”). */
const C = 'mesar-g-v1';
const SHELL = ['./', 'leaflet.js', 'leaflet.css', '/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('mesar-g-v') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(C);
      try {
        const r = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(() => no(new Error('wolno')), 5000))]);
        if (r.ok) c.put('./', r.clone());
        return r;
      } catch { return (await c.match('./')) || Response.error(); }
    })());
    return;
  }
  if (!/\/g\/leaflet\.(js|css)$|^\/fonts\/|^\/icon-192\.png$/.test(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(e.request);
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  })());
});
