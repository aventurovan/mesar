/* Źródło PMTiles z kosza R2 dla Workera. Małe odczyty (nagłówek i katalogi paczki, do 512 kB) trzymamy w pamięci
 * podręcznej Cloudflare (caches.default) — nowy proces Workera nie czyta ich wtedy z R2 przy pierwszym kafelku
 * (pomiar 4.12.2026: pierwszy kafelek 0,3–0,8 s, kolejne 0,03 s). Klucz zawiera etag pliku: po wgraniu nowej paczki
 * stare wpisy przestają pasować same. */
const SMALL = 512 * 1024;
export class R2Source {
  constructor(bucket, key) { this.bucket = bucket; this.key = key; this.etag = null; }
  getKey() { return this.key; }
  async getBytes(offset, length, signal, etag) {
    const small = length <= SMALL, tag = etag || this.etag, head = offset === 0 && !tag;
    // nagłówek (offset 0, etag jeszcze nieznany): klucz bez etagu, krótko (10 min) — po wgraniu nowej paczki najwyżej 10 min starego nagłówka
    const ck = !small ? null : head ? new Request(`https://r2cache.mesar/${encodeURIComponent(this.key)}/head/${length}`) : tag ? new Request(`https://r2cache.mesar/${encodeURIComponent(this.key)}/${encodeURIComponent(tag)}/${offset}-${length}`) : null;
    if (ck) { const hit = await caches.default.match(ck); if (hit) { const t = hit.headers.get('x-etag') || tag; if (t) this.etag = t; return { data: await hit.arrayBuffer(), etag: t || undefined }; } }
    const o = await this.bucket.get(this.key, { range: { offset, length } });
    if (!o) throw new Error('missing');
    const data = await o.arrayBuffer(); this.etag = o.etag;
    if (small) await caches.default.put(head ? ck : new Request(`https://r2cache.mesar/${encodeURIComponent(this.key)}/${encodeURIComponent(o.etag)}/${offset}-${length}`),
      new Response(data, { headers: { 'cache-control': `public, max-age=${head ? 600 : 604800}`, 'x-etag': o.etag } })).catch(() => {});
    return { data, etag: o.etag };
  }
}
