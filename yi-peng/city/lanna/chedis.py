"""chedis.py: five chedis. Solid, closed, no stairs up: nobody climbs on them."""
import math
import parts as p
from shape import Shape, TAU, lerp, rect, redent


def lotus(s, r, z, h, n, paint, up=True, out=.16, y0=0.):
    """ring of lotus petals, two triangles each"""
    v, f = [], []
    for i in range(n):
        a = TAU*i/n; w = TAU/n*.48; k = len(v); q = 1 if up else -1; m = r+out
        v += [(r*math.cos(a-w), r*math.sin(a-w), z), (r*math.cos(a+w), r*math.sin(a+w), z), (m*math.cos(a), m*math.sin(a), z+q*h), (m*.99*math.cos(a+w*.8), m*.99*math.sin(a+w*.8), z+q*h*.5), (m*.99*math.cos(a-w*.8), m*.99*math.sin(a-w*.8), z+q*h*.5)]
        f.append((k, k+1, k+3, k+2, k+4) if up else (k, k+4, k+2, k+3, k+1))
    s.add(v, f, paint)


def rings(s, r0, r1, z0, z1, n, paint, seg, bulge=.10):
    """ปล้องไฉน: the ringed cone. Each ring is a small cushion with a sharp groove above and below"""
    P = []
    for i in range(n): a, b = i/n, (i+1)/n; ra, rb = r0+(r1-r0)*a, r0+(r1-r0)*b; za, zb = z0+(z1-z0)*a, z0+(z1-z0)*b; P += [None, (ra*.84, za), (ra*(1+bulge), za+(zb-za)*.42), (rb*.86, zb)]
    s.lathe(P[1:], paint, seg=seg, cap=False)


def umbrella(s, z, h, r, paint='gold', tiers=5, seg=7, at=(0, 0)):
    """ฉัตร: umbrellas, each smaller than the one below, on one rod"""
    s.lathe([(r*.10, 0), (r*.10, h*.8), (0, h)], paint, at=(*at, z), seg=4, soft=False, cap=False)
    for i in range(tiers):
        q = r*(1-.72*i/max(1, tiers-1)); y = h*(.06+.72*i/tiers); s.lathe([(q, 0), (q*.90, h*.045), (q*.12, h*.085)], paint, at=(*at, z+y), seg=seg, soft=False, cap=False)


def spire(s, z, paint='gold', r=.72, k=1., n=11, seg=13, top=5):
    """everything above the bell: throne, neck, rings, bud, umbrellas. k stretches the height; at k = 1 it is 6.4 m high"""
    s.rise(redent(r*.92, [r*.18]), [(.02, z), (.12, z+.08*k), (.12, z+.18*k), (0, z+.26*k), (0, z+.44*k), (.14, z+.54*k), (.14, z+.66*k)], paint, floor=paint); s.lathe([(r*.60, z+.66*k), (r*.60, z+.92*k), (r*.98, z+1.0*k)], paint, seg=seg, cap=False)
    rings(s, r, r*.34, z+1.0*k, z+3.7*k, n, paint, seg); s.lathe([(r*.34, z+3.7*k), (r*.40, z+3.85*k), (r*.30, z+4.2*k), (r*.13, z+4.75*k), (r*.10, z+4.9*k)], paint, seg=10, cap=False); umbrella(s, z+4.7*k, 1.7*k, r*.62, paint, top, 8)


def bell(s, r, z, h, paint, seg=20, band=None):
    """ระฆัง: small Lanna bell with a flared lip"""
    s.lathe([(r*1.10, z), (r*1.13, z+h*.05), (r*1.02, z+h*.12), None, (r*.98, z+h*.16), (r*.90, z+h*.34), (r*.84, z+h*.55), (r*.74, z+h*.76), (r*.52, z+h*.93), (r*.36, z+h)], paint, seg=seg, cap=False)
    if band: s.lathe([(r*.895, z+h*.40), (r*.93, z+h*.43), (r*.90, z+h*.47), (r*.86, z+h*.50)], band, seg=seg, cap=False)


def cushion(s, r, z, h, paint, seg, lip=.14):
    """มาลัยเถา: one round moulding of the three under the bell"""
    s.lathe([(r*.94, z), (r*.94, z+h*.16), None, (r+lip*.5, z+h*.20), (r+lip, z+h*.34), (r+lip, z+h*.46), (r+lip*.4, z+h*.58), None, (r*.95, z+h*.64), (r+lip*.3, z+h), None, (r*.78, z+h+.01)], paint, seg=seg, cap=False)


