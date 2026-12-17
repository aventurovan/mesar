"""Podpisy dowództwa (17.12.2026) w przeglądarce: dowódca wysyła podpisaną AKCJĘ (dłuższą o 68 B), ratownik z radia
przyjmuje tylko podpisaną, z internetu — także bez podpisu; zmieniona ramka i obce ziarno są odrzucane."""
import http.server, threading, functools, os, json, subprocess
from playwright.sync_api import sync_playwright
T = os.path.dirname(__file__); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8858), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
K = json.loads(subprocess.check_output(['node', '-e', '''const c=require("crypto");const g=()=>{const {privateKey,publicKey}=c.generateKeyPairSync("ed25519");const h=s=>Buffer.from(s,"base64url").toString("hex");return {seed:h(privateKey.export({format:"jwk"}).d),pub:h(publicKey.export({format:"jwk"}).x)}};console.log(JSON.stringify({k:g(),o:g()}))''']))

JS = """async ({ pub, seed, obcy }) => {
  globalThis.MESAR_TEST_CMD_PUB = pub;
  localStorage.clear();
  const cs = await import('./js/cmdsig.js');
  const S = await import('./js/sar.js');
  const P = await import('./js/sarproto.js');
  const out = {};
  out.obcy = await cs.setCmdSeed(obcy);
  out.swoj = await cs.setCmdSeed(seed);
  // dowódca: start akcji przez atrapę radia
  S.me.id = 0;
  const sent = [];
  S.setTransport({ send: async (t) => { sent.push(t); }, sendNet: async () => {} });
  await S.startAction({ name: 'Test podpisu', lat: 49.77335, lon: 18.97189 });
  const akcja = sent.find((t) => P.fromText(t, null).type === P.T.ACTION);
  out.dl = P.unb64u(akcja.slice(1)).length;
  const bez = P.toText(P.fromText(akcja, null), null);   // ta sama ramka bez podpisu
  out.dlBez = P.unb64u(bez.slice(1)).length;
  const id = S.A.action.id;
  // ratownik
  S.setTransport(null); S.resetLocal && S.resetLocal();
  for (const k of Object.keys(localStorage)) if (k !== 'mesar.cmdSeed') localStorage.removeItem(k);
  S.A.action = null; S.A.offered = null; S.me.id = 7;
  const wait = () => new Promise((r) => setTimeout(r, 400));
  S.onText('baza', bez, { via: 'radio' }); await wait();
  out.bezRadio = !!(S.A.offered || S.A.action);
  const b = P.unb64u(akcja.slice(1)); b[9] ^= 1;
  S.onText('baza', P.PREFIX + P.b64u(b), { via: 'radio' }); await wait();
  out.zmieniona = !!(S.A.offered || S.A.action);
  S.onText('baza', akcja, { via: 'radio' }); await wait();
  out.podpisRadio = !!((S.A.offered && S.A.offered.id === id) || (S.A.action && S.A.action.id === id));
  S.A.offered = null; S.A.action = null;
  const net = P.toText({ ...P.fromText(akcja, null), seq: (P.fromText(akcja, null).seq + 5) & 0xffff }, null);
  S.onText('baza', net, { via: 'net' }); await wait();
  out.bezNet = !!(S.A.offered || S.A.action);
  return out;
}"""

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.goto('http://127.0.0.1:8858/ekran.html')
    r = pg.evaluate(JS, {'pub': K['k']['pub'], 'seed': K['k']['seed'], 'obcy': K['o']['seed']})
    print(r)
    assert r['obcy'] is False and r['swoj'] is True
    assert r['dl'] == r['dlBez'] + 68, 'AKCJA od dowódcy z podpisem'
    assert r['bezRadio'] is False, 'AKCJA bez podpisu z radia odrzucona'
    assert r['zmieniona'] is False, 'zmieniona AKCJA odrzucona'
    assert r['podpisRadio'] is True, 'podpisana AKCJA z radia przyjęta'
    assert r['bezNet'] is True, 'z internetu bez podpisu przyjęta'
    b.close()
print('OK PODPIS E2E')
