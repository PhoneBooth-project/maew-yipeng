"""What grows and stands on the square and round the hall: frangipani, flame trees, clipped bushes, hedges, planters with tall grass, bent steel lamps,
the old chedi in the garden of the hall. Kinds and places from photographs of 2014 and 2022 (REFERENCES.md); single branches and leaves are made up."""
import math, random
from math import cos, pi, sin, tau
import kit
from forms import Batch

YC = -.6


def leafmats():
    return dict(bark=kit.mat('M_tree_bark', '#7a6a58', rough=.9, detail='wood'), leaf=kit.mat('LEAF_spray', '#4f7c35', rough=.62), solid=kit.mat('LEAF_shade', '#4a7534', rough=.8), stone=kit.mat('M_granite_stone', '#9a918a', rough=.42, detail='metal'),
                iron=kit.mat('M_square_iron', '#2b2a2c', rough=.5, metal=.5, detail='metal'), milk=kit.mat('GLOW_square_lamp', '#ffe2ad', glow=6.))


def add(a, b, k=1.): return (a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k)


def spray(b, M, p, a, pitch, L, W, col, droop=.25, kind=0):
    """one bough of leaves: a pointed, folded shape of four triangles"""
    c, s = cos(a), sin(a); u = lambda f, l, z: (p[0]+c*f-s*l, p[1]+s*f+c*l, p[2]+z); r = sin(pitch)*L; f = cos(pitch)*L
    if kind == 2:                                                                # a feathered leaf: three slim blades from one stalk
        V = []
        for g, k in ((0, 1.), (-.50, .82), (.50, .82)): a1, b1 = cos(g), sin(g); V += [u(-W*.36*b1, W*.36*a1, 0), u(W*.36*b1, -W*.36*a1, 0), u(f*k*a1, f*k*b1, r*k-droop*L*k)]
        b.mesh(V, [(0, 1, 2), (3, 4, 5), (6, 7, 8)], M['leaf'], col, .12, each=True)
    elif kind: v = [u(0, 0, 0), u(f*.45, W, r*.45-.02), u(f, 0, r-droop*L*.4), u(f*.45, -W, r*.45-.02), u(f*.48, 0, r*.5+.05*L)]; b.mesh(v, [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0)], M['leaf'], col, .16)
    else: v = [u(0, 0, 0), u(f*.55, W, r*.55), u(f, 0, r-droop*L), u(f*.55, -W, r*.55)]; b.mesh(v, [(0, 2, 1), (0, 3, 2)], M['leaf'], col, .16)


def frangipani(M, seed=3):
    """many grey stems, forked again and again, a wheel of long leaves on every tip, white flowers"""
    R = random.Random(seed); b = Batch(seed); greens = ('#3a5b2d', '#426530', '#4b6d34', '#355429', '#527338')
    def grow(p, a, tilt, L, r, n):
        q = add(p, (cos(a)*sin(tilt), sin(a)*sin(tilt), cos(tilt)), L); b.rod(p, q, r, M['bark'], ('#9a8c7c', '#8b7d6d')[n % 2], (3, 4, 5, 6)[n], tip=r*.72, caps=False)
        if n == 0:
            k = 7; o = R.random()*tau
            for i in range(k): spray(b, M, q, o+tau*i/k, R.uniform(-.05, .45), R.uniform(.44, .62), .105, R.choice(greens), .22)
            for i in range(2): spray(b, M, add(q, (0, 0, .04)), o+pi*i+.5, 1.0, .30, .09, greens[4], .0)
            if R.random() < .60:
                for i in range(2): e = add(q, (cos(o+i*2.1)*.12, sin(o+i*2.1)*.12, .16+.05*i)); b.mesh([add(e, (.09*cos(o+j*tau/5), .09*sin(o+j*tau/5), .03)) for j in range(5)], [(0, 1, 2, 3, 4)], M['leaf'], ('#f7f1dc', '#fdf8ea')[i], .03)
            return
        for i in range(2 if n < 3 else 3): grow(q, a+(i-.5)*R.uniform(1.6, 2.6)+R.uniform(-.4, .4), min(1.15, tilt*.75+R.uniform(.22, .50)), L*R.uniform(.72, .95), r*.72, n-1)
    for i in range(3): grow((cos(i*2.1)*.12, sin(i*2.1)*.12, 0), i*2.1+R.uniform(-.3, .3), R.uniform(.12, .30), R.uniform(1.0, 1.25), .105, 3)
    return b


