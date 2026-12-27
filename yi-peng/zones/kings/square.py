"""The square before the kings: paving, platform and pedestal, lawns, the wall of the hall with its gates, drive and paths.
Outlines: OpenStreetMap (site.json 'today'). Pattern of the paving and all heights: photographs of 2014 and 2022, flattened with a solved camera (REFERENCES.md)."""
import math
from math import atan2, cos, pi, radians, sin, tau
import kit
from forms import Batch
from hall import C

YC = -.6
EAST = lambda y: -5.91-.0199*y                                                  # the wall behind the kings, x for each y, as the map has it
NORTH, SOUTH = (lambda x: 41.28+.0125*(x+6.73)), (lambda x: -39.03+.0158*(x+5.13))
BAY = 3.46                                                                      # from post to post


def mats():
    return dict(pave=kit.mat('M_plaza_paving', '#8f8a86', rough=.34, detail='cloth'), stone=kit.mat('M_granite_stone', '#9a918a', rough=.42, detail='cloth'), marble=kit.mat('M_marble', '#dcd8cf', rough=.35, detail='metal'), lawn=kit.mat('M_lawn_grass', 'grass', rough=.95),
                road=kit.mat('M_asphalt', '#6b6866', rough=.9), wall=kit.mat('M_hall_plaster', C['wall']), solid=kit.mat('LEAF_shade', '#4a7534', rough=.8))


# ---------------------------------------------------------------- floor
CX, CY = 7.2, YC                                                                # the middle of the rings
DARK, LIGHT = '#403d3e', '#cfc6b6'
SLAB = 1.32
STONES = ('#8e8986', '#97918d', '#85807e', '#9d9690', '#938a83', '#8a8380')
WALK = ('#9c8d80', '#a59688', '#928377', '#a08f7f')


def inside(p, poly):
    x, y = p; k = False
    for (a, b), (c, d) in zip(poly, poly[1:]+poly[:1]):
        if (b > y) != (d > y) and x < (c-a)*(y-b)/(d-b)+a: k = not k
    return k


