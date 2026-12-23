#!/usr/bin/python3
"""MeSAR — pobieranie modelu terenu GUGiK prosto na serwer bazy (usługa mesar-teren, 23.12.2026).

Wcześniej robiły to zadania GitHub (tools/tiles/nmt5.py). Usługa terenu Geoportalu (WCS NMT GRID1) bywa jednak niedostępna godzinami,
więc serwer pobiera sam: jeden kawałek naraz, z najniższym priorytetem, a gdy Geoportal nie odpowiada — czeka i próbuje dalej.
Kolejność: powiat bielski co 1 m, potem województwa co 5 m. Kawałki mają te same nazwy i siatkę co w nmt5.py, więc te z Dysku Google
(dociąga je zadanie „mapy”) są od razu używane. Po wyłączeniu serwera praca rusza od miejsca, w którym stanęła.
W trybie akcji usługa stoi (mesarctl akcja on/off, ConditionPathExists w mesar-teren.service) — łącze jest wtedy dla akcji.
  /opt/mesar/data/tiles/nmt1/bielski.tif, nmt5/<woj>.tif   gotowe pliki (GeoTIFF COG, EPSG:2180, wysokości PL-KRON86-NH)
  /opt/mesar/data/tiles/.stan/nmt.json                     postęp (panel → Mapy, zadanie „nmt”)
  /opt/mesar/data/tiles/.stan/teren/<zbiór>.gotowe         komplet — kawałki tmp-* już niepotrzebne
"""
import json, os, shutil, subprocess, sys, time, urllib.request

