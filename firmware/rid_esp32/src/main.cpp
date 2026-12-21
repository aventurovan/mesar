// MeSAR RID — odbiornik Remote ID dronów dla dowódcy MeSAR.
//
// Słucha trzech kanałów Remote ID (UE: rozporządzenie 2019/945, klasy C1–C6, DJI od Mini 3/Mavic 3):
//   • Wi-Fi beacon  — element dostawcy OUI FA:0B:BC typ 0x0D (DJI w UE),
//   • Wi-Fi NAN     — ramki akcji Wi-Fi Aware (OUI 50:6F:9A typ 0x13),
//   • Bluetooth LE  — dane usługi 0xFFFA (kod aplikacji 0x0D), reklamy klasyczne.
// Każdy dron (po adresie MAC nadajnika) → linia JSON maks. raz na sekundę:
//   {"t":"rid","mac":"…","id":"…","op":"…","lat":…,"lon":…,"alt":…,"h":…,"spd":…,"dir":…,"vs":…,"st":…,"plat":…,"plon":…,"rssi":…,"src":"wifi|nan|ble"}
// Dron bez pozycji (np. przed ustaleniem GPS): ta sama linia bez lat/lon, najwyżej co 3 s (0.2.0).
// oraz co 5 s {"t":"hb","n":<liczba dronów>,"ch":<kanał>,"up":<s>,"w":[ramki/s na kanałach 1–13],"fr":[wifi,nan,ble],"v":"…"}.
// Wyjście: USB (115200) i Bluetooth LE Nordic UART („MeSAR-RID”, powiadomienia na 6E400003).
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
struct Raw { uint8_t mac[6]; int8_t rssi; uint8_t kind; uint16_t len; uint16_t off, end; uint8_t data[300]; };   // off/end: dane ODID w ramce (15.12.2026, audyt 2.7)
static QueueHandle_t rawQ;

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
// 15.12.2026 (audyt 2.7): w beaconie dane ODID leżą zaraz za OUI FA:0B:BC, typem 0x0D i licznikiem (1 B) — paczka 0xF albo pojedyncza ramka 25 B
static bool scanVendor(Drone& d, const uint8_t* p, int len) {
  if (len >= 3 && (p[0] >> 4) == 0xF) return scanPack(d, p, len);
  if (len >= 25 && (p[0] >> 4) <= 5) return odid::decode(d, p);
  return scanPack(d, p, len);
}

// 0.2.0: zajętość kanałów (ramki zarządzające Wi-Fi na sekundę nasłuchu) i liczniki ramek Remote ID
static volatile uint32_t chCnt = 0;                // ramki od ostatniej zmiany kanału
static float chRate[14] = {0};
static uint32_t ridCnt[3] = {0, 0, 0};             // wifi, nan, ble

