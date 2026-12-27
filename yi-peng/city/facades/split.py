"""The sheets for the browser: split.py SHEETS OUT
SHEETS/colour.webp has the mask of the plaster in its alpha channel. Some browsers throw colours away where the alpha is 0, so the mask
becomes a file of its own, at half the size; the colour loses its alpha. The lights are copied as they are."""
import os, shutil, sys
from PIL import Image
source, out = sys.argv[1:3]
for name in ('colour', 'colour-half'):
    a = Image.open(os.path.join(source, name + '.webp')); a.load(); r, g, b, m = a.convert('RGBA').split()
    Image.merge('RGB', (r, g, b)).save(os.path.join(out, name + '.webp'), quality=86, method=6)
    if name == 'colour-half': m.save(os.path.join(out, 'mask-half.webp'), quality=80, method=6)
for name in ('light', 'light-half', 'depth-half'):
    if os.path.realpath(source) != os.path.realpath(out): shutil.copyfile(os.path.join(source, name + '.webp'), os.path.join(out, name + '.webp'))
print({n: os.path.getsize(os.path.join(out, n)) for n in sorted(os.listdir(out)) if n.endswith('.webp')})
