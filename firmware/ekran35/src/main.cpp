// MeSAR — mały ekran 3,5" w bazie (Guition JC3248W535). Sprzęt i łączność; wygląd jest w lib/ui.
// Wątek 0: Wi-Fi i pytania do serwera bazy co 1,5 s. Wątek 1 (loop): LVGL, dotyk. Osobne zadanie: dźwięk.
#include <Arduino.h>
#include <Arduino_GFX_Library.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <WiFi.h>
#include <Wire.h>
#include <driver/i2s.h>
#include <lvgl.h>
#include <sys/time.h>
#include "ui.h"

static const int P_BL = 1, T_SDA = 4, T_SCL = 8, T_ADR = 0x3B, A_BCLK = 42, A_LRCK = 2, A_DOUT = 41;
static Arduino_DataBus* szyna = new Arduino_ESP32QSPI(45, 47, 21, 48, 40, 39);
static Arduino_GFX* gfx = new Arduino_AXS15231B(szyna, GFX_NOT_DEFINED, 0, false, 320, 480);
static Preferences pam;
static UiUst cfg; static char haslo[64] = "", klucz[56] = "", serwer[40] = "";
static uint16_t *bufor, *obrot;

/* ---------- polecenia z ekranu do sieci i odpowiedzi ---------- */
enum { K_SZUKAJ, K_POLACZ, K_KOD, K_OK };
struct Pol { uint8_t k; char a[84]; char b[64]; };
enum { O_MAPA, O_STAN, O_SIECI, O_WYNIK, O_KROK, O_UST };
struct Odp { uint8_t o; bool ok; int n; char t[100]; Stan* s; char (*sieci)[33]; int* sila; };
static QueueHandle_t doSieci, doUi;
static void uiWyslij(Odp& o) { if (xQueueSend(doUi, &o, pdMS_TO_TICKS(200)) != pdTRUE) { delete o.s; delete[] o.sieci; delete[] o.sila; } }
static void wynik(bool ok, const char* t) { Odp o{}; o.o = O_WYNIK; o.ok = ok; strlcpy(o.t, t, sizeof o.t); uiWyslij(o); }
static void krokUi(int n) { Odp o{}; o.o = O_KROK; o.n = n; uiWyslij(o); }

/* ---------- sieć ---------- */
static HTTPClient http; static WiFiClient kl;
static int zapytaj(const char* sciezka, const char* tresc, String& odp, bool zKluczem) {
  if (!serwer[0]) return -1;
  http.setReuse(true); http.setConnectTimeout(2500); http.setTimeout(4000);
  if (!http.begin(kl, String("http://") + serwer + sciezka)) return -1;
  if (zKluczem) http.addHeader("X-Mesar-Ekran", klucz);
  if (tresc) http.addHeader("Content-Type", "application/json");
  int k = tresc ? http.POST(String(tresc)) : http.GET();
  odp = k > 0 ? http.getString() : String(); http.end(); return k;
}
/* mapa: osobne zadanie i osobne połączenie, żeby pobieranie nigdy nie wstrzymało pytań o alarmy. Kawałki po 8 KB, każdy z powtórką — działa też
 * na słabym Wi-Fi. Dwa bufory obrazu: pisze do tego, którego ekran akurat nie pokazuje. */