CEL = os.environ.get('TEREN_CEL', '/opt/mesar/data/tiles')
WCS = os.environ.get('TEREN_WCS', 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF')
PRZERWA = float(os.environ.get('TEREN_PRZERWA', '600'))   # s — tyle czekamy, gdy Geoportal nie odpowiada
COVERAGE = 'DTM_PL-KRON86-NH_TIFF'
PROBY = 3                                                 # tyle razy próbujemy kawałek, gdy Geoportal działa, a tego kawałka nie wydaje
# prostokąty jak WOJ_BBOX w tools/tiles/nmt.py (test sprawdza zgodność)
ZBIORY = [('nmt1', 'bielski', 'Powiat bielski co 1 m', (18.78, 49.62, 19.33, 49.98), 1.0, 5000.0)] + [
    ('nmt5', k, n + ' co 5 m', b, 5.0, 10000.0) for k, n, b in [
        ('12', 'Małopolskie', (19.05, 49.15, 21.45, 50.55)), ('18', 'Podkarpackie', (21.1, 49.0, 23.6, 50.85)), ('10', 'Łódzkie', (18.05, 50.85, 20.7, 52.4)),
        ('02', 'Dolnośląskie', (14.8, 50.1, 17.8, 51.85)), ('06', 'Lubelskie', (21.6, 50.25, 24.15, 52.3)), ('14', 'Mazowieckie', (19.25, 51.0, 23.15, 53.5)),
        ('30', 'Wielkopolskie', (15.75, 51.05, 19.1, 53.7)), ('08', 'Lubuskie', (14.5, 51.35, 16.45, 53.15)), ('04', 'Kujawsko-pomorskie', (17.2, 52.3, 19.8, 53.8)),
        ('20', 'Podlaskie', (21.55, 52.25, 23.95, 54.45)), ('28', 'Warmińsko-mazurskie', (19.1, 53.1, 22.9, 54.5)), ('32', 'Zachodniopomorskie', (14.1, 52.6, 17.0, 54.6))]]
STAN = {'stan': 'start', 'zbiory': []}


def pisz(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + '.tmp', 'w') as f:
        json.dump(d, f, ensure_ascii=False)
    os.replace(p + '.tmp', p)


def stan(**k):
    STAN.update(k, kiedy=int(time.time()))
    pisz(f'{CEL}/.stan/nmt.json', STAN)


def to2180(lon, lat):
    r = subprocess.run(['gdaltransform', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2180', '-output_xy'], input=f'{lon} {lat}\n', capture_output=True, text=True, check=True)
    x, y = r.stdout.split()[:2]
    return float(x), float(y)


def kawalki(bbox, c):
    """Siatka kawałków — dokładnie ta sama co w tools/tiles/nmt5.py"""
    w, s, e, n = bbox
    p = [to2180(lo, la) for lo, la in [(w, s), (w, n), (e, s), (e, n)]]
    x0, x1, y0, y1 = min(q[0] for q in p), max(q[0] for q in p), min(q[1] for q in p), max(q[1] for q in p)
    out = []
    xx = x0
    while xx < x1:
        yy = y0
        while yy < y1:
            out.append((xx, yy))
            yy += c
        xx += c
    return out


def zyje():
    try:
        with urllib.request.urlopen(f'{WCS}?SERVICE=WCS&REQUEST=GetCapabilities', timeout=60) as r:
            return r.status == 200 and b'DTM_PL' in r.read(200000)
    except Exception:
        return False


def pobierz(f, x, y, c, res, svc):
    px = str(int(c / res))
    try:
        r = subprocess.run(['gdalwarp', '-q', '-overwrite', '-of', 'GTiff', '-t_srs', 'EPSG:2180', '-te', str(x), str(y), str(x + c), str(y + c), '-ts', px, px, '-r', 'average',
                            '-ot', 'Float32', '-dstnodata', '-9999', '-co', 'COMPRESS=LZW', '-co', 'PREDICTOR=3', svc, f + '.part'], capture_output=True, text=True, timeout=3600)
        if r.returncode == 0:
            os.replace(f + '.part', f)
            return ''
        return r.stderr.strip()[:200] or f'gdalwarp: kod {r.returncode}'
    except subprocess.TimeoutExpired:
        return 'przekroczony czas (60 min)'


def sklej(tmp, pliki, out):
    vrt, part = f'{tmp}/all.vrt', out + '.part'
    with open(f'{tmp}/lista.txt', 'w') as f:
        f.write('\n'.join(pliki))
    subprocess.run(['gdalbuildvrt', '-q', '-overwrite', '-input_file_list', f'{tmp}/lista.txt', vrt], check=True)
    subprocess.run(['gdal_translate', '-q', '-of', 'COG', '-co', 'COMPRESS=LZW', '-co', 'PREDICTOR=FLOATING_POINT', '-co', 'BLOCKSIZE=512', '-co', 'BIGTIFF=YES',
                    '-co', 'OVERVIEWS=AUTO', vrt, part], check=True)
    os.replace(part, out)


def zbior(i):
    folder, nazwa, opis, bbox, res, c = ZBIORY[i]
    znak = f'{CEL}/.stan/teren/{nazwa}.gotowe'
    z = STAN['zbiory'][i]
    out, tmp = f'{CEL}/{folder}/{nazwa}.tif', f'{CEL}/{folder}/tmp-{nazwa}'
    if os.path.exists(znak) and os.path.exists(out):
        z['gotowe'] = z['razem'] = z['razem'] or 1
        z['koniec'] = True
        return True
    os.makedirs(tmp, exist_ok=True)
    svc = f'{tmp}/wcs.xml'
    with open(svc, 'w') as f:
        f.write(f'<WCS_GDAL><ServiceURL>{WCS}?</ServiceURL><CoverageName>{COVERAGE}</CoverageName><Timeout>600</Timeout><BlockXSize>2048</BlockXSize><BlockYSize>2048</BlockYSize></WCS_GDAL>')
    ks = [(f'{tmp}/{int(x)}_{int(y)}.tif', x, y) for x, y in kawalki(bbox, c)]
    ile = lambda: sum(os.path.exists(f) for f, _, _ in ks)
    nowe = pod_rzad = 0
    for proba in range(PROBY):
        for f, x, y in ks:
            if os.path.exists(f):
                continue
            while True:
                z.update(gotowe=ile(), razem=len(ks))
                stan(stan='pobiera', teraz=opis)
                t = time.time()
                blad = pobierz(f, x, y, c, res, svc)
                if not blad:
                    nowe += 1
                    pod_rzad = 0
                    print(f'{opis}: {os.path.basename(f)} OK, {time.time() - t:.0f} s', flush=True)
                    break
                print(f'{opis}: {os.path.basename(f)} błąd: {blad}', flush=True)
                pod_rzad += 1
                if zyje():
                    if pod_rzad >= 3:                     # opis usługi działa, a danych nie wydaje — nie męczymy jej
                        stan(stan='czeka', teraz=opis)
                        time.sleep(PRZERWA)
                    break                                 # Geoportal działa, tylko ten kawałek się nie udał — wrócimy do niego w następnej rundzie
                stan(stan='czeka', teraz=opis, blad='Geoportal nie odpowiada')
                while not zyje():
                    time.sleep(PRZERWA)
                    stan(stan='czeka')
                STAN.pop('blad', None)
        if ile() == len(ks):
            break
    z.update(gotowe=ile(), razem=len(ks))
    jest = [f for f, _, _ in ks if os.path.exists(f)]
    if jest and (nowe or not os.path.exists(out) or len(jest) == len(ks)):
        stan(stan='składa', teraz=opis)
        sklej(tmp, jest, out)
        print(f'{out}: {os.path.getsize(out) / 1e6:.0f} MB, kawałki {len(jest)}/{len(ks)}', flush=True)
    if len(jest) < len(ks):
        return False
    pisz(znak, {'kiedy': time.strftime('%Y-%m-%d %H:%M'), 'kawalki': len(ks)})
    shutil.rmtree(tmp, ignore_errors=True)
    z['koniec'] = True
    return True


def main():
    for folder, nazwa, opis, bbox, res, c in ZBIORY:
        n = len(kawalki(bbox, c))
        tmp = f'{CEL}/{folder}/tmp-{nazwa}'
        ma = len([x for x in os.listdir(tmp) if x.endswith('.tif')]) if os.path.isdir(tmp) else 0
        STAN['zbiory'].append({'id': nazwa, 'opis': opis, 'gotowe': min(ma, n), 'razem': n})
    if '--plan' in sys.argv:
        print(json.dumps(STAN['zbiory'], ensure_ascii=False, indent=1))
        return 0
    ok = True
    for i in range(len(ZBIORY)):
        ok = zbior(i) and ok
        stan()
        spis = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'mapy.py')     # świeży spis dla panelu
        if os.path.exists(spis):
            subprocess.run([sys.executable, spis, '--cel', CEL, '--spis'], stdout=subprocess.DEVNULL)
    stan(stan='gotowe' if ok else 'braki', teraz='')
    print('Koniec: ' + ('komplet' if ok else 'części kawałków brakuje — następna próba po restarcie usługi'), flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