def spire_far(s, z, r, k, paint='gold', seg=6): s.lathe([(r*.95, z), (r*.95, z+.66*k), (r*1.0, z+1.0*k), (r*.36, z+3.7*k), (r*.22, z+4.6*k), (r*.30, z+4.9*k), (0, z+6.4*k)], paint, seg=seg, cap=False)


def small_chedi(s, x, y, z, h, w, body='white', gold='gold', seg=7):
    """corner chedi, h high on a foot w wide"""
    k = h/3.
    with s.put(at=(x, y, z)):
        s.rise(rect(w, w), [(0, 0), (0, .2*k), (-.12*w, .3*k), (-.12*w, .75*k), (-.02*w, .9*k), (-.02*w, 1.0*k)], body, floor=body); s.lathe([(w*.44, 1.0*k), (w*.44, 1.12*k), (w*.36, 1.2*k), (w*.40, 1.3*k), (w*.32, 1.4*k), None, (w*.33, 1.45*k), (w*.27, 1.8*k), (w*.13, 1.98*k)], body, seg=seg, cap=False)
        s.lathe([(w*.15, 1.98*k), (w*.17, 2.05*k), (w*.10, 2.3*k), (w*.12, 2.36*k), (w*.05, 2.6*k), (w*.09, 2.66*k), (0, 3.*k)], gold, seg=6, soft=False, cap=False)


def small_far(s, x, y, z, h, w, body='white', gold='gold'): s.lathe([(w*.70, 0), (w*.6, h*.33), (w*.36, h*.62, gold), (0, h)], body, at=(x, y, z), seg=4, phase=.5, soft=False, cap=False)


# ---------------------------------------------------------------- CHEDI_BELL
def chedi_bell(far=False):
    s = Shape('CHEDI_BELL', 31); s.info = dict(walls=[9.2, 9.2], door=None)
    if far:
        s.rise(rect(9.2, 9.2), [(.3, 0), (.3, 1.15), (-.5, 1.2), (-.6, 1.9), (-1.0, 1.95), (-1.1, 2.6), (-1.3, 2.65), (-1.6, 3.2), (-1.6, 6.0), (-1.2, 6.6), (-1.25, 6.95), (-1.9, 7.0), (-1.95, 7.5), (-2.3, 7.55), (-2.3, 8.0)], 'white', floor='white'); s.lathe([(2.3, 8.0), (2.35, 8.8), (1.95, 9.0), (1.9, 9.9), (1.6, 10.1), (1.5, 10.9)], 'white', seg=8, cap=False)
        s.lathe([(1.55, 10.9), (1.2, 11.9), (.75, 13.0)], 'gold', seg=8); spire_far(s, 13.0, .70, 1.09); return s
    s.rise(rect(9.0, 9.0), [(.45, 0), (.45, .20), (.30, .28), (.18, .48), (.18, .74), (.30, .92), (.36, .98), (.36, 1.15)], 'white', floor='step_grey', mix=.02, rain=.12)
    for q, (h, a, b) in enumerate(((3.95, 1.15, 1.9), (3.45, 1.9, 2.6))): s.rise(rect(2*h, 2*h), [(.14, a), (.14, a+.14), (.02, a+.24), (0, b-.22), (.10, b-.12), (.10, b)], 'white', floor='white_old', mix=.025, rain=.26)
    B = redent(2.95, [.40, .40]); s.rise(B, [(.36, 2.6), (.36, 2.82), (.24, 2.9), (.05, 3.24), (0, 3.3), (0, 4.35), (.09, 4.42), (.09, 4.52), (.15, 4.62), (.09, 4.72), (.09, 4.82), (0, 4.89), (0, 5.95), (.06, 6.05), (.26, 6.4), (.36, 6.5), (.36, 6.75)], 'white', floor='white_old', mix=.025, rain=.26)
    for h, a in ((2.72, 6.75), (2.45, 7.17), (2.18, 7.59)): s.rise(redent(h, [.36, .36]), [(.08, a), (.08, a+.12), (0, a+.18), (0, a+.30), (.07, a+.36), (.07, a+.42)], 'white', floor='white_old', mix=.025, rain=.26)
    for r, z, h in ((2.10, 8.01, 1.02), (1.84, 9.03, .95), (1.60, 9.98, .88)): cushion(s, r, z, h, 'white', 19)
    bell(s, 1.36, 10.86, 2.15, 'gold', 20, 'gold_deep'); lotus(s, 1.42, 10.90, .34, 20, 'gold_deep', False, .10); spire(s, 12.98, r=.66, k=1.10)
    for k in range(4):
        with s.put(turn=90*k):
            p.frame(s, -.62, .62, 3.35, 4.30, -2.95, .08, 'stucco', .06, edge=False); s.quad((-.62, -2.96, 3.35), (.62, -2.96, 3.35), (.62, -2.96, 4.3), (-.62, -2.96, 4.3), 'ochre'); p.tendrils(s, -.62, .62, 3.35, 4.30, -2.98)
            with s.put(at=(4.05, -4.05, 1.15)): s.lathe([(.28, 0), (.28, .1), (.18, .18), (.22, .42), (.30, .62), (.26, .7), (.12, .82), (.15, .9), (.05, 1.1), (0, 1.55)], 'white', seg=6); s.lathe([(.06, 1.08), (0, 1.62)], 'gold', seg=4, cap=False)
            for i in range(4): s.block(-3.3+i*2.2-.05, -3.3+i*2.2+.05, -4.68, -4.58, .5, .72, 'stucco', skip='bdu')
    return s


