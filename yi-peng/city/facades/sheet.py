"""sheet.py: puts the raw cell pictures (scratch/raw) together: colour.webp, light.webp, mask.webp (the alpha of colour.webp on its own), their half-size twins and cells.json.
Extra, for a wall that opens up when one walks past it: depth-half.webp, grey = (metres behind the wall + 0.5) / 2, so 64 is the wall itself, 255 is 1.5 m back.

    uv run --quiet --no-project --with numpy --with pillow python sheet.py               all files
    uv run ... python sheet.py look=noodle_shop,bakery out=scratch/look.png              only a look at some cells, day beside night
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent; RAW = HERE/'scratch/raw'; PX, PY = 512, 410; OPT = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
SKY = 1.0            # set by calibrate(): brightness of a plain wall in the open against its own colour


def names():
    import ast; src = (HERE/'cells.py').read_text(); t = ast.parse(src); g = {}
    for q in t.body:
        if isinstance(q, ast.Assign) and getattr(q.targets[0], 'id', '') in ('ROWS', 'FLOOR'):
            v = q.value; g[q.targets[0].id] = ast.literal_eval(v) if not isinstance(v, ast.Call) else {k.arg: ast.literal_eval(k.value) for k in v.keywords}
    return [(n, g['FLOOR'].get(n, f)) for f, r in g['ROWS'] for n in r.split()]


def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a*12.92, 1.055*a**(1/2.4)-.055)


def shoulder(a, k=.80): return np.where(a < k, a, k+(1-k)*(1-np.exp(-(a-k)/(1-k))))       # bright things roll off softly instead of burning out


CONTACT = .42        # how much of the short-range shade (30 cm: under sills, behind frames) is laid over the picture


def day(n):
    d = np.load(RAW/f'{n}.day.npz'); rgb = d['rgb'].astype('f4')/SKY
    if 'ao' in d: a = np.clip(d['ao'].astype('f4'), 0, 1)[..., None]; rgb = rgb*(1-CONTACT*(1-a)*np.array((.92, 1., 1.05), 'f4'))
    return srgb(shoulder(rgb)), np.clip(d['mask'].astype('f4'), 0, 1)


def smooth(a, lo, hi): t = np.clip((a-lo)/(hi-lo), 0, 1); return t*t*(3-2*t)


def fade(ground):
    """light dies out before it reaches a border, so that a dark neighbour shows no edge (the pavement side of a ground floor stays)"""
    x, z = (np.arange(PX)+.5)/PX*4, (1-(np.arange(PY)+.5)/PY)*3.2; w = smooth(np.minimum(x, 4-x), .03, .17)[None, :]*smooth(3.2-z, .03, .20)[:, None]; return w*(smooth(z, .004, .04) if ground else smooth(z, .03, .12))[:, None]


FLOORS = {}


def night(n):
    """the lamps' own light. Every cell is brought to a like brightness: the shader decides how strongly it shines."""
    a = np.load(RAW/f'{n}.night.npz')['rgb'].astype('f4'); FLOORS or FLOORS.update(dict(names())); l = a@np.array((.2126, .7152, .0722), 'f4'); on = l[l > .02]
    if len(on) > 400: a = a*np.clip(LEVEL.get(n, .40)/np.percentile(on, 82), .3, 5.)
    a = np.maximum(a-.0025, 0)*fade(FLOORS[n] == 'ground')[..., None]; m = a.max(-1, keepdims=True); s = shoulder(m, .62)/np.maximum(m, 1e-6); w = np.clip((m-.9)/3., 0, 1)*.6; return srgb(a*s*(1-w)+shoulder(m, .62)*w)


LEVEL = dict(convenience_glass=.62, pharmacy=.52, laundry_machines=.52, clinic=.5, shutter_half_open=.24, folding_steel_gate=.22, garage_gate=.22, teak_house_ground=.20, garden_wall_with_gate=.22, house_porch=.30, school_corridor=.26, balcony_steel_rail=.22, balcony_plants=.24, balcony_concrete=.22, laundry_line=.24, hotel_balcony=.30, teak_balcony=.24, temple_door=.18, folding_teak_doors=.2, plain_door_and_window=.28)


def to8(a): return (np.clip(a, 0, 1)*255+.5).astype('u1')


