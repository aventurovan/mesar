#include "M1Screens.h"
#include "M1Fonts.h"
#include "M1Logo.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

namespace m1 {

// ---------- tekst ----------
// UTF-8 → kody czcionki: ASCII bez zmian, polskie znaki i symbole od 0x7F (kolejność jak EXTRA w tools/m1_assets.py)
static const uint16_t EXTRA[] = { 0x105, 0x107, 0x119, 0x142, 0x144, 0xF3, 0x15B, 0x17A, 0x17C, 0x104, 0x106, 0x118, 0x141, 0x143, 0xD3, 0x15A, 0x179, 0x17B,
                                  0xB7, 0x2212, 0xB0, 0xD7, 0x201E, 0x201D, 0x2026, 0x2013, 0x2014 };
static void u8(char* d, const char* s, int n) {
  int o = 0;
  while (*s && o < n - 1) {
    uint8_t c = (uint8_t) *s++; uint32_t cp = c;
    if (c >= 0xF0) { cp = c & 7; for (int i = 0; i < 3 && (*s & 0xC0) == 0x80; i++) cp = (cp << 6) | (*s++ & 63); }
    else if (c >= 0xE0) { cp = c & 15; for (int i = 0; i < 2 && (*s & 0xC0) == 0x80; i++) cp = (cp << 6) | (*s++ & 63); }
    else if (c >= 0xC0) { cp = c & 31; if ((*s & 0xC0) == 0x80) cp = (cp << 6) | (*s++ & 63); }
    else if (c >= 0x80) continue;
    if (cp >= 0x20 && cp < 0x7F) { d[o++] = (char) cp; continue; }
    char m = '?';
    for (unsigned i = 0; i < sizeof(EXTRA) / sizeof(EXTRA[0]); i++) if (EXTRA[i] == cp) { m = (char)(0x7F + i); break; }
    d[o++] = m;
  }
  d[o] = 0;
}
static int widthRaw(const GFXfont* f, const char* t) {
  int w = 0;
  for (; *t; t++) { uint8_t c = (uint8_t) *t; if (c < f->first || c > f->last) continue;
    w += f->glyph[c - f->first].xAdvance; }
  return w;
}
static int width(const GFXfont* f, const char* utf8) { char b[64]; u8(b, utf8, sizeof(b)); return widthRaw(f, b); }
// a: 0 = od lewej, 1 = do środka, 2 = do prawej; y = linia bazowa
static int text(Adafruit_GFX& g, int x, int y, const GFXfont* f, const char* utf8, int a = 0, uint16_t col = K, int size = 1) {
  char b[64]; u8(b, utf8, sizeof(b));
  int w = widthRaw(f, b) * size;
  if (a == 1) x -= w / 2; else if (a == 2) x -= w;
  g.setFont(f); g.setTextSize(size); g.setTextColor(col); g.setTextWrap(false); g.setCursor(x, y); g.print(b);
  return w;
}
// zawijanie po słowach: do max linii, zwraca liczbę linii
static int wrap(const GFXfont* f, const char* utf8, int maxw, char lines[][40], int max) {
  int n = 0; char cur[40] = ""; char word[40]; const char* p = utf8;
  while (*p && n < max) {
    int wl = 0; while (*p == ' ') p++;
    while (*p && *p != ' ' && wl < (int) sizeof(word) - 1) word[wl++] = *p++;
    word[wl] = 0; if (!wl) break;
    char t[80]; snprintf(t, sizeof(t), "%s%s%s", cur, cur[0] ? " " : "", word);
    if (width(f, t) <= maxw && strlen(t) < sizeof(cur)) strcpy(cur, t);
    else { if (cur[0]) { strcpy(lines[n++], cur); } strncpy(cur, word, sizeof(cur) - 1); cur[sizeof(cur) - 1] = 0; }
  }
  if (cur[0] && n < max) strcpy(lines[n++], cur);
  return n;
}

// ---------- elementy ----------
static void clear(Adafruit_GFX& g, uint16_t col = P) { g.fillRect(0, 0, 200, 200, col); }
static void hline(Adafruit_GFX& g, int y, int th = 2, uint16_t col = K) { g.fillRect(0, y, 200, th, col); }
static void hdrInv(Adafruit_GFX& g, const char* l, const char* r) {
  g.fillRect(0, 0, 200, 24, K); text(g, 7, 17, &M1_B13, l, 0, P); if (r && r[0]) text(g, 193, 17, &M1_B13, r, 2, P);
}
static void hdrLine(Adafruit_GFX& g, const char* l, const char* r) {
  text(g, 7, 17, &M1_B13, l); if (r && r[0]) text(g, 193, 17, &M1_B13, r, 2); hline(g, 23);
}
static void bars(Adafruit_GFX& g, int x, int base, int n) {
  for (int i = 0; i < 4; i++) { int h = 4 + i * 3; if (i < n) g.fillRect(x + i * 5, base - h, 3, h, K); else g.drawRect(x + i * 5, base - h, 3, h, K); }
}
static void snrText(char* d, int n, int snr_x4, bool unit) {
  int a = abs(snr_x4), tenths = (a * 10 + 2) / 4;
  snprintf(d, n, "%s%d,%d%s", snr_x4 < 0 ? "−" : "+", tenths / 10, tenths % 10, unit ? " dB" : "");
}
static void rid(char* d, int n, const Hdr& h) {
  if (!h.cfg) snprintf(d, n, "MeSAR"); else if (h.id == 0) snprintf(d, n, "DOW");
  else if (h.sector && h.sec && h.sec[0]) snprintf(d, n, "R%d·%s", h.id, h.sec); else if (h.sector) snprintf(d, n, "R%d·S%d", h.id, h.sector); else snprintf(d, n, "R%d", h.id);
}
// pasek górny ekranu głównego: R3·S2 | zasięg + SNR | satelita + liczba | bateria + %
static void hdrHome(Adafruit_GFX& g, const Hdr& h) {
  char b[24]; rid(b, sizeof(b), h);
  int x = 6 + text(g, 6, 17, &M1_B13, b) + 7;
  // prawa strona: procenty i bateria tuż przy nich
  snprintf(b, sizeof(b), "%d%%", h.batt);
  int bw = width(&M1_B11, b), bx = 197 - bw - 3 - 16;
  text(g, 197, 17, &M1_B11, b, 2);
  g.drawRect(bx, 8, 14, 10, K); g.drawRect(bx + 1, 9, 12, 8, K); g.fillRect(bx + 14, 11, 2, 4, K);
  int fill = (h.batt * 8 + 50) / 100; if (fill > 0) g.fillRect(bx + 3, 11, fill, 4, K);
  // zasięg
  bars(g, x, 20, h.bars); x += 20;
  char sat[8]; if (h.tel) snprintf(sat, sizeof(sat), "TEL"); else snprintf(sat, sizeof(sat), "%d", h.sats);
  int satw = 14 + 2 + width(&M1_B11, h.fix ? sat : "–");
  if (h.snr_ok) {
    snrText(b, sizeof(b), h.snr_x4, true);
    if (x + width(&M1_B11, b) + 6 + satw > bx - 4) snrText(b, sizeof(b), h.snr_x4, false);   // ciasno (R12·S10): bez „dB”
  } else snprintf(b, sizeof(b), "–");
  x += text(g, x, 17, &M1_B11, b) + 6;
  if (x + satw > bx - 3) x = bx - 3 - satw;
  g.drawBitmap(x, 5, M1_SAT, M1_SAT_W, M1_SAT_H, K);
  text(g, x + 16, 17, &M1_B11, h.fix ? sat : "–");
  hline(g, 23);
}
// pasek dolny: lewy napis z ▼ (dolny przycisk), prawy z ● (górny przycisk)
static void bar2(Adafruit_GFX& g, const char* l, const char* r, uint16_t col = K) {
  hline(g, 175, 2, col); g.fillRect(99, 175, 2, 25, col);
  if (l && l[0]) { int w = width(&M1_B13, l), x = 50 - (w + 12) / 2; text(g, x, 193, &M1_B13, l, 0, col); g.fillTriangle(x + w + 4, 185, x + w + 12, 185, x + w + 8, 192, col); }
  if (r && r[0]) { int w = width(&M1_B13, r), x = 150 - (w + 12) / 2; g.fillCircle(x + 4, 188, 4, col); text(g, x + 12, 193, &M1_B13, r, 0, col); }
}
// sym: 0 brak, 1 = ▼ z przodu, 2 = ● z przodu
static void bar1(Adafruit_GFX& g, const char* t, int sym = 0, uint16_t col = K) {
  hline(g, 175, 2, col);
  int w = width(&M1_B13, t), x = 100 - (w + (sym ? 12 : 0)) / 2;
  if (sym == 1) g.fillTriangle(x, 185, x + 8, 185, x + 4, 192, col);
  if (sym == 2) g.fillCircle(x + 4, 188, 4, col);
  text(g, x + (sym ? 12 : 0), 193, &M1_B13, t, 0, col);
}
// strzałka nawigacji (jak w logo), brg = kąt w stopniach zgodnie z zegarem (0 = w górę ekranu)
static void arrow(Adafruit_GFX& g, int cx, int cy, float s, int brg, uint16_t col = K) {
  static const float PX[4] = { 0, 24, 0, -24 }, PY[4] = { -32, 28, 12, 28 };
  float a = brg * 0.0174533f, c = cosf(a), n = sinf(a); int x[4], y[4];
  for (int i = 0; i < 4; i++) { x[i] = cx + (int) lroundf((PX[i] * c - PY[i] * n) * s); y[i] = cy + (int) lroundf((PX[i] * n + PY[i] * c) * s); }
  g.fillTriangle(x[0], y[0], x[1], y[1], x[2], y[2], col); g.fillTriangle(x[0], y[0], x[2], y[2], x[3], y[3], col);
}
// pierścień odliczania: gruba część = ile zostało, reszta kropkowana
static void ring(Adafruit_GFX& g, int cx, int cy, int r, float frac) {
  if (frac < 0) frac = 0; if (frac > 1) frac = 1;
  float lim = frac * 6.2832f;
  for (int y = -r - 4; y <= r + 4; y++) for (int x = -r - 4; x <= r + 4; x++) {
    float d = sqrtf((float)(x * x + y * y)); if (d < r - 3.5f || d > r + 3.5f) continue;
    float a = atan2f((float) x, (float) -y); if (a < 0) a += 6.2832f;   // od góry, zgodnie z zegarem
    if (a <= lim) g.drawPixel(cx + x, cy + y, K);
    else if (((x + y) & 1) == 0 && (y & 1) == 0) g.drawPixel(cx + x, cy + y, K);
  }
}
static void dist(char* d, int n, long m) {
  if (m < 1000) snprintf(d, n, "%ld m", m);
  else if (m < 100000) snprintf(d, n, "%ld,%ld km", m / 1000, (m % 1000) / 100);
  else snprintf(d, n, "%ld km", m / 1000);
}
const char* dir8(int brg) { static const char* D[8] = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" }; return D[(((brg % 360) + 360 + 22) % 360) / 45]; }
const char* dirName(int brg) {
  static const char* D[8] = { "północ", "północny wschód", "wschód", "południowy wschód", "południe", "południowy zachód", "zachód", "północny zachód" };
  return D[(((brg % 360) + 360 + 22) % 360) / 45];
}

// ---------- ekrany ----------
void start(Adafruit_GFX& g, bool cfg, uint8_t id, const char* fw) {
  clear(g);
  g.drawBitmap(0, 0, M1_LOGO_START, M1_LOGO_START_W, M1_LOGO_START_H, K);
  g.fillRect(0, 176, 200, 24, K);
  char b[40];
  if (!cfg) snprintf(b, sizeof(b), "MeSAR · fw %s", fw); else if (id == 0) snprintf(b, sizeof(b), "Dowódca · fw %s", fw); else snprintf(b, sizeof(b), "Ratownik %d · fw %s", id, fw);
  text(g, 100, 193, &M1_B13, b, 1, P);
}

void home(Adafruit_GFX& g, const Hdr& h, bool action, const char* status, long dist_m, int arr, const char* dir, int heard_min, const char* msg, bool phone, uint32_t pin, int net) {
  clear(g); hdrHome(g, h);
  char b[48];
  if (!h.cfg) text(g, 7, 42, &M1_B13, "Połącz z aplikacją MeSAR");
  else if (!action) text(g, 7, 42, &M1_B13, "Brak akcji · czekam");
  else { int w = text(g, 7, 42, &M1_R12, "AKCJA · status: "); text(g, 7 + w, 42, &M1_B13, status); }
  if (action) {
    g.drawCircle(58, 92, 30, K); g.drawCircle(58, 92, 29, K);
    if (dist_m < 0) text(g, 58, 100, &M1_B22, "?", 1);
    else if (arr >= 0) arrow(g, 58, 92, 0.55f, arr);          // w ruchu: góra ekranu = kierunek marszu
    else text(g, 58, 100, &M1_B22, dir ? dir : "?", 1);       // w miejscu: strona świata zamiast strzałki
    text(g, 98, 78, &M1_R12, "do bazy");
    if (dist_m >= 0) { dist(b, sizeof(b), dist_m); text(g, 98, 101, &M1_B22, b); } else text(g, 98, 100, &M1_B16, h.fix ? "–" : "brak GPS");
    if (net >= 0) { char r[12]; if (heard_min < 0) snprintf(r, sizeof(r), "brak"); else snprintf(r, sizeof(r), "%d min", heard_min); snprintf(b, sizeof(b), "R %s · tel. %s", r, net ? "ok" : "brak"); }   // 0.8.0: radio i internet telefonu
    else if (heard_min < 0) snprintf(b, sizeof(b), "baza: nie słyszana"); else snprintf(b, sizeof(b), "słyszana %d min", heard_min);
    text(g, 98, 119, &M1_R12, b);
  } else {
    if (phone) { text(g, 100, 84, &M1_B16, "Telefon połączony", 1); text(g, 100, 106, &M1_R12, "ustawienia robi aplikacja", 1); }
    else if (pin) { text(g, 100, 72, &M1_R12, "Bluetooth · PIN do parowania", 1); snprintf(b, sizeof(b), "%06lu", (unsigned long) pin); text(g, 100, 104, &M1_B29, b, 1); }
    else text(g, 100, 92, &M1_B16, "Bluetooth wyłączony", 1);
  }
  hline(g, 134, 1);
  char ln[2][40]; int n = wrap(&M1_B13, msg ? msg : "", 190, ln, 2);
  if (n == 1) text(g, 100, 158, &M1_B13, ln[0], 1);
  else if (n >= 2) { text(g, 100, 150, &M1_B13, ln[0], 1); text(g, 100, 166, &M1_B13, ln[1], 1); }
  bar2(g, "Menu", "3 s · SOS");
}

void picker(Adafruit_GFX& g, const char* title, int idx, int n, const char* prev, const char* cur, const char* next1, const char* next2, const char* l, const char* r) {
  clear(g); char b[16]; snprintf(b, sizeof(b), "%d / %d", idx + 1, n); hdrLine(g, title, b);
  if (prev) text(g, 100, 58, &M1_R12, prev, 1);
  g.fillRect(8, 68, 184, 46, K);
  const GFXfont* f = width(&M1_B29, cur) <= 176 ? &M1_B29 : width(&M1_B22, cur) <= 176 ? &M1_B22 : &M1_B16;
  text(g, 100, f == &M1_B29 ? 101 : f == &M1_B22 ? 99 : 97, f, cur, 1, P);
  if (next1) text(g, 100, 134, &M1_R12, next1, 1);
  if (next2) text(g, 100, 152, &M1_R12, next2, 1);
  bar2(g, l, r);
}

void confirm(Adafruit_GFX& g, const char* title, uint8_t id, int left_s, int total_s) {
  clear(g); char b[16]; snprintf(b, sizeof(b), "R%d", id); hdrInv(g, title, b);
  text(g, 100, 46, &M1_B16, "Wysłać?", 1);
  ring(g, 100, 100, 30, total_s > 0 ? (float) left_s / total_s : 0);
  snprintf(b, sizeof(b), "%d s", left_s); text(g, 100, 106, &M1_B16, b, 1);
  text(g, 100, 164, &M1_R12, "do dowódcy · z pozycją", 1);
  bar2(g, "Anuluj", "Wyślij");
}

void sos(Adafruit_GFX& g, bool acked, int sent, const char* hhmm, bool fix, int32_t lat_e6, int32_t lon_e6) {
  clear(g, K); char b[48];
  text(g, 100, 80, &M1_B29, "SOS", 1, P, 2);
  text(g, 100, 110, &M1_B13, acked ? "DOWÓDCA POTWIERDZIŁ" : "CZEKAM NA DOWÓDCĘ", 1, P);
  if (hhmm && hhmm[0]) snprintf(b, sizeof(b), "wysłano %d× · %s", sent, hhmm); else snprintf(b, sizeof(b), "wysłano %d×", sent);
  text(g, 100, 132, &M1_R12, b, 1, P);
  if (fix) {
    long la = labs(lat_e6) / 10, lo = labs(lon_e6) / 10;
    snprintf(b, sizeof(b), "%c%ld.%05ld %c%ld.%05ld", lat_e6 < 0 ? 'S' : 'N', la / 100000, la % 100000, lon_e6 < 0 ? 'W' : 'E', lo / 100000, lo % 100000);
    text(g, 100, 152, &M1_R12, b, 1, P);
  } else text(g, 100, 152, &M1_R12, "brak GPS — pozycja z bazy", 1, P);
  bar1(g, "trzymaj 2 s = odwołaj", 1, P);
}

void czuwak(Adafruit_GFX& g, uint8_t id, int left_s, int total_s) {
  clear(g); char b[16]; snprintf(b, sizeof(b), "R%d", id); hdrInv(g, "CZUWAK", b);
  text(g, 100, 62, &M1_B29, "CZY OK?", 1);
  ring(g, 100, 118, 30, total_s > 0 ? (float) left_s / total_s : 0);
  snprintf(b, sizeof(b), "%d s", left_s); text(g, 100, 124, &M1_B16, b, 1);
  bar1(g, "dowolny przycisk = jestem OK");
}

void nav(Adafruit_GFX& g, const char* title, const char* right, int arr, const char* dir, long dist_m, const char* sub, const char* l, const char* r) {
  clear(g); hdrInv(g, title, right);
  char b[24];
  if (dist_m >= 0) {
    if (arr >= 0) arrow(g, 100, 80, 0.95f, arr); else text(g, 100, 100, &M1_B29, dir ? dir : "?", 1, K, 2);
    dist(b, sizeof(b), dist_m); text(g, 100, 146, &M1_B29, b, 1);
  }
  else text(g, 100, 100, &M1_B22, "brak GPS", 1);
  if (sub) text(g, 100, 166, &M1_R12, sub, 1);
  bar2(g, l, r);
}

// wpis dziennika: kind 0 = wiadomość dowódcy (można potwierdzić), 1 = rozkaz, 2 = czat
void message(Adafruit_GFX& g, const char* hhmm, const char* txt, int idx, int n, bool acked, uint8_t kind) {
  clear(g); hdrInv(g, n <= 0 ? "DZIENNIK" : kind == 1 ? "ROZKAZ" : kind == 2 ? "CZAT" : kind == 3 ? "ZADANIE" : kind == 4 ? "WYSŁANO" : "DOWÓDCA", hhmm);
  char b[40];
  if (n <= 0) { text(g, 100, 96, &M1_B16, "Dziennik jest pusty", 1); bar2(g, "Wróć", ""); return; }
  char ln[4][40]; int k = wrap(&M1_B16, txt, 188, ln, 4);
  int y = 92 - (k - 1) * 11;
  for (int i = 0; i < k; i++) text(g, 100, y + i * 22, &M1_B16, ln[i], 1);
  snprintf(b, sizeof(b), "wpis %d z %d%s", idx + 1, n, acked ? " · przyjęta" : ""); text(g, 100, 164, &M1_R12, b, 1);
  bar2(g, idx + 1 < n ? "Starsze" : "Wróć", (kind != 0 && kind != 3) || acked ? "" : "Przyjąłem");
}

void battery(Adafruit_GFX& g, uint8_t id, uint8_t pct, bool reported) {
  clear(g); char b[16]; snprintf(b, sizeof(b), "R%d", id); hdrInv(g, "BATERIA", b);
  for (int i = 0; i < 4; i++) g.drawRect(62 + i, 42 + i, 70 - 2 * i, 38 - 2 * i, K);
  g.fillRect(132, 53, 7, 16, K); int w = pct * 58 / 100; if (w < 4) w = 4; g.fillRect(68, 48, w, 26, K);
  snprintf(b, sizeof(b), "%d%%", pct); text(g, 100, 124, &M1_B29, b, 1);
  text(g, 100, 146, &M1_R12, "słaba bateria — naładuj radio", 1);
  text(g, 100, 164, &M1_R12, reported ? "dowódca powiadomiony" : "dowódca nie dostał informacji", 1);
  bar1(g, "Rozumiem", 2);
}

void settings(Adafruit_GFX& g, int sel, int n, const char* const* names, const char* const* values, const char* r) {
  clear(g); char b[16]; snprintf(b, sizeof(b), "%d / %d", sel + 1, n); hdrLine(g, "USTAWIENIA", b);
  int top = sel > 5 ? sel - 5 : 0;
  for (int i = 0; i < 6 && top + i < n; i++) {
    int k = top + i, y = 26 + i * 24; bool s = k == sel;
    if (s) g.fillRect(0, y, 200, 24, K); else g.drawFastHLine(0, y + 24, 200, K);
    text(g, 7, y + 17, s ? &M1_B13 : &M1_R12, names[k], 0, s ? P : K);
    if (values[k]) text(g, 193, y + 17, &M1_B13, values[k], 2, s ? P : K);
  }
  bar2(g, "Dalej", r);
}

void discovery(Adafruit_GFX& g, const Rpt* it, int n, const char* last, bool searching) {
  clear(g); char b[40]; snprintf(b, sizeof(b), "%d rpt", n); hdrLine(g, "DISCOVERY", b);
  for (int i = 0; i < n && i < 3; i++) {
    int y = 30 + i * 32;
    bars(g, 7, y + 22, it[i].bars); text(g, 32, y + 20, &M1_B13, it[i].name);
    snrText(b, sizeof(b), it[i].snr_x4, true); text(g, 193, y + 20, &M1_R12, b, 2);
    g.drawFastHLine(0, y + 30, 200, K);
  }
  if (n == 0) text(g, 100, 80, &M1_B16, searching ? "Szukam…" : "Brak przekaźników", 1);
  if (searching) snprintf(b, sizeof(b), "szukam przekaźników…"); else if (last && last[0]) snprintf(b, sizeof(b), "ostatnie szukanie: %s", last); else snprintf(b, sizeof(b), "jeszcze nie szukano");
  text(g, 100, 148, &M1_R12, b, 1);
  text(g, 100, 166, &M1_R12, "auto co 5 min bez dowódcy", 1);
  bar2(g, "Wróć", "Szukaj");
}

void off(Adafruit_GFX& g) {
  clear(g);
  g.drawBitmap(0, 0, M1_LOGO_OFF, M1_LOGO_OFF_W, M1_LOGO_OFF_H, K);
  hline(g, 154);
  text(g, 100, 172, &M1_R12, "Znalazłeś? " M1_OWNER_NAME, 1);
  text(g, 100, 192, &M1_B16, M1_OWNER_TEL, 1);
}

/* ---- makieta 5.12.2026 (nie podpięta w UITask, czeka na akceptację) ----
 * Ekran główny bez kółka ze strzałką: numer i nazwa akcji, status i sektor, odległość i strona świata do wozu, łączność. */
void home2(Adafruit_GFX& g, const Hdr& h, bool action, uint16_t act_no, const char* act_name, const char* status, long dist_m, const char* dir,
           int heard_min, int net, const char* msg, bool phone, uint32_t pin) {
  clear(g); hdrHome(g, h);
  char b[48];
  if (!h.cfg) { text(g, 100, 70, &M1_B16, "Połącz z aplikacją", 1); text(g, 100, 92, &M1_R12, "MeSAR przez Bluetooth", 1); }
  else if (!action) {
    text(g, 100, 58, &M1_B16, "Brak akcji", 1); text(g, 100, 78, &M1_R12, "czekam na dowódcę", 1);
    if (phone) text(g, 100, 108, &M1_B13, "Telefon połączony", 1);
    else if (pin) { snprintf(b, sizeof(b), "PIN Bluetooth %06lu", (unsigned long) pin); text(g, 100, 108, &M1_B13, b, 1); }
  } else {
    snprintf(b, sizeof(b), "AKCJA %u", act_no); int aw = text(g, 7, 46, &M1_B16, b);
    if (h.sf9) { g.fillRect(7 + aw + 6, 32, 34, 18, K); text(g, 7 + aw + 23, 46, &M1_B13, "SF9", 1, P); }   // 0.10.0: tryb awaryjny
    text(g, 193, 46, &M1_B13, status, 2);
    char ln[2][40]; int n = wrap(&M1_B13, act_name && act_name[0] ? act_name : "(nazwa z telefonu)", 186, ln, 1);
    if (n) text(g, 7, 66, act_name && act_name[0] ? &M1_B13 : &M1_R12, ln[0]);
    g.drawFastHLine(0, 75, 200, K);
    text(g, 7, 92, &M1_R12, "do bazy");
    if (dist_m >= 0) { dist(b, sizeof(b), dist_m); int w = text(g, 7, 117, &M1_B22, b); if (dir) text(g, 7 + w + 8, 117, &M1_B16, dir); }
    else text(g, 7, 115, &M1_B16, h.fix ? "–" : "brak GPS");
    char r[12]; if (heard_min < 0) snprintf(r, sizeof(r), "brak"); else snprintf(r, sizeof(r), "%d min", heard_min);
    if (net >= 0) snprintf(b, sizeof(b), "radio %s · tel. %s", r, net ? "ok" : "brak"); else snprintf(b, sizeof(b), "baza słyszana: %s", r);
    text(g, 193, 92, &M1_R12, b, 2);
  }
  hline(g, 134, 1);
  char ln[2][40]; int n = wrap(&M1_B13, msg ? msg : "", 190, ln, 2);
  if (n == 1) text(g, 100, 158, &M1_B13, ln[0], 1);
  else if (n >= 2) { text(g, 100, 150, &M1_B13, ln[0], 1); text(g, 100, 166, &M1_B13, ln[1], 1); }
  bar2(g, "Menu", "Sektor·SOS");
}
/* makieta 5.12.2026: ekran „Twój sektor” (▼ dwa razy na ekranie głównym). Strzałka do sektora: w ruchu względem kierunku
 * marszu z GPS (góra ekranu = kierunek marszu), w miejscu strona świata. W sektorze: odległość do najbliższej granicy. */
void sector2(Adafruit_GFX& g, const Hdr& h, uint8_t no, const char* team, bool inside, long dist_m, int arr, const char* dir, const char* task, bool task_acked) {
  clear(g); hdrHome(g, h);
  char b[40];
  if (!no) { text(g, 100, 80, &M1_B16, "Brak sektora", 1); text(g, 100, 102, &M1_R12, "przydzieli dowódca", 1); bar2(g, "Wróć", "3 s · SOS"); return; }
  if (h.secl && h.secl[0]) snprintf(b, sizeof(b), "SEKTOR %s", h.secl); else snprintf(b, sizeof(b), "SEKTOR S-%02u", no); text(g, 7, 46, &M1_B16, b);
  if (team && team[0]) text(g, 193, 46, &M1_B13, team, 2);
  if (inside) { g.fillRect(0, 54, 200, 22, K); text(g, 100, 70, &M1_B13, "JESTEŚ W SEKTORZE", 1, P); }
  else { g.drawRect(0, 54, 200, 22, K); g.drawRect(1, 55, 198, 20, K); text(g, 100, 70, &M1_B13, "POZA SEKTOREM — idź", 1); }
  g.drawCircle(52, 114, 32, K); g.drawCircle(52, 114, 31, K);
  if (dist_m < 0) text(g, 52, 122, &M1_B22, "?", 1);
  else if (arr >= 0) arrow(g, 52, 114, 0.6f, arr);
  else text(g, 52, 122, &M1_B22, dir ? dir : "?", 1);
  text(g, 96, 98, &M1_R12, inside ? "do granicy" : "do sektora");
  if (dist_m >= 0) { dist(b, sizeof(b), dist_m); text(g, 96, 124, &M1_B22, b); } else text(g, 96, 122, &M1_B16, h.fix ? "–" : "brak GPS");
  if (dir && dist_m >= 0) { snprintf(b, sizeof(b), "kierunek %s", dir); text(g, 96, 142, &M1_R12, b); }
  if (task && task[0]) { char tb[48]; snprintf(tb, sizeof(tb), "%s%s", task, task_acked ? " · OK" : ""); g.drawFastHLine(0, 151, 200, K); text(g, 100, 168, &M1_B13, tb, 1); }   // 0.11.0: zadanie
  else text(g, 100, 166, &M1_R12, arr >= 0 ? "strzałka: względem marszu" : "stoisz: strona świata", 1);
  bar2(g, "Wróć", task && task[0] && !task_acked ? "Przyjąłem" : "3 s · SOS");
}
/* ekran zamiast „Loading…” przy włączaniu: logo MeSAR i wersja firmware */
void boot(Adafruit_GFX& g, const char* fw) {
  clear(g);
  g.drawBitmap(0, 0, M1_LOGO_START, M1_LOGO_START_W, M1_LOGO_START_H, K);
  g.fillRect(0, 176, 200, 24, K);
  char b[40]; snprintf(b, sizeof(b), "MeSAR · fw %s · start…", fw);
  text(g, 100, 193, &M1_B13, b, 1, P);
}
}  // namespace m1