# ---------------------------------------------------------------- CHEDI_GOLD
def chedi_gold(far=False):
    s = Shape('CHEDI_GOLD', 32); s.info = dict(walls=[6.6, 6.6], door=None); O = lambda r, z: (r, z)
    if far:
        s.rise(rect(6.6, 6.6), [(.2, 0), (.2, .85)], 'red', floor='red'); s.rise(rect(4.8, 4.8), [(0, .85), (0, 1.5), (-.35, 1.6), (-.35, 3.3), (-.1, 3.8)], 'gold', floor='gold'); s.lathe([(2.0, 3.74), (2.0, 4.3), (1.48, 5.8), (1.02, 7.0), (.88, 7.25), (.74, 8.0), (.34, 8.6)], 'gold', seg=9); spire_far(s, 8.6, .42, 1.156); [umb_far(s, x, y, .85, 2.9) for x in (-2.95, 2.95) for y in (-2.95, 2.95)]; return s
    s.rise(rect(6.5, 6.5), [(.25, 0), (.25, .16), (.12, .24), (.04, .40), (.04, .52), (.14, .66), (.2, .7), (.2, .85)], 'red', floor='red_dark'); s.rise(rect(5.0, 5.0), [(0, .85), (0, 1.0), (-.12, 1.08), (-.12, 1.22), (-.02, 1.3), (-.02, 1.38)], 'gold_deep', floor='gold')
    s.rise(redent(2.05, [.28, .28]), [(.22, 1.38), (.22, 1.52), (.05, 1.74), (0, 1.8), (0, 2.45), (.07, 2.52), (.07, 2.68), (0, 2.75), (0, 3.3), (.22, 3.58), (.22, 3.74)], 'gold', floor='gold', mix=.05)
    z, r = 3.74, 1.98
    for i in range(7): h = .60-.03*i; s.lathe([(r, z), (r+.07, z+h*.16), (r+.07, z+h*.30), (r-.05, z+h*.44), None, (r-.11, z+h*.48), (r-.06, z+h), None, (r-.22, z+h+.01)], 'gold', seg=13, cap=False); z += h; r -= .155
    lotus(s, r+.08, z+.02, .22, 12, 'gold_deep', False, .10); bell(s, .80, z, 1.35, 'gold', 14, 'gold_deep'); spire(s, z+1.33, r=.44, k=(16-(z+1.33))/6.4, n=9, seg=11)
    for k in range(4):
        with s.put(turn=90*k):
            umbrella_pole(s, 2.95, -2.95, .85, 3.2); [s.block(e*1.02-.10, e*1.02+.10, -2.085, -2.05, 1.8, 2.45, 'gold_deep', skip='budlr') for e in (-1, 1)]; [s.block(e*x-.10, e*x+.10, -2.085, -2.05, 2.75, 3.3, 'gold_deep', skip='budlr') for e in (-1, 1) for x in (.5, 1.2)]; q = [(-.34, 1.8), (.34, 1.8), (.34, 2.3), (0, 2.72), (-.34, 2.3)]; s.plate(q, -2.16, -2.05, 'red'); p.crownless(s, q, -2.17, 'gold_pale', .08)
            for i in range(4):                                           # low gilded fence of lotus buds on the edge of the terrace
                x = -2.1+i*1.4; s.lathe([(.06, 0), (.11, .30), (0, .56)], 'gold', at=(x, -3.1, .85), seg=4, soft=False)
            s.block(-2.7, 2.7, -3.13, -3.07, 1.0, 1.06, 'gold_deep', skip='lr')
    return s


