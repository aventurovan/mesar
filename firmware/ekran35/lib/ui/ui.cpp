// MeSAR — mały ekran 3,5": układ z zaakceptowanych makiet „Wybrane” i M3 (mapa zamiast radaru, 24.12.2026). Poziomo 480 × 320.
#include "ui.h"
#include <lvgl.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include <initializer_list>
LV_FONT_DECLARE(f16) LV_FONT_DECLARE(f18) LV_FONT_DECLARE(f23) LV_FONT_DECLARE(f28) LV_FONT_DECLARE(f36) LV_FONT_DECLARE(f46) LV_FONT_DECLARE(f62)
extern "C" { extern const lv_image_dsc_t logo142, logo164; }

static const uint32_t TLO = 0x101215, POLE = 0x1D2126, LIN = 0x3A4048, BIEL = 0xFFFFFF, SZARY = 0xB9BEC5, ZOL = 0xFFD400, CZER = 0xB8141B, JCZER = 0xFF5A5F, ZIEL = 0x5FD08A, POM = 0xFFB74D;
static const int BRAK_MS = 20000, STARE_S = 45;

static UiAkcje A; static UiUst U; static Stan S; static bool byloDane = false;
static int pierwsze = 0;                          // krok pierwszego uruchomienia
enum { E_MAPA, E_ALARM, E_QR, E_OFF, E_BRAK, E_START, E_UST, E_N };
static lv_obj_t* ek[E_N]; static int teraz = -1; static bool wUst = false; static uint32_t podgladDo = 0;
static char przyjety[84] = "";                    // alarm przyjęty na tym ekranie — znika od razu, zanim serwer potwierdzi

static lv_color_t kol(uint32_t c) { return lv_color_hex(c); }
static lv_obj_t* pud(lv_obj_t* r, int x, int y, int w, int h, uint32_t bg, int rad = 0) {
  lv_obj_t* o = lv_obj_create(r); lv_obj_remove_style_all(o); lv_obj_set_pos(o, x, y); lv_obj_set_size(o, w, h);
  lv_obj_set_style_bg_color(o, kol(bg), 0); lv_obj_set_style_bg_opa(o, LV_OPA_COVER, 0); lv_obj_set_style_radius(o, rad, 0); lv_obj_remove_flag(o, LV_OBJ_FLAG_SCROLLABLE); lv_obj_add_flag(o, LV_OBJ_FLAG_EVENT_BUBBLE); return o;
}
static lv_obj_t* tx(lv_obj_t* r, int x, int y, const lv_font_t* f, uint32_t c, const char* t, int w = 0, lv_text_align_t al = LV_TEXT_ALIGN_LEFT) {
  lv_obj_t* o = lv_label_create(r); lv_obj_set_pos(o, x, y); lv_obj_set_style_text_font(o, f, 0); lv_obj_set_style_text_color(o, kol(c), 0); lv_obj_set_style_text_align(o, al, 0);
  if (w) { lv_obj_set_width(o, w); lv_label_set_long_mode(o, LV_LABEL_LONG_WRAP); } lv_label_set_text(o, t); return o;
}
static void ust(lv_obj_t* o, const char* t) { if (strcmp(lv_label_get_text(o), t)) lv_label_set_text(o, t); }   // bez zmiany tekstu nie rysuje od nowa
static void kolT(lv_obj_t* o, uint32_t c) { lv_obj_set_style_text_color(o, kol(c), 0); }
static void widac(lv_obj_t* o, bool w) { if (w) lv_obj_remove_flag(o, LV_OBJ_FLAG_HIDDEN); else lv_obj_add_flag(o, LV_OBJ_FLAG_HIDDEN); }
static lv_obj_t* logo(lv_obj_t* r, int x, int y, const lv_image_dsc_t* d, uint32_t c) {
  lv_obj_t* o = lv_image_create(r); lv_image_set_src(o, d); lv_obj_set_pos(o, x, y); lv_obj_set_style_image_recolor(o, kol(c), 0); lv_obj_set_style_image_recolor_opa(o, LV_OPA_COVER, 0); return o;
}
static lv_obj_t* guz(lv_obj_t* r, int x, int y, int w, int h, const char* t, const lv_font_t* f, uint32_t bg, uint32_t fg, lv_event_cb_t cb, void* d = nullptr) {
  lv_obj_t* b = lv_button_create(r); lv_obj_remove_style_all(b); lv_obj_set_pos(b, x, y); lv_obj_set_size(b, w, h); lv_obj_set_style_bg_color(b, kol(bg), 0); lv_obj_set_style_bg_opa(b, LV_OPA_COVER, 0);
  lv_obj_set_style_radius(b, 12, 0); lv_obj_set_style_bg_opa(b, LV_OPA_70, LV_STATE_PRESSED); lv_obj_t* l = tx(b, 0, 0, f, fg, t); lv_obj_center(l); if (cb) lv_obj_add_event_cb(b, cb, LV_EVENT_CLICKED, d); return b;
}
static lv_obj_t* guzT(lv_obj_t* b) { return lv_obj_get_child(b, 0); }
static void czasTekst(char* b, size_t n, long s, bool sek) { if (s < 0) s = 0; if (!sek) snprintf(b, n, "%ld:%02ld", s / 3600, s / 60 % 60); else if (s < 3600) snprintf(b, n, "%ld:%02ld", s / 60, s % 60); else snprintf(b, n, "%ld:%02ld h", s / 3600, s / 60 % 60); }
static void kmTekst(char* b, size_t n, float km) { if (km < 0.95f) snprintf(b, n, "%d m", (int)lroundf(km * 100) * 10); else { snprintf(b, n, km < 9.95f && fabsf(km - roundf(km)) > 0.04f ? "%.1f km" : "%.0f km", km); for (char* p = b; *p; p++) if (*p == '.') *p = ','; } }

