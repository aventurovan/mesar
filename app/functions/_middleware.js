/* Bramka wersji web aplikacji (app.<domena>, Cloudflare Pages Functions).
 * Bez ważnej sesji (ciasteczko mesar_s z logowania na <domena>) przekierowuje na stronę logowania.
 * Aplikacja natywna (Android/iOS) ma pliki u siebie i tej bramki nie przechodzi. */
export async function onRequest(ctx) {
  const url = new URL(ctx.request.url);
  // ikony i manifest PWA bez logowania — iOS pobiera ikonę ekranu początkowego bez ciasteczka sesji
  if (/^\/(apple-touch-icon(-precomposed)?\.png|icon(-192|-512)?\.png|favicon\.ico|manifest\.webmanifest)$/.test(url.pathname)) return ctx.next();
  const host = url.hostname.endsWith('.pages.dev') ? 'mesar.pl' : url.hostname.replace(/^app\./, '');
  /* 21.12.2026: tylko jednoznaczne „brak sesji” (401 / 403) oznacza brak logowania. Każda inna odpowiedź (limit zapytań, błąd serwera)
     to chwilowa awaria — próbujemy drugi raz i oddajemy 503, a nie stronę logowania. Wcześniej przy pobieraniu nowej wersji (ponad 100
     plików naraz) pojedyncze pliki dostawały przekierowanie i przeglądarka zapisywała stronę logowania jako skrypt aplikacji. */
  let status = 503;
  for (let i = 0; i < 2 && status !== 204 && status !== 401 && status !== 403; i++) {
    try {
      const r = await fetch(`https://api.${host}/auth/check`, { headers: { Cookie: ctx.request.headers.get('Cookie') || '' } });
      status = r.status === 204 || r.status === 401 || r.status === 403 ? r.status : 503;
    } catch { status = 503; }
  }
  if (status === 204) {
    const res = await ctx.next();
    const out = new Response(res.body, res);
    out.headers.set('X-Frame-Options', 'SAMEORIGIN');   // obca strona nie osadzi aplikacji w ramce
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Cache-Control', 'private, no-cache');
    return out;
  }
  if (status === 503) return new Response('Serwer logowania jest chwilowo niedostępny. Spróbuj za chwilę.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  // przekierowanie na logowanie tylko dla strony; plik aplikacji (skrypt, styl, czcionka) dostaje 401 — strona logowania nie jest plikiem
  const dest = ctx.request.headers.get('Sec-Fetch-Dest') || '', strona = dest ? dest === 'document' || dest === 'iframe' : !/\.[a-z0-9]{2,5}$/i.test(url.pathname) || /\.html$/i.test(url.pathname);
  if (!strona) return new Response('Brak sesji — zaloguj się ponownie.', { status: 401, headers: { 'content-type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  return Response.redirect(`https://${host}/?next=app`, 302);
}
