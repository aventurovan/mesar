"""Pomiar płynności mapy 3D (dowódca, demo Bielska): klatki na sekundę podczas obrotu kamery, długie zadania JS,
liczba tworzonych elementów strony (znaczniki). Uruchom przed i po zmianie: python3 tests/perf_3d.py [etykieta]"""
import http.server, threading, functools, os, re, sys, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8845), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
INIT = INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true'); localStorage.setItem('mesar.theme', '\"noc\"'); ")
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    c = br.new_page(viewport={'width': 1920, 'height': 1080}); errs = []
    c.on('pageerror', lambda e: errs.append(str(e) + ' ' + (e.stack or '')[:600]))
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=204))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8845/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('[data-go="@mapa"]'); c.wait_for_timeout(1500)
    c.evaluate("window.mesarMap.set3D(true)"); c.wait_for_timeout(2500)
    cdp = c.context.new_cdp_session(c); cdp.send('Performance.enable')
    met = lambda: {m['name']: m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
    m0 = met()
    r = c.evaluate("""() => new Promise((res) => {
      const gl = window.mesarMap.gl, root = document.getElementById('map'); let frames = 0, long = 0, longMs = 0, added = 0, on = true;
      const mo = new MutationObserver((ms) => { for (const m of ms) added += m.addedNodes.length; }); mo.observe(root, { childList: true, subtree: true });
      const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) { long++; longMs += e.duration; } }); try { po.observe({ type: 'longtask', buffered: false }); } catch {}
      const tick = () => { if (!on) return; frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      const t0 = performance.now(); gl.easeTo({ bearing: gl.getBearing() + 180, pitch: 60, duration: 6000, easing: (t) => t });
      setTimeout(() => { on = false; mo.disconnect(); po.disconnect(); const s = (performance.now() - t0) / 1000;
        res({ fps: +(frames / s).toFixed(1), long, longMs: Math.round(longMs), domAdded: added, markers: root.querySelectorAll('.maplibregl-marker').length }); }, 6000);
    })""")
    m1 = met()
    for k, n in (('ScriptDuration', 'skrypty_ms'), ('LayoutDuration', 'uklad_ms'), ('RecalcStyleDuration', 'style_ms')): r[n] = round((m1[k] - m0[k]) * 1000)
    r['label'] = sys.argv[1] if len(sys.argv) > 1 else ''
    print('PERF3D', json.dumps(r, ensure_ascii=False)); assert not errs, errs
