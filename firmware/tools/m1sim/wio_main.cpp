// MeSAR — symulator ekranów Wio Tracker L1 (OLED 128x64): sztuczny DisplayDriver zapisujący piksele do PGM.
#include "../../companion_sar/ui-wio/WioScreens.h"
#include <stdio.h>
#include <string.h>
ColorVal UIColor::window_bkg = 0, UIColor::title_bkg = 0, UIColor::title_txt = 1, UIColor::primary_txt = 1, UIColor::secondary_txt = 1,
         UIColor::warning_txt = 1, UIColor::popup_bkg = 0, UIColor::popup_txt = 1, UIColor::corp_blue = 1;
struct Fake : DisplayDriver {
  uint8_t px[64][128]; uint8_t col = 1;
  Fake() : DisplayDriver(128, 64) { memset(px, 0, sizeof(px)); }
  bool isOn() override { return true; } void turnOn() override {} void turnOff() override {} void clear() override { memset(px, 0, sizeof(px)); }
  void startFrame(ColorVal = 0) override { clear(); col = 1; } void setTextSize(int) override {} void setColor(ColorVal c) override { col = c ? 1 : 0; }
  void setCursor(int, int) override {} void print(const char*) override {}
  void fillRect(int x, int y, int w, int h) override { for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) if (i >= 0 && i < 128 && j >= 0 && j < 64) px[j][i] = col; }
  void drawRect(int, int, int, int) override {}
  void drawXbm(int x, int y, const uint8_t* b, int w, int h) override { int wb = (w + 7) / 8; for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) if (b[j * wb + i / 8] & (0x80 >> (i & 7))) fillRect(x + i, y + j, 1, 1); }
  uint16_t getTextWidth(const char*) override { return 0; } void endFrame() override {}
  void save(const char* name) { char p[128]; snprintf(p, sizeof(p), "out/wio_%s.pgm", name); FILE* f = fopen(p, "wb"); fprintf(f, "P5 128 64 255\n"); for (int j = 0; j < 64; j++) for (int i = 0; i < 128; i++) fputc(px[j][i] ? 235 : 8, f); fclose(f); }
};
int main() {
  Fake d; MapperGfx g; g.attach(&d); using namespace wio;
  Hdr h = { true, 3, 2, 3, true, 30, true, 9, 87 }, hw = { true, 12, 10, 1, true, -50, true, 12, 100 }, h0 = { true, 3, 0, 0, false, 0, false, 0, 64 };
  #define SHOT(n, call) d.startFrame(); call; d.save(n);
  SHOT("01_start", start(g, true, 3, "0.5.0"))
  SHOT("02_glowny", home(g, h, true, "SZUKA", 1240, 55, "SW", 2, "Dowódca: wracajcie wzdłuż potoku", false, 123456))
  SHOT("02b_glowny_tel", home(g, h, true, "SZUKA", 1240, 55, "SW", 12, "", true, 123456, 1))
  SHOT("03_glowny_stoi", home(g, hw, true, "PRZERWA", 12300, -1, "SW", -1, "Przydział: sektor 10", false, 123456))
  SHOT("04_brak_akcji", home(g, h0, false, "", -1, -1, "N", -1, "", false, 123456))
  SHOT("05_menu", picker(g, "MELDUNEK", 1, 8, "Znalezisko", "WSPARCIE", "Odnaleziono", "góra/dół  OK  < wróć"))
  SHOT("06_menu_dlugi", picker(g, "MELDUNEK", 4, 8, "Wezwij do mnie", "TEREN NIEDOSTĘPNY", "Status", "góra/dół  OK  < wróć"))
  SHOT("07_potwierdzenie", confirm(g, "WSPARCIE", 3, 4, 5))
  SHOT("08_sos", sos(g, true, 3, "14:32", true, 49780510, 18975190))
  SHOT("09_czuwak", czuwak(g, 3, 42, 60))
  SHOT("10_poza", nav(g, "POZA SEKTOREM", "S2", 335, "SE", 120, "wróć na płd. wschód", "OK wiem · < zamknij"))
  SHOT("11_sos_inny", nav(g, "SOS · R5", "14:31", -1, "NE", 640, "R5 · płn. wschód", "OK idę · < zamknij"))
  SHOT("12_wiadomosc", message(g, "14:40", "Wracajcie wzdłuż potoku do wozu. Zbiórka 15:00.", 0, 3, false))
  SHOT("13_bateria", battery(g, 3, 20, true))
  const char* nm[] = { "Dźwięk", "Jasność", "Wygaszanie", "GPS co", "Wiadomości", "Discovery", "Wyłącz radio" };
  const char* vl[] = { "tylko alarmy", "średnia", "1 min", "wg dowódcy", "3", "szukaj", 0 };
  SHOT("14_ustawienia", settings(g, 0, 7, nm, vl, "góra/dół · OK zmień"))
  Rpt r[3] = { { "MeSAR Wóz", 30, 3 }, { "MeSAR Szyndz.", -8, 2 }, { "MeSAR RPT 3", -38, 1 } };
  SHOT("15_discovery", discovery(g, r, 3, "14:36", false))
  return 0;
}