static void IRAM_ATTR onWifi(void* buf, wifi_promiscuous_pkt_type_t type) {
  if (type != WIFI_PKT_MGMT) return;
  chCnt++;
  const wifi_promiscuous_pkt_t* pk = (const wifi_promiscuous_pkt_t*)buf;
  const uint8_t* f = pk->payload;
  int len = pk->rx_ctrl.sig_len - 4;  // bez FCS
  if (len < 40) return;
  uint8_t sub = f[0];
  uint8_t kind = 0; int off = 30, end = len;
  if (sub == 0x80) {  // beacon: elementy od bajtu 36, szukamy 221 / FA:0B:BC / 0x0D
    for (int i = 36; i + 6 < len;) {
      uint8_t id = f[i], l = f[i + 1];
      if (id == 221 && l >= 4 && f[i + 2] == 0xFA && f[i + 3] == 0x0B && f[i + 4] == 0xBC && f[i + 5] == 0x0D) { kind = 1; off = i + 7; end = i + 2 + l < len ? i + 2 + l : len; break; }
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
  r.off = off; r.end = end > r.len ? r.len : end;
  memcpy(r.data, f, r.len);
  xQueueSendFromISR(rawQ, &r, nullptr);
}

// ---------- Bluetooth: skan Remote ID + serwer Nordic UART dla tabletu ----------
static NimBLECharacteristic* txChar = nullptr;
static volatile int bleClients = 0;

class ScanCb : public NimBLEAdvertisedDeviceCallbacks {
  void onResult(NimBLEAdvertisedDevice* a) override {
    static const NimBLEUUID RID((uint16_t)0xFFFA);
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
    d->rssi = a->getRSSI(); d->src = "ble"; d->seen = millis(); ridCnt[2]++;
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
    char buf[416];   // 15.12.2026 (audyt 1.4): pełna ramka drona ma do 400 znaków (było 256 — ucinało koniec z „}”)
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

// ---------- kanały Wi-Fi: Remote ID najczęściej na 6, pozostałe sprawdzamy co jakiś czas ----------
static const uint8_t HOP[] = { 6, 1, 6, 11, 6, 3, 6, 9, 6, 13, 6, 0 };   // 0 = po kolei jeden z rzadkich kanałów (0.2.0)
static const uint8_t RARE[] = { 2, 4, 5, 7, 8, 10, 12 };
static uint8_t rareIx = 0;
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
  nus->createCharacteristic("6E400002-B5A3-F393-E0A9-E50E24DCCA9E", NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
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
  Raw r;
  while (xQueueReceive(rawQ, &r, 0) == pdTRUE) {
    portENTER_CRITICAL(&mux);
    Drone* d = find(r.mac, true);
    bool pos = false;
    if (r.off < r.end) pos = r.kind == 1 ? scanVendor(*d, r.data + r.off, r.end - r.off) : scanPack(*d, r.data + r.off, r.end - r.off);
    d->rssi = r.rssi; d->src = r.kind == 1 ? "wifi" : "nan"; d->seen = millis(); ridCnt[r.kind == 1 ? 0 : 1]++;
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
    else if (d.seen && isnan(d.lat) && (int32_t)(d.seen - d.sent) > 0 && now - d.sent >= 3000) { d.sent = now; copy = d; go = true; }
    if (d.seen && now - d.seen > 120000) d.seen = 0;  // zapomnij po 2 min ciszy
    portEXIT_CRITICAL(&mux);
    if (go) emit(copy);
  }

  if (now - hopAt > (curCh == 6 ? 600 : 200)) {
    float r = chCnt * 1000.0f / (now - hopAt); chCnt = 0;
    chRate[curCh] = chRate[curCh] > 0 ? chRate[curCh] * 0.7f + r * 0.3f : r;
    hopAt = now;
    hopIx = (hopIx + 1) % sizeof(HOP);
    curCh = HOP[hopIx];
    if (!curCh) { curCh = RARE[rareIx]; rareIx = (rareIx + 1) % sizeof(RARE); }
    esp_wifi_set_channel(curCh, WIFI_SECOND_CHAN_NONE);
  }

  static uint32_t hb = 0;
  if (now - hb > 5000) {
    hb = now;
    int n = 0; for (int i = 0; i < MAXD; i++) if (drones[i].seen) n++;
    char b[300]; int k = snprintf(b, sizeof(b), "{\"t\":\"hb\",\"n\":%d,\"ch\":%u,\"up\":%lu,\"w\":[", n, curCh, (unsigned long)(now / 1000));
    for (int c = 1; c <= 13; c++) k += snprintf(b + k, sizeof(b) - k, "%s%.1f", c > 1 ? "," : "", min(chRate[c], 9999.0f));
    snprintf(b + k, sizeof(b) - k, "],\"fr\":[%lu,%lu,%lu],\"v\":\"%s\"}", (unsigned long)ridCnt[0], (unsigned long)ridCnt[1], (unsigned long)ridCnt[2], MESAR_RID_VERSION);
    out(b);
  }
  delay(5);
}
