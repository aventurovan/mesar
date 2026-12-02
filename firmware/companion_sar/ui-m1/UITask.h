#pragma once
/*
 * MeSAR — ekran SAR dla Elecrow ThinkNode M1 (e-papier 1,54", dwa przyciski, brzęczyk, GPS z suwakiem).
 * Prosty ekran zamiast pełnego menu z Wio Tracker L1: e-papier odświeża się wolno, więc rysujemy tylko przy zmianie.
 *
 * Przycisk 1 (główny):   klik = następna pozycja listy; przytrzymanie = wybierz, drugie przytrzymanie w 5 s = WYŚLIJ.
 * Przycisk 2 (dodatkowy): przytrzymanie 3 s = SOS; w trakcie SOS przytrzymanie 3 s = odwołanie.
 * Napisy bez polskich znaków (czcionki e-papieru mają tylko ASCII).
 */
#include "../AbstractUITask.h"

class UITask : public AbstractUITask {
public:
  UITask(mesh::MainBoard* board, MultiSerialInterface* im) : AbstractUITask(board, im) { }
  void begin(DisplayDriver* display, SensorManager* sensors, NodePrefs* node_prefs);
  void onMessageRecv(mesh::Packet *pkt, const ContactInfo &from, uint8_t txt_type, uint32_t sender_timestamp, const char* text) override;
  void onChannelMessageRecv(mesh::Packet *pkt, ChannelDetails& channel_details, const char* text) override;
  void onQueueSizeChanged(int msgcount) override { _queue = msgcount; _dirty = true; }
  void notify(UIEventType t = UIEventType::none) override;
  void loop() override;

private:
  DisplayDriver* _display = NULL;
  SensorManager* _sensors = NULL;
  NodePrefs* _prefs = NULL;
  int _sel = 0, _queue = 0;
  bool _dirty = true;
  unsigned long _next_render = 0, _armed_until = 0, _note_until = 0, _b2_t0 = 0, _last_min = 0;
  bool _b2_down = false, _b2_done = false;
  char _note[40] = "";
  uint32_t _sig = 0;

  void render();
  void note(const char* t, unsigned long ms = 6000);
  void beep(const char* rtttl);
  void select();
};
