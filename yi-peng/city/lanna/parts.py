"""parts.py: what the halls have in common: columns, windows, doors, gilded scrolls, hanging arches, balustrades, naga stairs, brackets, boundary stones.
Every part faces -Y in its own frame. No figure of the Buddha anywhere, nothing that invites to climb."""
import math
from shape import TAU, lerp, unit, sub


def column(s, x, y, z0, z1, r, paint='gold', base='gold_deep', cap='gold', seg=8, foot=None, square=False, bands=(), k=1., plain=False):
    """round (or square) column with a lotus foot and a lotus head. k = size of foot and head, bands = [(height 0..1, paint)]"""
    if foot: s.block(x-r*1.45, x+r*1.45, y-r*1.45, y+r*1.45, z0, z0+foot, 'white'); z0 += foot
    h = z1-z0; a = min(.42*k, h*.13); prof = [(r*1.34, 0, base), (r, a*.8, paint)] if not plain else [(r, 0, paint)]
    for f, q in bands: prof += [(r, h*f-.07, q), (r*1.1, h*f), (r, h*f+.07, paint)]
    prof += [(r*.92, h-a*1.3, cap), (r*1.42, h-a*.35), (r*1.2, h)] if not plain else [(r, h)]
    s.lathe([(q[0]*(math.sqrt(2) if square else 1), *q[1:]) for q in prof], paint, at=(x, y, z0), seg=4 if square else seg, phase=.5 if square else 0, soft=not square, cap=False)


def frame(s, x0, x1, z0, z1, y, w, paint, d=.05, sides='lrtb', edge=True):
    """picture frame standing d before the plane y: a flat ring and its outer edge; `sides` may leave bars out"""
    f = y-d; X0, X1, Z0, Z1 = x0-w, x1+w, z0-(w if 'b' in sides else 0), z1+w; v = [(X0, f, Z0), (X1, f, Z0), (X1, f, Z1), (X0, f, Z1), (x0, f, z0), (x1, f, z0), (x1, f, z1), (x0, f, z1), (X0, y, Z0), (X1, y, Z0), (X1, y, Z1), (X0, y, Z1)]
    F = dict(b=[(0, 1, 5, 4)], r=[(1, 2, 6, 5)], t=[(2, 3, 7, 6)], l=[(3, 0, 4, 7)])
    if edge: F['r'].append((1, 9, 10, 2)); F['l'].append((3, 11, 8, 0)); F['t'].append((2, 10, 11, 3)); F['b'].append((0, 8, 9, 1))
    s.add(v, [q for k in sides for q in F[k]], paint)


def leaf(s, x, z, y, a, l, w, lift=.0):
    """corners of one pointed leaf lying in the gable, direction a (0 = right, 90 degrees = up)"""
    c, q = math.cos(a), math.sin(a); return [(x, y, z), (x+c*l*.45+q*w, y-lift, z+q*l*.45-c*w), (x+c*l, y, z+q*l), (x+c*l*.45-q*w, y-lift*.2, z+q*l*.45+c*w)]


def flame(v, f, x, z, y, a, l, w, bend, tilt=0.):
    """one curved flame leaf (กระหนก), four triangles: from a point it swells, bends and runs out into a tip. Added to the lists v, f."""
    P, q, px, pz = [(x, z)], (0, .36, .70, 1.), x, z
    for i in range(1, 4): d, b = (q[i]-q[i-1])*l, a+bend*(q[i]+q[i-1])/2; px += d*math.cos(b); pz += d*math.sin(b); P.append((px, pz))
    k = len(v); v.append((x, y, z))
    for i, g in ((1, w), (2, w*.72)): b = a+bend*q[i]; v += [(P[i][0]-g*math.sin(b), y-tilt, P[i][1]+g*math.cos(b)), (P[i][0]+g*math.sin(b), y+tilt*.5, P[i][1]-g*math.cos(b))]
    v.append((P[3][0], y-tilt*.5, P[3][1]))
    for c in ((k, k+2, k+1), (k+1, k+2, k+4, k+3), (k+3, k+4, k+5)): f.append(c if _front(v, c) > 0 else tuple(reversed(c)))


