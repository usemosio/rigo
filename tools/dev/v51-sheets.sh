#!/usr/bin/env bash
# Matrix stills (six configurations × four views at three moments) and the "V5.1 now" column of the
# before/after sheet, from the current build. Needs Pillow: PY=/path/to/python-with-pillow.
set -euo pipefail
E=${1:-out/v51}; PY=${PY:-python3}; T=examples/handling/pak-arif/tools
spec="104:1:0.31,104:3,104:1,104:4,212:1:0.31,212:3,212:1,212:4,300:1:0.31,300:3,300:1,300:4,330:1:0.31,330:4"
for c in control wardrobe short tall shortArm chibi; do rm -rf $E/stills/$c; node $T/stills.ts $E/Pak-Arif-Engine.html $E/stills/$c "$spec" examples/handling/pak-arif/variants/matrix/$c.json >/dev/null; done
tmp=$(mktemp -d); node $T/compare.ts stills $E/Pak-Arif-Engine.html $E/Pak-Arif-Engine.html $tmp "30:3,104:2,179:4,290:4,300:1,320:4,352:4" >/dev/null
for f in $tmp/*-articulated.png; do b=$(basename $f -articulated.png); cp $f $E/ba3/now/$b.png; done; rm -rf $tmp
$PY -I - $E <<'PYEOF'
import sys, os
from PIL import Image, ImageDraw, ImageFont
E = sys.argv[1]
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
cases = ['control', 'wardrobe', 'short', 'tall', 'shortArm', 'chibi']
views = [('m1-y0.31-z1', 'depan'), ('m3-y0-z1', 'samping'), ('m1-y0-z1', 'tiga perempat'), ('m4-y0-z1', 'close-up')]
W, H = 360, 270
for fr in ['104', '212', '300']:
    img = Image.new('RGB', (120 + W * 4, 30 + H * len(cases)), '#163c35'); dr = ImageDraw.Draw(img)
    for j, (v, t) in enumerate(views): dr.text((120 + W * j + W / 2, 15), f'f{fr} · {t}', fill='#fff6e4', anchor='mm', font=font)
    for i, c in enumerate(cases):
        dr.text((60, 30 + H * i + H / 2), c, fill='#fff6e4', anchor='mm', font=font)
        for j, (v, t) in enumerate(views): img.paste(Image.open(f'{E}/stills/{c}/f{fr}-{v}.png').convert('RGB').resize((W, H)), (120 + W * j, 30 + H * i))
    img.save(f'{E}/matrix-f{fr}.jpg', quality=88)
d = f'{E}/ba3'; keys = sorted(os.listdir(f'{d}/now')); W, H = 480, 360
img = Image.new('RGB', (W * 3, 40 + H * len(keys)), '#163c35'); dr = ImageDraw.Draw(img)
for j, t in enumerate(['Referensi V5', 'Port V5 (sebelum V5.1, 8edf5e7)', 'V5.1 final']): dr.text((W * j + W / 2, 20), t, fill='#fff6e4', anchor='mm', font=font)
for i, k in enumerate(keys):
    for j, s in enumerate(['v5', 'port', 'now']): img.paste(Image.open(f'{d}/{s}/{k}').convert('RGB'), (W * j, 40 + H * i))
    dr.text((8, 48 + H * i), k[:-4].replace('-m', ' · view '), fill='#163c35', font=font)
img.save(f'{E}/before-after-v51.jpg', quality=88)
print('sheets ok')
PYEOF