def umbrella_pole(s, x, y, z, h):
    s.lathe([(.16, 0), (.16, .14), (.08, .22), (.10, .34), (.04, .42)], 'white', at=(x, y, z), seg=6, soft=False, cap=False); umbrella(s, z+.35, h-.35, .36, 'gold', 5, 5, (x, y))


def umb_far(s, x, y, z, h): s.lathe([(.12, 0), (.24, h*.24), (0, h)], 'gold', at=(x, y, z), seg=4, soft=False, cap=False)


# ---------------------------------------------------------------- CHEDI_NICHES
def niche(s, w, h, y, d, body='stucco', dark='dark', gold=None, leaves=5, pil=True):
    """standing-out frame with a dark recess and a pointed crown, foot at z = 0"""
    s.block(-w/2-.16, -w/2, y-d, y, 0, h, body, skip='bdu'); s.block(w/2, w/2+.16, y-d, y, 0, h, body, skip='bdu'); s.block(-w/2-.28, w/2+.28, y-d-.08, y, h, h+.14, body, skip='b'); s.block(-w/2-.28, w/2+.28, y-d-.08, y, -.16, 0, body, skip='bd'); s.quad((-w/2, y-.02, 0), (w/2, y-.02, 0), (w/2, y-.02, h), (-w/2, y-.02, h), dark)
    with s.put(at=(0, y-d+.04, h+.14)): p.crown(s, w+.62, h*.62, 0, .12, body, 'brick_dark', False, leaves)


def chedi_niches(far=False):
    s = Shape('CHEDI_NICHES', 33); s.info = dict(walls=[8.6, 8.6], door=None)
    if far:
        s.rise(rect(8.6, 8.6), [(.2, 0), (.1, .8), (-.5, .85), (-.6, 1.7), (-1.0, 1.75), (-1.2, 3.1), (-1.75, 3.2), (-1.75, 7.0), (-1.3, 7.5), (-1.35, 7.8), (-2.1, 7.85), (-2.1, 8.9), (-1.9, 9.1), (-2.55, 9.15), (-2.55, 10.0), (-2.4, 10.15), (-2.95, 10.2), (-2.95, 10.9)], 'brick', floor='brick'); s.lathe([(1.2, 10.9), (1.1, 11.5), (.85, 12.4), (.45, 12.9)], 'brick', seg=8, cap=False)
        for k in range(4):
            with s.put(turn=90*k): s.quad((-.55, -2.62, 3.7), (.55, -2.62, 3.7), (.55, -2.62, 5.6), (-.55, -2.62, 5.6), 'dark'); s.add([(-1.0, -2.64, 5.6), (1.0, -2.64, 5.6), (0, -2.64, 7.0)], [(0, 1, 2)], 'stucco')
        spire_far(s, 12.85, .48, .65); return s
    s.rise(rect(8.4, 8.4), [(.3, 0), (.3, .26), (.18, .34), (.18, .62), (.28, .72), (.28, .86)], 'brick', floor='algae', mix=.09, course=.29, aged=True)
    s.rise(redent(3.72, [.3]), [(.1, .86), (.1, 1.06), (-.06, 1.2), (-.06, 1.48), (.08, 1.6), (.08, 1.78)], 'brick', floor='algae', mix=.09, course=.29, aged=True); s.rise(redent(3.15, [.3, .3]), [(.22, 1.78), (.22, 2.0), (.0, 2.35), (-.05, 2.4), (-.05, 2.72), (.12, 2.95), (.18, 3.0), (.18, 3.2)], 'brick', floor='algae', mix=.09, course=.29, aged=True)
    s.rise(redent(2.5, [.34, .34]), [(.22, 3.2), (.22, 3.4), (.1, 3.5), (0, 3.68), (0, 6.6), (.08, 6.7), (.08, 6.82), (.0, 6.9), (.04, 7.0), (.28, 7.36), (.4, 7.44), (.4, 7.66)], 'brick', floor='algae', mix=.09, course=.29, aged=True)
    for h, a, b in ((2.15, 7.66, 9.0), (1.72, 9.0, 10.12), (1.32, 10.12, 11.0)): q = b-a; s.rise(redent(h, [.24, .24]), [(.06, a), (.06, a+q*.12), (-.06, a+q*.2), (-.06, a+q*.68), (.04, a+q*.78), (.16, a+q*.9), (.16, b)], 'brick', floor='algae', mix=.09, course=.29, aged=True)
    s.lathe([(1.20, 11.0), (1.20, 11.14), (1.05, 11.2), (1.05, 11.36), (1.14, 11.42)], 'stucco', seg=8, soft=False, phase=.5); bell(s, .88, 11.42, 1.2, 'stucco', 16); spire(s, 12.6, r=.46, k=(17-12.6)/6.4, n=8, seg=10, top=4)
    for k in range(4):
        with s.put(turn=90*k):
            with s.put(at=(0, 0, 3.72)): niche(s, 1.15, 1.95, -2.5, .42, 'stucco')
            for e in (-1, 1): s.block(e*1.32-.12, e*1.32+.12, -2.6, -2.5, 3.68, 6.9, 'stucco', skip='bdu')
            for h, z, w, g in ((2.09, 7.9, .7, .62), (1.66, 9.2, .56, .5)):
                with s.put(at=(0, 0, z)): niche(s, w, g, -h, .2, 'stucco', leaves=3)
            for h, z in ((2.35, 7.66), (1.95, 9.0), (1.5, 10.12)): s.lathe([(.16, 0), (.2, .1), (.12, .2), (.16, .34), (.07, .48), (0, .85)], 'stucco', at=(h-.2, -(h-.2), z), seg=6, soft=False)
    patches(s, 110); return s


