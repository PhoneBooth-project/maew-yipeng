"""shape.py: corners and faces for small buildings, without Blender, so the same model can be counted anywhere and rendered where Blender is.

Every part is drawn in its own frame: the front looks to -Y, X runs to the right as seen from the front, Z is up, metres.
`with s.put(at, turn, size):` places what is drawn inside; a negative size in x mirrors it (faces are turned round by themselves).
A face has a paint (name in PAINT), a tone (brightness or r, g, b factors) and, if wanted, one brightness per corner (`shade`), which is how rows of
tiles get their dark upper edge without a single extra triangle.
"""
import math, random
from contextlib import contextmanager

TAU = math.tau
#            colour     grain      rough  spread of brightness between pieces
PAINT = dict(
    white=('#e9e2d2', 'plaster', .82, .03), white_old=('#cfc6b1', 'plaster', .86, .06), cream=('#e6d3a6', 'plaster', .7, .04), ochre=('#d9b77c', 'plaster', .8, .05),
    stucco=('#c9b591', 'stone', .85, .06), stone=('#a59c8d', 'stone', .88, .07), stone_dark=('#77705f', 'stone', .9, .07), step=('#a4553c', 'stone', .8, .06), step_grey=('#a8a093', 'stone', .85, .06),
    brick=('#a3644a', 'stone', .9, .10), brick_light=('#bd7a58', 'stone', .9, .08), brick_old=('#8b6450', 'stone', .92, .13), brick_dark=('#64483a', 'stone', .93, .12), algae=('#564a40', 'stone', .95, .12), lime=('#c9b08a', 'stone', .9, .08),
    tile_brown=('#a15533', 'tile', .72, .07), tile_burnt=('#d0643a', 'tile', .7, .07), tile_flame=('#d25a36', 'tile', .7, .07), tile_deep=('#8c4a30', 'tile', .74, .07), tile_orange=('#c0602f', 'tile', .68, .07), tile_dark=('#5b4034', 'tile', .8, .08), tile_red=('#a8482e', 'tile', .7, .07), tile_green=('#4d6f5a', 'tile', .62, .06), ridge=('#d8cfbd', 'plaster', .8, .04),
    red=('#8f1f1a', 'wood', .55, .05), red_dark=('#5c1914', 'wood', .6, .06), red_bright=('#b3281f', 'wood', .5, .05), maroon=('#43120f', 'wood', .7, .05),
    teak=('#5b3a26', 'wood', .7, .10), teak_dark=('#38241a', 'wood', .75, .10), teak_light=('#7d5434', 'wood', .7, .09), black=('#1d1613', 'wood', .6, .06), dark=('#120e0c', 'none', .95, 0.), pane=('#36424a', 'none', .4, .06),
    glass_green=('#2f7d62', 'none', .3, .10), glass_blue=('#2b5c93', 'none', .3, .10), silver=('#c4c8c6', 'plaster', .45, .05), moss=('#5d6340', 'leaf', .9, .15), leaf=('#4c7433', 'leaf', .85, .18), leaf_light=('#7f9c45', 'leaf', .85, .15),
    gold=('#f0ae4a', 'gold', .35, .05), gold_deep=('#c67f2c', 'gold', .35, .06), gold_pale=('#f6d28a', 'gold', .35, .04), bronze=('#8c6a35', 'gold', .4, .06),
    gilt=('#c98f3a', 'gold', .35, .0), mix=('#8a7a66', 'plaster', .8, .0))              # only for far models: carved gilding seen as one surface, and a wall with everything on it
GOLD = {k for k, v in PAINT.items() if v[1] == 'gold'}
KIN = [('tile_',), ('white', 'white_old', 'cream', 'ochre', 'stucco', 'ridge', 'silver'), ('gold', 'gold_deep', 'gold_pale', 'bronze'), ('red', 'red_dark', 'red_bright', 'maroon'), ('teak', 'teak_dark', 'teak_light', 'black', 'dark'), ('brick', 'brick_old', 'brick_dark', 'brick_light', 'algae', 'moss', 'lime', 'stucco'), ('step', 'step_grey', 'stone', 'stone_dark'), ('leaf', 'leaf_light', 'moss')]


