/* Bramka demo MeSAR (demo.<domena>, Cloudflare Pages Functions, projekt mesar-demo).
 * Jeden wspólny PIN (sekret DEMO_PIN projektu Pages). Po poprawnym PIN-ie ciasteczko mesar_demo
 * z datą ważności podpisaną HMAC (klucz z PIN-u, więc zmiana PIN-u unieważnia wszystkie wejścia).
 * PIN nie daje dostępu do aplikacji ani serwera — demo działa bez łącza, na zmyślonych danych. */
const COOKIE = 'mesar_demo', TTL = 8 * 3600;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function sign(pin, exp) {
  const key = await crypto.subtle.importKey('raw', enc.encode('mesar-demo:' + pin), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(String(exp))));
}
function cookieVal(req) {
  const m = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)mesar_demo=([^;]+)/);
  return m ? m[1] : '';
}
async function valid(pin, v) {
  const [exp, sig] = v.split('.');
  if (!exp || !sig || +exp < Date.now() / 1000) return false;
  const good = await sign(pin, exp);
  if (good.length !== sig.length) return false;
  let d = 0; for (let i = 0; i < good.length; i++) d |= good.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0;
}
const page = (err) => new Response(`<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MeSAR — demo</title><meta name="robots" content="noindex">
<style>
html,body{margin:0;height:100%;background:#0b1118;color:#e6edf3;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{display:flex;align-items:center;justify-content:center}
form{width:min(360px,90vw);background:#121a24;border:1px solid #243244;border-radius:14px;padding:28px}
h1{margin:0 0 6px;font-size:22px}p{margin:0 0 18px;color:#9fb0c3;font-size:14px}
input{width:100%;box-sizing:border-box;font-size:24px;letter-spacing:.3em;text-align:center;padding:12px;border-radius:10px;border:1px solid #33465d;background:#0b1118;color:#fff}
button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:10px;background:#e8590c;color:#fff;font-size:16px;font-weight:600;cursor:pointer}
.e{color:#ff8a80;margin-top:12px;font-size:14px;min-height:1em}a{color:#9fb0c3}
</style></head><body><form method="post" action="/">
<h1>Demo MeSAR</h1><p>Pięciominutowa akcja poszukiwawcza z samouczkiem. Wpisz PIN, który otrzymałeś.</p>
<input name="pin" type="password" inputmode="numeric" autocomplete="off" autofocus required aria-label="PIN">
<button>Obejrzyj demo</button><div class="e">${err ? 'Nieprawidłowy PIN.' : ''}</div>
<p style="margin:14px 0 0"><a href="https://mesar.pl/">← mesar.pl</a></p></form></body></html>`,
  { status: err ? 401 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequest(ctx) {
  const pin = (ctx.env.DEMO_PIN || '').trim();
  if (!pin) return new Response('Demo jest chwilowo wyłączone.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const req = ctx.request;
  if (await valid(pin, cookieVal(req))) {
    const res = await ctx.next();
    const out = new Response(res.body, res);
    out.headers.set('X-Frame-Options', 'SAMEORIGIN');   // obca strona nie osadzi aplikacji w ramce
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Cache-Control', 'private, no-cache');
    return out;
  }
  if (req.method === 'POST') {
    await new Promise((r) => setTimeout(r, 400)); // spowalnia zgadywanie
    let got = '';
    try { got = String((await req.formData()).get('pin') || '').trim(); } catch {}
    if (got && got === pin) {
      const exp = Math.floor(Date.now() / 1000) + TTL;
      return new Response(null, { status: 303, headers: {
        Location: '/', 'Set-Cookie': `${COOKIE}=${exp}.${await sign(pin, exp)}; Path=/; Max-Age=${TTL}; HttpOnly; Secure; SameSite=Lax`,
      } });
    }
    return page(true);
  }
  return page(false);
}
