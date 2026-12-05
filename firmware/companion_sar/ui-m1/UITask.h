#pragma once
/*
 * MeSAR — ekran SAR dla Elecrow ThinkNode M1 (e-papier 1,54" 200x200, dwa przyciski z boku, brzęczyk, GPS z suwakiem).
 * Układ według makiety zatwierdzonej 3.12.2026 (rysowanie: M1Screens.cpp, podgląd na komputerze: tools/m1sim).
 *
 * Przyciski (podpisy na dolnym pasku ekranu):
 *   ●  górny  — wybierz / potwierdź; przytrzymanie 3 s = SOS
 *   ▼  dolny  — dalej; przytrzymanie 2 s = wstecz (w trakcie SOS: odwołanie)
 * Który fizyczny przycisk jest „górny”, zależy od ułożenia radia — Ustawienia → Ręka zamienia je miejscami.
 */
#include <helpers/ui/AbstractUITask.h>
#include <helpers/BaseChatMesh.h>

class UITask : public AbstractUITask {
public:
  // MeshCore 1.19: zadanie ekranu tworzy target.cpp wariantu (board, display), reszta przychodzi w begin()
  UITask(mesh::MainBoard* board, DisplayDriver* display = NULL) : AbstractUITask(board) { }
  void begin(DisplayDriver* display, SensorManager* sensors, NodePrefs* node_prefs, MultiSerialInterface* serial,
             BaseChatMesh* mesh, uint32_t ble_pin, const char* ver, const char* build_date);
  void onMessageRecv(mesh::Packet *pkt, const ContactInfo &from, uint8_t txt_type, uint32_t sender_timestamp, const char* text) override;
  void onChannelMessageRecv(mesh::Packet *pkt, ChannelDetails& channel_details, const char* text) override;
  void onQueueSizeChanged(int msgcount) override { }
  void notify(UIEventType t = UIEventType::none) override;
  void loop() override;

private:
  enum Scr : uint8_t { S_START, S_HOME, S_MENU, S_CONFIRM, S_MSG, S_SET, S_DISC, S_SECTOR };
  enum Alert : uint8_t { A_NONE, A_SOS, A_CZUWAK, A_SOS_OTHER, A_OUTSIDE, A_BATT };
  struct Btn { uint8_t pin; bool down, done; unsigned long t0; };

  DisplayDriver* _display = NULL;
  SensorManager* _sensors = NULL;
  NodePrefs* _prefs = NULL;
  Scr _scr = S_START;
  Alert _alert = A_NONE;
  int _sel = 0, _set_sel = 0, _msg_i = 0;
  uint16_t _log_seen = 0; unsigned long _msg_at = 0; uint8_t _msg_rem = 0;   // dziennik: ostatnio widziany wpis, przypomnienia o nieodebranej wiadomości
  uint8_t _confirm_code = 0;
  bool _dirty = true, _full = true;
  unsigned long _next_render = 0, _input_at = 0, _note_until = 0, _confirm_until = 0, _off_arm_until = 0, _start_until = 0, _sig_at = 0, _batt_at = 0, _last_render = 0, _light_until = 0;
  uint32_t _sig = 0;
  uint16_t _partials = 0;
  char _note[48] = "";
  Btn _b[2] = {};
  // ostrzeżenia: co już zamknięto
  uint8_t _dis_sos_from = 0; bool _dis_out = false; unsigned long _dis_out_until = 0;
  bool _batt_alert = false, _b20 = false, _b10 = false, _batt_reported = false; uint8_t _low_cnt = 0;

  void render();
  void note(const char* t, unsigned long ms = 8000);
  void beep(const char* rtttl, bool alarm = false);
  void onClick(bool upper);
  void onHold(bool upper);
  Alert currentAlert();
  uint8_t battPct();
  void go(Scr s);
  void powerOff();
  void light(unsigned long ms = 15000UL);   // podświetlenie e-papieru na chwilę (przycisk, alarm, wiadomość)
};

// 0.9.0: ekran startowy MeSAR z wersją firmware zamiast „Loading…” (wywołuje main.cpp)
void mesarBootScreen(DisplayDriver* d);