def gap(p, poly):
    """distance to an outline"""
    best = 9e9
    for a, b in zip(poly, poly[1:]+poly[:1]): d = (b[0]-a[0], b[1]-a[1]); t = max(0, min(1, ((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/((d[0]**2+d[1]**2) or 1))); best = min(best, math.hypot(p[0]-a[0]-d[0]*t, p[1]-a[1]-d[1]*t))
    return best


def ground(M, T):
    """the whole floor of the rectangle at z = 0: pavement, square, lawns, drive"""
    b = Batch(3); x0, y0, x1, y1 = kit.SITE['cut']; P, G = M['pave'], M['lawn']; L = T['lawns']; J = .012
    f = lambda q, m, c, z=0., v=.05: b.face([(x, y, z) for x, y in q], m, c, v)
    f([(-6.9, y0), (x1, y0), (x1, y1), (-6.9, y1)], P, '#4e4a48', -.012, 0)      # dark ground that shows in the joints
    s = SLAB; nx, ny = math.ceil((x1+6.9)/s), math.ceil((y1-y0)/s)
    for i in range(nx):
        for j in range(ny):
            a, c, d, e = -6.9+i*s, y0+j*s, min(-6.9+(i+1)*s, x1), min(y0+(j+1)*s, y1); m = ((a+d)/2, (c+e)/2)
            if any(inside(m, l) and gap(m, l) > s*.8 for l in L) or (m[0] < 6.0 and abs(m[1]-YC) < 8.6): continue
            edge = m[0] > 44.6 or m[1] > 42.2 or m[1] < -41.4; b.face([(a+J, c+J, 0), (d-J, c+J, 0), (d-J, e-J, 0), (a+J, e-J, 0)], P, b.rng.choice(WALK if edge else STONES), .055)
    # behind the wall: grass, cut into pieces so that shade can lie on it
    g = 4.4; nx, ny = math.ceil((-6.9-x0)/g), math.ceil((y1-y0)/g)
    for i in range(nx):
        for j in range(ny):
            a, c, d, e = x0+i*g, y0+j*g, min(x0+(i+1)*g, -6.9), min(y0+(j+1)*g, y1)
            if a > -74 and d < -23 and c > -21 and e < 20: continue             # under the house
            f([(a, c), (d, c), (d, e), (a, e)], G, b.rng.choice(('#58793a', '#5f803e', '#527236')), 0, .06)
    for y, z in (((y0, -40.3), 0), ((41.0, y1), 0)):                             # the pavements along the two side streets
        n = 34
        for i in range(n): a, d = x0+(-6.9-x0)*i/n, x0+(-6.9-x0)*(i+1)/n; f([(a, y[0]), (d, y[0]), (d, y[1]), (a, y[1])], P, b.rng.choice(WALK), .010, .05)
    lawns(b, M, L); drive(b, M); return b


def lawns(b, M, L):
    """four lawns with a granite edge; where people sit it is a low wall"""
    for k, l in enumerate(L):
        xs, ys = [p[0] for p in l], [p[1] for p in l]; g = 2.6
        for i in range(math.ceil((max(xs)-min(xs))/g)):
            for j in range(math.ceil((max(ys)-min(ys))/g)):
                a, c = min(xs)+i*g, min(ys)+j*g; q = cut_to([(a, c), (a+g, c), (a+g, c+g), (a, c+g)], l)
                for r in q: b.face([(x, y, .075) for x, y in r], M['lawn'], b.rng.choice(('#58793a', '#5f803e', '#527236', '#668645')), .06)
        n = len(l); area = sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(l, l[1:]+l[:1])); r = l if area > 0 else l[::-1]
        for i in range(n):                                                       # the edge, a stone band along the outline
            p, q = r[i], r[(i+1) % n]; d = math.dist(p, q); u = ((q[0]-p[0])/d, (q[1]-p[1])/d); m = max(1, round(d/1.9)); w = (u[1], -u[0])
            for j in range(m):
                e0, e1 = d*j/m, d*(j+1)/m-.02; c = [(p[0]+u[0]*e+w[0]*o, p[1]+u[1]*e+w[1]*o) for e, o in ((e0, 0), (e1, 0), (e1, .20), (e0, .20))]; z = .13; b.mesh([(*c[a], h) for h in (0, z) for a in (3, 2, 1, 0)], [(4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)], M['stone'], ('#a59c93', '#9a9189', '#aea59b')[(i+j) % 3], .04)


def cut_to(q, poly):
    """a square cut to an outline (Sutherland-Hodgman against the convex pieces of a fan); good enough for lawns"""
    if all(inside(p, poly) for p in q) and not any(inside(p, q) for p in poly): return [q]
    out = []
    for tri in ears(poly):
        r = list(q); s = 1 if (tri[1][0]-tri[0][0])*(tri[2][1]-tri[0][1])-(tri[1][1]-tri[0][1])*(tri[2][0]-tri[0][0]) > 0 else -1
        for i in range(3):
            a, c = tri[i], tri[(i+1) % 3]; side = lambda p: s*((c[0]-a[0])*(p[1]-a[1])-(c[1]-a[1])*(p[0]-a[0])); o = []
            for j, p in enumerate(r):
                n = r[(j+1) % len(r)]; dp, dn = side(p), side(n)
                if dp >= -1e-9: o.append(p)
                if dp*dn < -1e-12: t = dp/(dp-dn); o.append((p[0]+(n[0]-p[0])*t, p[1]+(n[1]-p[1])*t))
            r = o
            if len(r) < 3: break
        if len(r) > 2 and abs(sum(p[0]*n[1]-n[0]*p[1] for p, n in zip(r, r[1:]+r[:1]))) > .02: out.append(r)
    return out


_EARS = {}


def ears(poly):
    key = tuple(map(tuple, poly))
    if key not in _EARS:
        P = list(key); P = P if sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(P, P[1:]+P[:1])) > 0 else P[::-1]; out = []
        while len(P) > 3:
            for i in range(len(P)):
                a, b, c = P[i-1], P[i], P[(i+1) % len(P)]
                if (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]) > 0 and not any(inside(p, [a, b, c]) for p in P if p not in (a, b, c)): out.append((a, b, c)); P.pop(i); break
            else: break
        _EARS[key] = out+[tuple(P[:3])]
    return _EARS[key]


