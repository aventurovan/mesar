"""Makieta: model wędrówki na „wirtualnych osobach” (14.12.2026). Prawdziwa aplikacja (demo akcji, syntetyczny teren
jak w plan2_test: ciek 600 m na wschód = bariera, droga wschód–zachód), na niej narysowana mapa cieplna, przykładowe trasy,
legenda i karta „Model wędrówki” w panelu Plan. Wartości pokazowe — modelu jeszcze nie ma. Full HD, dzień i noc."""
import http.server, threading, functools, os, math, json, time
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', '..', '..', 'app', 'www')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
LAT, LON = 49.785, 19.0513
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def shard(x, y):
    xs = np.arange(N) + x * N; lon = xs / WORLD * 360 - 180
    elev = np.full((N, N), 4000, dtype='<i2') + (np.arange(N)[:, None] // 4).astype('<i2')
    cover = np.ones((N, N), dtype='u1'); m = np.abs(lon - STREAM_LON) * 111320 * K < 18; cover[:, m] = 3
    return b'MST1' + b'\0' * 12 + elev.tobytes() + cover.tobytes()
def route(r):
    u = r.request.url
    if u.endswith('/teren/manifest.json'):
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'tiles': [f'{x}_{y}' for x in range(2255, 2275) for y in range(1383, 1402)]}))
    if '/teren/' in u and u.endswith('.bin'):
        x, y = map(int, u.rsplit('/', 1)[1][:-4].split('_')); return r.fulfill(status=200, content_type='application/octet-stream', body=shard(x, y))
    if '/osm/bariery_' in u:
        c = [[STREAM_LON + 0.00001 * (i % 2), LAT - 0.03 + i * 0.002] for i in range(31)]
        d = [[LON - 0.03 + i * 0.002, LAT + 0.0005] for i in range(31)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'d': [sum(d, [])], 'c': [sum(c, [])]}))
    return r.fallback()

