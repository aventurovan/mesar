#include "WioScreens.h"
#include "WioLogo.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

namespace wio {

static void hdrInv(MapperGfx& g, const char* l, const char* r) {
  g.color(true); g.rect(0, 0, 128, 10); g.color(false);
  g.text(2, 1, l); if (r && r[0]) g.textRight(125, 1, r);
  g.color(true);
}
static void hint(MapperGfx& g, const char* v) { g.hline(0, 54, 128); g.textCenter(64, 56, v); }
static void bars(MapperGfx& g, int x, int base, int n) {
  for (int i = 0; i < 4; i++) { int h = 2 + i * 2; if (i < n) g.rect(x + i * 3, base - h, 2, h); else g.rect(x + i * 3, base - 1, 2, 1); }
}
static void snrText(char* d, int n, int snr_x4, bool unit) {
  int a = abs(snr_x4), tenths = (a * 10 + 2) / 4;
  snprintf(d, n, "%s%d,%d%s", snr_x4 < 0 ? "-" : "+", tenths / 10, tenths % 10, unit ? " dB" : "");
}
static void dist(char* d, int n, long m) {
  if (m < 1000) snprintf(d, n, "%ld m", m);
  else if (m < 100000) snprintf(d, n, "%ld,%ld km", m / 1000, (m % 1000) / 100);
  else snprintf(d, n, "%ld km", m / 1000);
}
const char* dir8(int brg) { static const char* D[8] = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" }; return D[(((brg % 360) + 360 + 22) % 360) / 45]; }
const char* dirName(int brg) {
  static const char* D[8] = { "północ", "płn. wschód", "wschód", "płd. wschód", "południe", "płd. zachód", "zachód", "płn. zachód" };
  return D[(((brg % 360) + 360 + 22) % 360) / 45];
}
// wypełniony trójkąt liniami poziomymi (sterownik daje tylko fillRect)
static void tri(MapperGfx& g, int x0, int y0, int x1, int y1, int x2, int y2) {
  if (y0 > y1) { int t = y0; y0 = y1; y1 = t; t = x0; x0 = x1; x1 = t; }
  if (y1 > y2) { int t = y1; y1 = y2; y2 = t; t = x1; x1 = x2; x2 = t; }
  if (y0 > y1) { int t = y0; y0 = y1; y1 = t; t = x0; x0 = x1; x1 = t; }
  if (y2 == y0) { int a = x0 < x1 ? x0 : x1, b = x0 > x1 ? x0 : x1; if (x2 < a) a = x2; if (x2 > b) b = x2; g.rect(a, y0, b - a + 1, 1); return; }
  for (int y = y0; y <= y2; y++) {
    float xa = x0 + (float)(x2 - x0) * (y - y0) / (float)(y2 - y0);
    float xb = y < y1 ? (y1 == y0 ? (float) x1 : x0 + (float)(x1 - x0) * (y - y0) / (float)(y1 - y0))
                      : (y2 == y1 ? (float) x1 : x1 + (float)(x2 - x1) * (y - y1) / (float)(y2 - y1));
    int a = (int) lroundf(xa < xb ? xa : xb), b = (int) lroundf(xa < xb ? xb : xa);
    g.rect(a, y, b - a + 1, 1);
  }
}
// strzałka nawigacji jak w logo; deg = kąt zgodnie z zegarem, 0 = w górę ekranu; s = połowa wysokości w pikselach / 32
static void arrow(MapperGfx& g, int cx, int cy, float s, int deg) {
  static const float PX[4] = { 0, 24, 0, -24 }, PY[4] = { -32, 28, 12, 28 };
  float a = deg * 0.0174533f, c = cosf(a), n = sinf(a); int x[4], y[4];
  for (int i = 0; i < 4; i++) { x[i] = cx + (int) lroundf((PX[i] * c - PY[i] * n) * s); y[i] = cy + (int) lroundf((PX[i] * n + PY[i] * c) * s); }
  tri(g, x[0], y[0], x[1], y[1], x[2], y[2]); tri(g, x[0], y[0], x[2], y[2], x[3], y[3]);
}
static void circle(MapperGfx& g, int cx, int cy, int r) {
  int x = r, y = 0, err = 1 - r;
  while (x >= y) {
    const int px[8] = { cx + x, cx - x, cx + x, cx - x, cx + y, cx - y, cx + y, cx - y };
    const int py[8] = { cy + y, cy + y, cy - y, cy - y, cy + x, cy + x, cy - x, cy - x };
    for (int i = 0; i < 8; i++) g.rect(px[i], py[i], 1, 1);
    y++; if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
  }
}
// zawijanie po słowach do linii po maxc znaków (UTF-8 liczony po znakach)
static int ulen(const char* s) { int n = 0; for (; *s; s++) if ((*s & 0xC0) != 0x80) n++; return n; }
static int wrap(const char* txt, int maxc, char lines[][48], int max) {
  int n = 0; char cur[48] = ""; char word[48]; const char* p = txt;
  while (*p && n < max) {
    int wl = 0; while (*p == ' ') p++;
    while (*p && *p != ' ' && wl < (int) sizeof(word) - 1) word[wl++] = *p++;
    word[wl] = 0; if (!wl) break;
    if (ulen(cur) + (cur[0] ? 1 : 0) + ulen(word) <= maxc && strlen(cur) + strlen(word) + 2 < sizeof(cur)) { if (cur[0]) strcat(cur, " "); strcat(cur, word); }
    else { if (cur[0]) strcpy(lines[n++], cur); strncpy(cur, word, sizeof(cur) - 1); cur[sizeof(cur) - 1] = 0; }
  }
  if (cur[0] && n < max) strcpy(lines[n++], cur);
  return n;
}

void start(MapperGfx& g, bool cfg, uint8_t id, const char* fw) {
  g.color(true);
  g.drv()->drawXbm(0, 0, WIO_LOGO, WIO_LOGO_W, WIO_LOGO_H);
  g.rect(0, 53, 128, 11); g.color(false);
  char b[40];
  if (!cfg) snprintf(b, sizeof(b), "MeSAR · fw %s", fw); else if (id == 0) snprintf(b, sizeof(b), "Dowódca · fw %s", fw); else snprintf(b, sizeof(b), "Ratownik %d · fw %s", id, fw);
  g.textCenter(64, 55, b); g.color(true);
}

void home(MapperGfx& g, const Hdr& h, bool action, const char* status, long dist_m, int arr, const char* dir, int heard_min, const char* msg, bool phone, uint32_t pin, int net) {
  char b[48]; g.color(true);
  // pasek: R3·S2 | kreski + SNR | GPS + satelity | bateria %
  if (!h.cfg) snprintf(b, sizeof(b), "MeSAR"); else if (h.id == 0) snprintf(b, sizeof(b), "DOW");
  else if (h.sector && h.sec && h.sec[0]) snprintf(b, sizeof(b), "R%d·%s", h.id, h.sec); else if (h.sector) snprintf(b, sizeof(b), "R%d·S%d", h.id, h.sector); else snprintf(b, sizeof(b), "R%d", h.id);
  int x = g.text(0, 1, b) + 3;
  bars(g, x, 9, h.bars); x += 13;
  char pc[8], st[8]; snprintf(pc, sizeof(pc), "%d%%", h.batt); if (h.tel) snprintf(st, sizeof(st), "TEL"); else snprintf(st, sizeof(st), "%d", h.sats);
  int bw = g.textRight(127, 1, pc), satw = 9 + g.textWidth(h.fix ? st : "-");
  if (h.snr_ok) { snrText(b, sizeof(b), h.snr_x4, false); if (x + g.textWidth(b) + 4 + satw > 127 - bw - 3) snprintf(b, sizeof(b), "%s%d", h.snr_x4 < 0 ? "-" : "+", (abs(h.snr_x4) + 2) / 4); }   // ciasno: bez części dziesiętnej
  else snprintf(b, sizeof(b), "-");
  x += g.text(x, 1, b) + 4;
  if (x + satw > 127 - bw - 3) x = 127 - bw - 3 - satw;
  g.iconGps(x, 1, h.fix); g.text(x + 9, 1, h.fix ? st : "-");
  g.hline(0, 10, 128);
  if (action) {
    if (dist_m < 0) g.textCenter(17, 20, "?", 2);
    else if (arr >= 0) { circle(g, 17, 27, 14); arrow(g, 17, 27, 0.28f, arr); }
    else g.textCenter(17, 20, dir ? dir : "?", 2);
    snprintf(b, sizeof(b), "%s · baza", status); g.text(36, 12, b);
    if (dist_m >= 0) { dist(b, sizeof(b), dist_m); g.text(36, 21, b, 2); } else g.text(36, 25, h.fix ? "-" : "brak GPS");
    if (net >= 0) { char r[12]; if (heard_min < 0) snprintf(r, sizeof(r), "brak"); else snprintf(r, sizeof(r), "%dm", heard_min); snprintf(b, sizeof(b), "R %s · tel %s", r, net ? "ok" : "brak"); }   // 0.8.0
    else if (heard_min < 0) snprintf(b, sizeof(b), "nie słyszana"); else snprintf(b, sizeof(b), "słyszana %d min", heard_min);
    g.text(36, 37, b);
  } else {
    g.textCenter(64, 12, !h.cfg ? "Połącz z aplikacją" : "Brak akcji · czekam");
    if (phone) g.textCenter(64, 26, "Telefon połączony");
    else if (pin) { g.textCenter(64, 21, "Bluetooth PIN"); snprintf(b, sizeof(b), "%06lu", (unsigned long) pin); g.textCenter(64, 30, b, 2); }
    else g.textCenter(64, 26, "Bluetooth wyłączony");
  }
  if (msg && msg[0]) { char f[64]; MapperGfx::fit(f, sizeof(f), msg, 126); g.textCenter(64, 46, f); }
  hint(g, "OK menu · OK 3s = SOS");
}

void picker(MapperGfx& g, const char* title, int idx, int n, const char* prev, const char* cur, const char* next, const char* hn) {
  char b[16]; snprintf(b, sizeof(b), "%d/%d", idx + 1, n); hdrInv(g, title, b);
  if (prev) g.textCenter(64, 13, prev);
  g.rect(3, 23, 122, 19); g.color(false);
  if (g.textWidth(cur, 2) <= 118) g.textCenter(64, 25, cur, 2); else g.textCenter(64, 29, cur);
  g.color(true);
  if (next) g.textCenter(64, 44, next);
  hint(g, hn);
}

void confirm(MapperGfx& g, const char* title, uint8_t id, int left_s, int total_s) {
  char b[32]; snprintf(b, sizeof(b), "R%d", id); hdrInv(g, title, b);
  g.textCenter(64, 14, "Wysłać?", 2);
  g.progress(14, 33, 100, 7, total_s > 0 ? left_s * 100 / total_s : 0);
  snprintf(b, sizeof(b), "do dowódcy · %d s", left_s); g.textCenter(64, 43, b);
  hint(g, "OK wyślij · < anuluj");
}

void sos(MapperGfx& g, bool acked, int sent, const char* hhmm, bool fix, int32_t lat_e6, int32_t lon_e6) {
  char b[48]; g.color(true); g.rect(0, 0, 128, 64); g.color(false);
  g.textCenter(64, 2, "SOS", 3);
  g.textCenter(64, 28, acked ? "DOWÓDCA POTWIERDZIŁ" : "CZEKAM NA DOWÓDCĘ");
  if (hhmm && hhmm[0]) snprintf(b, sizeof(b), "wysłano %dx · %s", sent, hhmm); else snprintf(b, sizeof(b), "wysłano %dx", sent);
  g.textCenter(64, 37, b);
  if (fix) {
    long la = labs(lat_e6) / 10, lo = labs(lon_e6) / 10;
    snprintf(b, sizeof(b), "%c%ld.%05ld %c%ld.%05ld", lat_e6 < 0 ? 'S' : 'N', la / 100000, la % 100000, lon_e6 < 0 ? 'W' : 'E', lo / 100000, lo % 100000);
    g.textCenter(64, 46, b);
  } else g.textCenter(64, 46, "brak GPS");
  g.textCenter(64, 56, "lewo 2 s = odwołaj");
  g.color(true);
}

void czuwak(MapperGfx& g, uint8_t id, int left_s, int total_s) {
  char b[32]; snprintf(b, sizeof(b), "R%d", id); hdrInv(g, "CZUWAK", b);
  g.textCenter(64, 14, "CZY OK?", 2);
  g.progress(14, 33, 100, 7, total_s > 0 ? left_s * 100 / total_s : 0);
  snprintf(b, sizeof(b), "SOS za %d s", left_s); g.textCenter(64, 43, b);
  hint(g, "przycisk = jestem OK");
}

void nav(MapperGfx& g, const char* title, const char* right, int arr, const char* dir, long dist_m, const char* sub, const char* hn) {
  char b[24]; hdrInv(g, title, right);
  if (dist_m >= 0) {
    if (arr >= 0) arrow(g, 20, 27, 0.42f, arr); else g.textCenter(20, 19, dir ? dir : "?", 2);
    dist(b, sizeof(b), dist_m); g.text(42, 19, b, 2);
  } else g.textCenter(64, 19, "brak GPS", 2);
  if (sub) { char f[64]; MapperGfx::fit(f, sizeof(f), sub, 126); g.textCenter(64, 44, f); }
  hint(g, hn);
}

void message(MapperGfx& g, const char* hhmm, const char* txt, int idx, int n, bool acked, uint8_t kind) {
  hdrInv(g, kind == 3 ? "ZADANIE" : kind == 4 ? "WYSŁANO" : kind == 1 ? "ROZKAZ" : kind == 2 ? "CZAT" : "DOWÓDCA", hhmm);
  if (n <= 0) { g.textCenter(64, 26, "Brak wiadomości"); hint(g, "< wróć"); return; }
  char ln[3][48]; int k = wrap(txt, 21, ln, 3);
  for (int i = 0; i < k; i++) g.textCenter(64, 13 + i * 10, ln[i]);
  char b[40]; snprintf(b, sizeof(b), "%d z %d%s", idx + 1, n, acked ? " · przyjęta" : ""); g.textCenter(64, 44, b);
  hint(g, acked || (kind != 0 && kind != 3) ? "dół dalej · < wróć" : "OK przyjąłem · < wróć");   // 0.12.0: czat i wiadomości z telefonu bez „przyjąłem”
}

void battery(MapperGfx& g, uint8_t id, uint8_t pct, bool reported) {
  char b[24]; snprintf(b, sizeof(b), "R%d", id); hdrInv(g, "BATERIA", b);
  snprintf(b, sizeof(b), "%d%%", pct); g.textCenter(64, 14, b, 2);
  g.textCenter(64, 34, "słaba bateria");
  g.textCenter(64, 44, reported ? "dowódca powiadomiony" : "dowódca nie wie");
  hint(g, "OK rozumiem");
}

void settings(MapperGfx& g, int sel, int n, const char* const* names, const char* const* values, const char* hn) {
  char b[16]; snprintf(b, sizeof(b), "%d/%d", sel + 1, n); hdrInv(g, "USTAWIENIA", b);
  int top = sel > 3 ? sel - 3 : 0;
  for (int i = 0; i < 4 && top + i < n; i++) {
    int k = top + i, y = 11 + i * 11; bool s = k == sel;
    if (s) { g.rect(0, y - 1, 128, 11); g.color(false); }
    g.text(2, y + 1, names[k]); if (values[k]) g.textRight(125, y + 1, values[k]);
    g.color(true);
  }
  hint(g, hn);
}

void discovery(MapperGfx& g, const Rpt* it, int n, const char* last, bool searching) {
  char b[40]; snprintf(b, sizeof(b), "%d rpt", n); hdrInv(g, "DISCOVERY", b);
  for (int i = 0; i < n && i < 3; i++) {
    int y = 12 + i * 10; char f[32];
    bars(g, 2, y + 8, it[i].bars); MapperGfx::fit(f, sizeof(f), it[i].name, 78); g.text(16, y, f);
    snrText(b, sizeof(b), it[i].snr_x4, false); g.textRight(126, y, b);
  }
  if (n == 0) g.textCenter(64, 20, searching ? "Szukam..." : "Brak przekaźników");
  if (searching) snprintf(b, sizeof(b), "szukam MeSAR RPT..."); else if (last && last[0]) snprintf(b, sizeof(b), "ostatnio: %s", last); else snprintf(b, sizeof(b), "jeszcze nie szukano");
  g.textCenter(64, 44, b);
  hint(g, "OK szukaj · < wróć");   // SNR w dB
}

}  // namespace wio