def flame_tree(M, seed=8, bloom=.16, tones=('#3c5b29', '#44642d', '#4b6c30', '#385527', '#547335'), flowers=('#d8432a', '#e0572c', '#c93422'), H=8.6, W=5.4):
    """a street tree with a flat wide crown: strong low forks, feathery boughs in layers, some of them in flower"""
    R = random.Random(seed); b = Batch(seed); top = []
    b.rod((0, 0, 0), (.05, .03, .35), .34, M['bark'], '#6d5d4d', 8, tip=.25, caps=False); b.rod((.05, .03, .35), (.14, .10, 2.3), .25, M['bark'], '#73624f', 7, tip=.21, caps=False)
    for i in range(5):
        a = tau*i/5+R.uniform(-.3, .3); p = (.14, .10, R.uniform(1.9, 2.3)); q = (p[0]+cos(a)*W*.26, p[1]+sin(a)*W*.26, H*R.uniform(.50, .58)); b.rod(p, q, .15, M['bark'], '#73624f', 5, tip=.10, caps=False)
        for j in range(3):
            c = a+(j-1)*R.uniform(.6, .9); m = (q[0]+cos(c)*W*.30, q[1]+sin(c)*W*.30, H*R.uniform(.70, .82)); b.rod(q, m, .095, M['bark'], '#6a5946', 4, tip=.05, caps=False)
            for k in range(2): d = c+(k-.5)*R.uniform(.7, 1.1); e = (m[0]+cos(d)*W*R.uniform(.20, .36), m[1]+sin(d)*W*R.uniform(.20, .36), H*R.uniform(.80, .97)); b.rod(m, e, .045, M['bark'], '#6a5946', 3, tip=.015, caps=False); top += [(m, e)] if k else [(q, m), (m, e)]
    for p, q in top:                                                             # each twig carries its leaves left and right in turn, like a feather, the last one points ahead
        d = (q[0]-p[0], q[1]-p[1], q[2]-p[2]); h = math.atan2(d[1], d[0]); t = max(0, min(1, (q[2]-H*.62)/(H*.36))); fl = R.random() < bloom*(.5+t); n = 8
        for i in range(n):
            u = .34+.78*i/(n-1); at = add(p, d, u); a = h+(0 if i == n-1 else (1 if i % 2 else -1)*(1.28-.55*u)+R.uniform(-.18, .18)); red = fl and i > 4; L = (1.22-.30*u)*R.uniform(.85, 1.15)*(.55 if red else 1)
            spray(b, M, (at[0], at[1], at[2]+R.uniform(-.03, .10)), a, R.uniform(-.06, .28), L, .30*(.8 if red else 1), R.choice(flowers) if red else tones[min(4, int(t*2.4+R.random()*2.2))], .24, 2)
    return b


def bush(M, seed=2):
    """a clipped ball on a stem, as along the wall of the hall"""
    R = random.Random(seed); b = Batch(seed); b.rod((0, 0, 0), (.03, .01, .8), .045, M['solid'], '#6d5d4d', 4, caps=False); n = 8; S = [(.10, .62), (.44, .74), (.58, 1.02), (.55, 1.32), (.38, 1.62), (.16, 1.83), (.02, 1.92)]
    P = [(r*(1+R.uniform(-.10, .10))*cos(tau*i/n+.2*j), r*(1+R.uniform(-.10, .10))*sin(tau*i/n+.2*j), z+R.uniform(-.04, .04)) for j, (r, z) in enumerate(S) for i in range(n)]
    b.mesh(P, [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(len(S)-1) for i in range(n)]+[tuple(range(n))[::-1]], M['solid'], '#42632d', .12, True, True); return b


