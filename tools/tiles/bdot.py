"""MeSAR — wektorowa mapa BDOT10k dla jednego województwa → PMTiles (kafelki wektorowe MVT) do kosza R2.

Każdy powiat: paczka GPKG z opendata.geoportal.gov.pl (schemat 2021) → wybrane klasy do jednego GPKG województwa → PMTiles z14/15.
Warstwy w kafelkach (pole k = dwuliterowy kod klasy BDOT10k, np. LZ las, WP woda, DR droga, RS rzeka/strumień):
  pokrycie   OT_PT**_A  (las, woda, łąki, uprawy, zabudowa, grunty…) + OT_OIMK_A (MK: bagno, teren podmokły)   od z8
  budynki    OT_BUBD_A  (funkcja, liczba kondygnacji — do 2.5D/3D)             od z14
  komunikacja OT_SK**_L (drogi, jezdnie, ciągi piesze, tory…)                 od z9
  wody       OT_SW**_L  (rzeki i strumienie, kanały, rowy)                     od z10
  nazwy      OT_ADMS_P  (miejscowości)                                         od z8
  lasy       wydzielenia leśne Lasów Państwowych z Banku Danych o Lasach (WFS BDL, od 7.12.2026)   od z12
             pola: oddz (nr oddziału), wydz (litera wydzielenia), typ (rodzaj powierzchni, np. D-STAN drzewostan, HAL hala…),
             gat (gatunek panujący: SO, ŚW, JD, BK…), wiek (wiek gatunku panującego), nadl (nadleśnictwo),
             pow (powierzchnia w ha), les (nr leśnictwa), adr (adres leśny BDL, np. „12-06-1-03-197 -d -00”)
             Źródło: https://wfs.bdl.lasy.gov.pl/geoserver/BDL/ows, warstwy BDL:RDLP_<nazwa>_wydzielenia (EPSG:2180).
             Tylko lasy w zarządzie PGL LP (bez lasów prywatnych). Pobieramy wszystkie RDLP przecinające zasięg województwa.
Atrybuty skrócone: rodzaj, kat (kategoria), klasa, naw (materiał nawierzchni), nazwa, kond (kondygnacje), fun (funkcja ogólna),
  nr (numer drogi), szer (szerokość nawierzchni, m), pol (położenie: most, tunel), ul (ulica: cecha + nazwa z TERYT ULIC).
Raport (log i raport.json): pola w paczkach i liczba obiektów dla każdej pary (k, rodzaj) — z niego dopasowujemy styl i „Teren”.

  python3 tools/tiles/bdot.py --woj 24 --out out
Wymaga GDAL ≥ 3.8 (sterownik PMTiles). Plik większy niż --max-mb dzieli go-pmtiles (pmtiles extract) na części 2×2, 3×3…"""
import argparse, glob, json, os, re, shutil, subprocess, sys, time, urllib.request, zipfile

BDOT = 'https://opendata.geoportal.gov.pl/bdot10k/schemat2021/GPKG/{woj}/{pow}_GPKG.zip'
WOJ = {'02': 'dolnośląskie', '04': 'kujawsko-pomorskie', '06': 'lubelskie', '08': 'lubuskie', '10': 'łódzkie', '12': 'małopolskie',
       '14': 'mazowieckie', '16': 'opolskie', '18': 'podkarpackie', '20': 'podlaskie', '22': 'pomorskie', '24': 'śląskie',
       '26': 'świętokrzyskie', '28': 'warmińsko-mazurskie', '30': 'wielkopolskie', '32': 'zachodniopomorskie'}
