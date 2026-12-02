# SIRON (poszukiwania.org) — mapy, warstwy i narzędzia mapy (przegląd 2.12.2026)

Przejrzane na koncie Pawła, tylko do odczytu (ekran „Na żywo”, edycja sektorów, pokrycie, historia). Lista warstw odczytana z konfiguracji strony, nie tylko z ekranu. Wniosek: to przeglądarka wielu cudzych usług WMS + własny moduł terenu; wszystko poza terenem wymaga internetu.

## Podkłady (16)
Google Maps drogi i hybryda (oficjalne API Google z kluczem), Esri hybryda i Topo, OpenStreetMap, OpenTopoMap, mtbmap.cz („OSM MTB”), Thunderforest transport-dark („Poszukiwania w mieście”) i landscape, CARTO dark („Nocna mapa”), Mapy.cz turystyczna i zimowa (przez pośrednika na ich serwerze), CyclOSM, Mapa Jury, OSM Humanitarian, OpenBusMap (memomaps).

## Nakładki (58), w grupach
- **SAR:** BDL (lasy, turystyka, zakazy wstępu, obwody łowieckie, własność, drzewostany), ambony (forests.watch), Geoportal: BDOT10k, Corine, sozologiczna, topograficzna, adresy KINA, działki KIEG, pikietaż dróg, ortofotomapa zwykła i HR, wykaz szczytów; szlaki Waymarked (piesze, MTB, rolkowe, narciarskie).
- **Teren (liczony w przeglądarce z modelu wysokości):** cieniowanie kolorowe i czarno-białe, nachylenie, ekspozycja stoków (z zakresem), warstwice, „miejsca potencjalnie niebezpieczne” (zagłębienie względem otoczenia 0,1–2 m+), lokalne zagłębienia, hipsometria dynamiczna, filtr wysokości, minima i maksima, porównanie arkuszy NMT; do tego cieniowanie i hipsometria Geoportalu online.
- **Pogoda:** radar IMGW (5 min), RainViewer, stacje IMGW.
- **Pożar:** dojazdy pożarowe i zagrożenie pożarowe (BDL), lokalizacje pożarów, hydranty, EFFIS/Copernicus (VIIRS, obszary spalone, paliwa, osiedlenie, FWI), NASA FIRMS.
- **Powódź:** ISOK — zagrożenie powodziowe, obszary narażone.
- **Kolej:** PLK — linie, punkty eksploatacyjne, przejazdy, prędkości.
- **Lotnictwo:** openAIP, PANSA UAV (SORA, strefy, drone-tower, przeszkody DTMS).
- **Moje / Aktywne:** ulubione oraz lista włączonych warstw z kolejnością, przezroczystością, trybem mieszania i legendą.

## Dane wysokościowe
Trzy źródła do wyboru: arkusze NMT z Geoportalu zapisane lokalnie w przeglądarce (pobierane arkuszami, z kontrolą zgodności ze skorowidzem), SRTM 90 m + Geoportal online, Amazon Terrarium online. To jedyna część działająca bez internetu.

## Narzędzia mapy
Szukanie adresu (Nominatim), punkt użytkownika, pokaż/ukryj sektory i obiekty, dane OSM z Overpass (19 kategorii: wody, zapory, bagna, wiatraki, energetyka i linie, wieże, ambony, ruiny, kościoły i cmentarze, pomniki, mosty, przejazdy, odpoczynek, działki, paliwa, sklepy, jaskinie, hydranty), widoczność elementów i jasność mapy, format współrzędnych (DD, DMS, MGRS, UTM), pomiar linią z profilem wysokości i zapisem, dźwięki. Lewy pasek: zespoły, punkty, sektory, pogoda (Open-Meteo + analiza przeżycia), pobieranie danych wysokościowych.

## Sektory
Rysowanie wielokąta („+ Sektor”) i pasa wzdłuż linii („+ Linia”), nazwa, oznaczenie (np. „wymaga sprawdzenia”), obwód, powierzchnia, przesuwanie, dzielenie, usuwanie; osobne strony: powierzchnia i pokrycie (promień detekcji → % pokrycia), sektory historyczne, historia pozycji (punkty / ścieżki, promień obserwacji 2–50 m, przedziały 3–48 h).

## Co z tego dla MeSAR
Mamy już: BDL, działki, topo i orto GUGiK (u nas na własnym serwerze i offline), cieniowanie, nachylenie, poziomice, szlaki, openAIP, radar, hydranty, obiekty OSM (z serwera, bez Overpass), pokrycie, adres i współrzędne w wywiadzie.
Warto dodać (własnym sposobem): sektor-pas wzdłuż linii, pomiar z profilem, przezroczystość i kolejność nakładek, brakujące kategorie OSM, formaty współrzędnych (UTM/MGRS), „miejsca niebezpieczne” z modelu terenu (u nas offline z gotowych kafli), ekspozycja, PANSA, przejazdy PLK, zagrożenie powodziowe ISOK, adresy i pikietaż.
Świadomie pomijamy: Google (płatne API), warstwy pożarowe EFFIS/FIRMS, Corine, sozologiczną, Mapę Jury.
