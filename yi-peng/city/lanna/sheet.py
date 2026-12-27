"""sheet.py: many small pictures on one.   uv run --no-project --with pillow python sheet.py out.jpg columns width height picture..."""
import sys
from PIL import Image, ImageDraw, ImageFont

out, cols, w, h, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5:]; rows = (len(files)+cols-1)//cols; S = Image.new('RGB', (cols*w, rows*h), '#1d1f22'); d = ImageDraw.Draw(S)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB'); im.thumbnail((w-4, h-4)); x, y = i % cols*w+2, i//cols*h+2; S.paste(im, (x, y)); name = f.split('/')[-1].rsplit('.', 1)[0].split('-')[1].upper(); d.text((x+9, y+7), name, fill='#1d1f22', font=ImageFont.load_default(17)); d.text((x+8, y+6), name, fill='#fff4d8', font=ImageFont.load_default(17))
S.save(out, quality=87, optimize=True); print(out, S.size)
