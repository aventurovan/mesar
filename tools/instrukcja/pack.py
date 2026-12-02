"""PNG ze zrzutów → WebP do instrukcji (mniejsze pliki). python3 tools/instrukcja/pack.py <z> <do> [<do-kontrolnych>]"""
import sys, os, glob
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
chk = sys.argv[3] if len(sys.argv) > 3 else dst; os.makedirs(chk, exist_ok=True)   # zrzuty kontrolne „v-…” osobno (nie na stronę)
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    im = Image.open(f).convert('RGB')
    if im.width > 1600: im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
    out = os.path.join(chk if os.path.basename(f).startswith('v-') else dst, os.path.basename(f)[:-4] + '.webp'); im.save(out, 'WEBP', quality=82, method=6)
    print(os.path.basename(out), os.path.getsize(out) // 1024, 'kB')
