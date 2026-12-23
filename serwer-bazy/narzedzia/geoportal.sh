#!/usr/bin/env bash
# MeSAR — czy serwer bazy ma dostęp do usług Geoportalu, z których pobieramy teren (zadanie „nmt”, 23.12.2026). Tylko odczyt.
G=https://mapy.geoportal.gov.pl/wss/service/PZGIK
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
c() { curl -sS -L -m "${3:-60}" -o "$1" "$2" 2>&1 | tr '\n' ' '; }
echo "- teren wycinkami (WCS): $(c "$T/w" "$G/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF?SERVICE=WCS&REQUEST=GetCapabilities" 30) $(stat -c %s "$T/w" 2>/dev/null || echo 0) B"
for U in NumerycznyModelTerenu NumerycznyModelTerenuEVRF2007; do
  F="$G/$U/WFS/Skorowidze"
  c "$T/c.xml" "$F?SERVICE=WFS&REQUEST=GetCapabilities"
  L=$(grep -oE '<(wfs:)?Name>[^<]+' "$T/c.xml" | sed 's/.*>//' | grep -i skorowidz); echo "- $U: $(echo $L)"
  # środek powiatu bielskiego (EPSG:2180, oś X = północ), kwadrat 1 km
  for N in $L; do
    c "$T/f.xml" "$F?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=$N&COUNT=60&SRSNAME=urn:ogc:def:crs:EPSG::2180&BBOX=216000,507000,217000,508000,urn:ogc:def:crs:EPSG::2180" >/dev/null
    K=$(grep -oE 'https?://[^<" ]+\.(asc|zip|tif|xyz|laz)' "$T/f.xml" | sort -u); [ -z "$K" ] && continue
    echo "  - $N: $(echo "$K" | wc -l) plików, np. $(echo "$K" | head -1)"; W="$K"; cp "$T/f.xml" "$T/ost.xml"
  done
  [ -s "$T/ost.xml" ] && { python3 - "$T/ost.xml" <<'P'
import re,sys
t=open(sys.argv[1],encoding='utf-8').read(); m=re.search(r'<(?:wfs:)?member>(.*?)</(?:wfs:)?member>',t,re.S)
print('  przykład:',re.sub(r'\s+',' ',m[1] if m else t[:1500])[:1600])
P
  P=$(echo "$W" | head -1); echo "  plik: $(curl -sS -o "$T/p" -m 120 -w '%{http_code} · %{size_download} B · %{time_total} s' "$P" 2>&1)"; head -c 300 "$T/p" | tr -d '\0' | head -7 | cut -c1-120; rm -f "$T/ost.xml"; }
done
true
