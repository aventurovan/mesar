#!/usr/bin/env bash
# Czcionki (Inter, OFL) i logo dla ekranu 3,5" → lib/ui/f_*.c, logo.c. Uruchamiać tylko po zmianie rozmiarów.
# Wymaga: npm i @expo-google-fonts/inter@0.2.3 lv_font_conv@1.5.3 (katalog w $1), python3 z Pillow
set -e
N="$1/node_modules"; T="$N/@expo-google-fonts/inter"; O="$(cd "$(dirname "$0")/.." && pwd)/lib/ui"
R='0x20-0x7E,0xA0,0xB0,0xB7,0xD3,0xF3,0x104-0x107,0x118,0x119,0x141-0x144,0x15A,0x15B,0x179-0x17C,0x2013,0x201D,0x201E,0x2026'
f() { "$N/.bin/lv_font_conv" --font "$T/$2" -r "$3" --size "$4" --bpp 4 --format lvgl --no-compress --lv-include lvgl.h $5 --lv-font-name "$1" -o "$O/$1.c"; }
f f16 Inter_500Medium.ttf    "$R" 16
f f18 Inter_600SemiBold.ttf  "$R" 18 "--lv-fallback lv_font_montserrat_18"
f f23 Inter_700Bold.ttf      "$R" 23
f f28 Inter_700Bold.ttf      "$R" 28
f f36 Inter_800ExtraBold.ttf "$R" 36
f f46 Inter_800ExtraBold.ttf '0x20,0x30-0x3A' 46
f f62 Inter_800ExtraBold.ttf '0x20,0x30-0x3A,0x4F,0x53' 62
python3 - "$O" "$(dirname "$0")/../../tools/mesar-logo-mask.png" <<'P'
import sys
from PIL import Image
i = Image.open(sys.argv[2]).convert('L').crop((70, 1035, 1980, 1552)); o = '#include "lvgl.h"\n/* logo MeSAR z firmware/tools/mesar-logo-mask.png (maska A8, kolor nadaje program) */\n'
for w in (142, 164):
    h = round(w * 517 / 1910); m = i.resize((w, h), Image.LANCZOS); d = bytes(255 - x for x in m.tobytes())
    o += f'static const uint8_t m{w}[] = {{{",".join(map(str, d))}}};\nconst lv_image_dsc_t logo{w} = {{ .header = {{ .magic = LV_IMAGE_HEADER_MAGIC, .cf = LV_COLOR_FORMAT_A8, .w = {w}, .h = {h}, .stride = {w} }}, .data_size = sizeof(m{w}), .data = m{w} }};\n'
open(sys.argv[1] + '/logo.c', 'w').write(o)
P
