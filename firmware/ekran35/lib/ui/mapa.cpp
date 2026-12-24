#include "ui.h"
#include <stdlib.h>
#ifdef ESP_PLATFORM
#include <rom/miniz.h>          // rozpakowywanie jest w pamięci ROM układu
static bool rozpakuj(const uint8_t* z, size_t n, uint8_t* o, size_t on) {
  tinfl_decompressor* t = (tinfl_decompressor*)malloc(sizeof(tinfl_decompressor)); if (!t) return false; tinfl_init(t);
  size_t in = n, wy = on; tinfl_status s = tinfl_decompress(t, z, &in, o, o, &wy, TINFL_FLAG_PARSE_ZLIB_HEADER | TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF); free(t); return s == TINFL_STATUS_DONE && wy == on;
}
#else
#include <zlib.h>
static bool rozpakuj(const uint8_t* z, size_t n, uint8_t* o, size_t on) { uLongf w = on; return uncompress(o, &w, z, n) == Z_OK && w == on; }
#endif
bool mapaRozpakuj(const uint8_t* z, int n, uint8_t* rob, uint16_t* px) {
  if (n < 8 || !rozpakuj(z, n, rob, MAPA_ROB)) return false;
  for (int i = 0; i < MAPA_W * MAPA_H; i++) { const uint8_t* k = rob + 2 * rob[512 + i]; px[i] = k[0] | k[1] << 8; } return true;
}
