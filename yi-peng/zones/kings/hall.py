"""The old city hall of Chiang Mai (1924), today the City Arts and Cultural Centre.
Front: the 1996 survey drawing and three photographs, solved for size (REFERENCES.md). Plan: OpenStreetMap relation 17998804. Roofs: the roof plan of the survey."""
import math
from math import pi, sin, cos, tau
import kit
from forms import Batch

YC = -.6                                                                        # the axis of the hall and of the monument
FX = -20.7                                                                      # the front wall
HW = 22.55                                                                      # half its length
Z = dict(plinth=1.0, string=5.3, eave=10.6, ridge=14.0, gable=15.0, rail=6.3, opening=4.3, floor2=5.15)
FLAG = (FX+2.5, YC+.03, 18.0); TITLE = (FX+1.44, YC, 11.88)                         # top of the flag pole; the relief letters in the gable
# windows of the front, metres from the axis (photograph of 2009); the last one on each side is a pair
SINGLE, PAIR, PIPES = (6.7, 9.5, 12.25, 14.95), 19.35, (8.1, 13.6, 21.75)
C = dict(wall='#f4e3be', trim='#fbf1da', shade='#e2cea4', shutter='#d8c79a', shutter2='#e2d3ab', frame='#4a2a20', glass='#10161a', eave='#4e3029', eave2='#5d3a30', louvre='#b59f73', louvre2='#8b7450', roof='#b5633a', floor='#b9ab95')
TILES = ('#9c5432', '#a35a35', '#974f2f', '#a05832', '#934a2e', '#a8603a')


def mats():
    M = dict(wall=kit.mat('M_hall_plaster', C['wall'], rough=.82, detail='metal'), wood=kit.mat('M_hall_wood', C['frame'], rough=.55), tile=kit.mat('M_hall_roof', C['roof'], rough=.78),
             pane=kit.mat('GLOW_hall_window', '#ffb765', glow=1.15, rough=.12), gold=kit.mat('GOLD_hall_garuda', '#d9a02c', rough=.34))
    return M


class Wall:
    """a flat wall seen from outside: u runs along it (to the right), z up, out = away from the house"""
    def __init__(self, at, u, out): self.o, self.u, self.n = at, u, out
    def p(self, a, z, d=0.): return (self.o[0]+self.u[0]*a+self.n[0]*d, self.o[1]+self.u[1]*a+self.n[1]*d, z)
    def frame(self, z=0., d=0.): return (self.p(0, z, d), (*self.u, 0), (0, 0, 1), (*self.n, 0))


def slab(b, w, a0, a1, z0, z1, d0, d1, m, col, vary=.03, skip=''):
    """a block on a wall; skip: b t (under, top) l r (ends) o i (outside, inside)"""
    P = [w.p(a, z, d) for d in (d0, d1) for a, z in ((a0, z0), (a1, z0), (a1, z1), (a0, z1))]
    F = dict(o=(4, 5, 6, 7), i=(3, 2, 1, 0), b=(0, 1, 5, 4), r=(1, 2, 6, 5), t=(2, 3, 7, 6), l=(3, 0, 4, 7)); b.mesh(P, [q for k, q in F.items() if k not in skip+'i'], m, col, vary)


