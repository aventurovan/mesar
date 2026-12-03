#!/usr/bin/env python3
"""MeSAR — zasoby ekranu ThinkNode M1: czcionki (Liberation Sans, z polskimi znakami) i logo jako bitmapy 1-bit.
Uruchom: python3 firmware/tools/m1_assets.py  → zapisuje companion_sar/ui-m1/M1Fonts.h i M1Logo.h
Wymaga: Pillow, czcionki Liberation (fonts-liberation). Logo: tools/mesar-logo-mask.png (czarne na białym, wycinek 690x585 x3)."""
import os
from PIL import Image, ImageFont, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'companion_sar', 'ui-m1')
FD = '/usr/share/fonts/truetype/liberation/'
EXTRA = 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ·−°×„”…–—'          # kody 0x7F.. (patrz m1::u8 w M1Screens.cpp)
CHARS = [chr(c) for c in range(0x20, 0x7F)] + list(EXTRA)
FONTS = [('R12', 'LiberationSans-Regular.ttf', 12), ('B11', 'LiberationSans-Bold.ttf', 11), ('B13', 'LiberationSans-Bold.ttf', 13),
         ('B16', 'LiberationSans-Bold.ttf', 16), ('B22', 'LiberationSans-Bold.ttf', 22), ('B29', 'LiberationSans-Bold.ttf', 29)]

def font(name, file, px):
    f = ImageFont.truetype(FD + file, px)
    bits, glyphs = [], []
    for ch in CHARS:
        adv = int(round(f.getlength(ch)))
        mask, off = f.getmask2(ch, mode='1', anchor='ls')
        w, h = mask.size
        start = len(bits) // 8
        if w and h:
            px_ = list(mask)
            for y in range(h):
                for x in range(w): bits.append(1 if px_[y * w + x] else 0)
            while len(bits) % 8: bits.append(0)
        glyphs.append((start, w, h, adv, off[0], off[1]))
    by = [sum(bits[i + k] << (7 - k) for k in range(8)) for i in range(0, len(bits), 8)]
    asc, desc = f.getmetrics()
    s = f'const uint8_t M1_{name}_bm[] PROGMEM = {{\n' + ''.join(('  ' if i % 20 == 0 else '') + f'0x{b:02X},' + ('\n' if i % 20 == 19 else '') for i, b in enumerate(by)) + '\n};\n'
    s += f'const GFXglyph M1_{name}_gl[] PROGMEM = {{\n' + ''.join(f'  {{{g[0]},{g[1]},{g[2]},{g[3]},{g[4]},{g[5]}}},\n' for g in glyphs) + '};\n'
    s += f'const GFXfont M1_{name} PROGMEM = {{ (uint8_t*)M1_{name}_bm, (GFXglyph*)M1_{name}_gl, 0x20, 0x{0x20 + len(CHARS) - 1:02X}, {asc + desc} }};\n\n'
    return s, len(by)

def bitmap(name, img):
    w, h = img.size; px = img.load(); by = []
    for y in range(h):
        for x0 in range(0, w, 8):
            by.append(sum((1 if x0 + k < w and px[x0 + k, y] else 0) << (7 - k) for k in range(8)))
    return (f'#define {name}_W {w}\n#define {name}_H {h}\nconst uint8_t {name}[] PROGMEM = {{\n' +
            ''.join(('  ' if i % 20 == 0 else '') + f'0x{b:02X},' + ('\n' if i % 20 == 19 else '') for i, b in enumerate(by)) + '\n};\n\n'), len(by)

def part(mask, box, scale):
    """wycinek maski (jednostki wycinka 690x585) → 1-bit w skali; True = atrament"""
    x0, y0, x1, y1 = [v * 3 for v in box]
    c = mask.crop((x0, y0, x1, y1)).convert('L').point(lambda v: 255 - v)
    w, h = max(1, round((x1 - x0) / 3 * scale)), max(1, round((y1 - y0) / 3 * scale))
    return c.resize((w, h), Image.LANCZOS).point(lambda v: 255 if v > 110 else 0).convert('1')

def tagline(width, px):
    f = ImageFont.truetype(FD + 'LiberationSans-Regular.ttf', px); t = 'OFF-GRID SEARCH & RESCUE'
    ws = [f.getlength(c) for c in t]; gap = (width - sum(ws)) / (len(t) - 1)
    im = Image.new('1', (width, px + 3), 0); d = ImageDraw.Draw(im); d.fontmode = '1'; x = 0.0
    for c, w in zip(t, ws): d.text((round(x), 0), c, font=f, fill=1); x += w + gap
    return im