LAYERS = [  # (wzorzec klasy, warstwa w kafelkach, minzoom)
    (r'OT_PT([A-Z]{2})_A', 'pokrycie', 8),
    (r'OT_OI(MK)_A', 'pokrycie', 8),        # mokradło: rodzaj bagno / teren podmokły (Vademecum BDOT10k)
    (r'OT_BU(BD)_A', 'budynki', 14),
    (r'OT_SK([A-Z]{2})_L', 'komunikacja', 9),
    (r'OT_SW([A-Z]{2})_L', 'wody', 10),
    (r'OT_AD(MS)_P', 'nazwy', 8),
    (r'OT_OI(OR)_L', 'obiekty', 13),       # obiekty orientacyjne liniowe: ogrodzenia trwałe, wały, mury
    (r'OT_BU(IN)_L', 'obiekty', 13),       # budowle inżynierskie: mosty, kładki, przepusty, wiadukty
    (r'OT_OI(OR)_P', 'punkty', 13),        # obiekty orientacyjne punktowe: ambony myśliwskie, krzyże, kapliczki, źródła…
    (r'OT_BU(IN)_P', 'punkty', 13),        # przepusty i inne budowle punktowe
]
BDL_WFS = 'https://wfs.bdl.lasy.gov.pl/geoserver/BDL/ows'
missing = {}   # warstwa BDL → ile wydzieleń nie udało się pobrać
RDLP = ['Białystok', 'Gdańsk', 'Katowice', 'Kraków', 'Krosno', 'Lublin', 'Olsztyn', 'Piła', 'Poznań', 'Radom', 'Szczecin', 'Szczecinek',
        'Toruń', 'Warszawa', 'Wrocław', 'Zielona_Góra', 'Łódź']
LASY = ('lasy', 12)   # warstwa w kafelkach, minzoom
FIELDS = [  # (wzorzec nazwy pola BDOT, krótka nazwa)
    (r'^rodzaj', 'rodzaj'), (r'^kategoriazarz', 'kat'), (r'^klasa', 'klasa'), (r'^material', 'naw'), (r'^nazwa$', 'nazwa'),
    (r'kondygn', 'kond'), (r'^funogol', 'fun'),
    (r'^numerdrogi$', 'nr'), (r'^szerokoscnawierzchni$', 'szer'), (r'^polozenie$', 'pol'),   # numer drogi (S52, DK…), szerokość jezdni [m], położenie (most, tunel)
]
# nazwa ulicy z TERYT ULIC (jezdnie, ciągi piesze): „ul. Mickiewicza”, „al. Andersa” — cecha + główna część nazwy (5.12.2026)
UL = ('ulicacecha', 'ulicanazwa1')

def sh(cmd, check=True):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if check and r.returncode: raise RuntimeError(f'{cmd[0]}: {r.stderr.strip()[:400]}')
    return r

def exists(url):
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60) as r: return r.status == 200
        except urllib.error.HTTPError as e:
            if e.code == 404: return False
        except Exception: pass
        time.sleep(5)
    return False

def powiaty(woj):
    codes = [f'{woj}{n:02d}' for n in list(range(1, 41)) + list(range(61, 81))]
    found = [c for c in codes if exists(BDOT.format(woj=woj, pow=c))]
    print(f'województwo {woj} ({WOJ.get(woj, "?")}): {len(found)} powiatów: {" ".join(found)}', flush=True)
    return found

def layer_info(gpkg):
    """{warstwa: (pola, kolumna geometrii)}"""
    out = {}
    for ln in sh(['ogrinfo', '-q', gpkg], check=False).stdout.splitlines():
        m = re.match(r'\s*\d+:\s*(\S+)', ln)
        if not m: continue
        name = m.group(1); info = sh(['ogrinfo', '-so', gpkg, name], check=False).stdout
        g = re.search(r'Geometry Column = (\S+)', info)
        flds = re.findall(r'^(\w+): (?:String|Integer|Integer64|Real|Date|DateTime|Boolean)', info, re.M)
        out[name] = (flds, g.group(1) if g else 'geom')
    return out