def scroll(s, x, z, y, r, turn=1, a0=0., paint='gold', leaves=3, stem=7, wind=1.0, fat=1.):
    """one curl of the gilded foliage: a comma that swells and winds in to a bud, with curved flames on its back"""
    v, f = [], []
    def on(t): q = r*(.78-.52*t**.9); a = a0+turn*TAU*wind*t; return x+q*math.cos(a), z+q*math.sin(a), a
    for j in range(stem+1): t = j/stem; px, pz, a = on(t); g = r*.185*fat*math.sin(math.pi*(.08+.74*t))**.8; v += [(px+g*math.cos(a), y, pz+g*math.sin(a)), (px-g*math.cos(a), y, pz-g*math.sin(a))]
    for j in range(stem): f.append((2*j, 2*j+2, 2*j+3, 2*j+1))
    px, pz, a = on(1.02); g = r*.17*fat; k = len(v); v += [(px-g, y-.01, pz), (px, y-.02, pz-g), (px+g, y-.01, pz), (px, y-.01, pz+g)]; f.append((k, k+1, k+2, k+3)); f = [q if _front(v, q) > 0 else tuple(reversed(q)) for q in f]
    for j in range(leaves): t = .03+.62*j/max(1, leaves-.4); px, pz, a = on(t); g = r*.10*fat; flame(v, f, px+g*math.cos(a), pz+g*math.sin(a), y-.012, a+turn*.55, r*(.66-.30*t)*fat, r*.135*fat, turn*1.25, s.rng.uniform(-.05, .09)*r)
    s.add(v, f, paint)


def _front(v, f):
    """> 0 when the face looks to -Y"""
    q = 0.
    for i in range(len(f)): a, b = v[f[i]], v[f[(i+1) % len(f)]]; q += a[0]*b[2]-b[0]*a[2]
    return q


def flower(s, x, z, y, r, paint='gold', heart='glass_green', petals=8):
    """round flower: petals and a stone of coloured glass"""
    v, f = [], []
    for i in range(petals): k = len(v); a = TAU*i/petals; v += leaf(s, x+r*.22*math.cos(a), z+r*.22*math.sin(a), y, a, r*.78, r*.24, .02); f.append((k, k+1, k+2, k+3))
    s.add(v, [q if _front(v, q) > 0 else tuple(reversed(q)) for q in f], paint)
    if heart: s.add([(x+r*.26*math.cos(TAU*i/6), y-.03, z+r*.26*math.sin(TAU*i/6)) for i in range(6)], [tuple(range(6))], heart)


def foliage(s, inside, x0, x1, z0, z1, y, r, paint='gold', mirror=True, sizes=(1., .66, .42), limit=99, leaves=3, stem=7, tight=.84, glass=None):
    """fill an area with curls: the largest first, then smaller ones into what is left, single flames last, or stones of coloured glass (`glass`: two paints). mirror = the same on both sides of x = 0.
    inside(x, z, radius) says whether something of that size fits"""
    D, n = [], 0
    for u, k in enumerate(sizes+(.27,)):
        q = r*k; g = q*.34; z = z0+q*.8
        while z < z1:
            x = q*.92 if mirror else x0+q*.8
            while x < x1 and n < limit:
                if inside(x, z, q*.80) and all(math.hypot(x-a, z-b) > (q+c)*tight for a, b, c in D):
                    D.append((x, z, q)); n += 1; t = 1 if n % 2 else -1; a0 = s.rng.uniform(-2.2, -.9)
                    for e in ((1, -1) if mirror else (1,)):
                        if u < len(sizes): scroll(s, e*x, z, y, q, e*t, a0 if e > 0 else math.pi-a0, paint, max(1, leaves-u), max(4, stem-2*u))
                        elif glass: s.add([(e*x-q*.55, y+.005, z), (e*x, y+.005, z-q*.8), (e*x+q*.55, y+.005, z), (e*x, y+.005, z+q*.8)], [(0, 1, 2, 3)], glass[n % 2])
                        else: v, f = [], []; flame(v, f, e*x-e*q*.5, z-q*.8, y, math.pi/2-e*.35, q*2.1, q*.42, e*.5, .02); s.add(v, f, paint)
                x += g
            z += g
    return n


