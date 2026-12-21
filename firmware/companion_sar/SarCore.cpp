#include "SarCore.h"
#include "MyMesh.h"
#include <target.h>
#include <Utils.h>
#include <strings.h>
#include <math.h>
#include <stdlib.h>
// 20.12.2026: pamięć ustawień zależna od procesora — nRF52 (Adafruit LittleFS) albo RP2040 (LittleFS z Arduino-Pico; RAK11300 / RAK11310)
#if defined(RP2040_PLATFORM)
  #include <LittleFS.h>
  #define SAR_FS LittleFS
  #define SAR_FS_READ  "r"
  #define SAR_FS_WRITE "w"
#else
  #include <InternalFileSystem.h>
  #define SAR_FS InternalFS
  #define SAR_FS_READ  FILE_O_READ
  #define SAR_FS_WRITE FILE_O_WRITE
#endif
#include <ed_25519.h>
#include "CmdKey.h"

#if !defined(RP2040_PLATFORM)
using namespace Adafruit_LittleFS_Namespace;
#endif

SarCore sarCore;

#define SAR_CFG_FILE   "/mesar"
#define REP_EVERY_MS   20000UL     // meldunek: 3 proby co 20 s
#define SOS_EVERY_MS   30000UL     // SOS: co 30 s do potwierdzenia, potem co 2 min
#define SOS_ACKED_MS   120000UL
#define SF9_FREQ 869.432f
#define SF9_BW   62.5f
#define SF9_SF   9
#define SF9_CR   5
#define SF9_SILENCE_MS (10UL * 60UL * 1000UL)   // 10 min ciszy na SF9 → powrót na SF6
#define SF9_BOOT_S     (2UL * 3600UL)            // po restarcie zostaje SF9, gdy przełączenie było w ostatnich 2 h
#define ACTION_TTL_MS  (6UL * 3600UL * 1000UL)   // akcja wygasa po 6 h bez ramki AKCJA (dowodca ogłasza co 10 min)

static const char B64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const char* sar::codeLabel(uint8_t c) {
  switch (c) {
    case SECTOR_DONE: return "Sektor zakończony";
    case NO_ACCESS: return "Miejsce niedostępne";
    case CLUE: return "Znalezisko";
    case NEED_HELP: return "Potrzebuję wsparcia";
    case FOUND: return "ODNALEZIONO";
    case CALL_ME: return "Wezwij do mnie";
    case LOW_BATT: return "Niska bateria";
    case 0x08: return "Wszystko OK";
    case 0x30: return "Znalezisko: odzież";
    case 0x31: return "Znalezisko: przedmiot";
    case 0x32: return "Znalezisko: ślady stóp";
    case 0x33: return "Znalezisko: świadek";
    case 0x34: return "Znalezisko: pies";
    case 0x35: return "Znalezisko: ślady pobytu";
    case 0x36: return "Znalezisko: inne";
    case TEXT: return "Wiadomość";
    case ST_READY: return "W gotowości";
    case ST_SEARCHING: return "Sprawdzanie sektora";
    case ST_RETURN: return "Powrót";
    case ST_DONE: return "Praca zakończona";
    case ST_BREAK: return "Przerwa";
    case GOING: return "Idę na pomoc";
  }
  return "?";
}

// ---------------- ustawienia ----------------
void SarCore::load() {
  File f = SAR_FS.open(SAR_CFG_FILE, SAR_FS_READ);
  if (!f) return;
  uint8_t b[4];
  if (f.read(b, 4) == 4 && b[0] == 0x5A) { _id = b[1]; _ch = b[2] == 255 ? -1 : b[2]; _status = b[3] >= sar::ST_READY && b[3] <= sar::ST_BREAK ? b[3] : sar::ST_READY; uint8_t t; if (f.read(&t, 1) == 1) _team = t; if (f.read(&t, 1) == 1 && t <= 60) _czuwak_min = t; uint8_t u[4]; if (f.read(u, 4) == 4) memcpy(_ui, u, 4); uint8_t k[7]; if (f.read(k, 7) == 7) { if (k[0] == 1) { memcpy(_car_pk, k + 1, 6); _car_pk_ok = true; } uint8_t l; if (f.read(&l, 1) == 1 && l <= 2) _ui[4] = l; uint8_t pp; uint32_t pr; if (f.read(&pp, 1) == 1 && f.read((uint8_t*)&pr, 4) == 4) { _preset = pp == 1 ? 1 : 0; _p9_rtc = pr; } } }
  f.close();
}
void SarCore::save() {
  uint8_t b[23] = { 0x5A, _id, (uint8_t)(_ch < 0 ? 255 : _ch), _status, _team, _czuwak_min, _ui[0], _ui[1], _ui[2], _ui[3], (uint8_t)(_car_pk_ok ? 1 : 0) };
  memcpy(b + 11, _car_pk, 6); b[17] = _ui[4]; b[18] = _preset; memcpy(b + 19, &_p9_rtc, 4);   // 0.10.0
  SAR_FS.remove(SAR_CFG_FILE);
  File f = SAR_FS.open(SAR_CFG_FILE, SAR_FS_WRITE);
  if (!f) return;
  f.write(b, 23); f.close();
}
// Kanał akcji wgrany razem z firmware: klucz podaje się przy budowaniu (sekret GitHub MESAR_CHANNEL_KEY → -D MESAR_CH_KEY),
// nigdy nie jest w repozytorium. Przy starcie radio dopisuje kanał (jeśli go nie ma) i ustawia go jako kanał akcji.
#ifndef MESAR_CH_NAME
  #define MESAR_CH_NAME "mesar"