static uint16_t* mapa[2]; static uint8_t *mapaZ, *mapaRob; static volatile int mapaEk = 0; static volatile bool mapaCzeka = false;
struct Zlec { char nr[16]; int n; }; static QueueHandle_t doMapy;
static bool pobierzMape(const Zlec& z, HTTPClient& h, WiFiClient& c) {
  int od = 0, zle = 0; uint32_t t0 = millis();
  while (od < z.n) {
    if (zle > 8 || millis() - t0 > 60000 || WiFi.status() != WL_CONNECTED) return false;
    char u[120]; snprintf(u, sizeof u, "http://%s/ekrany/maly/mapa?nr=%s&od=%d", serwer, z.nr, od); int ma = min(8192, z.n - od), k = -1, b = 0;
    h.setReuse(true); h.setConnectTimeout(2500); h.setTimeout(3000);
    if (h.begin(c, u)) {
      h.addHeader("X-Mesar-Ekran", klucz); k = h.GET();
      if (k == 200 && h.getSize() == ma) for (uint32_t t = millis(); b < ma && millis() - t < 3000;) { int d = c.available(); if (d > 0) { int r = c.read(mapaZ + od + b, min(d, ma - b)); if (r > 0) { b += r; t = millis(); } } else if (!c.connected()) break; else delay(3); }
      if (b != ma) c.stop(); h.end();
    }
    if (k == 401 || k == 404) return false;                      // na serwerze jest już nowsza mapa albo ekran pokazuje co innego
    od += b; if (b == ma) zle = 0; else { if (!b) zle++; c.stop(); delay(200); }   // niepełny kawałek: dalej od miejsca, w którym się urwał
  }
  return true;
}
static void zadMapa(void*) {
  static HTTPClient h; static WiFiClient c; char mam[16] = ""; Zlec z;
  for (;;) {
    if (xQueueReceive(doMapy, &z, portMAX_DELAY) != pdTRUE || mapaCzeka || !strcmp(z.nr, mam)) continue;
    int i = 1 - mapaEk; if (!pobierzMape(z, h, c) || !mapaRozpakuj(mapaZ, z.n, mapaRob, mapa[i])) { delay(2000); continue; }
    mapaCzeka = true; Odp o{}; o.o = O_MAPA; o.n = i; if (xQueueSend(doUi, &o, pdMS_TO_TICKS(1000)) == pdTRUE) strlcpy(mam, z.nr, sizeof mam); else mapaCzeka = false;
  }
}
static bool toBaza(const char* ip) {
  char byl[40]; strlcpy(byl, serwer, sizeof byl); strlcpy(serwer, ip, sizeof serwer);
  String o; kl.stop(); if (zapytaj("/ekrany/maly/jest", nullptr, o, false) == 200 && o.indexOf("\"mesar\"") >= 0) return true;
  kl.stop(); strlcpy(serwer, byl, sizeof serwer); return false;
}
/* serwer bazy: ostatni znany adres, stały adres w sieci bazy, na końcu przegląd całej podsieci (inny router, sieć domowa) */
static bool znajdzSerwer(bool cala) {
  char s[40]; strlcpy(s, serwer, sizeof s);
  if ((s[0] && toBaza(s)) || toBaza("10.10.0.10")) { if (strcmp(s, serwer)) pam.putString("serwer", serwer); return true; }
  if (!cala) return false;
  IPAddress ip = WiFi.localIP();
  for (int i = 1; i < 255 && WiFi.status() == WL_CONNECTED; i++) {
    if (i == ip[3]) continue;
    IPAddress x(ip[0], ip[1], ip[2], i); WiFiClient c; if (!c.connect(x, 80, 120)) continue; c.stop();
    if (toBaza(x.toString().c_str())) { pam.putString("serwer", serwer); return true; }
  }
  return false;
}
static bool polacz(const char* ssid, const char* h, int ms) {
  WiFi.disconnect(); delay(100); WiFi.begin(ssid, h[0] ? h : nullptr);
  for (int i = 0; i < ms / 100; i++) { if (WiFi.status() == WL_CONNECTED) return true; delay(100); } return false;
}
static void dajUst() { Odp o{}; o.o = O_UST; o.n = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0; strlcpy(o.t, WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString().c_str() : "", sizeof o.t); uiWyslij(o); }
static void obsluz(const Pol& p) {
  if (p.k == K_SZUKAJ) {
    int n = WiFi.scanNetworks(false, false); Odp o{}; o.o = O_SIECI; o.sieci = new char[12][33]; o.sila = new int[12];
    for (int i = 0; i < n && o.n < 12; i++) { String s = WiFi.SSID(i); bool jest = !s.length(); for (int j = 0; j < o.n; j++) if (s == o.sieci[j]) jest = true; if (jest) continue; strlcpy(o.sieci[o.n], s.c_str(), 33); o.sila[o.n++] = WiFi.RSSI(i); }   // skan zwraca od najsilniejszej
    WiFi.scanDelete(); uiWyslij(o); if (cfg.ssid[0] && WiFi.status() != WL_CONNECTED) WiFi.begin(cfg.ssid, haslo[0] ? haslo : nullptr);
  } else if (p.k == K_POLACZ) {
    if (!polacz(p.a, p.b, 15000)) { wynik(false, "Nie udało się połączyć. Sprawdź hasło."); if (cfg.ssid[0]) WiFi.begin(cfg.ssid, haslo[0] ? haslo : nullptr); return; }
    strlcpy(cfg.ssid, p.a, sizeof cfg.ssid); strlcpy(haslo, p.b, sizeof haslo); pam.putString("ssid", cfg.ssid); pam.putString("haslo", haslo);
    wynik(true, "Połączono. Szukam serwera bazy, to może potrwać pół minuty…"); bool jest = znajdzSerwer(true); dajUst();
    if (!jest) { wynik(false, "Wi-Fi działa, ale nie ma w nim serwera bazy. Wybierz sieć bazy."); return; }
    krokUi(klucz[0] ? 0 : 2);
  } else if (p.k == K_KOD) {
    if (WiFi.status() != WL_CONNECTED) { wynik(false, "Brak Wi-Fi. Naciśnij „Wróć” i wybierz sieć."); return; }
    if (!znajdzSerwer(false) && !znajdzSerwer(true)) { wynik(false, "Nie znalazłem serwera bazy w tej sieci."); return; }
    char t[40]; snprintf(t, sizeof t, "{\"kod\":\"%s\"}", p.a); String o; int k = zapytaj("/ekrany/maly/paruj", t, o, false); JsonDocument d; deserializeJson(d, o);
    if (k == 200 && d["klucz"].is<const char*>()) { strlcpy(klucz, d["klucz"], sizeof klucz); pam.putString("klucz", klucz); krokUi(0); }
    else { const char* m = d["message"]; wynik(false, m ? m : "Serwer bazy nie odpowiedział. Spróbuj jeszcze raz."); }
  } else if (p.k == K_OK) {
    JsonDocument d; d["id"] = p.a; String t, o; serializeJson(d, t);
    for (int i = 0; i < 3; i++) { if (zapytaj("/ekrany/maly/ok", t.c_str(), o, true) == 200) break; delay(300); }
  }
}
static void zadSiec(void*) {
  int zle = 0, odm = 0; bool bezDostepu = false; uint32_t pyt = 0, ustAt = 0, bezWifi = millis(), szukAt = 0, dobrze = 0;
  if (cfg.ssid[0]) WiFi.begin(cfg.ssid, haslo[0] ? haslo : nullptr);
  for (;;) {
    Pol p; if (xQueueReceive(doSieci, &p, pdMS_TO_TICKS(50)) == pdTRUE) { obsluz(p); continue; }
    if (millis() - ustAt > 5000) { ustAt = millis(); dajUst(); }
    if (WiFi.status() != WL_CONNECTED) { if (cfg.ssid[0] && millis() - bezWifi > 20000) { bezWifi = millis(); WiFi.disconnect(); WiFi.begin(cfg.ssid, haslo[0] ? haslo : nullptr); } continue; }
    bezWifi = millis(); if (!klucz[0] || millis() - pyt < (bezDostepu ? 10000 : 1500)) continue; pyt = millis();
    if (!serwer[0] || zle >= 4) { bool cala = (!dobrze || millis() - dobrze > 60000) && (!szukAt || millis() - szukAt > 120000);   /* przegląd podsieci trwa pół minuty: nie przy chwilowym zaniku */
      if (cala) szukAt = millis(); if (znajdzSerwer(cala)) zle = 0; else { zle = 4; delay(1500); continue; } }
    char u[64]; snprintf(u, sizeof u, "/ekrany/maly?rssi=%d&fw=" EKRAN_WERSJA, (int)WiFi.RSSI()); String o; int k = zapytaj(u, nullptr, o, true);
    if (k == 200) {
      Stan* s = new Stan; long c = 0; if (!stanZJson(o.c_str(), *s, &c)) { delete s; zle++; continue; }
      zle = odm = 0; dobrze = millis(); if (c > 1700000000L && labs(c - (long)time(nullptr)) > 2) { timeval tv = { c, 0 }; settimeofday(&tv, nullptr); }
      if (bezDostepu) { bezDostepu = false; krokUi(0); }
      if (!strcmp(s->widok, "radar") && s->mapa[0] && s->mapaz > 0 && s->mapaz <= MAPA_MAX && mapaRob) { Zlec z{}; strlcpy(z.nr, s->mapa, sizeof z.nr); z.n = s->mapaz; xQueueOverwrite(doMapy, &z); } Odp w{}; w.o = O_STAN; w.s = s; uiWyslij(w);
    } else if (k == 401) { if (!bezDostepu && ++odm >= 3) { odm = 0; bezDostepu = true; krokUi(2);   /* klucz zostaje: gdy serwer znów go przyjmie, ekran wróci sam */ wynik(false, "Ten ekran nie ma dostępu. Wpisz nowy kod z panelu."); } }
    else { zle++; kl.stop(); }
  }
}

