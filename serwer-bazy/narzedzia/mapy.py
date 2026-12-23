#!/usr/bin/env python3
"""MeSAR — kopia map na serwer bazy (zadanie „mapy” w workflow „Serwer bazy”, 17.12.2026).

Kopiuje (nie przenosi — R2 zostaje, aplikacja przez internet działa dalej z api.mesar.pl):
  1. cały kosz R2 `mesar-tiles` → <cel>/<klucz>  (te same klucze co w R2: tiles/bdot/…, tiles/nmt/…, teren/…, osm/…)
     przez REST API Cloudflare (klucz CLOUDFLARE_API_TOKEN z prawem Workers R2 Storage — tylko w czasie zadania, nie zostaje na serwerze);
  2. ortofotomapę z Dysku Google (gdrive:MeSAR-mapy/orto → <cel>/tiles/orto) — robi to krok rclone w workflow.
Pobiera tylko nowe i zmienione pliki (spis etagów w <cel>/.stan/r2.json), zapis atomowy (plik .part → zmiana nazwy).
Plików, których nie ma już w R2, nie usuwa (serwer bazy jest zapasem; usunięcie warstwy: ręcznie).
  python3 mapy.py --cel /opt/mesar/data/tiles [--rownolegle 8] [--prefiks tiles/bdot/]
"""
import argparse, json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

API = 'https://api.cloudflare.com/client/v4'
BUCKET = 'mesar-tiles'


def req(url, tok, raw=False, tries=8):
    for i in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': f'Bearer {tok}', 'User-Agent': 'mesar-baza-mapy'}), timeout=300)
            return r if raw else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404 or i == tries - 1:
                raise
            if e.code == 429:   # limit API Cloudflare (ok. 1200 zapytań / 5 min) — odczekaj, ile każe, albo coraz dłużej
                time.sleep(min(120, int(e.headers.get('Retry-After') or 0) or 20 * (i + 1)))
                continue
        except Exception:
            if i == tries - 1:
                raise
        time.sleep(3 * (i + 1))


def lista(acc, tok, prefiks):
    out, cursor = [], None
    while True:
        q = {'per_page': '1000'}
        if prefiks: q['prefix'] = prefiks
        if cursor: q['cursor'] = cursor
        d = req(f'{API}/accounts/{acc}/r2/buckets/{BUCKET}/objects?' + urllib.parse.urlencode(q), tok)
        if not d.get('success', True):
            sys.exit(f'::error::Cloudflare R2 (lista): {json.dumps(d.get("errors"))[:300]}')
        for o in d.get('result') or []:
            out.append((o['key'], int(o.get('size', 0)), o.get('etag') or o.get('http_metadata', {}).get('etag') or str(o.get('size')), o.get('last_modified') or o.get('uploaded') or ''))
        info = d.get('result_info') or {}
        cursor = info.get('cursor')
        if not info.get('is_truncated') or not cursor:
            return out


NAZWY = {
    'tiles/bdot': 'BDOT10k z lasami — mapa wektorowa', 'tiles/nmt': 'Wysokość NMT — cieniowanie i 3D', 'tiles/cop': 'Wysokość Copernicus',
    'tiles/mapa': 'Mapa OSM (rastrowa)', 'tiles/topo': 'Mapa topograficzna GUGiK', 'tiles/orto': 'Ortofotomapa GUGiK', 'tiles/doly': 'Zagłębienia terenu',
    'teren': 'Teren — model ruchu i zagrożeń', 'osm': 'Obiekty i drogi OSM, adresy PRG, nazwy', 'trasy': 'Trasy dojazdu — graf Valhalla (cała Polska)',
    'osmv': 'OSM wektorowa — Protomaps (cała Polska, próba)', 'nmt5': 'NMT co 5 m — dla drona (stożek kamery, misje)',
    'nmt1': 'NMT co 1 m — powiat bielski z górami',
}
ZRODLO = {'tiles/orto': 'Dysk Google', 'trasy': 'Dysk Google', 'osmv': 'Dysk Google', 'nmt5': 'Dysk Google', 'nmt1': 'Dysk Google'}