def tendrils(s, x0, x1, z0, z1, y, paint='stucco', waves=None, stem=5):
    """เครือเถา: a vine that winds up an upright panel, a curl in every bend and a flame on its back"""
    W, H, c = x1-x0, z1-z0, (x0+x1)/2; n = waves or max(2, round(H/(W*.82))); A = W*.19; h = H/n; lo, hi, m = [], [], n*3
    for i in range(m+1): t = i/m; x = c+A*math.sin(math.pi*n*t); d = math.cos(math.pi*n*t)*A*math.pi*n/H; k = math.hypot(1, d); g = W*.034*(1.25-.6*t); lo.append((x-g/k, y, z0+H*t+g*d/k)); hi.append((x+g/k, y, z0+H*t-g*d/k))
    s.add(lo+hi, [(i, m+1+i, m+2+i, i+1) for i in range(m)], paint); v, f = [], []
    for i in range(n):
        e = 1 if i % 2 == 0 else -1; r = min(W*.36, h*.50); scroll(s, c-e*W*.17, z0+h*(i+.52), y-.008, r, -e, math.pi*(-.18 if e > 0 else 1.18), paint, 1, stem)
        flame(v, f, c+e*(A+W*.02), z0+h*(i+.42), y-.006, math.pi/2-e*1.0, W*.34, W*.07, e*.9, .01)
    flame(v, f, c+A*math.sin(math.pi*n*.97), z1-H*.05, y-.004, math.pi/2, H*.05+W*.10, W*.05, .3); s.add(v, f, paint)


def pelmet(s, x0, x1, z, h, y, paint='gold', n=12, lobes=2, foot=1., thick=.07, back=False, top=0., trim=None, lace=.06, drops='red'):
    """โก่งคิ้ว: the hanging arch between two columns, like raised eyebrows: deep at the columns, small points between the lobes, its edge cut like lace"""
    L = x1-x0; lo, hi = [], []
    for i in range(n+1):
        u = i/n; e = abs(2*u-1); arch = .20+.80*foot*e**3.2; p = u*lobes; c = abs((p % 1)-.5)*2; arch += .32*c**5*(1 if .06 < u < .94 and lobes > 1 else 0); lo.append((x0+L*u, y, z-h*min(1., arch)-(lace*(1 if i % 2 else 0) if 0 < i < n else 0))); hi.append((x0+L*u, y, z+top))
    s.band(lo, hi, paint); s.band([(a, y+thick, c) for a, b, c in lo], lo, trim or paint)
    if drops:                                                            # the ground of the carving shows through: buds that lean outwards, one or two rows, the deeper the arch the more
        v, f = [], []
        for i in range(1, n):
            a, b = lo[i], hi[i]; d = b[2]-a[2]; m = 2 if d > h*.45 else 1; e = (2*i/n-1)*.5
            for q in range(m): g = min(.17 if i % 2 else .11, d/m*.46, L/n*.8); c = a[2]+d*(q+.42)/m; k = len(v); v += [(a[0]-g*.42, y-.012, c-g*.22), (a[0], y-.012, c-g*.55), (a[0]+g*.42, y-.012, c-g*.22), (a[0]+e*g, y-.012, c+g)]; f.append((k, k+1, k+2, k+3))
        s.add(v, [q if _front(v, q) > 0 else tuple(reversed(q)) for q in f], drops)
    if back: s.band([(a, y+thick, c) for a, b, c in reversed(lo)], [(a, y+thick, c) for a, b, c in reversed(hi)], paint)


