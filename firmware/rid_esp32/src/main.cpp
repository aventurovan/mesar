// MeSAR RID — odbiornik Remote ID dronów dla dowódcy MeSAR.
//
// Słucha trzech kanałów Remote ID (UE: rozporządzenie 2019/945, klasy C1–C6, DJI od Mini 3/Mavic 3):
//   • Wi-Fi beacon  — element dostawcy OUI FA:0B:BC typ 0x0D (DJI w UE),
//   • Wi-Fi NAN     — ramki akcji Wi-Fi Aware (OUI 50:6F:9A typ 0x13),
//   • Bluetooth LE  — dane usługi 0xFFFA (kod aplikacji 0x0D), reklamy klasyczne.
// Każdy dron (po adresie MAC nadajnika) → linia JSON maks. raz na sekundę:
//   {"t":"rid","mac":"…","id":"…","op":"…","lat":…,"lon":…,"alt":…,"h":…,"spd":…,"dir":…,"vs":…,"st":…,"plat":…,"plon":…,"rssi":…,"src":"wifi|nan|ble"}
// oraz co 5 s {"t":"hb","n":<liczba dronów>,"ch":<kanał>,"up":<s>,"v":"…"}.
// Wyjście: USB (115200) i Bluetooth LE Nordic UART („MeSAR-RID”, powiadomienia na 6E400003).
//
// Tryb „szukaj telefonu” (polecenie z aplikacji przez USB albo zapis na 6E400002, jedna linia):
//   find ssid=<sieć domowa>\tpass=<hasło>\tmac=<12 hex>      (pola opcjonalne, oddzielone tabulatorem)   ·   find off
//   • zapytania sond Wi-Fi (probe request) z nazwą sieci domowej → {"t":"dev","k":"probe","rssi":…}
//   • znany adres MAC (np. zegarek / opaska z Bluetooth albo telefon z adresem z routera) → {"t":"dev","k":"mac","src":"wifi|ble","rssi":…}
//   • z hasłem: punkt dostępu o nazwie sieci domowej (przynęta) — telefon z zapisaną siecią łączy się sam → {"t":"dev","k":"ap","rssi":…}
//     (kanał 6, bez przełączania kanałów; tylko za zgodą rodziny — do sprawdzenia prawnego)
//   • co 2 s {"t":"near","wifi":<urządzeń Wi-Fi w 10 s>,"ble":<urządzeń BLE w 10 s>,"best":<najsilniejszy RSSI>} — tylko liczby, bez adresów obcych osób.
#include <Arduino.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include <NimBLEDevice.h>
#include "odid.h"

#ifndef MESAR_RID_VERSION
#define MESAR_RID_VERSION "dev"
#endif

static const int MAXD = 16;
static Drone drones[MAXD];
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;

// ---------- kolejka surowych ramek z callbacku Wi-Fi (callback musi być krótki) ----------
struct Raw { uint8_t mac[6]; int8_t rssi; uint8_t kind; uint16_t len; uint8_t data[300]; };
static QueueHandle_t rawQ;

// ---------- szukanie telefonu ----------
static volatile bool findOn = false, findAp = false, findHasMac = false;
static char findSsid[33] = "", findPass[65] = "";
static uint8_t findMac[6];
static uint8_t findSsidLen = 0;
struct Seen { uint32_t h; uint32_t at; };
static Seen seenW[96], seenB[96];
static volatile int8_t bestRssi = -127;
static uint32_t hashMac(const uint8_t* m) { uint32_t h = 2166136261u; for (int i = 0; i < 6; i++) { h ^= m[i]; h *= 16777619u; } return h ? h : 1; }
static void IRAM_ATTR note(Seen* t, const uint8_t* m, int8_t rssi) {
  uint32_t h = hashMac(m), now = millis(); int slot = -1, old = 0;
  for (int i = 0; i < 96; i++) { if (t[i].h == h) { t[i].at = now; slot = i; break; } if (t[i].at < t[old].at) old = i; }
  if (slot < 0) { t[old].h = h; t[old].at = now; }
  if (rssi > bestRssi) bestRssi = rssi;
}
static int countSeen(Seen* t, uint32_t now) { int n = 0; for (int i = 0; i < 96; i++) if (t[i].h && now - t[i].at < 10000) n++; return n; }