#endif
void SarCore::builtinChannel() {
#ifdef MESAR_CH_KEY
  const char* hex = MESAR_CH_KEY; uint8_t key[16];
  if (strlen(hex) != 32 || !mesh::Utils::fromHex(key, 16, hex)) return;
  int found = -1, free_slot = -1; ChannelDetails cd;
  for (int i = 0; i < MAX_GROUP_CHANNELS; i++) {
    if (!the_mesh.getChannel(i, cd)) break;
    if (memcmp(cd.channel.secret, key, 16) == 0) { found = i; break; }
    bool empty = !cd.name[0]; for (int k = 0; k < 16 && empty; k++) if (cd.channel.secret[k]) empty = false;
    if (empty && free_slot < 0) free_slot = i;
  }
  if (found < 0 && free_slot >= 0) {
    memset(&cd, 0, sizeof(cd)); strncpy(cd.name, MESAR_CH_NAME, sizeof(cd.name) - 1); memcpy(cd.channel.secret, key, 16);
    if (the_mesh.sarSetChannel(free_slot, cd)) found = free_slot;
  }
  if (found >= 0 && _ch != found) { _ch = found; save(); }
#endif
}
static bool hasMesar(const char* name) {   // „MeSAR” w nazwie, bez względu na wielkość liter
  for (const char* p = name; *p; p++) if (strncasecmp(p, "mesar", 5) == 0) return true;
  return false;
}
void SarCore::begin() {
  load();
  builtinChannel();
  the_mesh.mpRandom((uint8_t*)&_seq, 2);
  refreshChannel();
}
// kanał akcji: tylko ten, który ustawiła aplikacja (sar_ch) — prywatny, z kluczem. Kanały „#…” mają klucz liczony z nazwy,
// więc każdy mógłby je odtworzyć: takiego kanału radio nie przyjmie jako kanału akcji.
void SarCore::refreshChannel() {
  ChannelDetails cd;
  _ch_hash_ok = _ch >= 0 && the_mesh.getChannel(_ch, cd);
  if (_ch_hash_ok && cd.name[0] == '#') { _ch_hash_ok = false; _ch = -1; }
  if (_ch_hash_ok) _ch_hash = cd.channel.hash[0];
}
bool SarCore::setVar(const char* name, const char* value, bool& ok) {
  if (strncmp(name, "sar_", 4) != 0) return false;
  int v = atoi(value);
  ok = true;
  if (strcmp(name, "sar_id") == 0 && v >= 0 && v <= SAR_MAX_ID) _id = v;
  else if (strcmp(name, "sar_team") == 0 && v >= 0 && v <= SAR_MAX_ID) _team = v;
  else if (strcmp(name, "sar_ch") == 0 && v >= 0 && v < MAX_GROUP_CHANNELS) { _ch = v; refreshChannel(); }
  else if (strcmp(name, "sar_czuwak") == 0 && v >= 0 && v <= 60) _czuwak_min = v;   // minuty, 0 = wyłączony
  // 0.7.0: stan akcji z telefonu — radio pokazuje akcję od razu po połączeniu, bez czekania na ramkę AKCJA z eteru
  else if (strcmp(name, "sar_preset") == 0) { setPreset(0, "z telefonu"); return true; }   // 0.14.0: tryb SF9 usunięty — przyjmujemy tylko powrót na SF6 (stare aplikacje)
  else if (strcmp(name, "sar_frame") == 0) {   // 0.10.1: telefon przekazuje ramkę ZESPÓŁ / SEKTOR / NAZWA (base64url, jak w kanale) — radio, które dołączyło z telefonu, nie słyszało jej w eterze
    const char* q = value; if ((uint8_t) q[0] == 0xC2 && (uint8_t) q[1] == 0xA7) q += 2;
    uint8_t f[64]; int m = 0; uint32_t acc = 0; int bits = 0;
    for (; *q && m < (int) sizeof(f); q++) { const char* c = strchr(B64, *q); if (!c || !*c) break; acc = (acc << 6) | (uint32_t)(c - B64); bits += 6; if (bits >= 8) { bits -= 8; f[m++] = (acc >> bits) & 255; } }
    if (m < 4 || f[1] != 0 || !(f[0] == sar::TEAM || f[0] == sar::SECTOR || f[0] == sar::NAME || f[0] == sar::SECTOR_STATUS || f[0] == sar::TASK || f[0] == sar::REPORT)) { ok = false; return true; }
    _local_ms = millis(); if (!_local_ms) _local_ms = 1;
    onFrame(f, m, 0, true); return true;
  }
  else if (strcmp(name, "sar_name") == 0) { strncpy(_act_name, value, sizeof(_act_name) - 1); _act_name[sizeof(_act_name) - 1] = 0; return true; }   // 0.9.0: nazwa akcji z telefonu (tylko w pamięci)
  else if (strcmp(name, "sar_pos") == 0) {   // 0.11.0: „lat_e6,lon_e6,dokładność_m[,kurs_st]” — GPS telefonu co ~5 s; kurs -1 = nie wiadomo (stoi)
    char* e; long la = strtol(value, &e, 10); if (*e != ',') { ok = false; return true; }
    long lo = strtol(e + 1, &e, 10); if (*e != ',') { ok = false; return true; }
    long ac = strtol(e + 1, &e, 10); long cr = *e == ',' ? strtol(e + 1, &e, 10) : -1;
    if (la < -90000000L || la > 90000000L || lo < -180000000L || lo > 180000000L || (la == 0 && lo == 0) || ac < 0) { ok = false; return true; }
    _ph_lat = (int32_t) la; _ph_lon = (int32_t) lo; _ph_acc = ac > 9999 ? 9999 : (uint16_t) ac;
    _ph_crs = cr >= 0 && cr < 360 ? (int16_t) cr : -1; _ph_ms = millis(); if (!_ph_ms) _ph_ms = 1;
    return true;   // nic do zapisania we flashu
  }
  else if (strcmp(name, "sar_msg") == 0) {   // 0.12.0: wiadomość z czatu (doszła internetem) — do dziennika radia z dźwiękiem; bez odpowiedzi radiem
    if (!*value) { ok = false; return true; }
    logAdd(2, value); return true;
  }
  else if (strcmp(name, "sar_net") == 0) { _net_ok = v ? 1 : 0; _net_ms = millis(); return true; }   // 0.8.0: telefon ma kontakt z wozem przez internet (co 30 s)
  else if (strcmp(name, "sar_base") == 0) {   // „lat,lon” w stopniach (punkt bazowy, od niego liczone są pozycje i obrysy sektorów)
    const char* c = strchr(value, ',');
    if (!c) { ok = false; return true; }
    _pb_lat = (int32_t) lround(atof(value) * 1e6); _pb_lon = (int32_t) lround(atof(c + 1) * 1e6); _pb_ok = _pb_lat != 0 || _pb_lon != 0;
    if (_pb_ok && _action) { _base_lat = _pb_lat; _base_lon = _pb_lon; }
    return true;   // nic do zapisania we flashu
  }
  else if (strcmp(name, "sar_act") == 0) {   // „numer[,interwał s]”, 0 = telefon nie jest w akcji
    if (v <= 0) { if (_action) { _action = false; clearAction(); event("Koniec akcji"); logAdd(1, "Koniec akcji (telefon)"); } if (_preset) setPreset(0, "koniec akcji"); return true; }
    const char* c = strchr(value, ','); int iv = c ? atoi(c + 1) : 0;
    joinFromPhone((uint16_t) v, iv > 0 && iv < 256 ? (uint8_t) iv : 0);
    return true;
  }
  else if (strcmp(name, "sar_car") == 0) {   // początek klucza publicznego przekaźnika wozu (12 znaków hex), „0” = brak
    uint8_t k[6];
    if (strlen(value) >= 12 && mesh::Utils::fromHex(k, 6, value)) { if (!_car_pk_ok || memcmp(k, _car_pk, 6) != 0) { _car_lat = _car_lon = 0; _car_pos_ms = 0; } memcpy(_car_pk, k, 6); _car_pk_ok = true; }
    else { _car_pk_ok = false; _car_pos_ms = 0; }
  }
  else ok = false;
  if (ok) save();
  return true;
}
int SarCore::listVars(char* dest, int max) {
  int n = snprintf(dest, max, ",sar_id:%d,sar_ch:%d,sar_team:%d", _id == 255 ? -1 : _id, _ch, _team);
  return n < 0 ? 0 : n >= max ? max - 1 : n;   // snprintf zwraca długość bez obcięcia — nie wolno wyjść poza bufor
}

// 0.12.3: koniec akcji — sektor, obrys, zespół, zadanie, nazwa i dziennik znikają (radio jest czyste przed następną akcją)
void SarCore::clearAction() {
  _sector = 0; _sec_cls = 0; _sec_cn = 0; _poly_cnt = 0; _poly_no = 0; _outside = false; _out_hits = 0; _team = 0; _team_name[0] = 0;
  _task_no = 0; _task[0] = 0; _task_goal[0] = 0; _task_acked = false; _act_name[0] = 0; _sos.on = false; _rep.on = false;
  _msg_n = 0; _local_ms = 0; save();
}
void SarCore::joinFromPhone(uint16_t aid, uint8_t iv) {
  bool fresh = !_action || aid != _action_id;
  if (fresh && !_pb_ok && (_action_id != aid || (_base_lat == 0 && _base_lon == 0))) return;   // bez punktu bazowego pozycje byłyby liczone od zera — czekamy na sar_base albo ramkę AKCJA
  _action = true; _action_id = aid; _action_heard = millis();
  if (_pb_ok) { _base_lat = _pb_lat; _base_lon = _pb_lon; }
  if (iv) _interval = iv;
  if (fresh) {
    // 0.12.2: telefon wysyła zespół / sektor / zadanie zaraz po połączeniu — często PRZED „sar_act”. Nie kasujemy ich ani dziennika,
    // jeśli przyszły z telefonu w ostatnich 2 min (wcześniej „Przydział: sektor 3”, a chwilę potem „Brak sektora”).
    bool keep = _local_ms && millis() - _local_ms < 120000UL;
    if (!keep) { _sector = 0; _msg_n = 0; }
    _sos.on = false; _rep.on = false; _pos_at = 0; _car_ms = millis(); event("Akcja z telefonu — dołączono"); logAdd(1, "Akcja z telefonu — dołączono");
  }
}

// 0.10.0: tryb awaryjny SF9 — zmiana parametrów radia tylko w pamięci (ustawienia radia w telefonie/flash zostają SF6)
void SarCore::applyPreset(uint8_t p) {
  NodePrefs* np = the_mesh.getNodePrefs();
  if (p) radio_driver.setParams(SF9_FREQ, SF9_BW, SF9_SF, SF9_CR);
  else radio_driver.setParams(np->freq, np->bw, np->sf, np->cr);
}
void SarCore::setPreset(uint8_t p, const char* why) {
  p = 0; _sw_at = 0;   // 0.14.0: tryb SF9 usunięty (decyzja 15.12.2026 — zbyt ryzykowny); zostaje tylko powrót na SF6
  if (p == _preset) return;
  _preset = p; _p_heard = millis();
  if (p) _p9_rtc = the_mesh.getRTCClock()->getCurrentTime();
  applyPreset(p); save();
  char t[48]; snprintf(t, sizeof(t), "%s · %s", p ? "Tryb awaryjny SF9" : "Powrót na SF6", why); event(t); logAdd(1, t);
}