def strip(b, m, pts, w, col, z=.006, v=.06, step=0):
    """a band laid along a line"""
    n = len(pts); L, R = [], []
    for i, p in enumerate(pts):
        a, c = pts[max(i-1, 0)], pts[min(i+1, n-1)]; d = math.dist(a, c) or 1; k = 1
        if 0 < i < n-1: e, h = math.dist(a, p), math.dist(p, c); k = 1/max(.5, math.sqrt(max(.1, (1+((p[0]-a[0])*(c[0]-p[0])+(p[1]-a[1])*(c[1]-p[1]))/(e*h))/2)))
        u = (-(c[1]-a[1])/d*w/2*k, (c[0]-a[0])/d*w/2*k); L.append((p[0]+u[0], p[1]+u[1], z)); R.append((p[0]-u[0], p[1]-u[1], z))
    for i in range(n-1): b.face([R[i], R[i+1], L[i+1], L[i]], m, col, v)


def finer(pts, step):
    out = [pts[0]]
    for p, q in zip(pts, pts[1:]): n = max(1, round(math.dist(p, q)/step)); out += [(p[0]+(q[0]-p[0])*i/n, p[1]+(q[1]-p[1])*i/n) for i in range(1, n+1)]
    return out


def drive(b, M):
    """asphalt from the south gate under the porch and round the house, a walk of slabs with a brick edge beside it"""
    A = M['road']; main = [(-10.0, -42.4), (-11.0, -39.0), (-14.6, -31.5), (-15.0, -26.0), (-15.0, 27.0), (-17.5, 30.0), (-33.0, 30.3), (-79.0, 30.3), (-82.2, 27.5), (-81.9, -27.2)]
    strip(b, A, finer(main, 4.), 4.4, '#75716e', .020); strip(b, A, finer([(-81.9, -27.2), (-19, -26.6), (-15.0, -26.3)], 5.), 2.6, '#8d857c', .016)
    for x in (-33.6, -82.3): strip(b, A, finer([(x, 29.0), (x, 43.9)], 4.), 4.2, '#75716e', .018)
    for o in (-2.0, 2.0): strip(b, A, finer([(-15.0+o, -25.0), (-15.0+o, 26.5)], 5.), .10, '#cfccc4', .026, .03)
    for y0, y1 in ((-24.5, YC-5.2), (YC+5.2, 23.2)):
        n = round((y1-y0)/1.5)
        for i in range(n): a, c = y0+(y1-y0)*i/n, y0+(y1-y0)*(i+1)/n-.02; b.span(-18.35, -17.05, a, c, 0, .14, M['stone'], b.rng.choice(('#97908a', '#a19a92', '#8d867f')), .04, skip='bwns'); [b.span(x, x+.16, a, c, 0, .145, M['stone'], '#9c5a42', .08, skip='bns') for x in (-18.5, -17.05)]


