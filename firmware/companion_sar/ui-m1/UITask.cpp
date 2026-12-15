#include "UITask.h"
#include <target.h>
#include "../MyMesh.h"
#include "../SarCore.h"
#include "M1Screens.h"

#ifdef PIN_BUZZER
  static genericBuzzer buzzer;
#endif

// ---- dostęp do sterownika e-papieru (GxEPD2) ----
// GxEPDDisplay z MeshCore rysuje w siatce 128x128 trzema czcionkami; makieta potrzebuje pełnych 200x200 px, bitmap i własnych czcionek.
// Sterownik trzyma obiekt GxEPD2 jako pole prywatne, więc sięgamy po nie wskaźnikiem do składowej (jawna instancjacja szablonu może
// nazwać prywatne pole — to poprawny C++, bez zmian w MeshCore).
#if defined(EINK_DISPLAY_MODEL)
  typedef GxEPD2_BW<EINK_DISPLAY_MODEL, EINK_DISPLAY_MODEL::HEIGHT> M1Epd;
#else
  typedef GxEPD2_BW<GxEPD2_150_BN, 200> M1Epd;
#endif
namespace m1priv {
  struct EpdTag { typedef M1Epd GxEPDDisplay::*type; friend type get(EpdTag); };
  template <typename Tag, typename Tag::type M> struct Rob { friend typename Tag::type get(Tag) { return M; } };
  template struct Rob<EpdTag, &GxEPDDisplay::display>;
}
static M1Epd& epd() { return display.*get(m1priv::EpdTag()); }

#define CONFIRM_MS   5000UL
#define SOS_HOLD_MS  3000UL
#define BACK_HOLD_MS 2000UL
#define IDLE_MS      30000UL
#define N_MENU 6   // 0.7.0: „Wróć” na końcu menu i ustawień — wcześniej wyjście tylko przytrzymaniem ▼ 2 s
#define N_SET  9

// Menu skrócone do minimum (0.6.0): ratownik i tak ma telefon — z radia idą tylko trzy meldunki.
// SOS z menu wymaga potwierdzenia jak każdy meldunek; przytrzymanie górnego przycisku 3 s wysyła SOS od razu.
#define MENU_SOS 0
static const uint8_t MENU_CODE[3] = { 0, sar::FOUND, sar::NEED_HELP };
static const char* MENU[N_MENU]    = { "SOS", "Odnaleziony", "Wsparcie", "Dziennik", "Ustawienia", "Wróć" };
static const char* MENU_UP[N_MENU] = { "SOS", "ODNALEZIONY", "WSPARCIE", "DZIENNIK", "USTAWIENIA", "WRÓĆ" };
#define N_STAT 5
static const uint8_t STAT_CODE[N_STAT] = { sar::ST_READY, sar::ST_SEARCHING, sar::ST_BREAK, sar::ST_RETURN, sar::ST_DONE };
static const char* STAT_UP[N_STAT] = { "GOTOWY", "SZUKA", "PRZERWA", "WRACA", "KONIEC" };   // status ustawia aplikacja; radio tylko go pokazuje
static const char* SET_NAME[N_SET] = { "Dźwięk", "Podświetlenie", "GPS", "GPS co", "Ręka", "Obrót ekranu", "Discovery", "Wyłącz radio", "Wróć" };   // 0.14.0: bez „Preset” — tryb SF9 usunięty
// głośne sygnały: okolice 2,6–3,5 kHz, gdzie brzęczyk piezo gra najgłośniej
#define SND_MSG   "msg:d=8,o=7,b=140:a,p,a,p,a,e,a,e,a"
#define SND_ALARM "al:d=8,o=7,b=180:a,e,a,e,a,e"
static const char* LIGHT[3] = { "auto 15 s", "wyłączone", "stałe" };
static const char* SOUND[3] = { "włączony", "tylko alarmy", "wyłączony" };
static const uint8_t GPS_IV[5] = { 0, 3, 6, 12, 24 };   // ×5 s; 0 = według dowódcy
static const char* GPS_TXT[5] = { "wg dowódcy", "15 s", "30 s", "1 min", "2 min" };

