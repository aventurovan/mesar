// MeSAR RID — dekoder komunikatów Open Drone ID (ASTM F3411 / ASD-STAN prEN 4709-002), tylko pola potrzebne w akcji.
#pragma once
#include <stdint.h>
#include <string.h>
#include <math.h>

struct Drone {
  uint8_t mac[6];
  char id[21] = {0};        // numer seryjny / rejestracja (Basic ID)
  char op[21] = {0};        // ID operatora
  char self[24] = {0};      // opis (Self ID)
  uint8_t uaType = 0, status = 0;
  double lat = NAN, lon = NAN, plat = NAN, plon = NAN;
  float alt = NAN, height = NAN, speed = NAN, vspeed = NAN, dir = NAN;
  int8_t rssi = -127;
  const char* src = "";
  uint32_t seen = 0, sent = 0;
  bool fresh = false;       // nowa pozycja do wysłania
};

namespace odid {
static inline int32_t i32(const uint8_t* p) { return (int32_t)((uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24)); }
static inline uint16_t u16(const uint8_t* p) { return (uint16_t)(p[0] | (p[1] << 8)); }
static inline float alt(const uint8_t* p) { uint16_t v = u16(p); return v == 0 ? NAN : v * 0.5f - 1000.0f; }
static void str(char* dst, const uint8_t* s, int n) { int k = 0; for (int i = 0; i < n && s[i]; i++) if (s[i] >= 32 && s[i] < 127 && s[i] != '"' && s[i] != '\\') dst[k++] = (char)s[i]; dst[k] = 0; }

// jeden komunikat 25 B; zwraca true, gdy zmieniła się pozycja drona
static bool decode(Drone& d, const uint8_t* m) {
  uint8_t type = m[0] >> 4;
  switch (type) {
    case 0x0: d.uaType = m[1] & 0x0F; if (m[2]) str(d.id, m + 2, 20); return false;           // Basic ID
    case 0x1: {                                                                                  // Location / Vector
      int32_t la = i32(m + 5), lo = i32(m + 9);
      if (la == 0 && lo == 0) return false;
      double lat = la * 1e-7, lon = lo * 1e-7;
      if (fabs(lat) > 90 || fabs(lon) > 180) return false;
      d.status = m[1] >> 4;
      bool ew = m[1] & 0x02, mult = m[1] & 0x01;
      d.dir = m[2] <= 179 ? m[2] + (ew ? 180 : 0) : NAN;
      d.speed = m[3] == 255 ? NAN : (mult ? m[3] * 0.75f + 63.75f : m[3] * 0.25f);
      d.vspeed = (int8_t)m[4] == 63 ? NAN : (int8_t)m[4] * 0.5f;
      d.lat = lat; d.lon = lon;
      d.alt = alt(m + 15); if (isnan(d.alt)) d.alt = alt(m + 13);
      d.height = alt(m + 17);
      return true;
    }
    case 0x3: str(d.self, m + 2, 23); return false;                                              // Self ID
    case 0x4: {                                                                                  // System (pozycja pilota)
      int32_t la = i32(m + 2), lo = i32(m + 6);
      if (la || lo) { d.plat = la * 1e-7; d.plon = lo * 1e-7; }
      return false;
    }
    case 0x5: if (m[2]) str(d.op, m + 2, 20); return false;                                      // Operator ID
  }
  return false;
}
// paczka komunikatów (0xF): [nagłówek][rozmiar=25][liczba][n×25]
static bool decodePack(Drone& d, const uint8_t* p, int len) {
  if (len < 3 || (p[0] >> 4) != 0xF || p[1] != 25) return false;
  int n = p[2]; if (n < 1 || n > 9 || 3 + n * 25 > len) return false;
  bool pos = false;
  for (int i = 0; i < n; i++) pos |= decode(d, p + 3 + i * 25);
  return pos;
}
}  // namespace odid