def pattern(b, M, T):
    """rings and spokes round the kings; outside the great arc a net of squares with diagonals, 4.45 m, laid in dark granite"""
    P = M['pave']; L = T['lawns']; x1 = kit.SITE['cut'][2]; ok = lambda p: 5.5 < p[0] < x1-2.9 and -41.2 < p[1] < 42.0 and not any(inside(p, l) or gap(p, l) < .5 for l in L)
    def runs(pts, test):
        out, r = [], []
        for p in pts:
            if test(p): r.append(p)
            else: len(r) > 1 and out.append(r); r = []
        len(r) > 1 and out.append(r); return out
    def arc(r, a0, a1, cx=CX): n = max(8, round(abs(a1-a0)*r/1.2)); return [(cx+r*cos(a0+(a1-a0)*i/n), CY+r*sin(a0+(a1-a0)*i/n)) for i in range(n+1)]
    for r, z in ((8.8, .006), (11.6, .006), (14.5, .007)):
        for q in runs(arc(r, -1.75, 1.75), lambda p: ok(p) and p[0] > 6.4): strip(b, P, q, .22, DARK, z)
    for q in runs(arc(26., -1.15, 1.15, -3.9), ok): strip(b, P, q, .26, DARK, .008)
    for k in range(-5, 6): a = radians(18)*k; r0, r1 = (9.0, 14.4) if abs(k) != 1 else (10., 14.4); strip(b, P, [(CX+r*cos(a), CY+r*sin(a)) for r in (r0, r1)], .20 if k else .14, DARK if k else LIGHT, .009)
    g = 4.45; free = lambda p: ok(p) and math.hypot(p[0]+3.9, p[1]-CY) > 26.1 and p[0] > 9; X = [23.2+g*i for i in range(-4, 6)]; Y = [CY+g*k for k in range(-9, 10)]; z = .010
    line = lambda p, q: [(p[0]+(q[0]-p[0])*i/60, p[1]+(q[1]-p[1])*i/60) for i in range(61)]; LL = [line((x, Y[0]), (x, Y[-1])) for x in X]+[line((X[0], y), (X[-1], y)) for y in Y if abs(y-CY) > .1]
    for k in range(-18, 19):
        if k % 2 == 0: LL += [line((31.9-60, CY+g*k-60), (31.9+60, CY+g*k+60)), line((31.9-60, CY+g*k+60), (31.9+60, CY+g*k-60))]
    for i, q in enumerate(LL):
        fine = finer(q, .25) if len(q) else q
        for r in runs(fine, free): math.dist(r[0], r[-1]) > 3.2 and strip(b, P, finer([r[0], r[-1]], 9.), .20, DARK, z+.0008*(i % 3))
    n = int((x1-1.4-22.35)/.75)                                                  # the axis: light and dark stones in turn
    for i in range(n): a = 22.35+.75*i; b.face([(a, CY-.27, .014), (a+.73, CY-.27, .014), (a+.73, CY+.27, .014), (a, CY+.27, .014)], P, (LIGHT, '#5b5553', LIGHT, '#a08f80')[i % 4], .08)


# ---------------------------------------------------------------- platform, pedestal
def apron(b, M):
    """one low step of polished granite, curved towards the square"""
    ya, yb = YC-9.3, YC+8.7; R = b.rng; front = lambda y: 6.27+(2.85*(1-((y-YC)/7.0)**2) if abs(y-YC) < 7 else 0); n = 26; z = .13; Y = [ya+(yb-ya)*i/n for i in range(n+1)]
    for i in range(n):
        y0, y1 = Y[i], Y[i+1]; X = [-5.6+1.17*k for k in range(14)]
        for a, c in zip(X, X[1:]):
            q = [(min(a, front(y0)), y0, z), (min(c, front(y0)), y0, z), (min(c, front(y1)), y1, z), (min(a, front(y1)), y1, z)]
            if q[1][0]-q[0][0] > .02 or q[2][0]-q[3][0] > .02: b.face(q, M['pave'], R.choice(('#a39a90', '#aca298', '#9a9188', '#a89c90')), .05)
        e = .035; b.mesh([(front(y0)+e, y0, 0), (front(y1)+e, y1, 0), (front(y1)+e, y1, z), (front(y0)+e, y0, z), (front(y1)-.28, y1, z+.004), (front(y0)-.28, y0, z+.004), (front(y0)+e, y0, z+.004), (front(y1)+e, y1, z+.004)], [(0, 1, 2, 3), (6, 7, 4, 5)], M['stone'], ('#8c847c', '#989088')[i % 2], .06)
    for y in (ya, yb): b.span(-5.6, 6.27, y-.02, y+.02, 0, z, M['stone'], '#8c847c', .03, skip='b')