def collect(woj, pows, tmp, gpkg, report):
    for p in pows:
        z = os.path.join(tmp, f'{p}.zip'); d = os.path.join(tmp, p)
        for i in range(4):
            try: urllib.request.urlretrieve(BDOT.format(woj=woj, pow=p), z); break
            except Exception as e: print(f'  {p}: {e} ({i + 1}/4)', file=sys.stderr, flush=True); time.sleep(20)
        else: print(f'UWAGA: nie pobrano {p}', file=sys.stderr); continue
        zipfile.ZipFile(z).extractall(d); os.remove(z)
        n = 0
        for src in glob.glob(os.path.join(d, '**', '*.gpkg'), recursive=True):
            for lay, (flds, geom) in layer_info(src).items():
                for pat, tgt, _ in LAYERS:
                    m = re.search(pat, lay.upper())
                    if not m: continue
                    k = m.group(1); sel = []
                    report['pola'].setdefault(m.group(0), flds)
                    for fp, short in FIELDS:
                        f = next((x for x in flds if re.search(fp, x, re.I)), None)
                        if f and short not in [s for _, s in sel]: sel.append((f, short))
                    # numer drogi: „E462|E75|S52” → „S52” (ostatni człon; numery europejskie pomijamy)
                    cols = ', '.join((f'replace("{f}", rtrim("{f}", replace("{f}", \'|\', \'\')), \'\') AS {s}' if s == 'nr' else f'"{f}" AS {s}') for f, s in sel)
                    uf = [next((x for x in flds if x.lower() == u), None) for u in UL]
                    if uf[1]:
                        n1 = f'"{uf[1]}"'   # nazwa zaczynająca się od „Aleja”, „Plac”, „Rondo”… nie dostaje cechy (było „al. Aleja gen. …”)
                        full = ' OR '.join(f"lower({n1}) LIKE '{w}%'" for w in ('aleja', 'plac', 'rondo', 'ulica', 'osiedle', 'skwer', 'bulwar', 'park', 'droga', 'trakt', 'wybrzeże'))
                        ul = f"NULLIF(TRIM(CASE WHEN {full} THEN {n1} ELSE COALESCE(\"{uf[0]}\", '') || ' ' || COALESCE({n1}, '') END), '')" if uf[0] else n1
                        cols += (', ' if cols else '') + ul + ' AS ul'
                    sql = f'SELECT "{geom}", \'{k}\' AS k{", " + cols if cols else ""} FROM "{lay}"'
                    first = not os.path.exists(gpkg)
                    # -addfields: pierwsza warstwa źródłowa ustala kolumny celu; bez niego kat i klasa dróg (OT_SKDR) gubiły się, gdy
                    # pierwsza do „komunikacja” trafiła warstwa bez tych pól (poprawka 5.12.2026)
                    r = sh(['ogr2ogr', *(['-f', 'GPKG'] if first else ['-update', '-append', '-addfields']), gpkg, src, '-nln', tgt, '-t_srs', 'EPSG:4326',
                            '-nlt', 'PROMOTE_TO_MULTI', '-skipfailures', '-dialect', 'SQLite', '-sql', sql], check=False)
                    if r.returncode: print(f'  {p} {lay}: {r.stderr.strip()[:200]}', file=sys.stderr, flush=True)
                    else: n += 1
                    break
        shutil.rmtree(d, ignore_errors=True)
        print(f'  {p}: {n} warstw', flush=True)

def extent(gpkg, layer='pokrycie', bbox=None):
    if bbox: return bbox
    m = re.search(r'Extent: \(([-\d.]+), ([-\d.]+)\) - \(([-\d.]+), ([-\d.]+)\)', sh(['ogrinfo', '-so', gpkg, layer], check=False).stdout)
    return [float(x) for x in m.groups()] if m else None

