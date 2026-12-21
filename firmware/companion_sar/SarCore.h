#pragma once
#define SAR_MAX_ID 250
/*
 * MeSAR — logika SAR w companionie (Wio Tracker L1 / L1 Pro).
 *
 * Mowi tym samym protokolem co aplikacja MeSAR (docs/PROTOKOL-SAR.md, app/www/js/sarproto.js):
 * ramki binarne zakodowane jako tekst kanalu „§” + base64url, wysylane na kanal akcji.
 *  - uczy sie akcji z ramki AKCJA dowodcy (punkt bazowy, interwal) i dolacza automatycznie,
 *  - przyciski na ekranie: Znalezisko, Wsparcie, Odnaleziono, Wezwij do mnie, status zespolu, SOS (z ponawianiem do ACK),
 *  - gdy telefon NIE jest polaczony: sam wysyla pozycje (GPS radia) i odpowiada na apel,
 *  - w trakcie akcji przekazuje (jak repeater) pakiety kanalu akcji — tylko SAR, obcego ruchu nie,
 *  - ustawienia z aplikacji: zmienne „sar_id” (0 dowodca, 1–250 ratownicy), „sar_team” (zespół; zwykle z ramki ZESPÓŁ), „sar_ch” (nr kanalu akcji)
 *    i „sar_car” (12 znaków hex — początek klucza przekaźnika wozu; jego advert z GPS daje pozycję wozu).
 *  - kanał akcji jest ZAWSZE prywatny, z kluczem wpisanym przez aplikację; kanały „#…” (hashtagi, klucz z nazwy) są odrzucane.
 */
#include <Arduino.h>
#include <Mesh.h>

#define SAR_FW_VERSION "0.15.7"   // 0.15.1 (20.12.2026): wersja MeSAR w odpowiedzi DEVICE_INFO (odczyt po USB na serwerze bazy)
#define MESAR_DATA_TYPE 0xFF50   // 0.13.0: typy GRP_DATA ramek MeSAR: FF50–FF5F (zakres testowy MeshCore FF00–FFFF); dolne 4 bity = część numeru próby
#define MESAR_IS_DT(t) (((t) & 0xFFF0) == MESAR_DATA_TYPE)
#define SAR_LOG_N 16   // dziennik radia: tyle ostatnich wiadomości i rozkazów dowódcy (0.12.1: było 10)

namespace sar {
  enum Type : uint8_t { POS = 1, REPORT = 2, ACK = 3, APEL = 4, APEL_REPLY = 5, SOS = 6, SOS_END = 7, SECTOR = 8, SECTOR_STATUS = 9, ACTION = 10, TASK = 0x0d, PRESET = 0x0b, TEAM = 0x10, HELLO = 0x11, PING = 0x14, PONG = 0x15, NAME = 0x16 };
  enum Code : uint8_t { SECTOR_DONE = 1, NO_ACCESS = 2, CLUE = 3, NEED_HELP = 4, FOUND = 5, CALL_ME = 6, LOW_BATT = 7, OK = 8, GOING = 9, TEXT = 0x10,
                        ST_READY = 0x20, ST_SEARCHING = 0x21, ST_RETURN = 0x22, ST_DONE = 0x23, ST_BREAK = 0x24 };
  const char* codeLabel(uint8_t code);   // po polsku, UTF-8
}