def bench(b, M, at, rot):
    """a seat of granite, two blocks and a slab"""
    x, y = at; c, s = cos(rot), sin(rot)
    for d in (-.72, .72): b.box((x+c*d, y+s*d, .18), (.34, .40, .36), M['stone'], '#8a837b', .04, rot, skip='bt')
    b.box((x, y, .405), (2.1, .50, .09), M['stone'], '#aaa197', .03, rot)


def back_wall(b, M, x, y0, y1):
    """the plain wall to the neighbour in the west"""
    n = 8; W = M['wall']
    for i in range(n): a, c = y0+(y1-y0)*i/n, y0+(y1-y0)*(i+1)/n; b.span(x-.11, x+.11, a+.2, c-.2, 0, 1.75, W, '#eadcc0', .02, skip='bns'); b.span(x-.17, x+.17, a+.2, c-.2, 1.75, 1.85, W, C['trim'], .02, skip='ns')
    for i in range(n+1): a = y0+(y1-y0)*i/n; b.box((x, a, 1.0), (.42, .42, 2.0), W, C['trim'], .02, skip='b'); b.box((x, a, 2.09), (.50, .50, .18), W, C['trim'], .02, skip='b', taper=(.2, .2))


def platform(b, M):
    S = M['stone']; g = ('#968d84', '#9d948a', '#8f867d')
    for i, (x, w) in enumerate(((5.19, 7.36), (4.88, 7.36), (4.57, 7.36), (4.26, 7.36))):      # four steps between the two blocks
        z0, z1 = .13+.155*i, .13+.155*(i+1); n = 8
        for k in range(n): b.span(x-.34, x, YC-w/2+w*k/n, YC-w/2+w*(k+1)/n, z0, z1-.035, S, g[(k+i) % 3], .05, skip='bnswt'); b.span((x-.36) if i < 3 else 3.0, x+.03, YC-w/2+w*k/n+.004, YC-w/2+w*(k+1)/n-.004, z1-.035, z1, S, '#a59c92', .05, skip='bwns')
        i < 3 and [b.span(4.26, x, YC+s*w/2-.02, YC+s*w/2+.02, z0, z1, S, '#8f867d', .03, skip='bw') for s in (-1, 1)]
    n = 9
    for i in range(n):
        for k in range(7): a, c = -4.5+7.5*k/7, YC-5.69+11.38*i/n; b.face([(a, c, .75), (a+7.5/7, c, .75), (a+7.5/7, c+11.38/n, .75), (a, c+11.38/n, .75)], M['pave'], g[(i+2*k) % 3], .05)
    for x0, x1, y0, y1 in ((-4.5, 3.0, YC-5.70, YC-5.68), (-4.5, 3.0, YC+5.68, YC+5.70), (-4.51, -4.5, YC-5.69, YC+5.69)): b.span(x0, x1, y0, y1, .13, .75, S, '#8f867d', .03, skip='bt')
    for s in (-1, 1):                                                            # the two stone pyramids
        y0, y1 = sorted((YC+s*3.70, YC+s*5.69)); x0, x1 = 2.35, 4.27; b.span(x0, x1, y0, y1, .13, .78, S, '#9b9289', .03, skip='bt'); a = ((x0+x1)/2, (y0+y1)/2, 1.74); q = [(x0, y0, .78), (x1, y0, .78), (x1, y1, .78), (x0, y1, .78)]
        for i in range(4):                                                       # in five courses
            p, r = q[i], q[(i+1) % 4]; L = lambda u, t: tuple(u[j]+(a[j]-u[j])*t for j in range(3))
            for k in range(5): b.face([L(p, k/5), L(r, k/5), L(r, (k+1)/5), L(p, (k+1)/5)] if k < 4 else [L(p, .8), L(r, .8), a], S, ('#aaa299', '#a29a91', '#b1a99f')[(k+i) % 3], .07)
        x, y = 6.35, YC+s*7.4; b.box((x, y, .26), (.90, .90, .52), S, '#a39a91', .02, skip='b'); b.box((x, y, .54), (.96, .96, .05), S, '#b0a79d', .02, skip='b')


