/* MeSAR — sterowanie mapą wektorową BDOT10k na serwerze (Ustawienia → Mapy, administrator).
 *   GET    /mapy/woj          (dowódca+)  → { woj: {kod: wpis z manifestu}, runs: [{woj, status, conclusion, url, at}], can }
 *   POST   /mapy/woj/<kod>    (admin)     → uruchamia workflow „Mapa BDOT10k na serwer” dla województwa (GitHub API)
 *   POST   /mapy/woj/<kod>/usun (admin)   → usuwa pliki województwa z R2 i wpis z manifestu
 * Sekrety Workera: GH_ACTIONS_TOKEN (token GitHub z prawem Actions: read/write do repozytorium), GH_REPO (np. aventurovan/mesar). */
import { corsHeaders } from './auth.js';

const WOJ_RE = /^\/mapy\/woj(?:\/(\d{2})(\/usun)?)?$/;
const WOJ = ['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '24', '26', '28', '30', '32'];
const WF = 'bdot.yml';
const json = (o, status, h) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });

async function role(req, env, need) {
  const acc = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('main'));
  const h = new Headers(); for (const k of ['Cookie', 'Authorization']) if (req.headers.get(k)) h.set(k, req.headers.get(k));
  const r = await acc.fetch(new Request('https://x/auth/check?role=' + need, { headers: h }));
  return r.status;   // 204 ok · 401 brak sesji · 403 za niska rola
}
const gh = (env, path, init = {}) => fetch(`https://api.github.com/repos/${env.GH_REPO || 'aventurovan/mesar'}${path}`, {
  ...init, headers: { Authorization: `Bearer ${env.GH_ACTIONS_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'mesar-api', 'X-GitHub-Api-Version': '2022-11-28', ...(init.headers || {}) },
});
async function manifest(env) { const o = await env.TILES.get('tiles/bdot/manifest.json'); return o ? o.json() : { v: 1, woj: {} }; }

export async function mapyRoute(req, env, url) {
  const ch = corsHeaders(req, env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  const m = url.pathname.match(WOJ_RE);
  if (!m) return json({ error: 'not_found' }, 404, ch);
  const admin = req.method === 'POST';
  const st = await role(req, env, admin ? 'admin' : 'dowodca');
  if (st !== 204) return json({ error: st === 403 ? 'forbidden' : 'unauthorized', message: admin ? 'Mapami na serwerze steruje administrator.' : 'Zaloguj się jako dowódca.' }, st === 403 ? 403 : 401, ch);
  if (!env.TILES) return json({ error: 'no_r2', message: 'Brak kosza R2 na serwerze.' }, 503, ch);

  if (req.method === 'GET' && !m[1]) {
    const man = await manifest(env); let runs = [];
    if (env.GH_ACTIONS_TOKEN) {
      const r = await gh(env, `/actions/workflows/${WF}/runs?per_page=40`);
      if (r.ok) runs = ((await r.json()).workflow_runs || []).map((x) => ({ woj: ((x.display_title || '').match(/\b(\d{2})\b/) || [])[1] || '', status: x.status, conclusion: x.conclusion, url: x.html_url, at: x.created_at }));
    }
    return json({ woj: man.woj || {}, runs, can: !!env.GH_ACTIONS_TOKEN }, 200, ch);
  }
  if (req.method !== 'POST' || !m[1] || !WOJ.includes(m[1])) return json({ error: 'bad_request' }, 400, ch);
  const w = m[1];
  if (m[2]) {   // usunięcie województwa
    const man = await manifest(env), e = (man.woj || {})[w];
    if (e) { for (const p of e.parts || []) await env.TILES.delete(`tiles/bdot/${p.file}`); delete man.woj[w]; }
    await env.TILES.delete(`tiles/bdot/raport-${w}.json`);
    await env.TILES.put('tiles/bdot/manifest.json', JSON.stringify(man), { httpMetadata: { contentType: 'application/json' } });
    return json({ ok: true }, 200, ch);
  }
  if (!env.GH_ACTIONS_TOKEN) return json({ error: 'no_token', message: 'Brak tokenu GitHub na serwerze (sekret GH_ACTIONS_TOKEN).' }, 503, ch);
  const r = await gh(env, `/actions/workflows/${WF}/dispatches`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref: 'main', inputs: { woj: w } }) });
  if (r.status !== 204) return json({ error: 'github', message: `GitHub odpowiedział ${r.status}` }, 502, ch);
  return json({ ok: true }, 200, ch);
}
