#include "ui.h"
#include <ArduinoJson.h>
#include <string.h>
static void cp(char* d, size_t n, const char* s) { strncpy(d, s ? s : "", n - 1); d[n - 1] = 0; size_t l = strlen(d); while (l && (d[l - 1] & 0xC0) == 0x80 && strlen(s ? s : "") > l) d[--l] = 0; if (l && (uint8_t)d[l - 1] >= 0xC0) d[l - 1] = 0; }   // nie ucina w środku polskiej litery
bool stanZJson(const char* json, Stan& s, long* czas) {
  JsonDocument d;
  if (deserializeJson(d, json) || !d["widok"].is<const char*>()) return false;
  Stan n; n.lacze = true;
  cp(n.nazwa, sizeof n.nazwa, d["nazwa"]); cp(n.widok, sizeof n.widok, d["widok"]);
  n.al = d["al"] | true; n.dz = d["dz"] | false; n.net = d["net"] | false; n.lora = d["lora"] | false; n.gps = d["gps"] | false; cp(n.mapa, sizeof n.mapa, d["mapa"]); n.mapaz = d["mapaz"] | 0; n.wiek = d["wiek"].isNull() ? -1 : d["wiek"].as<int32_t>();
  if (czas) *czas = d["czas"] | 0L;
  JsonObject a = d["akcja"];
  if (!a.isNull()) {
    n.akcja = true; n.demo = a["demo"] | false; n.trwa = a["trwa"].isNull() ? -1 : a["trwa"].as<int32_t>();
    n.zesp = a["zesp"] | 0; n.osob = a["osob"] | 0; n.bez = a["bez"] | 0;
  }
  JsonObject x = d["alarm"];
  if (!x.isNull()) {
    n.alarm = true; cp(n.alId, sizeof n.alId, x["id"]); cp(n.alK, sizeof n.alK, x["k"]); cp(n.alZes, sizeof n.alZes, x["zes"]); cp(n.alSek, sizeof n.alSek, x["sek"]);
    cp(n.alR, sizeof n.alR, x["r"]); cp(n.alKi, sizeof n.alKi, x["ki"]); n.alOd = x["od"] | 0; n.alBat = x["bat"].isNull() ? -1 : x["bat"].as<int>(); n.jeszcze = x["jeszcze"] | 0;
    if (!x["km"].isNull()) { n.alKm = x["km"]; n.alAz = x["az"] | 0; }
  }
  cp(n.qr, sizeof n.qr, d["qr"]); cp(n.qrn, sizeof n.qrn, d["qrn"]);
  s = n; return true;
}
