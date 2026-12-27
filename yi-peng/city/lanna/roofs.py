"""roofs.py: the Lanna roof. One half cross-section (two or three layers down the side, each a shallow hollow curve) and a row of steps along the ridge.

A step shrinks sideways towards the middle and downwards towards the eaves, so the front gables stand inside each other like in Viharn Lai Kham:
the lowest and smallest in front, the highest in the middle of the hall.
"""
import math
from collections import namedtuple
from shape import lerp, unit, sub

Step = namedtuple('Step', 'y0 y1 sx sz')                                    # from y0 (front) to y1 (rear), width and height against the middle step


class Roof:
    def __init__(r, tiers, steps, eave, thick=.17):
        """tiers: [(x0, z0, x1, z1, hollow)] from the ridge outwards. steps from front to rear. eave: the height that stays when a step shrinks."""
        r.tiers, r.steps, r.eave, r.thick = tiers, steps, eave, thick

    def at(r, k, t, S, lift=0.):
        """point (x, z) on layer k, t = 0 at its upper edge and 1 at its eave, lifted off the surface by `lift`"""
        x0, z0, x1, z1, hollow = r.tiers[k]; dx, dz = x1-x0, z1-z0; L = math.hypot(dx, dz); nx, nz = -dz/L, dx/L; q = -hollow*L*4*t*(1-t); g = -hollow*L*4*(1-2*t)
        x, z = (x0+dx*t+nx*q)*S.sx, r.eave+(z0+dz*t+nz*q-r.eave)*S.sz
        if lift: a, b = (dx+nx*g)*S.sx, (dz+nz*g)*S.sz; n = math.hypot(a, b); x, z = x-b/n*lift, z+a/n*lift
        return x, z

    def dir(r, k, t, S):
        a, b = r.at(k, max(0, t-.02), S), r.at(k, min(1, t+.02), S); return unit(sub(b, a))

    def under(r, x, S, lift=None):
        """height of the underside of the roof over x (x >= 0): the lowest layer that covers it"""
        lift = -r.thick if lift is None else lift; best = None
        for k in range(len(r.tiers)):
            P = [r.at(k, j/12, S, lift) for j in range(13)]
            if k == 0: P[0] = (0., P[0][1])
            for a, b in zip(P, P[1:]):
                if a[0]-1e-6 <= x <= b[0]+1e-6: z = a[1]+(b[1]-a[1])*(x-a[0])/((b[0]-a[0]) or 1); best = z if best is None else min(best, z)
        return r.at(len(r.tiers)-1, 1, S, lift)[1] if best is None else best

    def edge(r, a, b, S, n=5, lift=None, floor=-9.):
        """points of the underside from x = a to x = b, with the jump where one layer ends and the next begins; never below `floor`, so that a wall and
        its gable do not cross at the corners"""
        X = [a+(b-a)*i/n for i in range(n+1)]; lo, hi = min(a, b), max(a, b)
        for k in range(len(r.tiers)-1):
            e = r.at(k+1, 0, S, -r.thick if lift is None else lift)[0]          # the lower layer begins a little under the upper one
            Q = [q for q in (-e-.012, -e+.012, e-.012, e+.012) if lo+.03 < q < hi-.03]; X = [x for x in X if all(abs(x-q) > .10 for q in Q) or x in (a, b) or abs(x) < 1e-6]+Q
        return [(x, max(floor, r.under(abs(x), S, lift))) for x in sorted(X, reverse=a > b)]

    def half(r, S): return r.tiers[-1][2]*S.sx

    def ridge(r, S): return r.eave+(r.tiers[0][1]-r.eave)*S.sz


def tiles(s, r, rows, paint, patch=1.5, border=None, border_w=.7, old=.0):
    """rows of tiles: every row is a strip of patches, dark where the row above lies over it. border = other colour round the field."""
    rng = s.rng
    for S in r.steps:
        for side in s.both():
            for k, n in enumerate(rows):
                for j in range(n):
                    a, b = r.at(k, max(0, (j-.12)/n), S, -.02), r.at(k, (j+1)/n, S, .025); L = S.y1-S.y0; m = max(1, round(L/patch)); w = L/m; o = rng.uniform(-.35, .35)*w if m > 1 else 0.
                    cut = [S.y0]+[S.y0+w*i+o for i in range(1, m)]+[S.y1]
                    if border: cut = sorted({S.y0, S.y0+border_w, S.y1-border_w, S.y1, *[c for c in cut if S.y0+border_w*1.4 < c < S.y1-border_w*1.4]})
                    v, f, P, T, G = [], [], [], [], []
                    for i, (p, q) in enumerate(zip(cut, cut[1:])):
                        edge = border and (i == 0 or i == len(cut)-2 or j < 1+(k == 0) or j == n-1)
                        t = rng.gauss(1, .055); warm = rng.gauss(0, .035); t *= 1-old*rng.random()*(.4+.6*j/n)
                        if rng.random() < .05: t *= rng.choice((.8, 1.16))
                        i4 = len(v); v += [(a[0], p, a[1]), (b[0], p, b[1]), (b[0], q, b[1]), (a[0], q, a[1])]; f.append((i4, i4+1, i4+2, i4+3)); P.append(border if edge else paint)
                        T.append((t*(1+warm), t, t*(1-warm))); G.append((.70, 1.07, 1.07, .70))
                    s.add(v, f, P, T, shade=G)