def hedge(b, M, pts, w=.8, h=.75, col='#3f5f2b'):
    """a clipped hedge along a line, a little uneven"""
    R = b.rng
    for p, q in zip(pts, pts[1:]):
        L = math.dist(p, q); n = max(1, round(L/1.1)); u = ((q[0]-p[0])/L, (q[1]-p[1])/L); v = (-u[1], u[0]); V = []
        for i in range(n+1):
            c = (p[0]+u[0]*L*i/n, p[1]+u[1]*L*i/n); k = .86 if i in (0, n) else 1; j = lambda: R.uniform(-.05, .05)
            V += [(c[0]+v[0]*(s*w/2*k+j()), c[1]+v[1]*(s*w/2*k+j()), z*(1+j())) for s, z in ((1, 0), (1.06, h*.55), (.80, h), (-.80, h), (-1.06, h*.55), (-1, 0))]
        b.mesh(V, [(6*i+k, 6*i+6+k, 6*i+7+k, 6*i+1+k) for i in range(n) for k in range(5)]+[(0, 1, 2, 3, 4, 5), tuple(6*n+k for k in range(5, -1, -1))], M['solid'], col, .13, False, True)


def planter(M, seed=5):
    """a granite cube with tall grass"""
    R = random.Random(seed); b = Batch(seed); S = M['stone']
    b.box((0, 0, .36), (.86, .86, .72), S, '#8e8780', .02, skip='bt'); b.box((0, 0, .735), (.92, .92, .05), S, '#9d968e', .02, skip='b'); b.box((0, 0, .765), (.74, .74, .012), S, '#4b3c30', .02, skip='bnswe')
    for i in range(17):
        a = R.random()*tau; r = R.uniform(.02, .26); p = (r*cos(a), r*sin(a), .74); h = R.uniform(.85, 1.45); k = R.uniform(.10, .42); w = .035; c, s = cos(a), sin(a); m = (p[0]+c*k*.35, p[1]+s*k*.35, p[2]+h*.62); t = (p[0]+c*k, p[1]+s*k, p[2]+h); b.mesh([(p[0]-s*w, p[1]+c*w, p[2]), (p[0]+s*w, p[1]-c*w, p[2]), (m[0]+s*w*.8, m[1]-c*w*.8, m[2]), t, (m[0]-s*w*.8, m[1]+c*w*.8, m[2])], [(0, 1, 2, 4), (4, 2, 3)], M['leaf'], R.choice(('#506a30', '#597335', '#46612d', '#61763c')), .12)
    return b


def lamp(M):
    """the bent steel lamp of the square: 5.3 m, a knee at 4.6 m, a small round light inside the bend"""
    b = Batch(9); I = M['iron']; c = '#2e2d30'
    b.box((0, 0, .03), (.34, .34, .06), I, c, skip='b'); P = [(0, 0, 0), (0, 0, 3.75), (.50, 0, 4.62), (.02, 0, 5.32)]
    for p, q in zip(P, P[1:]):
        dx, dz = q[0]-p[0], q[2]-p[2]; L = math.hypot(dx, dz); n = (dz/L*.075, -dx/L*.075); b.mesh([(r[0]+s*n[0], t*.055, r[2]+s*n[1]) for r in (p, q) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], I, c, .05)
    b.rod((.03, 0, 5.25), (.03, 0, 4.88), .012, I, c, 4, caps=False); b.turn([(.03, .10), (.10, .05), (.13, 0)], I, c, (.03, 0, 4.80), 8, smooth=True); b.turn([(.12, 0), (.11, -.09), (.06, -.15), (.01, -.17)], M['milk'], '#ffe6b8', (.03, 0, 4.80), 8, caps=False); return b


