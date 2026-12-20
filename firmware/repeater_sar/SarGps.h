#pragma once
// MeSAR — GPS w przekaźniku wozu (0.5.1, 20.12.2026).
// RAK 11300 / 11310 (RP2040) z modułem RAK12501 (Quectel L76K, NMEA 9600 bodów) w gnieździe A podstawki WisBlock:
//   zasilanie modułu: WB_IO2 = GPIO22 (stan wysoki włącza 3V3_S), dane: UART1 gniazda = Serial1 (GP0 TX, GP1 RX)
//   — numery pinów z definicji producenta (RAK-RP-Arduino, WisBlock_RAK11300_Board/pins_arduino.h).
// Oficjalny MeshCore nie ma GPS dla tej płytki (ma go tylko wariant RAK4631), stąd własny, mały odczyt NMEA (GGA + RMC, z sumą kontrolną).
// Pozycja trafia do rozgłoszeń przekaźnika i do polecenia „sar gps” (czyta je serwer bazy po USB = pozycja wozu), czas GPS ustawia zegar radia.
#include <Arduino.h>

#if defined(RAK_11310)
#define SAR_GPS_PWR 22
#define SAR_GPS_RX  1
#define SAR_GPS_TX  0

class SarGps {
public:
  double lat = 0, lon = 0;
  float alt = 0;
  uint8_t sat = 0;
  bool fix = false;
  uint32_t utc = 0;            // czas z ostatniego zdania RMC (sekundy od 1970), 0 = jeszcze nie było

  void begin() {
    pinMode(SAR_GPS_PWR, OUTPUT); digitalWrite(SAR_GPS_PWR, HIGH);
    Serial1.setRX(SAR_GPS_RX); Serial1.setTX(SAR_GPS_TX); Serial1.setFIFOSize(256);
    Serial1.begin(9600);
    _on = true;
  }
  // → true najwyżej raz na 10 s, gdy jest ważna pozycja (do wpisania w rozgłoszenia i zegar)
  bool loop() {
    if (!_on) return false;
    while (Serial1.available()) {
      char c = (char) Serial1.read(); _bytes++; _rx_at = millis();
      if (c == '$') { _n = 0; _line[_n++] = c; }
      else if (c == '\r' || c == '\n') { if (_n > 6) { _line[_n] = 0; parse(); } _n = 0; }
      else if (_n > 0 && _n < sizeof(_line) - 1) _line[_n++] = c;
    }
    if (fix && millis() - _fix_at > 15000) fix = false;   // moduł przestał podawać pozycję (np. wjazd do garażu)
    if (fix && (_told == 0 || millis() - _told >= 10000)) { _told = millis(); return true; }
    return false;
  }
  void status(char* reply) {
    if (!_on) { strcpy(reply, "GPS: wylaczony"); return; }
    if (_bytes == 0) { strcpy(reply, "GPS: brak danych z modulu (RAK12501 w gniezdzie A?)"); return; }
    char la[16], lo[16];
    dtostrf(lat, 0, 6, la); dtostrf(lon, 0, 6, lo);
    sprintf(reply, "GPS: fix %s, %s,%s, wys %d m, sat %u, wiek %lu s, zdania %lu, bledy %lu, czas %lu",
            fix ? "TAK" : "nie", la, lo, (int) alt, sat, _fix_at ? (unsigned long) ((millis() - _fix_at) / 1000) : 0UL,
            (unsigned long) _ok, (unsigned long) _bad, (unsigned long) utc);
  }

private:
  bool _on = false;
  char _line[100];
  uint8_t _n = 0;
  uint32_t _bytes = 0, _ok = 0, _bad = 0;
  unsigned long _rx_at = 0, _fix_at = 0, _told = 0;

  static int hex(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'A' && c <= 'F' ? c - 'A' + 10 : c >= 'a' && c <= 'f' ? c - 'a' + 10 : -1; }
  // „ddmm.mmmm” / „dddmm.mmmm” → stopnie
  static double deg(const char* s) { double v = atof(s); int d = (int) (v / 100); return d + (v - d * 100) / 60.0; }
  static uint32_t epoch(int y, int m, int d, int hh, int mm, int ss) {   // dni od 1970 (algorytm „days from civil”)
    y -= m <= 2; const int era = (y >= 0 ? y : y - 399) / 400; const unsigned yoe = (unsigned) (y - era * 400);
    const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1; const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return (uint32_t) ((long) (era * 146097L + (long) doe - 719468L) * 86400L + hh * 3600L + mm * 60L + ss);
  }
  void parse() {
    char* star = strchr(_line, '*');
    if (!star || hex(star[1]) < 0 || hex(star[2]) < 0) { _bad++; return; }
    uint8_t sum = 0; for (char* p = _line + 1; p < star; p++) sum ^= (uint8_t) *p;
    if (sum != (uint8_t) (hex(star[1]) * 16 + hex(star[2]))) { _bad++; return; }
    *star = 0; _ok++;
    char* f[20]; int n = 0; f[n++] = _line;
    for (char* p = _line; *p && n < 20; p++) if (*p == ',') { *p = 0; f[n++] = p + 1; }
    const char* t = f[0] + 3;   // „$GNGGA” → „GGA” (GP, GN, BD, GL…)
    if (strlen(f[0]) < 6) return;
    if (strcmp(t, "GGA") == 0 && n >= 10) {
      int q = atoi(f[6]); sat = (uint8_t) atoi(f[7]);
      if (q > 0 && *f[2] && *f[4]) {
        lat = deg(f[2]) * (*f[3] == 'S' ? -1 : 1); lon = deg(f[4]) * (*f[5] == 'W' ? -1 : 1); alt = atof(f[9]);
        if (fabs(lat) > 0.0001 || fabs(lon) > 0.0001) { fix = true; _fix_at = millis(); }
      }
    } else if (strcmp(t, "RMC") == 0 && n >= 10 && *f[2] == 'A' && strlen(f[1]) >= 6 && strlen(f[9]) == 6) {
      int hh = (f[1][0] - '0') * 10 + f[1][1] - '0', mm = (f[1][2] - '0') * 10 + f[1][3] - '0', ss = (f[1][4] - '0') * 10 + f[1][5] - '0';
      int d = (f[9][0] - '0') * 10 + f[9][1] - '0', mo = (f[9][2] - '0') * 10 + f[9][3] - '0', y = 2000 + (f[9][4] - '0') * 10 + f[9][5] - '0';
      if (y >= 2024 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) utc = epoch(y, mo, d, hh, mm, ss);
    }
  }
};
#else
// inne płytki: GPS obsługuje oficjalny MeshCore (polecenie „gps”) albo go nie ma
class SarGps {
public:
  double lat = 0, lon = 0; float alt = 0; uint8_t sat = 0; bool fix = false; uint32_t utc = 0;
  void begin() {}
  bool loop() { return false; }
  void status(char* reply) { strcpy(reply, "GPS: na tej plytce przez polecenie gps (MeshCore)"); }
};
#endif
