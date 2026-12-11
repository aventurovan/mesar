"""Zakładka Akcje (dowódca): akcja demo na żywo na górze listy, po zakończeniu w archiwum (IndexedDB) jako ćwiczenie,
filtr i wyszukiwanie, mapka z suwakiem czasu, raport i GPX z archiwum; szybkie menu sektora (przydział i status z mapy);
okno po narysowaniu sektora (zespół + zadanie)."""
import http.server, threading, functools, os, re, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8843), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    br = p.chromium.launch()
    c = br.new_page(viewport={'width': 1920, 'height': 1080}); errs = []
    c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=204))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8843/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    # --- szybkie menu sektora ---
    c.click('[data-go="@mapa"]'); c.wait_for_timeout(1200)
    # punkt w sektorze, w którym nie leży żaden znacznik (w środku sektora demo stoi punkt „Szałas”)
    FIND = """import('./js/sar.js').then(({ A }) => { const s = [...A.sectors.values()][0]; if (!s) return null;
      const cy = s.points.reduce((a,p)=>a+p.lat,0)/s.points.length, cx = s.points.reduce((a,p)=>a+p.lon,0)/s.points.length, r = document.getElementById('map').getBoundingClientRect();
      for (const f of [0, 0.3, 0.5, 0.65]) for (const q of s.points) { const p = window.mesarMap.latLngToContainerPoint([cy + (q.lat - cy) * f, cx + (q.lon - cx) * f]), x = r.left + p.x, y = r.top + p.y, el = document.elementFromPoint(x, y);
        if (el && el.tagName === 'path' && !el.closest('.leaflet-marker-icon')) return [s.no, x, y]; }
      return null; })"""
    ok = c.evaluate(FIND)
    assert ok, 'brak sektora w demo (albo cały zasłonięty znacznikami)'
    no, *xy = ok
    c.mouse.click(*xy); c.wait_for_timeout(600)
    assert c.query_selector('.secpop [data-sp="team"]'), 'brak szybkiego menu'
    c.click('.secpop [data-sp="st"]'); c.wait_for_timeout(300)
    c.click('.secpop [data-sps="2"]'); c.wait_for_timeout(500)
    assert c.evaluate(f"import('./js/sar.js').then(({{ A }}) => A.sectors.get({no}).status)") == 2
    c.keyboard.press('Escape'); c.wait_for_timeout(300); _, *xy = c.evaluate(FIND)   # demo się rusza — świeży wolny punkt
    c.mouse.click(*xy); c.wait_for_timeout(500); c.click('.secpop [data-sp="team"]'); c.wait_for_timeout(300)
    c.screenshot(path=os.path.join(T, 'out', 'sektor_menu.png'))
    tb = c.query_selector_all('.secpop [data-spt]')[0].get_attribute('data-spt')
    c.click(f'.secpop [data-spt="{tb}"]'); c.wait_for_timeout(500)
    assert c.evaluate(f"import('./js/sar.js').then(({{ A }}) => A.sectors.get({no}).team)") == int(tb)
    # --- usuwanie tropu przez dowódcę ---
    c.click('.rail [data-go="znaleziska"]'); c.wait_for_timeout(800)
    for _ in range(40):
        n1 = c.evaluate("import('./js/sar.js').then(({ clues }) => clues().length)")
        if n1: break
        c.wait_for_timeout(1000)
    c.click('.rail [data-go="znaleziska"]'); c.wait_for_timeout(600)
    assert n1 > 0, 'brak tropów w demo'
    c.click('[data-csel]'); c.wait_for_timeout(400)
    c.click('[data-tdel]'); c.wait_for_timeout(500)
    r = c.evaluate("import('./js/sar.js').then(({ clues, A }) => [clues().length, A.log.some((e) => e.deleted), A.log.some((e) => /Usunięto trop/.test(e.text))])")
    assert r[0] == n1 - 1 and r[1] and r[2], (n1, r)
    # --- okno nowego sektora ---
    c.keyboard.press('Escape'); c.wait_for_timeout(200)
    c.click('.rail [data-go="sektory"]')
    c.wait_for_timeout(800)
    n0 = c.evaluate("import('./js/sar.js').then(({ A }) => A.sectors.size)")
    c.click('[data-mt="sektory:drawBtn"]'); c.wait_for_timeout(500)
    if c.evaluate("!!document.querySelector('#snapBtn.on')"): c.click('#snapBtn'); c.wait_for_timeout(200)
    r = c.evaluate("(() => { const r = document.getElementById('map').getBoundingClientRect(); return [r.left + r.width*0.2, r.top + r.height*0.75]; })()")
    for dx, dy in ((0, 0), (90, 0), (90, 70), (0, 70)): c.mouse.click(r[0] + dx, r[1] + dy); c.wait_for_timeout(250)
    c.mouse.click(r[0], r[1]); c.wait_for_timeout(500)   # klik w pierwszy narożnik
    assert 'Nowy sektor' in c.inner_text('#sheet'), c.inner_text('#sheet')[:200]
    t1 = c.query_selector_all('#sheet [data-nst]')[0].get_attribute('data-nst')
    c.click(f'#sheet [data-nst="{t1}"]'); c.click('#sheet [data-nsk="0"]'); c.click('#sheet [data-nsd="60"]'); c.fill('#nsGoal', 'potok wołać')
    c.screenshot(path=os.path.join(T, 'out', 'sektor_nowy.png'))
    c.click('#nsSend'); c.wait_for_timeout(700)
    st = c.evaluate("import('./js/sar.js').then(({ A }) => { const no = Math.max(...A.sectors.keys()); const t = A.tasks.get(no); return [A.sectors.size, A.sectors.get(no).team, t && t.goal, !!(t && t.sentAt), t && t.kind]; })")
    assert st[0] == n0 + 1 and st[1] == int(t1) and st[2] == 'potok wołać' and st[3] and st[4] == 0, st
    # --- Akcje: na żywo ---
    c.click('[data-go="akcje"]'); c.wait_for_timeout(1200)
    assert 'NA ŻYWO' in c.inner_text('#akRoot')
    assert c.query_selector('#akMap .leaflet-interactive')
    c.screenshot(path=os.path.join(T, 'out', 'akcje_live.png'))
    # zakończenie demo → archiwum
    c.evaluate("document.querySelector('#fullDemoBtn, [data-demostop]')") 
    print(c.evaluate("import('./js/archive.js').then(async (m) => { try { const s = m.snapshot({ isDemo: true }); structuredClone(s); const r = await m.archiveNow({ ended: true, isDemo: true }); return r ? 'ok' : 'null'; } catch (e) { return 'ERR ' + e.message; } })"))
    c.evaluate("import('./js/sar.js').then(({ A }) => { A.action = null; })"); c.wait_for_timeout(200)
    c.evaluate("import('./js/app.js').catch(()=>0)")
    c.click('[data-go="pulpit"]'); c.wait_for_timeout(400); c.click('[data-go="akcje"]'); c.wait_for_timeout(1200)
    print('lista', c.evaluate("import('./js/archive.js').then((m) => m.listArchive()).then((l) => l.map((x) => x.key))"), c.evaluate("import('./js/sar.js').then(({ A }) => !!A.action)"))
    txt = c.inner_text('#akRoot')
    assert 'NA ŻYWO' not in txt and 'ćwiczenie' in txt, txt[:300]
    c.click('[data-akf="ak"]'); c.wait_for_timeout(400); assert 'Nic nie pasuje' in c.inner_text('#akRoot')
    c.click('[data-akf="cw"]'); c.wait_for_timeout(400); assert c.query_selector('[data-ak]')
    c.fill('#akQ', 'xyz'); c.wait_for_timeout(400); assert 'Nic nie pasuje' in c.inner_text('#akRoot'); c.fill('#akQ', ''); c.wait_for_timeout(400)
    # suwak czasu: na starcie mniej śladów
    full = c.evaluate("document.querySelectorAll('#akMap path.leaflet-interactive').length")
    c.evaluate("(() => { const r = document.getElementById('akT'); r.value = r.min; r.dispatchEvent(new Event('input')); })()"); c.wait_for_timeout(200)
    start = c.evaluate("document.querySelectorAll('#akMap path.leaflet-interactive').length")
    assert start < full, (start, full)
    with c.expect_download() as d: c.click('#akRep')
    assert d.value.suggested_filename.endswith('.html')
    with c.expect_download() as d: c.click('#akGpx')
    g = open(d.value.path(), encoding='utf-8').read(); assert '<trkpt' in g
    assert c.evaluate("import('./js/sar.js').then(({ A }) => A.action)") is None   # stan przywrócony po raporcie
    c.click('#akResume'); c.wait_for_timeout(800)
    assert c.evaluate("import('./js/sar.js').then(({ A }) => [...A.sectors.values()].every((s) => s.planned && !s.team))")
    assert not errs, errs
    print('OK akcje, szybkie menu, nowy sektor')