// ---------------- pomocnicze ----------------
bool SarCore::phone() { BaseSerialInterface* s = the_mesh.mpSerial(); return s && s->isConnected(); }
// pozycja: GPS telefonu (sar_pos, świeży i dokładny) ma pierwszeństwo — radio w kieszeni / plecaku często nie widzi nieba;
// bez telefonu albo po 20 s ciszy — własny GPS radia. sats zawsze z modułu radia (ekran ustawień).
#define PHONE_POS_TTL_MS 20000UL
#define PHONE_POS_MAX_ACC 50
bool SarCore::gps(int32_t& lat, int32_t& lon, int& sats) {
  LocationProvider* l = sensors.getLocationProvider();
  sats = l ? (int) l->satellitesCount() : 0;
  if (_ph_ms && millis() - _ph_ms < PHONE_POS_TTL_MS && _ph_acc <= PHONE_POS_MAX_ACC && phone()) {
    lat = _ph_lat; lon = _ph_lon; _src_phone = true; return true;
  }
  _src_phone = false;
  if (!l || !l->isValid()) return false;
  lat = l->getLatitude(); lon = l->getLongitude();
  return lat != 0 || lon != 0;
}
uint8_t SarCore::battPct() {
  int mv = the_mesh.mpBattMv();
  int p = (mv - 3300) * 100 / 900;   // 0.14.0 (audyt 2.1): ta sama skala co ekran radia — 0% przy 3,3 V (M1 wyłącza się przy 3,3 V)
  return p < 0 ? 0 : p > 100 ? 100 : p;
}
void SarCore::event(const char* t) { strncpy(_ev, t, sizeof(_ev) - 1); _ev[sizeof(_ev) - 1] = 0; _ev_on = true; }
bool SarCore::takeEvent(char* text, int sz) { if (!_ev_on) return false; strncpy(text, _ev, sz - 1); text[sz - 1] = 0; _ev_on = false; return true; }

static void w16(uint8_t* b, int& i, uint16_t v) { b[i++] = v & 255; b[i++] = v >> 8; }
static void w24(uint8_t* b, int& i, int32_t v) { uint32_t x = (uint32_t) v; b[i++] = x & 255; b[i++] = (x >> 8) & 255; b[i++] = (x >> 16) & 255; }
static int32_t r24(const uint8_t* b) { int32_t v = b[0] | (b[1] << 8) | (b[2] << 16); return v > 0x7FFFFF ? v - 0x1000000 : v; }
static int32_t r32(const uint8_t* b) { return (int32_t)((uint32_t)b[0] | ((uint32_t)b[1] << 8) | ((uint32_t)b[2] << 16) | ((uint32_t)b[3] << 24)); }
static int32_t clamp24(int32_t v) { return v > 0x7FFFFF ? 0x7FFFFF : v < -0x7FFFFF ? -0x7FFFFF : v; }

int SarCore::header(uint8_t* b, uint8_t type, uint16_t seq) { b[0] = type; b[1] = _id; b[2] = seq & 255; b[3] = seq >> 8; return 4; }
// pozycja wzgledem bazy akcji: 1e-5 stopnia na jednostke (baza i GPS w 1e-6)
int SarCore::putPos(uint8_t* b, int i, int32_t lat, int32_t lon) {
  w24(b, i, clamp24((lat - _base_lat) / 10)); w24(b, i, clamp24((lon - _base_lon) / 10));
  return i;
}
// 0.13.0: ramka idzie jako GRP_DATA (typ MESAR_DATA_TYPE), bez base64 i bez nazwy nadawcy.
// GRP_DATA nie ma znacznika czasu, a szyfr nie ma losowego elementu — ponowienie tej samej ramki byłoby bajt w bajt
// takie samo i sieć odrzuciłaby je jako duplikat (repeatery pamiętają 160 ostatnich pakietów, bez limitu czasu).
// Dlatego numer próby 0–63 idzie w dolnych 4 bitach typu danych (FF50–FF5F) i w bitach 6–7 bajtu typu ramki;
// odbiorca je zeruje, kolejne próby to dla niego ta sama ramka. SOS co 2 min powtórzy się bajt w bajt dopiero po 128 min.
bool SarCore::send(const uint8_t* f, int len) {
  if (_ch < 0 || _id > SAR_MAX_ID || len < 4 || len > 96) return false;
  uint8_t b[96]; memcpy(b, f, len); b[0] &= 0x3F;
  uint32_t h = 2166136261u; for (int i = 0; i < len; i++) { h ^= b[i]; h *= 16777619u; }
  unsigned long now = millis(); int k = -1;
  for (int i = 0; i < 8; i++) if (_tx_h[i] == h && now - _tx_ms[i] < 600000UL) { k = i; break; }
  uint8_t n = 0;
  if (k >= 0) { n = ++_tx_n[k]; _tx_ms[k] = now; }
  else { k = _tx_i++ & 7; _tx_h[k] = h; _tx_ms[k] = now; _tx_n[k] = 0; }
  b[0] |= ((n >> 4) & 3) << 6;
  airAdd(radio_driver.getEstAirtimeFor(len + 3 + 1 + CIPHER_MAC_SIZE + 2 + 16));   // 0.14.0: do bezpiecznika (z grubsza: nagłówek GRP_DATA, MAC, szyfrowanie blokami)
  return the_mesh.uiSendChannelData(_ch, MESAR_DATA_TYPE | (n & 15), b, len);
}

// ---------------- ramki wychodzace ----------------
bool SarCore::sendPos() {
  int32_t la, lo; int sats; if (!gps(la, lo, sats)) return false;
  uint8_t b[20]; int i = header(b, sar::POS, ++_seq);
  i = putPos(b, i, la, lo);
  LocationProvider* l = sensors.getLocationProvider();
  int16_t alt = l ? (int16_t)(l->getAltitude() / 1000) : 0;   // mm → m
  w16(b, i, (uint16_t) alt);
  b[i++] = sats >= 6 ? 5 : sats >= 4 ? 10 : 25;                 // dokladnosc (szacunek z liczby satelitow)
  b[i++] = battPct() & 127;
  uint8_t fl = 8;                                                 // RADIO_GPS
  if (abs(la - _pos_lat) + abs(lo - _pos_lon) > 300) fl |= 1;    // ruch (> ok. 20–30 m)
  if (_sos.on) fl |= 4;
  if (_sector) fl |= 2;
  b[i++] = fl; b[i++] = _sector;
  if (!send(b, i)) return false;
  _pos_lat = la; _pos_lon = lo; _pos_at = millis(); _pos_rtc = the_mesh.getRTCClock()->getCurrentTime();
  return true;
}
bool SarCore::sendReport(uint16_t seq, uint8_t code) {
  int32_t la = _base_lat, lo = _base_lon; int sats; gps(la, lo, sats);
  uint8_t b[16]; int i = header(b, sar::REPORT, seq);
  i = putPos(b, i, la, lo);
  b[i++] = code; b[i++] = (code == sar::GOING && _rep_ref) ? _rep_ref : _sector;
  return send(b, i);
}
bool SarCore::sendSos(uint16_t seq) { return sendSosReason(seq, _sos.code ? _sos.code : 1); }
bool SarCore::sendSosReason(uint16_t seq, uint8_t reason) {
  int32_t la = _base_lat, lo = _base_lon; int sats; gps(la, lo, sats);
  uint8_t b[12]; int i = header(b, sar::SOS, seq);
  i = putPos(b, i, la, lo);
  b[i++] = reason;   // przyczyna: 1 przycisk na radiu, 2 brak ruchu (czuwak)
  return send(b, i);
}