/* ---------- stan na każdym ekranie: siła Wi-Fi (cztery słupki) i połączenie z bazą ---------- */
static lv_obj_t* znakTu(lv_obj_t* r, int x, int y) {   // kółko stanu: zielone z „ptaszkiem” albo pomarańczowe z „!”
  lv_obj_t* k = pud(r, x, y, 20, 20, ZIEL, LV_RADIUS_CIRCLE);
  static lv_point_precise_t p[] = { { 5, 10 }, { 9, 14 }, { 15, 6 } }; lv_obj_t* l = lv_line_create(k); lv_line_set_points(l, p, 3); lv_obj_set_style_line_width(l, 3, 0); lv_obj_set_style_line_color(l, kol(0), 0);
  lv_obj_t* w = tx(k, 0, 0, &f18, 0, "!"); lv_obj_center(w); return k;
}
static void znakS(lv_obj_t* k, bool ok) { lv_obj_set_style_bg_color(k, kol(ok ? ZIEL : POM), 0); widac(lv_obj_get_child(k, 0), ok); widac(lv_obj_get_child(k, 1), !ok); }
struct Pasek { lv_obj_t *sl[4], *wn, *bz, *bn; uint32_t fg; bool opis; };
static Pasek pasM, pasA, pasQ, pasB, pasO;
static int wifiMoc() { return !U.rssi ? 0 : U.rssi >= -60 ? 4 : U.rssi >= -70 ? 3 : U.rssi >= -80 ? 2 : 1; }
static bool bazaOk() { return byloDane && S.lacze && U.rssi && lv_tick_elaps(S.odebrano) < 7000; }
static void budujPasek(Pasek& p, lv_obj_t* r, int x, int y, uint32_t fg, int x2, int y2, bool opis = false) {
  p.fg = fg; p.opis = opis; for (int i = 0; i < 4; i++) p.sl[i] = pud(r, x + i * 5, y + 14 - i * 4, 4, 5 + i * 4, fg, 1);
  p.wn = tx(r, x + 28, y, &f16, fg, "Wi-Fi"); p.bz = znakTu(r, x2, y2); p.bn = tx(r, x2 + 28, y2, &f16, fg, "Baza");
}
static void rysujPasek(Pasek& p) {
  static const char* op[] = { "Wi-Fi: brak sieci", "Wi-Fi: bardzo słabe", "Wi-Fi: słabe", "Wi-Fi: dobre", "Wi-Fi: bardzo dobre" };
  int m = wifiMoc(); bool b = bazaOk(); for (int i = 0; i < 4; i++) { lv_obj_set_style_bg_color(p.sl[i], kol(p.fg), 0); lv_obj_set_style_bg_opa(p.sl[i], i < m ? LV_OPA_COVER : LV_OPA_30, 0); }
  ust(p.wn, p.opis ? op[m] : m ? "Wi-Fi" : "brak"); kolT(p.wn, p.fg); znakS(p.bz, b); if (!b && !p.fg) { lv_obj_set_style_bg_color(p.bz, kol(CZER), 0); } kolT(lv_obj_get_child(p.bz, 1), !b && !p.fg ? BIEL : 0);   /* na żółtym i pomarańczowym tle: czerwone */ ust(p.bn, p.opis ? (b ? "Baza: odpowiada" : "Baza: nie odpowiada") : "Baza"); kolT(p.bn, p.fg);
}

