# MeSAR

**MeSAR** (Mesh + SAR) to system wspierający poszukiwania osób zaginionych dla grupy poszukiwawczej OSP. Działa **bez internetu**, przez sieć LoRa MeshCore. Gdy jest internet (LTE w wozie), robi więcej: synchronizuje dane i udostępnia panel na żywo dla innych służb.

## Założenia

- **Obsada:** 6 ratowników z jednego wozu (2 trójki) + dowódca w wozie. Tylko własna obsada, bez kont dla osób z zewnątrz.
- **Sieć:** istniejąca sieć **MeshCore SF6** (MeshCore Południe) z **regionem SAR**. Tryb awaryjny: osobny preset **SF9**.
- **Sprzęt ratownika:** telefon (Android lub iPhone) + **Seeed Wio Tracker L1 Pro** (GPS, LoRa, BLE) z własnym firmware **companion + RPT**.
- **Wóz:** repeater mobilny na maszcie (zasięg 10–15 km, w dolinach mniej) + companion dowódcy + tablet/laptop + LTE.
- **Infrastruktura stała:** repeatery OSP off-grid (remizy) + wysokie punkty sieci SF6.
- **Aplikacja:** budowana na bazie **MeshSpeed** (Capacitor, Android + iOS + web).
- **Internet:** tylko przez bramkę LTE w wozie. **Bez MQTT.**

## Dokumentacja

| Plik | Zawartość |
|---|---|
| [docs/PROTOKOL-SAR.md](docs/PROTOKOL-SAR.md) | Specyfikacja protokołu: ramki, region SAR, tryb akcji, przekazywanie, ramki sterujące, tryb awaryjny |
| [docs/DECYZJE.md](docs/DECYZJE.md) | Dziennik ustaleń projektowych |
| [docs/APLIKACJA.md](docs/APLIKACJA.md) | Ekrany i przepływ pracy ratownika i dowódcy |
| [docs/SIRON-ANALIZA.md](docs/SIRON-ANALIZA.md) | Co przejmujemy funkcjonalnie z systemu SIRON (poszukiwania.org) |

Makieta ekranów i tablica architektury są w Claude (artefakty „MeSAR – makieta” i „MeSAR – architektura”).

## Etapy

1. **MVP:** dołączenie do akcji, pozycje, mapa offline, szybkie meldunki z ACK, SOS.
2. **Firmware:** region SAR + tryb akcji, companion + RPT na L1 Pro, ramki sterujące, przełącznik SF9.
3. **Akcja:** sektory, pokrycie terenu (luki), apel, raport PDF + GPX/KML.
4. **Internet + testy:** synchronizacja przez LTE w wozie, panel na żywo dla służb, ćwiczenia z obsadą.

## Struktura repo (planowana)

```
docs/        dokumentacja i ustalenia
app/         aplikacja MeSAR — MVP (rdzeń z MeshSpeed), opis: app/README.md
firmware/    firmware MeSAR RPT dla Wio Tracker L1 Pro i repeaterów OSP
panel/       panel na żywo dla służb (tylko podgląd)
```

## Licencja

**Wszelkie prawa zastrzeżone.** Repozytorium jest publiczne, ale kodu nie wolno używać, kopiować ani zmieniać bez pisemnej zgody (kontakt@mesar.pl). Szczegóły: [LICENSE](LICENSE). Biblioteki, czcionki i dane map mają własne licencje: [LICENCJE-OBCE.md](LICENCJE-OBCE.md).
