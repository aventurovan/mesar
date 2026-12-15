#include "UITask.h"
#include <target.h>
#include <helpers/ui/MomentaryButton.h>
#include "../MyMesh.h"
#include "../SarCore.h"
#include "WioScreens.h"

#ifdef PIN_BUZZER
  #include <helpers/ui/buzzer.h>
  static genericBuzzer buzzer;
#endif

// jasność OLED: sterownik MeshCore nie udostępnia kontrastu, a obiekt Adafruit_SH1106G jest polem prywatnym —
// sięgamy po nie wskaźnikiem do składowej (jawna instancjacja szablonu może nazwać prywatne pole; bez zmian w MeshCore)
namespace wiopriv {
  struct OledTag { typedef Adafruit_SH1106G SH1106Display::*type; friend type get(OledTag); };
  template <typename Tag, typename Tag::type M> struct Rob { friend typename Tag::type get(Tag) { return M; } };
  template struct Rob<OledTag, &SH1106Display::display>;
}
static Adafruit_SH1106G& oled() { return display.*get(wiopriv::OledTag()); }

static MomentaryButton joy_up(JOYSTICK_UP, 1000, true, false, false);
static MomentaryButton joy_down(JOYSTICK_DOWN, 1000, true, false, false);

#define CONFIRM_MS   5000UL
#define SOS_HOLD_MS  3000UL
#define BACK_HOLD_MS 2000UL
#define IDLE_MS      30000UL
#define N_MENU 8
#define N_STAT 5
#define N_SET  7

static const uint8_t MENU_CODE[5] = { sar::CLUE, sar::NEED_HELP, sar::FOUND, sar::CALL_ME, sar::NO_ACCESS };
static const char* MENU[N_MENU]    = { "Znalezisko", "Wsparcie", "Odnaleziono", "Wezwij do mnie", "Teren niedostępny", "Status", "Wiadomości", "Ustawienia" };
static const char* MENU_UP[N_MENU] = { "ZNALEZISKO", "WSPARCIE", "ODNALEZIONO", "WEZWIJ DO MNIE", "TEREN NIEDOSTĘPNY", "STATUS", "WIADOMOŚCI", "USTAWIENIA" };
static const uint8_t STAT_CODE[N_STAT] = { sar::ST_READY, sar::ST_SEARCHING, sar::ST_BREAK, sar::ST_RETURN, sar::ST_DONE };
static const char* STAT[N_STAT]    = { "Gotowy", "Szuka", "Przerwa", "Wraca", "Koniec pracy" };
static const char* STAT_UP[N_STAT] = { "GOTOWY", "SZUKA", "PRZERWA", "WRACA", "KONIEC" };
static const char* SET_NAME[N_SET] = { "Dźwięk", "Jasność", "Wygaszanie", "GPS co", "Wiadomości", "Discovery", "Wyłącz radio" };   // 0.14.0: bez „Preset” — tryb SF9 usunięty
static const char* SOUND[3] = { "włączony", "tylko alarmy", "wyłączony" };
static const char* BRIGHT[3] = { "średnia", "niska", "wysoka" };
static const uint8_t BRIGHT_V[3] = { 0x60, 0x10, 0xFF };
static const char* SLEEP_TXT[3] = { "1 min", "5 min", "nigdy" };
static const unsigned long SLEEP_MS[3] = { 60000UL, 300000UL, 0 };
static const uint8_t GPS_IV[5] = { 0, 3, 6, 12, 24 };   // ×5 s; 0 = według dowódcy
static const char* GPS_TXT[5] = { "wg dowódcy", "15 s", "30 s", "1 min", "2 min" };

static const char* statusUp(uint8_t s) { for (int i = 0; i < N_STAT; i++) if (STAT_CODE[i] == s) return STAT_UP[i]; return "-"; }
static int statusIdx(uint8_t s) { for (int i = 0; i < N_STAT; i++) if (STAT_CODE[i] == s) return i; return 0; }

// kąt strzałki względem kierunku marszu (0 = prosto); −1, gdy stoimy i kierunek marszu jest nieznany
static int rel(const SarView& v, int brg) { return v.heading_ok ? ((brg - (int) v.heading) % 360 + 360) % 360 : -1; }