def holes(b, w, a0, a1, z0, z1, H, m, col, course=0., deep=.16):
    """the skin of a wall with openings H = [(a, z, width, height)], cut into courses so that light and grime have something to lie on"""
    As = sorted({a0, a1, *[q for a, z, wd, h in H for q in (a-wd/2, a+wd/2)]}); n = max(1, round((z1-z0)/course)) if course else 1
    Zs = sorted({round(q, 3) for q in [z0+(z1-z0)*i/n for i in range(n+1)]+[q for a, z, wd, h in H for q in (z, z+h)]}); Zs = [q for i, q in enumerate(Zs) if i == 0 or q-Zs[i-1] > .02]
    inside = lambda a, z: any(abs(a-q) < wd/2 and y < z < y+h for q, y, wd, h in H)
    for i in range(len(As)-1):
        if As[i+1]-As[i] < .01: continue
        for j in range(len(Zs)-1):
            if not inside((As[i]+As[i+1])/2, (Zs[j]+Zs[j+1])/2): b.face([w.p(As[i], Zs[j]), w.p(As[i+1], Zs[j]), w.p(As[i+1], Zs[j+1]), w.p(As[i], Zs[j+1])], m, col, .012)
    for a, z, wd, h in H:                                                        # the depth of each opening
        l, r, t = a-wd/2, a+wd/2, z+h
        b.mesh([w.p(l, z), w.p(r, z), w.p(r, t), w.p(l, t), w.p(l, z, -deep), w.p(r, z, -deep), w.p(r, t, -deep), w.p(l, t, -deep)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, col, .02)


def leaf(b, w, M, a, z, wd, h, d, col, turn=0.):
    """one wooden shutter leaf with two sunk panels; turn = how far it stands open, hinge at a, positive width to the right"""
    s = 1 if wd > 0 else -1; wd = abs(wd); c, q = cos(turn), sin(turn)
    P = lambda x, y, e=0.: w.p(a+s*(x*c-e*q), z+y, d+x*q+e*c); t = .035
    f = [[P(0, 0, t), P(wd, 0, t), P(wd, h, t), P(0, h, t)], [P(wd, 0, t), P(wd, 0), P(wd, h), P(wd, h, t)], [P(0, h, t), P(wd, h, t), P(wd, h), P(0, h)]]
    if turn > .3: f.append([P(wd, 0), P(0, 0), P(0, h), P(wd, h)])
    for g in f: b.face(g if s > 0 else g[::-1], M['wood'], col, .03)
    for y0, y1 in ((.07, .47), (.53, .93)):
        g = [P(wd*.2, h*y0, t+.004), P(wd*.8, h*y0, t+.004), P(wd*.8, h*y1, t+.004), P(wd*.2, h*y1, t+.004)]; b.face(g if s > 0 else g[::-1], M['wood'], C['shutter2'] if col == C['shutter'] else col, .05)


def window(b, w, M, a, z, wd, h, open_, hood=True, sill=True, lit=1., plain=False):
    """a tall window with shutters: dark frame, two casements, moulding over it, two small consoles under the sill"""
    W, T = M['wood'], M['wall']; f = .06
    if plain:                                                                    # on the sides: closed shutters in a dark frame, one moulding
        P = lambda x0, x1, y0, y1, d, m, c: b.face([w.p(x0, y0, d), w.p(x1, y0, d), w.p(x1, y1, d), w.p(x0, y1, d)], m, c, .05)
        P(a-wd/2, a+wd/2, z, z+h, -.09, W, C['frame'])
        for s in (-1, 1): c = a+s*(wd/4-.01); k = wd/4-.035; P(c-k, c+k, z+f, z+h-f, -.06, W, C['shutter']); [P(c-k*.6, c+k*.6, z+h*y0, z+h*y1, -.055, W, C['shutter2']) for y0, y1 in ((.09, .47), (.54, .91))]
        if hood: slab(b, w, a-wd/2-.42, a+wd/2+.42, z+h+.20, z+h+.35, 0, .11, T, C['trim'], .02, 'i')
        return
    for q0, q1, y0, y1 in ((a-wd/2, a-wd/2+f, z, z+h), (a+wd/2-f, a+wd/2, z, z+h), (a-wd/2+f, a+wd/2-f, z+h-f, z+h), (a-wd/2+f, a+wd/2-f, z, z+f)): slab(b, w, q0, q1, y0, y1, -.12, .02, W, C['frame'], .06, 'i')
    if open_:
        b.face([w.p(a-wd/2+f, z+f, -.13), w.p(a+wd/2-f, z+f, -.13), w.p(a+wd/2-f, z+h-f, -.13), w.p(a-wd/2+f, z+h-f, -.13)], M['pane'], '#c98a4a' if lit > .5 else '#3a3029', .25)
        slab(b, w, a-.04, a+.04, z+f, z+h-f, -.125, -.07, W, '#5a3325', .05, 'itb'); slab(b, w, a-wd/2+f, a+wd/2-f, z+h*.70, z+h*.70+.05, -.125, -.08, W, '#5a3325', .05, 'ilr')
        for y in (.34,): slab(b, w, a-wd/2+f, a+wd/2-f, z+h*y, z+h*y+.035, -.125, -.095, W, '#5a3325', .05, 'ilr')
        k = 1.25+b.rng.uniform(0, 1.6)
        leaf(b, w, M, a-wd/2-.01, z+.02, -(wd/2-.02), h-.04, .02, C['shutter'], min(k, 2.9)-1.25 if k > 1.25 else 0); leaf(b, w, M, a+wd/2+.01, z+.02, wd/2-.02, h-.04, .02, C['shutter'], (k-1.25)*.8)
    else:
        leaf(b, w, M, a-wd/2+f, z+f, wd/2-f-.006, h-2*f, -.05, C['shutter']); leaf(b, w, M, a+wd/2-f, z+f, -(wd/2-f-.006), h-2*f, -.05, C['shutter'])
    if hood:
        q = wd*.5+(.62 if open_ or hood == 2 else .42)
        for e, y0, y1, d in ((0, .20, .25, .05), (-.04, .25, .31, .09), (.05, .31, .37, .14)): slab(b, w, a-q-e, a+q+e, z+h+y0, z+h+y1, 0, d, T, C['trim'], .02, 'i')
        for s in (-1, 1): slab(b, w, a+s*(q-.05)-.05, a+s*(q-.05)+.05, z-.02, z+h+.2, 0, .045, T, C['trim'], .02, 'itb')
    if sill:
        for s in (-1, 1): slab(b, w, a+s*(wd/2+.33)-.07, a+s*(wd/2+.33)+.07, z-.36, z-.16, 0, .10, T, C['trim'], .02, 'i')


def moulding(b, w, a0, a1, z, prof, M, col=None):
    """a band along a wall: prof = [(height, depth)...] from below"""
    P = [w.p(a, z+h, d) for a in (a0, a1) for h, d in prof]; n = len(prof); b.mesh(P, [(i, n+i, n+i+1, i+1) for i in range(n-1)], M['wall'], col or C['trim'], .015, each=True)
    for k, r in ((0, 1), (n, -1)): b.face([P[k+i] for i in range(n)][::-r], M['wall'], col or C['trim'], .02)


STRING = [(0, 0), (.03, .09), (.10, .10), (.16, .16), (.26, .17), (.30, .05), (.36, .0)]
CORNICE = [(0, 0), (.05, .06), (.2, .08), (.28, .18), (.42, .20)]


def front_wall(b, M, w, half, singles, pairs, pipes, ground=True, gap=None, seed=0, detail=True):
    """one two-storey side of the house, a from -half to half; gap = part in the middle that another piece covers"""
    up, low = [], []
    for s in (-1, 1):
        for i, a in enumerate(singles): up.append((s*a, 6.72, 1.02, 2.18, 1)); low.append((s*a, 2.02, 1.04, 2.2, 1))
        for a in pairs:
            for e in (-.58, .58): up.append((s*a+e, 6.72, .92, 2.18, 2)); low.append((s*a+e, 1.72, .92, 2.4, 2))
    H = lambda L: [(a, z, wd, h) for a, z, wd, h, k in L]; parts = [(-half, half)] if not gap else [(-half, -gap), (gap, half)]
    for a0, a1 in parts:
        i = lambda L: [q for q in H(L) if a0 < q[0] < a1]
        holes(b, w, a0, a1, 0, .95, [], M['wall'], C['shade'], .95); holes(b, w, a0, a1, .95, Z['string'], i(low), M['wall'], C['wall'], .435); holes(b, w, a0, a1, Z['string']+.3, Z['eave']-.1, i(up), M['wall'], C['wall'], 1.2)
        if detail:                                                               # the ground floor is scored like big stones
            for k in range(1, 10):
                z = .95+(Z['string']-.95)*k/10
                cuts = sorted([(q-wd/2-.12, q+wd/2+.12) for q, y, wd, h in i(low) if y-.05 < z < y+h+.3]); x = a0
                for l, r in cuts+[(a1, a1)]:
                    if l-x > .1: b.face([w.p(x, z-.012, .004), w.p(l, z-.012, .004), w.p(l, z+.012, .004), w.p(x, z+.012, .004)], M['wall'], '#b9ad95', .02)
                    x = r
        moulding(b, w, a0, a1, .95, [(0, .06), (.05, .06), (.11, 0)], M); moulding(b, w, a0, a1, Z['string'], STRING, M); moulding(b, w, a0, a1, 6.34, [(0, 0), (.02, .05), (.1, .05), (.13, 0)], M); moulding(b, w, a0, a1, Z['eave']-.62, CORNICE, M)
        slab(b, w, a0, a1, 0, .95, 0, .06, M['wall'], C['shade'], .02, 'ilrb')
    rng = b.rng; skip = set()
    for L, storey in ((up, 1), (low, 0)):
        for a, z, wd, h, k in L:
            if gap and abs(a) < gap: continue
            op = rng.random() < (.62 if storey else .06); window(b, w, M, a, z, wd, h, op, hood=(k == 1 and storey == 1) and 1, sill=storey == 1 and k == 1, lit=rng.random(), plain=not detail)
    for s in (-1, 1):
        for a in pairs:
            for z, h in ((6.72, 2.18), (1.72, 2.4)):
                for e, y0, y1, d in ((0, .20, .25, .05), (-.04, .25, .31, .09), (.05, .31, .37, .14)): slab(b, w, s*a-1.42-e, s*a+1.42+e, z+h+y0, z+h+y1, 0, d, M['wall'], C['trim'], .02, 'i')
                for q in (-1.32, 1.32): slab(b, w, s*a+q-.05, s*a+q+.05, z-.02, z+h+.2, 0, .045, M['wall'], C['trim'], .02, 'itb')
    for a in pipes:                                                              # rain pipes, painted like the wall
        for s in (-1, 1): b.rod(w.p(s*a, .1, .09), w.p(s*a, Z['eave']-.5, .09), .055, M['wall'], C['trim'], 6, caps=False); [b.rod(w.p(s*a, z, .09), w.p(s*a, z+.12, .09), .075, M['wall'], C['trim'], 6, caps=False) for z in (3.1, 8.8)]


def baluster(b, M, at, h, n=8):
    b.turn([(.07, .0), (.035, .07), (.078, h*.33), (.036, h*.66), (.050, h*.80), (.065, h)], M['wall'], C['trim'], at, n, caps=False, vary=.02)


def porch(b, M):
    """the drive runs under it, from south to north; on top the balcony where the governor stood"""
    T, W = M['wall'], M['wood']; xf, xb = -12.6, FX+1.0; hw = 4.75; cols = [(xf-.35, y) for y in (-4.4, -1.52, 1.52, 4.4)]+[(-17.2, -4.4), (-17.2, 4.4)]
    for x, y in cols:
        b.box((x, YC+y, .32), (.92, .92, .64), T, '#d8b9a6', .02, skip='b'); b.box((x, YC+y, .72), (.8, .8, .16), T, C['trim'], .02, skip='b'); b.box((x, YC+y, 2.55), (.66, .66, 3.5), T, C['trim'], .015, skip='bt')
        for z, s in ((4.0, .74), (4.12, .82)): b.box((x, YC+y, z), (s, s, .1), T, C['trim'], .02)
    for x0, x1, y0, y1 in ((xf-.7, xf, -hw, hw), (xb, xf-.7, -hw, -hw+.7), (xb, xf-.7, hw-.7, hw)): b.span(x0, x1, YC+y0, YC+y1, 4.3, 5.12, T, C['trim'], .015)
    for z0, z1, e in ((4.62, 4.68, .05), (5.02, 5.1, .1), (5.1, 5.2, .24), (5.2, 5.32, .34)): b.span(xb, xf+e, YC-hw-e, YC+hw+e, z0, z1, T, C['trim'], .02)
    b.span(xb, xf-.3, YC-hw+.3, YC+hw-.3, 4.95, 5.0, T, C['wall'])
    # balustrade
    zr = 5.32; x = xf-.02
    def rail(p, q, posts):
        L = math.dist(p, q); u = ((q[0]-p[0])/L, (q[1]-p[1])/L); a = math.atan2(u[1], u[0])
        for t in posts: b.box((p[0]+u[0]*t*L, p[1]+u[1]*t*L, zr+.5), (.3, .3, 1.0), T, C['trim'], .02, skip='b')
        c = ((p[0]+q[0])/2, (p[1]+q[1])/2); b.box((*c, zr+.06), (L, .24, .12), T, C['trim'], .02, a); b.box((*c, zr+.92), (L, .3, .12), T, C['trim'], .02, a); b.box((*c, zr+1.0), (L, .2, .05), T, C['trim'], .02, a)
        n = round(L/.27)
        for i in range(n):
            t = (i+.5)/n
            if all(abs(t-k)*L > .24 for k in posts): baluster(b, M, (p[0]+u[0]*t*L, p[1]+u[1]*t*L, zr+.12), .74, 6)
    rail((x, YC-hw), (x, YC+hw), (0, .335, .665, 1)); rail((xb+.1, YC-hw), (x, YC-hw), (0, .5)); rail((xb+.1, YC+hw), (x, YC+hw), (0, .5))
    # rolled reed blinds in the openings, as every day
    for y0, y1 in ((-4.07, -1.85), (-1.19, 1.19), (1.85, 4.07)):
        for i in range(9): z = 4.24-i*.115; b.box((xf-.32, YC+(y0+y1)/2, z), (.03, y1-y0, .085), W, (C['louvre'], C['louvre2'], '#c4b083')[i % 3], .08)
        for y in (y0+.04, (y0+y1)/2, y1-.04): b.box((xf-.30, YC+y, 3.72), (.04, .05, 1.12), W, C['frame'])
    for s in (-1, 1):
        for i in range(9): b.box((-15.05, YC+s*4.42, 4.24-i*.115), (3.5, .03, .085), W, (C['louvre'], C['louvre2'], '#c4b083')[i % 3], .08)
    # steps and the three doors behind
    for i in range(5): b.span(FX+.2, -17.55-i*.31, YC-4.0, YC+4.0, 0 if not i else i*.19-.01, (i+1)*.19, T, '#a9816c', .03, skip='bw')
    b.span(-18.0, -16.6, YC-hw, YC-4.0, 0, .98, T, C['trim'], .02, skip='b'); b.span(-18.0, -16.6, YC+4.0, YC+hw, 0, .98, T, C['trim'], .02, skip='b')


def centre(b, M):
    """the middle bay: doors under the porch, three tall doors to the balcony, the gable with the garuda"""
    T, W = M['wall'], M['wood']; xf = FX+1.0; w = Wall((xf, YC), (0, 1), (1, 0)); hw = 5.0
    doors = [(a, 1.0, 1.7, 3.1) for a in (-3.05, 0, 3.05)]; tall = [(a, 5.35, 1.36 if a else 1.9, 3.55) for a in (-3.35, 0, 3.35)]
    holes(b, w, -hw, hw, 0, 5.2, doors, T, C['wall'], 1.3); holes(b, w, -hw, hw, 5.2, Z['eave']+.4, tall, T, C['wall'], 1.2)
    for s in (-1, 1): b.span(FX, xf, YC+s*hw, YC+s*hw+s*.001, 0, Z['eave']+.4, T, C['wall'], .01)
    for s in (-1, 1): moulding(b, Wall((FX if s < 0 else xf, YC+s*hw), (1, 0) if s < 0 else (-1, 0), (0, s)), 0, 1.0, Z['string'], STRING, M)
    for a, z, wd, h in doors:
        slab(b, w, a-wd/2, a+wd/2, z, z+h, -.16, -.15, W, '#20140f', .05);
        for s in (-1, 1): leaf(b, w, M, a+s*wd/2, z, -s*(wd/2-.02), h-.55, -.14, '#6b4129')
        b.face([w.p(a-wd/2+.1, z+h-.47, -.13), w.p(a+wd/2-.1, z+h-.47, -.13), w.p(a+wd/2-.1, z+h-.07, -.13), w.p(a-wd/2+.1, z+h-.07, -.13)], M['pane'], '#e0a05a', .1)
    for a, z, wd, h in tall:
        t = .78; slab(b, w, a-wd/2, a+wd/2, z+h-t, z+h, -.12, -.03, W, '#3a211a', .05)      # carved panel over the door
        n = 9
        for i in range(n): slab(b, w, a-wd/2+.06+(wd-.12)*i/n, a-wd/2+.06+(wd-.12)*(i+.55)/n, z+h-t+.14, z+h-.14, -.03, .0, W, '#5a372a', .08, 'i')
        for s in (-1, 1): leaf(b, w, M, a+s*(wd/2-.05), z, -s*(wd/2-.056), h-t, -.07, C['shutter'])
        for y0, y1, y2 in ((a-wd/2-.0, a-wd/2+.05, 0), (a+wd/2-.05, a+wd/2, 0)): slab(b, w, y0, y1, z, z+h, -.1, .03, W, C['frame'])
        for e, q0, q1, d in ((0, .24, .3, .05), (-.05, .3, .37, .1), (.06, .37, .45, .15)): slab(b, w, a-wd/2-.42-e, a+wd/2+.42+e, z+h+q0, z+h+q1, 0, d, T, C['trim'], .02, 'i')
    moulding(b, w, -hw-.02, hw+.02, Z['eave']-.62, CORNICE, M)


def tiles(b, M, p, q, r, s, rows, cols, cols_top=None, sag=.0, lap=.022):
    """a slope of tiles between the eave p-q and the ridge s-r, laid in courses, each lapping over the next"""
    from mathutils import Vector as V
    p, q, r, s = (V(k) for k in (p, q, r, s)); n = (q-p).cross(s-p).normalized(); n = n if n.z > 0 else -n
    for j in range(rows):
        t0, t1 = j/rows, (j+1)/rows; a, c, d, e = p.lerp(s, t0), q.lerp(r, t0), q.lerp(r, t1), p.lerp(s, t1); k = max(1, round(cols*((c-a).length/((q-p).length or 1))))
        for i in range(k):
            u0, u1 = i/k, (i+1)/k; f = [a.lerp(c, u0)+n*lap, a.lerp(c, u1)+n*lap, e.lerp(d, u1), e.lerp(d, u0)]
            b.face([tuple(x) for x in f], M['tile'], b.rng.choice(TILES), .06)
        b.face([tuple(x) for x in (a, c, c+n*lap, a+n*lap)], M['tile'], '#834629', .04)


def ridge(b, M, p, q, r=.13, col='#a9552f', n=None):
    """ridge tiles, one after the other"""
    from mathutils import Vector as V
    p, q = V(p), V(q); L = (q-p).length; n = n or max(1, round(L/1.15)); d = (q-p)/n; u = (q-p).normalized(); s = u.cross(V((0, 0, 1))).normalized()*r*1.15; h = s.cross(u).normalized(); h = h*(r*1.15) if h.z > 0 else h*(-r*1.15)
    for i in range(n): a, e = p+d*i, p+d*(i+1.03); P = [a-s-h*.3, a-s*.5+h*.75, a+s*.5+h*.75, a+s-h*.3, e-s*.86-h*.3, e-s*.42+h*.6, e+s*.42+h*.6, e+s*.86-h*.3]; b.mesh([tuple(k) for k in P], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (0, 3, 2, 1)], M['tile'], col, .10)


