#pragma once
/*
 * MeSAR — tryb akcji w repeaterze (RAK4631 i inne nRF52) — dolaczany do examples/simple_repeater przez apply_sar.py.
 *
 * Kanal akcji rozpoznajemy po 1-bajtowym hashu kanalu na poczatku pakietu GRP_TXT / GRP_DATA
 * (hash = SHA-256(klucz kanalu)[0], klucz #hashtagu = SHA-256(nazwa)[0..15], jak w MeshCore).
 *
 * W trakcie akcji:
 *  - pakiety kanalu akcji ida zawsze (z krotszym opoznieniem — pierwszenstwo przed obcym ruchem),
 *  - obcy ruch ma limit czasu nadawania na godzine (domyslnie 2 %; tryb „high” bez limitu, „car” — 0).
 * Akcja wlacza sie sama, gdy repeater uslyszy pakiet kanalu akcji (i gasnie po 2 h ciszy), albo recznie z CLI.
 *
 * CLI (konsola / zdalnie jako admin):
 *   sar                      stan
 *   sar channel <32 hex>     kanal akcji: klucz kanalu prywatnego z aplikacji MeSAR (kanalow #hashtag nie przyjmuje)
 *   sar mode osp|high|car    limit obcego ruchu: osp = budzet %, high = bez limitu, car = obcy ruch zablokowany
 *   sar budget 2             % czasu nadawania na obcy ruch na godzine (tryb osp)
 *   sar on | sar off         akcja recznie; sar auto on|off — wlaczanie po uslyszeniu kanalu akcji
 */
#include <Arduino.h>
#include <Mesh.h>
#include <Utils.h>
#include <helpers/IdentityStore.h>   // FILESYSTEM i File dla danej platformy
#include "SarGps.h"
#if __has_include("SarKey.h")
  #include "SarKey.h"                // tylko w buildzie z sekretem MESAR_CHANNEL_KEY
#endif

#define SAR_RPT_VERSION  "0.5.8"   // 0.5.4 (20.12.2026): lista słyszanych czyta też ramki binarne GRP_DATA (od companiona 0.13.0 tak idą wszystkie ramki MeSAR, w 0.5.2/0.5.3 lista była przez to pusta); 0.5.3 (20.12.2026): „sar heard” podaje liczniki diagnostyczne (ile pakietów SAR, ile z przekaźników, ile nieodszyfrowanych); 0.5.2 (20.12.2026): „sar heard” — kogo z kanału akcji przekaźnik słyszy bezpośrednio (nazwa, nr, SNR, RSSI, wiek); 0.5.1 (20.12.2026): GPS RAK12501 w przekaźniku na RAK 11300 (SarGps.h, „sar gps”); 0.5.0: tryb SF9 usunięty — repeater zawsze na SF6
// 0.4.0: tryb awaryjny SF9 od dowódcy (ramka PRZEŁĄCZ PRESET w kanale akcji) — 869,432 MHz · BW 62,5 · SF9 · CR 4/5,
// powrót na SF6: ramka od dowódcy, koniec akcji, 10 min ciszy na SF9, restart
#define SAR_SF9_FREQ 869.432f
#define SAR_SF9_BW   62.5f
#define SAR_SF9_SF   9
#define SAR_SF9_CR   5
#define SAR_SF9_SILENCE_MS (10UL * 60UL * 1000UL)
#define SAR_RPT_FILE     "/mesar_rpt"
#define SAR_HEARD_N      16              // 0.5.2: ile radiów słyszanych bezpośrednio pamiętamy
#define SAR_AUTO_TTL_MS  (2UL * 3600UL * 1000UL)

class SarRpt {
public:
  SarGps gps;   // 0.5.1: pozycja wozu z modułu GPS w przekaźniku (RAK 11300 + RAK12501)
  enum Mode : uint8_t { M_OSP = 0, M_HIGH = 1, M_CAR = 2 };

  void begin(FILESYSTEM* fs) { _fs = fs; load(); builtinKey(); gps.begin(); }

