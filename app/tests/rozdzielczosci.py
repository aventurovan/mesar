"""Przegląd wszystkich ekranów w różnych rozdzielczościach (22.12.2026): dowódca, ratownik, ekrany TV, strona gościa, logowanie, panel serwera bazy.
Szuka błędów JS, poziomego przewijania strony, elementów poza ekranem, uciętych napisów i zasłoniętych przycisków. Zrzuty: app/tests/out/rozdz/.
Uruchom: python3 app/tests/rozdzielczosci.py [dowodca|ratownik|tv|strony|panel] [szerxwys …]"""
import http.server, threading, functools, os, sys, json
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out', 'rozdz'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serwuj(kat):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=kat)); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_address[1]}'
SPR = r"""() => {
  const W = innerWidth, H = innerHeight, out = [], vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .05; };
  const nm = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '')) + ' „' + (e.innerText || e.title || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 34) + '”';
  const scrollX = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const map = (e) => e.closest('.leaflet-pane, .leaflet-control-attribution, .maplibregl-map');
  if (document.documentElement.scrollWidth > W + 1) out.push('STRONA szersza niż ekran: ' + document.documentElement.scrollWidth + ' > ' + W);
  for (const e of document.querySelectorAll('button, a[href], input, select, textarea, .dtabs *, h1, h2, b, .tag, td, th')) {
    if (!vis(e) || map(e)) continue; const r = e.getBoundingClientRect();
    if ((r.right > W + 2 || r.left < -2) && !scrollX(e) && r.bottom > 0 && r.top < H) out.push('POZA ekranem: ' + nm(e) + ' ' + Math.round(r.left) + '…' + Math.round(r.right));
    const s = getComputedStyle(e);
    if (/BUTTON|A|B|TD|TH|H1|H2/.test(e.tagName) && e.scrollWidth > e.clientWidth + 3 && e.clientWidth > 0 && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis') out.push('UCIĘTE: ' + nm(e));
    if (/BUTTON|SELECT|INPUT/.test(e.tagName) && !e.disabled && r.top >= 0 && r.bottom <= H && r.left >= 0 && r.right <= W) {
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (t && t !== e && !e.contains(t) && !t.contains(e) && !(e.labels && [...e.labels].some((l) => l.contains(t)))) {
        let k = false; for (let p = e.parentElement; p; p = p.parentElement) { const q = p.getBoundingClientRect(), cs = getComputedStyle(p); if (/auto|scroll|hidden/.test(cs.overflowY + cs.overflowX) && (r.top + r.height / 2 < q.top || r.top + r.height / 2 > q.bottom || r.left + r.width / 2 < q.left || r.left + r.width / 2 > q.right)) { k = true; break; } }
        if (!k) out.push('ZASŁONIĘTE: ' + nm(e) + ' przez ' + nm(t));
      }
    }
  }
  return [...new Set(out)].slice(0, 14);
}"""
WYN, BL = {}, []
def zbadaj(g, nazwa):
    for x in g.evaluate(SPR): WYN.setdefault(x, []).append(nazwa)
    g.screenshot(path=f'{OUT}/{nazwa}.jpg', type='jpeg', quality=70)
def strona(b, w, h, kto, init='', dotyk=False):
    c = b.new_context(viewport={'width': w, 'height': h}, has_touch=dotyk, is_mobile=dotyk and w < 1000, permissions=['geolocation'], geolocation={'latitude': 49.78, 'longitude': 19.05})
    g = c.new_page(); g.on('pageerror', lambda e: BL.append(f'{kto} {w}x{h}: {e} {(e.stack or "")[:200]}') if 'api.127' not in str(e) else None)
    g.on('console', lambda m: BL.append(f'{kto} {w}x{h} konsola: {m.text[:200]}') if m.type == 'error' and not any(x in m.text for x in ('Failed to load', 'CORS', 'net::', 'WebGL', 'api.127')) else None)
    if init: g.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + init + '}')
    return c, g