HEAT_JS = r"""
({ LAT, LON, STREAM }) => {
  const map = window.__mesarMap(), box = map.getContainer().getBoundingClientRect(), K = Math.cos(LAT * Math.PI / 180);
  const pt = (e, n) => map.latLngToContainerPoint({ lat: LAT + n / 111320, lng: LON + e / (111320 * K) });
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const dist = () => Math.min(5200, 1600 * Math.exp(0.75 * gauss()));
  const ROAD = 55, EB = 580, agents = [], trails = [];
  for (let i = 0; i < 5000; i++) {
    const u = rnd(), path = [[0, 0]]; let e = 0, n = 0;
    if (u < 0.40) { const d = dist(), dir = rnd() < 0.68 ? -1 : 1; n = ROAD + gauss() * 12; path.push([0, ROAD]); e = Math.max(-5000, Math.min(EB, dir * Math.max(80, d - ROAD))); path.push([e, n]); }
    else if (u < 0.60) { e = EB - Math.abs(gauss()) * 25; n = gauss() * 420; path.push([e * 0.5, n * 0.3 + gauss() * 60], [e, n]); }
    else if (u < 0.75) { const a = rnd() * 2 * Math.PI, d = dist() * 0.8; e = Math.cos(a) * d; n = Math.sin(a) * d; if (e > EB) { const k = EB / e; e = EB; n *= k; } path.push([e, n]); }
    else if (u < 0.90) { for (let j = 0; j < 6; j++) { e += gauss() * 160; n += gauss() * 160; if (e > EB) e = EB - 10; path.push([e, n]); } }
    else { e = gauss() * 60; n = gauss() * 60; path.push([e, n]); }
    agents.push([e, n]); if (i % 125 === 0) trails.push(path);
  }
  const cv = document.createElement('canvas'); cv.id = 'mkHeat'; cv.width = box.width; cv.height = box.height;
  Object.assign(cv.style, { position: 'fixed', left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px', pointerEvents: 'none', zIndex: 450 });
  const off = document.createElement('canvas'); off.width = box.width; off.height = box.height; const o = off.getContext('2d');
  o.globalCompositeOperation = 'lighter';
  for (const [e, n] of agents) { const p = pt(e, n), g = o.createRadialGradient(p.x, p.y, 0, p.x, p.y, 16); g.addColorStop(0, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); o.fillStyle = g; o.fillRect(p.x - 16, p.y - 16, 32, 32); }
  const im = o.getImageData(0, 0, box.width, box.height), d = im.data;
  const stops = [[0, [255, 236, 120]], [0.35, [255, 170, 0]], [0.7, [240, 70, 20]], [1, [170, 0, 40]]];
  const col = (t) => { for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (t - a) / (b - a); return ca.map((v, k) => v + (cb[k] - v) * f); } return stops[3][1]; };
  let mx = 0; for (let i = 3; i < d.length; i += 4) mx = Math.max(mx, d[i]); mx /= 255;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.035) { d[i + 3] = 0; continue; } const t = Math.min(1, Math.pow(a / (0.75 * mx), 0.7)); const c = col(t); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.round(255 * Math.min(0.72, 0.12 + t * 0.7)); }
  const ctx = cv.getContext('2d'); ctx.putImageData(im, 0, 0);
  ctx.lineWidth = 1.2; ctx.strokeStyle = document.documentElement.dataset.theme === 'dzien' ? 'rgba(90,40,140,.55)' : 'rgba(220,190,255,.6)'; ctx.setLineDash([4, 3]);
  for (const t of trails) { ctx.beginPath(); t.forEach(([e, n], j) => { const p = pt(e, n); j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }); ctx.stroke(); }
  ctx.setLineDash([]);
  const lab = (e, n, txt) => { const p = pt(e, n); ctx.font = '600 13px Inter, system-ui'; const w = ctx.measureText(txt).width + 14; ctx.fillStyle = 'rgba(20,20,20,.82)'; ctx.fillRect(p.x - w / 2, p.y - 12, w, 24); ctx.fillStyle = '#ffd400'; ctx.fillText(txt, p.x - w / 2 + 7, p.y + 5); };
  lab(-900, ROAD + 110, '1 · droga na zachód · 24%'); lab(EB + 230, -330, '2 · brzeg cieku · 17%'); lab(-200, -230, '3 · przy domu · 10%');
  document.body.appendChild(cv);
  const lg = document.createElement('div'); lg.id = 'mkLeg';
  lg.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px"><b>Model wędrówki</b><span class="muted">5000 osób · 4 h 35 min</span></div>
    <div style="height:10px;border-radius:5px;margin:8px 0 4px;background:linear-gradient(90deg,rgba(255,236,120,.5),#ffaa00,#f04614,#aa0028)"></div>
    <div style="display:flex;justify-content:space-between" class="muted"><span>mało osób</span><span>dużo osób</span></div>
    <div style="display:flex;gap:6px;margin-top:8px"><span class="chipsel on">Mapa cieplna</span><span class="chipsel on">Przykładowe trasy</span><span class="chipsel">Pierścienie</span></div>`;
  Object.assign(lg.style, { position: 'fixed', left: (box.left + 12) + 'px', bottom: '74px', width: '400px', padding: '10px 12px', zIndex: 460, background: 'var(--surf)', color: 'var(--text)', border: '1px solid var(--bord)', borderRadius: '10px', fontSize: '13px', boxShadow: '0 4px 16px rgba(0,0,0,.25)' });
  document.body.appendChild(lg);
  return [agents.length, trails.length];
}
"""
CARD = """<div class="card pl1" id="mkCard" style="border-color:var(--acc)">
 <div class="row between"><b class="t12 caps" style="color:var(--acc)">Model wędrówki</b><span class="t12 muted">policzono 10:41 · 3,2 s · offline</span></div>
 <div class="t13">5000 wirtualnych osób · <b>demencja · mężczyzna · pieszo</b> · 4 h 35 min od zaginięcia</div>
 <div class="t12 muted">Teren MeSAR: nachylenie, las, drogi, ścieżki i cieki BDOT10k; ciek na wschodzie jako bariera. Odległości dopasowane do pierścieni Grampian.</div>
 <div class="sec" style="margin:4px 0 0">Zachowania (z kategorii)</div>
 __BARS__
 <div class="row between" style="margin-top:2px"><span class="t12 muted">Udziały można zmienić po wywiadzie.</span><button class="lnk">Zmień udziały</button></div>
 <div class="sec" style="margin:4px 0 0">Gdzie najwięcej osób</div>
 <div class="t13" style="display:grid;grid-template-columns:18px 1fr auto;gap:3px 6px"><b>1</b><span>Droga na zachód, 0,4–1,2 km od PLS</span><b>24%</b><b>2</b><span>Brzeg cieku na wschodzie, 0,5–0,6 km</span><b>17%</b><b>3</b><span>Przy domu, do 150 m</span><b>10%</b></div>
 <div class="t12" style="color:var(--ok)">✓ Zgodność z pierścieniami: 25% 0,6 km · 50% 1,6 km · 75% 5,1 km (stat. 5,3) · 95% 9,4 km (stat. 10)</div>
 <div class="row" style="gap:8px;margin-top:4px"><button class="btn small">Przelicz</button><button class="btn small primary" style="background:var(--acc);color:var(--on-acc);border-color:var(--acc)">Użyj jako POA</button><button class="btn small">Średnia</button></div>
 <div class="t12 muted">To hipoteza, nie wynik: teren decyduje, którędy ludzie idą, statystyka — jak daleko. Zawsze łącz z wywiadem i ustaleniami Policji.</div>
</div>"""
BARS = [('Idzie drogą lub ścieżką', 40), ('Staje przy barierze (ciek, rów, płot)', 20), ('Idzie prosto w jednym kierunku', 15), ('Błądzi', 15), ('Zostaje w miejscu', 10)]
bars = ''.join(f'<div style="display:grid;grid-template-columns:1fr 90px 34px;gap:8px;align-items:center" class="t13"><span>{n}</span><span style="height:8px;border-radius:4px;background:var(--surf2);overflow:hidden"><span style="display:block;height:100%;width:{v * 2.5}%;background:var(--acc)"></span></span><b style="text-align:right">{v}%</b></div>' for n, v in BARS)
CARD = CARD.replace('__BARS__', bars)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.route('**/*', route)
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8797/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    t3 = time.localtime(time.time() - 4.58 * 3600)
    c.evaluate(f"""() => {{ const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{{}}'); w.lkp = {{ lat: {LAT}, lon: {LON} }}; w.kiedy = 'dziś {t3.tm_hour:02d}:{t3.tm_min:02d}'; w.profile = 'demencja'; w.plec = 'M'; w.transport = 'pieszo'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }}""")
    c.reload(); c.wait_for_timeout(6000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent)?.click()"); c.wait_for_timeout(1200)
    c.evaluate("document.querySelector('#drCam button')?.click()")
    c.click('.rail [data-go="plan"]'); c.wait_for_selector('#plTheo', timeout=8000)
    c.click('#plTheo'); c.wait_for_selector('text=Zasięg marszu', timeout=60000); c.wait_for_timeout(800)
    c.evaluate(f"window.__mesarMap().setView({{lat:{LAT}+0.001,lng:{LON}-0.004}}, 14)"); c.wait_for_timeout(1500)
    for theme in ('dzien', 'noc'):
        cur = c.evaluate("document.documentElement.dataset.theme")
        if cur != theme:
            c.evaluate("[...document.querySelectorAll('button')].find(b => /☾|☀/.test(b.textContent) && b.offsetParent)?.click()"); c.wait_for_timeout(1500)
        c.evaluate("document.getElementById('mkHeat')?.remove(); document.getElementById('mkLeg')?.remove(); document.getElementById('mkCard')?.remove()")
        c.evaluate("(h) => { const s = document.querySelector('#plside'); const first = s.querySelector('.card'); first.insertAdjacentHTML('afterend', h); s.scrollTop = 0; }", CARD)
        # POA: przycisk „Wędrówka” obok Model / Konsensus / Ręcznie
        c.evaluate("""() => { const sg = [...document.querySelectorAll('#plside .segm')].find(x => /Konsensus/.test(x.textContent)); if (!sg) return; const bt = [...sg.querySelectorAll('button')]; bt.forEach(x => x.classList.remove('on')); const w = bt[0].cloneNode(true); w.textContent = 'Wędrówka'; w.classList.add('on'); bt[0].after(w); }""")
        n = c.evaluate(HEAT_JS, {'LAT': LAT, 'LON': LON, 'STREAM': STREAM_LON})
        c.wait_for_timeout(400)
        c.screenshot(path=os.path.join(HERE, f'wedrowka-{theme}.png'))
        print(theme, n)
    b.close()
srv.shutdown()
