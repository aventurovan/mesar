/* Bramka wersji web aplikacji (app.<domena>, Cloudflare Pages Functions).
 * Bez ważnej sesji (ciasteczko mesar_s z logowania na <domena>) przekierowuje na stronę logowania.
 * Aplikacja natywna (Android/iOS) ma pliki u siebie i tej bramki nie przechodzi. */
export async function onRequest(ctx) {
  const url = new URL(ctx.request.url);
  // ikony i manifest PWA bez logowania — iOS pobiera ikonę ekranu początkowego bez ciasteczka sesji
  if (/^\/(apple-touch-icon(-precomposed)?\.png|icon(-192|-512)?\.png|favicon\.ico|manifest\.webmanifest)$/.test(url.pathname)) return ctx.next();
  const host = url.hostname.endsWith('.pages.dev') ? 'mesar.pl' : url.hostname.replace(/^app\./, '');
  let status = 401;
  try {
    const r = await fetch(`https://api.${host}/auth/check`, { headers: { Cookie: ctx.request.headers.get('Cookie') || '' } });
    status = r.status;
  } catch { status = 503; }
  if (status === 204) {
    const res = await ctx.next();
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'private, no-cache');
    return out;
  }
  if (status === 503) return new Response('Serwer logowania jest chwilowo niedostępny. Spróbuj za chwilę.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return Response.redirect(`https://${host}/?next=app`, 302);
}