def grupa(key):
    p = key.split('/')
    return '/'.join(p[:2]) if p[0] == 'tiles' and len(p) > 2 else p[0]


def spis_r2(obj, cel):
    g = {}
    for k, s, _e, t in obj:
        x = g.setdefault(grupa(k), {'pliki': 0, 'bajty': 0, 'najnowszy': ''})
        x['pliki'] += 1; x['bajty'] += s; x['najnowszy'] = max(x['najnowszy'], t or '')
    json.dump({'kiedy': time.strftime('%Y-%m-%d %H:%M'), 'grupy': g}, open(f'{cel}/.stan/r2-spis.json', 'w'))


def spis(cel):
    """Spis map na dysku serwera (panel → Mapy offline): warstwy, pliki, rozmiar, wersja, porównanie z R2, województwa."""
    try: r2 = json.load(open(f'{cel}/.stan/r2-spis.json'))
    except Exception: r2 = {'grupy': {}}
    g = {}
    for root, dirs, files in os.walk(cel):
        dirs[:] = [d for d in dirs if not d.startswith(('.', 'tmp-'))]   # tmp-*: kawałki terenu w trakcie pobierania
        for f in files:
            if f.endswith('.part'): continue
            p = os.path.join(root, f); k = os.path.relpath(p, cel)
            try: st = os.stat(p)
            except OSError: continue
            x = g.setdefault(grupa(k), {'pliki': 0, 'bajty': 0, 'najnowszy': 0})
            x['pliki'] += 1; x['bajty'] += st.st_size; x['najnowszy'] = max(x['najnowszy'], st.st_mtime)
    out = []
    for gid in sorted(set(g) | set(r2.get('grupy', {})), key=lambda k: (k not in NAZWY, list(NAZWY).index(k) if k in NAZWY else 0, k)):
        x = g.get(gid, {'pliki': 0, 'bajty': 0, 'najnowszy': 0}); r = r2.get('grupy', {}).get(gid)
        w = {'id': gid, 'nazwa': NAZWY.get(gid, gid), 'zrodlo': ZRODLO.get(gid, 'R2'), 'pliki': x['pliki'], 'bajty': x['bajty'],
             'zmieniono': time.strftime('%Y-%m-%d', time.localtime(x['najnowszy'])) if x['najnowszy'] else '',
             'r2_pliki': r['pliki'] if r else None, 'r2_bajty': r['bajty'] if r else None, 'r2_najnowszy': (r or {}).get('najnowszy', '')[:10]}
        m = os.path.join(cel, gid, 'manifest.json')
        if os.path.exists(m):
            try:
                mj = json.load(open(m))
                w['wersja'] = str(mj.get('built') or mj.get('updated') or mj.get('date') or '')[:10]
                if isinstance(mj.get('woj'), dict):
                    w['woj'] = [{'kod': k, 'nazwa': v.get('nazwa', k), 'zbudowane': str(v.get('built', ''))[:10], 'bajty': v.get('bytes'),
                                 'komplet': all(os.path.exists(os.path.join(cel, gid, pp.get('file', ''))) for pp in v.get('parts', [])) if v.get('parts') else None}
                                for k, v in sorted(mj['woj'].items())]
                    if not w['wersja']:
                        w['wersja'] = max((x['zbudowane'] for x in w['woj']), default='')
                if mj.get('zones'): w['strefy'] = [{'nazwa': z.get('name', ''), 'zmax': z.get('zmax')} for z in mj['zones'] if isinstance(z, dict)]
                if mj.get('zmax'): w['zmax'] = mj.get('zmax')
            except Exception:
                pass
        out.append(w)
    try: ost = json.load(open(f'{cel}/.stan/ostatnia-kopia.json'))
    except Exception: ost = None
    d = {'kiedy': time.strftime('%Y-%m-%d %H:%M'), 'warstwy': out, 'razem': sum(w['bajty'] for w in out), 'ostatnia_kopia': ost}
    json.dump(d, open(f'{cel}/.stan/spis.json.tmp', 'w'), ensure_ascii=False); os.replace(f'{cel}/.stan/spis.json.tmp', f'{cel}/.stan/spis.json')
    for w in out:
        print(f"{w['nazwa']:45} {w['pliki']:7} plików {w['bajty'] / 1e9:7.2f} GB  wersja {w.get('wersja') or w['zmieniono'] or '—'}"
              + (f"  (R2: {w['r2_pliki']} plików)" if w['r2_pliki'] is not None else ''))


