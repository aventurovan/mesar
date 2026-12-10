"""Narzędzia mapy dowódcy: nakładki (grupy, przezroczystość, kolejność), format współrzędnych, pas wzdłuż linii, pomiar z profilem; ratownik ma krótką listę."""
import http.server, threading, functools, os, io, json, re
from playwright.sync_api import sync_playwright
from PIL import Image
WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
# kafelek wysokości Terrarium: teren rośnie na południe od 400 do 655 m
im = Image.new('RGB', (256, 256))
for y in range(256):
    v = 400 + y + 32768
    for x in range(256): im.putpixel((x, y), (v // 256, v % 256, 0))
buf = io.BytesIO(); im.save(buf, 'PNG'); DEM = buf.getvalue()
INIT = "if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','%d'); localStorage.setItem('mesar.dtab','\"ustawienia\"'); localStorage.setItem('mesar.screen','\"start\"');}"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1280, 'height': 820}); c.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    c.on('dialog', lambda d: d.accept('Nocne') if d.type == 'prompt' else d.accept())
    c.route('**/elevation-tiles-prod/**', lambda r: r.fulfill(body=DEM, content_type='image/png', headers={'access-control-allow-origin': '*'}))
    c.add_init_script(INIT % 0); c.add_init_script("if(!localStorage.getItem('mesar.mapcfg'))localStorage.setItem('mesar.mapcfg', JSON.stringify({base:'osm',over:[]}))"); c.goto('http://127.0.0.1:8796/index.html'); c.wait_for_timeout(600)
    # format współrzędnych
    c.click('[data-setcat=mapy]'); c.wait_for_timeout(200); c.click('[data-cfmt="mgrs"]'); c.wait_for_timeout(300)
    assert c.evaluate("localStorage.getItem('mesar.coordFmt')") == '"mgrs"'
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(8000)
    c.click('.dtabs [data-go=wywiad]'); c.wait_for_timeout(600)
    assert c.inner_text('#lkpHint').startswith('34U '), c.inner_text('#lkpHint')
    c.fill('#lkpQ', '34U CA 54000 16000'); c.click('#lkpGo'); c.wait_for_timeout(400)
    lk = c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad')).lkp"); assert 49.7 < lk['lat'] < 49.85 and 18.9 < lk['lon'] < 19.05, lk
    # nakładki
    c.click('.dtabs [data-go="@mapa"]'); c.click('.rail [data-go=mapa]'); c.wait_for_timeout(800); c.click('[data-layers]'); c.wait_for_selector('#sheet')
    # 9.12.2026: panel „Mapa” z kartami Podkład / Nakładki / Akcja (makieta docs/makiety/mapy/A)
    DAY = c.evaluate("document.documentElement.dataset.theme === 'dzien'"); SIX = 'Noc' if DAY else 'Dzień'
    assert c.locator('#sheet.side').count() == 1 and c.locator('#sheet .lyb').count() == 4 and c.locator('#sheet .lyz').count() == 6, 'karta Podkład: 4 podkłady z podglądem i 6 zestawów'
    assert [x.strip() for x in c.locator('#sheet .lyz').all_inner_texts()] == ['Las', 'Góry', 'Woda', 'Miasto', 'Dron', SIX], c.locator('#sheet .lyz').all_inner_texts()   # motyw nocny → 6. zestaw „Dzień”, dzienny → „Noc”
    assert c.locator('#sheet .lyb img').count() == 4 and c.evaluate("[...document.querySelectorAll('#sheet .lyb img')].every(i => i.complete && i.naturalWidth > 0)"), 'miniatury map wczytane'
    c.click('#lyMore'); c.wait_for_timeout(200); assert c.locator('#sheet [data-base="cyclosm"]').count() == 1 and c.locator('#sheet [data-base="otm"]').count() == 1 and c.locator('#sheet [data-base="none"]').count() == 1, 'Inne źródła: też Turystyczna i Bez podkładu'
    c.click('#sheet [data-lytab=nak]'); c.wait_for_timeout(200)
    tx = c.inner_text('#sheet')
    for g in ['TEREN', 'LAS', 'DROGI, ADRESY, SZLAKI', 'DRON I LOTNICTWO', 'WODA I OGIEŃ', 'POGODA I ŁĄCZNOŚĆ']: assert g in tx.upper(), g
    assert c.locator('#sheet [data-grp]').count() == 6 and c.locator('#sheet [data-over]').count() == 0, 'grupy zwinięte'
    c.fill('#lyQ', 'pansa'); c.wait_for_timeout(300); assert c.locator('#sheet [data-over]').count() >= 3, 'szukanie'
    c.fill('#lyQ', ''); c.wait_for_timeout(300)
    c.click('#sheet [data-grp="Teren"]'); c.click('#sheet [data-over="slope"]'); c.click('#sheet [data-over="aspect"]'); c.click('#sheet [data-grp="Drogi, adresy, szlaki"]'); c.click('#sheet [data-over="plkPrzej"]'); c.wait_for_timeout(300)
    assert c.locator('#sheet [data-op]').count() == 3 and 'Stok opada na' in c.inner_text('#sheet')
    assert c.locator('#lyChips:not(.hidden) .lychip').count() == 0, 'paski włączonych chowają się, gdy panel jest otwarty'
    c.locator('#sheet [data-op="aspect"]').evaluate("e => { e.value = 35; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }"); c.wait_for_timeout(300)
    cfg = c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg'))"); assert cfg['op']['aspect'] == 0.35 and cfg['over'] == ['slope', 'aspect', 'plkPrzej'], cfg
    c.click('#sheet [data-ovup="slope"]'); c.wait_for_timeout(300)
    cfg = c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg'))"); assert cfg['over'] == ['aspect', 'slope', 'plkPrzej'], cfg
    c.click('#sheet [data-lytab=akcja]'); c.wait_for_timeout(200); assert c.locator('#sheet [data-vis]').count() >= 10, 'karta Akcja'
    # gwiazdka: Turystyczna (OpenTopoMap bez klucza) na szybki przełącznik zamiast najstarszego
    c.click('#sheet [data-lytab=baza]'); c.wait_for_timeout(200); c.click('#sheet [data-fav="otm"]'); c.wait_for_timeout(300)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg')).fav") == ['esri', 'osmm', 'otm']
    c.click('#sheet .lyb[data-base="esri"]'); c.wait_for_timeout(300); c.click('#sheet .chipsel[data-base="orto"]'); c.wait_for_timeout(300); c.click('#sheet .chipsel[data-base="esri"]'); c.wait_for_timeout(300)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg')).base") == 'esri' and c.locator('#sheet .lyb.on b').inner_text() == 'Lotnicza', 'źródło zdjęcia w karcie'
    c.screenshot(path=f'{OUT}/narzedzia_warstwy.png'); c.click('#sheet [data-x]')
    # szybki przełącznik (miniatury), paski włączonych i zestawy na mapie
    assert c.locator('#lyChips .lychip').count() == 3 and c.locator('#lyQuick .lyq').count() == 3 and c.locator('#lyQuick img').count() == 0, 'na mapie sam tekst'
    assert c.locator('#lyQuick .lyq.on').count() == 1, 'Esri = karta Lotnicza podświetlona'
    assert c.evaluate("[...document.querySelectorAll('#map .leaflet-marker-icon')].filter(e => e.textContent.includes('🚒')).length") == 1, 'remiza zawsze na mapie (raz)'
    c.evaluate("window.mesarMap.setView([54.3, 18.6], 12)"); c.keyboard.press('f'); c.wait_for_timeout(800)
    assert not c.evaluate("window.mesarMap.getBounds().pad(-0.02).contains([49.820372, 18.995509]) && window.mesarMap.getZoom() < 11"), 'Dopasuj do akcji nie oddala mapy do remizy'
    c.click('#lyChips [data-choff="plkPrzej"]'); c.wait_for_timeout(300); assert c.locator('#lyChips .lychip').count() == 2
    c.click('[data-qbase="osmm"]'); c.wait_for_timeout(300); assert c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg')).base") == 'osmm'
    c.click('#lyPresetBtn'); c.wait_for_timeout(200); assert c.locator('.lypreset').count() == 6
    c.screenshot(path=f'{OUT}/narzedzia_zestawy.png')
    assert [x.split('\n')[0] for x in c.locator('.lypreset b').all_inner_texts()] == ['Las', 'Góry', 'Woda', 'Miasto', 'Dron', SIX], c.locator('.lypreset b').all_inner_texts()
    WANT = {'Woda': ('bdot', ['doly', 'powodz', 'water']), 'Las': ('bdot', ['hike']), 'Miasto': ('osmm', ['adresy', 'water', 'plkPrzej', 'plkPkt']),
            'Dron': ('bdot', ['pansa', 'pansaDss', 'pansaTwr', 'pansaObst']), 'Góry': ('topom', ['hike', 'mtb']), SIX: ('osmmD', []) if DAY else ('osmmL', [])}
    for nm, (bs, ov) in WANT.items():
        if c.locator('.lypreset').count() == 0: c.click('#lyPresetBtn'); c.wait_for_timeout(200)
        c.locator('.lypreset', has=c.locator('b', has_text=re.compile('^' + nm + '$'))).click(); c.wait_for_timeout(1500)
        cfg = c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg'))"); assert cfg['base'] == ('bdotd' if DAY and bs == 'bdot' else bs) and cfg['over'] == ov, (nm, cfg)
        assert c.inner_text('#lyPresetBtn').strip() == 'Zestaw: ' + nm, c.inner_text('#lyPresetBtn')
    if not DAY: assert c.evaluate("document.documentElement.dataset.basemap") == 'photo' and c.locator('.basedark').count() == 0, 'Dzień: jasna OSM w motywie nocnym'
    if not DAY:   # w motywie dziennym „Noc” była już ostatnia w pętli wyżej
        c.evaluate("localStorage.setItem('mesar.theme', JSON.stringify('dzien')); document.documentElement.dataset.theme = 'dzien'"); c.click('#lyPresetBtn'); c.wait_for_timeout(200)
        c.locator('.lypreset', has=c.locator('b', has_text=re.compile('^Noc$'))).click(); c.wait_for_timeout(1200)
    cfg = c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg'))"); assert cfg['base'] == 'osmmD' and cfg['over'] == [], cfg
    assert c.locator('.basedark').count() >= 1, 'Noc: ciemna OSM w motywie dziennym'
    if not DAY: c.evaluate("localStorage.removeItem('mesar.theme'); document.documentElement.dataset.theme = 'noc'")
    c.click('#lyPresetBtn'); c.wait_for_timeout(200)
    c.locator('.lypreset', has=c.locator('b', has_text=re.compile('^Las$'))).click(); c.wait_for_timeout(2500)
    assert c.locator('#map .maplibregl-canvas, #map canvas').count() >= 1, 'Las: wydzielenia jako warstwa wektorowa nad zdjęciem'
    c.screenshot(path=f'{OUT}/zestaw_lasy.png')
    c.click('#lyPresetBtn'); c.click('#lyPresetSave'); c.wait_for_timeout(300); c.click('#lyPresetBtn') if c.locator('.lypreset').count() == 0 else None; c.wait_for_timeout(200)
    assert c.locator('.lypreset').count() == 7, 'własny zestaw zapisany'
    c.click('#lyPresetBtn'); c.wait_for_timeout(200)
    # pomiar z profilem
    c.click('[data-mt="mapa:measBtn"]'); c.wait_for_timeout(300); box = c.locator('#map').bounding_box()
    for fx, fy in ((0.35, 0.3), (0.45, 0.6), (0.6, 0.7)): c.mouse.click(box['x'] + box['width'] * fx, box['y'] + box['height'] * fy); c.wait_for_timeout(250)
    c.wait_for_selector('#measProf svg', timeout=8000); mt = c.inner_text('#measBox')
    assert 'Długość' in mt and 'Azymut' in mt and 'maks' in mt and '↑' in mt, mt
    c.screenshot(path=f'{OUT}/narzedzia_pomiar.png'); c.click('#measX'); c.wait_for_timeout(300)
    # pas wzdłuż linii
    c.click('.dtabs [data-go="@mapa"]'); c.click('.rail [data-go=sektory]'); c.wait_for_timeout(800); before = c.evaluate("JSON.parse(localStorage.getItem('mesar.sectors')||'[]').length")
    c.click('[data-mt="sektory:lineBtn"]'); c.wait_for_timeout(300); box = c.locator('#map').bounding_box()
    for fx, fy in ((0.12, 0.55), (0.25, 0.65), (0.3, 0.8)): c.mouse.click(box['x'] + box['width'] * fx, box['y'] + box['height'] * fy); c.wait_for_timeout(250)
    c.click('[data-lw="100"]'); c.click('[data-ls="150"]'); c.wait_for_timeout(300)
    st = c.inner_text('#side'); assert 'Sektorów' in st and ' ha' in st, st
    c.screenshot(path=f'{OUT}/narzedzia_pas.png')
    n = int(c.locator('#lineGo').inner_text().split()[1]); assert n >= 2, n
    c.click('#lineGo'); c.wait_for_timeout(1500 + 400 * n)
    after = c.evaluate("JSON.parse(localStorage.getItem('mesar.sectors')||'[]').length"); assert after == before + n, (before, n, after)
    # ratownik: krótka lista nakładek, bez wyboru podkładu
    r = b.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script((INIT % 37).replace('"start"', '"mapa"')); r.goto('http://127.0.0.1:8796/index.html'); r.wait_for_timeout(1200)
    r.locator('[data-layers]').first.click(); r.wait_for_selector('#sheet')
    n_r = r.locator('#sheet [data-over]').count(); assert 8 <= n_r < 20 and r.locator('#sheet.side').count() == 0 and r.locator('#sheet [data-base]').count() == 0 and r.locator('#sheet [data-over="pansa"]').count() == 0, n_r
    assert not errs, errs
srv.shutdown(); print('NARZĘDZIA MAPY OK')