OGEE = [(1., 0.), (1.05, .16), (.98, .33), (.80, .49), (.54, .62), (.30, .73), (.13, .86), (0., 1.12)]; OGEE5 = [(1., 0.), (1.04, .22), (.80, .48), (.36, .70), (.0, 1.10)]


def arch_line(w, h, n=9, line=None):
    """outline of a pointed ogee arch, width w, height h, anticlockwise: lower left, lower right, up the right side, tip, down the left side"""
    H = line or (OGEE if n > 6 else OGEE5); R = [(x*w/2, z*h) for x, z in H]; return [(-w/2, 0.)]+R+[(-x, z) for x, z in reversed(R[1:-1])]


def crown(s, w, h, y, d, paint='gold', field='red', heart=True, leaves=5, fine=False, edge=True):
    """ซุ้ม: pointed crown over a door or window: a coloured field, a gilded rim, flames along its back. Origin at the middle of its foot."""
    P = arch_line(w, h, 9 if fine else 5); n = len(P); f = y-d; k = .70 if fine else .62; I = [(x*k, z*k+.02) for x, z in P]; s.add([(x, f+.03, z) for x, z in P], [tuple(range(n))], field)
    v = [(x, f, z) for x, z in P]+[(x, f, z) for x, z in I]; s.add(v, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(1, n)], paint)
    if edge: s.band([(x, y, z) for x, z in P[1:]+P[:1]], [(x, f, z) for x, z in P[1:]+P[:1]], paint)
    if leaves:
        v, F = [], []; q = P[1:]+P[:1]; L = [0.]
        for a, b in zip(q, q[1:]): L.append(L[-1]+math.dist(a, b))
        def on(u):
            for i in range(len(q)-1):
                if L[i+1] >= u-1e-9: t = (u-L[i])/((L[i+1]-L[i]) or 1); return lerp(q[i], q[i+1], t), unit(sub(q[i+1], q[i]))
            return q[-1], unit(sub(q[-1], q[-2]))
        m = leaves*2; g = L[-1]/m
        for i in range(m):
            (ax, az), t = on(g*i); (bx, bz), _ = on(g*(i+1)); side = 1 if i < m/2 else -1; cx, cz = (ax+bx)/2, (az+bz)/2; o = (t[1], -t[0]); k = len(v); v += [(ax, f+.012, az), (bx, f+.012, bz), (cx+o[0]*g*.62, f+.012, cz+o[1]*g*.62+g*.55)]; F.append((k, k+1, k+2))
        s.add(v, [q if _front(v, q) > 0 else tuple(reversed(q)) for q in F], paint)
    if heart and fine: flower(s, 0, h*.33, f-.01, h*.21, paint, 'glass_green', 8)
    elif heart: g = h*.20; s.add([(-g*.6, f, h*.30), (0, f, h*.30-g), (g*.6, f, h*.30), (0, f, h*.30+g*1.2)], [(0, 1, 2, 3)], paint)


def crownless(s, line, y, paint, w):
    """gilded edge along an outline [(x, z)]"""
    cx, cz = sum(q[0] for q in line)/len(line), sum(q[1] for q in line)/len(line); n = len(line); I = []
    for x, z in line: d = math.hypot(x-cx, z-cz) or 1; I.append((x-(x-cx)/d*w*1.3, z-(z-cz)/d*w*1.3))
    s.add([(x, y, z) for x, z in line]+[(x, y, z) for x, z in I], [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], paint)