def patches(s, n, zmin=.4):
    """islands of old lime plaster left on brick, laid on upright faces that are already there"""
    F = [f for f, q in zip(s.f, s.paint) if q in ('brick', 'brick_old', 'brick_light') and len(f) == 4]; add = []
    for _ in range(n*6):
        f = s.rng.choice(F); a, b, c, d = (s.v[i] for i in f); u = [b[i]-a[i] for i in range(3)]; w = [d[i]-a[i] for i in range(3)]; L, H = math.dist(a, b), math.dist(a, d)
        if L < .5 or H < .2 or abs(w[2]) < H*.8 or a[2] < zmin: continue
        n_ = (u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]); q = math.sqrt(sum(x*x for x in n_)); n_ = tuple(x/q*.012 for x in n_); cx, cz = s.rng.uniform(.15, .85), s.rng.uniform(.2, .8); r = min(.55, L*.35); g = min(.38, H*.45); P = []
        for i in range(7): t = TAU*i/7; e = s.rng.uniform(.5, 1.); x, z = min(.99, max(.01, cx+math.cos(t)*r*e/L)), min(.98, max(.02, cz+math.sin(t)*g*e/H)); P.append(tuple(a[j]+u[j]*x+w[j]*z+n_[j] for j in range(3)))
        add.append(P)
        if len(add) >= n: break
    for P in add: s.add(P, [tuple(range(7))], 'lime')