/* ---------- mapa akcji: obraz z serwera bazy i kolumna obok ---------- */
static lv_obj_t *raZeg, *raTrwa, *raZes, *raOs, *raBez, *raOst, *raLora, *raNet, *raGps, *raDemo, *raMapa, *raPusta;
static lv_image_dsc_t mapaD;
static lv_obj_t* krag(lv_obj_t* r, int cx, int cy, int pr, uint32_t bg, bool wyp, uint32_t ob, int gr) {
  lv_obj_t* o = pud(r, cx - pr, cy - pr, 2 * pr, 2 * pr, bg, LV_RADIUS_CIRCLE); if (!wyp) lv_obj_set_style_bg_opa(o, LV_OPA_TRANSP, 0);
  lv_obj_set_style_border_width(o, gr, 0); lv_obj_set_style_border_color(o, kol(ob), 0); return o;
}
static lv_obj_t* znak(lv_obj_t* r, int x, int y, const char* t) { tx(r, x + 28, y, &f16, BIEL, t); return znakTu(r, x, y); }
static void budujMape() {
  lv_obj_t* e = ek[E_MAPA]; const int X = MAPA_W + 7; pud(e, 0, 0, MAPA_W, MAPA_H, POLE);
  raPusta = tx(e, 25, 130, &f18, SZARY, "", MAPA_W - 50, LV_TEXT_ALIGN_CENTER); raMapa = lv_image_create(e); lv_obj_set_pos(raMapa, 0, 0); widac(raMapa, false);
  raDemo = tx(e, 0, 0, &f16, 0, "ĆWICZENIE"); lv_obj_set_style_bg_color(raDemo, kol(POM), 0); lv_obj_set_style_bg_opa(raDemo, LV_OPA_COVER, 0); lv_obj_set_style_pad_hor(raDemo, 8, 0); lv_obj_set_style_pad_ver(raDemo, 3, 0);
  logo(e, X, 10, &logo142, ZOL);
  raZeg = tx(e, X, 56, &f46, BIEL, ""); raTrwa = tx(e, X, 106, &f16, SZARY, "", 142); raZes = tx(e, X, 131, &f23, BIEL, ""); raOs = tx(e, X, 157, &f23, BIEL, ""); raBez = tx(e, X, 183, &f16, SZARY, "");
  raOst = tx(e, X, 183, &f16, POM, "", 142);
  budujPasek(pasM, e, X, 206, BIEL, X, 229);
  raLora = znak(e, X, 252, "Radio LoRa"); raNet = znak(e, X, 275, "Internet"); raGps = znak(e, X, 298, "GPS baza");
}
static void rysujMape() {
  char b[48]; bool stare = S.wiek < 0 || S.wiek + (long)(lv_tick_get() - S.odebrano) / 1000 > STARE_S;
  auto lm = [](int n) { int m = n % 10, d = n % 100; return m >= 2 && m <= 4 && (d < 12 || d > 14); };
  if (!S.akcja) { ust(raTrwa, "Brak akcji"); ust(raZes, ""); ust(raOs, ""); ust(raBez, ""); }
  else {
    snprintf(b, sizeof b, "%d %s", S.zesp, S.zesp == 1 ? "zespół" : lm(S.zesp) ? "zespoły" : "zespołów"); ust(raZes, b);
    snprintf(b, sizeof b, "%d %s", S.osob, S.osob == 1 ? "osoba" : lm(S.osob) ? "osoby" : "osób"); ust(raOs, b);
    if (S.bez) snprintf(b, sizeof b, "%d bez pozycji", S.bez); ust(raBez, S.bez && !(stare && S.al) ? b : "");
    if (S.trwa < 0) ust(raTrwa, ""); else { char t[16]; czasTekst(t, sizeof t, S.trwa + (long)(lv_tick_get() - S.odebrano) / 1000, false); snprintf(b, sizeof b, "Akcja trwa %s", t); ust(raTrwa, b); }
  }
  bool jest = S.mapa[0] && mapaD.data; widac(raMapa, jest); ust(raPusta, jest ? "" : S.mapa[0] ? "Wczytuję mapę…" : S.akcja ? "Czekam na mapę. Potrzebna jest pozycja bazy, sektor albo zespół." : "Mapa pojawi się po rozpoczęciu akcji.");
  znakS(raLora, S.lora); znakS(raNet, S.net); znakS(raGps, S.gps); ust(raOst, stare && S.al ? "Otwórz aplikację" : ""); widac(raDemo, S.demo); rysujPasek(pasM);
}
void uiMapa(const uint16_t* px) {
  if (mapaD.data) lv_image_cache_drop(&mapaD);
  mapaD.header.magic = LV_IMAGE_HEADER_MAGIC; mapaD.header.cf = LV_COLOR_FORMAT_RGB565; mapaD.header.w = MAPA_W; mapaD.header.h = MAPA_H; mapaD.header.stride = MAPA_W * 2; mapaD.data_size = MAPA_W * MAPA_H * 2; mapaD.data = (const uint8_t*)px;
  lv_image_set_src(raMapa, &mapaD); lv_obj_invalidate(raMapa); uiLoop();
}