def wfs_fetch(layer, bb, out, page=5000):
    """GetFeature WFS 1.1.0 (GeoServer BDL): GeoJSON w EPSG:4326 (dł., szer.), stronicowanie startIndex + sortBy → plik GeoJSONSeq.
    Sterownik WFS GDAL zwracał 0 obiektów (kolejność osi / polskie nazwy warstw) — dlatego zapytania wprost (7.12.2026)."""
    from urllib.parse import urlencode
    base = {'service': 'WFS', 'version': '1.1.0', 'request': 'GetFeature', 'typeName': layer, 'srsName': 'EPSG:4326',
            'bbox': ','.join(str(v) for v in bb) + ',EPSG:4326'}
    def get(params, tries=4):
        for i in range(tries):
            try:
                with urllib.request.urlopen(BDL_WFS + '?' + urlencode(params), timeout=300) as r: return r.read()
            except Exception as ex:
                print(f'  {layer}: {ex} ({i + 1}/{tries})', file=sys.stderr, flush=True); time.sleep(20 * (i + 1))
        return None
    h = get({**base, 'resultType': 'hits'})
    m = re.search(rb'numberOfFeatures="(\d+)"', h or b'')
    total = int(m.group(1)) if m else 0
    if not total: return 0
    # 8.12.2026: porcja, w której jest choć jedno „psujące” wydzielenie, zawsze daje urwany JSON (RDLP Kraków: 25 tys. z 36 tys.
    # odpadało niezależnie od obciążenia). Zła porcja jest dzielona na pół aż do pojedynczych obiektów — pomijamy tylko te, które psują.
    n = 0; bad = []; shown = [0]
    def page_at(st, cnt):
        b = get({**base, 'outputFormat': 'application/json', 'maxFeatures': cnt, 'startIndex': st, 'sortBy': 'a_i_num'})
        try: return json.loads(b or b'').get('features', [])
        except ValueError:
            if shown[0] < 3:
                shown[0] += 1; print(f'  {layer}: zła odpowiedź od {st} (×{cnt}): …{(b or b"")[-300:]!r}', file=sys.stderr, flush=True)
            return None
    def fetch(st, cnt, f):
        feats = page_at(st, cnt)
        if feats is None and cnt == page:   # cała porcja: może chwilowe przeciążenie — jedna powtórka po przerwie
            time.sleep(60); feats = page_at(st, cnt)
        if feats is not None:
            for ft in feats: f.write(json.dumps(ft, ensure_ascii=False) + '\n')
            return len(feats)
        if cnt == 1 or len(bad) > 300:   # pojedynczy zły obiekt (albo serwer w ogóle nie działa — nie dzielimy w nieskończoność)
            bad.append((st, cnt)); return 0
        h = cnt // 2
        return fetch(st, h, f) + fetch(st + h, cnt - h, f)
    with open(out, 'w') as f:
        for start in range(0, total, page):
            got = fetch(start, min(page, total - start), f); n += got
            if got < min(page, total - start): print(f'  {layer}: od {start}: {got} z {min(page, total - start)}', file=sys.stderr, flush=True)
    if bad: print(f'  {layer}: pominięte (początek, ile): {bad[:30]}{" …" if len(bad) > 30 else ""}', file=sys.stderr, flush=True)
    missing[layer] = max(0, total - n)
    if missing[layer]: print(f'::warning::{layer}: brakuje {missing[layer]} z {total} wydzieleń (serwer BDL nie oddał danych)', flush=True)
    print(f'  {layer}: {n}/{total}', flush=True)
    return n

LASY_R2 = 'mesar-tiles/tiles/bdot/lasy'   # całe RDLP pobrane raz z BDL (workflow „Lasy BDL → R2”, 8.12.2026)
PL_BB = [14.0, 48.9, 24.3, 55.0]

def r2_get(key, dst):
    if not os.environ.get('CLOUDFLARE_API_TOKEN'): return False
    r = sh(['npx', '--yes', 'wrangler@4', 'r2', 'object', 'get', f'{LASY_R2}/{key}', '--file', dst, '--remote'], check=False)
    return r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 0

def coords_bb(g, bb):
    if isinstance(g, (list, tuple)) and g and isinstance(g[0], (int, float)):
        bb[0] = min(bb[0], g[0]); bb[1] = min(bb[1], g[1]); bb[2] = max(bb[2], g[0]); bb[3] = max(bb[3], g[1])
    elif isinstance(g, (list, tuple)):
        for x in g: coords_bb(x, bb)