static Drone* find(const uint8_t* mac, bool create) {
  int free_ = -1, oldest = 0;
  for (int i = 0; i < MAXD; i++) {
    if (drones[i].seen && memcmp(drones[i].mac, mac, 6) == 0) return &drones[i];
    if (!drones[i].seen && free_ < 0) free_ = i;
    if (drones[i].seen < drones[oldest].seen) oldest = i;
  }
  if (!create) return nullptr;
  int k = free_ >= 0 ? free_ : oldest;
  drones[k] = Drone();
  memcpy(drones[k].mac, mac, 6);
  return &drones[k];
}

// szukaj paczki ODID w ramce: [0xF?][0x19][1..9] — po elemencie dostawcy albo atrybucie NAN
static bool scanPack(Drone& d, const uint8_t* p, int len) {
  for (int i = 0; i + 3 < len; i++)
    if ((p[i] >> 4) == 0xF && p[i + 1] == 25 && p[i + 2] >= 1 && p[i + 2] <= 9 && i + 3 + p[i + 2] * 25 <= len)
      return odid::decodePack(d, p + i, len - i);
  return false;
}

static void IRAM_ATTR onWifi(void* buf, wifi_promiscuous_pkt_type_t type) {
  if (type != WIFI_PKT_MGMT) return;
  const wifi_promiscuous_pkt_t* pk = (const wifi_promiscuous_pkt_t*)buf;
  const uint8_t* f = pk->payload;
  int len = pk->rx_ctrl.sig_len - 4;  // bez FCS
  if (len < 40) return;
  uint8_t sub = f[0];
  uint8_t kind = 0;
  if (findOn) {
    const uint8_t* src = f + 10;
    if (sub == 0x40) {   // zapytanie sondy: liczymy urządzenia; nazwa sieci domowej = trop
      note(seenW, src, pk->rx_ctrl.rssi);
      if (findSsidLen && len > 26 && f[24] == 0 && f[25] == findSsidLen && memcmp(f + 26, findSsid, findSsidLen) == 0) kind = 3;
    }
    if (!kind && findHasMac && memcmp(src, findMac, 6) == 0) kind = 4;
    if (kind) {
      Raw r; memcpy(r.mac, src, 6); r.rssi = pk->rx_ctrl.rssi; r.kind = kind; r.len = 0;
      xQueueSendFromISR(rawQ, &r, nullptr);
      return;
    }
  }
  if (sub == 0x80) {  // beacon: elementy od bajtu 36, szukamy 221 / FA:0B:BC / 0x0D
    for (int i = 36; i + 6 < len;) {
      uint8_t id = f[i], l = f[i + 1];
      if (id == 221 && l >= 4 && f[i + 2] == 0xFA && f[i + 3] == 0x0B && f[i + 4] == 0xBC && f[i + 5] == 0x0D) { kind = 1; break; }
      i += 2 + l;
    }
  } else if (sub == 0xD0) {  // ramka akcji: publiczna (4), dostawcy (9), OUI 50:6F:9A typ 0x13 = NAN
    if (len > 30 && f[24] == 0x04 && f[25] == 0x09 && f[26] == 0x50 && f[27] == 0x6F && f[28] == 0x9A && f[29] == 0x13) kind = 2;
  }
  if (!kind) return;
  Raw r;
  memcpy(r.mac, f + 10, 6);
  r.rssi = pk->rx_ctrl.rssi;
  r.kind = kind;
  r.len = len > (int)sizeof(r.data) ? sizeof(r.data) : len;
  memcpy(r.data, f, r.len);
  xQueueSendFromISR(rawQ, &r, nullptr);
}

// ---------- Bluetooth: skan Remote ID + serwer Nordic UART dla tabletu ----------
static NimBLECharacteristic* txChar = nullptr;
static volatile int bleClients = 0;