/* ---------- alarm ---------- */
static lv_obj_t *alLogo, *alNap, *alCzas, *alZes, *alKm, *alSek, *alR, *alTar, *alN, *alGuz, *alInne; static uint32_t alFg = BIEL; static int alKat = -1;
static void rysStrz(lv_event_t* e) {
  if (alKat < 0) return;
  lv_layer_t* w = lv_event_get_layer(e); lv_area_t a; lv_obj_get_coords((lv_obj_t*)lv_event_get_target(e), &a); float cx = a.x1 + 84, cy = a.y1 + 84, k = alKat * 3.14159265f / 180, s = sinf(k), c = cosf(k);
  auto X = [&](float x, float y) { return cx + x * c - y * s; }; auto Y = [&](float x, float y) { return cy + x * s + y * c; };
  auto tr = [&](float x1, float y1, float x2, float y2, float x3, float y3) { lv_draw_triangle_dsc_t t; lv_draw_triangle_dsc_init(&t); t.bg_color = kol(alFg); t.bg_opa = LV_OPA_COVER;
    t.p[0].x = X(x1, y1); t.p[0].y = Y(x1, y1); t.p[1].x = X(x2, y2); t.p[1].y = Y(x2, y2); t.p[2].x = X(x3, y3); t.p[2].y = Y(x3, y3); lv_draw_triangle(w, &t); };
  lv_draw_line_dsc_t l; lv_draw_line_dsc_init(&l); l.color = kol(alFg); l.width = 23; l.p1.x = X(0, -10); l.p1.y = Y(0, -10); l.p2.x = X(0, 54); l.p2.y = Y(0, 54); lv_draw_line(w, &l);
  tr(0, -60, 28, -8, -28, -8);
}
static void naPrzyjalem(lv_event_t*) { strncpy(przyjety, S.alId, sizeof przyjety - 1); if (A.przyjalem) A.przyjalem(S.alId); uiLoop(); }
static void budujAlarm() {
  lv_obj_t* e = ek[E_ALARM]; alLogo = logo(e, 16, 8, &logo164, BIEL);
  alTar = krag(e, 98, 140, 84, 0x8E0D13, true, BIEL, 4); alN = tx(alTar, 60, 6, &f18, BIEL, "N", 40, LV_TEXT_ALIGN_CENTER); lv_obj_add_event_cb(alTar, rysStrz, LV_EVENT_DRAW_MAIN_END, nullptr);
  alNap = tx(e, 204, 10, &f62, BIEL, "SOS"); alCzas = tx(e, 356, 28, &f28, BIEL, "", 110, LV_TEXT_ALIGN_RIGHT);
  alZes = tx(e, 204, 84, &f36, BIEL, ""); alKm = tx(e, 204, 127, &f28, BIEL, ""); alSek = tx(e, 204, 164, &f18, BIEL, ""); alR = tx(e, 204, 188, &f18, BIEL, "");
  alInne = tx(e, 330, 188, &f18, BIEL, "", 136, LV_TEXT_ALIGN_RIGHT);
  budujPasek(pasA, e, 316, 209, BIEL, 394, 209);
  alGuz = guz(e, 14, 232, 452, 76, "Przyjąłem", &f28, BIEL, 0x9E0F15, naPrzyjalem);
}
static void rysujAlarm() {
  char b[64]; bool w = !strcmp(S.alK, "wsp"), f = !strcmp(S.alK, "fnd"); uint32_t bg = w ? 0xF59A1B : f ? 0x146C36 : CZER, ci = w ? 0xFFB74D : f ? 0x0E5228 : 0x8E0D13; alFg = w ? 0 : BIEL;
  lv_obj_set_style_bg_color(ek[E_ALARM], kol(bg), 0); lv_obj_set_style_bg_color(alTar, kol(ci), 0); lv_obj_set_style_border_color(alTar, kol(alFg), 0); lv_obj_set_style_image_recolor(alLogo, kol(alFg), 0);
  for (lv_obj_t* o : { alNap, alCzas, alZes, alKm, alSek, alR, alN, alInne }) kolT(o, alFg);
  lv_obj_set_style_text_font(alNap, w || f ? &f28 : &f62, 0); lv_obj_set_y(alNap, w || f ? 28 : 12); ust(alNap, w ? "Wsparcie" : f ? "Odnaleziony" : "SOS");
  long od = S.alOd + (long)(lv_tick_get() - S.odebrano) / 1000; czasTekst(b, sizeof b, od, true); ust(alCzas, b); lv_obj_set_style_text_font(alCzas, od >= 3600 || f ? &f23 : &f28, 0); lv_obj_set_y(alCzas, od >= 3600 || f ? 32 : 28);
  ust(alZes, S.alZes); lv_obj_set_style_text_font(alZes, strlen(S.alZes) > 11 ? &f28 : &f36, 0);
  if (S.alKm >= 0) { kmTekst(b, 32, S.alKm); strcat(b, " na "); strcat(b, S.alKi); } else strcpy(b, "Bez pozycji GPS"); ust(alKm, b); alKat = S.alKm >= 0 ? S.alAz : -1; ust(alN, S.alKm >= 0 ? "N" : "?"); lv_obj_set_style_text_font(alN, S.alKm >= 0 ? &f18 : &f36, 0); lv_obj_set_y(alN, S.alKm >= 0 ? 6 : 58); lv_obj_invalidate(alTar);
  b[0] = 0; if (S.alSek[0]) snprintf(b, sizeof b, "Sektor %s", S.alSek); if (S.alBat > 0) snprintf(b + strlen(b), sizeof b - strlen(b), "%s %d%%", b[0] ? ", bateria" : "Bateria", S.alBat); ust(alSek, b);
  b[0] = 0; if (S.alR[0]) snprintf(b, sizeof b, "Radio %s", S.alR); ust(alR, b); pasA.fg = alFg; rysujPasek(pasA); b[0] = 0; if (S.jeszcze > 0) snprintf(b, sizeof b, "+%d %s", S.jeszcze, S.jeszcze == 1 ? "alarm" : S.jeszcze < 5 ? "alarmy" : "alarmów"); ust(alInne, b);
  lv_obj_set_style_bg_color(alGuz, kol(w ? 0 : BIEL), 0); kolT(guzT(alGuz), w ? BIEL : f ? 0x0E5228 : 0x9E0F15);
}