def panels(s, x0, x1, z0, z1, y, n, paint='gold', field='red'):
    """lacquer work on a door leaf or shutter: lotus buds (พุ่มข้าวบิณฑ์) one above the other, between them a pair of small flames"""
    v, f, g = [], [], []; h = (z1-z0)/n; x = (x0+x1)/2; w = (x1-x0)
    for i in range(n):
        z = z0+(i+.5)*h; a, b = min(w*.30, h*.24), h*.40; k = len(v); v += [(x-a, y, z-b*.28), (x, y, z-b), (x+a, y, z-b*.28), (x, y, z+b)]; f.append((k, k+1, k+2, k+3)); k = len(g); g += [(x-a*.45, y-.008, z-b*.25), (x, y-.008, z-b*.60), (x+a*.45, y-.008, z-b*.25), (x, y-.008, z+b*.35)]
        if i < n-1:
            for e in (-1, 1): k = len(v); q = z+h*.5; c = [(x+e*w*.06, y, q-h*.10), (x+e*w*.40, y, q+h*.05), (x+e*w*.30, y, q+h*.17)]; v += c if e > 0 else c[::-1]; f.append((k, k+1, k+2))
    s.add(v, f, paint); s.add(g, [tuple(range(4*i, 4*i+4)) for i in range(n)], field)


def window(s, x, z, w, h, y=0., gold='gold', leaf_paint='red', deep=.14, head=.8, sill=True, field='red', lattice=False, wfr=.10, leaves=4, edge=False, buds=1):
    """gilt frame, two shutters, sill and pointed crown round an opening that `wall` has cut (its back lies at y+deep)"""
    q = y+deep-.03
    if lattice:
        for i in range(1, 4): c = x-w/2+w*i/4; s.quad((c-.03, q-.04, z), (c+.03, q-.04, z), (c+.03, q-.04, z+h), (c-.03, q-.04, z+h), gold)
        for i in range(1, 6): c = z+h*i/6; s.quad((x-w/2, q-.045, c-.025), (x+w/2, q-.045, c-.025), (x+w/2, q-.045, c+.025), (x-w/2, q-.045, c+.025), gold)
    else:
        s.quad((x-.018, q-.012, z), (x+.018, q-.012, z), (x+.018, q-.012, z+h), (x-.018, q-.012, z+h), 'black')
        for a, b in ((x-w/2, x), (x, x+w/2)): panels(s, a+.02, b-.02, z+.06, z+h-.06, q-.01, buds, gold, leaf_paint)
    frame(s, x-w/2, x+w/2, z, z+h, y, wfr, gold, .08)
    if sill: s.block(x-w/2-wfr*2.1, x+w/2+wfr*2.1, y-.18, y, z-wfr-.15, z-wfr, gold, skip='b')
    if head:
        with s.put(at=(x, y, z+h+wfr)): crown(s, w+wfr*4., head, 0., .10, gold, field, True, leaves, edge=edge)