X0, LEAN = .05, atan2(.18, 1.66)                                                # middle of the pedestal; how much its sides lean
face = lambda z: X0+1.16-.18*(z-1.36)/1.66                                      # x of the marble front at height z


def pedestal(b, M):
    """white marble on a dark plinth, every side leaning in a little; the bronze ground lies at 3.2 m"""
    m = M['marble']
    def body(z0, z1, hx0, hy0, hx1, hy1, mat, col, v=.03): b.mesh([(X0+s*hx, YC+t*hy, z) for z, hx, hy in ((z0, hx0, hy0), (z1, hx1, hy1)) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], mat, col, v, each=True)
    body(.75, 1.02, 1.32, 1.90, 1.30, 1.88, M['stone'], '#4b4644'); body(1.02, 1.36, 1.24, 1.78, 1.20, 1.74, m, '#cfcac0'); R = b.rng
    n = 4                                                                        # marble in courses, every block a little different
    for i in range(n):
        t0, t1 = i/n, (i+1)/n; z0, z1 = 1.36+1.66*t0, 1.36+1.66*t1; h = lambda t: (1.16-.18*t, 1.70-.20*t); (a0, c0), (a1, c1) = h(t0), h(t1)
        for p, q, r, s, k in (((1, -1), (1, 1), 1, 0, 3), ((-1, 1), (-1, -1), 1, 0, 3), ((1, 1), (-1, 1), 0, 1, 2), ((-1, -1), (1, -1), 0, 1, 2)):
            for j in range(k):
                u0, u1 = (j+(.18 if i % 2 and j else 0))/k, (j+1+(.18 if i % 2 and j < k-1 else 0))/k; mix = lambda e, f, u: e+(f-e)*u; P = lambda u, a, c, z: (X0+mix(p[0], q[0], u)*a, YC+mix(p[1], q[1], u)*c, z); b.face([P(u0, a0, c0, z0), P(u1, a0, c0, z0), P(u1, a1, c1, z1), P(u0, a1, c1, z1)], m, R.choice(('#dedad1', '#d6d2c9', '#e4e0d8', '#d2cec6')), .03)
    body(3.02, 3.10, 1.06, 1.60, 1.06, 1.60, m, '#e6e2d9'); body(3.10, 3.20, .98, 1.52, .96, 1.50, m, '#dedad1'); b.face([(X0-1.06, YC-1.6, 3.02), (X0-1.06, YC+1.6, 3.02), (X0+1.06, YC+1.6, 3.02), (X0+1.06, YC-1.6, 3.02)], m, '#cfcac0')
    def panel(pts, d, col):
        P = [(face(z)+d, YC+y, z) for y, z in pts]; k = len(P); b.face(P, m, col, .02); Q = [(face(z), y, z) for x, y, z in P]; [b.face([Q[i], Q[(i+1) % k], P[(i+1) % k], P[i]], m, '#bdb8ae', .03) for i in range(k)]
    panel([(-1.30, 1.42), (1.30, 1.42), (1.30, 2.60), (-1.30, 2.60)], .045, '#ebe7de')
    for y in (-.93, 0, .93): panel([(y-.36, 2.71), (y+.36, 2.71), (y+.43, 2.82), (y+.36, 2.93), (y-.36, 2.93), (y-.43, 2.82)], .03, '#f0ece4')