struct SarView {
  bool configured, action, phone, gps_fix, sos, sos_acked, rep_pending, rep_acked, rep_failed;
  uint8_t id, status, sector, sats, rep_code, sos_sent;
  uint16_t action_id;
  int interval_s;
  uint32_t car_heard;        // RTC (s) ostatniej ramki od dowodcy, 0 = nigdy
  int8_t car_snr_x4;
  uint32_t last_pos_sent;    // RTC (s)
  char msg[24];              // ostatnia wiadomosc dowodcy do wszystkich
  // ostrzeżenia liczone w radiu (bez telefonu)
  bool outside;              // poza przydzielonym sektorem (> 50 m)
  uint16_t outside_m;        // ile metrów poza sektorem
  uint8_t sos_from;          // SOS innego ratownika w pobliżu (0 = brak)
  uint16_t sos_dist_m;       // odległość do niego
  uint16_t sos_brg;          // kierunek (stopnie od północy)
  int czuwak_left;           // czuwak: sekundy do automatycznego SOS (-1 = nie pyta)
  // ekran ThinkNode M1 (0.2.0)
  uint16_t outside_brg;      // kierunek powrotu do sektora (stopnie od północy)
  long base_dist_m;          // odległość do bazy akcji (wozu), -1 = nie znam
  uint16_t base_brg;         // kierunek do bazy
  int32_t lat_e6, lon_e6;    // własna pozycja (gdy gps_fix)
  uint32_t sos_rtc;          // RTC (s) wysłania własnego SOS
  bool link_ok;              // jest odczyt łącza młodszy niż 10 min
  int8_t link_snr_x4;        // SNR ostatniego pakietu SAR albo odpowiedzi discover
  uint16_t link_age_s;       // ile sekund temu
  uint8_t msg_n;             // ile wpisów w dzienniku radia (0..SAR_LOG_N)
  bool gps_phone;            // 0.11.0: pozycja (gps_fix, lat/lon, kurs) pochodzi z GPS telefonu przez Bluetooth (sar_pos)
  bool heading_ok;           // znany kierunek marszu (z kolejnych pozycji GPS, tylko w ruchu)
  uint16_t heading;          // kierunek marszu, stopnie od północy
  bool car_pos;              // „do wozu” liczone do pozycji z advertu przekaźnika wozu (inaczej do punktu bazowego akcji)
  // 0.9.0: ekran główny i „Twój sektor” (M1)
  char act_name[28];         // nazwa akcji z telefonu (sar_name), pusta = nie znam
  char team_name[20];        // nazwa mojego zespołu z ramki ZESPÓŁ
  bool sec_known, sec_in;    // obrys mojego sektora znany / jestem w środku
  uint16_t sec_dist_m;       // w środku: do najbliższej granicy; poza: do sektora
  uint16_t sec_brg;          // kierunek do najbliższego punktu granicy
  char sec_lbl[10];          // 0.14.1: nazwa sektora jak w aplikacji: A-01, DRON-01, S-03
  char sec_sh[6];            // 0.14.1: skrót do paska: A1, D1, S3
  uint8_t sec_cls;
  uint8_t task_no;           // 0.11.0: zadanie dla mojego sektora (0 = brak)
  char task[40];             // „Szczegółowe · powrót 20:21”
  bool task_acked;
  uint8_t preset;            // 0.10.0: 0 = SF6 (sieć), 1 = SF9 (tryb awaryjny)
  int8_t net;                // 0.8.0: telefon ma kontakt z wozem przez internet: 1 tak, 0 nie, -1 nie wiadomo (brak telefonu / stara aplikacja)
};

class SarCore {
public:
  void begin();
  void loop();
  // wiadomosc z kanalu; zwraca true, jesli to ramka SAR
  bool onChannelText(int channel_idx, const char* text, float snr);
  bool onChannelData(int channel_idx, uint16_t data_type, const uint8_t* data, int len, float snr);   // 0.13.0: ramki SAR jako GRP_DATA
  // czy przekazac pakiet dalej (tryb akcji: tylko pakiety kanalu akcji)
  bool shouldForward(const mesh::Packet* packet);
  // radio MeSAR obsługuje tylko kanał akcji: wiadomości z innych kanałów (Public, hashtagi) nie idą ani na ekran, ani do aplikacji
  bool blocked(int channel_idx) const { return channel_idx != _ch; }
  uint16_t advFeat() const { return _id <= SAR_MAX_ID ? (uint16_t)(0x5A00 | _id) : 0; }   // 0.15.7: numer MeSAR w advercie (FEAT2) — przekaźnik łączy advert z ramkami akcji tego radia
  // zmienne ustawien z aplikacji („sar_id”, „sar_ch”); zwraca true, jesli obsluzone
  bool setVar(const char* name, const char* value, bool& ok);
  int  listVars(char* dest, int max);

