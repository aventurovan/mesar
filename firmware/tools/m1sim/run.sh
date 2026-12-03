#!/bin/sh
# Symulator ekranów M1: kompiluje rysowanie (M1Screens.cpp) z Adafruit_GFX na komputerze i skleja podgląd PNG.
# Użycie: sh firmware/tools/m1sim/run.sh [katalog z Adafruit-GFX-Library]   (domyślnie pobiera do /tmp/m1sim/gfx)
set -e
cd "$(dirname "$0")"
GFX=${1:-/tmp/m1sim/gfx}
[ -d "$GFX" ] || git clone -q --depth 1 https://github.com/adafruit/Adafruit-GFX-Library "$GFX"
mkdir -p out
g++ -std=c++17 -O1 -w -DARDUINO=200 -I. -I"$GFX/src" -o out/m1sim main.cpp ../../companion_sar/ui-m1/M1Screens.cpp "$GFX/src/Adafruit_GFX.cpp"
./out/m1sim
python3 - <<'PY'
import glob
from PIL import Image
fs = sorted(glob.glob('out/*.pgm')); cols = 3; S = 2
rows = (len(fs) + cols - 1) // cols
sheet = Image.new('L', (cols * (200 * S + 16) + 16, rows * (200 * S + 16) + 16), 90)
for i, f in enumerate(fs):
    im = Image.open(f).resize((200 * S, 200 * S), Image.NEAREST)
    sheet.paste(im, (16 + (i % cols) * (200 * S + 16), 16 + (i // cols) * (200 * S + 16)))
sheet.save('out/ekrany.png'); print('out/ekrany.png', len(fs), 'ekranów')
PY
