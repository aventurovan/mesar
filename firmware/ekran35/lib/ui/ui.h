// MeSAR — mały ekran 3,5" (Guition JC3248W535): wygląd (LVGL 9). Bez sprzętu i sieci — ten sam kod uruchamia sim/ na komputerze.
#pragma once
#include <stdint.h>

static const int MAPA_W = 330, MAPA_H = 320;       // obraz mapy z serwera bazy, RGB565
struct Stan {
  bool lacze = false;          // serwer bazy odpowiada
  char nazwa[44] = "";         // nazwa ekranu z panelu
  char widok[8] = "radar";     // radar | qr | off
  bool al = true, dz = true;   // pokazywać alarmy, dźwięk
  bool net = false, lora = false, gps = false;   // baza: internet, radio LoRa, pozycja GPS
  int mapaz = 0;               // rozmiar spakowanej mapy (bajty)
  char mapa[16] = "";          // numer obrazu mapy na serwerze (pusty: nie ma czego pokazać)
  int32_t wiek = -1;           // s od ostatnich danych z aplikacji dowódcy (-1: nie było)
  bool akcja = false, demo = false;
  int32_t trwa = -1; int zesp = 0, osob = 0, bez = 0;
  bool alarm = false; char alId[84] = "", alK[6] = "", alZes[36] = "", alSek[20] = "", alR[8] = "", alKi[4] = "";
  int32_t alOd = 0; float alKm = -1; int alAz = -1, alBat = -1, jeszcze = 0;
  char qr[128] = "", qrn[64] = "";   // kod dla gości i nazwa akcji, do której prowadzi
  uint32_t odebrano = 0;       // millis() odbioru — liczniki czasu tykają między pytaniami
};
/* spakowana mapa z serwera (zlib: paleta 256 × RGB565, potem numery kolorów) → obraz RGB565; rob: bufor roboczy MAPA_ROB. false: paczka uszkodzona */
static const int MAPA_ROB = 512 + MAPA_W * MAPA_H, MAPA_MAX = 120000;
bool mapaRozpakuj(const uint8_t* z, int n, uint8_t* rob, uint16_t* px);
/* false: to nie jest odpowiedź serwera bazy (stan bez zmian) */
bool stanZJson(const char* json, Stan& s, long* czas);

struct UiUst { int glos = 70, jasn = 90; bool obrot = false; char ssid[33] = "", serwer[40] = "", ip[20] = "", wersja[12] = ""; int rssi = 0; bool klucz = false; };
/* co użytkownik zrobił na ekranie */
struct UiAkcje {
  void (*przyjalem)(const char* id);
  void (*szukajWifi)();
  void (*polacz)(const char* ssid, const char* haslo);
  void (*kod)(const char* kod);
  void (*ust)(const UiUst& u);          // głośność, jasność, obrót
  void (*probaDzwieku)();
};
void uiStart(const UiAkcje& a, const UiUst& u);
void uiPamiec(const char* qr, const char* nazwa);      // po włączeniu: kod z pamięci, zanim odezwie się baza (także bez Wi-Fi)
void uiStan(const Stan& s);                            // nowe dane (z wątku LVGL)
void uiMapa(const uint16_t* px);                       // nowy obraz mapy; bufor należy do wołającego i ma zostać do następnego wywołania
void uiWifiLista(const char* nazwy[], const int* sila, int n);
void uiWynik(bool ok, const char* tekst);              // wynik łączenia z Wi-Fi albo kodu
void uiUst(const UiUst& u);                            // odświeża dane na karcie ustawień
void uiPierwsze(int krok);                             // 1: wybór Wi-Fi, 2: kod z panelu, 0: normalna praca
void uiLoop();                                         // co ok. 200 ms: zegary, brak łączności
/* 0 cisza, 1 SOS, 2 Wsparcie, 3 Odnaleziony — co ma teraz grać */
int uiDzwiek();
bool uiSwieci();                                       // false: ekran wygaszony (podświetlenie wyłączone)
