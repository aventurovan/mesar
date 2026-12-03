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
#if __has_include("SarKey.h")
  #include "SarKey.h"                // tylko w buildzie z sekretem MESAR_CHANNEL_KEY
#endif

#define SAR_RPT_VERSION  "0.3.0"
#define SAR_RPT_FILE     "/mesar_rpt"
#define SAR_AUTO_TTL_MS  (2UL * 3600UL * 1000UL)

class SarRpt {
public:
  enum Mode : uint8_t { M_OSP = 0, M_HIGH = 1, M_CAR = 2 };

  void begin(FILESYSTEM* fs) { _fs = fs; load(); builtinKey(); }

  bool isSar(const mesh::Packet* p) const {
    if (!_has_ch) return false;
    uint8_t t = p->getPayloadType();
    return (t == PAYLOAD_TYPE_GRP_TXT || t == PAYLOAD_TYPE_GRP_DATA) && p->payload_len > 0 && p->payload[0] == _ch_hash;
  }
  bool active() const { return _manual || (_auto && _heard_at && millis() - _heard_at < SAR_AUTO_TTL_MS); }

  // zwraca false, gdy pakiet NIE moze byc przekazany (obcy ruch ponad limit w trakcie akcji)
  bool allowForward(const mesh::Packet* p, uint32_t airtime_ms) {
    if (isSar(p)) { _heard_at = millis(); _sar_fwd++; return true; }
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

  bool handleCommand(char* cmd, char* reply) {
    if (strncmp(cmd, "sar", 3) != 0 || (cmd[3] != 0 && cmd[3] != ' ')) return false;
    char* a = cmd + 3; while (*a == ' ') a++;
    if (!*a) {
      roll(); uint32_t used = 0; for (int i = 0; i < 60; i++) used += _bucket[i];
      sprintf(reply, "MeSAR %s: akcja %s (%s), kanal %s, tryb %s, budzet %d%% (zuzyte %lu ms/h), SAR %lu, odrzucone %lu",
              SAR_RPT_VERSION, active() ? "TAK" : "nie", _manual ? "recznie" : _auto ? "auto" : "auto wyl.",
              _has_ch ? _ch_name : "-", _mode == M_HIGH ? "high" : _mode == M_CAR ? "car" : "osp", _budget,
              (unsigned long) used, (unsigned long) _sar_fwd, (unsigned long) _drop);
      return true;
    }
    if (strncmp(a, "channel ", 8) == 0) {
      const char* v = a + 8; uint8_t key[32]; int klen = 0;
      // kanał akcji jest prywatny: tylko klucz (32 znaki hex) — kanałów „#nazwa” nie przyjmujemy, bo ich klucz zna każdy
      if (strlen(v) == 32 && mesh::Utils::fromHex(key, 16, v)) klen = 16;
      if (!klen) { strcpy(reply, "Blad: podaj klucz kanalu (32 znaki hex) z aplikacji MeSAR"); return true; }
      uint8_t h[1]; mesh::Utils::sha256(h, 1, key, klen);
      _ch_hash = h[0]; _has_ch = true; strcpy(_ch_name, "klucz");   // samego klucza nie zapisujemy ani nie pokazujemy — wystarczy hash kanału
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
    strcpy(reply, "sar | sar channel <klucz hex 32> | sar mode osp|high|car | sar budget N | sar on|off | sar auto on|off");
    return true;
  }

private:
  FILESYSTEM* _fs = NULL;
  bool _has_ch = false, _manual = false, _auto = true;
  uint8_t _ch_hash = 0, _mode = M_OSP, _budget = 2;
  char _ch_name[34] = "";
  unsigned long _heard_at = 0;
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
    if (!_has_ch || _ch_hash != h[0]) { _ch_hash = h[0]; _has_ch = true; strcpy(_ch_name, "klucz"); save(); }
#endif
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
    if (f.read(b, 40) == 40 && b[0] == 0x5A) { _has_ch = b[1]; _ch_hash = b[2]; _mode = b[3]; _budget = b[4]; _auto = b[5]; memcpy(_ch_name, b + 6, 33); _ch_name[33] = 0; }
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
    f.write(b, 40); f.close();
  }
};
