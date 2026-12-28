"""Where the mountain is wooded: city/woods.bin, read from the two satellite pictures of the game.

  uv run --no-project --with numpy --with pillow python -I city/tools/woods.py city

One value from 0 to 15 for every 40 m between -16000 and -3600 (west to east) and -9600 and 6400 (north to south), two in a byte, row by row from the north:
how much of a dot is dark green, that is crowns; pale green is grass, bright is a field, a roof or bare soil. game/forest.js plants by it. Contains modified
Copernicus Sentinel data 2026, see NOTICE.md."""
import os, sys
import numpy as np
from PIL import Image

folder, STEP, X0, Z0, W, H = sys.argv[1], 40, -16000, -9600, 310, 400
total, weight = np.zeros((H, W)), np.zeros((H, W))
for name, (x0, z0, x1, z1), sure in (('satellite-west.jpg', (-16000, -9800, -7000, 6400), 1e-6), ('satellite.jpg', (-9000, -9000, 9000, 9000), 1)):
    c = (np.asarray(Image.open(os.path.join(folder, name)).convert('RGB')).astype('f8') / 255) ** 2.2; s = c.sum(2) + 1e-6
    leafy = np.clip(((2 * c[..., 1] - c[..., 0] - c[..., 2]) / s - .02) / .13, 0, 1) * np.clip((.17 - s / 3) / .07, 0, 1); h, w = s.shape
    X, Z = x0 + (np.arange(w) + .5) * (x1 - x0) / w, z0 + (np.arange(h) + .5) * (z1 - z0) / h; i, j = np.floor((X - X0) / STEP).astype(int), np.floor((Z - Z0) / STEP).astype(int)
    a, b = (i >= 0) & (i < W), (j >= 0) & (j < H); jj, ii = np.meshgrid(j[b], i[a], indexing='ij')
    np.add.at(total, (jj, ii), leafy[np.ix_(b, a)] * sure); np.add.at(weight, (jj, ii), sure)
v = np.round(15 * total / np.maximum(weight, 1e-9)).astype('u1')
open(os.path.join(folder, 'woods.bin'), 'wb').write((v[:, 0::2] | v[:, 1::2] << 4).tobytes())
print('dots', v.shape, 'wooded', round(float((v > 7).mean()), 2), 'bare', round(float((v < 3).mean()), 2), 'bytes', W * H // 2); Image.fromarray(v * 17).save('/tmp/ot/woods.png') if os.path.isdir('/tmp/ot') else None