/* ---------- dźwięk ---------- */
static volatile int graj = 0, probka = 0;
static void ton(float hz, int ms, float gl) {   // hz = 0: cisza
  static float f = 0; const int R = 22050; int16_t b[256]; int n = R * ms / 1000, i = 0; size_t w;
  while (i < n) { int m = min(128, n - i); for (int j = 0; j < m; j++, i++) { float o = min(1.f, min(i, n - i) / 200.f); f += 6.2831853f * hz / R; if (f > 6.2831853f) f -= 6.2831853f; float x = sinf(f); x = x * 1.6f; x = x > 1 ? 1 : x < -1 ? -1 : x; int16_t v = hz > 0 ? x * o * gl * 30000 : 0; b[2 * j] = b[2 * j + 1] = v; } i2s_write(I2S_NUM_0, b, m * 4, &w, portMAX_DELAY); }
}
static void zadDzwiek(void*) {
  for (;;) {
    float g = cfg.glos / 100.f; g *= g;
    if (probka) { probka = 0; ton(1000, 160, g); ton(0, 60, 0); continue; }
    int d = graj;
    if (d == 1) { ton(1150, 260, g); ton(800, 260, g); }                                                 // SOS: ciągła syrena do „Przyjąłem”
    else if (d == 2) { for (int i = 0; i < 3 && graj == 2; i++) { ton(950, 150, g); ton(0, 110, 0); } for (int i = 0; i < 20 && graj == 2 && !probka; i++) ton(0, 100, 0); }
    else if (d == 3) { for (float h : { 660.f, 880.f, 1100.f }) ton(h, 170, g); for (int i = 0; i < 50 && graj == 3 && !probka; i++) ton(0, 100, 0); }
    else ton(0, 50, 0);
  }
}

