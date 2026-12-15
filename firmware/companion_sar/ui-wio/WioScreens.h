#pragma once
/*
 * MeSAR — rysowanie ekranów Wio Tracker L1 (OLED 128x64, jasne piksele na czarnym) według makiety zatwierdzonej 3.12.2026.
 * Te same ekrany co w ThinkNode M1, ułożone pod joystick: góra/dół = wybór, OK = dalej, lewo = wróć.
 * Tylko MapperGfx (fillRect) i DisplayDriver::drawXbm — da się uruchomić w symulatorze (firmware/tools/m1sim).
 */
#include "MapperGfx.h"

namespace wio {
  struct Hdr { bool cfg; uint8_t id; uint8_t sector; int8_t bars; bool snr_ok; int16_t snr_x4; bool fix; uint8_t sats; uint8_t batt; bool tel = false; const char* sec = nullptr; };   // sec (0.14.1): skrót sektora A1, D1   // tel (0.11.0): pozycja z GPS telefonu
  struct Rpt { char name[14]; int16_t snr_x4; uint8_t bars; };

  void start(MapperGfx& g, bool cfg, uint8_t id, const char* fw);
  // arrow = kąt względem kierunku marszu (0 = prosto), < 0 = stoję: zamiast strzałki skrót strony świata (dir)
  void home(MapperGfx& g, const Hdr& h, bool action, const char* status, long dist_m, int arrow, const char* dir, int heard_min,
            const char* msg, bool phone, uint32_t pin, int net = -1);   // net: -1 nie wiadomo, 0/1 telefon ma kontakt z wozem przez internet (0.8.0)
  void picker(MapperGfx& g, const char* title, int idx, int n, const char* prev, const char* cur, const char* next, const char* hint);
  void confirm(MapperGfx& g, const char* title, uint8_t id, int left_s, int total_s);
  void sos(MapperGfx& g, bool acked, int sent, const char* hhmm, bool fix, int32_t lat_e6, int32_t lon_e6);
  void czuwak(MapperGfx& g, uint8_t id, int left_s, int total_s);
  void nav(MapperGfx& g, const char* title, const char* right, int arrow, const char* dir, long dist_m, const char* sub, const char* hint);
  void message(MapperGfx& g, const char* hhmm, const char* text, int idx, int n, bool acked, uint8_t kind = 0);   // kind 3 = zadanie (0.11.0)
  void battery(MapperGfx& g, uint8_t id, uint8_t pct, bool reported);
  void settings(MapperGfx& g, int sel, int n, const char* const* names, const char* const* values, const char* hint);
  void discovery(MapperGfx& g, const Rpt* items, int n, const char* last_hhmm, bool searching);

  const char* dirName(int brg);   // „płn. wschód”…
  const char* dir8(int brg);
}