def wfs_fetch_ids(layer, out, chunk=1000):
    """całe RDLP bez stronicowania przez startIndex (8.12.2026: przy startIndex > 0 serwer BDL urywał odpowiedź — z 205 tys. wydzieleń
    Katowic przychodziło 5 tys.). Najpierw lista a_i_num (same numery, małe odpowiedzi, kolejne strony przez a_i_num > ostatni),
    potem pełne wydzielenia zakresami numerów; zły zakres dzielony na pół aż do pojedynczego wydzielenia."""
    from urllib.parse import urlencode
    def get(params, tries=4):
        for i in range(tries):
            try:
                with urllib.request.urlopen(BDL_WFS + '?' + urlencode(params), timeout=300) as r: b = r.read()
                return json.loads(b).get('features', [])
            except Exception as ex:
                print(f'  {layer}: {str(ex)[:150]} ({i + 1}/{tries})', file=sys.stderr, flush=True); time.sleep(15 * (i + 1))
        return None
    base = {'service': 'WFS', 'version': '1.1.0', 'request': 'GetFeature', 'typeName': layer, 'srsName': 'EPSG:4326',
            'outputFormat': 'application/json', 'sortBy': 'a_i_num'}
    ids = []; last = -1; size = 20000
    while True:
        fs = get({**base, 'propertyName': 'a_i_num', 'maxFeatures': size, 'CQL_FILTER': f'a_i_num>{last}'})
        if fs is None:
            if size > 500: size //= 4; continue
            print(f'::warning::{layer}: lista numerów urwana po {len(ids)}', flush=True); break
        got = [ft['properties']['a_i_num'] for ft in fs if ft.get('properties', {}).get('a_i_num') is not None]
        if not got: break
        ids += got; last = max(got)
        if len(fs) < size: break
    ids = sorted(set(ids)); total = len(ids); print(f'  {layer}: {total} numerów wydzieleń', flush=True)
    n = 0; bad = []
    def fetch(a, b, f):   # indeksy w ids, [a, b)
        fs = get({**base, 'maxFeatures': b - a + 10, 'CQL_FILTER': f'a_i_num>={ids[a]} AND a_i_num<={ids[b - 1]}'}, tries=2)
        if fs is not None:
            for ft in fs: f.write(json.dumps(ft, ensure_ascii=False) + '\n')
            return len(fs)
        if b - a == 1 or len(bad) > 500: bad.append(ids[a]); return 0
        h = (a + b) // 2
        return fetch(a, h, f) + fetch(h, b, f)
    t = time.time()
    with open(out, 'w') as f:
        for a in range(0, total, chunk):
            n += fetch(a, min(a + chunk, total), f)
            if a and a % (chunk * 20) == 0: print(f'  {layer}: {n}/{total} ({(time.time() - t) / 60:.0f} min)', flush=True)
    if bad: print(f'  {layer}: pominięte a_i_num: {bad[:30]}{" …" if len(bad) > 30 else ""}', file=sys.stderr, flush=True)
    missing[layer] = max(0, total - n)
    if missing[layer]: print(f'::warning::{layer}: brakuje {missing[layer]} z {total} wydzieleń', flush=True)
    print(f'  {layer}: {n}/{total}', flush=True)
    return n

def rdlp_dump(rd, out, per_part=40000):
    """całe RDLP z BDL → <out>/lasy/<rd>-<n>.geojsonl.gz (po 40 tys. wydzieleń) + <rd>.json (liczby, braki, zasięg)"""
    import gzip
    d = os.path.join(out, 'lasy'); os.makedirs(d, exist_ok=True)
    lay = f'BDL:RDLP_{rd}_wydzielenia'; raw = os.path.join(d, f'{rd}.geojsonl')
    t0 = time.time(); n = wfs_fetch_ids(lay, raw)
    bb = [180.0, 90.0, -180.0, -90.0]; parts = []; f = None; k = 0
    if n:
        for line in open(raw):
            if f is None or k >= per_part:
                if f: f.close()
                name = f'{rd}-{len(parts) + 1}.geojsonl.gz'; parts.append(name); f = gzip.open(os.path.join(d, name), 'wt'); k = 0
            f.write(line); k += 1
            try: coords_bb((json.loads(line).get('geometry') or {}).get('coordinates'), bb)
            except ValueError: pass
        if f: f.close()
        os.remove(raw)
    meta = {'rdlp': rd, 'n': n, 'missing': missing.get(lay, 0), 'bbox': [round(v, 5) for v in bb], 'parts': parts,
            'built': time.strftime('%Y-%m-%d'), 'minutes': round((time.time() - t0) / 60)}
    json.dump(meta, open(os.path.join(d, f'{rd}.json'), 'w'), ensure_ascii=False)
    print(f'RDLP {rd}: {n} wydzieleń, brak {meta["missing"]}, {len(parts)} części, {meta["minutes"]} min', flush=True)
    return meta