  // akcje z ekranu
  bool report(uint8_t code);
  bool setStatus(uint8_t code);
  bool sos();
  bool cancelSos();
  void getView(SarView& v);
  bool takeEvent(char* text, int sz);   // zdarzenie do pokazania w okienku (ACK, przydzial sektora, wiadomosc)
  void poke();                          // ktos obsluguje radio (przycisk) — czuwak: „jestem OK”
  static const char* dir8(int brg);     // N, NE, E… z kierunku w stopniach
  // --- ekran ThinkNode M1 (0.2.0) ---
  // wpis dziennika: kind 0 = wiadomość dowódcy (da się potwierdzić „Przyjąłem”), 1 = rozkaz (przydział sektora, zespół, akcja), 2 = czat / inna wiadomość
  struct Msg { char text[64]; uint32_t rtc; bool acked; uint8_t kind; uint16_t seq; };   // kind 3 = zadanie (0.11.0), 4 = wysłane przeze mnie (0.11.1): „Przyjąłem” = potwierdzenie ramki ZADANIE (seq)
  void logAdd(uint8_t kind, const char* text);   // dopisz wpis do dziennika (najnowszy ma numer 0)
  uint16_t logSeq() const { return _log_seq; }   // rośnie z każdym wpisem — ekran po tym poznaje nową wiadomość
  struct Rpt { uint8_t pk[4]; char name[14]; int8_t snr_x4; };
  bool getMsg(int i, Msg& m);           // 0 = najnowsza
  bool ackMsg(int i);                   // „Przyjąłem” → meldunek „Wszystko OK” do dowódcy
  bool going();                         // „Idę” do SOS innego ratownika → meldunek 0x09 z numerem ratownika
  bool lowBatt();                       // meldunek „Niska bateria”
  // 0.10.0: tryb awaryjny SF9 (869,432 MHz · BW 62,5 · SF9 · CR 4/5). setPreset — od razu (ustawienia radia, telefon)
  void setPreset(uint8_t p, const char* why);
  // 0.11.1: wiadomość wysłana z telefonu przez to radio — meldunki i SOS zapisujemy w dzienniku radia („Wysłano: …”)
  void onPhoneSent(uint8_t ch, const char* text, int len);
  void onPhoneData(uint8_t ch, uint16_t data_type, const uint8_t* data, int len);   // 0.13.0: telefon wysłał ramkę jako GRP_DATA
  uint8_t preset() const { return _preset; }
  bool discover();                      // zapytanie discover (zero-hop) o przekaźniki w zasięgu
  void onAdvert(const uint8_t* pub_key, int32_t lat_e6, int32_t lon_e6);   // advert z pozycją: przekaźnik wozu
  bool onControl(const mesh::Packet* pkt, int8_t snr_x4);   // odpowiedź discover; true = nasza
  int  getRpts(Rpt* dest, int max);     // posortowane od najlepszego SNR
  uint32_t discRtc() const { return _disc_rtc; }
  bool discBusy() const { return _disc_tag != 0 && millis() - _disc_ms < 60000UL; }
  // ustawienia ekranu M1 zapisywane w radiu: 0 dźwięk (0 wł., 1 tylko alarmy, 2 wył.), 1 odstęp GPS (0 = wg dowódcy, inaczej sekundy/5), 2 ręka (1 = lewa), 3 obrót (1 = 180°), 4 podświetlenie (0 = auto 15 s, 1 = wyłączone, 2 = stałe)
  uint8_t ui(int i) const { return i >= 0 && i < 5 ? _ui[i] : 0; }
  void setUi(int i, uint8_t v) { if (i >= 0 && i < 5) { _ui[i] = v; save(); } }

private:
  uint8_t _id = 255;         // 255 = nie ustawiono
  uint8_t _team = 0;         // numer zespołu (ramka ZESPÓŁ od dowódcy)
  int _ch = -1;              // kanal akcji
  uint8_t _ch_hash = 0; bool _ch_hash_ok = false;
  // akcja
  bool _action = false; uint16_t _action_id = 0; int32_t _base_lat = 0, _base_lon = 0; uint8_t _interval = 60;
  unsigned long _action_heard = 0;
  char _act_name[28] = {0}, _team_name[20] = {0}; bool _sec_known = false, _sec_in = false; uint16_t _sec_d = 0;   // 0.9.0
  uint8_t _net_ok = 0; unsigned long _net_ms = 0;
  unsigned long _local_ms = 0;   // 0.12.2: ostatnia ramka od telefonu (sar_frame) — dołączenie z telefonu jej nie kasuje
  uint16_t _sent_seq = 0xffff;   // 0.11.1: ostatni wpis „Wysłano” (ponowienia tej samej ramki nie dublują wpisu)
  void logSent(uint8_t type, uint16_t seq, uint8_t code, const char* txt);
  void clearAction();
  uint8_t _task_no = 0; char _task[40] = {0}, _task_goal[24] = {0}; bool _task_acked = false;   // 0.11.0
  // 0.14.0: bezpiecznik czasu nadawania (6% / h = 216 s)
  static const uint32_t AIR_FUSE_MS = 216000UL;
  uint32_t _air[60] = {0}, _air_min = 0, _fuse_drop = 0; uint8_t _rx_type = 0; unsigned long _rx_type_ms = 0;
  void airAdd(uint32_t ms); uint32_t airUsed();
  uint8_t _preset = 0, _sw_to = 0; unsigned long _sw_at = 0, _p_heard = 0; uint32_t _p9_rtc = 0; bool _p_boot = true;   // 0.10.0: SF9
  void applyPreset(uint8_t p);   // sar_net od telefonu (0.8.0)
  uint16_t _pong_nonce = 0; int8_t _pong_snr = 0; unsigned long _pong_at = 0;   // odpowiedź na PING dowódcy (0.8.0)
  int32_t _pb_lat = 0, _pb_lon = 0; bool _pb_ok = false;   // punkt bazowy akcji od telefonu (sar_base, 0.7.0)
  void joinFromPhone(uint16_t aid, uint8_t iv);
  uint16_t _seq = 0;
  uint8_t _status = sar::ST_READY, _sector = 0;
  uint32_t _car_heard = 0; int8_t _car_snr = 0;
  char _msg[24] = "";
  // pozycja
  unsigned long _pos_at = 0; int32_t _pos_lat = 0, _pos_lon = 0; uint32_t _pos_rtc = 0;
  // meldunek z ponawianiem
  struct Pending { bool on; uint8_t type, code, tries, max; uint16_t seq; unsigned long next, every; bool acked, failed; } _rep = {}, _sos = {};
  // apel
  unsigned long _apel_at = 0; uint8_t _apel_no = 0;
  // zdarzenia do ekranu
  char _ev[40] = ""; bool _ev_on = false;
  // sektor (obrys z ramki SEKTOR, metry wzgledem bazy) i ostrzezenie „poza sektorem”
  int16_t _poly_e[20] = {0}, _poly_n[20] = {0};   // 20.12.2026: do 20 narożników (było 10)
  uint8_t _poly_cnt = 0, _poly_no = 0;
  uint8_t _sec_cls = 0, _sec_cn = 0;   // 0.14.1: rodzaj sektora (0 S, 1 A, 2 Q, 3 DRON, 4 P, 5 W) i numer w rodzaju
  void secLabel(char* d, int n, bool shrt);   // obrys sektora do 10 narożników (0.7.0; wcześniej 5)
  bool _outside = false; uint8_t _out_hits = 0; uint16_t _out_m = 0; unsigned long _out_warn = 0, _geo_at = 0;
  // SOS innego ratownika (kierunek dla najblizszych)
  uint8_t _sos_from = 0; int32_t _sos_lat = 0, _sos_lon = 0; unsigned long _sos_at = 0, _sos_warn = 0;
  // czuwak bez telefonu: brak ruchu i obslugi w trakcie przeszukania
  uint8_t _czuwak_min = 20; int32_t _cz_lat = 0, _cz_lon = 0; unsigned long _cz_at = 0, _poke_at = 0, _cz_ask = 0;
  // ekran M1: łącze, discover, wiadomości, ustawienia
  int8_t _link_snr = 0; unsigned long _link_ms = 0, _car_ms = 0;
  Rpt _rpt[4]; uint8_t _rpt_n = 0; uint32_t _disc_tag = 0, _disc_rtc = 0; unsigned long _disc_ms = 0;
  Msg _msgs[SAR_LOG_N]; uint8_t _msg_n = 0; uint16_t _log_seq = 0;
  uint8_t _ui[5] = { 0, 0, 0, 0, 0 };
  uint8_t _rep_ref = 0; uint32_t _sos_rtc = 0; uint16_t _out_brg = 0;
  // kierunek marszu z GPS
  // 0.11.0: pozycja z telefonu (sar_pos) — tylko w pamięci; ważna 20 s i tylko przy połączonym telefonie
  int32_t _ph_lat = 0, _ph_lon = 0; uint16_t _ph_acc = 0; int16_t _ph_crs = -1; unsigned long _ph_ms = 0; bool _src_phone = false;
  int32_t _hd_lat = 0, _hd_lon = 0; unsigned long _hd_poll = 0, _hd_at = 0; uint16_t _hd_deg = 0; bool _hd_ref = false;
  // przekaźnik wozu (sar_car) i jego pozycja z advertu
  uint8_t _car_pk[6] = {0}; bool _car_pk_ok = false; int32_t _car_lat = 0, _car_lon = 0; unsigned long _car_pos_ms = 0;
  void headingLoop(unsigned long now);
  // dedup
  uint32_t _seen[32] = {0}; uint8_t _seen_i = 0;
  uint32_t _cmd_t = 0; unsigned long _cmd_rej_ms = 0;   // 0.15.0: czas ostatniej przyjętej podpisanej ramki dowództwa, ostatni wpis o odrzuceniu
  int cmdVerify(const uint8_t* f, int n);        // 0.15.2: 0 przyjęta, 1 bez podpisu, 2 zły podpis, 3 stara
  bool _adv_boot = false; unsigned long _adv_at = 0, _adv_ms = 0;   // 0.15.4: advert po włączeniu, po pingu i co 15 min
  bool _boot_hi = false;                         // 0.15.3: zgłoszenie po włączeniu już wysłane
  unsigned long _cmd_ok_ms = 0;                  // kiedy ostatnio przyjęto podpisaną ramkę dowództwa
  uint8_t _pend[128]; int _pend_n = 0; float _pend_snr = 0; bool _verified = false; void actionVerifyLoop();   // 0.15.5: AKCJA czeka na sprawdzenie podpisu w pętli głównej
  uint32_t _rej_key[4] = {0}; unsigned long _rej_ms[4] = {0}; uint8_t _rej_i = 0;   // ostatnio odrzucone ramki AKCJA (bez ponownego liczenia podpisu)