static const char* statusUp(uint8_t s) { for (int i = 0; i < N_STAT; i++) if (STAT_CODE[i] == s) return STAT_UP[i]; return "–"; }

// GPS w ustawieniach: stan + podpowiedź, dlaczego nie ma satelitów (wyłączony w ustawieniach / suwak z boku / jeszcze szuka)
static bool gpsSwitchOn() {
#if defined(PIN_GPS_SWITCH)
  return digitalRead(PIN_GPS_SWITCH) == HIGH;   // suwak z boku obudowy; w MeshCore 1.19 czyta go też sterownik GPS
#else
  return true;
#endif
}
static const char* gpsState(bool enabled, const SarView& v, char* b, int n) {
  if (v.gps_phone) return "z telefonu";   // 0.11.0: pozycja z GPS telefonu (radio może mieć GPS wyłączony)
  if (!enabled) return "wyłączony";
  if (!gpsSwitchOn()) return "suwak wył.";
  if (v.gps_fix) snprintf(b, n, "wł. · %d sat", v.sats); else if (v.sats) snprintf(b, n, "szuka · %d sat", v.sats); else snprintf(b, n, "szuka sat.");
  return b;
}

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
// Podświetlenie: w MeshCore 1.19 sterownik e-papieru M1 sam go nie włącza (robił to ekran fabryczny przyciskiem 2) — sterujemy pinem sami.
void UITask::light(unsigned long ms) { _light_until = millis() + ms; if (!_light_until) _light_until = 1; }
void UITask::go(Scr s) { _scr = s; _dirty = true; _next_render = 0; }
uint8_t UITask::battPct() { int mv = getBattMilliVolts(), p = (mv - 3300) * 100 / 900; return p < 0 ? 0 : p > 100 ? 100 : p; }

void UITask::begin(DisplayDriver* disp, SensorManager* sensors, NodePrefs* node_prefs, MultiSerialInterface* serial,
                   BaseChatMesh*, uint32_t, const char*, const char*) {
  _interfaceManager = serial;
  _display = disp; _sensors = sensors; _prefs = node_prefs;
  _b[0].pin = PIN_USER_BTN; pinMode(PIN_USER_BTN, INPUT);
#ifdef PIN_BUTTON2
  _b[1].pin = PIN_BUTTON2; pinMode(PIN_BUTTON2, INPUT_PULLUP);
#else
  _b[1].pin = 255;
#endif
#ifdef PIN_BUZZER
  buzzer.begin(); buzzer.quiet(false);
  beep("st:d=16,o=6,b=200:c,p,c");
#endif
#ifdef DISP_BACKLIGHT
  pinMode(DISP_BACKLIGHT, OUTPUT); digitalWrite(DISP_BACKLIGHT, LOW);
#endif
  light();
  if (_display) _display->turnOn();
  _scr = S_START; _start_until = millis() + 4000; _dirty = true; _full = true;
}

// każda wiadomość (prywatna, czat akcji) trafia do dziennika radia — sygnał i wybudzenie ekranu robi loop() po zmianie logSeq()
void UITask::onMessageRecv(mesh::Packet*, const ContactInfo &from, uint8_t, uint32_t, const char* text) {
  char b[64]; snprintf(b, sizeof(b), "%.12s: %.48s", from.name, text ? text : ""); sarCore.logAdd(2, b);
}
void UITask::onChannelMessageRecv(mesh::Packet*, ChannelDetails&, const char* text) {
  if (text && (uint8_t)text[0] == 0xC2 && (uint8_t)text[1] == 0xA7) return;   // ramka SAR („§…”) — obsługuje SarCore
  const char* p = text ? strstr(text, ": ") : NULL;
  if (p && (uint8_t)p[2] == 0xC2 && (uint8_t)p[3] == 0xA7) return;
  char b[64]; snprintf(b, sizeof(b), "%.62s", text ? text : ""); sarCore.logAdd(2, b);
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
  M1Epd& e = epd();
  e.setRotation(sarCore.ui(3) ? 2 : 0); e.setFullWindow(); m1::off(e); e.display(false); e.hibernate();
#ifdef PIN_BUZZER
  buzzer.play("off:d=8,o=5,b=160:g,e,c"); unsigned long t = millis(); while (buzzer.isPlaying() && millis() - t < 1500) buzzer.loop();
#endif
  _board->powerOff();
}

