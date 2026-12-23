"""Pobieranie terenu na serwerze bazy (serwer-bazy/narzedzia/teren.py): siatka jak w nmt5.py, wznawianie, czekanie na Geoportal, komplet, braki."""
import json, os, re, stat, subprocess, sys, tempfile
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
sys.path.insert(0, os.path.join(R, 'serwer-bazy', 'narzedzia')); sys.dont_write_bytecode = True
import teren
ns = {}; exec(re.search(r'WOJ_BBOX = \{.*?\}', open(f'{R}/tools/tiles/nmt.py').read(), re.S)[0], ns)
assert all(ns['WOJ_BBOX'][z[1]] == z[3] for z in teren.ZBIORY if z[0] == 'nmt5'); print('prostokąty jak w nmt.py OK')
nazwy = {f'{int(x)}_{int(y)}.tif' for x, y in teren.kawalki(ns['WOJ_BBOX']['12'], 10000.0)}
assert len(nazwy) == 288 and {'503541_142498.tif', '673541_272498.tif', '673541_292498.tif'} <= nazwy; print('nazwy kawałków jak na Dysku OK')

T = tempfile.mkdtemp(); teren.CEL = T; teren.PRZERWA = 0
teren.ZBIORY = [('nmt1', 'proba', 'Próba', (19.0, 49.8, 19.02, 49.81), 50.0, 1000.0)]
n = len(teren.kawalki(teren.ZBIORY[0][3], 1000.0)); zle = {}; zycie = []; pobrane = []
def pob(f, x, y, c, res, svc):
    k = os.path.basename(f)
    if zle.get(k, 0): zle[k] -= 1; return 'błąd'
    pobrane.append(k)
    subprocess.run(['gdal_create', '-q', '-of', 'GTiff', '-ot', 'Float32', '-outsize', '20', '20', '-burn', '400', '-a_srs', 'EPSG:2180', '-a_ullr', str(x), str(y + c), str(x + c), str(y), f], check=True); return ''
teren.pobierz = pob; teren.zyje = lambda: zycie.pop(0) if zycie else True
def uruchom():
    teren.STAN.clear(); teren.STAN.update(stan='start', zbiory=[]); pobrane.clear(); teren.main(); return json.load(open(f'{T}/.stan/nmt.json'))
ks = [f'{int(x)}_{int(y)}.tif' for x, y in teren.kawalki(teren.ZBIORY[0][3], 1000.0)]
zle[ks[1]] = 99
s = uruchom(); assert s['stan'] == 'braki' and s['zbiory'][0]['gotowe'] == n - 1 and os.path.exists(f'{T}/nmt1/proba.tif') and not os.path.exists(f'{T}/.stan/teren/proba.gotowe'); print('braki: plik jest, kawałki zostają OK')
zle.clear(); zle[ks[1]] = 1; zycie[:] = [False, False, False, True]
s = uruchom(); assert pobrane == [ks[1]] and s['stan'] == 'gotowe' and 'blad' not in s and not os.path.isdir(f'{T}/nmt1/tmp-proba'); print('wznowienie i czekanie na Geoportal OK')
s = uruchom(); assert not pobrane and s['stan'] == 'gotowe' and s['zbiory'][0]['koniec']; print('po komplecie nic nie pobiera OK')
print('WSZYSTKO OK')