/* ---------- ekran i dotyk ---------- */
static void naEkran(lv_display_t* d, const lv_area_t*, uint8_t*) {   // sterownik AXS15231B bywa głuchy na okna, więc zawsze idzie cała klatka
  if (lv_display_flush_is_last(d)) {
    if (cfg.obrot) for (int y = 0; y < 320; y++) { uint16_t* z = bufor + y * 480; uint16_t* c = obrot + 479 * 320 + y; for (int x = 0; x < 480; x++, c -= 320) *c = z[x]; }
    else for (int y = 0; y < 320; y++) { uint16_t* z = bufor + y * 480; uint16_t* c = obrot + (319 - y); for (int x = 0; x < 480; x++, c += 320) *c = z[x]; }
    gfx->draw16bitRGBBitmap(0, 0, obrot, 320, 480);
  }
  lv_display_flush_ready(d);
}
static void dotyk(lv_indev_t*, lv_indev_data_t* p) {
  static const uint8_t c[11] = { 0xB5, 0xAB, 0xA5, 0x5A, 0, 0, 0, 8, 0, 0, 0 }; uint8_t b[8] = { 0 }; p->state = LV_INDEV_STATE_RELEASED;
  Wire.beginTransmission(T_ADR); Wire.write(c, 11); if (Wire.endTransmission()) return;
  if (Wire.requestFrom(T_ADR, 8) != 8) return; for (uint8_t& x : b) x = Wire.read();
  if (b[1] == 0 || b[1] > 2) return;
  int x = (b[2] & 0x0F) << 8 | b[3], y = (b[4] & 0x0F) << 8 | b[5]; if (x >= 320 || y >= 480) return;
  p->point.x = cfg.obrot ? 479 - y : y; p->point.y = cfg.obrot ? x : 319 - x; p->state = LV_INDEV_STATE_PRESSED;
}
/* kod QR w pamięci stałej: po zaniku prądu albo bez Wi-Fi ekran przy wejściu dalej go pokazuje; zmienia go tylko odpowiedź serwera bazy */
static char pQr[128] = "", pNaz[64] = "";
static void pamietajQr(const Stan& s) {
  const char *q = strcmp(s.widok, "qr") ? "" : s.qr, *n = q[0] ? s.qrn : ""; if (!strcmp(q, pQr) && !strcmp(n, pNaz)) return;
  strlcpy(pQr, q, sizeof pQr); strlcpy(pNaz, n, sizeof pNaz); pam.putString("qr", pQr); pam.putString("qrn", pNaz);
}
static void swiatlo(bool on) { static int byl = -1; int v = on ? 8 + cfg.jasn * 247 / 100 : 0; if (v != byl) { byl = v; ledcWrite(0, v); } }
static void polecenie(uint8_t k, const char* a = "", const char* b = "") { Pol p{}; p.k = k; strlcpy(p.a, a, sizeof p.a); strlcpy(p.b, b, sizeof p.b); xQueueSend(doSieci, &p, 0); }

