// MeSAR — klucz publiczny dowództwa (Ed25519) do sprawdzania podpisanych ramek AKCJA.
// Plik zapisuje workflow „Klucz dowództwa” (.github/workflows/klucz-dowodztwa.yml). Klucz prywatny jest tylko na serwerze.
// MESAR_CMD_KEY_ON 0 = klucza jeszcze nie ma: radio przyjmuje AKCJA bez podpisu (jak firmware do 0.14).
#pragma once
#define MESAR_CMD_KEY_ON 0
static const uint8_t MESAR_CMD_PUB[32] = { 0 };