class ScanCb : public NimBLEAdvertisedDeviceCallbacks {
  void onResult(NimBLEAdvertisedDevice* a) override {
    static const NimBLEUUID RID((uint16_t)0xFFFA);
    if (findOn) {
      uint8_t mb[6]; const uint8_t* nb = a->getAddress().getNative(); for (int i = 0; i < 6; i++) mb[i] = nb[5 - i];
      note(seenB, mb, a->getRSSI());
      if (findHasMac && memcmp(mb, findMac, 6) == 0) { Raw r; memcpy(r.mac, mb, 6); r.rssi = a->getRSSI(); r.kind = 5; r.len = 0; xQueueSend(rawQ, &r, 0); }
    }
    if (!a->haveServiceData()) return;
    std::string sd = a->getServiceData(RID);
    if (sd.size() < 2 + 25 || (uint8_t)sd[0] != 0x0D) return;
    const uint8_t* m = (const uint8_t*)sd.data() + 2;
    uint8_t mac[6];
    const uint8_t* bm = a->getAddress().getNative();
    for (int i = 0; i < 6; i++) mac[i] = bm[5 - i];
    portENTER_CRITICAL(&mux);
    Drone* d = find(mac, true);
    bool pos = (m[0] >> 4) == 0xF ? odid::decodePack(*d, m, sd.size() - 2) : odid::decode(*d, m);
    d->rssi = a->getRSSI(); d->src = "ble"; d->seen = millis();
    if (pos) d->fresh = true;
    portEXIT_CRITICAL(&mux);
  }
};
class SrvCb : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer*) override { bleClients++; NimBLEDevice::startAdvertising(); }
  void onDisconnect(NimBLEServer*) override { if (bleClients > 0) bleClients--; NimBLEDevice::startAdvertising(); }
};

static void out(const char* line) {
  Serial.println(line);
  if (txChar && bleClients > 0) {
    size_t n = strlen(line);
    char buf[256];
    size_t k = n < sizeof(buf) - 1 ? n : sizeof(buf) - 2;
    memcpy(buf, line, k); buf[k] = '\n';
    for (size_t i = 0; i <= k; i += 180) {  // MTU tabletu zwykle ≥ 185
      size_t c = (k + 1 - i) < 180 ? (k + 1 - i) : 180;
      txChar->setValue((uint8_t*)buf + i, c);
      txChar->notify();
    }
  }
}
static void num(char* b, size_t sz, const char* key, double v, int prec) {
  size_t l = strlen(b);
  if (isnan(v)) return;
  snprintf(b + l, sz - l, ",\"%s\":%.*f", key, prec, v);
}
static void emit(const Drone& d) {
  char b[400];
  snprintf(b, sizeof(b), "{\"t\":\"rid\",\"mac\":\"%02X%02X%02X%02X%02X%02X\",\"id\":\"%s\",\"op\":\"%s\",\"self\":\"%s\",\"ua\":%u,\"st\":%u,\"rssi\":%d,\"src\":\"%s\"",
           d.mac[0], d.mac[1], d.mac[2], d.mac[3], d.mac[4], d.mac[5], d.id, d.op, d.self, d.uaType, d.status, d.rssi, d.src);
  num(b, sizeof(b), "lat", d.lat, 7); num(b, sizeof(b), "lon", d.lon, 7);
  num(b, sizeof(b), "alt", d.alt, 1); num(b, sizeof(b), "h", d.height, 1);
  num(b, sizeof(b), "spd", d.speed, 2); num(b, sizeof(b), "vs", d.vspeed, 1); num(b, sizeof(b), "dir", d.dir, 0);
  num(b, sizeof(b), "plat", d.plat, 7); num(b, sizeof(b), "plon", d.plon, 7);
  strncat(b, "}", sizeof(b) - strlen(b) - 1);
  out(b);
}

