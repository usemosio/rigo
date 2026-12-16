# Same moments, same views: control | agent edit A | agent edit B (from the consumer run's PNGs).
# Usage: python -I tools/dev/v51-consumer-sheet.py <consumer/out> <out.jpg>   (needs Pillow)
import sys
from PIL import Image, ImageDraw, ImageFont
src, out = sys.argv[1], sys.argv[2]
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
cols = [('character', 'kontrol (1.50 m)'), ('character.agent-a', 'agen A (1.63 m, kepala kecil)'), ('character.agent-b', 'agen B (1.36 m, kepala besar)')]
rows = [('f030', 'front', 'f030 · depan'), ('f104', 'front', 'f104 · depan'), ('f104', 'close', 'f104 · close-up'), ('f179', 'threequarter', 'f179 · 3/4'), ('f212', 'side', 'f212 · samping'), ('f212', 'close', 'f212 · close-up'), ('f300', 'threequarter', 'f300 · 3/4'), ('f330', 'close', 'f330 · close-up')]
W, H = 400, 300
img = Image.new('RGB', (130 + W * 3, 34 + H * len(rows)), '#163c35'); dr = ImageDraw.Draw(img)
for j, (_, t) in enumerate(cols): dr.text((130 + W * j + W / 2, 17), t, fill='#fff6e4', anchor='mm', font=font)
for i, (f, v, t) in enumerate(rows):
    dr.text((65, 34 + H * i + H / 2), t, fill='#fff6e4', anchor='mm', font=font)
    for j, (c, _) in enumerate(cols): img.paste(Image.open(f'{src}/{c}/{f}-{v}.png').convert('RGB').resize((W, H)), (130 + W * j, 34 + H * i))
img.save(out, quality=86); print(img.size)
