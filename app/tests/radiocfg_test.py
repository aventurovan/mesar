"""Ustawienia radia dowódcy (companion MeshCore) i przekaźnika wozu — na atrapie radia (window.__MS_MOCK_BLE).
Sprawdza: nazwę, pozycję, advert, zegar, GPS, telemetrię, moc; logowanie do przekaźnika (złe i dobre hasło), odczyt i zapis
ustawień poleceniami CLI, tryb MeSAR; blokadę presetu radia; to, że hasło nie trafia do pamięci urządzenia ani do podglądu."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(__file__); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8802), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
MOCK = r"""
if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','"ustawienia"'); localStorage.setItem('mesar.channel', JSON.stringify({name:'gpr', secret:'00112233445566778899aabbccddeeff'}));}
(() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const RPK = Array.from({ length: 32 }, (_, i) => (i * 7 + 0xa1) & 255);
  const st = { name: 'MeSAR-DOW', lat: 0, lon: 0, tx: 20, other: [0, 0, 0, 0], vars: { gps: '1', gps_interval: '0', sar_id: '0' }, time: Math.floor(Date.now() / 1000) - 120, chan: {}, q: [], sent: [],
    rpt: { name: 'MeSAR-Woz', lat: '49.8', lon: '19.05', 'advert.loc': 'none', 'advert.interval': '60', 'flood.advert.interval': '12', repeat: 'on', 'flood.max': '8', tx: '22', mode: 'osp', gps: 'off' } };
  window.__st = st;
  let out = null;
  const u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  const i32 = (v) => u32(v >>> 0);
  const emit = (arr, ms = 5) => setTimeout(() => out && out(Uint8Array.from(arr)), ms);
  const pad = (s, n) => { const b = new Uint8Array(n); b.set(enc.encode(s).subarray(0, n - 1)); return [...b]; };
  const selfInfo = () => [5, 1, st.tx, 22, ...Array.from({ length: 32 }, (_, i) => i + 1), ...i32(Math.round(st.lat * 1e6)), ...i32(Math.round(st.lon * 1e6)), st.other[3], st.other[2], st.other[1], st.other[0], ...u32(869618), ...u32(62500), 8, 8, ...enc.encode(st.name)];
  const cliReply = (c) => {
    const r = st.rpt; let m;
    if ((m = c.match(/^get (\S+)$/))) return m[1] in r ? '> ' + r[m[1]] : '??';
    if ((m = c.match(/^set (\S+) (.+)$/))) { if (/^(radio|freq)$/.test(m[1])) { window.__presetTouched = true; return 'OK'; } r[m[1]] = m[2]; return 'OK'; }
    if (c === 'ver') return 'v1.19-mesar'; if (c === 'clock') return '12:00 - 4/12/2026 UTC'; if (c === 'clock sync') return 'OK - clock set: 12:01 - 4/12/2026 UTC';
    if (c === 'gps') return r.gps; if (c === 'gps on') { r.gps = 'on, fix'; return 'ok'; } if (c === 'gps off') { r.gps = 'off'; return 'ok'; }
    if (c === 'sar') return 'MeSAR 0.5.0: akcja nie (auto), kanal klucz, tryb ' + r.mode + ', budzet 2%';
    if ((m = c.match(/^sar mode (\w+)$/))) { r.mode = m[1]; return 'OK - tryb ' + m[1]; }
    if (/^advert/.test(c)) return 'OK - Advert sent';
    return 'Unknown command';
  };
  window.__MS_MOCK_BLE = {
    scan() {}, disconnect() { out = null; },
    async connect(dev, onFrame) { out = onFrame; },
    async write(b) {
      b = Uint8Array.from(b); st.sent.push([...b]);
      const txt = (i) => dec.decode(b.subarray(i));
      switch (b[0]) {
        case 22: { const f = new Uint8Array(82); f[0] = 13; f[1] = 10; f[2] = 50; f[3] = 8; f.set(enc.encode('1 Dec 2026'), 8); f.set(enc.encode('Wio Tracker L1'), 20); f.set(enc.encode('v1.19-mesar'), 60); return emit(f); }
        case 1: return emit(selfInfo());
        case 6: { const t = new DataView(b.buffer).getUint32(1, true); if (t >= st.time) { st.time = t; return emit([0]); } return emit([1, 6]); }
        case 5: return emit([9, ...u32(st.time)]);
        case 20: return emit([12, 0x10, 0x0f, 0, 0, 0, 0, 0, 0, 0, 0]);
        case 31: { const c = st.chan[b[1]] || { name: '', key: new Array(16).fill(0) }; return emit([18, b[1], ...pad(c.name, 32), ...c.key]); }
        case 32: st.chan[b[1]] = { name: dec.decode(b.subarray(2, 34)).replace(/\0+$/, ''), key: [...b.subarray(34, 50)] }; return emit([0]);
        case 10: return emit(st.q.length ? st.q.shift() : [10]);
        case 40: return emit([21, ...enc.encode(Object.entries(st.vars).map(([k, v]) => k + ':' + v).join(','))]);
        case 41: { const [k, v] = txt(1).split(':'); if (k === 'bogus') return emit([1, 6]); st.vars[k] = v; return emit([0]); }
        case 8: st.name = txt(1); return emit([0]);
        case 14: { const d = new DataView(b.buffer); st.lat = d.getInt32(1, true) / 1e6; st.lon = d.getInt32(5, true) / 1e6; return emit([0]); }
        case 12: st.tx = (b[1] << 24) >> 24; return emit([0]);
        case 38: st.other = [b[1], b[2], b[3], b[4]]; return emit([0]);
        case 7: st.adverts = (st.adverts || []).concat(b[1]); return emit([0]);
        case 13: return emit([0]);
        case 4: { emit([2, 1, 0, 0, 0]); const f = new Uint8Array(148); f[0] = 3; f.set(RPK, 1); f[33] = 2; f[35] = 0; f.set(enc.encode('MeSAR-Woz'), 100); new DataView(f.buffer).setUint32(132, st.time, true); emit(f, 10); return emit([4, 0, 0, 0, 0], 20); }
        case 26: { const ok = txt(33) === 'tajne123'; st.logins = (st.logins || 0) + 1; emit([6, 0, 1, 2, 3, 4, 100, 0, 0, 0]); return emit(ok ? [0x85, 1, ...RPK.slice(0, 6)] : [0x86, 0, ...RPK.slice(0, 6)], 60); }
        case 2: { const c = txt(13); st.cli = (st.cli || []).concat(c); emit([6, 0, 1, 2, 3, 4, 100, 0, 0, 0]); if (c === 'reboot') return; const r = enc.encode(cliReply(c)); st.q.push([16, 40, 0, 0, ...RPK.slice(0, 6), 0, 1, ...u32(st.time), ...r]); return emit([0x83], 40); }
        case 19: st.rebooted = dec.decode(b.subarray(1)); return;
        default: return emit([1, 1]);
      }
    },
  };
})();
"""
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1440, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.add_init_script(MOCK)
    c.goto('http://127.0.0.1:8802/index.html'); c.wait_for_timeout(700)
    # bez radia: obie karty są, ale tylko z opisem
    assert c.locator('#rcCard').count() == 1 and c.locator('#rcNameSave').count() == 0
    grp = c.evaluate("(() => { const x = document.querySelector('#rcCard'); return x.parentElement.previousElementSibling ? x.parentElement.previousElementSibling.textContent : null; })()")
    assert grp == 'Radio i łączność', grp
    c.evaluate("import('./js/ble.js').then((m) => m.connect({ id: 'm1', name: 'MeSAR-TEST' }))"); c.wait_for_timeout(2500)
    assert c.locator('#rcNameSave').count() == 1, c.locator('#rcCard').inner_text()
    card = c.locator('#rcCard').inner_text()
    assert '869.618 MHz' in card and 'SF8' in card and 'tylko do odczytu' in card
    assert c.input_value('#rcName') == 'MeSAR-DOW'
    # nazwa
    c.fill('#rcName', 'MeSAR-Sztab'); c.click('#rcNameSave'); c.wait_for_timeout(500)
    assert c.evaluate("window.__st.name") == 'MeSAR-Sztab' and c.input_value('#rcName') == 'MeSAR-Sztab'
    # pozycja (przecinek zamiast kropki też działa)
    c.fill('#rcLat', '49,812345'); c.fill('#rcLon', '19.045678'); c.click('#rcPosSave'); c.wait_for_timeout(500)
    st = c.evaluate("window.__st"); assert abs(st['lat'] - 49.812345) < 1e-6 and abs(st['lon'] - 19.045678) < 1e-6, st
    c.fill('#rcLat', '149'); c.click('#rcPosSave'); c.wait_for_timeout(400)
    assert abs(c.evaluate("window.__st.lat") - 49.812345) < 1e-6   # błędna szerokość nie poszła do radia
    # odczyt GPS i zegara, ustawienie czasu
    c.click('#rcRead'); c.wait_for_timeout(700)
    assert c.locator('[data-rcc=gps]').is_checked() and 'różnica' in c.locator('#rcCard').inner_text()
    assert 'sar_id=0' in c.locator('#rcCard').inner_text() and c.locator('[data-rcvar="sar_id"]').count() == 0
    c.click('#rcClock'); c.wait_for_timeout(600)
    drift = c.evaluate("import('./js/radiocfg.js').then((m) => m.clockDrift())"); assert abs(drift) <= 2, drift
    c.uncheck('[data-rcc=gps]'); c.wait_for_timeout(500); assert c.evaluate("window.__st.vars.gps") == '0'
    c.fill('#rcGpsInt', '300'); c.click('#rcGpsIntSave'); c.wait_for_timeout(500); assert c.evaluate("window.__st.vars.gps_interval") == '300'
    # sar_* tylko dla aplikacji
    e = c.evaluate("import('./js/radiocfg.js').then((m) => m.setVar('sar_id', '5').then(() => 'ok', (x) => x.message))"); assert 'sama aplikacja' in e, e
    # adverty, telemetria, kontakty, moc
    c.click('#rcAdv0'); c.wait_for_timeout(250); c.click('#rcAdv1'); c.wait_for_timeout(250); assert c.evaluate("window.__st.adverts") == [0, 1]
    c.select_option('[data-rcs=telLoc]', '2'); c.wait_for_timeout(500); c.check('[data-rcc=manualAdd]'); c.wait_for_timeout(500)
    assert c.evaluate("window.__st.other") == [1, 8, 0, 0], c.evaluate("window.__st.other")
    c.select_option('[data-rcs=advLoc]', '1'); c.wait_for_timeout(500); assert c.evaluate("window.__st.other") == [1, 8, 1, 0]
    c.fill('#rcTx', '30'); c.click('#rcTxSave'); c.wait_for_timeout(400); assert c.evaluate("window.__st.tx") == 20   # ponad maksimum radia
    c.fill('#rcTx', '14'); c.click('#rcTxSave'); c.wait_for_timeout(500); assert c.evaluate("window.__st.tx") == 14
    # żadna ramka nie zmienia presetu radia (CMD 11 SET_RADIO_PARAMS) ani parametrów strojenia (21)
    assert not [f for f in c.evaluate("window.__st.sent") if f[0] in (11, 21)]

    # --- przekaźnik wozu ---
    assert 'Wybierz najpierw' in c.locator('#rptCard').inner_text()
    c.click('#rptLoad'); c.wait_for_timeout(700); c.click('[data-rpt]'); c.wait_for_timeout(600)
    assert c.locator('#rptPw').count() == 1 and c.get_attribute('#rptPw', 'type') == 'password'
    c.fill('#rptPw', 'zle'); c.click('#rptLogin'); c.wait_for_timeout(900)
    assert c.locator('#rptPw').count() == 1 and c.input_value('#rptPw') == ''   # złe hasło: dalej formularz logowania, pole wyczyszczone
    c.fill('#rptPw', 'tajne123'); c.click('#rptLogin'); c.wait_for_timeout(600)
    assert 'administrator' in c.locator('#rptCard').inner_text()
    c.wait_for_function("document.querySelector('[data-rc=\"rpt:name\"]') && /MeSAR 0.5.0/.test(document.querySelector('#rptCard').textContent)", timeout=30000)
    assert c.input_value('[data-rc="rpt:name"]') == 'MeSAR-Woz' and c.input_value('[data-rc="rpt:advert.interval"]') == '60'
    assert c.input_value('[data-rc="rpt:advert.loc"]') == 'none'
    # zapis: pozycja w advercie (wóz na mapie), nazwa, interwał; błędna wartość nie idzie radiem
    c.select_option('[data-rc="rpt:advert.loc"]', 'share'); c.click('[data-rptset="advert.loc"]'); c.wait_for_timeout(900)
    assert c.evaluate("window.__st.rpt['advert.loc']") == 'share'
    c.fill('[data-rc="rpt:name"]', 'MeSAR-Woz-2'); c.click('[data-rptset=name]'); c.wait_for_timeout(900); assert c.evaluate("window.__st.rpt.name") == 'MeSAR-Woz-2'
    c.fill('[data-rc="rpt:flood.advert.interval"]', '2'); c.click('[data-rptset="flood.advert.interval"]'); c.wait_for_timeout(600)
    assert c.evaluate("window.__st.rpt['flood.advert.interval']") == '12'
    c.fill('[data-rc="rpt:flood.advert.interval"]', '24'); c.click('[data-rptset="flood.advert.interval"]'); c.wait_for_timeout(900)
    assert c.evaluate("window.__st.rpt['flood.advert.interval']") == '24'
    # przyciski: tryb MeSAR, GPS, zegar
    c.click('[data-rptcmd="sar mode car"]'); c.wait_for_timeout(1500); assert 'tryb car' in c.locator('#rptCard').inner_text()
    c.click('[data-rptcmd="gps on"]'); c.wait_for_timeout(1500); assert 'on, fix' in c.locator('#rptCard').inner_text()
    c.click('[data-rptcmd="clock sync"]'); c.wait_for_timeout(900); assert '12:01' in c.locator('#rptCard').inner_text()
    # inne polecenie; preset radia zablokowany
    c.fill('#rptCli', 'get flood.max'); c.click('#rptCliSend'); c.wait_for_timeout(900); assert '> 8' in c.locator('#rptLog').inner_text()
    n = len(c.evaluate("window.__st.cli"))
    for bad in ['set radio 869.618,62.5,8,8', 'set freq 868.0', 'tempradio 868,125,9,5,10', 'SET  Radio 1,2,3,4', 'get prv.key']:
        c.fill('#rptCli', bad); c.click('#rptCliSend'); c.wait_for_timeout(350)
    assert len(c.evaluate("window.__st.cli")) == n and not c.evaluate("window.__presetTouched || false")
    e = c.evaluate("import('./js/radiocfg.js').then((m) => m.setRptField('radio', '868,125,9,5').then(() => 'ok', (x) => x.message))"); assert 'nie zmienia' in e, e
    # hasło: w podglądzie zamaskowane, nigdzie w pamięci urządzenia ani w HTML
    c.fill('#rptCli', 'set guest.password gosc77'); c.click('#rptCliSend'); c.wait_for_timeout(900)
    log = c.locator('#rptLog').inner_text(); assert 'gosc77' not in log and '•••' in log, log
    dump = c.evaluate("JSON.stringify(Object.entries(localStorage)) + JSON.stringify(Object.entries(sessionStorage)) + document.documentElement.outerHTML")
    assert 'tajne123' not in dump and 'gosc77' not in dump
    assert not [f for f in c.evaluate("window.__st.sent") if f[0] in (11, 21)]
    # restart przekaźnika → wylogowanie; restart radia wymaga słowa „reboot”
    c.click('#rptReboot'); c.wait_for_timeout(700); assert c.locator('#rptPw').count() == 1 and c.evaluate("window.__st.cli").pop() == 'reboot'
    c.click('#rcReboot'); c.wait_for_timeout(2000); assert c.evaluate("window.__st.rebooted") == 'reboot'
    # ratownik nie ma tych kart
    c.evaluate("localStorage.setItem('mesar.myId', '5'); localStorage.removeItem('mesar.dtab')"); c.reload(); c.wait_for_timeout(800)
    assert c.locator('#rcCard').count() == 0 and c.locator('#rptCard').count() == 0
    assert not errs, errs
    b.close()
srv.shutdown(); print('USTAWIENIA RADIA OK')