# ---------------------------------------------------------------- wall of the hall
def post(M, plain=False):
    """a white post with the lotus cap of the north"""
    b = Batch(5); c = C['trim']; p = '#f5e9d3'; W = M['wall']
    b.box((0, 0, .27), (.56, .56, .54), W, p, .01, skip='b'); [b.box((0, 0, (z0+z1)/2), (.40, .40, z1-z0), W, p, .01, skip='bt') for z0, z1 in ((.54, .80), (.80, 2.06), (2.06, 2.36))]
    b.box((0, 0, 2.62), (.46, .46, .62), W, c, .01, taper=(.60, .60)); b.box((0, 0, 3.01), (.70, .70, .16), W, c, .01, taper=(.60, .60))
    if not plain:
        for a in range(4):                                                       # a shield with a flower towards the square and the hall, a small leaf at every corner
            u = Batch(6); F = ((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0)); u.prism([(-.13, .0), (0, -.17), (.13, .0), (.13, .24), (-.13, .24)], .03, W, c, F, .02); u.prism([(-.055, .06), (0, -.02), (.055, .06), (.055, .17), (0, .21), (-.055, .17)], .05, W, p, F, .02); a % 2 or b.add(u, (sin(a*pi/2)*.255, -cos(a*pi/2)*.255, 2.42), a*pi/2)
            k = a*pi/2+pi/4; b.mesh([(cos(k)*.40-sin(k)*.07, sin(k)*.40+cos(k)*.07, 3.05), (cos(k)*.40+sin(k)*.07, sin(k)*.40-cos(k)*.07, 3.05), (cos(k)*.44, sin(k)*.44, 3.24), (cos(k)*.28, sin(k)*.28, 3.05)], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], W, c, .02)
    b.turn([(.20, 3.17), (.225, 3.23), (.16, 3.30), (.11, 3.38), (.135, 3.47), (.09, 3.57), (.008, 3.68)] if not plain else [(.20, 3.17), (.15, 3.32), (.13, 3.47), (.008, 3.68)], W, '#ded2c0', n=7 if not plain else 5, caps=False)
    return b


def rail(M, plain=False, L=BAY):
    """a panel of the wall between two posts: its top hangs like a rope, a small crest in the middle"""
    b = Batch(7); W = M['wall']; c = C['trim']; l = L-.40; n = 6 if not plain else 3; top = lambda t: 1.52+.34*(2*t-1)**2; X = lambda t: -l/2+l*t
    [b.box((x, 0, .29), (d, .36, .58), W, '#f5e9d3', .01, skip='bew') for x, d in ((-l/2+.2, .4), (0, l-.8), (l/2-.2, .4))]
    for lo, hi, d in (((-.03, .15, .15), (-.27, -.21, .08)) if not plain else ((-.10, .15, .13),)):       # two hanging beams
        P = [(X(i/n), s*d/2, top(i/n)+h) for i in range(n+1) for s, h in ((-1, lo), (1, lo), (1, hi), (-1, hi))]; b.mesh(P, [(4*i+k, 4*i+4+k, 4*i+4+(k+1) % 4, 4*i+(k+1) % 4) for i in range(n) for k in range(4)], W, c, .01)
    m = 12 if not plain else 7
    for i in range(m): t = (i+.5)/m; h = top(t)-.05; w = .055 if not plain else .075; b.box((X(t), 0, (.56+h)/2), (w, .045, h-.56), W, c, .02, skip='bt')
    if not plain:
        o = [(-.50, 0), (-.46, .07), (-.36, .09), (-.30, .05), (-.24, .15), (-.13, .15), (-.10, .10), (-.05, .23), (0, .27)]; o = o+[(-x, y) for x, y in o[-2::-1]]; b.prism([(x, 1.52+.34*(2*x/l)**2+.12+y) for x, y in o][::-1], .06, W, c, ((0, .03, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0)), .02, back=True)
    return b