def kin(paint):
    """the paints of a near model whose colours a far face of this paint may take"""
    if paint in ('gilt', 'mix'): return set(PAINT)
    return {p for p in PAINT for k in KIN if any(paint.startswith(q) if q[-1] == '_' else paint == q for q in k) and any(p.startswith(q) if q[-1] == '_' else p == q for q in k)} or {paint}


def _mul(a, b):
    """a after b, both 3x4"""
    r = [[sum(a[i][k]*b[k][j] for k in range(3))+(a[i][3] if j == 3 else 0.) for j in range(4)] for i in range(3)]
    return tuple(map(tuple, r))


def _det(m):
    return (m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]))


def lerp(a, b, t): return tuple(p+(q-p)*t for p, q in zip(a, b))


def sub(a, b): return tuple(p-q for p, q in zip(a, b))


def unit(a):
    n = math.sqrt(sum(p*p for p in a)) or 1.
    return tuple(p/n for p in a)


def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


class Shape:
    def __init__(s, name, seed=1):
        s.name, s.v, s.f, s.paint, s.tone, s.shade, s.soft = name, [], [], [], [], [], []
        s.M, s.rng, s.info = None, random.Random(seed), {}

    # ------------------------------------------------------------ placing
    @contextmanager
    def put(s, at=(0, 0, 0), turn=0., size=(1, 1, 1), tilt=None):
        """tilt = (a, b, c) columns of a free 3x3 frame instead of turn"""
        c, q = math.cos(math.radians(turn)), math.sin(math.radians(turn)); x, y, z = size; old = s.M
        L = ((c*x, -q*y, 0, at[0]), (q*x, c*y, 0, at[1]), (0, 0, z, at[2])) if tilt is None else tuple((tilt[0][i]*x, tilt[1][i]*y, tilt[2][i]*z, at[i]) for i in range(3))
        s.M = L if old is None else _mul(old, L)
        try: yield s
        finally: s.M = old

    def both(s):
        """for _ in s.both(): draw the right half; it comes out on both sides"""
        for side in (1, -1):
            with s.put(size=(side, 1, 1)): yield side

    def add(s, verts, faces, paint, tone=None, soft=False, shade=None):
        """verts and faces of one piece. paint, tone, shade: one for all faces or a list with one for each face."""
        k = len(s.v); m = s.M
        if m: verts = [(m[0][0]*x+m[0][1]*y+m[0][2]*z+m[0][3], m[1][0]*x+m[1][1]*y+m[1][2]*z+m[1][3], m[2][0]*x+m[2][1]*y+m[2][2]*z+m[2][3]) for x, y, z in verts]
        flip = bool(m) and _det(m) < 0; s.v += verts; n = len(faces)
        if tone is None: w = PAINT[paint if isinstance(paint, str) else paint[0]][3]; tone = 1+s.rng.uniform(-w, w)
        for i, f in enumerate(faces):
            g = shade[i] if isinstance(shade, list) else shade
            if flip: f = tuple(reversed(f)); g = tuple(reversed(g)) if g else g
            s.f.append(tuple(k+j for j in f)); s.paint.append(paint if isinstance(paint, str) else paint[i]); s.tone.append(tone[i] if isinstance(tone, list) else tone); s.shade.append(g); s.soft.append(soft)

    def tris(s): return sum(len(f)-2 for f in s.f)

    def box_of(s):
        return [min(p[i] for p in s.v) for i in range(3)], [max(p[i] for p in s.v) for i in range(3)]

    # ------------------------------------------------------------ simple solids
    def quad(s, a, b, c, d, paint, **k): s.add([a, b, c, d], [(0, 1, 2, 3)], paint, **k)

    def block(s, x0, x1, y0, y1, z0, z1, paint, skip='d', top=0., **k):
        """box between two corners. skip leaves faces out: l r (x), f b (y), d u (z). top = how much the upper face draws in on every side."""
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0+top, y0+top, z1), (x1-top, y0+top, z1), (x1-top, y1-top, z1), (x0+top, y1-top, z1)]
        F = dict(d=(0, 3, 2, 1), u=(4, 5, 6, 7), f=(0, 1, 5, 4), r=(1, 2, 6, 5), b=(2, 3, 7, 6), l=(3, 0, 4, 7))
        s.add(v, [f for q, f in F.items() if q not in skip], paint, **k)

    def beam(s, a, b, w, h, paint, skip='', up=(0, 0, 1), **k):
        """straight bar from a to b, w wide and h high. skip: a b (ends), u d (top, bottom), l r"""
        d = unit(sub(b, a)); r = unit(cross(d, up)); u = cross(r, d); v = []
        for p in (a, b): v += [tuple(p[i]+r[i]*x*w/2+u[i]*z*h/2 for i in range(3)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        F = dict(a=(0, 1, 2, 3), b=(7, 6, 5, 4), d=(0, 4, 5, 1), r=(1, 5, 6, 2), u=(2, 6, 7, 3), l=(3, 7, 4, 0))
        s.add(v, [f for q, f in F.items() if q not in skip], paint, **k)

    def lathe(s, prof, paint, at=(0, 0, 0), seg=12, soft=True, phase=0., cap=True, wide=(1, 1), under=False, **k):
        """turn [(radius, z) or (radius, z, paint from here on)] round Z. None in the list = a hard edge. The profile runs from the bottom up."""
        runs, cur, now = [], [], paint
        for p in prof:
            if p is None:
                if len(cur) > 1: runs.append(cur)
                cur = cur[-1:]; continue
            now = p[2] if len(p) > 2 else now; cur.append((p[0], p[1], now))
        if len(cur) > 1: runs.append(cur)
        for run in runs:
            v, f, P, idx = [], [], [], []
            for r, z, _ in run:
                if r < 1e-6: idx.append([len(v)]*seg); v.append((at[0], at[1], at[2]+z))
                else: idx.append(list(range(len(v), len(v)+seg))); v += [(at[0]+r*wide[0]*math.cos(TAU*(i+phase)/seg), at[1]+r*wide[1]*math.sin(TAU*(i+phase)/seg), at[2]+z) for i in range(seg)]
            for j in range(len(run)-1):
                a, b = idx[j], idx[j+1]
                for i in range(seg):
                    q = [a[i], a[(i+1) % seg], b[(i+1) % seg], b[i]]; q = list(dict.fromkeys(q))
                    if len(q) > 2: f.append(tuple(q)); P.append(run[j][2])
            s.add(v, f, P, soft=soft, **k)
        r, z, p = runs[-1][-1]
        if cap and r > 1e-6: s.add([(at[0]+r*wide[0]*math.cos(TAU*(i+phase)/seg), at[1]+r*wide[1]*math.sin(TAU*(i+phase)/seg), at[2]+z) for i in range(seg)], [tuple(range(seg))], p, **k)

    def loft(s, rings, paint, closed=True, soft=False, ends='', **k):
        """skin over rings of equally many points; paint may be a list, one for each band or one for each face. ends: 'a' and/or 'b' closes the first or last ring."""
        n = len(rings[0]); m = n if closed else n-1; v = [p for r in rings for p in r]; f, P = [], []; each = not isinstance(paint, str) and len(paint) == (len(rings)-1)*m
        for j in range(len(rings)-1):
            for i in range(m): f.append((j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i)); P.append(paint if isinstance(paint, str) else paint[j*m+i] if each else paint[j])
        if 'a' in ends: f.append(tuple(reversed(range(n)))); P.append(P[0])
        if 'b' in ends: f.append(tuple((len(rings)-1)*n+i for i in range(n))); P.append(P[-1])
        s.add(v, f, P, soft=soft, **k)

    def tube(s, path, radii, paint, sides=4, side=(1, 0, 0), soft=False, phase=.5, ends='', **k):
        """tube along a path. radii: number or (across, along the bend) for every point; a radius 0 makes a tip. side = the direction called across."""
        rings, n = [], len(path)
        for i, p in enumerate(path):
            d = unit(sub(path[min(i+1, n-1)], path[max(i-1, 0)])); u = unit(cross(cross(d, side), d)); w = cross(d, u); r = radii[i] if isinstance(radii, (list, tuple)) else radii
            a, b = r if isinstance(r, tuple) else (r, r); rings.append([tuple(p[q]+a*math.cos(TAU*(j+phase)/sides)*u[q]+b*math.sin(TAU*(j+phase)/sides)*w[q] for q in range(3)) for j in range(sides)] if max(a, b) > 1e-6 else [tuple(p)]*sides)
        v = [p for r in rings for p in r]; f, P = [], []
        for j in range(n-1):
            tip, root = rings[j+1][0] == rings[j+1][1], rings[j][0] == rings[j][1]
            for i in range(sides):
                a, b, c, d = j*sides+i, j*sides+(i+1) % sides, (j+1)*sides+(i+1) % sides, (j+1)*sides+i
                f.append((a, b, c) if tip else (a, c, d) if root else (a, b, c, d)); P.append(paint if isinstance(paint, str) else paint[j])
        if 'a' in ends: f.append(tuple(reversed(range(sides)))); P.append(P[0])
        if 'b' in ends: f.append(tuple((n-1)*sides+i for i in range(sides))); P.append(P[-1])
        s.add(v, f, P, soft=soft, **k)

    def plate(s, line, y0, y1, paint, rim=None, back=False, edge=True, **k):
        """flat shape from an outline [(x, z)] running anticlockwise as seen from the front, between y0 (front) and y1. rim = paint of the edge."""
        n = len(line); v = [(x, y0, z) for x, z in line]+[(x, y1, z) for x, z in line]; f, P = [tuple(range(n))], [paint]
        if back: f.append(tuple(reversed(range(n, 2*n)))); P.append(paint)
        if edge:
            for i in range(n): j = (i+1) % n; f.append((i, n+i, n+j, j)); P.append(rim or paint)
        s.add(v, f, P, **k)

    def band(s, low, high, paint, **k):
        """strip between two lines of equally many points; the face looks to you when both run to the right"""
        n = len(low); s.add(list(low)+list(high), [(i, i+1, n+i+1, n+i) for i in range(n-1)], paint, **k)

    # ------------------------------------------------------------ plans
    def rise(s, plan, prof, paint, floor=None, soft=False, mix=0., rain=0., course=0., aged=False, **k):
        """moulded base or storey: a plan (corners anticlockwise, right angles) drawn at [(outwards, z) or (outwards, z, paint)]. mix = uneven tone from face to face,
        rain = dark run-off that starts under every ledge and fades downwards, course = upright faces are cut into courses of bricks of this height, dark joint above,
        aged = old brick: every face its own fire, black algae where rain falls on a ledge"""
        if course:
            q = [prof[0]]
            for a, b in zip(prof, prof[1:]):
                if abs(a[0]-b[0]) < .02 and b[1]-a[1] > course*1.6: m = round((b[1]-a[1])/course); q += [(a[0]+(b[0]-a[0])*i/m, a[1]+(b[1]-a[1])*i/m, *a[2:]) for i in range(1, m)]
                q.append(b)
            prof = q
        now = paint; P, R = [], []
        for p in prof: now = p[2] if len(p) > 2 else now; P.append(now); R.append([(x, y, p[1]) for x, y in grow(plan, p[0])])
        if mix: k['tone'] = [s.rng.gauss(1, mix) for _ in range((len(R)-1)*len(plan))]
        if rain or course:
            g = []
            for a, b in zip(R, R[1:]):
                h = b[0][2]-a[0][2]; up = h > .22; row = course and .6*course < h < 1.5*course
                for i in range(len(plan)): w = 1-(rain*s.rng.uniform(.3, 1.6) if up else 0); v = 1-(rain*s.rng.uniform(.3, 1.6) if up else 0); g.append((1.05, 1.05, .76, .76) if row else (1., 1., v, w))
            k['shade'] = g
        Q = [p for p in P[:-1] for _ in plan] if mix else P[:-1]
        if aged:
            Q = []
            for i, (a, b) in enumerate(zip(prof, prof[1:])):
                flat = b[1]-a[1] < .6*abs(b[0]-a[0]) and b[0] < a[0]; brim = i == len(prof)-2 or (i < len(prof)-2 and prof[i+2][0] < b[0]-.03)
                Q += ['algae' if flat or (brim and s.rng.random() < .75) else s.rng.choice(('brick', 'brick', 'brick', 'brick_old', 'brick_light')) for _ in plan]
        s.loft([list(q) for q in R], Q, soft=soft, **k)
        if floor: n = len(plan); s.add(R[-1], [tuple(range(n))], floor)

    def wall(s, width, z0, z1, paint, holes=(), rows=(), cols=(), x0=0., back='dark', deep=.14, reveal=None, **k):
        """wall in the plane y = 0 from x0 to x0+width with openings (x0, x1, z0, z1, paint behind or None, depth)"""
        X = sorted({round(q, 4) for q in [x0, x0+width, *cols]+[h[i] for h in holes for i in (0, 1)]}); Z = sorted({round(q, 4) for q in [z0, z1, *rows]+[h[i] for h in holes for i in (2, 3)]})
        v = [(x, 0, z) for z in Z for x in X]; n = len(X); f = []
        for j in range(len(Z)-1):
            for i in range(n-1):
                x, z = (X[i]+X[i+1])/2, (Z[j]+Z[j+1])/2
                if not any(h[0] < x < h[1] and h[2] < z < h[3] for h in holes): f.append((j*n+i, j*n+i+1, (j+1)*n+i+1, (j+1)*n+i))
        s.add(v, f, paint, **k)
        for h in holes:
            a, b, c, d = h[:4]; bk = h[4] if len(h) > 4 else back; q = h[5] if len(h) > 5 else deep
            s.add([(a, 0, c), (b, 0, c), (b, 0, d), (a, 0, d), (a, q, c), (b, q, c), (b, q, d), (a, q, d)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], reveal or paint)
            if bk: s.quad((a, q, c), (b, q, c), (b, q, d), (a, q, d), bk)


def grow(plan, d):
    """push every side of a right-angled plan outwards by d"""
    n, out = len(plan), []
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = plan[i-1], plan[i], plan[(i+1) % n]; p, q = unit((bx-ax, by-ay)), unit((cx-bx, cy-by)); out.append((bx+d*(p[1]+q[1]), by-d*(p[0]+q[0])))
    return out


def rect(w, l, y=0.): return [(-w/2, y-l/2), (w/2, y-l/2), (w/2, y+l/2), (-w/2, y+l/2)]


def redent(half, cuts):
    """square with stepped corners (ย่อมุม), half = distance from the middle to the flat side, cuts = [(in from the side, in from the next side), ...] from the flat side to the corner.
    redent(5, [.6, .6]) gives two steps of .6 m in every corner."""
    c = [half]; [c.append(c[-1]-q) for q in cuts]; n = len(cuts); q = []
    for i in range(n+1): q += [(c[i], c[n-i])] + ([(c[i+1], c[n-i])] if i < n else [])
    out = []
    for k in range(4):
        a, b = round(math.cos(k*math.pi/2)), round(math.sin(k*math.pi/2)); out += [(x*a-y*b, x*b+y*a) for x, y in q]
    return out
