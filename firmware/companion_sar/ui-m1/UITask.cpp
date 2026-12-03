#include "UITask.h"
#include <target.h>
#include <helpers/ui/MomentaryButton.h>
#include "../MyMesh.h"
#include "../SarCore.h"

#ifdef PIN_BUZZER
  static genericBuzzer buzzer;
#endif
#ifdef PIN_BUTTON2
  #define M1_BTN2 PIN_BUTTON2
#endif

#define ARM_MS      5000UL
#define SOS_HOLD_MS 3000UL
#define N_ITEMS     6

static const uint8_t REP[4] = { sar::CLUE, sar::NEED_HELP, sar::FOUND, sar::CALL_ME };
static const char* ITEM[N_ITEMS] = { "Slad / przedmiot", "Wsparcie", "ODNALEZIONO", "Wezwij do mnie", "Status: nastepny", "SOS" };
static const char* statusName(uint8_t s) {
  switch (s) { case sar::ST_READY: return "gotowy"; case sar::ST_SEARCHING: return "szuka"; case sar::ST_RETURN: return "wraca"; case sar::ST_DONE: return "koniec"; }
  return "-";
}
static uint8_t nextStatus(uint8_t s) { return s >= sar::ST_DONE || s < sar::ST_READY ? sar::ST_READY : s + 1; }

void UITask::beep(const char* rtttl) {
#ifdef PIN_BUZZER
  if (_prefs && _prefs->buzzer_quiet) return;
  if (!buzzer.isPlaying()) buzzer.play(rtttl);
#endif
}
void UITask::note(const char* t, unsigned long ms) { strncpy(_note, t, sizeof(_note) - 1); _note[sizeof(_note) - 1] = 0; _note_until = millis() + ms; _dirty = true; }

void UITask::begin(DisplayDriver* display, SensorManager* sensors, NodePrefs* node_prefs) {
  _display = display; _sensors = sensors; _prefs = node_prefs;
  user_btn.begin();
#ifdef M1_BTN2
  pinMode(M1_BTN2, INPUT_PULLUP);
#endif
#ifdef PIN_BUZZER
  buzzer.begin();
  buzzer.quiet(_prefs->buzzer_quiet);
  beep("st:d=16,o=6,b=200:c,p,c");
#endif
  if (_display) _display->turnOn();
  _dirty = true;
}

void UITask::onMessageRecv(mesh::Packet*, const ContactInfo &from, uint8_t, uint32_t, const char* text) {
  char b[40]; snprintf(b, sizeof(b), "%.10s: %.24s", from.name, text); note(b, 20000); beep("msg:d=8,o=6,b=180:c,e");
}
void UITask::onChannelMessageRecv(mesh::Packet*, ChannelDetails&, const char* text) {
  if (text && (uint8_t)text[0] == 0xC2 && (uint8_t)text[1] == 0xA7) return;   // ramka SAR („§…”) — obsługuje SarCore
  const char* p = text ? strstr(text, ": ") : NULL;
  if (p && (uint8_t)p[2] == 0xC2 && (uint8_t)p[3] == 0xA7) return;
  char b[40]; snprintf(b, sizeof(b), "%.38s", text ? text : ""); note(b, 20000);
}
void UITask::notify(UIEventType t) { if (t == UIEventType::ack) beep("ack:d=16,o=6,b=200:g"); _dirty = true; }

// wybranie pozycji: pierwsze przytrzymanie uzbraja, drugie w ciągu 5 s wysyła
void UITask::select() {
  SarView v; sarCore.getView(v);
  unsigned long now = millis();
  if (v.sos) {   // w trakcie SOS główny przycisk też odwołuje (dwa przytrzymania)
    if (_armed_until > now) { _armed_until = 0; sarCore.cancelSos(); note("SOS odwolane"); beep("off:d=16,o=6,b=200:g,c"); }
    else { _armed_until = now + ARM_MS; note("Odwolac SOS? trzymaj ponownie", ARM_MS); }
    return;
  }
  if (!v.configured) { note("Polacz z aplikacja MeSAR"); return; }
  if (!v.action) { note("Brak akcji - czekam na dowodce"); return; }
  if (_armed_until <= now) { _armed_until = now + ARM_MS; note("POTWIERDZ: trzymaj ponownie", ARM_MS); beep("arm:d=16,o=6,b=200:e"); return; }
  _armed_until = 0;
  bool ok;
  if (_sel < 4) ok = sarCore.report(REP[_sel]);
  else if (_sel == 4) ok = sarCore.setStatus(nextStatus(v.status));
  else ok = sarCore.sos();
  note(ok ? (_sel == 5 ? "SOS WYSLANE" : "Wyslano - czekam na dowodce") : "Nie wyslano (brak GPS?)", 8000);
  beep(ok ? "ok:d=16,o=6,b=200:c,g" : "err:d=8,o=5,b=160:c,c");
}