# ---------------------------------------------------------------- CHEDI_BURMESE
def chedi_burmese(far=False):
    s = Shape('CHEDI_BURMESE', 34); s.info = dict(walls=[8.6, 8.6], door=None)
    if far:
        s.rise(rect(8.6, 8.6), [(.2, 0), (.1, 1.1), (-.8, 1.15), (-.9, 1.9), (-1.3, 1.95), (-1.4, 2.7), (-1.7, 2.75), (-1.8, 3.4), (-2.05, 3.45), (-2.1, 4.1)], 'white', floor='white'); s.lathe([(2.2, 4.1), (2.2, 4.9), (1.88, 5.2), (1.70, 6.4), (1.0, 7.85, 'gold'), (.80, 8.2), (.40, 9.25), (.40, 10.3), (.16, 11.7), (.56, 11.72), (.24, 13.2), (0, 15.)], 'white', seg=7, cap=False)
        for x in (-3.55, 3.55):
            for y in (-3.55, 3.55): small_far(s, x, y, 1.1, 3.3, 1.2)
        return s
    s.rise(rect(8.5, 8.5), [(.25, 0), (.25, .2), (.14, .28), (.05, .44), (.05, .74), (.16, .9), (.22, .96), (.22, 1.12)], 'white', floor='white_old', mix=.025, rain=.22)
    for h, a in ((3.25, 1.12), (2.92, 1.94), (2.60, 2.70), (2.30, 3.40)): b = a+(.82 if a < 1.2 else .76 if a < 2 else .70); q = b-a; s.rise(redent(h, [.28, .28]), [(.14, a), (.14, a+q*.16), (0, a+q*.34), (0, a+q*.62), (.08, a+q*.76), (.14, a+q*.84), (.14, b)], 'white', floor='white_old', mix=.025, rain=.22)
    s.lathe([(2.3, 4.10), (2.34, 4.2), (2.34, 4.36), (2.2, 4.46), None, (2.16, 4.5), (2.16, 4.66, 'gold'), (2.2, 4.70), (2.2, 4.80), (2.14, 4.84, 'white'), (2.06, 5.0)], 'white', seg=24, cap=False)
    s.lathe([(1.98, 5.0), (2.02, 5.1), (1.88, 5.3), None, (1.84, 5.34), (1.76, 5.9), (1.66, 6.4, 'gold'), (1.70, 6.45), (1.68, 6.58), (1.6, 6.62, 'white'), (1.42, 7.1), (1.12, 7.6), (.98, 7.85)], 'white', seg=24, cap=False); lotus(s, 1.69, 6.6, .42, 15, 'gold', False, .05)
    z = 7.85
    for i in range(5): r = .98-.115*i; s.lathe([(r*.92, z), None, (r*1.05, z+.09), (r*1.05, z+.2), None, (r*.9, z+.27)], 'gold' if i > 0 else 'white', seg=18, cap=False); z += .27
    lotus(s, .42, z+.02, .36, 12, 'gold', False, .16); lotus(s, .42, z+.12, .40, 12, 'gold_deep', True, .16); s.lathe([(.38, z), (.42, z+.1), (.30, z+.3), (.40, z+.72), (.40, z+1.0), (.30, z+1.55), (.17, z+2.2), (.12, z+2.6)], 'gold', seg=14, cap=False); z += 2.45
    for i in range(5): r = .62-.11*i; h = .30; s.lathe([(r, z), (r*.98, z+.06), (r*.55, z+.18), (r*.45, z+.30)], 'gold', seg=11, soft=False, cap=False); z += h
    s.lathe([(.08, z-.1), (.03, z+.5), (.10, z+.6), (.02, z+.74), (0, 15.)], 'gold', seg=6, soft=False, cap=False)
    for k in range(4):
        with s.put(turn=90*k):
            small_chedi(s, 3.62, -3.62, 1.12, 3.35, 1.15); s.block(-2.95, 2.95, -4.28, -4.18, 1.12, 1.2, 'white', skip='lrd'); s.block(-2.95, 2.95, -4.28, -4.18, 1.46, 1.56, 'white', skip='lr'); [s.block(-2.6+i*.743-.08, -2.6+i*.743+.08, -4.26, -4.2, 1.2, 1.46, 'white', skip='bud') for i in range(8)]
            with s.put(at=(0, 0, 1.3)): niche(s, .66, .95, -3.25, .34, 'white', 'red_dark', leaves=5)
            for h, z in ((2.98, 1.94), (2.66, 2.70), (2.34, 3.40)): s.lathe([(.13, 0), (.15, .08), (.07, .18), (0, .5)], 'gold', at=(h-.18, -(h-.18), z), seg=5, soft=False)
    return s