def from_r2(rd, bb, tmp):
    """wydzielenia RDLP z kopii w R2, gdy zachodzi na zasięg województwa → (plik GeoJSONSeq, braki) albo None, gdy kopii brak"""
    import gzip
    mf = os.path.join(tmp, f'lasy_{rd}.json')
    if not r2_get(f'{rd}.json', mf): return None
    m = json.load(open(mf)); b = m.get('bbox') or PL_BB
    if not m.get('n') or b[0] > bb[2] or b[2] < bb[0] or b[1] > bb[3] or b[3] < bb[1]: return ('', 0)
    raw = os.path.join(tmp, f'bdl_{rd}.geojsonl')
    with open(raw, 'w') as out:
        for p in m['parts']:
            gz = os.path.join(tmp, p)
            if not r2_get(p, gz): print(f'  lasy {rd}: brak części {p} w R2 — pobieram z BDL', file=sys.stderr, flush=True); return None
            with gzip.open(gz, 'rt') as f: shutil.copyfileobj(f, out)
            os.remove(gz)
    return (raw, m.get('missing', 0))

def forests(gpkg, tmp, report, bbox=None):
    """wydzielenia leśne z WFS Banku Danych o Lasach w zasięgu województwa → warstwa „lasy”"""
    bb = extent(gpkg, bbox=bbox)
    if not bb: print('lasy: brak zasięgu województwa — pomijam', flush=True); return
    w, s_, e, n = bb; report['lasy'] = {}
    # adr_for = „02-01-1-06-197 -d -00”: RR-NN-O-LL-oddział-wydzielenie-pododdział (stałe szerokości pierwszych pól)
    r = "replace(substr(adr_for, 12), ' ', '')"
    t = f"substr({r}, instr({r}, '-') + 1)"
    sql_tpl = ("SELECT {g}, substr({r}, 1, instr({r}, '-') - 1) AS oddz, substr({t}, 1, instr({t}, '-') - 1) AS wydz, "
               "area_type AS typ, species_cd AS gat, CAST(spec_age AS INTEGER) AS wiek, "
               # 8.12.2026: karta wydzielenia w aplikacji — powierzchnia (ha), nr leśnictwa, pełny adres leśny
               "ROUND(sub_area, 2) AS pow, substr(adr_for, 9, 2) AS les, adr_for AS adr, "
               "replace(substr(nazwa, 11, length(nazwa) - 15), '_', ' ') AS nadl FROM \"{lay}\"")
    for rd in RDLP:
        raw = os.path.join(tmp, f'bdl_{rd}.geojsonl'); spat = []
        got = from_r2(rd, [w, s_, e, n], tmp)
        if got is not None:
            if not got[0]: continue
            raw = got[0]; spat = ['-spat', str(w), str(s_), str(e), str(n)]
            if got[1]: missing[f'BDL:RDLP_{rd}_wydzielenia'] = got[1]
            cnt = 1
            print(f'  lasy {rd}: z kopii w R2', flush=True)
        else:
            cnt = wfs_fetch(f'BDL:RDLP_{rd}_wydzielenia', [w, s_, e, n], raw)
        if not cnt:
            if missing.get(f'BDL:RDLP_{rd}_wydzielenia'): report.setdefault('lasy_braki', {})[rd] = missing[f'BDL:RDLP_{rd}_wydzielenia']
            if os.path.exists(raw): os.remove(raw)
            continue
        src = raw; raw = os.path.join(tmp, f'bdl_{rd}.gpkg')
        if os.path.exists(raw): os.remove(raw)
        sh(['ogr2ogr', '-f', 'GPKG', raw, src, '-nln', 'raw', '-nlt', 'PROMOTE_TO_MULTI', '-skipfailures', *spat], check=False); os.remove(src)
        if spat:   # kopia z R2 to całe RDLP — liczymy tylko to, co weszło w zasięg województwa
            fc = re.search(r'Feature Count: (\d+)', sh(['ogrinfo', '-so', raw, 'raw'], check=False).stdout)
            cnt = int(fc.group(1)) if fc else 0
            if not cnt: os.remove(raw); continue
        info = layer_info(raw).get('raw')
        if not info: print(f'  lasy {rd}: brak warstwy po konwersji', file=sys.stderr, flush=True); continue
        if 'adr_for' not in info[0]: print(f'  lasy {rd}: brak pola adr_for, pola: {info[0]}', file=sys.stderr, flush=True); continue
        sql = sql_tpl.format(g=f'"{info[1]}"', r=r, t=t, lay='raw')
        res = sh(['ogr2ogr', *(['-update', '-append', '-addfields'] if os.path.exists(gpkg) else ['-f', 'GPKG']), gpkg, raw, '-nln', LASY[0], '-nlt', 'PROMOTE_TO_MULTI', '-skipfailures',
                  '-dialect', 'SQLite', '-sql', sql], check=False)
        if res.returncode: print(f'  lasy {rd}: {res.stderr.strip()[:300]}', file=sys.stderr, flush=True)
        report['lasy'][rd] = cnt
        if missing.get(f'BDL:RDLP_{rd}_wydzielenia'): report.setdefault('lasy_braki', {})[rd] = missing[f'BDL:RDLP_{rd}_wydzielenia']
        print(f'  lasy {rd}: {cnt} wydzieleń', flush=True)
        os.remove(raw)

