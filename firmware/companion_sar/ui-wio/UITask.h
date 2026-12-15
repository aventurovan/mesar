#pragma once
/*
 * MeSAR — ekran SAR dla Seeed Wio Tracker L1 / L1 Pro (OLED 128x64, joystick, przycisk wstecz, brzęczyk).
 * Tylko MeSAR: zastępuje dawny ekran „MC SF6” (wiadomości, mapper, zarządzanie repeaterami) — makieta zatwierdzona 3.12.2026.
 * Rysowanie: WioScreens.cpp (podgląd na komputerze: tools/m1sim/run.sh → out/ekrany_wio.png).
 *
 *   joystick góra / dół — wybór;  OK (środek) albo w prawo — dalej / potwierdź;  w lewo albo przycisk wstecz — wróć
 *   OK przytrzymane 3 s = SOS;  w trakcie SOS: lewo (albo wstecz) przytrzymane 2 s = odwołanie
 */
#include <helpers/ui/AbstractUITask.h>
#include <helpers/BaseChatMesh.h>
#include "MapperGfx.h"

class UITask : public AbstractUITask {
public:
  UITask(mesh::MainBoard* board, DisplayDriver* display = NULL) : AbstractUITask(board) { }
  void begin(DisplayDriver* display, SensorManager* sensors, NodePrefs* node_prefs, MultiSerialInterface* serial,
             BaseChatMesh* mesh, uint32_t ble_pin, const char* ver, const char* build_date);
  void onMessageRecv(mesh::Packet *pkt, const ContactInfo &from, uint8_t txt_type, uint32_t sender_timestamp, const char* text) override;
  void onChannelMessageRecv(mesh::Packet *pkt, ChannelDetails& channel_details, const char* text) override;
  void onQueueSizeChanged(int msgcount) override { }
  void notify(UIEventType t = UIEventType::none) override;
  void loop() override;

private:
  enum Scr : uint8_t { S_START, S_HOME, S_MENU, S_CONFIRM, S_STATUS, S_MSG, S_SET, S_DISC };
  enum Alert : uint8_t { A_NONE, A_SOS, A_CZUWAK, A_SOS_OTHER, A_OUTSIDE, A_BATT };
  enum Key : uint8_t { K_UP, K_DOWN, K_OK, K_LEFT, K_RIGHT, K_BACK, K_N };
  struct Btn { bool down, done; unsigned long t0; };

  DisplayDriver* _display = NULL;
  SensorManager* _sensors = NULL;
  NodePrefs* _prefs = NULL;
  MapperGfx _g;
  Scr _scr = S_START;
  Alert _alert = A_NONE;
  int _sel = 0, _st_sel = 0, _set_sel = 0, _msg_i = 0;
  uint16_t _log_seen = 0xFFFF;   // 0.14.0: ostatni widziany wpis dziennika radia (0xFFFF = jeszcze nie odczytany po starcie)
  uint8_t _confirm_code = 0;
  bool _dirty = true, _asleep = false;
  unsigned long _next_render = 0, _input_at = 0, _note_until = 0, _confirm_until = 0, _off_arm_until = 0, _start_until = 0, _sig_at = 0, _batt_at = 0;
  uint32_t _sig = 0;
  char _note[48] = "";
  Btn _b[K_N] = {};
  uint8_t _dis_sos_from = 0; bool _dis_out = false; unsigned long _dis_out_until = 0;
  bool _batt_alert = false, _b20 = false, _b10 = false, _batt_reported = false; uint8_t _low_cnt = 0;

  void render();
  void note(const char* t, unsigned long ms = 8000);
  void beep(const char* rtttl, bool alarm = false);
  void onKey(Key k);
  void onHold(Key k);
  Alert currentAlert();
  uint8_t battPct();
  void go(Scr s);
  void wake();
  void applyBrightness();
  void powerOff();
};

// 0.9.0: ekran startowy MeSAR z wersją firmware zamiast „Loading…” (wywołuje main.cpp)
void mesarBootScreen(DisplayDriver* d);

