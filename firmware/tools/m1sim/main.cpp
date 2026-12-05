// MeSAR — symulator ekranów ThinkNode M1: rysuje wszystkie ekrany do plików PGM (potem tools/m1sim/run.sh skleja PNG).
#include "../../companion_sar/ui-m1/M1Screens.h"
#include <stdio.h>
static void save(GFXcanvas1& c, const char* name) {
  char p[128]; snprintf(p, sizeof(p), "out/%s.pgm", name); FILE* f = fopen(p, "wb"); fprintf(f, "P5 200 200 255\n");
  for (int y = 0; y < 200; y++) for (int x = 0; x < 200; x++) fputc(c.getPixel(x, y) ? 255 : 0, f);
  fclose(f);
}
int main() {
  GFXcanvas1 c(200, 200); using namespace m1;
  Hdr h = { true, 3, 2, 3, true, 30, true, 9, 87 };
  Hdr hw = { true, 12, 10, 1, true, -50, true, 12, 100 };
  start(c, true, 3, "0.6.0"); save(c, "01_start");
  home(c, h, true, "SZUKA", 1240, 55, "SW", 2, "Dowódca: wracajcie wzdłuż potoku", false, 123456); save(c, "02_glowny");
  boot(c, "0.9.0"); save(c, "m1_boot");
  home2(c, h, true, 777, "Stare Bielsko — las Kozy", "SZUKA", 1240, "SW", 3, 1, "Dowódca: wracajcie wzdłuż potoku", true, 123456); save(c, "m2_akcja");
  home2(c, hw, true, 12, "", "PRZERWA", 85, "N", -1, -1, "Przydział: sektor 10", false, 123456); save(c, "m3_akcja_bez_nazwy");
  home2(c, h, false, 0, "", "", -1, NULL, -1, -1, "", false, 123456); save(c, "m4_brak_akcji");
  { Hdr h9 = h; h9.sf9 = true; home2(c, h9, true, 777, "Stare Bielsko — las Kozy", "SZUKA", 1240, "SW", 3, 1, "Tryb awaryjny SF9 · od dowódcy", true, 123456); save(c, "m8_sf9"); }
  sector2(c, h, 4, "STP-01", false, 230, 40, "NE"); save(c, "m5_sektor_poza");
  sector2(c, h, 4, "STP-01", true, 85, -1, "S", "Szczegółowe · powrót 20:21", false); save(c, "m6_sektor_w");
  message(c, "20:05", "S-04: Szczegółowe · powrót 20:21 · potok i ambony", 0, 3, false, 3); save(c, "m9_zadanie");
  sector2(c, h, 0, "", false, -1, -1, NULL); save(c, "m7_sektor_brak");
  home(c, h, true, "SZUKA", 1240, 55, "SW", 12, "Dowódca: wracajcie wzdłuż potoku", true, 123456, 1); save(c, "02b_glowny_tel");
  home(c, h, true, "SZUKA", 1240, 55, "SW", -1, "", true, 123456, 0); save(c, "02c_glowny_brak");
  home(c, hw, true, "PRZERWA", 85, -1, "SW", -1, "Przydział: sektor 10", false, 123456); save(c, "03_glowny_ciasno");
  Hdr h0 = { true, 3, 0, 0, false, 0, false, 0, 64 };
  home(c, h0, false, "", -1, -1, "N", -1, "", false, 123456); save(c, "04_glowny_brak_akcji");
  picker(c, "MENU", 0, 5, "Ustawienia", "SOS", "Odnaleziony", "Wsparcie", "Dalej", "Wybierz"); save(c, "05_menu");
  picker(c, "MENU", 3, 5, "Wsparcie", "DZIENNIK", "Ustawienia", "SOS", "Dalej", "Otwórz"); save(c, "06_menu_dziennik");
  confirm(c, "ODNALEZIONY", 3, 4, 5); save(c, "07_potwierdzenie");
  confirm(c, "SOS", 3, 5, 5); save(c, "08_potwierdzenie_sos");
  sos(c, true, 3, "14:32", true, 49780510, 18975190); save(c, "09_sos");
  czuwak(c, 3, 42, 60); save(c, "10_czuwak");
  nav(c, "POZA SEKTOREM", "S2", 335, "SE", 120, "wróć na południowy wschód", "Zamknij", "Wiem"); save(c, "11_poza_sektorem");
  nav(c, "SOS · R5", "14:31", -1, "NE", 640, "Ratownik 5 · północny wschód", "Zamknij", "Idę"); save(c, "12_sos_inny");
  message(c, "14:40", "Wracajcie wzdłuż potoku do wozu. Zbiórka 15:00.", 0, 4, false, 0); save(c, "13_wiadomosc");
  message(c, "14:12", "Przydział: sektor 2", 1, 4, false, 1); save(c, "13b_rozkaz");
  message(c, "", "", 0, 0, false, 0); save(c, "13c_dziennik_pusty");
  battery(c, 3, 20, true); save(c, "14_bateria");
  const char* nm[] = { "Dźwięk", "Podświetlenie", "GPS", "GPS co", "Ręka", "Obrót ekranu", "Discovery", "Wyłącz radio" };
  const char* vl[] = { "tylko alarmy", "auto 15 s", "szuka · 3 sat", "wg dowódcy", "prawa", "0°", "szukaj rpt", 0 };
  settings(c, 2, 8, nm, vl, "Wyłącz"); save(c, "15_ustawienia_gps");
  settings(c, 7, 8, nm, vl, "Wyłącz"); save(c, "16_ustawienia_koniec");
  Rpt r[3] = { { "MeSAR Wóz", 30, 3 }, { "MeSAR Szyndz.", -8, 2 }, { "MeSAR RPT 3", -38, 1 } };
  discovery(c, r, 3, "14:36", false); save(c, "17_discovery");
  off(c); save(c, "18_wylaczony");
  return 0;
}
