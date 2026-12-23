#!/usr/bin/env bash
# MeSAR — czy serwer bazy ma dostęp do usług Geoportalu, z których pobieramy teren (zadanie „nmt”, 23.12.2026). Tylko odczyt.
G=https://mapy.geoportal.gov.pl/wss/service
t() { local r; r=$(curl -sS -L -o /tmp/gp.$$ -m "${3:-45}" -w '%{http_code} · połączenie %{time_connect} s · całość %{time_total} s · %{size_download} B · %{content_type}' "$2" 2>&1 | tr '\n' ' '); echo "- $1: $r"; rm -f /tmp/gp.$$; }
B='SUBSET=x(240000,241000)&SUBSET=y(500000,501000)'
W="$G/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF"
t 'strona główna'            'https://mapy.geoportal.gov.pl/' &
t 'ortofotomapa (WMS)'       "$G/PZGIK/ORTO/WMS/StandardResolution?SERVICE=WMS&REQUEST=GetCapabilities" &
t 'teren — opis (WCS)'       "$W?SERVICE=WCS&REQUEST=GetCapabilities" 90 &
t 'teren — wycinek 1 km (WCS)' "$W?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=DTM_PL-KRON86-NH_TIFF&FORMAT=image/tiff&$B" 90 &
t 'teren — wycinek 1 km EVRF (WCS)' "$G/PZGIK/NMT/GRID1/WCS/DigitalTerrainModel?SERVICE=WCS&REQUEST=GetCapabilities" 90 &
t 'spis arkuszy terenu (WFS)' "$G/PZGIK/NumerycznyModelTerenuEVRF2007/WFS/Skorowidze?SERVICE=WFS&REQUEST=GetCapabilities" &
t 'spis arkuszy terenu (WMS)' "$G/PZGIK/NumerycznyModelTerenuEVRF2007/WMS/SheetsGrid?SERVICE=WMS&REQUEST=GetCapabilities" &
t 'pliki do pobrania'        'https://opendata.geoportal.gov.pl/' &
t 'wysokość punktu (GUGiK)'  'https://services.gugik.gov.pl/nmt/?request=GetHByXY&x=240000&y=500000' &
wait