def main():
    total = 0
    s = '#pragma once\n// WYGENEROWANE przez firmware/tools/m1_assets.py — nie edytuj ręcznie.\n// Liberation Sans (SIL OFL 1.1). Znaki 0x20–0x7E + polskie i kilka symboli od 0x7F (kolejność: ' + EXTRA + ').\n#include <Adafruit_GFX.h>\n\n'
    for n, f, p in FONTS:
        t, b = font(n, f, p); s += t; total += b + len(CHARS) * 7
    open(os.path.join(OUT, 'M1Fonts.h'), 'w', encoding='utf-8').write(s)
    mask = Image.open(os.path.join(HERE, 'mesar-logo-mask.png'))
    IC, WD = (215, 18, 435, 240), (20, 335, 668, 520)
    def compose(H, ic_s, ic_y, wd_s, wd_y, tag_px, tag_y):
        im = Image.new('1', (200, H), 0)
        a = part(mask, IC, ic_s); im.paste(a, ((200 - a.width) // 2, ic_y))
        b = part(mask, WD, wd_s); im.paste(b, ((200 - b.width) // 2, wd_y))
        if tag_px: t = tagline(round(600 * wd_s), tag_px); im.paste(t, ((200 - t.width) // 2 - round(10 * wd_s), tag_y))
        return im
    start = compose(172, 0.30, 12, 0.255, 92, 9, 145)
    off = compose(152, 0.42, 8, 0.19, 106, 0, 0)
    # ikona satelity 14x14 (korpus + dwa panele pod kątem 45°, łuk anteny)
    S = 8; big = Image.new('L', (14 * S, 14 * S), 0); d = ImageDraw.Draw(big)
    import math
    def rot(pts, a=-45, cx=5.8, cy=5.8, k=0.72):
        r = math.radians(a); return [((cx + (x * math.cos(r) - y * math.sin(r)) * k) * S, (cy + (x * math.sin(r) + y * math.cos(r)) * k) * S) for x, y in pts]
    for box in ((-2.5, -4, 2.5, 4), (-9.5, -2.5, -4, 2.5), (4, -2.5, 9.5, 2.5)):
        x0, y0, x1, y1 = box; d.polygon(rot([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]), fill=255)
    arc = [(3.5 * math.cos(math.radians(t)), 8 + 3.5 * math.sin(math.radians(t))) for t in range(0, 181, 10)]
    d.line(rot(arc), fill=255, width=int(1.6 * S))
    sat = big.resize((14, 14), Image.LANCZOS).point(lambda v: 255 if v > 100 else 0).convert('1')
    s = '#pragma once\n// WYGENEROWANE przez firmware/tools/m1_assets.py z tools/mesar-logo-mask.png — nie edytuj ręcznie.\n#include <Arduino.h>\n\n'
    for n, im in (('M1_LOGO_START', start), ('M1_LOGO_OFF', off), ('M1_SAT', sat)):
        t, b = bitmap(n, im); s += t; total += b
        im.point(lambda v: 0 if v else 255).save(f'/tmp/{n}.png')
    open(os.path.join(OUT, 'M1Logo.h'), 'w', encoding='utf-8').write(s)
    # logo dla Wio Tracker L1 (OLED 128x64): ikona i napis obok siebie, 128x52
    wl = Image.new('1', (128, 52), 0)
    ic = part(mask, IC, 0.17); wl.paste(ic, (4, (52 - ic.height) // 2))
    wd = part(mask, WD, 0.13); wl.paste(wd, (128 - wd.width - 3, (52 - wd.height) // 2 + 2))
    t, b = bitmap('WIO_LOGO', wl); total += b
    wl.point(lambda v: 255 if v else 0).save('/tmp/WIO_LOGO.png')
    open(os.path.join(HERE, '..', 'companion_sar', 'ui-wio', 'WioLogo.h'), 'w', encoding='utf-8').write('#pragma once\n// WYGENEROWANE przez firmware/tools/m1_assets.py z tools/mesar-logo-mask.png — nie edytuj ręcznie.\n#include <Arduino.h>\n\n' + t)
    print('zasoby razem ~', total, 'B')

if __name__ == '__main__': main()