def stats(gpkg, report):
    for _, tgt, _ in LAYERS:
        cols = sh(['ogrinfo', '-so', gpkg, tgt], check=False).stdout
        if 'Feature Count' not in cols: continue
        has_r = re.search(r'^rodzaj:', cols, re.M)
        if tgt == 'komunikacja' and re.search(r'^klasa:', cols, re.M):
            kq = f'SELECT k, klasa AS r, COUNT(*) AS n FROM {tgt} GROUP BY k, r ORDER BY k, n DESC'
            out = sh(['ogrinfo', '-q', gpkg, '-dialect', 'SQLite', '-sql', kq], check=False).stdout
            print('klasy dróg:', ' '.join(out.split())[:1500], flush=True)
        q = f'SELECT k, {"rodzaj" if has_r else "NULL"} AS r, COUNT(*) AS n FROM {tgt} GROUP BY k, r ORDER BY k, n DESC'
        rows = []
        for ln in sh(['ogrinfo', '-q', '-dialect', 'SQLite', '-sql', q, gpkg], check=False).stdout.split('OGRFeature')[1:]:
            v = dict(re.findall(r'^\s*(\w+) \(\w+\) = (.*)$', ln, re.M)); rows.append([v.get('k'), v.get('r'), int(v.get('n', 0))])
        report['klasy'][tgt] = rows
        print(f'{tgt}: ' + '; '.join(f'{k}/{r}: {n}' for k, r, n in rows[:60]), flush=True)

def build(gpkg, out):
    conf = {tgt: {'target_name': tgt, 'minzoom': mz, 'maxzoom': 15} for _, tgt, mz in LAYERS}
    conf[LASY[0]] = {'target_name': LASY[0], 'minzoom': LASY[1], 'maxzoom': 15}
    if os.path.exists(out): os.remove(out)
    t = time.time()
    sh(['ogr2ogr', '-f', 'PMTiles', out, gpkg, '-dsco', 'MINZOOM=8', '-dsco', 'MAXZOOM=15', '-dsco', 'CONF=' + json.dumps(conf),
        '-dsco', 'MAX_SIZE=1500000', '-dsco', 'MAX_FEATURES=300000', '-dsco', 'NAME=BDOT10k', '--config', 'OGR_MVT_ENCODE_FEATURE_ID', 'NO'])
    print(f'PMTiles: {os.path.getsize(out) / 1e6:.0f} MB w {(time.time() - t) / 60:.0f} min', flush=True)

def bounds(path):
    """zasięg pliku PMTiles z nagłówka (biblioteka pmtiles; go-pmtiles zmieniał nazwy pól w --header-json)"""
    from pmtiles.reader import Reader, MmapSource
    with open(path, 'rb') as f:
        h = Reader(MmapSource(f)).header()
    return [round(h['min_lon_e7'] / 1e7, 6), round(h['min_lat_e7'] / 1e7, 6), round(h['max_lon_e7'] / 1e7, 6), round(h['max_lat_e7'] / 1e7, 6)]