def gate(M):
    """one leaf of a white iron gate, 1.65 m, hinge at 0"""
    b = Batch(8); W = M['wall']; c = '#eeeae0'; w = 1.60
    for x in (.03, w-.03): b.box((x, 0, 1.02), (.07, .05, 1.96), W, c, .01, skip='b')
    for z in (.12, .72, 1.52): b.box((w/2, 0, z), (w, .045, .07), W, c, .01, skip='ew')
    for i in range(9): x = .16+(w-.32)*i/8; h = 1.72+.24*(1-(2*x/w-1)**2); b.box((x, 0, h/2+.05), (.03, .03, h), W, c, .02, skip='b')
    return b


class Copies:
    """the first use shows the mesh itself, the others are linked copies"""
    def __init__(self, batch, name): self.o, self.n = batch.emit(name), 0
    def put(self, loc, rot=0., scale=1.):
        s = scale if isinstance(scale, tuple) else (scale,)*3
        if self.n: o = kit.copy(self.o, loc, rot, s)
        else: o = self.o; o.location, o.rotation_euler.z, o.scale = loc, rot, s
        self.n += 1; return o


def walls(M):
    """round the hall; the two gates to the square stand open, those to the streets are closed. -> pieces for the colliders"""
    A, B, a, b, g = (Copies(x, n) for x, n in ((post(M), 'Wall post'), (rail(M), 'Wall panel'), (post(M, True), 'Side wall post'), (rail(M, True), 'Side wall panel'), (gate(M), 'Gate leaf'))); col = []; t = -.0199
    def line(P, Q, po, ra, ends=(1, 1)):
        d = math.dist(P, Q); n = max(1, round(d/BAY)); u = ((Q[0]-P[0])/d, (Q[1]-P[1])/d); r = atan2(u[1], u[0]); at = lambda k: (P[0]+u[0]*k, P[1]+u[1]*k, 0)
        for i in range(n+1):
            if (i or ends[0]) and (i < n or ends[1]): po.put(at(d*i/n), r)
        for i in range(n): ra.put(at(d*(i+.5)/n), r, ((d/n-.40)/(BAY-.40), 1, 1))
        col.append((P, Q))
    E = lambda y: (EAST(y), y); k = BAY
    line(E(YC-7.5*k), E(YC+7.5*k), A, B); [line(E(YC+s*8.5*k), E(YC+s*10.5*k), A, B) for s in (-1, 1)]; line(E(YC-10.5*k), E(-39.0), a, b, (0, 1)); line(E(YC+10.5*k), E(41.2), a, b, (0, 1))
    for s in (-1, 1):                                                            # the open gates
        for y, r in ((YC+s*8*k-(k/2-.24), pi-.25), (YC+s*8*k+(k/2-.24), pi+.25)): g.put((EAST(y)-.05, y, .02), r, .94)
    S, N = (lambda x: (x, SOUTH(x))), (lambda x: (x, NORTH(x)))
    line(S(-12.2), S(-90.6), a, b); [g.put((x, SOUTH(x), .02), r, 1.0) for x, r in ((-12.0, 0.), (-7.7, pi))]; line(S(-7.5), S(-6.9), a, b, (1, 0)) if False else a.put((-7.5, SOUTH(-7.5), 0)); col.append((S(-12.2), S(-5.1)))
    line(N(-6.7), N(-31.4), a, b, (0, 1)); line(N(-35.8), N(-80.1), a, b); line(N(-84.5), N(-90.6), a, b); col += [(N(-31.4), N(-35.8)), (N(-80.1), N(-84.5))]
    for x in (-33.6, -82.3): g.put((x-2.0, NORTH(x), .02), 0., (1.22, 1, 1)); g.put((x+2.0, NORTH(x), .02), pi, (1.22, 1, 1))
    return col
