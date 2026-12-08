"""Paczka „Teren” z dziurami (0 m od usługi WCS GUGiK): aplikacja łata je wysokością EU-DEM, a na styku nie ma fałszywych stromych stoków."""
import http.server, threading, functools, os, io, re, struct, json
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8841), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
X, Y = 2264, 1392
e = np.full((512, 512), 4000, '<i2'); e[:, :256] = 0          # 400 m; lewa połowa — dziura (0)
BIN = b'MST1' + struct.pack('<BBHII', 1, 12, 0, X, Y) + e.tobytes() + np.zeros((512, 512), np.uint8).tobytes()
b = io.BytesIO(); Image.new('RGB', (256, 256), (129, 144, 0)).save(b, 'PNG'); DEM = b.getvalue()   # Terrarium 400 m
with sync_playwright() as p:
    br = p.chromium.launch(); c = br.new_page(); errs = []; c.on('pageerror', lambda x: errs.append(str(x)))
    c.route(re.compile(r'.*/tiles/teren/manifest\.json'), lambda r: r.fulfill(status=200, body=json.dumps({'tiles': [f'{X}_{Y}']}), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    c.route(re.compile(r'.*/tiles/teren/\d+_\d+\.bin'), lambda r: r.fulfill(status=200, body=BIN, headers={'content-type': 'application/octet-stream', 'access-control-allow-origin': '*'}))
    c.route(re.compile(r'.*terrarium.*'), lambda r: r.fulfill(status=200, body=DEM, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    c.goto('http://127.0.0.1:8841/index.html'); c.wait_for_timeout(500)
    r = c.evaluate(f"""import('./js/teren.js').then(async (T) => {{ const s = await T.shard({X}, {Y}); const g = {{ W: 512, H: 512, m: 12, elev: s.elev, patch: s.patch }};
      let nan = 0, steep = 0; for (const v of s.elev) if (Number.isNaN(v)) nan++;
      for (let j = 1; j < 511; j++) for (let i = 1; i < 511; i++) if (T.slopeAt(g, i, j) >= 30) steep++;
      return [nan, Math.round(s.elev[100] ), Math.round(s.elev[400]), steep, s.patch ? s.patch[10] : -1, s.patch ? s.patch[300] : -1, s.src]; }})""")
    print(r)
    assert r[0] == 0 and r[1] == 400 and r[2] == 400, r
    assert r[3] == 0, ('fałszywe stoki na styku', r)
    assert r[4] == 1 and r[5] == 0 and 'łaty' in r[6], r
    assert not errs, errs
    br.close()
srv.shutdown(); print('DZIURY OK')
