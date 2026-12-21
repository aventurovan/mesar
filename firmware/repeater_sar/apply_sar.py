#!/usr/bin/env python3
"""Dokleja tryb akcji MeSAR (SarRpt.h) do examples/simple_repeater w checkoutcie MeshCore.
Użycie: apply_sar.py <katalog MeshCore>
Każda zmiana jest sprawdzana — gdy kod MeshCore się zmieni, skrypt kończy się błędem zamiast budować bez SAR."""
import os, re, shutil, sys

root = sys.argv[1]
d = os.path.join(root, "examples", "simple_repeater")
shutil.copy(os.path.join(os.path.dirname(__file__), "SarRpt.h"), d)
shutil.copy(os.path.join(os.path.dirname(__file__), "SarGps.h"), d)
# klucz kanału akcji z sekretu GitHub (zmienna środowiska) → nagłówek tylko w katalogu budowania, nigdy w repozytorium ani w logu
key = os.environ.get("MESAR_CHANNEL_KEY", "").strip().lower()
if re.fullmatch(r"[0-9a-f]{32}", key):
    open(os.path.join(d, "SarKey.h"), "w", encoding="utf-8").write('#pragma once\n#define MESAR_CH_KEY "%s"\n' % key)
    print("  SarKey.h: kanał akcji wgrany do repeatera")
else:
    print("  SarKey.h: brak sekretu MESAR_CHANNEL_KEY — repeater bez wgranego kanału (ustaw komendą sar channel)")

def edit(name, pattern, repl):
    p = os.path.join(d, name)
    s = open(p, encoding="utf-8").read()
    new, n = re.subn(pattern, repl, s, count=1, flags=re.M | re.S)
    if n != 1:
        print(f"::error::{name}: nie znaleziono /{pattern[:60]}/ — kod MeshCore się zmienił")
        sys.exit(1)
    open(p, "w", encoding="utf-8").write(new)
    print(f"  {name}: OK {pattern[:50]!r}")

# MyMesh.h: pole sarRpt w klasie
edit("MyMesh.h", r"(class MyMesh : public mesh::Mesh, public CommonCLICallbacks \{)", r'\1\npublic:\n  SarRpt sarRpt;   // MeSAR\nprivate:')
edit("MyMesh.h", r'(#include <target.h>)', r'\1\n#include "SarRpt.h"')

# allowPacketForward: limit obcego ruchu w trakcie akcji (na koncu, po wszystkich oficjalnych testach)
edit("MyMesh.cpp",
     r"(bool MyMesh::allowPacketForward\(const mesh::Packet \*packet\) \{.*?)\n  return true;\n\}",
     r"\1\n  // MeSAR: w trakcie akcji obcy ruch ma limit czasu nadawania, kanal akcji idzie zawsze\n  if (!sarRpt.allowForward(packet, _radio->getEstAirtimeFor(packet->getPathByteLen() + packet->payload_len + 2))) return false;\n  return true;\n}")

# 0.5.5: ogłoszenia (adverty) radiów słyszanych bezpośrednio trafiają na listę „sar heard” (oficjalny kod zapisuje tylko przekaźniki)
edit("MyMesh.cpp",
     r"(    if \(parser\.isValid\(\) && parser\.getType\(\) == ADV_TYPE_REPEATER\) \{[^\n]*\n      putNeighbour\([^\n]*\n    \})",
     r"\1\n    if (parser.isValid() && parser.getType() != ADV_TYPE_REPEATER && parser.hasName()) sarRpt.noteAdvert(parser.getName(), packet, parser.getFeat2(), id.pub_key);   // MeSAR")

# 0.5.6: odpowiedzi na discovery — limit 16 na 2 min zamiast 4. Przekaźnik wozu stoi w publicznej sieci SF6: discovery z cudzych
# aplikacji i co minutę z telefonów ratowników (sprawdzenie łączności z wozem) zjadały limit i telefony widziały „brak odpowiedzi”.
edit("MyMesh.cpp", r"discover_limiter\(4, 120\)", "discover_limiter(16, 120)")

# opoznienie retransmisji: pierwszenstwo SAR
edit("MyMesh.cpp",
     r"(uint32_t MyMesh::getRetransmitDelay\(const mesh::Packet \*packet\) \{\n  uint32_t t = [^\n]*\n)  return getRNG\(\)->nextInt\(0, 5\*t \+ 1\);",
     r"\1  return sarRpt.delayFor(packet, t, getRNG(), getRNG()->nextInt(0, 5*t + 1));   // MeSAR: SAR pierwszy")

# CLI: komendy „sar …”
edit("MyMesh.cpp",
     r"(void MyMesh::handleCommand\(uint32_t sender_timestamp, char \*command, char \*reply\) \{\n)",
     r"\1  if (!region_load_active && sarRpt.handleCommand(command, reply)) return;   // MeSAR\n")

# start: wczytanie ustawien SAR
edit("MyMesh.cpp",
     r"(void MyMesh::begin\(FILESYSTEM \*fs\) \{\n  mesh::Mesh::begin\(\);\n  _fs = fs;\n)",
     r"\1  sarRpt.begin(fs);   // MeSAR\n")
# pętla: tryb awaryjny SF9 (zaplanowane przełączenie, powrót po ciszy) — 0.4.0
edit("MyMesh.cpp",
     r"(void MyMesh::loop\(\) \{.*?\n  mesh::Mesh::loop\(\);\n)",
     r"\1  sarRpt.loop(_prefs.freq, _prefs.bw, _prefs.sf, _prefs.cr);   // MeSAR: SF9\n"
     r"  if (sarRpt.gps.loop()) {   // MeSAR 0.5.1: pozycja z GPS przekaznika → rozgloszenia, zegar z GPS\n"
     r"    sensors.node_lat = _prefs.node_lat = sarRpt.gps.lat; sensors.node_lon = _prefs.node_lon = sarRpt.gps.lon; sensors.node_altitude = sarRpt.gps.alt;\n"
     r"    if (sarRpt.gps.utc > 1700000000UL) { uint32_t c = getRTCClock()->getCurrentTime(); if (sarRpt.gps.utc > c + 2 || c > sarRpt.gps.utc + 30) getRTCClock()->setCurrentTime(sarRpt.gps.utc); }\n"
     r"  }\n")
print("MeSAR SAR: gotowe")