def look(ns, out, cols=4, both=True):
    ns = [n for n in ns if (RAW/f'{n}.day.npz').exists()]; k = 2 if both else 1; rows = (len(ns)+cols-1)//cols; S = np.full((rows*(PY*k+8*k), cols*(PX+8), 3), 40, 'u1')
    for i, n in enumerate(ns):
        x, y = (i % cols)*(PX+8), (i//cols)*(PY*k+8*k); S[y:y+PY, x:x+PX] = to8(day(n)[0]); both and S.__setitem__((slice(y+PY+4, y+2*PY+4), slice(x, x+PX)), to8(night(n)))
    Image.fromarray(S).save(out); print(out, S.shape)


def join(P):
    """cells whose edge is a plaster pilaster get exactly the same edge: what differs (a little colour thrown back by bricks or curtains) fades out over the width of the pilaster"""
    w = 1-smooth(np.arange(14)+.5, 7, 14)[None, :, None]; box = lambda d: np.stack([np.convolve(np.pad(d[:, k], 8, mode='edge'), np.ones(17)/17, 'valid') for k in range(3)], -1)
    for ground in (True, False):
        G = [n for n in P if (FLOORS[n] == 'ground') == ground and P[n][1][60:340, 1:10].mean() > .8]
        for side in (slice(0, 14), slice(PX-1, PX-15, -1)):
            edge = {n: box(P[n][0][:, side][:, :6].mean(1)) for n in G}; ref = np.median([edge[n] for n in G], 0)
            for n in G: P[n][0][:, side] += (w*(ref-edge[n])[:, None]).astype('f4')


def main():
    N = names(); FLOORS.update(dict(N)); P = {n: tuple(np.array(q, 'f4') for q in day(n)) for n, _ in N if (RAW/f'{n}.day.npz').exists()}; join(P); C, L = np.zeros((PY*8, PX*8, 4), 'u1'), np.zeros((PY*8, PX*8, 3), 'u1'); info = json.loads((RAW/'info.json').read_text()); out = []
    for i, (n, floor) in enumerate(N):
        y, x = (i//8)*PY, (i % 8)*PX; out.append(dict(name=n, floor=floor, depth=round(max(0., info.get(n, {}).get('deep', 0)), 2)))
        if not (RAW/f'{n}.day.npz').exists(): print('missing', n); continue
        c, m = P[n]; C[y:y+PY, x:x+PX, :3] = to8(c); C[y:y+PY, x:x+PX, 3] = to8(m); L[y:y+PY, x:x+PX] = to8(night(n))
    D = np.full((PY*8, PX*8), .25, 'f4')
    for i, (n, _) in enumerate(N):
        f = RAW/f'{n}.day.npz'; d = np.load(f) if f.exists() else {}; y, x = (i//8)*PY, (i % 8)*PX
        if 'depth' in d: D[y:y+PY, x:x+PX] = np.clip((d['depth'].astype('f4')+.5)/2, 0, 1)
    d = to8(D.reshape(PY*4, 2, PX*4, 2).mean((1, 3))); Image.fromarray(d).save(HERE/'depth-half.webp', quality=88, method=6); print('depth-half', d.shape[::-1], (HERE/'depth-half.webp').stat().st_size//1000, 'kB')
    def save(a, name, q):
        im = Image.fromarray(a); im.save(HERE/f'{name}.webp', quality=q, method=6, exact=True, use_sharp_yuv=True, **(dict(alpha_quality=80) if a.shape[2] == 4 else {})); h = half(a); Image.fromarray(h).save(HERE/f'{name}-half.webp', quality=q+OPT_HALF.get(name, 4), method=6, exact=True, use_sharp_yuv=True, **(dict(alpha_quality=80) if a.shape[2] == 4 else {}))
        print(name, im.size, (HERE/f'{name}.webp').stat().st_size//1000, 'kB, half', h.shape[1::-1], (HERE/f'{name}-half.webp').stat().st_size//1000, 'kB')
    save(C, 'colour', int(OPT.get('q', 92))); save(L, 'light', int(OPT.get('ql', 78))); save(np.repeat(C[..., 3:], 3, -1), 'mask', 60); (HERE/'cells.json').write_text('[\n'+',\n'.join(' '+json.dumps(o) for o in out)+'\n]\n')


OPT_HALF = dict(colour=0, light=2)          # the half-size light sheet has the tightest limit


def half(a):
    """half size, averaged in linear light"""
    f = a.astype('f4')/255; lin = np.where(f <= .04045, f/12.92, ((f+.055)/1.055)**2.4); f[..., :3] = lin[..., :3]; h = f.reshape(a.shape[0]//2, 2, a.shape[1]//2, 2, -1).mean((1, 3)); h[..., :3] = srgb(h[..., :3]); return to8(h)


def calibrate():
    global SKY
    f = RAW/'plaster_blank.day.npz'
    if not f.exists(): return
    d = np.load(f); a, b = d['rgb'].astype('f4')[60:350, 60:450], d['alb'].astype('f4')[60:350, 60:450]; SKY = float(np.median(a/np.maximum(b, .01))); print('sky', round(SKY, 3))


if __name__ == '__main__':
    calibrate()
    if 'look' in OPT: look([n for n, _ in names()] if OPT['look'] == 'all' else OPT['look'].split(','), OPT.get('out', str(HERE/'scratch/look.png')), int(OPT.get('cols', 4)), 'dayonly' not in sys.argv)
    else: main()