// czas polski z zegara RTC (UTC): lato od ostatniej niedzieli marca do ostatniej niedzieli października, zmiana o 01:00 UTC
static void hhmm(uint32_t t, char* d, int n) {
  d[0] = 0; if (t < 1600000000UL) return;
  uint32_t days = t / 86400UL; int y = 1970;
  for (;;) { int dy = ((y % 4 == 0 && y % 100 != 0) || y % 400 == 0) ? 366 : 365; if (days < (uint32_t) dy) break; days -= dy; y++; }
  auto lastSun = [&](int month) {   // epoka (s) ostatniej niedzieli miesiąca o 01:00 UTC
    static const int CUM[12] = { 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334 };
    bool leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;
    uint32_t d0 = 0; for (int k = 1970; k < y; k++) d0 += ((k % 4 == 0 && k % 100 != 0) || k % 400 == 0) ? 366 : 365;
    uint32_t last = d0 + CUM[month - 1] + (leap && month > 2 ? 1 : 0) + 30;   // 31. dzień (marzec i październik)
    int wd = (int)((last + 4) % 7);                                          // 0 = niedziela (1.01.1970 = czwartek)
    return (last - wd) * 86400UL + 3600UL;
  };
  uint32_t loc = t + ((t >= lastSun(3) && t < lastSun(10)) ? 7200UL : 3600UL);
  snprintf(d, n, "%02d:%02d", (int)((loc % 86400UL) / 3600UL), (int)((loc % 3600UL) / 60UL));
}

void UITask::beep(const char* rtttl, bool alarm) {
#ifdef PIN_BUZZER
  uint8_t mode = sarCore.ui(0);
  if (mode == 2 || (mode == 1 && !alarm)) return;
  if (!buzzer.isPlaying() || alarm) buzzer.play(rtttl);
#endif
}
void UITask::note(const char* t, unsigned long ms) { strncpy(_note, t, sizeof(_note) - 1); _note[sizeof(_note) - 1] = 0; _note_until = millis() + ms; _dirty = true; }
void UITask::go(Scr s) { _scr = s; _dirty = true; _next_render = 0; }
uint8_t UITask::battPct() { int mv = getBattMilliVolts(), p = (mv - 3300) * 100 / 900; return p < 0 ? 0 : p > 100 ? 100 : p; }
void UITask::applyBrightness() { oled().setContrast(BRIGHT_V[sarCore.ui(4) % 3]); }
// wybudzenie wygaszonego ekranu (przycisk, alarm, wiadomość)
void UITask::wake() { if (_asleep && _display) { _display->turnOn(); applyBrightness(); _asleep = false; _dirty = true; _next_render = 0; } _input_at = millis(); }

void UITask::begin(DisplayDriver* disp, SensorManager* sensors, NodePrefs* node_prefs, MultiSerialInterface* serial,
                   BaseChatMesh*, uint32_t, const char*, const char*) {
  _interfaceManager = serial;
  _display = disp; _sensors = sensors; _prefs = node_prefs;
  _g.attach(disp);
  joy_up.begin(); joy_down.begin();
  user_btn.begin(); joystick_left.begin(); joystick_right.begin(); back_btn.begin();
#ifdef PIN_BUZZER
  buzzer.begin(); buzzer.quiet(false);
  beep("st:d=16,o=6,b=200:c,p,c");
#endif
  if (_display) { _display->turnOn(); applyBrightness(); }
  _scr = S_START; _start_until = millis() + 3000; _input_at = millis(); _dirty = true;
}

void UITask::onMessageRecv(mesh::Packet*, const ContactInfo &from, uint8_t, uint32_t, const char* text) {
  char b[48]; snprintf(b, sizeof(b), "%.10s: %.30s", from.name, text); note(b, 20000); beep("msg:d=8,o=6,b=180:c,e"); wake();
}
// inne kanały niż kanał akcji są zablokowane w MyMesh; tu trafia tylko zwykły tekst z kanału akcji (ramki SAR obsługuje SarCore)
void UITask::onChannelMessageRecv(mesh::Packet*, ChannelDetails&, const char* text) {
  if (text && (uint8_t)text[0] == 0xC2 && (uint8_t)text[1] == 0xA7) return;
  const char* p = text ? strstr(text, ": ") : NULL;
  if (p && (uint8_t)p[2] == 0xC2 && (uint8_t)p[3] == 0xA7) return;
  char b[48]; snprintf(b, sizeof(b), "%.46s", text ? text : ""); note(b, 20000);
}
void UITask::notify(UIEventType t) { if (t == UIEventType::ack) beep("ack:d=16,o=6,b=200:g"); _dirty = true; }