/* ---------- kod QR przy wejściu ---------- */
static lv_obj_t *qrKod, *qrTlo, *qrTxt, *qrNaz; static char qrMa[128] = "";
static void krok(lv_obj_t* e, int y, const char* n, const char* t) { lv_obj_t* k = pud(e, 320, y, 30, 30, 0, LV_RADIUS_CIRCLE); lv_obj_center(tx(k, 0, 0, &f18, ZOL, n)); tx(e, 358, strlen(t) > 13 ? y - 7 : y + 4, &f18, 0, t, 120); }
static void budujQr() {
  lv_obj_t* e = ek[E_QR]; lv_obj_set_style_bg_color(e, kol(ZOL), 0); qrTlo = pud(e, 12, 12, 296, 296, BIEL, 12);
  qrKod = lv_qrcode_create(qrTlo); lv_qrcode_set_size(qrKod, 232); lv_qrcode_set_dark_color(qrKod, kol(0)); lv_qrcode_set_light_color(qrKod, kol(BIEL)); lv_obj_set_pos(qrKod, 32, 12);
  qrNaz = tx(qrTlo, 8, 250, &f18, 0, "", 280, LV_TEXT_ALIGN_CENTER); lv_label_set_long_mode(qrNaz, LV_LABEL_LONG_DOT);
  qrTxt = tx(qrTlo, 20, 0, &f23, 0, "", 256, LV_TEXT_ALIGN_CENTER); lv_obj_align(qrTxt, LV_ALIGN_CENTER, 0, 0);
  logo(e, 320, 14, &logo142, 0); lv_obj_t* n = tx(e, 320, 62, &f28, 0, "Dołącz\ndo akcji", 154); lv_obj_set_style_text_line_space(n, -4, 0);
  krok(e, 136, "1", "Zeskanuj kod"); krok(e, 185, "2", "Podaj imię i telefon"); krok(e, 236, "3", "Czekaj na zgodę"); budujPasek(pasQ, e, 322, 288, 0, 398, 288);
}
static void rysujQr() {
  rysujPasek(pasQ);
  bool jest = S.qr[0]; widac(qrKod, jest); widac(qrTxt, !jest); ust(qrTxt, S.akcja ? "Dowódca nie włączył jeszcze dołączania kodem QR." : "Teraz nie ma akcji.");
  widac(qrNaz, jest); if (jest) { bool dl = strlen(S.qrn) > 24; lv_obj_set_height(qrNaz, dl ? 44 : 30); lv_obj_set_y(qrNaz, dl ? 248 : 254); lv_obj_set_style_text_font(qrNaz, dl ? &f18 : &f23, 0); ust(qrNaz, S.qrn); }
  if (jest && strcmp(qrMa, S.qr)) { strcpy(qrMa, S.qr); lv_qrcode_update(qrKod, S.qr, strlen(S.qr)); }
}

/* ---------- brak łączności, wygaszony ---------- */
static lv_obj_t *brOst, *offN;
static char brCzas[8] = "";
static void budujBrak() {
  lv_obj_t* e = ek[E_BRAK]; logo(e, 24, 20, &logo164, BIEL); tx(e, 24, 92, &f36, POM, "Brak łączności z bazą"); tx(e, 24, 148, &f23, BIEL, "Alarmy nie dojdą na ten ekran.\nPatrz na laptop dowódcy.", 440); brOst = tx(e, 24, 212, &f18, SZARY, ""); budujPasek(pasB, e, 24, 246, BIEL, 256, 246, true);
  tx(e, 24, 280, &f16, SZARY, "Ustawienia: przytrzymaj ekran 2 sekundy");
}
static void budujOff() { offN = tx(ek[E_OFF], 0, 140, &f23, 0x8A9098, "", 480, LV_TEXT_ALIGN_CENTER); budujPasek(pasO, ek[E_OFF], 170, 286, 0x8A9098, 248, 286); lv_obj_set_style_bg_color(ek[E_OFF], kol(0), 0); }

