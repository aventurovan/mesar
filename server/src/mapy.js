/* MeSAR — sterowanie mapą wektorową BDOT10k na serwerze (Ustawienia → Mapy, administrator).
 *   GET    /mapy/woj          (dowódca+)  → { woj: {kod: wpis z manifestu}, runs: [{woj, status, conclusion, url, at}], can }
 *   POST   /mapy/woj/<kod>    (admin)     → uruchamia workflow „Mapa BDOT10k na serwer” i „Wysokość NMT na serwer” dla województwa (GitHub API)
 *   POST   /mapy/woj/<kod>/usun (admin)   → usuwa pliki województwa z R2 i wpis z manifestu
 * Sekrety Workera: GH_ACTIONS_TOKEN (token GitHub z prawem Actions: read/write do repozytorium), GH_REPO (np. aventurovan/mesar). */
import { corsHeaders } from './auth.js';

const WOJ_RE = /^\/mapy\/woj(?:\/(\d{2})(\/usun)?)?$/;
const WOJ = ['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '24', '26', '28', '30', '32'];
const WF = 'bdot.yml', WF_NMT = 'nmt.yml';
// prostokąty województw — jak WOJ_BBOX w tools/tiles/nmt.py (paczki wysokości z12 liczone z prostokąta)
const WOJ_BBOX = { '02': [14.8, 50.1, 17.8, 51.85], '04': [17.2, 52.3, 19.8, 53.8], '06': [21.6, 50.25, 24.15, 52.3], '08': [14.5, 51.35, 16.45, 53.15],
  '10': [18.05, 50.85, 20.7, 52.4], '12': [19.05, 49.15, 21.45, 50.55], '14': [19.25, 51.0, 23.15, 53.5], '16': [16.9, 49.95, 18.75, 51.2],
  '18': [21.1, 49.0, 23.6, 50.85], '20': [21.55, 52.25, 23.95, 54.45], '22': [16.7, 53.45, 19.7, 54.85], '24': [18.0, 49.35, 19.98, 51.1],
  '26': [19.7, 50.15, 21.9, 51.35], '28': [19.1, 53.1, 22.9, 54.5], '30': [15.75, 51.05, 19.1, 53.7], '32': [14.1, 52.6, 17.0, 54.6] };
const t12 = (lon, lat) => { const n = 4096, r = (lat * Math.PI) / 180; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)]; };
function shards(w) { const [a, b, c, d] = WOJ_BBOX[w], [x0, y0] = t12(a, d), [x1, y1] = t12(c, b), out = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(`12-${x}-${y}`); return out; }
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
    const man = await manifest(env), nmtO = await env.TILES.get('tiles/nmt/manifest.json'), nmt = nmtO ? await nmtO.json() : { woj: {} };
    let runs = [];
    if (env.GH_ACTIONS_TOKEN) {
      for (const [wf, kind] of [[WF, 'bdot'], [WF_NMT, 'nmt']]) {
        const r = await gh(env, `/actions/workflows/${wf}/runs?per_page=40`);
        if (r.ok) runs.push(...((await r.json()).workflow_runs || []).map((x) => ({ kind, woj: ((x.display_title || '').match(/\b(\d{2})\b/) || [])[1] || '', status: x.status, conclusion: x.conclusion, url: x.html_url, at: x.created_at })));
      }
      runs.sort((a, b) => (a.at < b.at ? 1 : -1));
    }
    return json({ woj: man.woj || {}, nmt: nmt.woj || {}, runs, can: !!env.GH_ACTIONS_TOKEN }, 200, ch);
  }
  if (req.method !== 'POST' || !m[1] || !WOJ.includes(m[1])) return json({ error: 'bad_request' }, 400, ch);
  const w = m[1];
  if (m[2]) {   // usunięcie województwa
    const man = await manifest(env), e = (man.woj || {})[w];
    if (e) { for (const p of e.parts || []) await env.TILES.delete(`tiles/bdot/${p.file}`); delete man.woj[w]; }
    await env.TILES.delete(`tiles/bdot/raport-${w}.json`);
    await env.TILES.put('tiles/bdot/manifest.json', JSON.stringify(man), { httpMetadata: { contentType: 'application/json' } });
    // wysokość: paczki z prostokąta województwa, oprócz tych, które leżą też w innym zbudowanym województwie
    const nO = await env.TILES.get('tiles/nmt/manifest.json'), nm = nO ? await nO.json() : { woj: {} };
    if (nm.woj && nm.woj[w]) {
      const keep = new Set(Object.keys(nm.woj).filter((k) => k !== w).flatMap(shards));
      for (const s of shards(w)) if (!keep.has(s)) await env.TILES.delete(`tiles/nmt/${s}.pmtiles`);
      delete nm.woj[w];
      await env.TILES.put('tiles/nmt/manifest.json', JSON.stringify(nm), { httpMetadata: { contentType: 'application/json' } });
    }
    return json({ ok: true }, 200, ch);
  }
  if (!env.GH_ACTIONS_TOKEN) return json({ error: 'no_token', message: 'Brak tokenu GitHub na serwerze (sekret GH_ACTIONS_TOKEN).' }, 503, ch);
  for (const wf of [WF, WF_NMT]) {   // mapa BDOT10k i wysokość NMT razem
    const r = await gh(env, `/actions/workflows/${wf}/dispatches`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref: 'main', inputs: { woj: w } }) });
    if (r.status !== 204) return json({ error: 'github', message: `GitHub odpowiedział ${r.status} (${wf})` }, 502, ch);
  }
  return json({ ok: true }, 200, ch);
}