def door(s, x, z, w, h, y=0., gold='gold', leaf_paint='red', deep=.2, head=1.2, field='red', wfr=.16, rows=6, posts=True, leaves=7):
    """double door: two leaves with lacquer work, frame, slim columns, architrave and a fine crown"""
    q = y+deep-.03
    for a, b in ((x-w/2, x-.015), (x+.015, x+w/2)): s.quad((a, q, z), (b, q, z), (b, q, z+h), (a, q, z+h), leaf_paint); frame(s, a+.11, b-.11, z+.16, z+h-.13, q, .035, gold, .02, edge=False); panels(s, a+.12, b-.12, z+.2, z+h-.18, q-.02, rows//2+1, gold, leaf_paint)
    s.quad((x-.02, q-.01, z), (x+.02, q-.01, z), (x+.02, q-.01, z+h), (x-.02, q-.01, z+h), 'black'); frame(s, x-w/2, x+w/2, z, z+h, y, wfr, gold, .10, 'lrt')
    if posts:
        for e in (-1, 1): column(s, x+e*(w/2+wfr+.13), y-.10, z, z+h+.1, .10, gold, gold, gold, seg=6)
        s.block(x-w/2-wfr-.34, x+w/2+wfr+.34, y-.26, y, z+h+wfr, z+h+wfr+.18, gold, skip='b')
    if head:
        with s.put(at=(x, y, z+h+wfr+(.18 if posts else 0))): crown(s, w+wfr*2+.7, head, 0., .16, gold, field, True, leaves, True)


def rail(s, x0, x1, y, z, h, paint='white', post=None, n=None, r=.07, cap=None):
    """balustrade from x0 to x1 along y: two bars and turned balusters"""
    cap = cap or paint; w = .11; s.block(x0, x1, y-w, y+w, z+h-.13, z+h, cap, skip='lr'); s.block(x0, x1, y-w*.8, y+w*.8, z, z+.10, paint, skip='lrd'); n = n or max(2, round((x1-x0)/.42))
    for i in range(n): s.lathe([(r*.65, 0), (r*1.25, (h-.23)*.36), (r*.6, h-.23)], post or paint, at=(x0+(x1-x0)*(i+.5)/n, y, z+.10), seg=4, soft=False, cap=False)


def naga(s, h=1.7, skin='gold', belly='gold_pale', mouth='red', crest='gold', lie=None, rail_run=1.2, body=.17, eye='white'):
    """พญานาค at the foot of a stair: rearing neck, open jaws, flame comb; its body lies on the stair's cheek and goes up and away (+Y). lie(y) = height of that wall y metres behind the neck"""
    k = h/1.7; X = (1, 0, 0); H = lambda x, y, z: (x*k, y*k, z*k); base = lie(.1*k)/k
    P = [(0, .30, base-.02), (0, .13, base+.05), (0, -.07, base+(.92-base)*.42), (0, -.06, .92), (0, .06, 1.16), (0, .05, 1.36), (0, -.10, 1.52)]; R = [(.07, .08), (.165, .18), (.185, .20), (.17, .18), (.155, .155), (.145, .15), (.14, .13)]; n = 6
    s.tube([H(*p) for p in P], [(a*k, b*k) for a, b in R], skin, sides=n, side=X, soft=True, phase=0., tone=[(.86 if (i+j) % 2 else 1.06) for i in range(6) for j in range(n)]); v, f = [], []
    for i, (p, r) in enumerate(zip(P[1:], R[1:])): d = unit(sub(P[min(i+2, 6)], P[i])); q = (0, d[2], -d[1]); q = q if q[1] < 0 else (0, -q[1], -q[2]); v += [H(e*r[0]*.62, p[1]+q[1]*r[1]*.98, p[2]+q[2]*r[1]*.98) for e in (-1, 1)]     # pale plates on the throat
    for i in range(5): f.append((2*i, 2*i+1, 2*i+3, 2*i+2))
    s.add(v, f, belly, tone=[1., .80, 1., .80, 1.])
    # skull and upper jaw with a curled nose, lower jaw dropped, red between them
    U = [[H(-.15, .06, 1.42), H(.15, .06, 1.42), H(.12, .05, 1.68), H(-.12, .05, 1.68)], [H(-.17, -.17, 1.47), H(.17, -.17, 1.47), H(.12, -.14, 1.75), H(-.12, -.14, 1.75)], [H(-.11, -.42, 1.52), H(.11, -.42, 1.52), H(.08, -.38, 1.65), H(-.08, -.38, 1.65)], [H(-.07, -.60, 1.58), H(.07, -.60, 1.58), H(.055, -.56, 1.70), H(-.055, -.56, 1.70)], [H(-.035, -.60, 1.74), H(.035, -.60, 1.74), H(.03, -.53, 1.80), H(-.03, -.53, 1.80)]]
    s.loft(U, skin, ends='b'); L = [[H(-.13, -.06, 1.34), H(.13, -.06, 1.34), H(.13, -.08, 1.44), H(-.13, -.08, 1.44)], [H(-.09, -.32, 1.24), H(.09, -.32, 1.24), H(.09, -.33, 1.31), H(-.09, -.33, 1.31)], [H(-.04, -.48, 1.26), H(.04, -.48, 1.26), H(.03, -.50, 1.33), H(-.03, -.50, 1.33)]]
    s.loft(L, skin, ends='b'); s.add([H(-.12, -.08, 1.44), H(.12, -.08, 1.44), H(.08, -.46, 1.32), H(-.08, -.46, 1.32), H(-.10, -.44, 1.51), H(.10, -.44, 1.51)], [(0, 1, 2, 3), (1, 0, 4, 5)], mouth); v, f = [], []
    for e in (-1, 1):
        for y, z, g in ((-.44, 1.525, .11), (-.32, 1.505, .07), (-.55, 1.57, .07)): q = len(v); x = e*(.105 if y > -.5 else .07); v += [H(x, y-.035, z), H(x, y+.035, z), H(x*.96, y, z-g)]; f.append((q, q+1, q+2))
        s.add([H(e*.158, -.10, 1.63), H(e*.175, -.17, 1.60), H(e*.150, -.25, 1.63), H(e*.140, -.18, 1.69)], [(0, 1, 2, 3) if e < 0 else (3, 2, 1, 0)], eye)
    s.add(v, f, eye); C = [(-.20, 1.73), (-.02, 1.66), (.18, 1.36), (.25, 1.52), (.23, 1.68), (.36, 1.80), (.26, 1.92), (.33, 2.12), (.19, 2.14), (.17, 2.48), (.03, 2.18), (-.12, 1.94)]; s.add([H(0, y, z) for y, z in C], [tuple(range(len(C)))], crest)
    for e in (-1, 1): s.add([H(e*.13, .05, 1.44), H(e*.14, -.03, 1.66), H(e*.24, .08, 1.94), H(e*.22, .14, 1.80), H(e*.34, .20, 1.78), H(e*.25, .18, 1.62), H(e*.28, .22, 1.50)], [(0, 1, 2, 3, 5, 6), (3, 4, 5)], crest)
    m = 5; B = [(0, .10*k+(rail_run-.10*k)*i/m, lie(.10*k+(rail_run-.10*k)*i/m)+body*.35) for i in range(m+1)]; s.tube(B, [body*(1.02-.30*i/m) for i in range(m+1)], skin, sides=5, side=X, soft=True, phase=.05, ends='b', tone=[(.86 if (i+j) % 2 else 1.06) for i in range(m) for j in range(5)]+[1.]); v, f = [], []
    for i in range(7): t = (i+1.2)/8.2*m; j = min(int(t), m-1); a = lerp(B[j], B[j+1], t-j); r = body*(1.0-.30*t/m); q = len(v); g = rail_run*.055; v += [(0, a[1]-g, a[2]+r*.8), (0, a[1]+g, a[2]+r*.9), (0, a[1]+g*1.2, a[2]+r+.14*k)]; f.append((q, q+1, q+2))          # comb along the back
    s.add(v, f, crest)


def stairs(s, w, run, rise, n, y, paint='step', cheek='white', cheeks=True, cw=.26):
    """steps from the plinth's edge at y down to the front (-Y); cheek = low side walls the naga lies on"""
    v, f, G = [], [], []; a, b = -w/2, w/2
    for i in range(n):
        z1 = rise*(n-i)/n; z0 = rise*(n-i-1)/n; q = y-run*(i)/n; p = y-run*(i+1)/n
        if i < n: k = len(v); v += [(a, q, z0), (b, q, z0), (b, q, z1), (a, q, z1), (a, p, z0), (b, p, z0)]; f.append((k, k+1, k+2, k+3)); G.append((.75, .75, 1., 1.))
        if i < n-1: f.append((k+4, k+5, k+1, k)); G.append((1.06, 1.06, .8, .8))
    if not cheeks:
        for i in range(n):
            for x, e in ((a, -1), (b, 1)): z = rise*(n-i-1)/n; q, p = y-run*(i+1)/n, y; k = len(v); v += [(x, q, z), (x, p, z), (x, p, z+rise/n), (x, q, z+rise/n)] if e > 0 else [(x, p, z), (x, q, z), (x, q, z+rise/n), (x, p, z+rise/n)]; f.append((k, k+1, k+2, k+3)); G.append((.8, .8, 1., 1.))
    s.add(v, f, paint, shade=G); lie = lambda p: max(.22, .28+rise*(1-(y-p)/(run*1.02))*(1+.12*math.sin(math.pi*min(1, max(0, (y-p)/(run*1.02))))))          # height of the cheek at p
    if cheeks:
        for e in (-1, 1):
            x0, x1 = (b, b+cw) if e > 0 else (a-cw, a); m = 4 if run > 1. else 3; top = [(y-run*1.02*i/m, max(.22, .28+rise*(1-i/m)*(1+.12*math.sin(math.pi*i/m)))) for i in range(m+1)]
            v = [(x, p, z) for x in (x0, x1) for p, z in top]+[(x, p, 0) for x in (x0, x1) for p, z in top]; q = m+1; F = []
            for i in range(m): F += [(i, i+1, q+i+1, q+i), (2*q+i+1, i+1, i, 2*q+i)[::1], (q+i, q+i+1, 3*q+i+1, 3*q+i)]
            F += [(m, 2*q+m, 3*q+m, q+m)]; s.add(v, F, cheek)
    return lie


def bracket(s, x, z, reach, drop, y=0., paint='gold', t=.05, fall=0.):
    """คันทวย / หูช้าง: carved triangle under the eave, standing out from the wall at x; its upper edge falls with the roof by `fall`"""
    P = [(0, -drop), (-reach*.30, -drop*.62-fall*.1), (-reach*.62, -drop*.26-fall*.55), (-reach, -fall), (0, 0)]; v = [(x+e*t, y+a, z+b) for e in (-1, 1) for a, b in P]; n = len(P)
    s.add(v, [tuple(range(n)), tuple(reversed(range(n, 2*n)))]+[(i, n+i, n+i+1, i+1) for i in range(n-2)], paint)


def sema(s, x, y, turn=0., h=1.05, paint='white', gold='stucco'):
    """ใบเสมา: boundary stone, a broad leaf with a narrow waist, on a small stepped foot"""
    with s.put(at=(x, y, 0), turn=turn):
        s.block(-.31, .31, -.23, .23, 0, .30, paint, top=.08)
        P = [(-.14, .30), (.14, .30), (.29, .62), (.25, .84), (0, h+.10), (-.25, .84), (-.29, .62)]; s.plate(P, -.07, .07, paint, back=True); crownless(s, [(a*.76, .30+(b-.30)*.78+.05) for a, b in (P[0], P[1], P[2], P[4], P[6])], -.082, gold, .04)


def lion(s, x, y, h=1.1, paint='white', turn=0., foot=.35):
    """seated guardian (สิงห์) in a dozen simple volumes, on a block"""
    k = h/1.1
    with s.put(at=(x, y, 0), turn=turn, size=(k, k, k)):
        s.block(-.26, .26, -.40, .34, 0, foot, paint)
        s.tube([(0, .24, foot+.02), (0, .16, foot+.30), (0, -.08, foot+.56), (0, -.14, foot+.74)], [(.22, .20), (.21, .21), (.17, .17), (.15, .13)], paint, sides=6, soft=True, phase=0)
        for e in (-1, 1): s.tube([(e*.13, -.26, foot), (e*.13, -.20, foot+.44)], [(.07, .08), (.08, .09)], paint, sides=4)
        s.loft([[(-.14, .0, foot+.70), (.14, .0, foot+.70), (.12, .02, foot+1.0), (-.12, .02, foot+1.0)], [(-.13, -.18, foot+.70), (.13, -.18, foot+.70), (.11, -.16, foot+1.02), (-.11, -.16, foot+1.02)], [(-.09, -.36, foot+.72), (.09, -.36, foot+.72), (.07, -.33, foot+.90), (-.07, -.33, foot+.90)]], paint, ends='ab')
