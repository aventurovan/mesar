"""Szukanie telefonu zaginionego: atrapa odbiornika ESP32 (Web Bluetooth, Nordic UART) → polecenie „find” → trafienia → wskaźnik ciepło–zimno → trop do dziennika.
Sprawdza też, że hasło i nazwa sieci nie trafiają do localStorage."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8776), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
FAKE_BT = """
window.__writes = [];
(() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const tx = { _l: null, addEventListener(e, f) { this._l = f; }, async startNotifications() {} };
  window.__emit = (line) => { const b = enc.encode(line + '\\n'); tx._l && tx._l({ target: { value: new DataView(b.buffer) } }); };
  let acc = '';
  const rx = { async writeValue(b) { acc += dec.decode(b); let i; while ((i = acc.indexOf('\\n')) >= 0) { const l = acc.slice(0, i); acc = acc.slice(i + 1); window.__writes.push(l);
      if (l.startsWith('find') && l !== 'find off') setTimeout(() => window.__emit(JSON.stringify({ t: 'find', on: true, ssid: l.includes('ssid='), mac: l.includes('mac='), ap: l.includes('pass=') })), 50); } } };
  const svc = { async getCharacteristic(u) { return u.startsWith('6e400003') ? tx : rx; } };
  const dev = { name: 'MeSAR-RID-TEST', addEventListener() {}, gatt: { connected: true, async connect() { return { async getPrimaryService() { return svc; } }; }, disconnect() {} } };
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => dev } });
})();
"""
INIT = ("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.theme','\"noc\"');"
        "localStorage.setItem('mesar.myId','4'); localStorage.setItem('mesar.screen','\"ustawienia\"');")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    r = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); r.on('pageerror', lambda e: errs.append(str(e)))
    r.add_init_script(FAKE_BT); r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');" + INIT + "}")
    r.goto('http://127.0.0.1:8776/index.html'); r.wait_for_selector('[data-findtel]', timeout=10000)
    r.click('#drBle'); r.wait_for_selector('text=MeSAR-RID-TEST', timeout=5000)
    r.click('[data-findtel]'); r.wait_for_selector('#fStart')
    # zły MAC
    r.fill('#fMac', '12:34'); r.click('#fStart'); r.wait_for_selector('text=Adres MAC: 12 znaków')
    r.fill('#fSsid', 'Dom_Testowy'); r.fill('#fPass', 'tajnehaslo1'); r.fill('#fMac', 'A4:5E:60:12:34:56'); r.click('#fStart')
    r.wait_for_selector('text=Szukam telefonu'); r.wait_for_timeout(900)
    w = r.evaluate('window.__writes')
    assert w == ['find ssid=Dom_Testowy\tpass=tajnehaslo1\tmac=a45e60123456'], w
    assert 'odbiornik potwierdził' in r.inner_text('#sheet')
    r.evaluate("""() => { __emit('{"t":"near","wifi":7,"ble":12,"best":-71,"ap":true}'); __emit('{"t":"dev","k":"probe","src":"wifi","rssi":-80,"ch":6}'); }""")
    r.wait_for_timeout(900)
    assert 'daleko' in r.inner_text('#sheet') and 'Wi-Fi 7' in r.inner_text('#sheet'), r.inner_text('#sheet')
    r.evaluate("""() => __emit('{"t":"dev","k":"ap","src":"wifi","rssi":-58,"ch":6}')"""); r.wait_for_timeout(2100)
    t = r.inner_text('#sheet')
    assert 'blisko' in t and 'przynęt' in t and '-58 dBm' in t, t
    r.screenshot(path=f'{OUT}/telefon_szukanie.png')
    # nic z danych wywiadu w pamięci telefonu
    ls = r.evaluate('JSON.stringify(localStorage)')
    assert 'tajnehaslo1' not in ls and 'Dom_Testowy' not in ls and 'a45e60' not in ls.lower(), ls[:500]
    r.click('#fClue'); r.wait_for_timeout(300)
    if r.locator('#confirm').count(): r.locator('#confirm .acc, #confirm [data-ok]').first.click()
    r.wait_for_timeout(500)
    r.click('#fStop'); r.wait_for_timeout(300)
    assert r.evaluate('window.__writes')[-1] == 'find off'
    assert r.locator('#fStart').count() == 1
    assert not errs, errs
    b.close()
srv.shutdown(); print('TELEFON OK')