kto = sys.argv[1:2]; kto = kto[0] if kto else 'wszystko'
ROZ = [tuple(map(int, a.split('x'))) for a in sys.argv[2:]]
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    url = serwuj(WWW)
    if kto in ('dowodca', 'wszystko'):
        for w, h in ROZ or [(1920, 1080), (1366, 768), (1180, 820), (820, 1180), (390, 844), (360, 640), (3840, 2160)]:
            c, g = strona(b, w, h, 'dowódca', "localStorage.setItem('mesar.roleChosen','true');localStorage.setItem('mesar.myId','0');", w < 1200)
            g.goto(url + '/index.html'); g.wait_for_timeout(900)
            klik = lambda k: g.evaluate("(k) => { const a = [...document.querySelectorAll('[data-go]')].filter((x) => x.dataset.go === k); const e = a.find((x) => x.offsetParent) || a[0]; if (e) e.click(); return !!e; }", k)
            klik('ustawienia'); g.wait_for_timeout(400); zbadaj(g, f'dow_{w}_00start')
            g.evaluate("(document.querySelector('#fullDemoBtn') || document.querySelector('#demoBtn')).click()"); g.wait_for_timeout(9000)
            jest = []
            for k in ['pulpit', 'zpulpit', 'zmenu', 'zobsada', 'wywiad', 'plan', '@mapa', 'mapa', 'sektory', 'znaleziska', 'pokrycie', 'cele', 'bsp', 'teren', 'pogoda', 'dziennik', 'zespoly', 'zadania', 'lacznosc', 'warunki', 'akcje', 'ustawienia']:
                if not klik(k):
                    klik('zmenu'); g.wait_for_timeout(300)
                    if not klik(k):
                        klik('@mapa'); g.wait_for_timeout(700)
                        if not klik(k): continue
                jest.append(k); g.wait_for_timeout(1300); zbadaj(g, f'dow_{w}_{k.strip("@") + ("0" if k[0] == "@" else "")}')
                if k == 'ustawienia':
                    n = g.locator('[data-setcat]').count()
                    for i in range(n):
                        g.evaluate("(i) => { const a = document.querySelectorAll('[data-setcat]'); if (a[i]) a[i].click(); }", i); g.wait_for_timeout(500); zbadaj(g, f'dow_{w}_ust{i:02}')
            print('dowódca', w, h, 'widoków:', len(jest), 'brak:', [k for k in ['wywiad', 'plan', 'mapa', 'sektory', 'znaleziska', 'pokrycie', 'cele', 'bsp', 'teren', 'pogoda', 'dziennik', 'zespoly', 'zadania', 'lacznosc', 'warunki', 'akcje', 'ustawienia'] if k not in jest], flush=True)
            c.close()
    if kto in ('ratownik', 'wszystko'):
        for w, h in ROZ or [(390, 844), (360, 640), (320, 568), (844, 390), (820, 1180)]:
            c, g = strona(b, w, h, 'ratownik', "localStorage.setItem('mesar.roleChosen','true');localStorage.setItem('mesar.myId','1');localStorage.setItem('mesar.screen','\"ustawienia\"');", True)
            g.goto(url + '/index.html'); g.wait_for_timeout(900); zbadaj(g, f'rat_{w}_00start')
            klik = lambda k: g.evaluate("(k) => { const e = [...document.querySelectorAll('[data-go]')].find((x) => x.dataset.go === k); if (e) e.click(); return !!e; }", k)
            klik('ustawienia'); g.wait_for_timeout(500); g.evaluate("document.querySelector('#demoBtn') && document.querySelector('#demoBtn').click()"); g.wait_for_timeout(1500); klik('start'); g.wait_for_timeout(1500)
            g.evaluate("document.querySelector('#joinBtn') && document.querySelector('#joinBtn').click()"); g.wait_for_timeout(7000)
            for k in ['mapa', 'meldunki', 'wiad', 'punkt', 'start', 'ustawienia']:
                if klik(k): g.wait_for_timeout(1200); zbadaj(g, f'rat_{w}_{k}')
                else: print('ratownik', w, 'brak', k)
            print('ratownik', w, h, flush=True); c.close()
    if kto in ('tv', 'wszystko'):
        c, g = strona(b, 1366, 768, 'dowódca-tv', "localStorage.setItem('mesar.roleChosen','true');localStorage.setItem('mesar.myId','0');localStorage.setItem('mesar.dtab','\"ustawienia\"');")
        g.goto(url + '/index.html'); g.wait_for_timeout(900); g.evaluate("(document.querySelector('#fullDemoBtn') || document.querySelector('#demoBtn')).click()"); g.wait_for_timeout(9000)
        g.evaluate("[...document.querySelectorAll('[data-go]')].find((x) => x.dataset.go === 'zespoly').click()"); g.wait_for_timeout(2500); g.click('.ztools [data-ext=ekr]'); g.wait_for_timeout(400)
        with c.expect_page() as pi: g.click('[data-scrwin="tablica"]')
        e = pi.value; e.on('pageerror', lambda x: BL.append(f'tv: {x}')); e.wait_for_timeout(5000)
        for w, h in ROZ or [(1920, 1080), (1280, 720), (3840, 2160), (1024, 768), (390, 844)]:
            e.set_viewport_size({'width': w, 'height': h})
            for v in ('mapa', 'tablica', 'podzial', 'drony', 'pogoda'):
                e.evaluate("(v) => { location.hash = location.hash.replace(/r=[a-z]+/, 'r=' + v); location.reload(); }", v); e.wait_for_timeout(4500); zbadaj(e, f'tv_{w}_{v}')
            print('tv', w, h, flush=True)
        c.close()
    if kto in ('strony', 'wszystko'):
        s = serwuj(os.path.join(HERE, '..', '..', 'site', 'public')); a = serwuj(os.path.join(HERE, '..', '..', 'serwer-bazy', 'auth', 'www'))
        for w, h in ROZ or [(390, 844), (320, 568), (820, 1180), (1920, 1080)]:
            for n, u in (('logowanie', s + '/index.html'), ('gosc', s + '/g/?k=ABCDEFGH'), ('lokalizator', s + '/l/?k=ABCDEFGH&t=' + '0' * 32), ('admin', s + '/admin/'), ('instr-dow', s + '/instrukcja/dowodca.html'), ('instr-rat', s + '/instrukcja/ratownik.html'), ('baza-logowanie', a + '/logowanie.html')):
                c, g = strona(b, w, h, n); g.goto(u); g.wait_for_timeout(900); zbadaj(g, f'str_{w}_{n}'); c.close()
            print('strony', w, h, flush=True)
    b.close()
print('\nBŁĘDY JS:', len(BL)); [print(' ', x) for x in dict.fromkeys(BL)]
print('\nUWAGI:', len(WYN)); [print(f'  {k}  ← {len(v)}: {", ".join(v[:5])}') for k, v in sorted(WYN.items(), key=lambda t: t[0])]