// ---- przyciski ----
void UITask::onClick(bool upper) {
  SarView v; sarCore.getView(v);
  switch (_alert) {
    case A_SOS: note("Odwołanie: trzymaj dolny przycisk 2 s"); return;
    case A_CZUWAK: return;   // samo naciśnięcie = OK (poke)
    case A_SOS_OTHER:
      if (upper) { bool ok = sarCore.going(); note(ok ? "Wysłano: idę na pomoc" : "Nie wysłano (brak akcji)"); beep(ok ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c"); }
      _dis_sos_from = v.sos_from; go(S_HOME); return;
    case A_OUTSIDE:
      if (upper) _dis_out = true; else _dis_out_until = millis() + 300000UL;
      go(S_HOME); return;
    case A_BATT: if (upper) { _batt_alert = false; go(S_HOME); } return;
    default: break;
  }
  switch (_scr) {
    case S_START: go(S_HOME); break;
    case S_HOME:
      if (upper) go(S_SECTOR);   // 0.9.0: ● krótko = Twój sektor (● 3 s = SOS)
      else go(S_MENU);
      break;
    case S_MENU:
      if (!upper) { _sel = (_sel + 1) % N_MENU; _dirty = true; break; }
      if (_sel < 3) {
        if (!v.configured) { note("Połącz z aplikacją MeSAR"); go(S_HOME); }
        else if (!v.action) { note("Brak akcji — czekam na dowódcę"); go(S_HOME); }
        else if (_sel == MENU_SOS && v.sos) { note("SOS już nadaje"); go(S_HOME); }
        else { _confirm_code = MENU_CODE[_sel]; _confirm_until = millis() + CONFIRM_MS; go(S_CONFIRM); beep("arm:d=16,o=6,b=200:e"); }
      } else if (_sel == 3) { _msg_i = 0; go(S_MSG); }
      else if (_sel == 4) { _set_sel = 0; go(S_SET); }
      else { _sel = 0; go(S_HOME); }
      break;
    case S_CONFIRM:
      if (upper) {
        if (_sel == MENU_SOS) {
          if (sarCore.sos()) { beep(SND_ALARM, true); _full = true; }
          else { note("SOS: nie wysłano"); beep("err:d=8,o=5,b=160:c,c", true); }
        } else {
          bool ok = sarCore.report(_confirm_code);
          note(ok ? "Wysłano — czekam na dowódcę" : "Nie wysłano", 10000); beep(ok ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c");
        }
      } else note("Anulowano", 3000);
      go(S_HOME); break;
    case S_MSG:
      if (upper) { if (sarCore.ackMsg(_msg_i)) { note("Wysłano: przyjąłem"); beep("ok:d=16,o=6,b=200:c,g"); } _dirty = true; }
      else if (_msg_i + 1 < v.msg_n) { _msg_i++; _dirty = true; }
      else go(S_HOME);
      break;
    case S_SET:
      if (!upper) { _set_sel = (_set_sel + 1) % N_SET; _off_arm_until = 0; _dirty = true; break; }
      switch (_set_sel) {
        case 0: sarCore.setUi(0, (sarCore.ui(0) + 1) % 3); break;
        case 1: sarCore.setUi(4, (sarCore.ui(4) + 1) % 3); break;
        case 2: {   // GPS radia włącz / wyłącz (zapis w ustawieniach radia — zostaje po restarcie)
          bool on = !(_prefs && _prefs->gps_enabled); the_mesh.mpSetGps(on);
          note(!on ? "GPS wyłączony" : gpsSwitchOn() ? "GPS włączony — szuka satelitów" : "GPS włączony, ale suwak z boku jest wyłączony", 8000);
          break;
        }
        case 3: { int k = 0; for (int i = 0; i < 5; i++) if (GPS_IV[i] == sarCore.ui(1)) k = i; sarCore.setUi(1, GPS_IV[(k + 1) % 5]); break; }
        case 4: sarCore.setUi(2, sarCore.ui(2) ? 0 : 1); break;
        case 5: sarCore.setUi(3, sarCore.ui(3) ? 0 : 1); _full = true; break;
        case 6: go(S_DISC); break;
        case 8: _set_sel = 0; go(S_MENU); return;
        case 7:
          if (_off_arm_until && (long)(millis() - _off_arm_until) < 0) powerOff();
          else { _off_arm_until = millis() + 5000; note("Wyłączyć? Naciśnij jeszcze raz", 5000); }
          break;
      }
      _dirty = true; break;
    case S_SECTOR:
      if (!upper) go(S_HOME);
      else if (v.task_no && !v.task_acked) {   // 0.11.0: ● = „Przyjąłem” zadanie (potwierdzenie do dowódcy)
        bool ok = false; SarCore::Msg m; for (int i = 0; i < v.msg_n; i++) if (sarCore.getMsg(i, m) && m.kind == 3) { ok = sarCore.ackMsg(i); break; }
        note(ok ? "Wysłano: przyjąłem zadanie" : "Nie wysłano", 5000); beep(ok ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c"); _dirty = true;
      } else note("SOS: przytrzymaj ● 3 s", 4000);
      break;
    case S_DISC:
      if (upper) { bool ok = sarCore.discover(); if (!ok) note("Nie wysłano zapytania"); beep("d:d=16,o=6,b=200:e"); _dirty = true; }
      else go(S_SET);
      break;
  }
}

void UITask::onHold(bool upper) {
  SarView v; sarCore.getView(v);
  if (upper) {   // ● 3 s = SOS (na każdym ekranie, poza trwającym SOS)
    if (v.sos) return;
    if (sarCore.sos()) { beep(SND_ALARM, true); _full = true; }
    else { note(!v.configured ? "SOS: połącz z aplikacją" : !v.action ? "SOS: brak akcji" : "SOS: nie wysłano"); beep("err:d=8,o=5,b=160:c,c", true); }
    go(S_HOME); return;
  }
  // ▼ 2 s = wstecz; w trakcie SOS = odwołanie
  if (v.sos) { sarCore.cancelSos(); note("SOS odwołane"); beep("off:d=16,o=6,b=200:g,c", true); _full = true; go(S_HOME); return; }
  if (_scr == S_DISC) go(S_SET);
  else if (_scr == S_SET || _scr == S_CONFIRM || _scr == S_MSG) go(S_MENU);
  else go(S_HOME);
}

void UITask::loop() {
  unsigned long now = millis();
#ifdef PIN_BUZZER
  if (buzzer.isPlaying()) buzzer.loop();
#endif
  // przyciski: klik przy puszczeniu, przytrzymanie po czasie; „Ręka: lewa” zamienia role
  bool swap = sarCore.ui(2) != 0;
  for (int i = 0; i < 2; i++) {
    Btn& b = _b[i]; if (b.pin == 255) continue;
    bool upper = (i == 1) != swap;   // sprawdzone na urządzeniu 3.12.2026: górny (●) to przycisk 2 (pin 39), dolny (▼) to przycisk 1 (pin 42)
    bool d = digitalRead(b.pin) == LOW;
    if (d && !b.down) { b.down = true; b.done = false; b.t0 = now; light(); _msg_at = 0; }
    if (d && b.down && !b.done && now - b.t0 >= (upper ? SOS_HOLD_MS : BACK_HOLD_MS)) {
      b.done = true; _input_at = now; sarCore.poke(); onHold(upper);
    }
    if (!d && b.down) {
      b.down = false;
      if (!b.done && now - b.t0 >= 30) { _input_at = now; bool asked = _alert == A_CZUWAK; sarCore.poke(); if (asked) { _dirty = true; _next_render = 0; } else { _next_render = 0; onClick(upper); } }
    }
  }

  // zdarzenia z logiki SAR (potwierdzenia, ostrzeżenia) — krótka informacja na ekranie głównym
  char e[48];
  if (sarCore.takeEvent(e, sizeof(e))) {
    bool alarm = strncmp(e, "SOS", 3) == 0 || strncmp(e, "POZA", 4) == 0 || strncmp(e, "CZY OK", 6) == 0;
    if (strncmp(e, "Dowódca: ", 10) != 0) note(e, 30000);   // wiadomość dowódcy pokazuje dziennik (niżej)
    if (sarCore.logSeq() == _log_seen) beep(alarm ? SND_ALARM : "sar:d=8,o=6,b=180:e,c", alarm);
    light(alarm ? 30000UL : 15000UL);
    _dirty = true; _next_render = 0;
  }
  // nowy wpis w dzienniku (wiadomość albo rozkaz dowódcy, czat): głośny sygnał, podświetlenie na 30 s i wpis na cały ekran.
  // Dopóki nikt nie dotknie przycisku, sygnał wraca po 30 i 90 s — radio w kieszeni nie może przegapić rozkazu.
  if (sarCore.logSeq() != _log_seen) {
    _log_seen = sarCore.logSeq();
    beep(SND_MSG, true); light(30000UL);
    _msg_i = 0; _msg_at = now ? now : 1; _msg_rem = 0;
    if (_scr != S_CONFIRM) { _scr = S_MSG; _input_at = now; }   // _input_at: wpis zostaje na ekranie przez czas bezczynności
    _dirty = true; _next_render = 0;
  }
  if (_msg_at && _msg_rem < 2 && now - _msg_at >= (_msg_rem == 0 ? 30000UL : 90000UL)) { _msg_rem++; beep(SND_MSG, true); light(30000UL); }

  if (_scr == S_START && (long)(now - _start_until) >= 0) go(S_HOME);
  if (_scr == S_CONFIRM && (long)(now - _confirm_until) >= 0) { note("Anulowano — nie wysłano", 4000); go(S_HOME); }
  if (_scr != S_HOME && _scr != S_START && _scr != S_CONFIRM && now - _input_at > IDLE_MS && !(_scr == S_DISC && sarCore.discBusy())) go(S_HOME);
  if (_note_until && (long)(now - _note_until) >= 0) { _note_until = 0; _dirty = true; }
  if (_off_arm_until && (long)(now - _off_arm_until) >= 0) _off_arm_until = 0;

#ifdef DISP_BACKLIGHT
  {   // podświetlenie: auto (po przycisku / zdarzeniu), wyłączone albo stałe
    uint8_t lm = sarCore.ui(4);
    bool on = lm == 2 || (lm == 0 && _light_until && (long)(now - _light_until) < 0) || _alert == A_CZUWAK;
    digitalWrite(DISP_BACKLIGHT, on ? HIGH : LOW);
  }
#endif

  // bateria: alarm przy 20% i 10% (meldunek do dowódcy), samoczynne wyłączenie przy bardzo niskim napięciu
  if (now - _batt_at > 60000UL || !_batt_at) {
    _batt_at = now ? now : 1;
    int mv = getBattMilliVolts(); uint8_t p = battPct();
    if (mv > 2000 && now > 20000UL) {
      if (p >= 30) { _b20 = _b10 = false; }
      if ((p <= 20 && !_b20) || (p <= 10 && !_b10)) { _b20 = true; if (p <= 10) _b10 = true; _batt_alert = true; _batt_reported = sarCore.lowBatt(); beep("bat:d=8,o=5,b=160:e,c,e,c", true); _dirty = true; }
#ifdef AUTO_SHUTDOWN_MILLIVOLTS
      if (mv < AUTO_SHUTDOWN_MILLIVOLTS) { if (++_low_cnt >= 3) powerOff(); } else _low_cnt = 0;
#endif
    }
  }

  // co sekundę: czy zmieniło się coś, co widać (ostrzeżenie, dane ekranu głównego, lista discover)
  if (now - _sig_at >= 1000UL) {
    _sig_at = now;
    Alert a = currentAlert();
    bool urgent = false;
    if (a != _alert) { if (a == A_SOS || _alert == A_SOS) _full = true; _alert = a; _dirty = true; _next_render = 0; urgent = true; }
    SarView v; sarCore.getView(v);
    uint32_t s = (v.sector ^ (v.sec_cls << 5)) | (v.status << 8) | ((uint32_t) v.action << 16) | ((uint32_t) v.gps_fix << 17) | ((uint32_t) v.sos_acked << 18) | ((uint32_t) v.phone << 19) | ((uint32_t) v.configured << 20);
    s = s * 31 + v.sats + (v.gps_phone ? 1000 : 0); s = s * 31 + battPct(); s = s * 31 + (v.link_ok ? v.link_snr_x4 + 200 : 0) + v.link_age_s / 120;
    s = s * 31 + (uint32_t)(v.base_dist_m < 0 ? 0 : v.base_dist_m < 1000 ? v.base_dist_m / 10 : v.base_dist_m / 100) + v.base_brg / 10;
    uint32_t nowS = rtc_clock.getCurrentTime(); s = s * 31 + (v.car_heard && nowS > v.car_heard ? (nowS - v.car_heard) / 60 : 0);
    s = s * 31 + v.outside_m / 10 + v.sos_dist_m / 10 + v.sos_sent + v.msg_n;
    s = s * 31 + (v.heading_ok ? 1 + v.heading / 15 : 0) + v.car_pos * 7 + (v.net + 1) * 131;
    for (const char* c = v.sec_lbl; *c; c++) s = s * 31 + (uint8_t) *c;   // 0.14.1: nazwa sektora (rodzaj / numer)
    if (a == A_CZUWAK) s = s * 31 + v.czuwak_left / 2;
    if (_scr == S_CONFIRM) s = s * 31 + (uint32_t)((_confirm_until - now) / 1000UL);
    s = s * 31 + v.preset * 977 + v.task_no * 3 + v.task_acked + (uint8_t) v.task[0] + (uint8_t) v.task[strlen(v.task) ? strlen(v.task) - 1 : 0];
    s = s * 31 + v.sec_dist_m / 5 + v.sec_in * 7 + v.sec_known * 13 + v.sec_brg / 15 + (uint8_t) v.act_name[0] + (uint8_t) v.team_name[0];   // 0.9.0
    if (_scr == S_SET) s = s * 31 + (_prefs ? _prefs->gps_enabled : 0) * 2 + gpsSwitchOn();
    if (_scr == S_DISC) { SarCore::Rpt r[3]; int n = sarCore.getRpts(r, 3); s = s * 31 + n + sarCore.discBusy(); for (int i = 0; i < n; i++) s = s * 31 + r[i].snr_x4 + r[i].pk[0]; }
    if (s != _sig) {
      _sig = s; _dirty = true;
      // dane w tle (odległość, satelity) odświeżają e-papier najwyżej co 10 s; odliczania i discover od razu
      bool live = urgent || a == A_CZUWAK || _scr == S_CONFIRM || _scr == S_DISC || now - _input_at < 3000UL;
      if (!live && (long)(_last_render + 10000UL - _next_render) > 0) _next_render = _last_render + 10000UL;
    }
  }

  if (_display && _dirty && (long)(now - _next_render) >= 0) { render(); _dirty = false; _last_render = millis(); _next_render = _last_render + 1000; }
}

void UITask::render() {
  SarView v; sarCore.getView(v);
  M1Epd& g = epd();
  g.setRotation(sarCore.ui(3) ? 2 : 0);
  g.setFullWindow();
  char t[8], b[48];
  uint32_t nowS = rtc_clock.getCurrentTime();

  if (_alert == A_SOS) { hhmm(v.sos_rtc, t, sizeof(t)); m1::sos(g, v.sos_acked, v.sos_sent, t, v.gps_fix, v.lat_e6, v.lon_e6); }
  else if (_alert == A_CZUWAK) m1::czuwak(g, v.id, v.czuwak_left < 0 ? 0 : v.czuwak_left, 60);
  else if (_alert == A_SOS_OTHER) {
    snprintf(b, sizeof(b), "SOS · R%d", v.sos_from); hhmm(nowS, t, sizeof(t));
    char sub[48]; snprintf(sub, sizeof(sub), "Ratownik %d · %s", v.sos_from, m1::dirName(v.sos_brg));
    m1::nav(g, b, t, rel(v, v.sos_brg), m1::dir8(v.sos_brg), v.gps_fix ? (long) v.sos_dist_m : -1, sub, "Zamknij", "Idę");
  } else if (_alert == A_OUTSIDE) {
    snprintf(b, sizeof(b), "%s", v.sec_lbl); char sub[48]; snprintf(sub, sizeof(sub), "wróć na %s", m1::dirName(v.outside_brg));
    m1::nav(g, "POZA SEKTOREM", b, rel(v, v.outside_brg), m1::dir8(v.outside_brg), v.outside_m, sub, "Zamknij", "Wiem");
  } else if (_alert == A_BATT) m1::battery(g, v.id, battPct(), _batt_reported);
  else switch (_scr) {
    case S_START: m1::start(g, v.configured, v.id, SAR_FW_VERSION); break;
    case S_HOME: case S_SECTOR: {
      m1::Hdr h; h.sf9 = false; h.cfg = v.configured; h.id = v.id; h.sector = v.sector; h.sec = v.sec_sh; h.secl = v.sec_lbl; h.fix = v.gps_fix; h.sats = v.sats; h.tel = v.gps_phone; h.batt = battPct();
      h.snr_ok = v.link_ok; h.snr_x4 = v.link_snr_x4;
      int bars = !v.link_ok ? 0 : v.link_snr_x4 >= 20 ? 4 : v.link_snr_x4 >= 0 ? 3 : v.link_snr_x4 >= -28 ? 2 : 1;   // +5 / 0 / −7 dB
      if (v.link_ok && v.link_age_s > 300) bars = bars > 2 ? bars - 2 : 1; else if (v.link_ok && v.link_age_s > 180 && bars > 1) bars--;
      h.bars = bars;
      if (_scr == S_SECTOR) {   // 0.9.0: Twój sektor — strzałka do sektora (w ruchu względem marszu), odległość do sektora / do granicy
        m1::sector2(g, h, v.sector, v.team_name, v.sec_in, v.sec_known ? (long) v.sec_dist_m : -1, rel(v, v.sec_brg), m1::dir8(v.sec_brg), v.task_no ? v.task : nullptr, v.task_acked);
        break;
      }
      int heard = v.car_heard && nowS >= v.car_heard ? (int)((nowS - v.car_heard) / 60) : -1;
      const char* msg = "";
      if (_note_until) msg = _note;
      else if (v.rep_pending) msg = "Wysłano — czekam na dowódcę";
      else if (v.rep_failed) msg = "BRAK POTWIERDZENIA meldunku";
      else if (v.msg[0]) { snprintf(b, sizeof(b), "Dowódca: %s", v.msg); msg = b; }
      m1::home2(g, h, v.action, v.action_id, v.act_name, statusUp(v.status), v.base_dist_m, m1::dir8(v.base_brg), heard, v.net, msg, hasConnection(), the_mesh.getBLEPin());   // 0.9.0
      break;
    }
    case S_MENU: m1::picker(g, "MENU", _sel, N_MENU, MENU[(_sel + N_MENU - 1) % N_MENU], MENU_UP[_sel], MENU[(_sel + 1) % N_MENU], MENU[(_sel + 2) % N_MENU], "Dalej", _sel < 3 ? "Wybierz" : _sel == 5 ? "Wróć" : "Otwórz"); break;
    case S_CONFIRM: { long left = (long)(_confirm_until - millis()); m1::confirm(g, MENU_UP[_sel], v.id, left <= 0 ? 0 : (int)((left + 999) / 1000), CONFIRM_MS / 1000); break; }
    case S_MSG: {
      SarCore::Msg m; if (_msg_i >= v.msg_n) _msg_i = 0;
      if (sarCore.getMsg(_msg_i, m)) { hhmm(m.rtc, t, sizeof(t)); m1::message(g, t, m.text, _msg_i, v.msg_n, m.acked, m.kind); }
      else m1::message(g, "", "", 0, 0, false);
      break;
    }
    case S_SET: {
      int k = 0; for (int i = 0; i < 5; i++) if (GPS_IV[i] == sarCore.ui(1)) k = i;
      char gs[20];
      const char* val[N_SET] = { SOUND[sarCore.ui(0) % 3], LIGHT[sarCore.ui(4) % 3], gpsState(_prefs && _prefs->gps_enabled, v, gs, sizeof(gs)), GPS_TXT[k], sarCore.ui(2) ? "lewa" : "prawa", sarCore.ui(3) ? "180°" : "0°", "szukaj rpt", _off_arm_until ? "jeszcze raz" : NULL, NULL };
      m1::settings(g, _set_sel, N_SET, SET_NAME, val, _set_sel == 2 ? (_prefs && _prefs->gps_enabled ? "Wyłącz" : "Włącz") : _set_sel < 6 ? "Zmień" : _set_sel == 7 ? "Wyłącz" : _set_sel == 8 ? "Wróć" : "Otwórz");
      break;
    }
    case S_DISC: {
      SarCore::Rpt r[3]; int n = sarCore.getRpts(r, 3); m1::Rpt it[3];
      for (int i = 0; i < n; i++) { strncpy(it[i].name, r[i].name, sizeof(it[i].name)); it[i].name[sizeof(it[i].name) - 1] = 0; it[i].snr_x4 = r[i].snr_x4; it[i].bars = r[i].snr_x4 >= 20 ? 4 : r[i].snr_x4 >= 0 ? 3 : r[i].snr_x4 >= -28 ? 2 : 1; }
      hhmm(sarCore.discRtc(), t, sizeof(t));
      m1::discovery(g, it, n, t, sarCore.discBusy());
      break;
    }
  }
  // pełne odświeżenie (z mignięciem) przy zmianie na ekran SOS i z powrotem, po obrocie i co 40 szybkich — usuwa cienie
  if (_full || _partials >= 40) { g.display(false); _full = false; _partials = 0; }
  else { g.display(true); _partials++; }
}

// 0.9.0: zamiast „Loading…” przy starcie — logo MeSAR z wersją firmware
void mesarBootScreen(DisplayDriver* d) {
  (void) d;
  M1Epd& e = epd();
  e.setRotation(sarCore.ui(3) ? 2 : 0); e.setFullWindow();
  m1::boot(e, SAR_FW_VERSION);
  e.display(false);
}