def chedi(b, S, at):
    """the old brick chedi in the garden: two square steps, an eight-sided body with niches, a plastered bell, rings. 12.8 m, eight sides (photograph of 2022)"""
    x, y = at; br = ('#8b5a41', '#7b4c38', '#96664a', '#6d4838'); m = S['stone']; R = b.rng; o = pi/8
    for w, z0, z1 in ((9.6, 0, .32), (8.6, .32, .85)): b.span(x-w/2, x+w/2, y-w/2, y+w/2, z0, z1, m, '#6f5b4b', .05, skip='b')
    def tier(r0, z0, r1, z1, col, v=.10):                                        # laid in courses, every side of every course fired a little differently, moss and old lime here and there
        n = max(1, round((z1-z0)/.20)); f = lambda t: (r0+(r1-r0)*t, z0+(z1-z0)*t); K = 2
        for i in range(n):
            (a, c), (d, e) = f(i/n), f((i+1)/n); g = R.uniform(-.014, .010)
            for s in range(8):
                p, q = tau*s/8+o, tau*(s+1)/8+o; at = lambda r, u, h: (x+r*(cos(p)*(1-u)+cos(q)*u), y+r*(sin(p)*(1-u)+sin(q)*u), h)
                for k in range(K): u0, u1 = k/K, (k+1)/K; b.face([at(a+g, u0, c), at(a+g, u1, c), at(d+g, u1, e), at(d+g, u0, e)], m, col if R.random() < .80 else R.choice(('#a28c6e', '#66603f', '#8d6146', '#a87a58')), .13)
    z = .85
    for i, (r, h) in enumerate(((4.05, .30), (3.90, .30), (3.72, .34), (3.45, .42), (3.40, .52), (3.45, .20), (3.62, .22), (3.50, .22), (3.28, .24), (3.05, .24), (2.86, .22))):
        tier(r, z, r*.992, z+h, br[i % 4]); q = r*.992; b.mesh([(x+q*cos(tau*k/8+o), y+q*sin(tau*k/8+o), z+h) for k in range(8)], [tuple(range(8))], m, '#7a6552', .06); z += h
    zb = z; tier(2.62, z, 2.55, z+1.9, '#a5835f', .06)
    for k in range(8):                                                           # a niche on every side, its plaster half gone
        a = tau*k/8+o+pi/8; c, s = cos(a), sin(a); d = 2.55*cos(pi/8); u = lambda l, h, e: (x+c*(d+e)-s*l, y+s*(d+e)+c*l, zb+h)
        b.mesh([u(-.34, .30, .03), u(.34, .30, .03), u(.34, 1.05, .03), u(0, 1.45, .03), u(-.34, 1.05, .03)], [(0, 1, 2, 3, 4)], m, '#5b4436', .10)
        for l in (-1, 1): p = [u(l*.40, .12, .02), u(l*.56, .12, .02), u(l*.56, 1.2, .02), u(l*.40, 1.2, .02)]; b.mesh(p+[(q[0]+c*.12, q[1]+s*.12, q[2]) for q in p], [(4, 5, 6, 7), (0, 4, 7, 3), (5, 1, 2, 6), (7, 6, 2, 3)], m, ('#b39a78', '#8f6b4f')[(k+l) % 2], .08)
        p = [u(-.62, 1.18, .02), u(.62, 1.18, .02), u(0, 1.78, .02)]; b.mesh(p+[(q[0]+c*.10, q[1]+s*.10, q[2]) for q in p], [(3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], m, '#a08661', .08)
    z += 1.9
    for i, (r, h) in enumerate(((2.85, .16), (2.95, .14), (2.72, .20), (2.45, .22), (2.20, .22), (1.98, .22), (1.78, .22))):
        tier(r, z, r*.99, z+h, br[(i+1) % 4]); q = r*.99; b.mesh([(x+q*cos(tau*k/8+o), y+q*sin(tau*k/8+o), z+h) for k in range(8)], [tuple(range(8))], m, '#6f5d4d', .06); z += h
    b.turn([(1.30, 0), (1.36, .12), (1.18, .20), (1.16, .5), (1.12, 1.0), (1.0, 1.45), (.72, 1.78), (.42, 1.90), (.36, 2.0), (.52, 2.06), (.50, 2.14), (.33, 2.2)], m, '#8d8577', (x, y, z), 14, vary=.04, caps=False); z += 2.2
    n = 8; b.turn([q for i in range(n) for q in ((.40-.036*i, .2*i), (.385-.036*i, .13+.2*i), (.33-.034*i, .15+.2*i))]+[(.05, 1.75), (.01, 2.1)], m, '#97907f', (x, y, z), 9, vary=.03, caps=False); return z+2.1