def eaves(s, r, wall_x, paint='red', soffit='red_dark', rafter='red_dark', gap=1.05, skip=()):
    """the board along every eave, the dark neck between two layers, the underside of the lowest layer with its rafters. wall_x: per step, where the underside meets the wall"""
    n = len(r.tiers)
    for i, S in enumerate(r.steps):
        for side in s.both():
            for k in range(n):
                x, z = r.at(k, 1, S); t = r.thick; s.add([(x, S.y0, z-t), (x, S.y1, z-t), (x, S.y1, z+.03), (x, S.y0, z+.03)], [(0, 1, 2, 3)], paint)
                if k < n-1:
                    a, b = r.at(k+1, 0, S, -.02); b -= r.thick+.05; zz = r.under(a, Step(S.y0, S.y1, S.sx, S.sz)); top = r.at(k, .9, S, -t)[1]
                    s.add([(a, S.y0+.02, b), (a, S.y1-.02, b), (a, S.y1-.02, top), (a, S.y0+.02, top)], [(0, 1, 2, 3)], paint, shade=(.8, .8, .45, .45))
                    s.add([(a, S.y0, top), (a, S.y1, top), (x, S.y1, z-t), (x, S.y0, z-t)], [(0, 1, 2, 3)], soffit)
            if i in skip or wall_x[i] is None: continue
            xw = wall_x[i]-.05; zw = r.under(xw, S); x, z = r.at(n-1, 1, S); z -= r.thick
            s.add([(xw, S.y0, zw), (xw, S.y1, zw), (x, S.y1, z), (x, S.y0, z)], [(0, 1, 2, 3)], soffit)
            if gap:
                m = max(1, int((S.y1-S.y0)/gap)); w = .055
                for j in range(m):
                    y = S.y0+(j+.5)*(S.y1-S.y0)/m; s.add([(xw, y-w, zw-.1), (x-.06, y-w, z-.08), (x-.06, y+w, z-.08), (xw, y+w, zw-.1), (xw, y-w, zw), (x-.06, y-w, z+.02), (x-.06, y+w, z+.02), (xw, y+w, zw)], [(0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 7, 6)], rafter)


def ridge(s, r, paint='ridge', w=.26, h=.2, spikes=0, spike='gold', crown=None):
    """white stucco along the ridge, small spikes on it and the little crown (ปราสาทเฟื้อง) in the middle of the highest step"""
    for S in r.steps:
        z = r.ridge(S); s.add([(-w/2, S.y0, z-.05), (w/2, S.y0, z-.05), (w/2*.7, S.y0, z+h), (-w/2*.7, S.y0, z+h), (-w/2, S.y1, z-.05), (w/2, S.y1, z-.05), (w/2*.7, S.y1, z+h), (-w/2*.7, S.y1, z+h)], [(1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (0, 1, 2, 3), (5, 4, 7, 6)], paint)
    top = max(r.steps, key=lambda S: S.sz); z = r.ridge(top)+h-.02; mid = (top.y0+top.y1)/2
    for i in range(spikes):
        y = top.y0+.9+(top.y1-top.y0-1.8)*(i+.5)/spikes
        if abs(y-mid) < .5: continue
        s.lathe([(.075, 0), (.05, .22), (0, .52)], spike, at=(0, y, z), seg=3, soft=False, cap=False)
    if crown:
        s.lathe([(.20*crown, 0), (.22*crown, .16*crown), (.10*crown, .24*crown), (.16*crown, .34*crown), (.07*crown, .5*crown), (.11*crown, .62*crown), (.035*crown, .8*crown), (0, 1.5*crown)], spike, at=(0, mid, z), seg=6, soft=False)


# ---------------------------------------------------------------- the gable: boards, tails, chofa
TAIL = dict(naga=[(-.16, -.13), (.15, -.15), (.36, -.04), (.47, .16), (.46, .38), (.41, .54), (.55, .66), (.43, .76), (.47, .92), (.33, 1.24), (.27, .98), (.14, .80), (.17, .58), (.26, .38), (.25, .20), (.14, .10), (-.16, .13)],
            curl=[(-.16, -.17), (.18, -.25), (.50, -.21), (.78, -.03), (.90, .22), (.86, .47), (.72, .64), (.81, .80), (.71, .96), (.80, 1.36), (.56, 1.12), (.45, .92), (.50, .70), (.63, .46), (.62, .20), (.46, .05), (.30, .08), (.25, .22), (.37, .34), (.20, .41), (.05, .24), (-.16, .16)],
            plain=[(-.16, -.12), (.22, -.12), (.46, .16), (.41, .52), (.35, 1.14), (.16, .70), (.25, .24), (-.16, .12)])


def hook(s, end, d, h, paint, style='naga', fat=1., crest=True):
    """หางหงส์: the tail at the lower end of a bargeboard, a small naga that rears up, carved from a board as the real ones are. crest: the fine outline, for the gables seen from close by"""
    X, Z = end; P = TAIL[style if crest else 'plain']; k = 1. if crest or style != 'curl' else 1.12; s.plate([(X+x*h*k, Z+z*h*k) for x, z in P], -.075*fat*h, .075*fat*h, paint, back=True)


def chofa(s, h, paint, sides=4, beak=True):
    """ช่อฟ้า at the point of a gable: swelling breast, thin neck, beak to the front, long horn. Origin at the ridge, front to -Y."""
    P = [(.10, -.06, .05), (-.02, .06, .075), (-.10, .19, .078), (-.075, .32, .058), (.0, .44, .042), (.0, .62, .030), (-.09, .86, .015), (-.10, 1., 0.)]; P = P if beak else [P[i] for i in (0, 2, 4, 5, 7)]; R = [q[2] for q in P]; P = [q[:2] for q in P]
    s.tube([(0, y*h, z*h) for y, z in P], [(q*h*.8, q*h) for q in R], paint, sides=sides, side=(1, 0, 0), phase=.5)
    if beak: s.add([(-.02*h, -.09*h, .27*h), (.02*h, -.09*h, .27*h), (0, -.24*h, .33*h), (0, -.03*h, .37*h)], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], paint)