/* ---------- pierwsze uruchomienie: Wi-Fi i kod; ustawienia ---------- */
static lv_obj_t *stTyt, *stLista, *stInfo, *stPole, *stKlaw, *stCyf, *stWroc, *stSzuk; static char stSsid[33] = ""; static bool czekam = false;
static lv_obj_t *usInfo, *usGl, *usJa;
static void zegarTekst(char* b, size_t n) { time_t t = time(nullptr); struct tm g; localtime_r(&t, &g); if (g.tm_year < 120) snprintf(b, n, "--:--"); else snprintf(b, n, "%02d:%02d", g.tm_hour, g.tm_min); }
static void pokaz(int i) { if (i == teraz) return; teraz = i; lv_screen_load(ek[i]); }
static void stInf(const char* t, uint32_t c = SZARY) { ust(stInfo, t); kolT(stInfo, c); }
static void krokLista() { stSsid[0] = 0; czekam = false; ust(stTyt, "Wybierz sieć Wi-Fi bazy"); widac(stLista, true); widac(stPole, false); widac(stKlaw, false); widac(stCyf, false); widac(stSzuk, true); widac(stWroc, U.klucz && U.ssid[0]); lv_obj_clean(stLista); stInf("Szukam sieci…"); if (A.szukajWifi) A.szukajWifi(); }
static void krokHaslo() { char b[60]; snprintf(b, sizeof b, "Hasło: %s", stSsid); ust(stTyt, b); widac(stLista, false); widac(stSzuk, false); widac(stWroc, true); widac(stPole, true); widac(stKlaw, true); lv_textarea_set_text(stPole, ""); lv_textarea_set_max_length(stPole, 63); lv_textarea_set_placeholder_text(stPole, "hasło Wi-Fi"); stInf(""); }
static void krokKod() { czekam = false; ust(stTyt, "Kod ekranu z panelu serwera"); widac(stLista, false); widac(stSzuk, false); widac(stKlaw, false); widac(stWroc, true); widac(stPole, true); widac(stCyf, true); lv_textarea_set_text(stPole, ""); lv_textarea_set_max_length(stPole, 8); lv_textarea_set_placeholder_text(stPole, "8 cyfr"); stInf("Panel serwera: Ekrany, „Dodaj mały ekran”"); }
static void naSiec(lv_event_t* e) { if (czekam) return; lv_obj_t* b = (lv_obj_t*)lv_event_get_target(e); strncpy(stSsid, lv_label_get_text(lv_obj_get_child(b, 0)), 32); stSsid[32] = 0; krokHaslo(); }
static void naWroc(lv_event_t*) { if (czekam) return; if (!lv_obj_has_flag(stKlaw, LV_OBJ_FLAG_HIDDEN) || (pierwsze && !lv_obj_has_flag(stCyf, LV_OBJ_FLAG_HIDDEN))) { pierwsze = pierwsze ? 1 : 0; krokLista(); } else { pierwsze = 0; wUst = false; uiLoop(); } }
static void naKlaw(lv_event_t* e) {
  lv_event_code_t c = lv_event_get_code(e); if (czekam) return;
  if (c == LV_EVENT_READY) { czekam = true; stInf("Łączę…"); if (A.polacz) A.polacz(stSsid, lv_textarea_get_text(stPole)); } else if (c == LV_EVENT_CANCEL) krokLista();
}
static void naCyf(lv_event_t* e) {
  if (czekam) return; lv_obj_t* m = (lv_obj_t*)lv_event_get_target(e); uint32_t i = lv_buttonmatrix_get_selected_button(m); const char* t = lv_buttonmatrix_get_button_text(m, i); if (!t) return;
  if (!strcmp(t, "Usuń")) lv_textarea_delete_char(stPole); else if (!strcmp(t, "OK")) { const char* k = lv_textarea_get_text(stPole); if (strlen(k) != 8) { stInf("Kod ma 8 cyfr", POM); return; } czekam = true; stInf("Sprawdzam kod…"); if (A.kod) A.kod(k); } else lv_textarea_add_text(stPole, t);
}
static void budujStart() {
  lv_obj_t* e = ek[E_START]; stTyt = tx(e, 14, 10, &f23, BIEL, ""); lv_obj_set_width(stTyt, 330); lv_label_set_long_mode(stTyt, LV_LABEL_LONG_DOT); lv_obj_set_height(stTyt, 30);
  stWroc = guz(e, 372, 6, 98, 40, "Wróć", &f18, POLE, BIEL, naWroc); stInfo = tx(e, 14, 104, &f16, SZARY, "", 456);
  stLista = pud(e, 10, 54, 460, 218, TLO); lv_obj_add_flag(stLista, LV_OBJ_FLAG_SCROLLABLE); lv_obj_set_flex_flow(stLista, LV_FLEX_FLOW_COLUMN); lv_obj_set_style_pad_row(stLista, 6, 0); lv_obj_set_scroll_dir(stLista, LV_DIR_VER);
  stSzuk = guz(e, 330, 276, 140, 40, "Szukaj znowu", &f18, POLE, BIEL, [](lv_event_t*) { if (!czekam) krokLista(); });
  stPole = lv_textarea_create(e); lv_obj_set_pos(stPole, 10, 52); lv_obj_set_size(stPole, 460, 46); lv_textarea_set_one_line(stPole, true); lv_obj_set_style_text_font(stPole, &f23, 0); lv_obj_set_style_bg_color(stPole, kol(POLE), 0); lv_obj_set_style_text_color(stPole, kol(BIEL), 0); lv_obj_set_style_border_color(stPole, kol(ZOL), 0); lv_obj_set_style_pad_ver(stPole, 7, 0);
  stKlaw = lv_keyboard_create(e); lv_obj_set_size(stKlaw, 480, 188); lv_obj_align(stKlaw, LV_ALIGN_BOTTOM_MID, 0, 0); lv_keyboard_set_textarea(stKlaw, stPole); lv_obj_set_style_text_font(stKlaw, &f18, 0); lv_obj_set_style_bg_color(stKlaw, kol(TLO), 0); lv_obj_set_style_pad_all(stKlaw, 3, 0); lv_obj_set_style_pad_gap(stKlaw, 4, 0);
  lv_obj_set_style_bg_color(stKlaw, kol(POLE), LV_PART_ITEMS); lv_obj_set_style_text_color(stKlaw, kol(BIEL), LV_PART_ITEMS); lv_obj_add_event_cb(stKlaw, naKlaw, LV_EVENT_READY, nullptr); lv_obj_add_event_cb(stKlaw, naKlaw, LV_EVENT_CANCEL, nullptr);
  static const char* c[] = { "1", "2", "3", "\n", "4", "5", "6", "\n", "7", "8", "9", "\n", "Usuń", "0", "OK", "" };
  stCyf = lv_buttonmatrix_create(e); lv_buttonmatrix_set_map(stCyf, c); lv_obj_set_size(stCyf, 480, 188); lv_obj_align(stCyf, LV_ALIGN_BOTTOM_MID, 0, 0); lv_obj_set_style_text_font(stCyf, &f23, 0); lv_obj_set_style_bg_color(stCyf, kol(TLO), 0); lv_obj_set_style_border_width(stCyf, 0, 0); lv_obj_set_style_pad_all(stCyf, 4, 0); lv_obj_set_style_pad_gap(stCyf, 6, 0);
  lv_obj_set_style_bg_color(stCyf, kol(POLE), LV_PART_ITEMS); lv_obj_set_style_text_color(stCyf, kol(BIEL), LV_PART_ITEMS); lv_obj_add_event_cb(stCyf, naCyf, LV_EVENT_VALUE_CHANGED, nullptr);
}
static void usZmien(lv_event_t* e) {
  int k = (int)(intptr_t)lv_event_get_user_data(e);
  if (k == 1 || k == 2) { U.glos += k == 1 ? -10 : 10; U.glos = U.glos < 0 ? 0 : U.glos > 100 ? 100 : U.glos; } else if (k == 3 || k == 4) { U.jasn += k == 3 ? -10 : 10; U.jasn = U.jasn < 10 ? 10 : U.jasn > 100 ? 100 : U.jasn; }
  else if (k == 5) U.obrot = !U.obrot;
  if (A.ust) A.ust(U); if ((k == 1 || k == 2) && A.probaDzwieku) A.probaDzwieku(); uiUst(U);
}
static void budujUst() {
  lv_obj_t* e = ek[E_UST]; tx(e, 16, 14, &f28, BIEL, "Ustawienia ekranu"); guz(e, 350, 10, 120, 44, "Zamknij", &f18, ZOL, 0, [](lv_event_t*) { wUst = false; uiLoop(); });
  usInfo = tx(e, 16, 62, &f16, SZARY, "", 448); auto w = [&](int y, const char* n, int k, lv_obj_t*& l) { tx(e, 16, y + 13, &f18, BIEL, n); guz(e, 140, y, 60, 48, "\xE2\x80\x93", &f28, POLE, BIEL, usZmien, (void*)(intptr_t)k); l = tx(e, 206, y + 11, &f23, BIEL, "", 78, LV_TEXT_ALIGN_CENTER); guz(e, 290, y, 60, 48, "+", &f28, POLE, BIEL, usZmien, (void*)(intptr_t)(k + 1)); };
  w(146, "Głośność", 1, usGl); w(202, "Jasność", 3, usJa);
  guz(e, 364, 146, 106, 48, "Obróć", &f18, POLE, BIEL, usZmien, (void*)5);
  guz(e, 16, 262, 218, 48, "Zmień Wi-Fi", &f18, POLE, BIEL, [](lv_event_t*) { pokaz(E_START); krokLista(); });
  guz(e, 246, 262, 224, 48, "Wpisz nowy kod", &f18, POLE, BIEL, [](lv_event_t*) { pokaz(E_START); krokKod(); });
}
void uiUst(const UiUst& u) {
  U = u; char b[200]; const char* s = u.rssi == 0 ? "brak" : u.rssi >= -60 ? "bardzo dobry" : u.rssi >= -70 ? "dobry" : u.rssi >= -80 ? "słaby" : "bardzo słaby";
  snprintf(b, sizeof b, "Ekran: %s\nWi-Fi: %s, sygnał %s\nSerwer bazy: %s · ten ekran: %s · wersja %s", S.nazwa[0] ? S.nazwa : "bez kodu", u.ssid[0] ? u.ssid : "nie wybrano", s, u.serwer[0] ? u.serwer : "nie znaleziono", u.ip[0] ? u.ip : "bez adresu", u.wersja); ust(usInfo, b);
  snprintf(b, sizeof b, "%d%%", u.glos); ust(usGl, b); snprintf(b, sizeof b, "%d%%", u.jasn); ust(usJa, b);
}
void uiWifiLista(const char* n[], const int* sila, int ile) {
  lv_obj_clean(stLista); stInf(ile ? "" : "Nie widzę żadnej sieci. Podejdź bliżej routera.", POM);
  for (int i = 0; i < ile; i++) {
    lv_obj_t* b = lv_button_create(stLista); lv_obj_remove_style_all(b); lv_obj_set_size(b, 448, 48); lv_obj_set_style_flex_grow(b, 0, 0); lv_obj_set_style_bg_color(b, kol(POLE), 0); lv_obj_set_style_bg_opa(b, LV_OPA_COVER, 0); lv_obj_set_style_radius(b, 10, 0); lv_obj_set_style_bg_color(b, kol(LIN), LV_STATE_PRESSED);
    lv_obj_t* l = tx(b, 14, 12, &f18, BIEL, n[i]); lv_obj_set_width(l, 290); lv_label_set_long_mode(l, LV_LABEL_LONG_DOT); lv_obj_set_height(l, 24);
    tx(b, 310, 13, &f16, SZARY, sila[i] >= -60 ? "bardzo dobry" : sila[i] >= -70 ? "dobry" : sila[i] >= -80 ? "słaby" : "bardzo słaby", 126, LV_TEXT_ALIGN_RIGHT); lv_obj_add_event_cb(b, naSiec, LV_EVENT_CLICKED, nullptr);
  }
}
void uiWynik(bool ok, const char* t) { czekam = false; stInf(t, ok ? ZIEL : POM); }
void uiPierwsze(int k) { pierwsze = k; if (k == 1) { pokaz(E_START); krokLista(); } else if (k == 2) { pokaz(E_START); krokKod(); } else { wUst = false; teraz = -1; uiLoop(); } }