  bool isSar(const mesh::Packet* p) const {
    if (!_has_ch) return false;
    uint8_t t = p->getPayloadType();
    return (t == PAYLOAD_TYPE_GRP_TXT || t == PAYLOAD_TYPE_GRP_DATA) && p->payload_len > 0 && p->payload[0] == _ch_hash;
  }
  bool active() const { return _manual || (_auto && _heard_at && millis() - _heard_at < SAR_AUTO_TTL_MS); }

  // 0.5.5 (21.12.2026): na liście słyszanych są też radia (companiony), których ogłoszenie (advert) doszło bezpośrednio — także bez akcji i bez numeru
  void noteAdvert(const char* nm, const mesh::Packet* p, uint16_t feat2 = 0, const uint8_t* pk = NULL) {
    char name[20]; int j = 0;
    for (int i = 0; nm[i] && j < 19; i++) { char ch = nm[i]; if (ch == '|' || ch == ';' || (uint8_t) ch < 32) ch = ' '; name[j++] = ch; }
    while (j > 0 && ((uint8_t) name[j - 1] & 0xC0) == 0x80) j--;
    if (j > 0 && ((uint8_t) name[j - 1] & 0xC0) == 0xC0) j--;
    name[j] = 0; if (j) store(name, (feat2 & 0xFF00) == 0x5A00 ? (uint8_t)(feat2 & 0xFF) : 255, p, pk);   // 0.5.7: radio MeSAR podaje swój numer w advercie
  }

  // zwraca false, gdy pakiet NIE moze byc przekazany (obcy ruch ponad limit w trakcie akcji)
  bool allowForward(const mesh::Packet* p, uint32_t airtime_ms) {
    if (isSar(p)) { _heard_at = millis(); _sar_fwd++; note(p); return true; }   // 0.5.0: bez odczytu PRZEŁĄCZ PRESET (SF9 usunięty)
    if (!active() || _mode == M_HIGH) return true;
    if (_mode == M_CAR) { _drop++; return false; }
    roll();
    uint32_t used = 0; for (int i = 0; i < 60; i++) used += _bucket[i];
    uint32_t limit = (uint32_t) _budget * 36000UL;   // % z 3 600 000 ms
    if (used + airtime_ms > limit) { _drop++; return false; }
    _bucket[_cur] += airtime_ms;
    return true;
  }
  // opoznienie retransmisji: SAR w [0, t], obcy ruch w trakcie akcji dostaje dodatkowe 2t
  uint32_t delayFor(const mesh::Packet* p, uint32_t t, mesh::RNG* rng, uint32_t normal) const {
    if (isSar(p)) return rng->nextInt(0, t + 1);
    if (active()) return normal + 2 * t;
    return normal;
  }

  // pętla (z MyMesh::loop): zaplanowane przełączenie presetu i powrót po ciszy; f/bw/sf/cr = ustawienia repeatera (SF6)
  void loop(float f, float bw, uint8_t sf, uint8_t cr) {
    unsigned long now = millis();
    if (_sw_at && (long)(now - _sw_at) >= 0) { _sw_at = 0; setPreset(_sw_to, f, bw, sf, cr); }
    if (_preset && now - _heard_at > SAR_SF9_SILENCE_MS) setPreset(0, f, bw, sf, cr);
  }
  uint8_t preset() const { return _preset; }

