/* Konfiguracja buildu. Workflow wpisuje tu adres serwera łącza internetowego (zmienna repozytorium MESAR_DOMAIN → wss://api.<domena>).
 * Puste = aplikacja zgaduje z adresu strony (app.<domena> → api.<domena>) albo bierze adres z Ustawień. */
export const NET_URL = '';
/* wersja aplikacji (5.12.2026): workflow wpisuje numer buildu — IPA „0.1.N”, APK „0.1.N”, strona „web-N”; „dev” = z repozytorium */
export const APP_VERSION = 'dev';
export const APP_BUILT = '';
/* wersja z serwera bazy w wozie (local.mesar.pl, 16.12.2026): logowanie przez serwer bazy (działa bez internetu) — wpisuje mesarctl przy wdrożeniu */
export const BAZA = false;