def fascia(b, M, p, q, h=.24, t=.06):
    from mathutils import Vector as V
    p, q = V(p), V(q); u = (q-p).normalized(); o = V((u.y, -u.x, 0)); b.mesh([tuple(k) for k in (p-V((0, 0, h)), q-V((0, 0, h)), q, p, p-V((0, 0, h))+o*t, q-V((0, 0, h))+o*t, q+o*t, p+o*t)], [(4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)], M['wood'], C['eave'], .03)
    b.rod(tuple(p+o*(t+.05)-V((0, 0, .07))), tuple(q+o*(t+.05)-V((0, 0, .07))), .07, M['wood'], '#3f2620', 5)


def hip(b, M, x0, y0, x1, y1, ze, run, zr, rows=16, tile=.55, coarse=()):
    """hipped roof over a rectangle; run = how far the ridge lies inside; when the ridges do not meet the middle stays open. coarse: sides far from the square"""
    E = [(x0, y0, ze), (x1, y0, ze), (x1, y1, ze), (x0, y1, ze)]; k = min(run, (x1-x0)/2, (y1-y0)/2); R = [(x0+k, y0+k, zr), (x1-k, y0+k, zr), (x1-k, y1-k, zr), (x0+k, y1-k, zr)]
    for i, side in enumerate('sen w'.replace(' ', '')):
        j = (i+1) % 4; L = math.dist(E[i], E[j]); c = side in coarse; tiles(b, M, E[i], E[j], R[j], R[i], rows//2 if c else rows, round(L/(tile*2.4 if c else tile))); fascia(b, M, E[i], E[j]); ridge(b, M, E[i], R[i])
        if math.dist(R[i], R[j]) > .1: ridge(b, M, R[i], R[j])
    return E, R


def soffit(b, M, E, x0, y0, x1, y1, z):
    """the boarded underside of the eaves"""
    I = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    for i in range(4): j = (i+1) % 4; o = [(k[0], k[1], k[2]-.22) for k in (E[i], E[j])]; b.face([o[1], o[0], I[i], I[j]], M['wood'], C['eave2'], .03)


def roofs(b, M):
    ze, zr = Z['eave'], Z['ridge']; ov = 1.35; x0, x1, y0, y1 = -47.2-ov, FX+ov, YC-HW-ov, YC+HW+ov
    E, R = hip(b, M, x0, y0, x1, y1, ze, 4.7, zr, 12, .80, coarse='wns'); soffit(b, M, E, -47.2, YC-HW, FX, YC+HW, ze-.16)
    # the slopes to the two inner courts, and the courts themselves
    for s in (-1, 1):
        ya, yb = sorted((YC+s*5.85, YC+s*12.3)); xa, xb = -37.0, -30.8; zi = 10.2; yo = YC+s*(HW+ov-4.7); yi = YC+s*5.85; I = [(xa, yi, zi), (xb, yi, zi), (xb, YC+s*12.3, zi), (xa, YC+s*12.3, zi)]; X0, X1 = x0+4.7, x1-4.7; yr = YC+s*((Z['gable']-zr)/.745-.05)      # up there the slope runs on until it meets the cross roof
        Q = [((xb, I[2][1], zi), (xb, yi, zi), (X1, yr, zr), (X1, yo, zr)), ((xa, yi, zi), (xa, I[2][1], zi), (X0, yo, zr), (X0, yr, zr)), ((xa, I[2][1], zi), (xb, I[2][1], zi), (X1, yo, zr), (X0, yo, zr))]
        for q in Q: tiles(b, M, *(q if s > 0 else (q[1], q[0], q[3], q[2])), 7, max(3, round(math.dist(q[2], q[3])/1.6)))
        for p, q, o in (((xa, ya), (xb, ya), 1), ((xb, yb), (xa, yb), 1), ((xa, yb), (xa, ya), 1), ((xb, ya), (xb, yb), 1)):
            b.face([(*p, 0.02), (*q, 0.02), (*q, zi), (*p, zi)], M['wall'], C['wall'], .03); b.face([(*q, 0.02), (*p, 0.02), (*p, zi), (*q, zi)], M['wall'], C['wall'], .03)
        b.face([(xa, ya, .05), (xb, ya, .05), (xb, yb, .05), (xa, yb, .05)], M['wall'], '#8c8578'); b.box(((xa+xb)/2, YC+s*5.92, 10.36), (xb-xa+.4, .08, .46), M['wood'], C['eave'], .03)
    # the high cross roof from front to back, a gable at each end
    zg = Z['gable']; hw = 5.95; zl = zg-hw*.745; xa, xb = -49.2, FX+2.35
    for s in (-1, 1): tiles(b, M, *(((xa, YC+s*hw, zl), (xb, YC+s*hw, zl), (xb, YC, zg), (xa, YC, zg)) if s > 0 else ((xb, YC+s*hw, zl), (xa, YC+s*hw, zl), (xa, YC, zg), (xb, YC, zg))), 12, 26)
    ridge(b, M, (xa, YC, zg+.02), (xb, YC, zg+.02))
    gable(b, M, xb, zl, zg, hw)
    b.mesh([(xa+.8, YC-hw+.6, zl-.3), (xa+.8, YC+hw-.6, zl-.3), (xa+.8, YC, zg-.5)], [(1, 0, 2)], M['wall'], C['wall'])


def court(b, M):
    """the open court between the old house and the wings, paved, with two strips of grass"""
    n = 5
    for i in range(3):
        for j in range(n): x0, x1, y0, y1 = -59.1+3.57*i, -59.1+3.57*(i+1), -13.3+4.72*j, -13.3+4.72*(j+1); b.face([(x0, y0, .03), (x1, y0, .03), (x1, y1, .03), (x0, y1, .03)], M['wall'], ('#a59d90', '#7c8a5c', '#a59d90')[i], .05)


def wings(b, M):
    """the wings behind, added in 1962 round a big court: plain walls with shuttered windows"""
    ze, T = Z['eave']-.35, M['wall']; S, N = YC-HW, YC+HW
    def side(p, q, n=3.4):
        L = math.dist(p, q); u = ((q[0]-p[0])/L, (q[1]-p[1])/L); w = Wall(((p[0]+q[0])/2, (p[1]+q[1])/2), u, (u[1], -u[0])); k = max(1, int(L/n)); Hs = [(-L/2+L*(i+.5)/k, z, 1.0, 1.9) for i in range(k) for z in (2.0, 6.6)]
        for z0, z1, c in ((0, .95, C['shade']), (.95, Z['string'], C['wall']), (Z['string'], ze-.1, C['wall'])): b.face([w.p(-L/2, z0), w.p(L/2, z0), w.p(L/2, z1), w.p(-L/2, z1)], T, c, .02)
        moulding(b, w, -L/2, L/2, Z['string'], [(0, 0), (.04, .12), (.2, .14), (.24, 0)], M)
        for a, z, wd, h in Hs:
            slab(b, w, a-wd/2-.06, a+wd/2+.06, z-.06, z+h+.06, 0, .03, M['wood'], C['frame'], .05, 'i')
            for e in (-1, 1): c = a+e*wd/4; k2 = wd/4-.02; b.face([w.p(c-k2, z, .04), w.p(c+k2, z, .04), w.p(c+k2, z+h, .04), w.p(c-k2, z+h, .04)], M['wood'], C['shutter'], .05)
    for p, q in (((-75.0, S), (-47.2, S)), ((-47.2, N), (-78.2, N)), ((-78.2, N), (-78.2, 10.1)), ((-75.1, 10.1), (-75.0, S)), ((-59.1, 10.3), (-59.1, -13.3)), ((-59.1, -13.3), (-48.4, -13.3)), ((-48.4, -13.3), (-48.4, 10.3)), ((-48.4, 10.3), (-59.1, 10.3))): side(p, q)
    for x0, y0, x1, y1 in ((-76.3, S-1.2, -48.6, -12.1), (-76.3, -12.4, -58.0, 11.4), (-79.4, 9.2, -47.6, N+1.2)):
        hip(b, M, x0, y0, x1, y1, ze, 99, Z['ridge']-.45, 6, 2.0); b.face([(x0+.1, y0+.1, ze-.22), (x0+.1, y1-.1, ze-.22), (x1-.1, y1-.1, ze-.22), (x1-.1, y0+.1, ze-.22)], M['wood'], C['eave2'], .03)


def gable(b, M, xb, zl, zg, hw):
    """white pediment, dark barge boards, a strip of small roof under it, the garuda, the old name of the house, the pole on top"""
    T, W = M['wall'], M['wood']; w = Wall((xb-.95, YC), (0, 1), (1, 0)); k = (zg-zl)/hw; zb = zl+1.05
    tri = lambda e, z: [(-(zg-e-z)/k, z), ((zg-e-z)/k, z), (0, zg-e)]
    m = 7                                                                        # the white field in rows, so that the shade under the roof stays at its edges
    for i in range(m):
        z0, z1 = zb+(zg-.35-zb)*i/m, zb+(zg-.35-zb)*(i+1)/m; h0, h1 = (zg-.35-z0)/k, max(0, (zg-.35-z1)/k); n = max(1, round((h0*2)/1.1))
        for j in range(n): u0, u1 = -1+2*j/n, -1+2*(j+1)/n; q = [w.p(h0*u0, z0, .02), w.p(h0*u1, z0, .02), w.p(h1*u1, z1, .02), w.p(h1*u0, z1, .02)]; b.face(q if h1 > .01 else q[:3], T, C['trim'], .008)
    for e, d in ((.62, .1), (1.05, .05)):                                        # two raised triangles inside each other
        o, i = tri(e, zb+.12+(e-.62)*.9), tri(e+.13, zb+.2+(e-.62)*.9)
        for j in range(3): n = (j+1) % 3; P = [w.p(*o[j], .02+d), w.p(*o[n], .02+d), w.p(*i[n], .02+d), w.p(*i[j], .02+d)]; b.face(P, T, C['trim'], .01); b.face([w.p(*i[j], .02), w.p(*i[j], .02+d), w.p(*i[n], .02+d), w.p(*i[n], .02)], T, C['shade'], .02)
    # little roof under the pediment
    a = Wall((xb-.95, YC), (0, 1), (1, 0)); y0, y1 = -(hw-.55), hw-.55; tiles(b, M, w.p(y0, zl-.02, 1.0), w.p(y1, zl-.02, 1.0), w.p(y1-.75, zb+.02, .02), w.p(y0+.75, zb+.02, .02), 5, 26);
    b.span(xb-.05, xb+.1, YC-hw-.1, YC+hw+.1, zl-.42, zl-.04, W, C['eave'], .02); b.face([(xb, YC-hw, zl-.4), (FX+1.0, YC-hw, zl-.4), (FX+1.0, YC+hw, zl-.4), (xb, YC+hw, zl-.4)], W, C['eave2'], .02)
    for s in (-1, 1): b.face([(xb, YC+s*hw, zl-.4), (FX, YC+s*hw, zl-.4), (FX, YC+s*hw, zl), (xb, YC+s*hw, zl)][::-s], W, C['eave'])
    for s in (-1, 1):                                                            # barge boards, with the edge of the tiles on top
        p, q = (xb+.02, YC+s*(hw+.12), zl-.30), (xb+.02, YC, zg-.24); u = 1 if s < 0 else -1
        P = [p, q, (q[0], q[1], q[2]+.0-.52), (p[0], p[1]-s*.62, p[2]-.02)]; P2 = [(x+.13, y, z) for x, y, z in P]; b.mesh(P+P2, [(4, 5, 6, 7)[::u], (3, 2, 6, 7)[::u], (0, 1, 5, 4)[::u]], W, '#5a332c', .02)
        n = 13
        for i in range(n): t0, t1 = i/n, (i+1)/n; f = lambda t, o: (xb+.02+o, YC+s*(hw+.16)*(1-t), zl-.26+(zg-.0-zl+.24)*t); b.rod(f(t0, .1), f(t1+.004, .1), .1, M['tile'], '#bb6a3c', 5, tip=.085, vary=.1)
    pole(b, M, xb+.15, zg)
    garuda(b, M, w, zb+(zg-zb)*.44)


def pole(b, M, x, z):
    """finial with iron scrolls, and the flag pole of the hall"""
    W = M['wood']; b.box((x, YC, z-.42), (.16, .16, 1.5), W, '#4a2a25'); b.turn([(.03, -.55), (.09, -.42), (.05, -.3), (.11, -.18), (.08, 0)], W, '#4a2a25', (x, YC, z-.75), 8)
    b.rod((x, YC, z+.3), (x, YC, z+3.1), .05, W, '#5b3a34', 6, tip=.03); b.turn([(.03, 0), (.07, .06), (.02, .14)], W, '#5b3a34', (x, YC, z+3.1), 6)
    for s in (-1, 1):
        for cy, cz, r, a0, a1 in ((.36, .22, .24, -.6, 4.6), (.72, -.06, .2, -.3, 4.4), (.2, .62, .15, -.9, 4.2), (1.02, -.36, .13, 0, 4.4)):
            b.path([(x, YC+s*(cy+r*(1-.10*i)*cos(a0+(a1-a0)*i/9)), z+cz+r*(1-.10*i)*sin(a0+(a1-a0)*i/9)) for i in range(10)], .024, W, '#4a2a25', 4)
        b.path([(x, YC+s*.07, z+.95), (x, YC+s*.3, z+.5), (x, YC+s*.72, z+.17), (x, YC+s*1.3, z-.42)], .026, W, '#4a2a25', 4)


def garuda(b, M, w, z):
    """the golden garuda of the old offices of state, a shallow relief of 1.1 m, built from plain feather shapes"""
    G = M['gold']; f = w.frame(z, .04)
    def part(poly, d, col='#dda631'): b.prism(poly, d, G, col, f, .05); b.prism([(-x, y) for x, y in poly][::-1], d, G, col, f, .05)
    for i in range(7):                                                           # wings: seven long feathers each, swept up
        a = .28+i*.235; r = .86-.045*abs(i-2.2)*1.3; c, s = cos(a+.55), sin(a+.55); q = (.16+.02*i, .02-.035*i); t = .072; part([(q[0]+s*t, q[1]-c*t), (q[0]+c*r*.62+s*t*1.05, q[1]+s*r*.62-c*t*1.05), (q[0]+c*r, q[1]+s*r), (q[0]+c*r*.62-s*t*.9, q[1]+s*r*.62+c*t*.9), (q[0]-s*t*.7, q[1]+c*t*.7)], .05+.008*(i % 2), ('#dda631', '#c98f24')[i % 2])
    part([(0, -.30), (.13, -.28), (.2, -.05), (.17, .16), (.07, .22), (0, .22)], .12); part([(.12, .13), (.30, .27), (.35, .42), (.28, .45), (.2, .31), (.08, .2)], .11)      # body, raised arms
    part([(0, .22), (.08, .24), (.1, .36), (.05, .44), (0, .45)], .15); part([(0, .44), (.07, .45), (.035, .58), (0, .7)], .12)                                                # head, crown
    part([(.02, -.26), (.2, -.24), (.34, -.4), (.22, -.52), (.13, -.42), (.04, -.36)], .11); part([(.2, -.5), (.29, -.47), (.27, -.62), (.12, -.64)], .09); part([(0, -.3), (.09, -.34), (.07, -.62), (0, -.74)], .08, '#c98f24')