  bool handleCommand(char* cmd, char* reply) {
    if (strncmp(cmd, "sar", 3) != 0 || (cmd[3] != 0 && cmd[3] != ' ')) return false;
    char* a = cmd + 3; while (*a == ' ') a++;
    if (!*a) {
      roll(); uint32_t used = 0; for (int i = 0; i < 60; i++) used += _bucket[i];
      sprintf(reply, "MeSAR %s: akcja %s (%s), preset %s, kanal %s, tryb %s, budzet %d%% (zuzyte %lu ms/h), SAR %lu, odrzucone %lu",
              SAR_RPT_VERSION, active() ? "TAK" : "nie", _manual ? "recznie" : _auto ? "auto" : "auto wyl.", _preset ? "SF9" : "SF6",
              _has_ch ? _ch_name : "-", _mode == M_HIGH ? "high" : _mode == M_CAR ? "car" : "osp", _budget,
              (unsigned long) used, (unsigned long) _sar_fwd, (unsigned long) _drop);
      return true;
    }
    if (strcmp(a, "gps") == 0) { gps.status(reply); return true; }
    // 0.5.2: „sar heard [strona]” → „H <razem>|nazwa;nr;snr*4;rssi;wiek_s;ile|…” (3 wpisy na stronę; nr 255 = nieznany)
    if (strncmp(a, "heard", 5) == 0) {
      int page = atoi(a + 5), total = 0, shown = 0; unsigned long now = millis();
      for (int i = 0; i < SAR_HEARD_N; i++) if (_hd[i].cnt) total++;
      char* o = reply + sprintf(reply, "H %d", total); int k = 0;
      if (strstr(a, "diag")) { sprintf(reply, "D sar %lu, klucz %d, przez przekaznik %lu, nieodszyfrowane %lu, bez nazwy %lu, zapisane %lu", (unsigned long) _d_all, (int) _has_key, (unsigned long) _d_path, (unsigned long) _d_dec, (unsigned long) _d_fmt, (unsigned long) _d_ok); return true; }
      for (int i = 0; i < SAR_HEARD_N && shown < 3; i++) {
        if (!_hd[i].cnt) continue;
        if (k++ < page * 3) continue;
        o += sprintf(o, "|%s;%u;%d;%d;%lu;%u;", _hd[i].name, _hd[i].no, _hd[i].snr4, _hd[i].rssi, (unsigned long) ((now - _hd[i].at) / 1000UL), _hd[i].cnt);
        if (_hd[i].hk) o += sprintf(o, "%02X%02X", _hd[i].key[0], _hd[i].key[1]);   // 0.5.8: 2 bajty klucza (pusto, gdy radio słyszane tylko z ramek akcji) shown++;
      }
      return true;
    }
    if (strncmp(a, "channel ", 8) == 0) {
      const char* v = a + 8; uint8_t key[32]; int klen = 0;
      // kanał akcji jest prywatny: tylko klucz (32 znaki hex) — kanałów „#nazwa” nie przyjmujemy, bo ich klucz zna każdy
      if (strlen(v) == 32 && mesh::Utils::fromHex(key, 16, v)) klen = 16;
      if (!klen) { strcpy(reply, "Blad: podaj klucz kanalu (32 znaki hex) z aplikacji MeSAR"); return true; }
      uint8_t h[1]; mesh::Utils::sha256(h, 1, key, klen);
      _ch_hash = h[0]; _has_ch = true; strcpy(_ch_name, "klucz"); memcpy(_key, key, 16); _has_key = true;   // 0.4.0: klucz w pamięci radia (nie pokazujemy) — do odczytu ramki PRZEŁĄCZ PRESET
      save(); sprintf(reply, "OK - kanal akcji ustawiony (hash %02X)", _ch_hash); return true;
    }
    if (strcmp(a, "mode osp") == 0) { _mode = M_OSP; save(); strcpy(reply, "OK - tryb osp (limit obcego ruchu)"); return true; }
    if (strcmp(a, "mode high") == 0) { _mode = M_HIGH; save(); strcpy(reply, "OK - tryb high (obcy ruch bez limitu, SAR pierwszy)"); return true; }
    if (strcmp(a, "mode car") == 0) { _mode = M_CAR; save(); strcpy(reply, "OK - tryb car (w akcji tylko SAR)"); return true; }
    if (strncmp(a, "budget ", 7) == 0) { int b = atoi(a + 7); if (b < 0 || b > 100) { strcpy(reply, "Blad: 0-100"); return true; } _budget = b; save(); sprintf(reply, "OK - budzet %d%%/h", b); return true; }
    if (strcmp(a, "on") == 0) { _manual = true; strcpy(reply, "OK - akcja wlaczona recznie"); return true; }
    if (strcmp(a, "off") == 0) { _manual = false; _heard_at = 0; strcpy(reply, "OK - akcja wylaczona"); return true; }
    if (strcmp(a, "auto on") == 0) { _auto = true; save(); strcpy(reply, "OK - auto wl."); return true; }
    if (strcmp(a, "auto off") == 0) { _auto = false; save(); strcpy(reply, "OK - auto wyl."); return true; }
    strcpy(reply, "sar | sar gps | sar heard [n] | sar channel <klucz hex 32> | sar mode osp|high|car | sar budget N | sar on|off | sar auto on|off");
    return true;
  }

private:
  // 0.5.2: radia kanału akcji słyszane bezpośrednio (pakiet bez przekaźników po drodze) — tylko w pamięci, znika po restarcie
  struct Heard { char name[20]; uint8_t no; int8_t snr4; int16_t rssi; unsigned long at; uint16_t cnt; uint8_t key[2]; bool hk; };   // 0.5.8: 2 bajty klucza publicznego z advertu
  Heard _hd[SAR_HEARD_N] = {};
  uint32_t _d_all = 0, _d_path = 0, _d_dec = 0, _d_fmt = 0, _d_ok = 0;   // 0.5.3: liczniki diagnostyczne listy słyszanych
  void note(const mesh::Packet* p) {
    _d_all++;
    if (!_has_key || p->payload_len < 1 + CIPHER_MAC_SIZE + 6) return;
    if (p->getPathHashCount() != 0) { _d_path++; return; }
    uint8_t sec[PUB_KEY_SIZE] = {0}; memcpy(sec, _key, 16);
    uint8_t d[MAX_PACKET_PAYLOAD + 1]; int n = mesh::Utils::MACThenDecrypt(sec, d, &p->payload[1], p->payload_len - 1);
    if (n <= 5) { _d_dec++; return; }
    d[n < (int) sizeof(d) ? n : (int) sizeof(d) - 1] = 0;
    if (p->getPayloadType() == PAYLOAD_TYPE_GRP_DATA) {   // ramka binarna MeSAR: typ danych FF50–FF5F (2 bajty), długość, ramka (bajt 1 = numer nadawcy); bez nazwy
      uint16_t dt = (uint16_t) d[0] | ((uint16_t) d[1] << 8), dt2 = (uint16_t) d[1] | ((uint16_t) d[0] << 8);
      if (((dt & 0xFFF0) != 0xFF50 && (dt2 & 0xFFF0) != 0xFF50) || d[2] < 2) { _d_fmt++; return; }
      char nm[20]; sprintf(nm, "nr %u", (unsigned) d[4]);
      store(nm, d[4], p); _d_ok++; return;
    }
    const char* t = (const char*) d + 5; const char* c = strstr(t, ": "); if (!c || c == t) { _d_fmt++; return; }
    _d_ok++;
    char name[20]; int ln = (int) (c - t); if (ln > 19) ln = 19;
    int j = 0; for (int i = 0; i < ln; i++) { char ch = t[i]; if (ch == '|' || ch == ';' || (uint8_t) ch < 32) ch = ' '; name[j++] = ch; }
    while (j > 0 && ((uint8_t) name[j - 1] & 0xC0) == 0x80) j--;                    // nie ucinaj znaku UTF-8 w połowie…
    if (j > 0 && ((uint8_t) name[j - 1] & 0xC0) == 0xC0 && ln == 19) j--;          // …ani nie zostawiaj samego początku
    name[j] = 0; if (!j) return;
    uint8_t no = 255; const char* q = strstr(c, "\xC2\xA7");                        // numer z ramki SAR (drugi bajt), gdy to ramka
    if (q) { q += 2; static const char B64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"; uint32_t acc = 0; int bits = 0, m = 0; uint8_t f[2];
      for (; *q && m < 2; q++) { const char* b = strchr(B64, *q); if (!b || !*b) break; acc = (acc << 6) | (uint32_t) (b - B64); bits += 6; if (bits >= 8) { bits -= 8; f[m++] = (acc >> bits) & 255; } }
      if (m == 2) no = f[1]; }
    store(name, no, p);
  }
  void store(const char* name, uint8_t no, const mesh::Packet* p, const uint8_t* pk = NULL) {
    int slot = -1, old = 0;
    // 0.5.7: radio z numerem MeSAR ma JEDEN wpis — ramki akcji („nr N”) i advert (nazwa radia) trafiają do tego samego; nazwa z advertu ma pierwszeństwo
    if (no != 255) for (int i = 0; i < SAR_HEARD_N; i++) { if (_hd[i].cnt && _hd[i].no == no) { slot = i; break; } }
    if (slot < 0) for (int i = 0; i < SAR_HEARD_N; i++) { if (_hd[i].cnt && strcmp(_hd[i].name, name) == 0) { slot = i; break; } }
    if (slot >= 0 && strncmp(name, "nr ", 3) != 0 && strcmp(_hd[slot].name, name) != 0) strcpy(_hd[slot].name, name);
    if (slot < 0) { for (int i = 0; i < SAR_HEARD_N; i++) { if (!_hd[i].cnt) { slot = i; break; } if (millis() - _hd[i].at > millis() - _hd[old].at) old = i; }
      if (slot < 0) slot = old; memset(&_hd[slot], 0, sizeof(Heard)); strcpy(_hd[slot].name, name); }
    Heard& h = _hd[slot]; if (pk) { h.key[0] = pk[0]; h.key[1] = pk[1]; h.hk = true; } if (no != 255) h.no = no; else if (!h.cnt) h.no = 255;
    h.snr4 = (int8_t) (p->getSNR() * 4); h.rssi = (int16_t) radio_driver.getLastRSSI(); h.at = millis(); if (h.cnt < 65535) h.cnt++;
  }
  FILESYSTEM* _fs = NULL;
  bool _has_ch = false, _manual = false, _auto = true;
  uint8_t _ch_hash = 0, _mode = M_OSP, _budget = 2;
  char _ch_name[34] = "";
  unsigned long _heard_at = 0;
  uint8_t _key[16] = {0}; bool _has_key = false;   // 0.4.0
  uint8_t _preset = 0, _sw_to = 0; unsigned long _sw_at = 0;
  uint32_t _bucket[60] = {0}; int _cur = 0; unsigned long _cur_min = 0;
  uint32_t _sar_fwd = 0, _drop = 0;