/* ---------- co widać teraz ---------- */
static void naDlugo(lv_event_t*) { if (teraz == E_START || teraz == E_UST || teraz == E_ALARM) return; wUst = true; uiUst(U); pokaz(E_UST); lv_indev_t* i = lv_indev_active(); if (i) lv_indev_wait_release(i); }
static void naDotyk(lv_event_t*) { if (teraz == E_OFF) { podgladDo = lv_tick_get() + 4000; uiLoop(); } }
static bool jestAlarm() { return S.alarm && S.al && strcmp(S.alId, przyjety); }
static int wybierz() {
  bool brak = !byloDane || !S.lacze || lv_tick_elaps(S.odebrano) > (uint32_t)BRAK_MS;
  if (jestAlarm()) return E_ALARM;                  // ostatni znany alarm zostaje także po zerwaniu Wi-Fi
  if (!strcmp(S.widok, "qr") && byloDane) return E_QR;   // kod QR działa bez naszego Wi-Fi
  if (brak && !(byloDane && !strcmp(S.widok, "off") && !S.al)) return E_BRAK;
  return !strcmp(S.widok, "off") ? E_OFF : E_MAPA;
}
void uiLoop() {
  char b[80], z[8]; zegarTekst(z, sizeof z); ust(raZeg, z);
  if (pierwsze || (teraz == E_START && !jestAlarm())) return;   // zmiana Wi-Fi z ustawień: alarm i tak wchodzi na ekran
  if (wUst) { if (jestAlarm()) wUst = false; else { pokaz(E_UST); return; } }
  int i = wybierz(); if (i == E_BRAK) { if (byloDane) snprintf(b, sizeof b, "Ostatni kontakt: %s", brCzas); else snprintf(b, sizeof b, "Szukam serwera bazy…"); ust(brOst, b); rysujPasek(pasB); }
  if (i == E_MAPA) rysujMape();
  else if (i == E_ALARM) rysujAlarm(); else if (i == E_QR) rysujQr(); else if (i == E_OFF) { snprintf(b, sizeof b, "%s%s%s", podgladDo > lv_tick_get() ? S.nazwa : "", podgladDo > lv_tick_get() ? "\nEkran wygaszony" : "", ""); ust(offN, b); rysujPasek(pasO); }
  pokaz(i);
}
void uiPamiec(const char* qr, const char* nazwa) { strcpy(S.widok, "qr"); strncpy(S.qr, qr, sizeof S.qr - 1); strncpy(S.qrn, nazwa, sizeof S.qrn - 1); S.lacze = false; byloDane = true; uiLoop(); }
void uiStan(const Stan& s) { S = s; if (s.lacze) { byloDane = true; zegarTekst(brCzas, sizeof brCzas); } if (!s.alarm) przyjety[0] = 0; uiLoop(); }
int uiDzwiek() { return teraz == E_ALARM && S.dz ? (!strcmp(S.alK, "sos") ? 1 : !strcmp(S.alK, "wsp") ? 2 : 3) : 0; }
bool uiSwieci() { return teraz != E_OFF || podgladDo > lv_tick_get(); }
void uiStart(const UiAkcje& a, const UiUst& u) {
  A = a; U = u; lv_theme_t* th = lv_theme_default_init(lv_display_get_default(), kol(ZOL), kol(ZOL), true, &f18); lv_display_set_theme(lv_display_get_default(), th);
  for (int i = 0; i < E_N; i++) { ek[i] = lv_obj_create(nullptr); lv_obj_remove_style_all(ek[i]); lv_obj_set_style_bg_color(ek[i], kol(TLO), 0); lv_obj_set_style_bg_opa(ek[i], LV_OPA_COVER, 0); lv_obj_remove_flag(ek[i], LV_OBJ_FLAG_SCROLLABLE); lv_obj_add_event_cb(ek[i], naDlugo, LV_EVENT_LONG_PRESSED, nullptr); lv_obj_add_event_cb(ek[i], naDotyk, LV_EVENT_CLICKED, nullptr); }
  budujMape(); budujAlarm(); budujQr(); budujOff(); budujBrak(); budujStart(); budujUst(); uiUst(u); uiLoop();
}
