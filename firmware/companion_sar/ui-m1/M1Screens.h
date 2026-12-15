#pragma once
/*
 * MeSAR — rysowanie ekranów ThinkNode M1 (e-papier 200x200, czarno-biały) według zatwierdzonej makiety (3.12.2026).
 * Tylko Adafruit_GFX — bez zależności od MeshCore, żeby te same funkcje dało się uruchomić w symulatorze na komputerze
 * (firmware/tools/m1sim). Teksty w UTF-8 (polskie znaki), czcionki w M1Fonts.h.
 */
#include <Adafruit_GFX.h>

// numer dla znalazcy na ekranie wyłączonym (OSP Stare Bielsko — strona KM PSP Bielsko-Biała)
#ifndef M1_OWNER_NAME
  #define M1_OWNER_NAME "OSP Stare Bielsko"
#endif
#ifndef M1_OWNER_TEL
  #define M1_OWNER_TEL "tel. 33 815 93 91"
#endif

namespace m1 {
  const uint16_t K = 0x0000, P = 0xFFFF;   // atrament / papier (jak GxEPD_BLACK / GxEPD_WHITE)

  struct Hdr {
    bool cfg;            // radio skonfigurowane (rola + kanał)
    uint8_t id;          // 0 = dowódca, 1..250 ratownik
    uint8_t sector;      // 0 = brak
    const char* sec = nullptr;    // 0.14.1: skrót sektora do paska (A1, D1); brak = S<nr>
    const char* secl = nullptr;   // 0.14.1: pełna nazwa (A-01, DRON-01)
    int8_t bars;         // 0..4 kreski zasięgu
    bool snr_ok;         // jest świeży odczyt SNR
    int16_t snr_x4;      // SNR ostatnio słyszanego przekaźnika / pakietu, ×4
    bool fix; uint8_t sats;
    bool tel = false;    // 0.11.0: pozycja z GPS telefonu — zamiast liczby satelitów „TEL”
    uint8_t batt;        // %
    bool sf9 = false;    // 0.10.0: radio w trybie awaryjnym SF9
  };
  struct Rpt { char name[14]; int16_t snr_x4; uint8_t bars; };

  void start(Adafruit_GFX& g, bool cfg, uint8_t id, const char* fw);
  // Strzałki: radio nie ma kompasu. arrow = kąt względem kierunku marszu (0 = prosto, 90 = w prawo), liczony z GPS tylko w ruchu;
  // arrow < 0 = stoję, kierunek marszu nieznany — zamiast strzałki rysujemy skrót strony świata (dir: „N”, „SW”…).
  // ekran główny; dist_m < 0 = nie znam (brak GPS albo bazy); heard_min < 0 = wóz nigdy nie słyszany
  void home(Adafruit_GFX& g, const Hdr& h, bool action, const char* status, long dist_m, int arrow, const char* dir, int heard_min,
            const char* msg, bool phone, uint32_t pin, int net = -1);   // net: -1 nie wiadomo, 0/1 telefon ma kontakt z wozem przez internet (0.8.0)
  void picker(Adafruit_GFX& g, const char* title, int idx, int n, const char* prev, const char* cur, const char* next1, const char* next2,
              const char* l, const char* r);
  void confirm(Adafruit_GFX& g, const char* title, uint8_t id, int left_s, int total_s);
  void sos(Adafruit_GFX& g, bool acked, int sent, const char* hhmm, bool fix, int32_t lat_e6, int32_t lon_e6);
  void czuwak(Adafruit_GFX& g, uint8_t id, int left_s, int total_s);
  void nav(Adafruit_GFX& g, const char* title, const char* right, int arrow, const char* dir, long dist_m, const char* sub, const char* l, const char* r);
  void message(Adafruit_GFX& g, const char* hhmm, const char* text, int idx, int n, bool acked, uint8_t kind = 0);   // wpis dziennika radia
  void battery(Adafruit_GFX& g, uint8_t id, uint8_t pct, bool reported);
  void settings(Adafruit_GFX& g, int sel, int n, const char* const* names, const char* const* values, const char* r);
  void discovery(Adafruit_GFX& g, const Rpt* items, int n, const char* last_hhmm, bool searching);
  void off(Adafruit_GFX& g);

  const char* dirName(int brg);   // „północ”, „północny wschód”…
  const char* dir8(int brg);      // „N”, „NE”…
  void home2(Adafruit_GFX& g, const Hdr& h, bool action, uint16_t act_no, const char* act_name, const char* status, long dist_m, const char* dir,
             int heard_min, int net, const char* msg, bool phone, uint32_t pin);   // makieta 5.12.2026
  void boot(Adafruit_GFX& g, const char* fw);
  void sector2(Adafruit_GFX& g, const Hdr& h, uint8_t no, const char* team, bool inside, long dist_m, int arr, const char* dir, const char* task = nullptr, bool task_acked = false);   // makieta 5.12.2026
}