def split(path, woj, max_mb, outdir):
    """części ≤ max_mb: siatka n×n (pmtiles extract kopiuje całe kafelki; na granicy części kafelek bywa w dwóch — Worker bierze pierwszy)"""
    if os.path.getsize(path) <= max_mb * 1e6:
        f = f'{woj}.pmtiles'; shutil.move(path, os.path.join(outdir, f)); return [{'file': f, 'bounds': bounds(os.path.join(outdir, f))}]
    w, s, e, n = bounds(path)
    for k in range(2, 6):
        parts = []
        for i in range(k):
            for j in range(k):
                bb = [w + (e - w) * i / k, s + (n - s) * j / k, w + (e - w) * (i + 1) / k, s + (n - s) * (j + 1) / k]
                f = f'{woj}-{len(parts) + 1}.pmtiles'; o = os.path.join(outdir, f)
                sh(['pmtiles', 'extract', path, o, '--bbox=' + ','.join(f'{v:.6f}' for v in bb)])
                parts.append({'file': f, 'bounds': [round(v, 6) for v in bb]})
        if all(os.path.getsize(os.path.join(outdir, p['file'])) <= max_mb * 1e6 for p in parts): return parts
        for p in parts: os.remove(os.path.join(outdir, p['file']))
    raise RuntimeError('nie udało się podzielić pliku')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--woj', default=''); ap.add_argument('--rdlp', default='', help='tylko pobierz całe RDLP z BDL do <out>/lasy (workflow „Lasy BDL → R2”)'); ap.add_argument('--out', default='out'); ap.add_argument('--max-mb', type=int, default=280)
    ap.add_argument('--powiaty', default='', help='tylko te powiaty (test)')
    ap.add_argument('--bez-lasow', action='store_true', help='bez wydzieleń leśnych z BDL')
    ap.add_argument('--test-lasow', default='', help='w,s,e,n: tylko pobierz wydzielenia z BDL w tym prostokącie i pokaż próbkę (bez kafelków)')
    a = ap.parse_args()
    if a.rdlp:
        rdlp_dump(a.rdlp, a.out); return
    if not a.woj: ap.error('podaj --woj albo --rdlp')
    if a.test_lasow:
        tmp = os.path.join(a.out, 'tmp'); os.makedirs(tmp, exist_ok=True); g = os.path.join(tmp, 'test_lasy.gpkg')
        if os.path.exists(g): os.remove(g)
        bb = [float(x) for x in a.test_lasow.split(',')]
        rep = {}; forests(g, tmp, rep, bbox=bb)
        print('wynik:', rep.get('lasy'), flush=True)
        print(sh(['ogrinfo', '-q', '-limit', '1', g, LASY[0]], check=False).stdout[:1500])
        print(sh(['ogrinfo', '-q', '-dialect', 'SQLite', '-sql', f'SELECT typ, COUNT(*) n FROM {LASY[0]} GROUP BY typ ORDER BY n DESC LIMIT 15', g], check=False).stdout[:2000])
        return
    woj = a.woj.zfill(2); tmp = os.path.join(a.out, 'tmp'); dst = os.path.join(a.out, 'bdot'); os.makedirs(tmp, exist_ok=True); os.makedirs(dst, exist_ok=True)
    t0 = time.time(); report = {'woj': woj, 'nazwa': WOJ.get(woj, ''), 'pola': {}, 'klasy': {}}
    pows = [p.strip() for p in a.powiaty.split(',') if p.strip()] or powiaty(woj)
    gpkg = os.path.join(tmp, f'bdot_{woj}.gpkg')
    if os.path.exists(gpkg): os.remove(gpkg)
    collect(woj, pows, tmp, gpkg, report)
    if not a.bez_lasow: forests(gpkg, tmp, report)
    print(f'GPKG: {os.path.getsize(gpkg) / 1e6:.0f} MB', flush=True)
    for k, f in sorted(report['pola'].items()): print(f'pola {k}: {" ".join(f)}', flush=True)
    stats(gpkg, report)
    full = os.path.join(tmp, f'{woj}_full.pmtiles'); build(gpkg, full)
    size = os.path.getsize(full)
    parts = split(full, woj, a.max_mb, dst)
    entry = {'nazwa': WOJ.get(woj, ''), 'powiaty': len(pows), 'lasy': sum(report.get('lasy', {}).values()), **({'lasy_braki': report['lasy_braki']} if report.get('lasy_braki') else {}), 'parts': parts, 'bytes': size,
             'built': time.strftime('%Y-%m-%d'), 'minutes': round((time.time() - t0) / 60)}
    json.dump(entry, open(os.path.join(dst, f'{woj}.entry.json'), 'w'), ensure_ascii=False)
    json.dump(report, open(os.path.join(dst, f'{woj}.raport.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'gotowe: {len(parts)} części, {size / 1e6:.0f} MB, {entry["minutes"]} min', flush=True)

if __name__ == '__main__':
    main()