void UITask::loop() {
  unsigned long now = millis();
#ifdef PIN_BUZZER
  if (buzzer.isPlaying()) buzzer.loop();
#endif
  int ev = user_btn.check();
  if (ev == BUTTON_EVENT_CLICK || ev == BUTTON_EVENT_LONG_PRESS) sarCore.poke();   // czuwak: ktoś obsługuje radio
  if (ev == BUTTON_EVENT_CLICK) {
    if (_armed_until > now) { _armed_until = 0; note("Anulowano", 2000); }
    else { _sel = (_sel + 1) % N_ITEMS; _note_until = 0; _dirty = true; }
  } else if (ev == BUTTON_EVENT_LONG_PRESS) select();

#ifdef M1_BTN2
  bool d2 = digitalRead(M1_BTN2) == LOW;
  if (d2) sarCore.poke();
  if (d2 && !_b2_down) { _b2_down = true; _b2_done = false; _b2_t0 = now; }
  if (!d2) _b2_down = false;
  if (_b2_down && !_b2_done && now - _b2_t0 >= SOS_HOLD_MS) {
    _b2_done = true;
    SarView v; sarCore.getView(v);
    if (v.sos) { sarCore.cancelSos(); note("SOS odwolane"); beep("off:d=16,o=6,b=200:g,c"); }
    else if (sarCore.sos()) { note("SOS WYSLANE", 8000); beep("sos:d=8,o=6,b=200:c,c,c"); }
    else note(v.action ? "SOS: brak GPS" : "SOS: brak akcji");
  }
#endif

  char e[40];
  if (sarCore.takeEvent(e, sizeof(e))) { note(e, 30000); beep("sar:d=8,o=6,b=180:e,c,e"); }
  if (_armed_until && _armed_until <= now) { _armed_until = 0; _dirty = true; }
  if (_note_until && _note_until <= now) { _note_until = 0; _dirty = true; }
  if (now / 60000UL != _last_min) { _last_min = now / 60000UL; _dirty = true; }   // minuty „wóz X min temu”, bateria

  // e-papier: rysuj tylko po zmianie i nie częściej niż co 1,5 s
  if (_display && _dirty && now >= _next_render) { render(); _dirty = false; _next_render = now + 1500; }
}

void UITask::render() {
  SarView v; sarCore.getView(v);
  DisplayDriver& d = *_display;
  char b[48];
  d.startFrame();
  d.setColor(UIColor::primary_txt);

  if (v.sos) {
    d.setTextSize(3); d.drawTextCentered(d.width() / 2, 4, "SOS");
    d.setTextSize(1);
    snprintf(b, sizeof(b), v.sos_acked ? "DOWODCA POTWIERDZIL" : "wyslano %d - czekam", v.sos_sent);
    d.drawTextCentered(d.width() / 2, 30, b);
    d.drawTextCentered(d.width() / 2, 42, _note_until ? _note : "przycisk 2: 3 s = odwolaj");
    d.endFrame();
    return;
  }

  if (v.czuwak_left >= 0) {   // czuwak bez telefonu
    d.setTextSize(2); d.drawTextCentered(d.width() / 2, 4, "CZY OK?");
    d.setTextSize(1); snprintf(b, sizeof(b), "SOS za %d s", v.czuwak_left); d.drawTextCentered(d.width() / 2, 30, b);
    d.drawTextCentered(d.width() / 2, 42, "nacisnij przycisk");
    d.endFrame(); return;
  }
  // wiersz 1: rola, sektor, bateria
  int mv = getBattMilliVolts(), pct = (mv - 3300) * 100 / 900; if (pct < 0) pct = 0; if (pct > 100) pct = 100;
  d.setTextSize(1);
  if (!v.configured) snprintf(b, sizeof(b), "MeSAR");
  else if (v.id == 0) snprintf(b, sizeof(b), "MeSAR DOW");
  else if (v.sector) snprintf(b, sizeof(b), "MeSAR R%d S%d", v.id, v.sector);
  else snprintf(b, sizeof(b), "MeSAR R%d", v.id);
  d.setCursor(0, 0); d.print(b);
  snprintf(b, sizeof(b), "%d%%", pct); d.drawTextRightAlign(d.width(), 0, b);

  // wiersz 2: akcja i wóz
  if (!v.configured) snprintf(b, sizeof(b), "polacz z aplikacja");
  else if (!v.action) snprintf(b, sizeof(b), "brak akcji");
  else if (!v.car_heard) snprintf(b, sizeof(b), "AKCJA  woz: -");
  else { uint32_t nowS = rtc_clock.getCurrentTime(); int m = nowS > v.car_heard ? (int)((nowS - v.car_heard) / 60) : 0; snprintf(b, sizeof(b), "AKCJA  woz %d min", m); }
  d.setCursor(0, 11); d.print(b);

  // wiersz 3: GPS, telefon / PIN Bluetooth
  if (hasConnection()) snprintf(b, sizeof(b), "%s  tel OK", v.gps_fix ? "GPS ok" : "GPS brak");
  else { uint32_t pin = the_mesh.getBLEPin(); if (pin) snprintf(b, sizeof(b), "%s PIN %06lu", v.gps_fix ? "GPS ok" : "GPS brak", (unsigned long)pin); else snprintf(b, sizeof(b), "%s", v.gps_fix ? "GPS ok" : "GPS brak"); }
  d.setCursor(0, 22); d.print(b);

  // pozycja listy
  d.drawRect(0, 33, d.width(), 1);
  if (_sel == 4) snprintf(b, sizeof(b), "> Status: %s", statusName(v.status));
  else snprintf(b, sizeof(b), "> %s", ITEM[_sel]);
  d.setCursor(0, 37); d.print(b);
  snprintf(b, sizeof(b), "%d/%d", _sel + 1, N_ITEMS); d.drawTextRightAlign(d.width(), 37, b);

  // podpowiedź / komunikat
  const char* h;
  if (_note_until) h = _note;
  else if (v.rep_pending) h = "wyslano - czekam";
  else if (v.rep_acked) h = "dowodca potwierdzil";
  else if (v.rep_failed) h = "BRAK POTWIERDZENIA";
  else if (v.sos_from) { snprintf(b, sizeof(b), "SOS R%d %dm %s", v.sos_from, v.sos_dist_m, SarCore::dir8(v.sos_brg)); h = b; }
  else if (v.outside) { snprintf(b, sizeof(b), "POZA SEKTOREM %dm", v.outside_m); h = b; }
  else if (v.msg[0]) h = v.msg;
  else h = "klik: dalej  trzymaj: wybierz";
  d.setCursor(0, 50); d.print(h);
  d.endFrame();
}
