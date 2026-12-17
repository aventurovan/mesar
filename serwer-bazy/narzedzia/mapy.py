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


def req(url, tok, raw=False, tries=4):
    for i in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': f'Bearer {tok}', 'User-Agent': 'mesar-baza-mapy'}), timeout=300)
            return r if raw else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404 or i == tries - 1:
                raise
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
            out.append((o['key'], int(o.get('size', 0)), o.get('etag') or o.get('http_metadata', {}).get('etag') or str(o.get('size'))))
        info = d.get('result_info') or {}
        cursor = info.get('cursor')
        if not info.get('is_truncated') or not cursor:
            return out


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
    ap.add_argument('--rownolegle', type=int, default=8)
    ap.add_argument('--prefiks', default='')
    a = ap.parse_args()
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
    tot = sum(s for _, s, _ in obj)
    print(f'R2 {BUCKET}: {len(obj)} plików, {tot / 1e9:.2f} GB')
    todo = [(k, s, e) for k, s, e in obj if not (stan.get(k) == e and os.path.exists(os.path.join(cel, k)) and os.path.getsize(os.path.join(cel, k)) == s)]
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