// ---------- polecenia z aplikacji ----------
static String cmdBuf;
static volatile bool apStarted = false;
static void findStop() {
  findOn = false; findAp = false; findHasMac = false; findSsidLen = 0; findSsid[0] = 0; findPass[0] = 0;
  if (apStarted) { WiFi.softAPdisconnect(true); WiFi.mode(WIFI_STA); esp_wifi_set_promiscuous(true); apStarted = false; }
  out("{\"t\":\"find\",\"on\":false}");
}
static int hexv(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
static void command(String l) {
  l.trim();
  if (!l.startsWith("find")) return;
  if (l == "find off") { findStop(); return; }
  findStop();
  String rest = l.substring(4); rest.trim();
  int i = 0;
  while (i < (int)rest.length()) {
    int j = rest.indexOf('\t', i); if (j < 0) j = rest.length();
    String kv = rest.substring(i, j); int e = kv.indexOf('=');
    if (e > 0) {
      String k = kv.substring(0, e), v = kv.substring(e + 1);
      if (k == "ssid") { strncpy(findSsid, v.c_str(), 32); findSsid[32] = 0; findSsidLen = strlen(findSsid); }
      else if (k == "pass") { strncpy(findPass, v.c_str(), 64); findPass[64] = 0; }
      else if (k == "mac") { String h; for (char c : v) if (hexv(c) >= 0) h += c; if (h.length() == 12) { for (int b = 0; b < 6; b++) findMac[b] = hexv(h[b * 2]) * 16 + hexv(h[b * 2 + 1]); findHasMac = true; } }
    }
    i = j + 1;
  }
  memset(seenW, 0, sizeof(seenW)); memset(seenB, 0, sizeof(seenB));
  findOn = true;
  // przynęta: punkt dostępu z nazwą i hasłem sieci domowej (telefon z zapisaną siecią połączy się sam)
  if (findSsidLen && (strlen(findPass) >= 8 || strlen(findPass) == 0) && rest.indexOf("pass=") >= 0) {
    WiFi.mode(WIFI_AP_STA);
    apStarted = WiFi.softAP(findSsid, strlen(findPass) ? findPass : nullptr, 6, 0, 4);
    esp_wifi_set_promiscuous(true);
    esp_wifi_set_channel(6, WIFI_SECOND_CHAN_NONE);
    findAp = apStarted;
  }
  char b[120]; snprintf(b, sizeof(b), "{\"t\":\"find\",\"on\":true,\"ssid\":%s,\"mac\":%s,\"ap\":%s}", findSsidLen ? "true" : "false", findHasMac ? "true" : "false", findAp ? "true" : "false");
  out(b);
}
class RxCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c) override { std::string v = c->getValue(); for (char ch : v) { if (ch == '\n') { command(cmdBuf); cmdBuf = ""; } else if (cmdBuf.length() < 200) cmdBuf += ch; } }
};
static String serBuf;

// ---------- kanały Wi-Fi: Remote ID najczęściej na 6, pozostałe sprawdzamy co jakiś czas ----------
static const uint8_t HOP[] = { 6, 1, 6, 11, 6, 3, 6, 9, 6, 13 };
static uint8_t hopIx = 0, curCh = 6;
static uint32_t hopAt = 0;

void setup() {
  Serial.begin(115200);
  delay(300);
  rawQ = xQueueCreate(24, sizeof(Raw));

  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  esp_wifi_set_storage(WIFI_STORAGE_RAM);
  wifi_promiscuous_filter_t flt = { .filter_mask = WIFI_PROMIS_FILTER_MASK_MGMT };
  esp_wifi_set_promiscuous_filter(&flt);
  esp_wifi_set_promiscuous_rx_cb(&onWifi);
  esp_wifi_set_promiscuous(true);
  esp_wifi_set_channel(curCh, WIFI_SECOND_CHAN_NONE);

  NimBLEDevice::init("MeSAR-RID");
  NimBLEDevice::setMTU(247);
  NimBLEServer* srv = NimBLEDevice::createServer();
  srv->setCallbacks(new SrvCb());
  NimBLEService* nus = srv->createService("6E400001-B5A3-F393-E0A9-E50E24DCCA9E");
  txChar = nus->createCharacteristic("6E400003-B5A3-F393-E0A9-E50E24DCCA9E", NIMBLE_PROPERTY::NOTIFY);
  nus->createCharacteristic("6E400002-B5A3-F393-E0A9-E50E24DCCA9E", NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR)->setCallbacks(new RxCb());
  nus->start();
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID("6E400001-B5A3-F393-E0A9-E50E24DCCA9E");
  adv->setScanResponse(true);
  adv->start();

  NimBLEScan* sc = NimBLEDevice::getScan();
  sc->setAdvertisedDeviceCallbacks(new ScanCb(), true);  // true = bez filtra duplikatów
  sc->setActiveScan(false);
  sc->setInterval(100); sc->setWindow(60);
  sc->setMaxResults(0);
  sc->start(0, nullptr, false);

  char b[96]; snprintf(b, sizeof(b), "{\"t\":\"hello\",\"v\":\"%s\"}", MESAR_RID_VERSION); out(b);
}

