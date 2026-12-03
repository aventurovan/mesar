// Zaślepka Arduino dla symulatora ekranu M1 (kompilacja na komputerze).
#pragma once
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <math.h>
#define PROGMEM
#define pgm_read_byte(a) (*(const uint8_t*)(a))
#define pgm_read_word(a) (*(const uint16_t*)(a))
#define pgm_read_dword(a) (*(const uint32_t*)(a))
#define pgm_read_pointer(a) ((void*)(*(const uintptr_t*)(a)))
#define pgm_read_ptr(a) pgm_read_pointer(a)
#define F(x) (x)
typedef bool boolean;
class __FlashStringHelper;
class String { public: String(const char* s = "") : _s(s) {} const char* c_str() const { return _s; } unsigned length() const { return strlen(_s); } char charAt(unsigned i) const { return _s[i]; } const char* _s; };
#ifndef min
#define min(a,b) ((a)<(b)?(a):(b))
#endif
#ifndef abs
// stdlib
#endif
#define radians(d) ((d) * 0.017453292519943295)