  void load(); void save();
  void refreshChannel();
  void builtinChannel();
  bool phone();
  bool gps(int32_t& lat_e6, int32_t& lon_e6, int& sats);
  uint8_t battPct();
  bool send(const uint8_t* frame, int len);
  void onPhoneFrame(uint8_t ch, const uint8_t* f, int m);
  uint32_t _tx_h[8] = {0}; uint32_t _tx_ms[8] = {0}; uint8_t _tx_n[8] = {0}; uint8_t _tx_i = 0;   // 0.13.0: numer próby ponowienia
  int  header(uint8_t* b, uint8_t type, uint16_t seq);
  int  putPos(uint8_t* b, int i, int32_t lat_e6, int32_t lon_e6);
  bool sendPos();
  bool sendReport(uint16_t seq, uint8_t code);
  bool reportRef(uint8_t code, uint8_t ref);
  bool sendSos(uint16_t seq);
  void event(const char* t);
  void onFrame(const uint8_t* f, int len, float snr, bool local = false);   // local: ramka od telefonu przez Bluetooth (sar_frame, 0.10.1)
  void geoLoop(unsigned long now);
  void toLocal(int32_t lat_e6, int32_t lon_e6, float& e, float& n);
  bool sendSosReason(uint16_t seq, uint8_t reason);
};

extern SarCore sarCore;
