"""Miniatury podkładów do panelu Mapa (app/www/img/mapy): zrzut prawdziwej mapy w okolicy Wapienicy, motyw nocny i dzienny.
Uruchamiany w GitHub Actions (workflow „Miniatury map”), bo potrzebuje kafelków z sieci. Wynik: artefakt z plikami .jpg 400×220."""
import http.server, threading, functools, os, sys, json
from playwright.sync_api import sync_playwright
from PIL import Image
WWW = os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'www'); OUT = sys.argv[1] if len(sys.argv) > 1 else 'thumbs'; os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8860), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
CENTER = [49.7925, 18.983]   # Wapienica / Aleksandrowice (te same kafelki co pozostałe miniatury)
JOBS = [('bdot', 'bdot', 'noc'), ('bdotd', 'bdotd', 'dzien'), ('osm', 'osmm', 'dzien'), ('topo', 'topom', 'dzien'), ('photo', 'esri', 'dzien'), ('tur', 'otm', 'dzien')]
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for name, base, theme in JOBS:
        c = br.new_page(viewport={'width': 1400, 'height': 900})
        init = {'mesar.roleChosen': 'true', 'mesar.myId': '0', 'mesar.dtab': json.dumps('mapa'), 'mesar.theme': json.dumps(theme), 'mesar.glMap': 'true',
                'mesar.mapcfg': json.dumps({'base': base, 'over': [], 'fav': ['bdot', 'esri', 'osmm']})}
        c.add_init_script('if(!sessionStorage.getItem("x")){sessionStorage.setItem("x","1");localStorage.clear();' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in init.items()) + '}')
        c.goto('http://127.0.0.1:8860/index.html'); c.wait_for_timeout(2500)
        c.evaluate(f"window.mesarMap.setView({CENTER}, 14)"); c.wait_for_timeout(9000)
        b = c.locator('#map').bounding_box(); cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        path = f'{OUT}/{name}_full.png'; c.screenshot(path=path)
        Image.open(path).convert('RGB').crop((int(cx - 233), int(cy - 128), int(cx + 233), int(cy + 128))).resize((400, 220), Image.LANCZOS).save(f'{OUT}/{name}.jpg', quality=82)
        print(name, 'ok', flush=True); c.close()
    br.close()
srv.shutdown()