UITask::Alert UITask::currentAlert() {
  SarView v; sarCore.getView(v);
  if (!v.sos_from) _dis_sos_from = 0;
  if (!v.outside) _dis_out = false;
  if (v.sos) return A_SOS;
  if (v.czuwak_left >= 0) return A_CZUWAK;
  if (v.sos_from && v.sos_from != _dis_sos_from) return A_SOS_OTHER;
  if (v.outside && !_dis_out && (long)(millis() - _dis_out_until) >= 0) return A_OUTSIDE;
  if (_batt_alert) return A_BATT;
  return A_NONE;
}

void UITask::powerOff() {
#ifdef PIN_BUZZER
  buzzer.play("off:d=8,o=5,b=160:g,e,c"); unsigned long t = millis(); while (buzzer.isPlaying() && millis() - t < 1500) buzzer.loop();
#endif
  if (_display) _display->turnOff();
  _board->powerOff();
}

// ---- przyciski ----
void UITask::onKey(Key k) {
  SarView v; sarCore.getView(v);
  bool ok = k == K_OK || k == K_RIGHT, back = k == K_LEFT || k == K_BACK;
  switch (_alert) {
    case A_SOS: if (back) note("Odwołanie: trzymaj lewo 2 s"); return;
    case A_CZUWAK: return;   // samo naciśnięcie = OK (poke)
    case A_SOS_OTHER:
      if (ok) { bool s = sarCore.going(); note(s ? "Wysłano: idę na pomoc" : "Nie wysłano (brak akcji)"); beep(s ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c"); }
      if (ok || back) { _dis_sos_from = v.sos_from; go(S_HOME); }
      return;
    case A_OUTSIDE:
      if (ok) _dis_out = true; else if (back) _dis_out_until = millis() + 300000UL;
      if (ok || back) go(S_HOME);
      return;
    case A_BATT: if (ok) { _batt_alert = false; go(S_HOME); } return;
    default: break;
  }
  switch (_scr) {
    case S_START: go(S_HOME); break;
    case S_HOME: if (ok) go(S_MENU); break;
    case S_MENU:
      if (k == K_UP) { _sel = (_sel + N_MENU - 1) % N_MENU; _dirty = true; }
      else if (k == K_DOWN) { _sel = (_sel + 1) % N_MENU; _dirty = true; }
      else if (back) go(S_HOME);
      else if (ok) {
        if (_sel < 5) {
          if (!v.configured) { note("Połącz z aplikacją MeSAR"); go(S_HOME); }
          else if (!v.action) { note("Brak akcji - czekam"); go(S_HOME); }
          else { _confirm_code = MENU_CODE[_sel]; _confirm_until = millis() + CONFIRM_MS; go(S_CONFIRM); beep("arm:d=16,o=6,b=200:e"); }
        } else if (_sel == 5) { _st_sel = statusIdx(v.status); go(S_STATUS); }
        else if (_sel == 6) { _msg_i = 0; _set_sel = 0; go(S_MSG); }
        else { _set_sel = 0; go(S_SET); }
      }
      break;
    case S_CONFIRM:
      if (ok) { bool s = sarCore.report(_confirm_code); note(s ? "Wysłano - czekam" : "Nie wysłano", 10000); beep(s ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c"); go(S_HOME); }
      else if (back) { note("Anulowano", 3000); go(S_HOME); }
      break;
    case S_STATUS:
      if (k == K_UP) { _st_sel = (_st_sel + N_STAT - 1) % N_STAT; _dirty = true; }
      else if (k == K_DOWN) { _st_sel = (_st_sel + 1) % N_STAT; _dirty = true; }
      else if (back) go(S_MENU);
      else if (ok) {
        if (!v.action) note("Brak akcji - czekam");
        else { bool s = sarCore.setStatus(STAT_CODE[_st_sel]); char b[40]; snprintf(b, sizeof(b), s ? "Status: %s" : "Nie wysłano statusu", STAT[_st_sel]); note(b); beep(s ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c"); }
        go(S_HOME);
      }
      break;
    case S_MSG:
      if (ok) { if (sarCore.ackMsg(_msg_i)) { note("Wysłano: przyjąłem"); beep("ok:d=16,o=6,b=200:c,g"); } _dirty = true; }
      else if (k == K_DOWN && _msg_i + 1 < v.msg_n) { _msg_i++; _dirty = true; }
      else if (k == K_UP && _msg_i > 0) { _msg_i--; _dirty = true; }
      else if (back) go(_set_sel == 4 ? S_SET : S_MENU);
      break;
    case S_SET:
      if (k == K_UP) { _set_sel = (_set_sel + N_SET - 1) % N_SET; _off_arm_until = 0; _dirty = true; }
      else if (k == K_DOWN) { _set_sel = (_set_sel + 1) % N_SET; _off_arm_until = 0; _dirty = true; }
      else if (back) go(S_MENU);
      else if (ok) {
        switch (_set_sel) {
          case 0: sarCore.setUi(0, (sarCore.ui(0) + 1) % 3); break;
          case 1: sarCore.setUi(4, (sarCore.ui(4) + 1) % 3); applyBrightness(); break;
          case 2: sarCore.setUi(2, (sarCore.ui(2) + 1) % 3); break;
          case 3: { int i0 = 0; for (int i = 0; i < 5; i++) if (GPS_IV[i] == sarCore.ui(1)) i0 = i; sarCore.setUi(1, GPS_IV[(i0 + 1) % 5]); break; }
          case 4: _msg_i = 0; go(S_MSG); break;
          case 5: go(S_DISC); break;
          case 6:
            if (_off_arm_until && (long)(millis() - _off_arm_until) < 0) powerOff();
            else { _off_arm_until = millis() + 5000; note("Wyłączyć? OK jeszcze raz", 5000); }
            break;
        }
        _dirty = true;
      }
      break;
    case S_DISC:
      if (ok) { if (!sarCore.discover()) note("Nie wysłano zapytania"); beep("d:d=16,o=6,b=200:e"); _dirty = true; }
      else if (back) go(S_SET);
      break;
  }
}

void UITask::onHold(Key k) {
  SarView v; sarCore.getView(v);
  if (k == K_OK) {   // OK 3 s = SOS (na każdym ekranie, poza trwającym SOS)
    if (v.sos) return;
    if (sarCore.sos()) beep("sos:d=8,o=6,b=200:c,c,c", true);
    else { note(!v.configured ? "SOS: połącz z aplikacją" : !v.action ? "SOS: brak akcji" : "SOS: nie wysłano"); beep("err:d=8,o=5,b=160:c,c", true); }
    go(S_HOME); return;
  }
  if ((k == K_LEFT || k == K_BACK) && v.sos) { sarCore.cancelSos(); note("SOS odwołane"); beep("off:d=16,o=6,b=200:g,c", true); go(S_HOME); }
}

void UITask::loop() {
  unsigned long now = millis();
#ifdef PIN_BUZZER
  if (buzzer.isPlaying()) buzzer.loop();
#endif
  MomentaryButton* btn[K_N] = { &joy_up, &joy_down, &user_btn, &joystick_left, &joystick_right, &back_btn };
  for (int i = 0; i < K_N; i++) {
    Btn& b = _b[i]; Key k = (Key) i;
    bool d = btn[i]->isPressed();
    unsigned long hold = k == K_OK ? SOS_HOLD_MS : (k == K_LEFT || k == K_BACK) ? BACK_HOLD_MS : 0;
    if (d && !b.down) { b.down = true; b.done = false; b.t0 = now; if (_asleep) { wake(); b.done = true; } }   // pierwsze naciśnięcie tylko budzi ekran
    if (d && b.down && !b.done && hold && now - b.t0 >= hold) { b.done = true; _input_at = now; sarCore.poke(); onHold(k); }
    if (!d && b.down) {
      b.down = false;
      if (!b.done && now - b.t0 >= 30) { _input_at = now; bool asked = _alert == A_CZUWAK; sarCore.poke(); _next_render = 0; if (asked) _dirty = true; else onKey(k); }
    }
  }

  char e[48];
  if (sarCore.takeEvent(e, sizeof(e))) {
    bool msg = strncmp(e, "Dowódca: ", 10) == 0;
    bool alarm = msg || strncmp(e, "SOS", 3) == 0 || strncmp(e, "POZA", 4) == 0 || strncmp(e, "CZY OK", 6) == 0;
    if (msg) { _msg_i = 0; _set_sel = 0; if (_scr == S_HOME || _scr == S_START) _scr = S_MSG; }
    else note(e, 30000);
    if (sarCore.logSeq() == _log_seen) beep(alarm ? "al:d=8,o=6,b=180:e,c,e,c" : "sar:d=8,o=6,b=180:e,c", alarm);
    wake(); _dirty = true; _next_render = 0;
  }
  // 0.14.0 (audyt 2.6): każdy nowy wpis w dzienniku radia (zadanie, czat akcji, wiadomość) — sygnał, wybudzenie, wpis na ekranie (jak M1)
  if (sarCore.logSeq() != _log_seen) {
    bool first = _log_seen == 0xFFFF; _log_seen = sarCore.logSeq();
    if (!first) { beep("al:d=8,o=6,b=180:e,c,e,c", true); wake(); _msg_i = 0; if (_scr != S_CONFIRM) { _scr = S_MSG; _input_at = now; } _dirty = true; _next_render = 0; }
  }

  if (_scr == S_START && (long)(now - _start_until) >= 0) go(S_HOME);
  if (_scr == S_CONFIRM && (long)(now - _confirm_until) >= 0) { note("Anulowano - nie wysłano", 4000); go(S_HOME); }
  if (_scr != S_HOME && _scr != S_START && _scr != S_CONFIRM && now - _input_at > IDLE_MS && !(_scr == S_DISC && sarCore.discBusy())) go(S_HOME);
  if (_note_until && (long)(now - _note_until) >= 0) { _note_until = 0; _dirty = true; }
  if (_off_arm_until && (long)(now - _off_arm_until) >= 0) _off_arm_until = 0;

  // bateria: alarm przy 20% i 10% (meldunek do dowódcy), samoczynne wyłączenie przy bardzo niskim napięciu
  if (now - _batt_at > 60000UL || !_batt_at) {
    _batt_at = now ? now : 1;
    int mv = getBattMilliVolts(); uint8_t p = battPct();
    if (mv > 2000 && now > 20000UL) {
      if (p >= 30) { _b20 = _b10 = false; }
      if ((p <= 20 && !_b20) || (p <= 10 && !_b10)) { _b20 = true; if (p <= 10) _b10 = true; _batt_alert = true; _batt_reported = sarCore.lowBatt(); beep("bat:d=8,o=5,b=160:e,c,e,c", true); wake(); _dirty = true; }
#ifdef AUTO_SHUTDOWN_MILLIVOLTS
      if (mv < AUTO_SHUTDOWN_MILLIVOLTS) { if (++_low_cnt >= 3) powerOff(); } else _low_cnt = 0;
#endif
    }
  }

  // co pół sekundy: ostrzeżenia i dane widoczne na ekranie
  if (now - _sig_at >= 500UL) {
    _sig_at = now;
    Alert a = currentAlert();
    if (a != _alert) { _alert = a; if (a != A_NONE) wake(); _dirty = true; _next_render = 0; }
    SarView v; sarCore.getView(v);
    uint32_t s = (v.sector ^ (v.sec_cls << 5)) | (v.status << 8) | ((uint32_t) v.action << 16) | ((uint32_t) v.gps_fix << 17) | ((uint32_t) v.sos_acked << 18) | ((uint32_t) v.phone << 19) | ((uint32_t) v.configured << 20);
    s = s * 31 + v.sats + (v.gps_phone ? 1000 : 0); s = s * 31 + battPct(); s = s * 31 + (v.link_ok ? v.link_snr_x4 + 200 : 0) + v.link_age_s / 60;
    s = s * 31 + (uint32_t)(v.base_dist_m < 0 ? 0 : v.base_dist_m < 1000 ? v.base_dist_m / 5 : v.base_dist_m / 100) + v.base_brg / 5;
    uint32_t nowS = rtc_clock.getCurrentTime(); s = s * 31 + (v.car_heard && nowS > v.car_heard ? (nowS - v.car_heard) / 60 : 0);
    s = s * 31 + v.outside_m / 5 + v.sos_dist_m / 5 + v.sos_sent + v.msg_n;
    s = s * 31 + (v.heading_ok ? 1 + v.heading / 10 : 0) + v.car_pos * 7 + (v.net + 1) * 131;
    s = s * 31 + v.preset * 977;   // 0.10.0
    for (const char* c = v.sec_lbl; *c; c++) s = s * 31 + (uint8_t) *c;   // 0.14.1: nazwa sektora (rodzaj / numer)
    if (a == A_CZUWAK) s = s * 31 + v.czuwak_left;
    if (_scr == S_CONFIRM) s = s * 31 + (uint32_t)((_confirm_until - now) / 1000UL);
    if (_scr == S_DISC) { SarCore::Rpt r[3]; int n = sarCore.getRpts(r, 3); s = s * 31 + n + sarCore.discBusy(); for (int i = 0; i < n; i++) s = s * 31 + r[i].snr_x4 + r[i].pk[0]; }
    if (s != _sig) { _sig = s; _dirty = true; }
    // wygaszanie ekranu (OLED): po czasie bez obsługi, nigdy w trakcie ostrzeżenia
    unsigned long sl = SLEEP_MS[sarCore.ui(2) % 3];
    if (!_asleep && sl && _alert == A_NONE && now - _input_at > sl && _display) { _display->turnOff(); _asleep = true; }
  }

  if (_display && !_asleep && _dirty && (long)(now - _next_render) >= 0) { render(); _dirty = false; _next_render = millis() + 150; }
}

void UITask::render() {
  SarView v; sarCore.getView(v);
  MapperGfx& g = _g;
  char t[8], b[48];
  uint32_t nowS = rtc_clock.getCurrentTime();
  _display->startFrame();
  g.color(true);

  if (_alert == A_SOS) { hhmm(v.sos_rtc, t, sizeof(t)); wio::sos(g, v.sos_acked, v.sos_sent, t, v.gps_fix, v.lat_e6, v.lon_e6); }
  else if (_alert == A_CZUWAK) wio::czuwak(g, v.id, v.czuwak_left < 0 ? 0 : v.czuwak_left, 60);
  else if (_alert == A_SOS_OTHER) {
    snprintf(b, sizeof(b), "SOS · R%d", v.sos_from); hhmm(nowS, t, sizeof(t));
    char sub[48]; snprintf(sub, sizeof(sub), "R%d · %s", v.sos_from, wio::dirName(v.sos_brg));
    wio::nav(g, b, t, rel(v, v.sos_brg), wio::dir8(v.sos_brg), v.gps_fix ? (long) v.sos_dist_m : -1, sub, "OK idę · < zamknij");
  } else if (_alert == A_OUTSIDE) {
    snprintf(b, sizeof(b), "%s", v.sec_lbl); char sub[48]; snprintf(sub, sizeof(sub), "wróć na %s", wio::dirName(v.outside_brg));
    wio::nav(g, "POZA SEKTOREM", b, rel(v, v.outside_brg), wio::dir8(v.outside_brg), v.outside_m, sub, "OK wiem · < zamknij");
  } else if (_alert == A_BATT) wio::battery(g, v.id, battPct(), _batt_reported);
  else switch (_scr) {
    case S_START: wio::start(g, v.configured, v.id, SAR_FW_VERSION); break;
    case S_HOME: {
      wio::Hdr h; h.cfg = v.configured; h.id = v.id; h.sector = v.sector; h.sec = v.sec_sh; h.fix = v.gps_fix; h.sats = v.sats; h.tel = v.gps_phone; h.batt = battPct();
      h.snr_ok = v.link_ok; h.snr_x4 = v.link_snr_x4;
      int bars = !v.link_ok ? 0 : v.link_snr_x4 >= 20 ? 4 : v.link_snr_x4 >= 0 ? 3 : v.link_snr_x4 >= -28 ? 2 : 1;   // +5 / 0 / -7 dB
      if (v.link_ok && v.link_age_s > 300) bars = bars > 2 ? bars - 2 : 1; else if (v.link_ok && v.link_age_s > 180 && bars > 1) bars--;
      h.bars = bars;
      int heard = v.car_heard && nowS >= v.car_heard ? (int)((nowS - v.car_heard) / 60) : -1;
      const char* msg = "";
      if (_note_until) msg = _note;
      else if (v.rep_pending) msg = "Wysłano - czekam";
      else if (v.rep_failed) msg = "BRAK POTWIERDZENIA";
      else if (v.msg[0]) { snprintf(b, sizeof(b), "Dow.: %s", v.msg); msg = b; }
      char stb[16]; snprintf(stb, sizeof(stb), "%s", statusUp(v.status));   // 0.10.0
      wio::home(g, h, v.action, stb, v.base_dist_m, rel(v, v.base_brg), wio::dir8(v.base_brg), heard, msg, hasConnection(), the_mesh.getBLEPin(), v.net);
      break;
    }
    case S_MENU: wio::picker(g, "MELDUNEK", _sel, N_MENU, MENU[(_sel + N_MENU - 1) % N_MENU], MENU_UP[_sel], MENU[(_sel + 1) % N_MENU], "góra/dół  OK  < wróć"); break;
    case S_CONFIRM: { long left = (long)(_confirm_until - millis()); wio::confirm(g, MENU_UP[_sel], v.id, left <= 0 ? 0 : (int)((left + 999) / 1000), CONFIRM_MS / 1000); break; }
    case S_STATUS: wio::picker(g, "STATUS", _st_sel, N_STAT, STAT[(_st_sel + N_STAT - 1) % N_STAT], STAT_UP[_st_sel], STAT[(_st_sel + 1) % N_STAT], "góra/dół  OK  < wróć"); break;
    case S_MSG: {
      SarCore::Msg m; if (_msg_i >= v.msg_n) _msg_i = 0;
      if (sarCore.getMsg(_msg_i, m)) { hhmm(m.rtc, t, sizeof(t)); wio::message(g, t, m.text, _msg_i, v.msg_n, m.acked, m.kind); }
      else wio::message(g, "", "", 0, 0, false);
      break;
    }
    case S_SET: {
      char cnt[8]; snprintf(cnt, sizeof(cnt), "%d", v.msg_n);
      int k = 0; for (int i = 0; i < 5; i++) if (GPS_IV[i] == sarCore.ui(1)) k = i;
      const char* val[N_SET] = { SOUND[sarCore.ui(0) % 3], BRIGHT[sarCore.ui(4) % 3], SLEEP_TXT[sarCore.ui(2) % 3], GPS_TXT[k], cnt, "szukaj", _off_arm_until ? "OK jeszcze raz" : NULL };
      wio::settings(g, _set_sel, N_SET, SET_NAME, val, _set_sel < 4 ? "góra/dół · OK zmień" : _set_sel == 6 ? "OK wyłącz · < wróć" : "OK otwórz · < wróć");
      break;
    }
    case S_DISC: {
      SarCore::Rpt r[3]; int n = sarCore.getRpts(r, 3); wio::Rpt it[3];
      for (int i = 0; i < n; i++) { strncpy(it[i].name, r[i].name, sizeof(it[i].name)); it[i].name[sizeof(it[i].name) - 1] = 0; it[i].snr_x4 = r[i].snr_x4; it[i].bars = r[i].snr_x4 >= 20 ? 4 : r[i].snr_x4 >= 0 ? 3 : r[i].snr_x4 >= -28 ? 2 : 1; }
      hhmm(sarCore.discRtc(), t, sizeof(t));
      wio::discovery(g, it, n, t, sarCore.discBusy());
      break;
    }
  }
  _display->endFrame();
}

// 0.9.0: zamiast „Loading…” przy starcie — „MeSAR” i wersja firmware
void mesarBootScreen(DisplayDriver* d) {
  if (!d) return;
  d->startFrame();
  d->setTextSize(2); d->drawTextCentered(d->width() / 2, 14, "MeSAR");
  d->setTextSize(1); d->drawTextCentered(d->width() / 2, 40, "fw " SAR_FW_VERSION);
  d->endFrame();
}
