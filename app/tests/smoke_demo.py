"""Test dymny MeSAR w trybie demo (Playwright, bez radia): ratownik i dowódca.
Uruchom: python3 app/tests/smoke_demo.py  (serwuje app/www na porcie 8765)"""
import http.server, threading, functools, os, sys, time
from playwright.sync_api import sync_playwright

WWW = os.path.join(os.path.dirname(__file__), '..', 'www')
OUT = os.path.join(os.path.dirname(__file__), 'out')
os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []

def run(page, role, theme):
    page.on('pageerror', lambda e: errors.append(f'{role}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'tile.openstreetmap' not in m.text and 'Failed to load resource' not in m.text and errors.append(f'{role} console: {m.text}'))
    page.add_init_script(f"localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId', '{0 if role == 'dowodca' else 1}'); localStorage.setItem('mesar.theme', '\"{theme}\"'); localStorage.setItem('mesar.screen', '\"ustawienia\"'); localStorage.setItem('mesar.dtab', '\"ustawienia\"'); localStorage.setItem('mesar.demoSilent', '8'); localStorage.setItem('mesar.watchMin', '0.25');")
    page.goto('http://127.0.0.1:8765/index.html')
    page.evaluate("document.querySelector('#demoBtn').click()")
    shot = lambda n: page.screenshot(path=f'{OUT}/{role}_{n}_{theme}.png')
    if role == 'dowodca':
        page.click('[data-go=wywiad]'); page.wait_for_timeout(500); shot('wywiad')
        page.click('[data-prof=grzybiarz]'); page.wait_for_timeout(200)
        page.locator('#map').click(position={'x': 150, 'y': 120}); page.wait_for_timeout(500); shot('wywiad_isrid')
        assert 'gdzie szukać' in page.inner_text('#app').lower() and '95%' in page.inner_text('#app'), 'brak pierścieni ISRID'
        page.fill('#acName', 'Ćwiczenie Beskidy')
        page.click('#startBtn')
        page.wait_for_timeout(9000); shot('mapa')
        assert 'BSP' in page.inner_text('#app') or page.locator('#droneList .ditem').count() > 0, 'brak drona na mapie dowódcy'
        page.click('#apelBtn'); page.wait_for_timeout(5000)
        assert 'Apel nr 1' in page.evaluate("localStorage.getItem('mesar.log') || ''"), 'brak wpisu apelu'
        page.wait_for_timeout(12000)
        assert 'brak kontaktu' in page.inner_text('#alarmBar').lower(), 'brak alarmu braku kontaktu'
        shot('alarm')
        page.click('#alarmBar [data-alack]'); page.wait_for_timeout(300)
        page.click('[data-go=zespoly]'); page.wait_for_timeout(500); shot('zespoly')
        assert 'STP-01' in page.inner_text('#app') and 'P-01 PSP' in page.inner_text('#app'), 'brak zespołów'
        page.click('[data-zsel="1"]'); page.wait_for_timeout(400); page.click('[data-tedit="1"]'); page.wait_for_selector('#sheet'); shot('zespol_edycja'); page.click('#sheet [data-x]')
        page.click('#teamAdd'); page.wait_for_selector('#sheet'); page.fill('#tmName', 'D-01 dron'); page.click('#sheet [data-tk="2"]'); page.click('#tmSave'); page.wait_for_timeout(600)
        assert 'D-01 dron' in page.inner_text('#app'), 'nie dodano zespołu'
        page.click('.dtabs [data-go=zadania]'); page.wait_for_timeout(500)
        page.click('[data-tdue="120"]'); page.fill('#tGoal', 'potok i ambony'); page.click('#tSend'); page.wait_for_timeout(3500); shot('zadania')
        assert '✓' in page.inner_text('#taskEd'), 'zadanie bez potwierdzenia zespołu'
        page.click('.dtabs [data-go="@mapa"]'); page.click('.rail [data-go=znaleziska]'); page.wait_for_timeout(800); shot('znaleziska')
        assert 'znalezisko: ślady stóp' in page.inner_text('#app').lower(), 'brak znaleziska w rejestrze'
        page.click('[data-csel]'); page.wait_for_timeout(300); page.click('[data-rate$=":1"]'); page.wait_for_timeout(300)
        page.click('[data-go=sektory]'); page.wait_for_timeout(800); shot('sektory')
        page.click('[data-go=pokrycie]'); page.wait_for_timeout(800); shot('pokrycie')
        page.click('[data-go=warunki]'); page.wait_for_timeout(500); shot('warunki')
        page.click('.dtabs [data-go="@mapa"]'); page.wait_for_timeout(500); page.click('.rail [data-go=mapa]'); page.wait_for_timeout(800); page.click('[data-layers]'); page.wait_for_selector('#sheet'); shot('warstwy'); page.click('#sheet [data-x]')
    else:
        page.click('[data-go=start]')
        page.wait_for_selector('#joinBtn', timeout=5000); shot('start')
        page.click('#joinBtn')
        page.wait_for_timeout(9000); shot('mapa')
        assert 'powrót' in page.inner_text('.ov-bottom'), 'brak zadania na mapie'
        page.click('.ov-bottom [data-rep="3"]'); page.wait_for_selector('#sheet'); page.click('#sheet [data-ck="48"]'); page.fill('#clText', 'czapka'); shot('znalezisko'); page.click('#clSend'); page.wait_for_timeout(2500)
        page.click('[data-go=meldunki]'); page.wait_for_timeout(300)
        page.click('[data-rep="6"]'); page.wait_for_selector('#confirm'); shot('potwierdz'); page.click('#confirm [data-ok]'); page.wait_for_timeout(2500)
        shot('meldunki')
        assert '✓ Dowódca' in page.inner_text('#app'), 'meldunek bez potwierdzenia'
        assert 'zadanie · sektor 1' in page.inner_text('#app').lower(), 'brak karty zadania'
        page.click('.grid2 [data-debrief]'); page.wait_for_selector('#sheet'); page.click('#sheet [data-p="75"]'); shot('raport_sektora'); page.click('#dbSend'); page.wait_for_timeout(2500)
        assert 'Raport wysłany' in page.inner_text('#app'), 'raport z sektora nie wysłany'
        page.click('[data-go$=mapa]'); page.wait_for_timeout(300)
        page.click('[data-go=punkt]'); page.wait_for_timeout(500); shot('punkt')
        page.click('[data-go$=mapa]'); page.wait_for_timeout(300)
        b = page.locator('#sosBtn').bounding_box()
        page.mouse.move(b['x'] + 20, b['y'] + 20); page.mouse.down(); page.wait_for_timeout(2300); page.mouse.up()
        page.wait_for_timeout(1500); shot('sos')
        page.wait_for_timeout(6000); shot('sos_przyjete')
        assert 'Dowódca przyjął' in page.inner_text('#sosScreen'), 'SOS bez potwierdzenia'

with sync_playwright() as p:
    br = p.chromium.launch()
    for role, size in (('ratownik', {'width': 390, 'height': 844}), ('dowodca', {'width': 1194, 'height': 834})):
        for theme in ('noc', 'dzien'):
            ctx = br.new_context(viewport=size, geolocation=None)
            run(ctx.new_page(), role, theme)
            ctx.close()
    br.close()
srv.shutdown()
if errors:
    print('BŁĘDY:'); print('\n'.join(errors)); sys.exit(1)
print('smoke OK, zrzuty w', OUT)