def boards(s, r, S, paint='gold_pale', trim='gold', fins=8, fin='gold', seg=(5, 4, 4), up=.13, down=.24, thick=.13, tail=.95, style='naga', horn=1.9, fat=1., crest=True, two=False, comb=.13, tail_paint=None, sides=4, band=None, under=True):
    """bargeboards, fins (ใบระกา), tails and chofa of one gable end, in a frame whose front is the outer side of the gable"""
    for side in s.both():
        for k in range(len(r.tiers)):
            n = seg[min(k, len(seg)-1)]; T = [j/n for j in range(n+1)]; hi, lo, c = ([r.at(k, t, S, q) for t in T] for q in (up, -down, 0.)); d = r.dir(k, 1, S); g = .10
            for L in (hi, lo): L.append((L[-1][0]+d[0]*g, L[-1][1]+d[1]*g*.3))
            if k == 0: hi[0] = (0., hi[0][1]+.05); lo[0] = (0., lo[0][1]-.02)
            m = [lerp(a, b, .36) for a, b in zip(lo, hi)]; y = -thick/2
            if two:
                s.band([(x, y, z) for x, z in m], [(x, y, z) for x, z in hi], paint); s.band([(x, y-.035, z) for x, z in lo], [(x, y-.035, z) for x, z in m], trim); s.band([(x, y-.035, z) for x, z in m], [(x, y, z) for x, z in m], trim)
            else: s.band([(x, y, z) for x, z in lo], [(x, y, z) for x, z in hi], paint)
            s.band([(x, y, z) for x, z in hi], [(x, thick/2, z) for x, z in hi], paint)
            if under: s.band([(x, thick/2, z) for x, z in lo], [(x, y, z) for x, z in lo], trim)
            if fins:
                f = max(2, round(fins*(1. if k == 0 else .62))); v, F = [], []; g = comb
                for j in range(f):
                    t0, t1 = j/f, (j+.92)/f; a, b = r.at(k, t0, S, up-.03), r.at(k, t1, S, up-.03); e = r.at(k, max(0, t0+.1/f), S, up+g); i = len(v); v += [(a[0], y+.02, a[1]), (b[0], y+.02, b[1]), (e[0], y+.02, e[1]+g*.35)]; F.append((i, i+1, i+2))
                s.add(v, F, fin)
            if band:                                                     # a dark band in the board with a row of gilded leaves on it
                q0, q1 = ([lerp(a, b, u) for a, b in zip(lo, hi)] for u in (.30, .74)); s.band([(x, y-.045, z) for x, z in q0], [(x, y-.045, z) for x, z in q1], band[0]); v, F = [], []; m = band[1] if k == 0 else round(band[1]*.75)
                for j in range(m):
                    a, b, c, e = (r.at(k, (j+u)/m, S, w) for u, w in ((.08, -.06), (.62, -.145), (1.02, -.02), (.42, .035))); i = len(v); v += [(x, y-.06, z) for x, z in (a, b, c, e)]; F.append((i, i+1, i+2, i+3))
                s.add(v, F, trim)
            hook(s, lerp(lo[-1], hi[-1], .5), d, tail*(1. if k == len(r.tiers)-1 else .88), tail_paint or trim, style, fat, crest)
    if horn:
        with s.put(at=(0, 0, r.ridge(S)+.12)): chofa(s, horn, tail_paint or trim, beak=crest, sides=sides)


def step_face(s, r, hi, lo, y, paint):
    """the narrow face between the end of a higher step and the roof of the lower one in front of it (seen from the front)"""
    for side in s.both():
        for k in range(len(r.tiers)):
            T = (0, .5, 1); a = [r.at(k, t, lo, .0) for t in T]; b = [r.at(k, t, hi, -.12) for t in T]; s.band([(x, y, z) for x, z in a], [(x, y, z) for x, z in b], paint)