void setup() {
  Serial.begin(115200); Serial.setTxTimeoutMs(0);
  ledcSetup(0, 5000, 8); ledcAttachPin(P_BL, 0); ledcWrite(0, 0);
  setenv("TZ", "CET-1CEST,M3.5.0,M10.5.0/3", 1); tzset();
  pam.begin("mesar-ekran", false); cfg.glos = pam.getInt("glos", 70); cfg.jasn = pam.getInt("jasn", 90); cfg.obrot = pam.getBool("obrot", false);
  strlcpy(cfg.ssid, pam.getString("ssid", "").c_str(), sizeof cfg.ssid); strlcpy(haslo, pam.getString("haslo", "").c_str(), sizeof haslo); strlcpy(klucz, pam.getString("klucz", "").c_str(), sizeof klucz); strlcpy(serwer, pam.getString("serwer", "").c_str(), sizeof serwer);
  strlcpy(cfg.wersja, EKRAN_WERSJA, sizeof cfg.wersja); strlcpy(cfg.serwer, serwer, sizeof cfg.serwer); cfg.klucz = klucz[0];
  bool ok = gfx->begin(); gfx->fillScreen(0);
  bufor = (uint16_t*)heap_caps_calloc(480 * 320, 2, MALLOC_CAP_SPIRAM); obrot = (uint16_t*)heap_caps_calloc(480 * 320, 2, MALLOC_CAP_SPIRAM);
  Serial.printf("MeSAR ekran %s, wyświetlacz %s, PSRAM %u KB\n", EKRAN_WERSJA, ok ? "OK" : "BŁĄD", (unsigned)(ESP.getPsramSize() / 1024));
  if (!bufor || !obrot) { Serial.println("Brak PSRAM"); delay(5000); ESP.restart(); }
  for (auto& m : mapa) m = (uint16_t*)heap_caps_calloc(MAPA_W * MAPA_H, 2, MALLOC_CAP_SPIRAM);
  mapaZ = (uint8_t*)heap_caps_malloc(MAPA_MAX, MALLOC_CAP_SPIRAM); if (mapa[0] && mapa[1] && mapaZ) mapaRob = (uint8_t*)heap_caps_malloc(MAPA_ROB, MALLOC_CAP_SPIRAM);
  Wire.begin(T_SDA, T_SCL, 400000); Wire.setTimeOut(20);
  i2s_config_t ic = {}; ic.mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX); ic.sample_rate = 22050; ic.bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT; ic.channel_format = I2S_CHANNEL_FMT_RIGHT_LEFT; ic.communication_format = I2S_COMM_FORMAT_STAND_I2S; ic.dma_buf_count = 4; ic.dma_buf_len = 256; ic.tx_desc_auto_clear = true;
  i2s_driver_install(I2S_NUM_0, &ic, 0, nullptr); i2s_pin_config_t ip = {}; ip.mck_io_num = I2S_PIN_NO_CHANGE; ip.bck_io_num = A_BCLK; ip.ws_io_num = A_LRCK; ip.data_out_num = A_DOUT; ip.data_in_num = I2S_PIN_NO_CHANGE; i2s_set_pin(I2S_NUM_0, &ip);
  doSieci = xQueueCreate(8, sizeof(Pol)); doUi = xQueueCreate(8, sizeof(Odp)); doMapy = xQueueCreate(1, sizeof(Zlec));
  lv_init(); lv_tick_set_cb([]() -> uint32_t { return millis(); });
  lv_display_t* d = lv_display_create(480, 320); lv_display_set_buffers(d, bufor, nullptr, 480 * 320 * 2, LV_DISPLAY_RENDER_MODE_DIRECT); lv_display_set_flush_cb(d, naEkran);
  lv_indev_t* i = lv_indev_create(); lv_indev_set_type(i, LV_INDEV_TYPE_POINTER); lv_indev_set_read_cb(i, dotyk); lv_indev_set_long_press_time(i, 2000);
  UiAkcje a = {};
  a.przyjalem = [](const char* id) { polecenie(K_OK, id); }; a.szukajWifi = []() { polecenie(K_SZUKAJ); }; a.polacz = [](const char* s, const char* h) { polecenie(K_POLACZ, s, h); }; a.kod = [](const char* k) { polecenie(K_KOD, k); };
  a.ust = [](const UiUst& u) { bool o = cfg.obrot != u.obrot; cfg.glos = u.glos; cfg.jasn = u.jasn; cfg.obrot = u.obrot; pam.putInt("glos", u.glos); pam.putInt("jasn", u.jasn); pam.putBool("obrot", u.obrot); if (o) lv_obj_invalidate(lv_screen_active()); };
  a.probaDzwieku = []() { probka = 1; };
  WiFi.persistent(false); WiFi.mode(WIFI_STA); WiFi.setSleep(false); WiFi.setHostname("mesar-ekran");
  uiStart(a, cfg); strlcpy(pQr, pam.getString("qr", "").c_str(), sizeof pQr); strlcpy(pNaz, pam.getString("qrn", "").c_str(), sizeof pNaz);
  if (!cfg.ssid[0]) uiPierwsze(1); else if (!klucz[0]) uiPierwsze(2); else if (pQr[0]) uiPamiec(pQr, pNaz);
  xTaskCreatePinnedToCore(zadSiec, "siec", 12288, nullptr, 2, nullptr, 0); xTaskCreatePinnedToCore(zadMapa, "mapa", 8192, nullptr, 1, nullptr, 0); xTaskCreatePinnedToCore(zadDzwiek, "dzwiek", 4096, nullptr, 3, nullptr, 0);
  enableLoopWDT();
}
void loop() {
  static uint32_t t = 0; Odp o;
  while (xQueueReceive(doUi, &o, 0) == pdTRUE) {
    if (o.o == O_MAPA) { uiMapa(mapa[o.n]); mapaEk = o.n; mapaCzeka = false; }
    else if (o.o == O_STAN) { o.s->odebrano = lv_tick_get(); uiStan(*o.s); pamietajQr(*o.s); delete o.s; }
    else if (o.o == O_SIECI) { const char* n[12]; for (int i = 0; i < o.n; i++) n[i] = o.sieci[i]; uiWifiLista(n, o.sila, o.n); delete[] o.sieci; delete[] o.sila; }
    else if (o.o == O_WYNIK) uiWynik(o.ok, o.t); else if (o.o == O_KROK) uiPierwsze(o.n);
    else if (o.o == O_UST) { cfg.rssi = o.n; strlcpy(cfg.ip, o.t, sizeof cfg.ip); strlcpy(cfg.serwer, serwer, sizeof cfg.serwer); cfg.klucz = klucz[0]; uiUst(cfg); }
  }
  if (millis() - t > 200) { t = millis(); uiLoop(); }
  graj = uiDzwiek(); swiatlo(uiSwieci()); lv_timer_handler(); delay(4);
}