void loop() {
  while (Serial.available()) { char c = Serial.read(); if (c == '\n') { command(serBuf); serBuf = ""; } else if (serBuf.length() < 200) serBuf += c; }
  Raw r;
  static uint32_t devSent[6] = {0};
  while (xQueueReceive(rawQ, &r, 0) == pdTRUE) {
    if (r.kind >= 3) {   // trafienie w trybie szukania — najwyżej raz na sekundę na rodzaj
      uint32_t t = millis(); if (t - devSent[r.kind] < 1000) continue; devSent[r.kind] = t;
      char b[120]; snprintf(b, sizeof(b), "{\"t\":\"dev\",\"k\":\"%s\",\"src\":\"%s\",\"rssi\":%d,\"ch\":%u}", r.kind == 3 ? "probe" : "mac", r.kind == 5 ? "ble" : "wifi", r.rssi, curCh);
      out(b);
      continue;
    }
    portENTER_CRITICAL(&mux);
    Drone* d = find(r.mac, true);
    bool pos = false;
    int start = r.kind == 1 ? 36 : 30;
    if (start < r.len) pos = scanPack(*d, r.data + start, r.len - start);
    d->rssi = r.rssi; d->src = r.kind == 1 ? "wifi" : "nan"; d->seen = millis();
    if (pos) d->fresh = true;
    portEXIT_CRITICAL(&mux);
  }

  uint32_t now = millis();
  // wysyłka: najwyżej raz na sekundę na drona, tylko gdy jest nowa pozycja
  for (int i = 0; i < MAXD; i++) {
    Drone copy;
    bool go = false;
    portENTER_CRITICAL(&mux);
    Drone& d = drones[i];
    if (d.seen && d.fresh && now - d.sent >= 1000 && !isnan(d.lat)) { d.fresh = false; d.sent = now; copy = d; go = true; }
    if (d.seen && now - d.seen > 120000) d.seen = 0;  // zapomnij po 2 min ciszy
    portEXIT_CRITICAL(&mux);
    if (go) emit(copy);
  }

  static uint32_t nearAt = 0;
  if (findOn) {   // co 2 s: liczby urządzeń w pobliżu i ewentualny telefon połączony z przynętą
    if (now - nearAt >= 2000) {
      nearAt = now;
      char b[120]; snprintf(b, sizeof(b), "{\"t\":\"near\",\"wifi\":%d,\"ble\":%d,\"best\":%d,\"ap\":%s}", countSeen(seenW, now), countSeen(seenB, now), (int)bestRssi, findAp ? "true" : "false");
      out(b); bestRssi = -127;
      if (findAp) {
        wifi_sta_list_t sl; if (esp_wifi_ap_get_sta_list(&sl) == ESP_OK) for (int i = 0; i < sl.num; i++) { char d[100]; snprintf(d, sizeof(d), "{\"t\":\"dev\",\"k\":\"ap\",\"src\":\"wifi\",\"rssi\":%d,\"ch\":6}", sl.sta[i].rssi); out(d); }
      }
    }
  }
  if (!findAp && now - hopAt > (curCh == 6 ? 600 : 200)) {
    hopAt = now;
    hopIx = (hopIx + 1) % sizeof(HOP);
    curCh = HOP[hopIx];
    esp_wifi_set_channel(curCh, WIFI_SECOND_CHAN_NONE);
  }

  static uint32_t hb = 0;
  if (now - hb > 5000) {
    hb = now;
    int n = 0; for (int i = 0; i < MAXD; i++) if (drones[i].seen) n++;
    char b[96]; snprintf(b, sizeof(b), "{\"t\":\"hb\",\"n\":%d,\"ch\":%u,\"up\":%lu,\"v\":\"%s\"}", n, curCh, (unsigned long)(now / 1000), MESAR_RID_VERSION);
    out(b);
  }
  delay(5);
}
