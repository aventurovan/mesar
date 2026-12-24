"""Pliki .well-known, dzięki którym kod QR akcji (https://mesar.pl/g/?k=…) otwiera zainstalowaną aplikację bez przeglądarki (24.12.2026).
Odcisk klucza APK bierze z app/android/podpis-sha256.txt, Team ID ze zmiennej MESAR_APPLE_TEAM_ID. Bez nich nic nie zapisuje: strona działa jak dotąd, a aplikację otwiera przycisk na stronie (mesar://)."""
import json, os, re, sys
PAKIET = 'pl.meshcoresouth.mesar'


def zrob(kat, team, sha):
    w, k = [], os.path.join(kat, '.well-known')
    if re.fullmatch(r'[A-Z0-9]{10}', team):
        w.append(('apple-app-site-association', {'applinks': {'details': [{'appIDs': [f'{team}.{PAKIET}'], 'components': [{'/': '/g/*', '?': {'k': '????????'}}]}]}}))
    odc = [s for s in re.split(r'[\s,;]+', sha.upper()) if re.fullmatch(r'([0-9A-F]{2}:){31}[0-9A-F]{2}', s)]
    if odc:
        w.append(('assetlinks.json', [{'relation': ['delegate_permission/common.handle_all_urls'], 'target': {'namespace': 'android_app', 'package_name': PAKIET, 'sha256_cert_fingerprints': odc}}]))
    for n, d in w:
        os.makedirs(k, exist_ok=True)
        with open(os.path.join(k, n), 'w') as f:
            json.dump(d, f)
    if w:
        with open(os.path.join(kat, '_headers'), 'a') as f:
            f.write('\n/.well-known/*\n  Content-Type: application/json\n')
    return [n for n, _ in w]


if __name__ == '__main__':
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'android', 'podpis-sha256.txt')
    apk = open(p).read() if os.path.exists(p) else ''
    print('Linki aplikacji:', zrob(sys.argv[1], os.environ.get('MESAR_APPLE_TEAM_ID', '').strip(), apk) or 'brak danych, pominięte')
