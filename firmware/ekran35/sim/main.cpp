// Test i podgląd interfejsu ekranu na komputerze: prawdziwe odpowiedzi serwera (JSON) → obrazy PPM; klika „dotykiem”.
#include "ui.h"
#include <lvgl.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
static uint16_t buf[480 * 320]; static uint32_t t0 = 1000000; static int px, py; static bool wd = false; static std::string OUT; static std::string ost; static int bledy = 0, szuk = 0, dzw = 0;
#define OK(w) do { if (!(w)) { printf("BŁĄD %d: %s\n", __LINE__, #w); bledy++; } } while (0)
static void czekaj(int ms) { for (int i = 0; i < ms; i += 10) { t0 += 10; lv_timer_handler(); if (i % 200 == 0) uiLoop(); } }
static void dotknij(int x, int y, int ms = 60) { px = x; py = y; wd = true; czekaj(ms); wd = false; czekaj(80); }
static void obraz(const char* n) { czekaj(120); lv_obj_invalidate(lv_screen_active()); lv_refr_now(nullptr); FILE* f = fopen((OUT + "/" + n + ".ppm").c_str(), "wb"); fprintf(f, "P6 480 320 255\n"); for (uint16_t p : buf) { uint8_t c[3] = { (uint8_t)((p >> 11) * 255 / 31), (uint8_t)((p >> 5 & 63) * 255 / 63), (uint8_t)((p & 31) * 255 / 31) }; fwrite(c, 1, 3, f); } fclose(f); }
static void json(const std::string& j) { Stan s; long c = 0; OK(stanZJson(j.c_str(), s, &c)); s.odebrano = lv_tick_get(); uiStan(s); }
int main(int n, char** v) {
  OUT = n > 1 ? v[1] : "."; setenv("TZ", "CET-1CEST,M3.5.0,M10.5.0/3", 1); lv_init(); lv_tick_set_cb([]() { return t0; });
  lv_display_t* d = lv_display_create(480, 320); lv_display_set_buffers(d, buf, nullptr, sizeof buf, LV_DISPLAY_RENDER_MODE_DIRECT); lv_display_set_flush_cb(d, [](lv_display_t* d, const lv_area_t*, uint8_t*) { lv_display_flush_ready(d); });
  lv_indev_t* i = lv_indev_create(); lv_indev_set_type(i, LV_INDEV_TYPE_POINTER); lv_indev_set_long_press_time(i, 2000); lv_indev_set_read_cb(i, [](lv_indev_t*, lv_indev_data_t* p) { p->point.x = px; p->point.y = py; p->state = wd ? LV_INDEV_STATE_PRESSED : LV_INDEV_STATE_RELEASED; });
  UiAkcje a{}; a.przyjalem = [](const char* id) { ost = std::string("ok ") + id; }; a.szukajWifi = []() { szuk++; }; a.polacz = [](const char* s, const char* h) { ost = std::string("wifi ") + s + "|" + h; }; a.kod = [](const char* k) { ost = std::string("kod ") + k; }; a.ust = [](const UiUst& u) { ost = "ust " + std::to_string(u.glos) + " " + std::to_string(u.jasn) + " " + std::to_string(u.obrot); }; a.probaDzwieku = []() { dzw++; };
  UiUst u; strcpy(u.wersja, "0.2.2"); u.rssi = -58; uiStart(a, u); Stan zly; OK(!stanZJson("{\"error\":\"unauthorized\"}", zly, nullptr)); OK(!stanZJson("ok", zly, nullptr));
  // pierwsze uruchomienie
  uiPierwsze(1); OK(szuk == 1); const char* s[] = { "OSP-349S14", "FRITZ!Box 7530 bardzo długa nazwa sieci", "Goście" }; int m[] = { -48, -66, -84 }; uiWifiLista(s, m, 3); obraz("01_wifi"); dotknij(120, 80); obraz("02_haslo"); dotknij(75, 155); dotknij(120, 155); OK(ost.empty()); lv_obj_t* k = nullptr;
  for (uint32_t q = 0; q < lv_obj_get_child_count(lv_screen_active()); q++) { lv_obj_t* o = lv_obj_get_child(lv_screen_active(), q); if (lv_obj_check_type(o, &lv_keyboard_class)) k = o; } OK(k); lv_obj_send_event(k, LV_EVENT_READY, nullptr); printf("%s\n", ost.c_str()); OK(ost.rfind("wifi OSP-349S14|", 0) == 0 && ost.size() > 17); obraz("03_laczenie"); uiWynik(false, "Nie udało się połączyć. Sprawdź hasło."); obraz("04_zle_haslo");
  uiPierwsze(2); for (int c = 0; c < 8; c++) dotknij(80, 155); OK(ost.rfind("wifi", 0) == 0); obraz("05_kod"); dotknij(400, 296); OK(ost == "kod 11111111"); uiWynik(false, "Zły kod albo minęło 30 minut"); obraz("06_zly_kod"); uiPierwsze(0); czekaj(400); obraz("07_szukam"); OK(uiDzwiek() == 0);
  // odpowiedzi serwera
  std::string P = "{\"nazwa\":\"Dowódca\",\"al\":true,\"dz\":true,\"czas\":1798093920,\"net\":true,\"lora\":true,\"gps\":true,\"mapa\":\"a1b2c3d4e5f6\",\"wiek\":2,", Z = "\"zes\":[{\"n\":\"1\",\"km\":0.6,\"az\":315,\"sos\":false},{\"n\":\"2\",\"km\":1.2,\"az\":48,\"sos\":SS},{\"n\":\"3\",\"km\":0.9,\"az\":190,\"sos\":false},{\"n\":\"4\",\"km\":1.6,\"az\":262,\"sos\":false}],\"bez\":BB,\"zasieg\":2,\"demo\":DD}";
  auto ak = [&](const char* sos, int bez, bool demo) { std::string z = Z; z.replace(z.find("SS"), 2, sos); z.replace(z.find("BB"), 2, std::to_string(bez)); z.replace(z.find("DD"), 2, demo ? "true" : "false"); return "\"akcja\":{\"trwa\":9660,\"zesp\":4,\"osob\":14," + z; };
  std::string al = ",\"alarm\":{\"id\":\"sos:Zespół 2:1\",\"k\":\"sos\",\"zes\":\"Zespół 2\",\"od\":24,\"sek\":\"A-04\",\"bat\":41,\"r\":\"R3\",\"km\":1.2,\"az\":48,\"ki\":\"NE\",\"jeszcze\":0}";
  json(P + "\"widok\":\"radar\"," + ak("false", 0, false) + ",\"alarm\":null,\"qr\":\"\"}"); obraz("09_wczytuje"); OK(uiSwieci() && uiDzwiek() == 0);
  static uint16_t mp[2][MAPA_W * MAPA_H]; for (int y = 0; y < MAPA_H; y++) for (int x = 0; x < MAPA_W; x++) mp[0][y * MAPA_W + x] = 0x9E8E, mp[1][y * MAPA_W + x] = 0xF800;
  if (n > 2) { FILE* f = fopen(v[2], "rb"); OK(f && fread(mp[0], 1, sizeof mp[0], f) == sizeof mp[0]); if (f) fclose(f); }   // obraz z testu app/tests/mapa_ekran_test.py
  if (n > 3) {   // spakowana mapa: wychodzi obraz, a urwana albo uszkodzona paczka jest odrzucona
    static uint8_t z[MAPA_MAX], rob[MAPA_ROB]; FILE* f = fopen(v[3], "rb"); OK(f); int l = f ? fread(z, 1, sizeof z, f) : 0; if (f) fclose(f); OK(l > 1000 && !mapaRozpakuj(z, l - 9, rob, mp[1])); z[l / 2] ^= 0x55; OK(!mapaRozpakuj(z, l, rob, mp[1])); z[l / 2] ^= 0x55; OK(mapaRozpakuj(z, l, rob, mp[0]));
  }
  for (auto& q : mp[1]) q = 0xF800; uiMapa(mp[1]); obraz("10_mapa"); OK(buf[160 * 480 + 100] == 0xF800); uiMapa(mp[0]); obraz("10_mapa"); OK(buf[160 * 480 + 100] == mp[0][160 * MAPA_W + 100] && buf[319 * 480 + 329] == mp[0][319 * MAPA_W + 329] && buf[100 * 480 + 330] != mp[0][100 * MAPA_W + 329]);
  json(P + "\"widok\":\"radar\"," + ak("true", 0, false) + al + ",\"qr\":\"\"}"); OK(uiDzwiek() == 1); obraz("11_sos"); czekaj(3000); dotknij(240, 270); OK(ost == "ok sos:Zespół 2:1"); OK(uiDzwiek() == 0); obraz("12_po_przyjalem");
  json(P + "\"widok\":\"radar\"," + ak("true", 1, true) + al + ",\"qr\":\"\"}"); OK(uiDzwiek() == 0); obraz("13_mapa_sos_demo");   // serwer jeszcze nie zna „Przyjąłem” — alarm nie wraca
  json(P + "\"widok\":\"radar\"," + ak("false", 0, false) + ",\"alarm\":{\"id\":\"w\",\"k\":\"wsp\",\"zes\":\"Zespół 4\",\"od\":12,\"sek\":\"DRON-03\",\"bat\":63,\"r\":\"R12\",\"km\":0.35,\"az\":262,\"ki\":\"W\",\"jeszcze\":2}}"); OK(uiDzwiek() == 2); obraz("14_wsparcie");
  json(P + "\"widok\":\"off\"," + ak("false", 0, false) + ",\"alarm\":{\"id\":\"f\",\"k\":\"fnd\",\"zes\":\"Kobra Długa Nazwa\",\"od\":3700,\"sek\":\"\",\"bat\":null,\"r\":\"R1\",\"jeszcze\":0}}"); OK(uiDzwiek() == 3 && uiSwieci()); obraz("15_odnaleziony_bez_gps");
  json(P + "\"widok\":\"off\"," + ak("false", 0, false) + ",\"alarm\":null}"); czekaj(300); OK(!uiSwieci()); dotknij(100, 100); OK(uiSwieci()); obraz("16_wygaszony_dotyk"); czekaj(4200); OK(!uiSwieci());
  json(P + "\"widok\":\"qr\",\"akcja\":{\"demo\":false},\"alarm\":null,\"qr\":\"https://mesar.pl/g/?k=ABCD2345\",\"qrn\":\"Poszukiwania Dębowiec 24.12\"}"); obraz("20_qr"); { UiUst w = u; w.rssi = 0; uiUst(w); czekaj(60000); obraz("20b_qr_bez_wifi"); uiUst(u); uiPamiec("https://mesar.pl/g/?k=ABCD2345", "Akcja Wapienica"); obraz("20c_qr_z_pamieci"); } json(P + "\"widok\":\"qr\",\"akcja\":{\"demo\":false},\"alarm\":null,\"qr\":\"\"}"); obraz("21_qr_brak"); json(P + "\"widok\":\"qr\",\"akcja\":null,\"alarm\":null,\"qr\":\"\"}"); obraz("22_qr_bez_akcji");
  std::string S0 = "{\"nazwa\":\"Dowódca\",\"al\":true,\"dz\":true,\"czas\":1798093920,\"net\":false,\"wiek\":null,\"widok\":\"radar\",\"akcja\":null,\"alarm\":null,\"qr\":\"\"}"; json(S0); obraz("23_bez_akcji");
  json(P + "\"widok\":\"radar\"," + ak("false", 0, false) + "}"); czekaj(21000); OK(uiSwieci()); obraz("24_brak_lacznosci");
  json(P + "\"widok\":\"radar\"," + ak("false", 0, false) + "}"); dotknij(300, 160, 2300); obraz("30_ustawienia"); dotknij(320, 170); OK(ost == "ust 80 90 0" && dzw == 1); dotknij(410, 170); OK(ost == "ust 80 90 1"); dotknij(410, 30); czekaj(300); obraz("31_po_zamknieciu"); OK(uiDzwiek() == 0);
  printf(bledy ? "BŁĘDY: %d\n" : "EKRAN 3,5: INTERFEJS OK\n", bledy); return bledy ? 1 : 0;
}