def pobierz(acc, tok, key, cel):
    dst = os.path.join(cel, key)
    if not os.path.realpath(dst).startswith(os.path.realpath(cel) + os.sep):
        return key, 0, 'zła nazwa'
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    tmp = dst + '.part'
    url = f'{API}/accounts/{acc}/r2/buckets/{BUCKET}/objects/' + urllib.parse.quote(key, safe='')
    n = 0
    with req(url, tok, raw=True) as r, open(tmp, 'wb') as f:
        while True:
            b = r.read(1 << 20)
            if not b: break
            f.write(b); n += len(b)
    os.replace(tmp, dst)
    return key, n, None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cel', required=True)
    ap.add_argument('--rownolegle', type=int, default=4)
    ap.add_argument('--prefiks', default='')
    ap.add_argument('--spis', action='store_true', help='tylko spis map na dysku (bez pobierania)')
    a = ap.parse_args()
    if a.spis:
        os.makedirs(f'{os.path.realpath(a.cel)}/.stan', exist_ok=True); spis(os.path.realpath(a.cel)); return
    tok, acc = os.environ.get('CLOUDFLARE_API_TOKEN', ''), os.environ.get('CLOUDFLARE_ACCOUNT_ID', '')
    if not tok or not acc:
        sys.exit('::error::Brak CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID')
    cel = os.path.realpath(a.cel)
    os.makedirs(f'{cel}/.stan', exist_ok=True)
    stp = f'{cel}/.stan/r2.json'
    try: stan = json.load(open(stp))
    except Exception: stan = {}
    t0 = time.time()
    obj = lista(acc, tok, a.prefiks)
    tot = sum(o[1] for o in obj)
    spis_r2(obj, cel)
    print(f'R2 {BUCKET}: {len(obj)} plików, {tot / 1e9:.2f} GB')
    todo = [(k, s, e) for k, s, e, _t in obj if not (stan.get(k) == e and os.path.exists(os.path.join(cel, k)) and os.path.getsize(os.path.join(cel, k)) == s)]
    print(f'do pobrania: {len(todo)} plików, {sum(s for _, s, _ in todo) / 1e9:.2f} GB')
    done = bad = got = 0
    etag = {k: e for k, _, e in todo}
    with ThreadPoolExecutor(a.rownolegle) as ex:
        fut = [ex.submit(pobierz, acc, tok, k, cel) for k, _, _ in todo]
        for f in as_completed(fut):
            try:
                k, n, err = f.result()
            except Exception as e:
                bad += 1; print(f'::warning::błąd pobierania: {str(e)[:200]}'); continue
            if err: bad += 1; print(f'::warning::{k}: {err}'); continue
            stan[k] = etag[k]; done += 1; got += n
            if done % 200 == 0:
                json.dump(stan, open(stp + '.tmp', 'w')); os.replace(stp + '.tmp', stp)
                print(f'  {done}/{len(todo)} · {got / 1e9:.2f} GB · {(time.time() - t0) / 60:.0f} min', flush=True)
    json.dump(stan, open(stp + '.tmp', 'w')); os.replace(stp + '.tmp', stp)
    json.dump({'kiedy': time.strftime('%Y-%m-%d %H:%M'), 'pliki_r2': len(obj), 'gb_r2': round(tot / 1e9, 2), 'pobrane': done, 'bledy': bad},
              open(f'{cel}/.stan/ostatnia-kopia.json', 'w'))
    print(f'Gotowe: pobrane {done} ({got / 1e9:.2f} GB), błędy {bad}, {(time.time() - t0) / 60:.0f} min')
    if bad:
        sys.exit(f'::error::{bad} plików nie pobrało się — uruchom zadanie „mapy” jeszcze raz (pobierze tylko brakujące)')


if __name__ == '__main__':
    main()