# ---------------------------------------------------------------- CHEDI_RUIN
def chedi_ruin(far=False):
    """brick stump as they stand in the old town: thin courses with jutting ledges, black algae on every upper edge, warm brick and crumbs of lime where rain does not reach,
    corners eaten away, the drum above broken off slantwise, a young fig on top."""
    s = Shape('CHEDI_RUIN', 35); s.info = dict(walls=[7.8, 7.8], door=None); rng = s.rng; H = .2
    #       at the lower edge of the storey: from, to, half width, profile outwards [(share of its height, out)], how round (0 redented square, 1 circle)
    T = [(0, 1.0, 3.86, [(0, .08), (.2, .08), (.4, -.03), (.7, 0), (1, .1)], 0), (1.0, 1.8, 3.42, [(0, .1), (.3, 0), (.6, 0), (1, .12)], 0), (1.8, 4.8, 2.74, [(0, .26), (.07, .26), (.2, .06), (.3, 0), (.44, 0), (.47, .1), (.53, .1), (.56, 0), (.72, 0), (.8, .1), (.9, .28), (1, .36)], 0),
         (4.8, 5.6, 2.42, [(0, .08), (.3, .08), (.5, -.04), (1, .06)], .5), (5.6, 6.2, 2.05, [(0, .08), (.5, 0), (1, .05)], .8), (6.2, 8.0, 1.72, [(0, .12), (.12, .02), (1, -.12)], 1.)]
    base = redent(1., [.12, .12]); P = []
    for i in range(len(base)):                                           # two more corners on every long side
        a, b = base[i], base[(i+1) % len(base)]; P.append(a)
        if math.dist(a, b) > .5 and not far: P.append(lerp(a, b, .52))
    if far: k = .80; P = [(1, -k), (1, k), (k, 1), (-k, 1), (-1, k), (-1, -k), (-k, -1), (k, -1)]
    n = len(P); A = [math.atan2(y, x) for x, y in P]; bite = [[rng.uniform(0, 1) for _ in range(n)] for _ in range(4)]
    top = lambda a: 6.75+1.15*max(0, math.cos(a-2.4))**1.2+.12*math.sin(a*5)
    def wide(z, q, prof, z0, z1):
        t = (z-z0)/(z1-z0)
        for (a, u), (b, v) in zip(prof, prof[1:]):
            if t <= b+1e-9: return u+(v-u)*(t-a)/((b-a) or 1)
        return prof[-1][1]
    def ring(z, half, q, rough, zz=None):
        out = []
        for i, (x, y) in enumerate(P):
            c, d = math.cos(A[i]), math.sin(A[i]); r = half*(math.hypot(x, y)*(1-q)+q*1.03); corner = max(0, math.hypot(x, y)-1.12)/.22; r -= (1-q)*corner*(.05+.42*bite[int(z*1.1) % 4][i]*min(1, z/2.6+.15))*rough; out.append((r*c, r*d, z if zz is None else zz))
        return out
    if far:
        R = []; K = []
        for z0, z1, h, prof, q in T[:-1]:
            for u, o in ([prof[0], prof[-1]] if len(prof) < 8 else [prof[0], (.24, .04), (.77, .04), prof[-1]]): R.append(ring(z0+(z1-z0)*u, h+o+.03+.03*(z0 > 4), q, .5)); K.append('brick')
        R += [ring(6.2, 1.96, 1, 0), [(x, y, min(8., top(a)+.05)) for (x, y, _), a in zip(ring(7.4, 1.78, 1, 0), A)]]; K += ['brick']; s.loft(R, K, tone=.86); s.add(R[-1], [tuple(range(n))], 'brick_dark')
        s.block(-.62, .62, -3.02, -2.6, 2.4, 3.95, 'lime', skip='bd'); s.quad((-.4, -3.06, 2.55), (.4, -3.06, 2.55), (.4, -3.06, 3.7), (-.4, -3.06, 3.7), 'dark')
        for x, y, z, h in ((.2, .3, 6.9, 2.1), (2.35, -2.3, 4.8, 1.2)):
            for c, d in ((1, 0), (0, 1)): s.add([(x+h*q*c, y+h*q*d, z+h*g) for q, g in ((-.02, 0), (.02, 0), (.02, .6), (.32, .70), (.22, .92), (-.05, 1.), (-.30, .80), (-.02, .6))], [(0, 1, 2, 7), (7, 2, 3, 4, 5, 6)], ['teak', 'leaf'], .75)
        return s
    s.lathe([(2.6, .4), (2.4, 4.6), (1.75, 5.5), (1.35, 6.6)], 'brick_dark', seg=8, phase=.5, soft=False); lime = {}
    for t, (z0, z1, h, prof, q) in enumerate(T):
        m = round((z1-z0)/H)
        for j in range(m):
            z, y = z0+j*H, z0+(j+1)*H; o = h+wide(z+H*.5, q, prof, z0, z1)+rng.uniform(-.025, .025); lo, hi = ring(z, o+.02, q, 1.), ring(y, o, q, 1., y+.004); v, f, K, G, C = [], [], [], [], []; jut = wide(min(z1, y+H*.5), q, prof, z0, z1) < wide(z+H*.5, q, prof, z0, z1)-.03 or j == m-1
            for i in range(n):
                e = (i+1) % n; mid = (A[i]+A[e])/2 if abs(A[i]-A[e]) < 3 else math.pi
                if t == len(T)-1 and y > top(mid)+rng.uniform(-.1, .1): continue
                gone = -.10 if rng.random() < .05 and z > .3 else rng.uniform(-.012, .012); k = len(v)
                for w in (lo[i], lo[e], hi[e], hi[i]): r = math.hypot(w[0], w[1]) or 1; v.append((w[0]*(1+gone/r), w[1]*(1+gone/r), w[2]))
                key = (t, i); lime[key] = rng.random() if j % 3 == 0 or key not in lime else lime[key]; u = rng.random(); wet = jut or (t in (0, 1) and u < .34) or (t > 2 and u < .30)
                f.append((k, k+1, k+2, k+3)); K.append('lime' if lime[key] > .86 and not wet and t in (1, 2, 3) else 'algae' if wet else rng.choice(('brick', 'brick', 'brick', 'brick_old', 'brick_light'))); g = rng.gauss(1, .09); G.append((g, g, g*rng.uniform(.96, 1.04))); C.append((1.05, 1.05, .72, .72))
            if f: s.add(v, f, K, G, shade=C)
            if jut and (t < len(T)-1):                                   # the ledge where a course juts out over the next one
                b = h+wide(min(z1, y+H*.5), q, prof, z0, z1) if j < m-1 else T[t+1][2]+T[t+1][3][0][1]; s.loft([ring(y, o, q, 1., y+.004), ring(y, b-.06, q if j < m-1 else T[t+1][4], 1., y+.03)], ['algae', 'algae', 'moss', 'brick_dark'][rng.randrange(4)], tone=[rng.gauss(1, .12) for _ in range(n)])
    s.add([(1.62*math.cos(a), 1.62*math.sin(a), top(a)-.16) for a in A]+[(.1, .0, 6.75)], [(i, (i+1) % n, n) for i in range(n)], [rng.choice(('moss', 'algae', 'brick_dark')) for _ in range(n)], [rng.gauss(1, .1) for _ in range(n)])
    with s.put(at=(0, 0, 2.55)): niche(s, .85, 1.15, -2.76, .24, 'lime', leaves=0)
    edges = [(3.62, 1.0, 0), (3.25, 1.8, 0), (2.8, 4.8, .3), (2.3, 5.6, .8), (1.9, 6.2, 1.)]
    for _ in range(21): h, z, q = rng.choice(edges); i = rng.randrange(n); w = ring(z, h, q, 1.)[i]; k = rng.uniform(.97, 1.02); tuft(s, (w[0]*k, w[1]*k, z+.02), rng.uniform(.22, .55), rng)
    for _ in range(9): a = rng.uniform(0, TAU); r = rng.uniform(.4, 1.45); tuft(s, (r*math.cos(a), r*math.sin(a), 6.75+(top(a)-6.9)*r/1.62), rng.uniform(.3, .6), rng)
    sapling(s, .2, .3, 6.9, 2.1, rng, 26); sapling(s, 2.35, -2.3, 4.8, 1.2, rng, 14); return s