// ---------------- akcje z ekranu ----------------
bool SarCore::report(uint8_t code) {
  if (!_action || _id > SAR_MAX_ID) return false;
  uint16_t s = ++_seq;
  if (!sendReport(s, code)) return false;
  logSent(sar::REPORT, s, code, NULL);   // 0.11.1
  if (code < sar::ST_READY) _rep = { true, sar::REPORT, code, 1, 3, s, millis() + REP_EVERY_MS, REP_EVERY_MS, false, false };
  return true;
}
// --- ekran M1: „Przyjąłem”, „Idę”, niska bateria, wiadomości ---
// 0.11.1: dziennik „Wysłano: …” — meldunki z menu radia i z telefonu
static const char* repLabel(uint8_t c) {
  switch (c) {
    case 0x01: return "Sektor zakończony"; case 0x02: return "Miejsce niedostępne"; case 0x03: return "Znalezisko"; case 0x04: return "Potrzebuję wsparcia";
    case 0x05: return "ODNALEZIONO"; case 0x06: return "Wezwij do mnie"; case 0x07: return "Niska bateria"; case 0x08: return "Wszystko OK"; case 0x09: return "Idę na pomoc";
    case 0x10: return "Wiadomość"; case 0x20: return "W gotowości"; case 0x21: return "Sprawdzanie sektora"; case 0x22: return "Powrót"; case 0x23: return "Praca zakończona"; case 0x24: return "Przerwa";
    case 0x30: return "Znalezisko: odzież"; case 0x31: return "Znalezisko: przedmiot"; case 0x32: return "Znalezisko: ślady stóp"; case 0x33: return "Znalezisko: świadek";
    case 0x34: return "Znalezisko: wskazanie psa"; case 0x35: return "Znalezisko: ślady pobytu"; case 0x36: return "Znalezisko: inne";
  }
  return "Meldunek";
}
void SarCore::logSent(uint8_t type, uint16_t seq, uint8_t code, const char* txt) {
  if (seq == _sent_seq) return;   // ponowienie tej samej ramki
  _sent_seq = seq;
  char t[64];
  if (type == sar::SOS) snprintf(t, sizeof(t), "Wysłano: SOS");
  else if (type == sar::SOS_END) snprintf(t, sizeof(t), "Wysłano: koniec SOS");
  else if (txt && txt[0]) snprintf(t, sizeof(t), "Wysłano: %s · %s", repLabel(code), txt);
  else snprintf(t, sizeof(t), "Wysłano: %s", repLabel(code));
  logAdd(4, t);
}
void SarCore::onPhoneSent(uint8_t ch, const char* text, int len) {   // dawny format tekstowy („§…”) — zostaje tylko dla starych aplikacji
  if ((int) ch != _ch || len < 6) return;
  const char* q = text; const char* e = text + len;
  while (q + 1 < e && !((uint8_t) q[0] == 0xC2 && (uint8_t) q[1] == 0xA7)) q++;
  if (q + 1 >= e) return; q += 2;
  uint8_t f[64]; int m = 0; uint32_t acc = 0; int bits = 0;
  for (; q < e && *q && m < (int) sizeof(f); q++) { const char* c = strchr(B64, *q); if (!c || !*c) break; acc = (acc << 6) | (uint32_t)(c - B64); bits += 6; if (bits >= 8) { bits -= 8; f[m++] = (acc >> bits) & 255; } }
  onPhoneFrame(ch, f, m);
}
void SarCore::onPhoneData(uint8_t ch, uint16_t dt, const uint8_t* data, int len) {
  if (!MESAR_IS_DT(dt) || len < 4 || len > 64) return;
  uint8_t f[64]; memcpy(f, data, len); f[0] &= 0x3F;
  onPhoneFrame(ch, f, len);
}
void SarCore::onPhoneFrame(uint8_t ch, const uint8_t* f, int m) {
  if ((int) ch != _ch || m < 4 || f[1] != _id) return;
  uint16_t seq = f[2] | (f[3] << 8); const uint8_t* d = f + 4; int dl = m - 4;
  if (f[0] == sar::REPORT && dl >= 8) { char txt[40]; int tl = dl - 8; if (tl > (int) sizeof(txt) - 1) tl = sizeof(txt) - 1; memcpy(txt, d + 8, tl > 0 ? tl : 0); txt[tl > 0 ? tl : 0] = 0; logSent(sar::REPORT, seq, d[6], txt); }
  else if (f[0] == sar::SOS || f[0] == sar::SOS_END) logSent(f[0], seq, 0, NULL);
}
bool SarCore::reportRef(uint8_t code, uint8_t ref) { _rep_ref = ref; return report(code); }
bool SarCore::going() { return _sos_from ? reportRef(sar::GOING, _sos_from) : false; }
bool SarCore::lowBatt() { return report(sar::LOW_BATT); }
bool SarCore::getMsg(int i, Msg& m) { if (i < 0 || i >= _msg_n) return false; m = _msgs[i]; return true; }
void SarCore::logAdd(uint8_t kind, const char* text) {
  for (int i = SAR_LOG_N - 1; i > 0; i--) _msgs[i] = _msgs[i - 1];
  if (_msg_n < SAR_LOG_N) _msg_n++;
  strncpy(_msgs[0].text, text ? text : "", sizeof(_msgs[0].text) - 1); _msgs[0].text[sizeof(_msgs[0].text) - 1] = 0;
  _msgs[0].rtc = the_mesh.getRTCClock()->getCurrentTime(); _msgs[0].acked = false; _msgs[0].kind = kind; _msgs[0].seq = 0; _log_seq++;
}
bool SarCore::ackMsg(int i) {
  if (i < 0 || i >= _msg_n || _msgs[i].acked || (_msgs[i].kind != 0 && _msgs[i].kind != 3)) return false;
  if (_msgs[i].kind == 3) {   // 0.11.0: zadanie — potwierdzenie ramki ZADANIE do dowódcy
    uint8_t b[8]; int k = header(b, sar::ACK, ++_seq); b[k++] = 0; w16(b, k, _msgs[i].seq);
    if (!send(b, k)) return false;
    _msgs[i].acked = true; _task_acked = true; return true;
  }
  if (!report(sar::OK)) return false; _msgs[i].acked = true; return true;
}
// --- pozycja wozu z advertu przekaźnika (MeshCore 1.19: repeater z GPS i „advert.loc share”) ---
void SarCore::onAdvert(const uint8_t* pk, int32_t lat, int32_t lon) {
  if (!_car_pk_ok || memcmp(pk, _car_pk, 6) != 0 || (lat == 0 && lon == 0)) return;
  _car_lat = lat; _car_lon = lon; _car_pos_ms = millis(); if (!_car_pos_ms) _car_pos_ms = 1;
}
// --- kierunek marszu: z kolejnych pozycji GPS (radio nie ma kompasu). Po przejściu 10 m liczymy kurs; po 30 s bez ruchu kurs jest nieważny ---
void SarCore::headingLoop(unsigned long now) {
  if (now - _hd_poll < 2000UL) return;
  _hd_poll = now;
  int32_t la, lo; int sats;
  if (!gps(la, lo, sats) || (!_src_phone && sats < 5)) { _hd_ref = false; return; }
  if (_src_phone && _ph_crs >= 0) {   // telefon podaje kurs (w ruchu) — bierzemy go wprost
    _hd_deg = (uint16_t) _ph_crs; _hd_at = now ? now : 1; _hd_lat = la; _hd_lon = lo; _hd_ref = true; return;
  }
  if (!_hd_ref) { _hd_lat = la; _hd_lon = lo; _hd_ref = true; return; }
  float c = cosf((float) la * 1e-6f * 0.0174533f);
  float de = (float)(lo - _hd_lon) * 0.11132f * c, dn = (float)(la - _hd_lat) * 0.11132f;   // metry
  if (de * de + dn * dn >= 100.0f) {
    _hd_deg = (uint16_t)((int)(atan2f(de, dn) * 57.2958f + 360.0f) % 360); _hd_at = now ? now : 1;
    _hd_lat = la; _hd_lon = lo;
  }
}
// --- discover: pytanie zero-hop o przekaźniki; odpowiedzi zbierane przez 60 s ---
bool SarCore::discover() {
  uint8_t d[10]; d[0] = 0x80; d[1] = (1 << 2);   // CTL_TYPE_NODE_DISCOVER_REQ, filtr: repeatery
  the_mesh.mpRandom(&d[2], 4); memcpy(&_disc_tag, &d[2], 4); if (!_disc_tag) _disc_tag = 1;
  memcpy(&d[2], &_disc_tag, 4);
  uint32_t since = 0; memcpy(&d[6], &since, 4);
  if (!the_mesh.mpSendDiscover(d, sizeof(d))) { _disc_tag = 0; return false; }
  _rpt_n = 0; _disc_ms = millis(); _disc_rtc = the_mesh.getRTCClock()->getCurrentTime();
  return true;
}
bool SarCore::onControl(const mesh::Packet* pkt, int8_t snr_x4) {
  if (!_disc_tag || pkt->payload_len < 6 + 4 || (pkt->payload[0] & 0xF0) != 0x90) return false;
  uint32_t tag; memcpy(&tag, &pkt->payload[2], 4);
  if (tag != _disc_tag) return false;
  const uint8_t* pk = &pkt->payload[6];
  _link_snr = snr_x4; _link_ms = millis();
  // na liście tylko przekaźniki MeSAR (nazwa z kontaktów radia); SNR łącza liczy się z każdej odpowiedzi
  ContactInfo* ci = pkt->payload_len >= 6 + PUB_KEY_SIZE ? the_mesh.lookupContactByPubKey(pk, PUB_KEY_SIZE) : the_mesh.lookupContactByPubKey(pk, 8);
  if (!ci || !hasMesar(ci->name)) return true;
  int k = -1;
  for (int i = 0; i < _rpt_n; i++) if (memcmp(_rpt[i].pk, pk, 4) == 0) k = i;
  if (k < 0) { if (_rpt_n < 4) k = _rpt_n++; else { k = 0; for (int i = 1; i < 4; i++) if (_rpt[i].snr_x4 < _rpt[k].snr_x4) k = i; if (_rpt[k].snr_x4 >= snr_x4) return true; } }
  memcpy(_rpt[k].pk, pk, 4); _rpt[k].snr_x4 = snr_x4;
  strncpy(_rpt[k].name, ci->name, sizeof(_rpt[k].name) - 1); _rpt[k].name[sizeof(_rpt[k].name) - 1] = 0;
  return true;
}
int SarCore::getRpts(Rpt* dest, int max) {
  int n = _rpt_n < max ? _rpt_n : max; uint8_t idx[4] = { 0, 1, 2, 3 };
  for (int i = 0; i < _rpt_n; i++) for (int j = i + 1; j < _rpt_n; j++) if (_rpt[idx[j]].snr_x4 > _rpt[idx[i]].snr_x4) { uint8_t t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
  for (int i = 0; i < n; i++) dest[i] = _rpt[idx[i]];
  return n;
}
bool SarCore::setStatus(uint8_t code) {
  if (!report(code)) return false;
  _status = code; save();
  _rep = { true, sar::REPORT, code, 1, 3, _seq, millis() + REP_EVERY_MS, REP_EVERY_MS, false, false };
  return true;
}
bool SarCore::sos() {
  if (_id > SAR_MAX_ID || _ch < 0) return false;
  if (!_action) { _base_lat = 0; _base_lon = 0; }   // bez akcji: pozycja liczona od 0 (aplikacja dowodcy jej nie odczyta) — dlatego wymagamy akcji
  if (!_action) return false;
  uint16_t s = ++_seq;
  if (!sendSosReason(s, 1)) return false;   // 0.14.0 (audyt 2.2): ręczne SOS zawsze z przyczyną 1, także po SOS z czuwaka
  _sos = { true, sar::SOS, 1, 1, 255, s, millis() + SOS_EVERY_MS, SOS_EVERY_MS, false, false };
  _sos_rtc = the_mesh.getRTCClock()->getCurrentTime();
  return true;
}
bool SarCore::cancelSos() {
  if (!_sos.on) return false;
  uint8_t b[6]; int i = header(b, sar::SOS_END, ++_seq); b[i++] = _id;
  send(b, i);
  _sos.on = false; _sos.code = 0;
  return true;
}

// ---------------- odbior ----------------
bool SarCore::onChannelText(int idx, const char* text, float snr) {
  // tekst kanalu ma postac „Nadawca: tresc”
  const char* p = strstr(text, ": ");
  p = p ? p + 2 : text;
  if ((uint8_t)p[0] != 0xC2 || (uint8_t)p[1] != 0xA7) return false;
  if (idx != _ch) return true;
  _link_snr = (int8_t)(snr * 4); _link_ms = millis();   // łącze: SNR ostatniego pakietu SAR (ostatni skok)
  _p_heard = millis();   // 0.10.0: cisza na SF9 liczona od ostatniego pakietu akcji
  p += 2;
  uint8_t f[128]; int n = 0; uint32_t acc = 0; int bits = 0;
  for (; *p && n < (int) sizeof(f); p++) {
    const char* q = strchr(B64, *p); if (!q || !*q) return true;
    acc = (acc << 6) | (uint32_t)(q - B64); bits += 6;
    if (bits >= 8) { bits -= 8; f[n++] = (acc >> bits) & 255; }
  }
  if (n >= 4) onFrame(f, n, snr);
  return true;
}
bool SarCore::onChannelData(int idx, uint16_t dt, const uint8_t* data, int len, float snr) {
  if (!MESAR_IS_DT(dt)) return false;
  if (idx != _ch || len < 4 || len > 128) return true;   // 0.15.0: do 128 B — podpisana AKCJA ma 86 B
  _link_snr = (int8_t)(snr * 4); _link_ms = millis();   // łącze: SNR ostatniego pakietu SAR (ostatni skok)
  _p_heard = millis();   // cisza na SF9 liczona od ostatniego pakietu akcji
  uint8_t f[128]; memcpy(f, data, len); f[0] &= 0x3F;   // bez numeru próby
  onFrame(f, len, snr);
  return true;
}
// 0.15.0: podpis Ed25519 dowództwa: [ramka][czas u32 LE][podpis 64 B]; podpisana treść = ramka (bity próby wyzerowane) + czas.
// Odrzuca: zły podpis, czas starszy niż ostatnia przyjęta ramka (powtórka), czas ±15 min od zegara radia (gdy zegar jest ustawiony).
// 0.15.2 (20.12.2026): wynik 0 = przyjęta, 1 = bez podpisu, 2 = zły podpis, 3 = stara ramka (powtórka albo zegar radia do przodu).
// Zegar radia DO TYŁU (radio bez GPS i telefonu po restarcie) nie blokuje już akcji: ważnie podpisana ramka z czasem późniejszym niż zegar radia
// jest przyjmowana i ustawia zegar radia (zegar i tak nigdy się nie cofa). Powtórki dalej odpadają: czas nie może być starszy niż ostatnia przyjęta ramka.
int SarCore::cmdVerify(const uint8_t* f, int n) {
  if (n < 4 + 4 + 64) return 1;
  int m = n - 64;
  if (!ed25519_verify(f + m, f, m, MESAR_CMD_PUB)) return 2;
  uint32_t t = (uint32_t) f[m - 4] | ((uint32_t) f[m - 3] << 8) | ((uint32_t) f[m - 2] << 16) | ((uint32_t) f[m - 1] << 24);
  uint32_t now = the_mesh.getRTCClock()->getCurrentTime();
  if (t < _cmd_t) return 3;
  if (now > 1735689600UL && t + 900UL < now) return 3;
  if (t > 1735689600UL && t > now + 900UL) the_mesh.getRTCClock()->setCurrentTime(t);
  _cmd_t = t; _cmd_ok_ms = millis();
  return 0;
}
void SarCore::onFrame(const uint8_t* f, int n, float snr, bool local) {
  uint8_t type = f[0], from = f[1]; uint16_t seq = f[2] | (f[3] << 8);
  if (!local) { _rx_type = type & 0x3F; _rx_type_ms = millis(); }   // 0.14.0: dla bezpiecznika przekazywania (ta sama ramka zaraz idzie do shouldForward)
  if (from == _id && type != sar::ACTION) return;                 // wlasne echo
  // 0.15.0: AKCJA z eteru (start, punkt bazowy, koniec) tylko z ważnym podpisem dowództwa; z telefonu (Bluetooth) bez podpisu
  uint32_t key = ((uint32_t) from << 16) | seq | ((uint32_t) type << 24);
  for (int i = 0; i < 32; i++) if (_seen[i] == key) return;
  if (type == sar::ACTION && !local && MESAR_CMD_KEY_ON) {
    // 0.15.2: ta sama odrzucona ramka (powtórzenia dowódcy, kopie z przekaźników) nie jest liczona drugi raz — sprawdzenie podpisu trwa i blokowało przyciski
    uint32_t rk = key ^ ((uint32_t) n << 8);
    for (int i = 0; i < 4; i++) if (_rej_key[i] == rk && _rej_ms[i] && millis() - _rej_ms[i] < 300000UL) return;
    /* 0.15.5 (21.12.2026): podpis NIE jest już sprawdzany tutaj, w głębi odbioru pakietu. Radio ratownika (nRF52) po odebraniu podpisanej
       AKCJI zawieszało się — ekran stał, radio nie odbierało i nie nadawało (dziennik pusty, brak advertu i odpowiedzi na ping).
       Sprawdzenie Ed25519 potrzebuje dużo stosu, a tu jesteśmy kilka funkcji w głąb z buforami pakietu. Ramka czeka w _pend,
       a podpis liczy pętla główna (loop → actionVerifyLoop), z płytkiego stosu — tak samo jak mesh sprawdza adverty. */
    if (!_verified) { if (!_pend_n && n <= (int) sizeof(_pend)) { memcpy(_pend, f, n); _pend_n = n; _pend_snr = snr; } return; }
  }
  _seen[_seen_i++ & 31] = key;
  if (from == 0 && !local) { _car_heard = the_mesh.getRTCClock()->getCurrentTime(); _car_snr = (int8_t)(snr * 4); _car_ms = millis(); }
  const uint8_t* d = f + 4; int dl = n - 4;
  switch (type) {
    case sar::ACTION: {
      if (dl < 12) return;
      uint16_t aid = d[0] | (d[1] << 8);
      uint8_t flags = d[11];
      if (flags & 2) { if (_action && aid == _action_id) { _action = false; clearAction(); event("Akcja zakończona"); logAdd(1, "Dowódca zakończył akcję"); if (_preset) setPreset(0, "koniec akcji"); } return; }
      bool fresh = !_action || aid != _action_id;
      _action = true; _action_id = aid; _base_lat = r32(d + 2); _base_lon = r32(d + 6); _interval = d[10] ? d[10] : 60;
      _action_heard = millis();
      if (fresh) { bool keep = _local_ms && millis() - _local_ms < 120000UL; if (!keep) { _sector = 0; _msg_n = 0; _act_name[0] = 0; } _sos.on = false; _rep.on = false; _pos_at = 0; _car_ms = millis(); event("Nowa akcja — dołączono"); logAdd(1, "Nowa akcja — dołączono"); }   // 0.12.2: nie kasuj sektora z telefonu
      break;
    }
    case sar::ACK:
      if (dl >= 3 && d[0] == _id) {
        uint16_t s = d[1] | (d[2] << 8);
        if (_sos.on && s == _sos.seq && !_sos.acked) { _sos.acked = true; _sos.every = SOS_ACKED_MS; _sos.next = millis() + SOS_ACKED_MS; event("Dowódca przyjął SOS"); }
        else if (_rep.on && s == _rep.seq) { _rep.on = false; _rep.acked = true; event("Dowódca potwierdził"); }
      }
      break;
    case sar::TASK:   // 0.11.0: zadanie dla sektora: nr, rodzaj, priorytet, godzina powrotu (255 = brak), cel
      if (from == 0 && dl >= 5 && d[0] && d[0] == _sector) {
        static const char* KIND[4] = { "Szybkie", "Szczegółowe", "Wzdłuż linii", "Punkt / obiekt" };
        char t[40], goal[24]; int gl = dl - 5; if (gl > (int) sizeof(goal) - 1) gl = sizeof(goal) - 1; memcpy(goal, d + 5, gl > 0 ? gl : 0); goal[gl > 0 ? gl : 0] = 0;
        if (d[3] != 255) snprintf(t, sizeof(t), "%s · powrót %02d:%02d", KIND[d[1] & 3], d[3], d[4]); else snprintf(t, sizeof(t), "%s", KIND[d[1] & 3]);
        bool same = _task_no == d[0] && strcmp(t, _task) == 0 && strcmp(goal, _task_goal) == 0;
        if (same) { for (int i = 0; i < _msg_n; i++) if (_msgs[i].kind == 3) { _msgs[i].seq = seq; break; } break; }   // ponowienie od dowódcy: ten sam wpis, nowy numer do potwierdzenia
        _task_no = d[0]; strcpy(_task, t); strcpy(_task_goal, goal); _task_acked = false;
        char full[64]; snprintf(full, sizeof(full), "S-%02d: %s%s%s", d[0], t, goal[0] ? " · " : "", goal);
        logAdd(3, full); _msgs[0].seq = seq;
        char ev[48]; snprintf(ev, sizeof(ev), "Zadanie S-%02d · %s", d[0], t); event(ev);
      }
      break;
    case sar::NAME:   // 0.10.1: nazwa akcji od dowódcy; 0.12.3: najpierw numer akcji (u16) — nazwa innej akcji nie nadpisuje bieżącej
      if (from == 0 && dl > 2 && _action && (uint16_t)(d[0] | (d[1] << 8)) == _action_id) { int k = dl - 2 < (int) sizeof(_act_name) - 1 ? dl - 2 : (int) sizeof(_act_name) - 1; memcpy(_act_name, d + 2, k); _act_name[k] = 0; }
      break;
    case sar::PRESET:   // 0.10.0: dowódca przełącza preset: 0 = SF6, 1 = SF9; d[1] = za ile sekund (wszyscy razem)
      if (from == 0 && dl >= 1 && d[0] == 0 && _preset) setPreset(0, "od dowódcy");   // 0.14.0: SF9 usunięty — ramka może tylko przywrócić SF6
      break;
    case sar::PING:   // 0.15.4: na ping dowódcy radio dodatkowo rozgłasza się advertem (także radio BEZ numeru — wtedy to jedyny znak życia)
      if (dl >= 3 && (d[0] == 255 || d[0] == _id) && !_adv_at) _adv_at = millis() + ((_id >= 1 && _id <= SAR_MAX_ID) ? 22000UL + random(0, 6000) : random(1000, 9000)) + 1;
      // 0.8.0: dowódca sprawdza zasięg radiowy — odpowiada samo radio (także gdy telefon jest połączony)
      if (dl >= 3 && _id >= 1 && _id <= SAR_MAX_ID && (d[0] == _id || d[0] == 255)) {
        _pong_nonce = d[1] | (d[2] << 8); _pong_snr = (int8_t)(snr * 4);
        _pong_at = millis() + (d[0] == 255 ? (unsigned long)(_id % 20) * 1000UL + random(0, 800) : random(100, 600)) + 1;   // do wszystkich: po kolei, żeby się nie zderzyć
      }
      break;
    case sar::APEL:
      if (dl >= 1 && !phone() && _id >= 1 && _id <= SAR_MAX_ID) { _apel_no = d[0]; _apel_at = millis() + (unsigned long)(_id % 20) * 3000UL + random(0, 2000); }   // okno odpowiedzi jak w aplikacji
      break;
    case sar::SOS_END:
      if (dl >= 1 && d[0] == _id) { _sos.on = false; event("SOS odwołane"); }
      if (dl >= 1 && d[0] == _sos_from) { _sos_from = 0; event("SOS zakończone"); }
      break;
    case sar::SOS:   // SOS innego ratownika: zapamiętaj pozycję — kierunek i odległość liczy geoLoop
      if (from != _id && from != 0 && dl >= 6) {
        _sos_lat = _base_lat + r24(d) * 10; _sos_lon = _base_lon + r24(d + 3) * 10;
        bool fresh = _sos_from != from; _sos_from = from; _sos_at = millis();
        if (fresh) _sos_warn = 0;
      }
      break;
    case sar::SECTOR:
      // protokół 0.2: bajt 1 = numer zespołu, któremu przydzielono sektor
      if (dl >= 2 && _team && d[1] == _team) {
        // 0.14.1: po obrysie 2 bajty: rodzaj i numer w rodzaju (A-01, DRON-01…) — starsze aplikacje ich nie wysyłają
        int npr = dl >= 3 ? d[2] : 0, off = 3 + npr * 4;
        uint8_t cls = 0, cn = 0; if (npr && dl >= off + 2 && d[off] <= 5) { cls = d[off]; cn = d[off + 1]; }
        bool chg = _sector != d[0] || _sec_cls != cls || _sec_cn != cn;
        _sector = d[0]; _sec_cls = cls; _sec_cn = cn;
        if (chg) { char l[10], t[40]; secLabel(l, sizeof(l), false); snprintf(t, sizeof(t), "Przydział: sektor %s", l); event(t); logAdd(1, t); }
        // obrys: n punktów, każdy i16 wschód, i16 północ (jednostka 5 m) względem bazy akcji
        int np = npr; if (np > 20) np = 20;   // 20.12.2026: do 20 narożników (było 10)
        if (np >= 3 && dl >= 3 + np * 4) {
          for (int k = 0; k < np; k++) { const uint8_t* q = d + 3 + k * 4; _poly_e[k] = (int16_t)(q[0] | (q[1] << 8)); _poly_n[k] = (int16_t)(q[2] | (q[3] << 8)); }
          _poly_cnt = np; _poly_no = d[0]; _outside = false; _out_hits = 0;
        }
      }
      else if (dl >= 2 && d[0] == _sector && d[1] != _team) { _sector = 0; _sec_cls = 0; _sec_cn = 0; _poly_cnt = 0; _outside = false; }
      break;
    case sar::TEAM:   // nr, rodzaj, nawigator, k, numery[k], nazwa
      if (dl >= 4 && from == 0) {
        int k = d[3]; bool in = false;
        for (int i = 0; i < k && 4 + i < dl; i++) if (d[4 + i] == _id) in = true;
        if (in) { int nl = dl - 4 - k; if (nl < 0) nl = 0; if (nl > (int) sizeof(_team_name) - 1) nl = sizeof(_team_name) - 1; memcpy(_team_name, d + 4 + k, nl); _team_name[nl] = 0; }   // 0.9.0
        if (in && _team != d[0]) { _team = d[0]; save(); char t[32]; snprintf(t, sizeof(t), "Zespół %d%s", d[0], d[2] == _id ? " (nawigator)" : ""); event(t); logAdd(1, t); }
        else if (!in && _team == d[0]) { _team = 0; _sector = 0; _team_name[0] = 0; save(); event("Wypisano z zespołu"); logAdd(1, "Wypisano z zespołu"); }
      }
      break;
    case sar::REPORT:
      if (from == 0 && dl >= 8 && d[6] == sar::TEXT) {
        char full[64]; int fl = dl - 8; if (fl > (int) sizeof(full) - 1) fl = sizeof(full) - 1;
        memcpy(full, d + 8, fl); full[fl] = 0;
        strncpy(_msg, full, sizeof(_msg) - 1); _msg[sizeof(_msg) - 1] = 0;   // skrót na ekran główny
        logAdd(local ? 4 : 0, full);   // 0.12.0: z telefonu (doszło internetem) — bez „Przyjąłem” radiem, potwierdza telefon
        char t[40]; snprintf(t, sizeof(t), "Dowódca: %s", _msg); event(t);
      }
      break;
  }
}
// 0.14.1: nazwa sektora jak w aplikacji (sarproto.js secLabel / secShort)
void SarCore::secLabel(char* d, int n, bool shrt) {
  static const char* const CLS[] = { "S", "A", "Q", "DRON", "P", "W" };
  if (!_sector) { d[0] = 0; return; }
  uint8_t c = _sec_cls <= 5 ? _sec_cls : 0, k = c && _sec_cn ? _sec_cn : _sector;
  if (shrt) snprintf(d, n, "%s%u", c == 3 ? "D" : CLS[c], k); else snprintf(d, n, "%s-%02u", CLS[c], k);
}
// przekazywanie: w trakcie akcji tylko pakiety kanalu akcji (floodem)
bool SarCore::shouldForward(const mesh::Packet* packet) {
  if (!_action || !_ch_hash_ok || !packet->isRouteFlood()) return false;
  uint8_t t = packet->getPayloadType();
  if (t != PAYLOAD_TYPE_GRP_TXT && t != PAYLOAD_TYPE_GRP_DATA) return false;
  if (!(packet->payload_len > 0 && packet->payload[0] == _ch_hash)) return false;
  // 0.14.0 (audyt 4.2, PROTOKOL-SAR rozdz. 4 pkt 6): bezpiecznik — przy własnym nadawaniu > 6% w ostatniej godzinie
  // radio nie przekazuje cudzych POZYCJI; meldunki, SOS, zadania i polecenia przekazuje zawsze
  uint32_t air = radio_driver.getEstAirtimeFor(packet->getPathByteLen() + packet->payload_len + 2);
  if (_rx_type == sar::POS && millis() - _rx_type_ms < 300 && airUsed() + air > AIR_FUSE_MS) { _fuse_drop++; return false; }
  airAdd(air);
  return true;
}
// czas własnego nadawania: 60 kubełków po minucie (ms)
void SarCore::airAdd(uint32_t ms) {
  uint32_t m = millis() / 60000UL;
  if (m != _air_min) { uint32_t gap = m - _air_min; for (uint32_t i = 1; i <= gap && i <= 60; i++) _air[(_air_min + i) % 60] = 0; _air_min = m; }
  _air[m % 60] += ms;
}
uint32_t SarCore::airUsed() { airAdd(0); uint32_t s = 0; for (int i = 0; i < 60; i++) s += _air[i]; return s; }

// ---------------- petla ----------------
// 0.15.5: sprawdzenie podpisu AKCJI z pętli głównej (patrz onFrame)
void SarCore::actionVerifyLoop() {
  if (!_pend_n) return;
  static uint8_t vb[128]; int n = _pend_n; memcpy(vb, _pend, n); _pend_n = 0;
  uint8_t type = vb[0], from = vb[1]; uint16_t seq = vb[2] | (vb[3] << 8);
  uint32_t rk = (((uint32_t) from << 16) | seq | ((uint32_t) type << 24)) ^ ((uint32_t) n << 8);
  int why = cmdVerify(vb, n);
  if (why) {
    _rej_key[_rej_i & 3] = rk; _rej_ms[_rej_i & 3] = millis() ? millis() : 1; _rej_i++;
    // ramka bez podpisu obok ważnej podpisanej (tryb zgodności ze starszymi radiami u dowódcy) to nie błąd — bez wpisu
    bool cicho = why == 1 && _cmd_ok_ms && millis() - _cmd_ok_ms < 900000UL;
    if (!cicho && (!_cmd_rej_ms || millis() - _cmd_rej_ms > 600000UL)) { _cmd_rej_ms = millis();
      logAdd(1, why == 1 ? "Odrzucono AKCJA bez podpisu dowództwa" : why == 2 ? "Odrzucono AKCJA: zły podpis dowództwa" : "Odrzucono AKCJA: stary czas podpisu (sprawdź zegar radia)"); }
    return;
  }
  _verified = true; onFrame(vb, n, _pend_snr); _verified = false;
}
void SarCore::loop() {
  actionVerifyLoop();   // 0.15.6: PRZED odczytem czasu — w 0.15.5 akcja przyjęta tutaj miała _action_heard późniejsze niż `now`, różnica „przekręcała się” i akcja od razu wygasała (ekran: „Nowa akcja — dołączono”, a obok „Brak akcji”)
  unsigned long now = millis();
  headingLoop(now);
  // 0.10.0: SF9 — po restarcie (zostaje, gdy przełączenie < 2 h temu), zaplanowane przełączenie, powrót po 10 min ciszy
  if (_p_boot) {
    _p_boot = false;
    uint32_t r = the_mesh.getRTCClock()->getCurrentTime();
    (void) r; if (_preset) { _preset = 0; save(); }   // 0.14.0: zawsze start na SF6 (ustawienia radia z flash), zapisany SF9 kasujemy
  }
  if (_sw_at && (long)(now - _sw_at) >= 0) { _sw_at = 0; setPreset(_sw_to, "od dowódcy"); }
  if (_preset && now - _p_heard > SF9_SILENCE_MS) setPreset(0, "10 min ciszy na SF9");
  if (_action && (long)(now - _action_heard) > (long) ACTION_TTL_MS) { _action = false; if (_preset) setPreset(0, "koniec akcji"); }
  /* 0.15.6 (21.12.2026): advert, zgłoszenie po włączeniu i odpowiedź na PING działają także BEZ akcji. Do 0.15.5 stały za bramką
     „brak akcji → koniec”, więc radio bez akcji nie nadawało nic: nie było go u przekaźnika i nie odpowiadało na ping. */
  // 0.15.4: advert (0 skoków) 12 s po włączeniu, po pingu dowódcy i co 15 min — radio MeSAR widać u przekaźnika wozu i w sieci tak jak zwykłego companiona,
  // także gdy nie ma jeszcze numeru ani akcji. Wcześniej radio MeSAR nie rozgłaszało się samo wcale.
  if (!_adv_boot && now > 12000UL) { _adv_boot = true; if (!_adv_at) _adv_at = now + random(0, 3000) + 1; }
  if (!_adv_at && _adv_ms && now - _adv_ms > 900000UL) _adv_at = now + random(0, 5000) + 1;
  if (_adv_at && (long)(now - _adv_at) >= 0) { _adv_at = 0; _adv_ms = now ? now : 1; airAdd(radio_driver.getEstAirtimeFor(120)); the_mesh.advert(); }
  // 0.15.3: po włączeniu radio samo zgłasza się bazie (PONG z numerem 0xFFFF = „jestem włączony”) — baza widzi je bez akcji i bez telefonu
  if (!_boot_hi && now > 20000UL && _id >= 1 && _id <= SAR_MAX_ID) { _boot_hi = true; if (!_pong_at) { _pong_nonce = 0xFFFF; _pong_snr = 0; _pong_at = now + (unsigned long)(_id % 20) * 500UL + random(0, 2000) + 1; } }
  // odpowiedź na PING (0.8.0): numer pingu, SNR pingu u nas, bateria
  if (_pong_at && (long)(now - _pong_at) >= 0) {
    _pong_at = 0;
    uint8_t b[10]; int i = header(b, sar::PONG, ++_seq); w16(b, i, _pong_nonce); b[i++] = (uint8_t) _pong_snr; b[i++] = battPct(); b[i++] = _preset;   // 0.10.0: preset radia
    send(b, i);
  }
  if (!_action || _id > SAR_MAX_ID) return;   // dalej: tylko w trakcie akcji
  // pozycja z GPS radia, gdy telefon nie jest polaczony (telefon wysyla ja sam)
  if (_id >= 1 && !phone()) {
    unsigned long iv = (unsigned long) (_ui[1] ? _ui[1] * 5 : _interval) * 1000UL;   // odstęp z ustawień radia albo od dowódcy
    int32_t la, lo; int sats;
    if (gps(la, lo, sats)) {
      bool moved = abs(la - _pos_lat) + abs(lo - _pos_lon) > 300;
      if (_pos_at == 0 || now - _pos_at >= iv * 3 || (now - _pos_at >= iv && moved)) sendPos();
    }
  }
  geoLoop(now);
  // discover: po 5 min bez pakietów od dowódcy pytamy o przekaźniki, co 5 min, aż łączność wróci
  if (_disc_tag && now - _disc_ms > 60000UL) _disc_tag = 0;
  if (_id >= 1 && now - _car_ms > 300000UL && (!_disc_ms || now - _disc_ms > 300000UL)) discover();
  // odpowiedz na apel
  if (_apel_at && (long)(now - _apel_at) >= 0) {
    _apel_at = 0;
    int32_t la = _base_lat, lo = _base_lon; int sats; gps(la, lo, sats);
    uint8_t b[16]; int i = header(b, sar::APEL_REPLY, ++_seq); b[i++] = _apel_no; i = putPos(b, i, la, lo); b[i++] = battPct();
    send(b, i);
  }
  // ponawianie meldunku i SOS
  if (_rep.on && (long)(now - _rep.next) >= 0) {
    if (_rep.tries >= _rep.max) { _rep.on = false; _rep.failed = true; event("Brak potwierdzenia meldunku"); }
    else { _rep.tries++; sendReport(_rep.seq, _rep.code); _rep.next = now + _rep.every; }
  }
  if (_sos.on && (long)(now - _sos.next) >= 0) { _sos.tries++; sendSos(_sos.seq); _sos.next = now + _sos.every; }
}

// ---------------- ostrzeżenia liczone w radiu ----------------
void SarCore::poke() { _poke_at = millis(); if (_cz_ask) { _cz_ask = 0; event("Czuwak: OK"); } }
const char* SarCore::dir8(int b) { static const char* D[8] = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" }; return D[((b + 22) % 360) / 45]; }
void SarCore::toLocal(int32_t la, int32_t lo, float& e, float& n) {
  float c = cosf((float)_base_lat * 1e-6f * 0.0174533f);
  e = (float)(lo - _base_lon) * 1e-6f * 111320.0f * c; n = (float)(la - _base_lat) * 1e-6f * 111320.0f;
}
static float segDist(float px, float py, float ax, float ay, float bx, float by, float* ox = NULL, float* oy = NULL) {
  float dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l > 0 ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
  if (t < 0) t = 0; if (t > 1) t = 1;
  float x = ax + t * dx - px, y = ay + t * dy - py;
  if (ox) { *ox = x; *oy = y; }   // wektor do najbliższego punktu krawędzi (wschód, północ)
  return sqrtf(x * x + y * y);
}
void SarCore::geoLoop(unsigned long now) {
  if (now - _geo_at < 15000UL) {   // co 15 s; czuwak odlicza co sekundę
    if (_cz_ask) { long left = 60000L - (long)(now - _cz_ask); if (left <= 0) { _cz_ask = 0; if (!_sos.on) { uint16_t s = ++_seq; if (sendSosReason(s, 2)) { _sos = { true, sar::SOS, 2, 1, 255, s, now + SOS_EVERY_MS, SOS_EVERY_MS, false, false }; _sos_rtc = the_mesh.getRTCClock()->getCurrentTime(); event("SOS wysłane: brak ruchu"); } } } }
    return;
  }
  _geo_at = now;
  int32_t la, lo; int sats;
  if (_id < 1 || _id > SAR_MAX_ID || !gps(la, lo, sats)) return;
  float pe, pn; toLocal(la, lo, pe, pn);
  // 1) poza sektorem: punkt poza wielokątem i dalej niż 50 m od krawędzi — dwa pomiary z rzędu; przypomnienie co 5 min
  if (!(_sector && _poly_cnt >= 3 && _poly_no == _sector)) _sec_known = false;
  if (_sector && _poly_cnt >= 3 && _poly_no == _sector) {
    bool in = false; float dmin = 1e9f;
    for (int i = 0, j = _poly_cnt - 1; i < _poly_cnt; j = i++) {
      float xi = _poly_e[i] * 5.0f, yi = _poly_n[i] * 5.0f, xj = _poly_e[j] * 5.0f, yj = _poly_n[j] * 5.0f;
      if (((yi > pn) != (yj > pn)) && (pe < (xj - xi) * (pn - yi) / (yj - yi) + xi)) in = !in;
      float vx, vy; float d = segDist(pe, pn, xi, yi, xj, yj, &vx, &vy); if (d < dmin) { dmin = d; _out_brg = (uint16_t)((int)(atan2f(vx, vy) * 57.2958f + 360.0f) % 360); }
    }
    _sec_known = true; _sec_in = in; _sec_d = dmin > 65000 ? 65000 : (uint16_t) dmin;   // 0.9.0: ekran „Twój sektor”
    bool out = !in && dmin > 50.0f;
    if (out) { if (_out_hits < 3) _out_hits++; } else _out_hits = 0;
    _out_m = out ? (uint16_t) (dmin > 9999 ? 9999 : dmin) : 0;
    if (_out_hits >= 2 && (!_outside || now - _out_warn > 300000UL)) { _outside = true; _out_warn = now; char t[40]; char l[10]; secLabel(l, sizeof(l), false); snprintf(t, sizeof(t), "POZA SEKTOREM %s · %d m", l, (int)_out_m); event(t); }
    else if (!out && _outside) { _outside = false; event("Z powrotem w sektorze"); }
  }
  // 2) SOS innego ratownika: odległość i kierunek; ostrzeżenie dla bliskich (do 3 km), przypomnienie co 2 min, ważne 30 min
  if (_sos_from && now - _sos_at > 1800000UL) _sos_from = 0;
  if (_sos_from) {
    float se, sn; toLocal(_sos_lat, _sos_lon, se, sn);
    float de = se - pe, dn = sn - pn, d = sqrtf(de * de + dn * dn);
    int brg = (int)(atan2f(de, dn) * 57.2958f + 360.0f) % 360;
    if (d <= 3000.0f && (!_sos_warn || now - _sos_warn > 120000UL)) { _sos_warn = now; char t[40]; snprintf(t, sizeof(t), "SOS R%d · %d m · %d° %s", _sos_from, (int)d, brg, dir8(brg)); event(t); }
  }
  // 3) czuwak bez telefonu: w trakcie przeszukania brak ruchu (25 m) i brak obsługi przez N min → pytanie, po 60 s SOS
  if (_czuwak_min && !phone() && _status == sar::ST_SEARCHING && !_sos.on && !_cz_ask) {
    float ce, cn; toLocal(_cz_lat, _cz_lon, ce, cn);
    if (!_cz_at || sqrtf((pe - ce) * (pe - ce) + (pn - cn) * (pn - cn)) > 25.0f) { _cz_lat = la; _cz_lon = lo; _cz_at = now; }
    unsigned long lim = (unsigned long) _czuwak_min * 60000UL;
    if (now - _cz_at > lim && now - _poke_at > lim) { _cz_ask = now; event("CZY OK? Naciśnij przycisk"); }
  }
}

void SarCore::getView(SarView& v) {
  memset(&v, 0, sizeof(v));
  v.configured = _id <= SAR_MAX_ID && _ch >= 0;
  v.action = _action; v.phone = phone(); v.id = _id; v.status = _status; v.sector = _sector;
  secLabel(v.sec_lbl, sizeof(v.sec_lbl), false); secLabel(v.sec_sh, sizeof(v.sec_sh), true); v.sec_cls = _sec_cls;
  int32_t la = 0, lo = 0; int sats; v.gps_fix = gps(la, lo, sats); v.sats = sats; v.gps_phone = v.gps_fix && _src_phone;
  v.sos = _sos.on; v.sos_acked = _sos.acked; v.sos_sent = _sos.tries;
  v.rep_pending = _rep.on; v.rep_acked = _rep.acked; v.rep_failed = _rep.failed; v.rep_code = _rep.code;
  v.action_id = _action_id; v.interval_s = _interval;
  v.car_heard = _car_heard; v.car_snr_x4 = _car_snr; v.last_pos_sent = _pos_rtc;
  strncpy(v.msg, _msg, sizeof(v.msg) - 1);
  v.outside = _outside; v.outside_m = _out_m; v.outside_brg = _out_brg;
  strncpy(v.act_name, _act_name, sizeof(v.act_name) - 1); strncpy(v.team_name, _team_name, sizeof(v.team_name) - 1);
  v.sec_known = _sec_known && v.gps_fix; v.sec_in = _sec_in; v.sec_dist_m = _sec_d; v.sec_brg = _out_brg;
  v.lat_e6 = la; v.lon_e6 = lo; v.sos_rtc = _sos_rtc; v.msg_n = _msg_n;
  unsigned long nowm = millis();
  v.link_ok = _link_ms && nowm - _link_ms < 600000UL; v.link_snr_x4 = _link_snr; v.link_age_s = _link_ms ? (uint16_t)((nowm - _link_ms) / 1000UL > 65000UL ? 65000UL : (nowm - _link_ms) / 1000UL) : 65000;
  v.base_dist_m = -1;
  v.heading_ok = _hd_at && nowm - _hd_at < 30000UL; v.heading = _hd_deg;
  v.car_pos = _car_pos_ms && nowm - _car_pos_ms < 12UL * 3600000UL;   // advert przekaźnika wozu z ostatnich 12 h
  v.preset = _preset;
  v.task_no = _task_no == _sector ? _task_no : 0; strncpy(v.task, _task, sizeof(v.task) - 1); v.task_acked = _task_acked;
  v.net = phone() && _net_ms && nowm - _net_ms < 90000UL ? (int8_t) _net_ok : -1;   // telefon co 30 s mówi, czy ma kontakt z wozem przez internet
  if (_action && v.gps_fix) {
    float be, bn, ce = 0, cn = 0; toLocal(la, lo, be, bn);
    if (v.car_pos) toLocal(_car_lat, _car_lon, ce, cn);
    float de = ce - be, dn = cn - bn;
    v.base_dist_m = (long) sqrtf(de * de + dn * dn); v.base_brg = (uint16_t)((int)(atan2f(de, dn) * 57.2958f + 360.0f) % 360);
  }
  v.czuwak_left = _cz_ask ? (int)((60000L - (long)(millis() - _cz_ask)) / 1000) : -1;
  v.sos_from = 0;
  if (_sos_from && v.gps_fix) {
    float pe, pn, se, sn; toLocal(la, lo, pe, pn); toLocal(_sos_lat, _sos_lon, se, sn);
    float de = se - pe, dn = sn - pn; v.sos_from = _sos_from; v.sos_dist_m = (uint16_t) fminf(sqrtf(de * de + dn * dn), 65000.0f);
    v.sos_brg = (uint16_t)((int)(atan2f(de, dn) * 57.2958f + 360.0f) % 360);
  }
}
