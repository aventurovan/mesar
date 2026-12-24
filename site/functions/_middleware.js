/* Bramka strony mesar.pl (Cloudflare Pages Functions).
 * Strona logowania (/) i jej pliki są publiczne. /admin wymaga roli admin, /instrukcja/dowodca roli dowódcy, reszta /instrukcja — zalogowania.
 * Sesję sprawdza serwer api.<domena>/auth/check na podstawie ciasteczka mesar_s. */
const RULES = [
  [/^\/admin(\/|$)/, 'admin'],
  [/^\/instrukcja\/dowodca(\.html)?\/?$/, 'dowodca'],
  [/^\/instrukcja(\/|$)/, 'ratownik'],
];

export async function onRequest(ctx) {
  const url = new URL(ctx.request.url);
  let sciezka = url.pathname; try { sciezka = decodeURIComponent(sciezka); } catch { /* zły zapis procentowy — zostaje, jak jest */ }
  sciezka = sciezka.replace(/\/{2,}/g, '/').toLowerCase();   // „//admin”, „/%61dmin”, „/ADMIN” — ta sama reguła
  if (/^\/apk\/?$/.test(sciezka)) return Response.redirect('https://github.com/aventurovan/mesar/releases/download/apk-latest/MeSAR.apk', 302);   // stały krótki adres aplikacji na Androida
  const rule = RULES.find(([re]) => re.test(sciezka));
  if (!rule) return ctx.next();
  const host = url.hostname.endsWith('.pages.dev') ? 'mesar.pl' : url.hostname.replace(/^www\./, '');
  let status = 401;
  try {
    const r = await fetch(`https://api.${host}/auth/check?role=${rule[1]}`, { headers: { Cookie: ctx.request.headers.get('Cookie') || '' } });
    status = r.status;
  } catch { status = 503; }
  if (status === 204) {
    const res = await ctx.next();
    const out = new Response(res.body, res);
    out.headers.set('X-Frame-Options', 'SAMEORIGIN');   // obca strona nie osadzi aplikacji w ramce
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Cache-Control', 'private, no-store');
    return out;
  }
  if (status === 403) return new Response('Brak uprawnień do tej strony.', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return Response.redirect(`https://${host}/?next=${encodeURIComponent(url.pathname)}`, 302);
}