  void roll() {
    unsigned long m = millis() / 60000UL;
    if (_cur_min == 0) { _cur_min = m; return; }
    while (_cur_min < m) { _cur = (_cur + 1) % 60; _bucket[_cur] = 0; _cur_min++; if (m - _cur_min > 60) { memset(_bucket, 0, sizeof(_bucket)); _cur_min = m; } }
  }
  // kanał akcji wgrany z firmware: klucz z sekretu GitHub MESAR_CHANNEL_KEY (plik SarKey.h tworzy apply_sar.py przy budowaniu, nie ma go w repozytorium)
  void builtinKey() {
#ifdef MESAR_CH_KEY
    const char* hex = MESAR_CH_KEY; uint8_t key[16];
    if (strlen(hex) != 32 || !mesh::Utils::fromHex(key, 16, hex)) return;
    uint8_t h[1]; mesh::Utils::sha256(h, 1, key, 16);
    memcpy(_key, key, 16); _has_key = true;
    if (!_has_ch || _ch_hash != h[0]) { _ch_hash = h[0]; _has_ch = true; strcpy(_ch_name, "klucz"); save(); }
#endif
  }
  void setPreset(uint8_t p, float f, float bw, uint8_t sf, uint8_t cr) {
    _sw_at = 0; p = 0; if (p == _preset) return;   // 0.5.0: tylko powrót na SF6
    _preset = p; _heard_at = millis();
    if (p) radio_driver.setParams(SAR_SF9_FREQ, SAR_SF9_BW, SAR_SF9_SF, SAR_SF9_CR); else radio_driver.setParams(f, bw, sf, cr);
  }
  // odczyt ramki SAR z pakietu kanału akcji (klucz z „sar channel” albo z buildu): PRZEŁĄCZ PRESET i koniec akcji od dowódcy (nr 0)
  void peek(const mesh::Packet* p) {
    if (!_has_key || p->getPayloadType() != PAYLOAD_TYPE_GRP_TXT || p->payload_len < 1 + CIPHER_MAC_SIZE + 6) return;
    uint8_t sec[PUB_KEY_SIZE] = {0}; memcpy(sec, _key, 16);
    uint8_t d[MAX_PACKET_PAYLOAD]; int n = mesh::Utils::MACThenDecrypt(sec, d, &p->payload[1], p->payload_len - 1);
    if (n <= 5) return;
    d[n < (int) sizeof(d) ? n : (int) sizeof(d) - 1] = 0;
    const char* t = (const char*) d + 5; const char* q = strstr(t, "\xC2\xA7"); if (!q) return; q += 2;
    static const char B64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    uint8_t f[64]; int m = 0; uint32_t acc = 0; int bits = 0;
    for (; *q && m < (int) sizeof(f); q++) { const char* c = strchr(B64, *q); if (!c || !*c) break; acc = (acc << 6) | (uint32_t)(c - B64); bits += 6; if (bits >= 8) { bits -= 8; f[m++] = (acc >> bits) & 255; } }
    if (m < 6 || f[1] != 0) return;   // tylko od dowódcy
    if (f[0] == 0x0b && f[4] <= 1) { if (f[4] != _preset) { _sw_to = f[4]; _sw_at = millis() + (unsigned long)(f[5] ? f[5] : 10) * 1000UL; } }
    else if (f[0] == 0x0a && m >= 16 && (f[15] & 2) && _preset) { _sw_to = 0; _sw_at = millis() + 2000UL; }   // koniec akcji → SF6
  }
  void load() {
    if (!_fs) return;
#if defined(NRF52_PLATFORM) || defined(STM32_PLATFORM)
    File f = _fs->open(SAR_RPT_FILE, FILE_O_READ);
#elif defined(RP2040_PLATFORM)
    File f = _fs->open(SAR_RPT_FILE, "r");
#else
    File f = _fs->open(SAR_RPT_FILE, "r", false);
#endif
    if (!f) return;
    uint8_t b[40];
    if (f.read(b, 40) == 40 && b[0] == 0x5A) { _has_ch = b[1]; _ch_hash = b[2]; _mode = b[3]; _budget = b[4]; _auto = b[5]; memcpy(_ch_name, b + 6, 33); _ch_name[33] = 0;
      uint8_t k[17]; if (f.read(k, 17) == 17 && k[0] == 1) { memcpy(_key, k + 1, 16); _has_key = true; } }
    f.close();
  }
  void save() {
    if (!_fs) return;
    uint8_t b[40] = { 0x5A, (uint8_t) _has_ch, _ch_hash, _mode, _budget, (uint8_t) _auto };
    memcpy(b + 6, _ch_name, 33);
    _fs->remove(SAR_RPT_FILE);
#if defined(NRF52_PLATFORM) || defined(STM32_PLATFORM)
    File f = _fs->open(SAR_RPT_FILE, FILE_O_WRITE);
#elif defined(RP2040_PLATFORM)
    File f = _fs->open(SAR_RPT_FILE, "w");
#else
    File f = _fs->open(SAR_RPT_FILE, "w", true);
#endif
    if (!f) return;
    f.write(b, 40); uint8_t k[17] = { (uint8_t) _has_key }; memcpy(k + 1, _key, 16); f.write(k, 17); f.close();
  }
};
