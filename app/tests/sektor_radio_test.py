"""Telefon ratownika przekazuje radiu (atrapa) zespół, sektor i zadanie przez sar_frame — po połączeniu i po zmianie."""
import http.server, threading, functools, os, json, base64
from playwright.sync_api import sync_playwright
T = os.path.dirname(__file__); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8855), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
MOCK = r"""
if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','1'); localStorage.setItem('mesar.channel', JSON.stringify({name:'gpr', secret:'00112233445566778899aabbccddeeff'}));}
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
        case 41: { const t = txt(1), i = t.indexOf(':'), k = t.slice(0, i), v = t.slice(i + 1); (st.log = st.log || []).push(k + ':' + v); st.vars[k] = v; return emit([0]); }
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
    c = b.new_page(viewport={'width': 390, 'height': 844}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(MOCK)
    c.goto('http://127.0.0.1:8855/index.html'); c.wait_for_timeout(800)
    c.evaluate("""import('./js/sar.js').then(({ A, me }) => {
      A.action = { id: 777, name: 'Test', baseLat: 49.8, baseLon: 19.05, interval: 60, joined: true, startedAt: Date.now() };
      A.teams.set(2, { no: 2, kind: 0, nav: 1, ids: [1], name: 'STP-02' }); me.team = 2;
      A.sectors.set(4, { no: 4, team: 2, status: 0, points: [{ lat: 49.80, lon: 19.05 }, { lat: 49.81, lon: 19.05 }, { lat: 49.81, lon: 19.07 }] }); A.mySector = 4;
    })"""); c.wait_for_timeout(300)
    c.evaluate("import('./js/ble.js').then((m) => m.connect({ id: 'm1', name: 'MeshCore-1a2b3c4d' }))"); c.wait_for_timeout(11000)
    log = c.evaluate("window.__st.log || []")
    fr = [x for x in log if x.startswith('sar_frame:')]
    types = []
    for x in fr:
        v = x.split(':', 1)[1]; raw = base64.urlsafe_b64decode(v + '=' * (-len(v) % 4)); types.append(raw[0])
    print('zmienne:', [x[:24] for x in log]); print('typy ramek:', types)
    assert 0x10 in types and 8 in types, (log, types)
    assert not errs, errs
    print('OK sar_frame')