def tuft(s, q, h, rng, n=4):
    """grass and fern in a joint: a few bent blades"""
    v, f = [], []; a0 = math.atan2(q[1], q[0])
    for i in range(n): a = a0+rng.uniform(-1.3, 1.3); c, d = math.cos(a), math.sin(a); w = h*.10; k = len(v); l = h*rng.uniform(.6, 1.); v += [(q[0]-d*w, q[1]+c*w, q[2]-.03), (q[0]+d*w, q[1]-c*w, q[2]-.03), (q[0]+c*l*.55, q[1]+d*l*.55, q[2]+l*.75), (q[0]+c*l*.35+d*w, q[1]+d*l*.35-c*w, q[2]+l*.5)]; f.append((k, k+1, k+3, k+2))
    s.add(v, f, rng.choice(('leaf', 'moss', 'leaf_light')))


def sapling(s, x, y, z, h, rng, n=16):
    """young fig tree that has found a hold in the bricks: a bent stem, three twigs, leaves in tufts round their ends"""
    s.tube([(x, y, z-.25), (x+.06*h, y, z+h*.30), (x+.02*h, y+.08*h, z+h*.62), (x+.05*h, y+.04*h, z+h*.9)], [.045*h, .032*h, .018*h, 0.], 'teak', sides=4, phase=0.); E = []
    for i in range(3): a = i*2.1+rng.uniform(-.4, .4); e = (x+.04*h+.30*h*math.cos(a), y+.04*h+.30*h*math.sin(a), z+h*(.62+.12*i)); s.tube([(x+.05*h, y+.03*h, z+h*(.34+.13*i)), e], [.016*h, .007*h], 'teak', sides=3, phase=0.); E.append(e)
    E.append((x+.05*h, y+.04*h, z+h*.86))
    for i in range(n):
        c = E[i % 4]; a, d = rng.uniform(0, TAU), rng.uniform(-.55, .45); q = rng.uniform(0, .10)*h; l = h*rng.uniform(.13, .20); b = (math.cos(a), math.sin(a)); o = (c[0]+b[0]*q, c[1]+b[1]*q, c[2]+rng.uniform(-.05, .08)*h)
        s.add([o, (o[0]+b[0]*l*.5-b[1]*l*.34, o[1]+b[1]*l*.5+b[0]*l*.34, o[2]+d*l*.5+l*.08), (o[0]+b[0]*l, o[1]+b[1]*l, o[2]+d*l), (o[0]+b[0]*l*.5+b[1]*l*.34, o[1]+b[1]*l*.5-b[0]*l*.34, o[2]+d*l*.5-l*.04)], [(0, 3, 2, 1)], rng.choice(('leaf', 'leaf', 'leaf_light')))
