"""make.py: the Blender cards of the six places as postcards for the game: <place>-<1..3>.webp (1600 x 900) and a small one for the album (<place>-<n>-s.webp, 480 x 270).
usage: uv run --no-project --with pillow python -I postcards/make.py        # only cards that are newer than their postcard are written"""
from pathlib import Path
from PIL import Image
D = Path(__file__).resolve().parent; Z = D.parent/'zones'; total = 0
for z in ('ping', 'thaphae', 'street', 'chediluang', 'doisuthep', 'sea'):
    for n in (1, 2, 3):
        src = Z/z/f'card-{n}.png'
        for tail, size, q in (('', (1600, 900), 84), ('-s', (480, 270), 80)):
            out = D/f'{z}-{n}{tail}.webp'
            if not out.exists() or out.stat().st_mtime < src.stat().st_mtime: Image.open(src).convert('RGB').resize(size, Image.LANCZOS).save(out, quality=q, method=6); print('WROTE', out.name, out.stat().st_size//1000, 'KB')
            total += out.stat().st_size
print('POSTCARDS', round(total/1e6, 2), 'MB')
