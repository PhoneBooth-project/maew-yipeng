"""Doi Suthep's real shape -> city/hill.bin + city/hill.json: ground height in decimetres above the old city, one point every 40 m.

  uv run --quiet --with pillow --with numpy python lib/make_hill.py <folder with terrarium tiles z13>

Heights: Mapzen / Tilezen terrain tiles on AWS Open Data (NASA SRTM and others), public. The city itself is drawn flat (height 0): the real slope
fades in between x = -3600 and x = -5000. ground(x, z) in the game and kit.ground() in Blender read this one file."""
import json, math, sys
import numpy as np
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parents[1]; LAT, LON = 18.7883, 98.9859; KX, KZ = 111320*math.cos(math.radians(LAT)), 110640; Z = 13; N = 2**Z
T = {tuple(map(int, p.stem.split('-')[1:])): p for p in Path(sys.argv[1]).glob('13-*.png')}; xs = sorted({k[0] for k in T}); ys = sorted({k[1] for k in T}); big = np.zeros((256*len(ys), 256*len(xs)))
for (x, y), p in T.items():
    a = np.asarray(Image.open(p).convert('RGB')).astype(float); big[(y-ys[0])*256:(y-ys[0]+1)*256, (x-xs[0])*256:(x-xs[0]+1)*256] = a[..., 0]*256+a[..., 1]+a[..., 2]/256-32768
def elev(x, z):
    lon, lat = LON+np.asarray(x)/KX, np.radians(LAT-np.asarray(z)/KZ); u = ((lon+180)/360*N-xs[0])*256-.5; v = ((1-np.arcsinh(np.tan(lat))/math.pi)/2*N-ys[0])*256-.5
    i, j = np.clip(np.floor(u).astype(int), 0, big.shape[1]-2), np.clip(np.floor(v).astype(int), 0, big.shape[0]-2); a, b = u-i, v-j
    return big[j, i]*(1-a)*(1-b)+big[j, i+1]*a*(1-b)+big[j+1, i]*(1-a)*b+big[j+1, i+1]*a*b
S = 40; X = np.arange(-15200, -3400, S); Y = np.arange(-9000, 5601, S); gx, gz = np.meshgrid(X, Y); base = float(np.median(elev(gx*0+np.linspace(-700, 700, gx.shape[1]), gz*.08))) if xs[-1] >= 6349 else 310.
e = elev(gx, gz); t = np.clip((-3600-gx)/1400, 0, 1); w = t*t*(3-2*t); h = np.maximum(0, e-base)*w
q = lambda d, wide: (lambda k: k*k*(3-2*k))(np.clip(d/wide, 0, 1)); h *= q(gx-X[0]-300, 2600)*q(gz-Y[0]-300, 1500)*q(Y[-1]-gz-300, 1500)          # the range ends in the sea (the sea is made up)
(ROOT/'city/hill.bin').write_bytes(np.round(h*10).astype('<i2').tobytes()); json.dump(dict(x0=int(X[0]), z0=int(Y[0]), step=S, nx=len(X), nz=len(Y), unit=.1, city_level=base, note='row by row from north (z0) to south, west to east; metres = value * unit'), open(ROOT/'city/hill.json', 'w'))
s = np.clip(1.2*(h[:-1, :-1]-h[1:, 1:])/S+.55, 0, 1); im = Image.fromarray((np.dstack([s*(.45+.55*h[:-1, :-1]/h.max()), s*.8, s*.55])*255).astype('uint8')); im.save('hill.png')
print('HILL', h.shape, 'top', round(h.max()), 'temple', elev(-6777, -1841).round(1), 'road below', elev(-6925, -1831).round(1), 'x-5259', elev(np.full(5, -5259), np.linspace(-6000, 4000, 5)).round(), 'x-3600', elev(np.full(5, -3600), np.linspace(-6000, 4000, 5)).round())
