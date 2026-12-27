"""fix.py: fixtures that many cells share: walls with openings, rooms, roller shutters, windows, grilles, air-conditioners, lamps, goods, plants, furniture.
Every function takes the Cell first. Sizes in metres as built in Chiang Mai: shutter slats 7.5 cm, sliding windows 1.0 x 1.2 m, condensers 80 x 55 x 28 cm."""
import math
import numpy as np
from bits import W, H, EDGE, BAND, PROUD, PLASTER, lin, mix

WARM, WHITE, COOL, TV = '#ffc27a', '#ffe9c8', '#dcebff', '#6fa4ff'
STEEL, DARK, ALU, TEAK, TEAK_OLD, TEAK_DARK = '#c3c6c6', '#2b2e30', '#d9dad6', '#7a4a2b', '#7d6550', '#4a2e1c'
CLOTHS = ['#c9493c', '#e3a33a', '#3d7f8a', '#e8dfcf', '#5a7a4a', '#a35b86', '#33476b', '#d9784a', '#8fb3bd', '#efe9dc', '#6a4a37', '#c7ced2']
GOODS = ['#d8432f', '#f0b52e', '#2f7fb8', '#3f9a55', '#f3efe4', '#e2702c', '#7a3f8f', '#e9d9a0', '#9ed0dc', '#c22f55', '#6b8f3a', '#f6d23f', '#a5683a', '#dfe6ea']


# ---------------------------------------------------------------- the wall
def wall(c, holes=(), m='plaster', col=PLASTER, y=0., thick=.14, z0=0., z1=BAND, x0=EDGE, x1=W-EDGE, reveal=None):
    """the wall between the pilasters with rectangular holes (x0, x1, z0, z1); the sides of a hole are `thick` deep"""
    xs = sorted({x0, x1, *[min(max(v, x0), x1) for h in holes for v in h[:2]]}); zs = sorted({z0, z1, *[min(max(v, z0), z1) for h in holes for v in h[2:4]]})
    inside = lambda x, z: any(h[0] < x < h[1] and h[2] < z < h[3] for h in holes)
    for a, b in zip(zs, zs[1:]):
        run = None
        for p, q in list(zip(xs, xs[1:]))+[(None, None)]:
            solid = p is not None and not inside((p+q)/2, (a+b)/2)
            if solid and run is None: run = p
            if not solid and run is not None: c.face(m, col, [(run, y, a), (last, y, a), (last, y, b), (run, y, b)], vary=0); run = None
            last = q
    for h in holes:
        a, b, p, q = max(h[0], x0), min(h[1], x1), max(h[2], z0), min(h[3], z1); t = y+(h[4] if len(h) > 4 else thick); r = reveal or col; mm = m if not reveal else 'matte'
        c.face(mm, r, [(a, y, p), (a, y, q), (a, t, q), (a, t, p)], vary=0); c.face(mm, r, [(b, y, p), (b, t, p), (b, t, q), (b, y, q)], vary=0); c.face(mm, r, [(a, y, q), (b, y, q), (b, t, q), (a, t, q)], vary=0); c.face(mm, r, [(a, y, p), (a, t, p), (b, t, p), (b, y, p)], vary=0)


def frame(c, m='plaster', col=PLASTER, band=True, post=None, bandcol=None, plinth=None):
    """what all cells share so that they join: 10 cm pilasters left and right, the floor band above, on the ground floor the step of 10 cm. Goes on half a metre outside of the picture."""
    p, pc = post or (m, col); bc = bandcol or col; O = .5
    for a, b in ((-EDGE, EDGE), (W-EDGE, W+EDGE)): c.box(p, pc, a, b, -PROUD, .2, -.4, H+.4, b=0, vary=0, rnd=.3, exact=True)
    if band: c.box(m if not bandcol else 'woodh' if post and post[0] == 'wood' else m, bc, -O, W+O, -PROUD-.006, .2, BAND, H, b=0, vary=0, rnd=.4, exact=True)
    c.face('plaster', PLASTER, [(-O, 0, -.4), (-EDGE, 0, -.4), (-EDGE, 0, H+.4), (-O, 0, H+.4)], vary=0); c.face('plaster', PLASTER, [(W+EDGE, 0, -.4), (W+O, 0, -.4), (W+O, 0, H+.4), (W+EDGE, 0, H+.4)], vary=0)
    c.face('plaster', PLASTER, [(-O, 0, H), (W+O, 0, H), (W+O, 0, H+3), (-O, 0, H+3)], vary=0)
    if c.floor == 'ground':
        c.box('concrete', plinth or '#a7a196', -O, W+O, -.10, .16, 0, .10, b=.006, vary=0, rnd=.5, exact=True); c.face('concrete', '#8d877d', [(-O, -6, 0), (W+O, -6, 0), (W+O, 0, 0), (-O, 0, 0)], vary=0)
    else: c.face('plaster', PLASTER, [(-O, 0, -3), (W+O, 0, -3), (W+O, 0, 0), (-O, 0, 0)], vary=0)


def room(c, x0, x1, z0, z1, y0=.14, deep=1.36, walls='#e6e1d5', back=None, floor='#b8ab99', ceil='#efece4', m='matte', backm=None, floorm='matte', open_back=False):
    y1 = y0+deep
    c.face(floorm, floor, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], vary=0); c.face('matte', ceil, [(x0, y0, z1), (x0, y1, z1), (x1, y1, z1), (x1, y0, z1)], vary=0)
    c.face(m, walls, [(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], vary=0); c.face(m, walls, [(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], vary=0); open_back or c.face(backm or m, back or walls, [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], vary=0)


def lit(c, x0, x1, z1, y0=.14, deep=1.3, power=26., col=WARM, day=9., low=.06):
    """the lamp under the ceiling of a room"""
    c.lamp((x0+x1)/2, y0+deep*.5, z1-low, max(.3, (x1-x0)*.7), max(.2, deep*.6), power, col, 'down', day)


# ---------------------------------------------------------------- shutters, doors, windows
def shutter(c, x0, x1, z0, z1, y=.08, col='#b4b7b6', slat=.075, bar=None, m='paint', vents=0):
    n = max(2, int((z1-z0)/slat)); u = np.linspace(0, 1, 7)[:-1]; z = (np.arange(n)[:, None]+u).ravel()*slat; z = np.r_[z, n*slat]; z = z1-z[::-1]; z = np.clip(z, z0, z1); f = ((z1-z)/slat) % 1; d = y-.013*np.sin(np.pi*np.clip(f*1.12, 0, 1))
    c.grid(m, col, np.stack([np.stack([np.full_like(z, x), d, z], -1) for x in np.linspace(x0, x1, 3)], 1), smooth=False, vary=0)
    for a, b in ((x0-.045, x0+.012), (x1-.012, x1+.045)): c.box('steel', '#9b9e9d', a, b, y-.035, y+.03, z0, z1, b=.004)
    c.box(m, bar or mix(col, '#4a4a48', .35), x0, x1, y-.028, y+.02, z0, z0+.075, b=.006)
    for x in (x0+.22, x1-.22): c.box('steel', '#8f908e', x-.05, x+.05, y-.04, y-.02, z0+.02, z0+.05, b=.004)
    for v in range(vents):
        for x in np.arange(x0+.12, x1-.1, .11): c.box('matte', '#26282a', x, x+.06, y-.016, y-.005, z1-.45-v*slat*1.0, z1-.432-v*slat, b=0)


def hood(c, x0, x1, z0, z1, col, y=-.05, m='paint'): c.box(m, col, x0, x1, y, .13, z0, z1, b=.008); c.box(m, mix(col, '#3a3a38', .3), x0, x1, y-.006, y+.02, z0, z0+.02, b=.003)


def slider(c, x0, x1, z0, z1, y=.12, col=ALU, n=2, top=0., glass='glass', bar=.035, handle=True, m='paint'):
    """aluminium sliding window: outer frame, n leaves in two tracks, a fixed light above if top > 0"""
    e = bar*1.05
    for a, b, p, q in ((x0, x0+e, z0, z1), (x1-e, x1, z0, z1), (x0, x1, z0, z0+e), (x0, x1, z1-e, z1)): c.box(m, col, a, b, y-.055, y+.03, p, q, b=.003, vary=.01)
    zt = z1-top if top else z1
    if top: c.box(m, col, x0, x1, y-.05, y+.03, zt-bar*.6, zt+bar*.6, b=.003, vary=.01); c.face(glass, '#ffffff', [(x0+e, y, zt), (x1-e, y, zt), (x1-e, y, z1-e), (x0+e, y, z1-e)], vary=.0)
    w = (x1-x0-2*e)/n
    for i in range(n):
        a, b = x0+e+w*i-(bar*.45 if i else 0), x0+e+w*(i+1)+(bar*.45 if i < n-1 else 0); t = y-.028 if i % 2 else y; p, q = z0+e, zt-(bar*.6 if top else e)
        for u, v, r, s in ((a, a+bar, p, q), (b-bar, b, p, q), (a, b, p, p+bar*1.2), (a, b, q-bar, q)): c.box(m, col, u, v, t-.013, t+.013, r, s, b=.002, vary=.015)
        c.face(glass, '#ffffff', [(a+bar, t, p+bar), (b-bar, t, p+bar), (b-bar, t, q-bar), (a+bar, t, q-bar)], vary=0)
        if handle: h = a+bar*.5 if i else b-bar*.5; c.box('matte', '#3a3d40', h-.008, h+.008, t-.024, t-.012, (p+q)/2-.05, (p+q)/2+.05, b=.002)


def casement(c, x0, x1, z0, z1, y=.10, col='#8a6a4a', panes=(1, 3), m='paint', glass='glass', bar=.055, leaves=2):
    """wooden window or french door with glazing bars; panes = (across, up) per leaf"""
    for a, b, p, q in ((x0, x0+.05, z0, z1), (x1-.05, x1, z0, z1), (x0, x1, z1-.05, z1), (x0, x1, z0, z0+.04)): c.box(m, mix(col, '#000000', .12), a, b, y-.03, y+.05, p, q, b=.005)
    w = (x1-x0-.1)/leaves
    for i in range(leaves):
        a, b = x0+.05+w*i, x0+.05+w*(i+1); p, q = z0+.04, z1-.05
        for u, v, r, s in ((a, a+bar, p, q), (b-bar, b, p, q), (a, b, p, p+bar*1.4), (a, b, q-bar, q)): c.box(m, col, u, v, y-.018, y+.018, r, s, b=.005)
        for k in range(1, panes[0]): x = a+bar+(b-a-2*bar)*k/panes[0]; c.box(m, col, x-.011, x+.011, y-.014, y+.012, p, q, b=.003)
        for k in range(1, panes[1]): z = p+bar+(q-p-2*bar)*k/panes[1]; c.box(m, col, a, b, y-.014, y+.012, z-.011, z+.011, b=.003)
        c.face(glass, '#ffffff', [(a+bar, y, p+bar), (b-bar, y, p+bar), (b-bar, y, q-bar), (a+bar, y, q-bar)], vary=0)


def sill(c, x0, x1, z, m='plaster', col=PLASTER, out=.06, t=.05, dirt=.45): c.box(m, col, x0-.05, x1+.05, -out, .10, z-t, z, b=.008, vary=.0); dirt and sill_drips(c, x0, x1, z-t, dirt*min(1.4, c.dirt+.3))


def hoodmould(c, x0, x1, z, m='plaster', col=PLASTER, out=.22, t=.06): c.box(m, col, x0-.08, x1+.08, -out, .05, z, z+t, b=.006, vary=0)


def drape(c, x0, x1, z0, z1, y, col, folds=7, d=.03, m='cloth', gather=None, **k):
    """hanging cloth with folds; gather = (x, z) where it is tied back"""
    nx, nz = folds*8+1, 10; u, v = np.linspace(0, 1, nx), np.linspace(0, 1, nz); P = np.zeros((nz, nx, 3)); ph = c.r.random()*6
    for j, t in enumerate(v):
        z = z1+(z0-z1)*t; x = x0+(x1-x0)*u
        if gather: g = math.exp(-((z-gather[1])/.38)**2)*.72 if z > gather[1] else .72*math.exp(-((z-gather[1])/.8)**2); x = x+(gather[0]-x)*g
        P[j, :, 0] = x; P[j, :, 1] = y+d*(np.sin(u*folds*2*math.pi+ph+.5*math.sin(t*3))*(.55+.45*t)+.35*np.sin(u*folds*4.7+ph*2)); P[j, :, 2] = z
    c.grid(m, col, P, **k)


def blind(c, x0, x1, z0, z1, y, col='#e8e4da', step=.05, tilt=.5, m='frost'):
    for z in np.arange(z0+step/2, z1, step): c.face(m, col, [(x0, y-.02, z-step*.42), (x1, y-.02, z-step*.42), (x1, y+.01, z+step*.46), (x0, y+.01, z+step*.46)], vary=.03)
    c.box('paint', '#d9d6cd', x0, x1, y-.03, y+.02, z1-.03, z1, b=.002)


def bars(c, x0, x1, z0, z1, y=-.02, col='#3a3f42', step=.12, r=.007, style='plain', m='paint'):
    """the burglar bars of a Thai window"""
    for z in (z0+.02, z1-.02): c.box(m, col, x0, x1, y-.012, y+.012, z-.012, z+.012, b=.002)
    n = max(1, round((x1-x0)/step)); xs = np.linspace(x0, x1, n+1)
    if style == 'diamond':
        k = max(1, round((z1-z0)/(2*(x1-x0)/n))); dz = (z1-z0)/k
        for i in range(n):
            a, b = xs[i], xs[i+1]; mx = (a+b)/2
            for j in range(k):
                z = z0+dz*j; q = [(mx, z), (b, z+dz/2), (mx, z+dz), (a, z+dz/2)]
                for (px, pz), (ox, oz) in zip(q, q[1:]+q[:1]): c.rod(m, col, (px, y, pz), (ox, y, oz), r*.8, n=6, cap=False)
        xs = xs[[0, -1]]
    for x in xs: c.rod(m, col, (x, y, z0), (x, y, z1), r, n=6, cap=False)
    if style == 'scroll':
        for i in range(n):
            mx = (xs[i]+xs[i+1])/2; h = (xs[i+1]-xs[i])/2*.92
            for zc in (z0+(z1-z0)*.5,):
                t = np.linspace(0, 2*math.pi, 15); c.tube(m, col, [(mx+h*math.cos(a), y, zc+h*math.sin(a)) for a in t], r*.8, n=6)
    if style == 'cage':
        for z in np.linspace(z0, z1, max(3, round((z1-z0)/.28)+1))[1:-1]: c.box(m, col, x0, x1, y-.006, y+.006, z-.006, z+.006, b=.0)


def railing(c, x0, x1, z0, h=.95, y=0., col='#33383b', step=.11, style='plain', m='paint', top=.03):
    c.box(m, col, x0, x1, y-.022, y+.022, z0+h-top, z0+h, b=.006); c.box(m, col, x0, x1, y-.012, y+.012, z0+.07, z0+.092, b=.003); n = max(2, round((x1-x0)/step)); xs = np.linspace(x0, x1, n+1)
    for i, x in enumerate(xs):
        c.rod(m, col, (x, y, z0+.08), (x, y, z0+h-.02), .0075, n=6, cap=False)
        if style == 'curl' and i % 4 == 2:
            for s in (-1, 1): t = np.linspace(-.4*math.pi, 1.5*math.pi, 12); c.tube(m, col, [(x+s*(step*.52+step*.40*math.cos(a)), y-.004, z0+h*.52+.09*math.sin(a)) for a in t], .006, n=6)
    if style == 'cross':
        for a, b in zip(xs[::3], xs[3::3]): c.rod(m, col, (a, y, z0+.1), (b, y, z0+h-.04), .006, n=6, cap=False); c.rod(m, col, (b, y, z0+.1), (a, y, z0+h-.04), .006, n=6, cap=False)


def planks(c, x0, x1, z0, z1, y=0., w=.18, col=TEAK, m='wood', gap=.004, t=.02, vary=.14, lap=0.):
    """boards side by side: m='wood' stands, m='woodh' lies"""
    a, b = (x0, x1) if m == 'wood' else (z0, z1); n = max(1, round((b-a)/w)); q = a
    for i in range(n):
        e = a+(b-a)*(i+1)/n+(c.r.uniform(-.012, .012) if i < n-1 else 0); d = c.r.uniform(-.003, .003)
        if m == 'wood': c.box(m, col, q+gap/2, e-gap/2, y-t+d, y+.01, z0, z1, b=.004, vary=vary)
        elif lap:
            with c.at(0, y+d, q, rx=lap): c.box(m, col, x0, x1, -t, .004, 0, e-q+.012, b=.003, vary=vary)
        else: c.box(m, col, x0, x1, y-t+d, y+.01, q+gap/2, e-gap/2, b=.004, vary=vary)
        q = e


def door(c, x0, x1, z0, z1, y=.08, col='#8c6a48', panels=((.08, .42), (.48, .93)), m='wood', knob=1, frame_=.06, fc=None):
    f = fc or mix(col, '#000000', .1)
    for a, b, p, q in ((x0-frame_, x0, z0, z1+frame_), (x1, x1+frame_, z0, z1+frame_)): c.box(m, f, a, b, y-.05, y+.05, p, q, b=.006)
    c.box('woodh' if m == 'wood' else m, f, x0-frame_, x1+frame_, y-.052, y+.05, z1, z1+frame_, b=.006); c.box(m, col, x0+.004, x1-.004, y-.016, y+.02, z0+.01, z1-.004, b=.003, vary=.03); h = z1-z0; w = x1-x0
    for p, q in panels:
        for u, v, r, s in ((x0+w*.12, x1-w*.12, z0+h*p, z0+h*q),): c.box(m, mix(col, '#000000', .22), u, v, y-.017, y-.01, r, s, b=0); c.box(m, col, u+.035, v-.035, y-.027, y-.01, r+.035, s-.035, b=.012, vary=.04)
    k = x1-.07 if knob > 0 else x0+.07; c.ball('steel', '#d0c9b4', (k, y-.055, z0+h*.47), .026, n=10); c.turn('steel', '#b9b4a4', [(.03, 0), (.03, .008), (.012, .012), (.012, .04)], (k, y-.018, z0+h*.47), n=12, axis='y')


def drip(c, x, z, l=.5, w=.06, s=.5, col='#4c4a40', y=-.002, soft=False):
    """rain and dirt that ran down the wall from the point (x, z); soft: it begins gently instead of under a ledge"""
    n = 12 if soft else 7
    for k in range(n): t, u = k/n, (k+1)/n; a = (1-t)**1.3*s*(min(1, (k+.5)/4) if soft else 1); q = w*(1-.35*t)/2; e = w*(1-.35*u)/2; c.face('stain', col, [(x-e, y, z-l*u), (x+e, y, z-l*u), (x+q, y, z-l*t), (x-q, y, z-l*t)], vary=0, rnd=a)


def sill_drips(c, x0, x1, z, s=.45, y=-.002):
    for x in (x0-.035, x1+.035): drip(c, x, z, c.r.uniform(.30, .75), c.r.uniform(.035, .07), s*c.r.uniform(.7, 1.2), y=y)
    for _ in range(3): drip(c, c.r.uniform(x0, x1), z, c.r.uniform(.12, .4), c.r.uniform(.05, .16), s*c.r.uniform(.25, .55), y=y)


def bare(c, x, z, w, h):
    """a place where the plaster fell off: ragged edge, bricks behind it"""
    n = 26; f = [1+c.r.uniform(-.20, .16) for _ in range(n)]; t = np.arange(n)*2*math.pi/n; P = np.c_[x+w/2*np.cos(t)*f, z+h/2*np.sin(t)*f]; ring = lambda k: np.c_[x+(P[:, 0]-x)*k, z+(P[:, 1]-z)*k]
    def inside(px, pz):
        a = math.atan2((pz-z)/h, (px-x)/w) % (2*math.pi); i = a/(2*math.pi)*n; j = int(i); r = f[j % n]*(1-i+j)+f[(j+1) % n]*(i-j); return math.hypot((px-x)/w, (pz-z)/h) < r/2*.93
    c.prism('concrete', '#8f8573', [tuple(q) for q in ring(1.03)], -.0008, .0, vary=0); c.prism('concrete', '#a59b8b', [tuple(q) for q in P], -.0016, .0, vary=0); bw, bh, j = .165, .055, .014; k0 = int((z-h)/(bh+j))
    for k in range(k0, k0+int(2*h/(bh+j))+2):
        zz = k*(bh+j); q = math.floor((x-w)/(bw+j))*(bw+j)+(bw+j)/2*(k % 2)
        while q < x+w:
            e = [u for u in np.linspace(q, q+bw, 12) if inside(u, zz+bh*.25) and inside(u, zz+bh*.75)]
            if len(e) > 2: c.box('brick', mix('#a9674c', '#8d4f38', c.r.random()), e[0], e[-1], -.0045, .0, zz, zz+bh, b=.002, vary=.08)
            q += bw+j


# ---------------------------------------------------------------- machines on the wall
def ac(c, x, z, y=-.36, w=.80, h=.55, d=.28, col='#e3e2dc', stand=True, pipe=None):
    """the outdoor unit of an air-conditioner, x = middle, z = lower edge"""
    x0, x1 = x-w/2, x+w/2; c.box('paint', col, x0, x1, y, y+d, z, z+h, b=.014, vary=.03); r = h*.415; fx = x0+r+.055; fz = z+h/2
    c.turn('matte', '#2a2c2d', [(r, 0), (r, .012), (.001, .012)], (fx, y+.006, fz), n=28, axis='y'); c.turn('paint', mix(col, '#9a9a94', .25), [(r, 0), (r+.012, .008), (r+.02, 0)], (fx, y, fz), n=28, axis='y')
    for q in np.linspace(.12, .97, 8): c.turn('paint', mix(col, '#8a8a86', .3), [(r*q-.003, .014), (r*q, .020), (r*q+.003, .014)], (fx, y, fz), n=28, axis='y')
    for k in range(8): a = k*math.pi/4+.2; c.rod('paint', mix(col, '#8a8a86', .3), (fx+math.cos(a)*r*.12, y-.016, fz+math.sin(a)*r*.12), (fx+math.cos(a+.35)*r, y-.012, fz+math.sin(a+.35)*r), .004, n=5, cap=False)
    c.turn('paint', col, [(.0001, .024), (.035, .022), (.04, .012)], (fx, y, fz), n=16, axis='y')
    for q in range(7): zz = z+h*.2+q*h*.095; c.box('matte', '#8b8d8a', fx+r+.055, x1-.03, y-.002, y+.004, zz, zz+.012, b=0)
    if stand:
        for s in (x0+.1, x1-.1): c.box('paint', '#7c7f80', s-.018, s+.018, y+.02, .0, z-.035, z, b=.003); c.rod('paint', '#7c7f80', (s, y+.06, z-.03), (s, -.005, z-.26), .011, n=6)
    if c.dirt > .5 and z > .3: drip(c, x+w*.28, z-.02, min(z, c.r.uniform(.4, .9)), .10, .5, '#5a5346'); drip(c, x-w*.2, z-.02, min(z, c.r.uniform(.2, .5)), .20, .28)
    if pipe is not None: c.tube('matte', '#dedbd2', [(x1-.02, y+d*.7, z+.12), (x1+.06, y+d*.7, z+.12), (x1+.06, -.03, z+.10), (x1+.06, -.03, pipe)], .022); c.tube('matte', '#4a4c4c', [(x1-.03, y+d*.8, z+.05), (x1+.02, -.02, z+.0), (x1+.02, -.02, z-.45)], .008, n=6)


def meter(c, x, z, y=-.02):
    """electricity meter: grey board, glass dome with a disc"""
    c.box('wood', '#8a7862', x-.11, x+.11, y, .0, z-.17, z+.17, b=.004); c.box('gloss', '#4c5154', x-.075, x+.075, y-.05, y, z-.14, z-.06, b=.01); c.turn('gloss', '#54595b', [(.085, 0), (.085, .05), (.078, .06)], (x, y, z+.02), n=24, axis='y'); c.turn('gloss', '#d7dbd8', [(.074, .058), (.0001, .058)], (x, y, z+.02), n=24, axis='y')
    c.box('matte', '#22262a', x-.045, x+.045, y-.062, y-.058, z+.03, z+.055, b=0); c.box('steel', '#a9aaa6', x-.05, x+.05, y-.064, y-.058, z-.005, z+.004, b=0); c.box('gloss', '#b33a2c', x+.012, x+.024, y-.066, y-.058, z-.005, z+.004, b=0)
    c.turn('glass', '#ffffff', [(.078, .055), (.07, .085), (.045, .105), (.0001, .112)], (x, y, z+.02), n=24, axis='y')


def cables(c, x0, x1, z, n=3):
    """black service lines along the wall, held by a small iron at both ends and one in the middle"""
    for k in range(n): ph = c.r.uniform(0, 3); c.tube('matte', '#1f2021', [(x, -.05, z-.045*k-(.05+.02*k)*math.sin(math.pi*2*abs(((x-x0)/(x1-x0)) % .5))) for x in np.linspace(x0, x1, 25)], .007+.002*(k % 2), n=6)
    for x in (x0, (x0+x1)/2, x1): c.box('paint', '#7d8283', x-.012, x+.012, -.07, .0, z-.05*n, z+.05, b=.002); [c.turn('gloss', '#c9c2b2', [(.016, -.018), (.022, 0), (.016, .018)], (x, -.055, z-.045*k), n=10) for k in range(n)]


def breaker(c, x, z, w=.2, h=.26, col='#d5d7d4', y=-.02): c.box('paint', col, x-w/2, x+w/2, y-.09, 0, z-h/2, z+h/2, b=.01); c.box('matte', '#74787a', x+w/2-.03, x+w/2-.018, y-.098, y-.088, z-.03, z+.03, b=.002); c.box('paint', mix(col, '#000000', .12), x-w/2+.012, x+w/2-.012, y-.093, y-.088, z-h/2+.012, z+h/2-.012, b=.0)


def conduit(c, pts, r=.011, col='#d8d2bf'):
    c.tube('gloss', col, pts, r)
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a), np.array(b); l = np.linalg.norm(b-a)
        for k in range(1, int(l/.5)+1): p = a+(b-a)*k*.5/l; c.box('steel', '#9a9c9a', *(v for q in range(3) for v in (p[q]-(.016 if q != 1 else .014), p[q]+(.016 if q != 1 else .012))), b=.002)


def fan(c, x, y, z, r=.20, col='#dfe3e2'):
    """wall fan"""
    for q in (.3, .55, .8, 1.): c.turn('steel', '#cfd3d3', [(r*q-.002, .10), (r*q, .104), (r*q+.002, .10)], (x, y, z), n=26, axis='y')
    for k in range(16): a = k*math.pi/8; c.rod('steel', '#cfd3d3', (x, y-.11, z), (x+math.cos(a)*r, y-.10, z+math.sin(a)*r), .0022, n=4, cap=False)
    for k in range(3):
        a = k*2*math.pi/3+.4; c.face('gloss', col, [(x+math.cos(a+d)*q*r, y-.05-.02*d, z+math.sin(a+d)*q*r) for q, d in ((.15, -.4), (.9, -.42), (.92, .3), (.15, .4))])
    c.turn('gloss', '#4b7fa0', [(.0001, .118), (.035, .112), (.045, .09)], (x, y, z), n=16, axis='y'); c.rod('gloss', col, (x, y+.02, z), (x, y+.02, z-.24), .018); c.box('gloss', col, x-.05, x+.05, y-.02, y+.06, z-.32, z-.22, b=.012)


def scrolls(c, x0, x1, z0, z1, y, col='#6e4a2e', dark='#170f0a'):
    """carved tendrils over a shop door: pairs of spirals that spring from a flower, cut through to the dark"""
    c.box('matte', dark, x0, x1, y+.03, y+.04, z0, z1, b=0); [c.box('woodh', col, x0, x1, y-.02, y+.02, a, b, b=.004) for a, b in ((z0, z0+.035), (z1-.035, z1))]; h = (z1-z0-.07); n = max(1, round((x1-x0)/(h*2.1))); w = (x1-x0)/n; r = h*.43
    for k in range(n):
        cx, cz = x0+w*(k+.5), (z0+z1)/2; [c.turn('wood', col, [(h*.10, 0), (h*.06, .02), (.0001, .022)], (cx, y, cz+d), n=8, axis='y') for d in (0,)]; [c.prism('wood', col, [(cx-h*.05, cz+s*h*.10), (cx, cz+s*h*.46), (cx+h*.05, cz+s*h*.10)][::(1 if s < 0 else -1)], y-.012, y+.015) for s in (-1, 1)]
        for s in (-1, 1):
            for v in (-1, 1):
                t = np.linspace(0, 1, 26); a = math.pi*(.5-v*.5)+v*0+t*math.pi*2.4; q = r*(1-.78*t); sx = cx+s*w*.265; pts = [(sx-s*math.cos(b)*g*.98, y, cz+v*(math.sin(b)*g*.52+h*.02)) for b, g in zip(t*math.pi*2.5, q)]; c.tube('wood', col, pts, h*.040, n=6)
                for b, g in ((.22, .9), (.45, .7), (.68, .52)): i = int(b*25); p = np.array(pts[i]); d = np.array(pts[i+1])-np.array(pts[i-1]); d /= np.linalg.norm(d); o = np.array((-d[2], 0, d[0]))*s*v; leaf(c, tuple(p), tuple(p+(d*.5+o)*h*.20), h*.085, col, m='wood')


# ---------------------------------------------------------------- lamps
def tube(c, x0, x1, y, z, col=COOL, s=7., case='#eceae4'): c.box('gloss', case, x0-.03, x1+.03, y-.03, y+.03, z+.018, z+.06, b=.006); c.rod('glow:%g' % s, col, (x0, y, z), (x1, y, z), .014, n=10); [c.box('gloss', case, a-.012, a+.012, y-.018, y+.018, z-.02, z+.03, b=.003) for a in (x0-.012, x1+.012)]


def bulb(c, x, y, z, r=.035, top=None, col=WARM, s=8.):
    c.ball('glow:%g' % s, col, (x, y, z), (r, r, r*1.15), n=14, vary=0); c.rod('matte', '#2a2a28', (x, y, z+r*.9), (x, y, z+r*2.3), r*.5, n=10)
    if top is not None: c.rod('matte', '#1d1d1c', (x, y, z+r*2), (x, y, top), .004, n=5, cap=False)


def pendant(c, x, y, z, r=.16, h=.16, top=None, col='#2f3a3a', kind='cone', light=WARM, s=7.):
    prof = dict(cone=[(r, 0), (r*.96, .01), (r*.28, h*.9), (.03, h)], dome=[(r, 0), (r*.98, h*.2), (r*.8, h*.62), (r*.45, h*.9), (.03, h)], drum=[(r, 0), (r, h)], basket=[(r*.55, 0), (r*.95, h*.3), (r, h*.55), (r*.7, h*.9), (r*.2, h)])[kind]
    c.turn('paper' if kind in ('drum', 'basket') else 'gloss', col, prof, (x, y, z), n=24); c.ball('glow:%g' % s, light, (x, y, z+h*.3), min(.05, r*.4), n=12, vary=0)
    if top is not None: c.rod('matte', '#1d1d1c', (x, y, z+h), (x, y, top), .005, n=5, cap=False)


def lantern(c, x, y, z, r=.12, h=.24, col='#fff0d0', top=None, tail=True, s=1.2, rib='#8a6b3a'):
    """paper lantern of the north: eight sides, wider in the middle, paper tails"""
    p = [(r*.55, 0), (r, h*.28), (r, h*.72), (r*.55, h)]; c.turn('glow:%g' % s, col, p, (x, y, z), n=8, smooth=False, vary=0)
    for k in range(8):
        a = k*math.pi/4; q = [(x+math.cos(a)*v*1.01, y+math.sin(a)*v*1.01, z+u) for v, u in p]; c.tube('matte', rib, q, .0035, n=4)
    for v, u in ((r*.57, 0), (r*.57, h)): c.turn('matte', rib, [(v, -.008), (v*1.05, 0), (v, .008)], (x, y, z+u), n=8)
    if tail:
        for k in range(6): a = k*math.pi/3+.3; X, Y = x+math.cos(a)*r*.5, y+math.sin(a)*r*.5; l = h*c.r.uniform(.7, 1.05); c.face('paper', col, [(X-.014, Y, z), (X+.014, Y, z), (X+.012, Y-.01, z-l), (X, Y-.01, z-l*.88), (X-.012, Y-.01, z-l)], vary=.02)
    if top is not None: c.rod('matte', '#2a2521', (x, y, z+h), (x, y, top), .004, n=5, cap=False)


# ---------------------------------------------------------------- goods
def bottle(c, x, y, z, h=.24, r=.035, col='#d9e6ea', cap='#3b73a8', m='gloss'): c.turn(m, col, [(r*.9, 0), (r, h*.04), (r, h*.62), (r*.75, h*.74), (r*.36, h*.86), (r*.36, h*.94)], (x, y, z), n=12); c.turn('gloss', cap, [(r*.42, h*.92), (r*.42, h), (.0001, h)], (x, y, z), n=10)


def can(c, x, y, z, h=.12, r=.033, col='#c33'): c.turn('gloss', col, [(r*.94, 0), (r, h*.05), (r, h*.94), (r*.9, h), (.0001, h)], (x, y, z), n=12); c.turn('gloss', mix(col, '#ffffff', .65), [(r*1.01, h*.36), (r*1.01, h*.64)], (x, y, z), n=12)


PHARMA = ['#f4f6f4', '#e9f1f4', '#dfeee6', '#f4f6f4', '#9fc9da', '#7fb8a0', '#f2d9c9', '#c9dcea', '#f4f6f4', '#e8c9c4', '#4f9ab8', '#f0e3b0']
COFFEE = ['#efe6d6', '#c9a77a', '#7a5236', '#e9dcc6', '#4a3226', '#d9c3a0', '#a97a4e', '#f4efe4']
OFFICE = ['#33476b', '#e9ecec', '#6f7f88', '#e9ecec', '#4f7a86', '#c9d2d4', '#8a4a40', '#2f3a44', '#d9d2be']
BATH = ['#e9e4d8', '#c9b27a', '#8fa58a', '#d9c3a0', '#efe9dc', '#a9b89a', '#b98d54']


def pack(c, x0, x1, y, z, h, col=None, d=.12, pal=GOODS):
    """a printed box or bag without words: a colour field, a band, a round picture"""
    col = col or c.r.choice(pal); w = x1-x0; c.box('gloss', col, x0, x1, y, y+d, z, z+h, b=.004, vary=.06); k = c.r.random(); o = c.r.choice(pal if pal is GOODS else GOODS+pal*3)
    if k < .5: c.box('gloss', o, x0+.002, x1-.002, y-.002, y+.01, z+h*.2, z+h*.42, b=0)
    if k > .3 and w > .07: c.turn('gloss', c.r.choice(['#fff6e0', '#f6d23f', '#ffffff', o]), [(min(w, h)*.24, 0), (.0001, .001)], (x0+w/2, y-.003, z+h*.62), n=14, axis='y')
    if k > .75: c.box('gloss', mix(col, '#ffffff', .6), x0+.004, x1-.004, y-.0025, y+.01, z+h*.88, z+h*.95, b=0)


def row(c, x0, x1, y, z, h, kinds='pcb', full=.94, d=.14, pal=GOODS, lid='#c6402f'):
    """a shelf row of goods between x0 and x1, at most h high"""
    x = x0; was = None
    while x < x1-.05:
        x += .03 if x == was else 0; was = x; k = c.r.choice(kinds); n = c.r.randint(2, 5); col = c.r.choice(pal)
        if c.r.random() > full: x += c.r.uniform(.05, .14); continue
        if k == 'p': w = c.r.uniform(.07, .16); w = min(w, x1-x); [pack(c, x+.003, x+w-.003, y+.01*q, z, h*c.r.uniform(.62, .95) if not q else h*.7, col, d, pal) for q in range(1)]; x += w
        elif k == 'c':
            for _ in range(n):
                if x+.07 > x1: break
                can(c, x+.036, y+.04, z, min(h*.8, .115), .033, col); (h > .24) and can(c, x+.036, y+.045, z+.117, .115, .033, col); x += .071
        elif k == 'b':
            for _ in range(n):
                if x+.075 > x1: break
                bottle(c, x+.037, y+.045, z, min(h*.92, c.r.uniform(.2, .28)), .034, mix(col, '#ffffff', .25), c.r.choice(['#d33', '#3a6fb0', '#f2f2ee', '#3a8f55'])); x += .075
        elif k == 'j':
            for _ in range(min(n, 3)):
                if x+.12 > x1: break
                hh = min(h*.85, .17); c.turn('gloss', col, [(.045, 0), (.05, .01), (.05, hh*.75), (.04, hh*.82)], (x+.055, y+.06, z), n=14); c.turn('gloss', lid, [(.043, hh*.8), (.043, hh), (.0001, hh)], (x+.055, y+.06, z), n=14); x += .115
        elif k == 's': w = min(c.r.uniform(.11, .17), x1-x); sack(c, x+w/2, y+.06, z, w*.95, h*c.r.uniform(.7, .95), col); x += w
        else: x += .1


def sack(c, x, y, z, w, h, col):
    """snack bag: puffed, crimped above and below"""
    u, v = np.linspace(-1, 1, 7), np.linspace(0, 1, 9); P = np.zeros((9, 7, 3))
    for j, t in enumerate(v): b = math.sin(math.pi*t)**.5; P[j, :, 0] = x+u*w/2*(1-.06*b); P[j, :, 1] = y-.045*b*(1-u**2)-.002*np.cos(u*40)*(1-b); P[j, :, 2] = z+t*h
    c.grid('gloss', col, P); c.turn('gloss', c.r.choice(['#fff3d6', '#f6d23f', '#ffffff', '#e8542c']), [(w*.26, 0), (.0001, .004)], (x, y-.047, z+h*.55), n=14, axis='y')


def shelf(c, x0, x1, y, zs, d=.3, col='#d8d2c4', kinds='pcb', full=.94, m='matte', sides=True, back=None, t=.02, top=None, **g):
    """a rack: boards at the heights zs, goods on all but the last"""
    for z in zs: c.box(m, col, x0, x1, y, y+d, z-t, z, b=.002)
    if sides: [c.box(m, col, a, b, y, y+d, zs[0]-t, zs[-1], b=.002) for a, b in ((x0-.02, x0), (x1, x1+.02))]
    if back: c.face('matte', back, [(x0, y+d, zs[0]), (x1, y+d, zs[0]), (x1, y+d, zs[-1]), (x0, y+d, zs[-1])], vary=0)
    for a, b in zip(zs, zs[1:]): row(c, x0+.01, x1-.01, y+.02, a, b-a-t-.02, kinds, full, **g)
    if top: row(c, x0+.01, x1-.01, y+.02, zs[-1], top, kinds, full, **g)


FRUIT = dict(orange=('#ee8a1f', .040), mango=('#f2b632', .048), mangogreen=('#8fae3a', .05), apple=('#c42f2b', .038), lime=('#6f9a2f', .026), dragon=('#d63a6c', .052), mangosteen=('#4c2238', .034), rambutan=('#c8372c', .03), guava=('#a9c75a', .048), longan=('#b88a4a', .016), melon=('#3f7a3a', .11), papaya=('#e48a2c', .07), pear=('#d9d49a', .042), grape=('#5b2f5f', .014), tomato=('#d23b25', .032), coconut=('#e9e0cb', .075), egg=('#e6b98f', .024))


def heap(c, x0, x1, y0, z, kind, rows=3, rise=.8, tilt=.045):
    """fruit in a tray: rows that climb towards the back"""
    col, r = FRUIT[kind]; n = max(1, int((x1-x0)/(2*r*.98)))
    for q in range(rows):
        k = n-(q % 2)
        for i in range(k):
            x = x0+(x1-x0)*(i+.5+(q % 2)*.5)/n+c.r.uniform(-.1, .1)*r; f = (1., 1., .92) if kind not in ('mango', 'mangogreen', 'papaya', 'dragon') else (.8, .8, 1.15); p = (x, y0+r+q*r*1.35, z+r*.9+q*r*rise*1.2)
            c.ball('gloss', mix(col, '#6b7a2a' if kind in ('mango', 'papaya', 'pear') else '#ffffff', c.r.uniform(0, .18)), p, tuple(r*v*c.r.uniform(.93, 1.05) for v in f), n=12, rows=7, vary=.08)
            if kind == 'dragon': [c.face('leaf', '#8fb04a', [(p[0]-r*.2, p[1]-r*.8, p[2]+a*r), (p[0]+r*.2, p[1]-r*.8, p[2]+a*r), (p[0]+b*r, p[1]-r*1.05, p[2]+(a+.5)*r)]) for a, b in ((-.5, .3), (0, -.35), (.5, .15))]
            if kind in ('mangosteen', 'tomato'): c.turn('leaf', '#5d7a3a', [(r*.62, r*.72), (r*.2, r*.95), (.0001, r*.9)], p, n=6)


def basket(c, x, y, z, r=.17, h=.13, col='#b98d54'):
    c.turn('woodh', col, [(r*.72, 0), (r*.95, h*.75), (r, h)], (x, y, z), n=20)
    for q in (0., .33, .66, 1.): c.turn('matte', mix(col, '#5a3c1e', .35), [(r*(.72+.28*q)+.004, h*q-.008), (r*(.72+.28*q)+.011, h*q), (r*(.72+.28*q)+.004, h*q+.008)], (x, y, z), n=20)
    for k in range(20): a = k*math.pi/10; c.rod('matte', mix(col, '#5a3c1e', .2), (x+math.cos(a)*r*.73, y+math.sin(a)*r*.73, z), (x+math.cos(a)*r*1.0, y+math.sin(a)*r*1.0, z+h), .004, n=4, cap=False)


def crate(c, x0, x1, y0, y1, z0, z1, col='#2f7fb8'):
    for z in np.linspace(z0, z1, 5)[1:]: c.box('gloss', col, x0, x1, y0, y1, z-(z1-z0)*.2, z-.012, b=.006, vary=.02)
    for x in np.linspace(x0, x1, 5): c.box('gloss', col, x-.012, x+.012, y0-.006, y0+.01, z0, z1, b=.003, vary=.02)


# ---------------------------------------------------------------- furniture
def stool(c, x, y, z=.10, h=.45, col='#c8372f', w=.27):
    """the plastic stool of every noodle shop"""
    t = z+h; c.box('gloss', col, x-w*.42, x+w*.42, y-w*.42, y+w*.42, t-.03, t, b=.012)
    for a in (-1, 1):
        for b in (-1, 1): c.rod('gloss', col, (x+a*w*.36, y+b*w*.36, t-.02), (x+a*w*.5, y+b*w*.5, z), .020, r2=.015, n=6)
    for q in (.35, .7): c.box('gloss', col, x-w*(.38+.10*q), x+w*(.38+.10*q), y-w*.44, y-w*.40, t-h*q-.012, t-h*q+.012, b=.004)


def table(c, x0, x1, y0, y1, z=.10, h=.74, top='#d8dcda', leg='#8f9494', t=.03, m='gloss', r=.014, brace=True):
    c.box(m, top, x0, x1, y0, y1, z+h-t, z+h, b=.006)
    for x in (x0+.05, x1-.05):
        for y in (y0+.05, y1-.05): c.rod('steel', leg, (x, y, z), (x, y, z+h-t), r, n=8)
    if brace: c.box('steel', leg, x0+.05, x1-.05, y0+.045, y0+.055, z+h-t-.05, z+h-t-.02, b=.002)


def chair(c, x, y, z=.10, col=TEAK, w=.42, m='wood', back=True, seat=.45, h=.86, cushion=None):
    for a in (-1, 1):
        c.box(m, col, x+a*w/2-.018, x+a*w/2+.018, y-w*.45, y-w*.45+.036, z, z+seat, b=.004); c.box(m, col, x+a*w/2-.018, x+a*w/2+.018, y+w*.45-.036, y+w*.45, z, z+(h if back else seat), b=.004)
    c.box(m, col, x-w/2, x+w/2, y-w*.48, y+w*.48, z+seat-.03, z+seat, b=.006); c.box('woodh' if m == 'wood' else m, col, x-w/2, x+w/2, y-w*.43, y-w*.40, z+seat*.35, z+seat*.35+.025, b=.002)
    if back: [c.box('woodh' if m == 'wood' else m, col, x-w/2, x+w/2, y+w*.43, y+w*.45, z+h-q-.07, z+h-q, b=.006) for q in (0, .13, .26)]
    if cushion: c.box('cloth', cushion, x-w*.46, x+w*.46, y-w*.44, y+w*.44, z+seat, z+seat+.05, b=.02)


def barstool(c, x, y, z=.10, h=.72, col='#2b2e30', seat=TEAK, r=.16):
    c.turn('woodh', seat, [(.0001, h-.04), (r*.95, h-.04), (r, h-.02), (r*.95, h), (.0001, h)], (x, y, z), n=20)
    for k in range(4): a = math.pi/4+k*math.pi/2; c.rod('paint', col, (x+math.cos(a)*r*.6, y+math.sin(a)*r*.6, z+h-.04), (x+math.cos(a)*r*1.15, y+math.sin(a)*r*1.15, z), .011, n=6)
    c.turn('paint', col, [(r*.92, h*.33-.008), (r*.95, h*.33), (r*.92, h*.33+.008)], (x, y, z), n=20)


def counter(c, x0, x1, y0, y1, z=.10, h=.95, front=TEAK, top='#3a3330', m='wood', w=.12, kick='#2a2624'):
    c.box('matte', front, x0, x1, y0+.01, y1, z+.08, z+h-.04, b=0); planks(c, x0, x1, z+.08, z+h-.04, y0+.012, w, front, m, vary=.07); c.box('gloss', top, x0-.03, x1+.03, y0-.03, y1, z+h-.04, z+h, b=.006); c.box('matte', kick, x0+.02, x1-.02, y0+.04, y1, z, z+.08, b=0)


def picture(c, x0, x1, z0, z1, y, kind=0, rim='#5a3a22'):
    """a framed or bare picture without words: hills, a temple spire, flowers, waves of colour"""
    if rim: c.box('gloss', rim, x0-.018, x1+.018, y-.02, y, z0-.018, z1+.018, b=.004)
    y -= .0225; w, h = x1-x0, z1-z0; sky_ = ['#9cc7d8', '#f0c69a', '#dfe9e6', '#b8d3b0', '#1f2c50', '#efe6d2'][kind % 6]; c.face('gloss', sky_, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], vary=.04)
    k = kind % 6; q = lambda pts, col, d: c.face('gloss', col, [(x0+u*w, y-d*.001, z0+v*h) for u, v in pts], vary=.06)
    if k == 0:
        q([(0, 0), (1, 0), (1, .42), (.8, .58), (.62, .45), (.4, .7), (.18, .48), (0, .55)], '#4f7f8a', 1); q([(0, 0), (1, 0), (1, .3), (.7, .38), (.35, .26), (0, .36)], '#3f6b3f', 2); c.turn('gloss', '#f7e3a0', [(h*.09, 0), (.0001, .0005)], (x0+w*.72, y-.0015, z0+h*.78), n=16, axis='y')
    elif k == 1: q([(0, 0), (1, 0), (1, .28), (0, .22)], '#5b7f45', 1); q([(.32, .2), (.68, .2), (.62, .34), (.57, .36), (.55, .52), (.52, .56), (.5, .86), (.48, .56), (.45, .52), (.43, .36), (.38, .34)], '#d9a536', 2)
    elif k == 2:                                                          # a spray of blossoms on a stem
        m = min(w, h); q([(.10, .0), (.16, 0), (.42, .45), (.70, .62), (.92, .92), (.90, .94), (.66, .66), (.38, .50)], '#6f8a4a', 1); hue = c.r.choice([('#d6455a', '#f0a0ae'), ('#e88f3a', '#f6d08a'), ('#f4efe6', '#e8c9d2'), ('#9a5aa5', '#d9b0e0')])
        for i, (u, v, r) in enumerate(((.22, .30, .13), (.44, .60, .17), (.70, .50, .13), (.62, .82, .12), (.86, .78, .10), (.34, .84, .10), (.80, .24, .09))):
            cx, cz, R = x0+u*w, z0+v*h, r*m
            for p in range(5):
                a = p*2*math.pi/5+i; o = []
                for t in range(8): b = t*math.pi/4; e, f = R*(.52+.46*math.cos(b)), R*.30*math.sin(b); o.append((cx+math.cos(a)*e-math.sin(a)*f, y-.0014-.0002*i, cz+math.sin(a)*e+math.cos(a)*f))
                if all(x0 < g[0] < x1 and z0 < g[2] < z1 for g in o): c.face('gloss', mix(hue[0], hue[1], (p % 2)*.5+c.r.random()*.3), o, vary=.04)
            c.turn('gloss', '#f2cf4a', [(R*.16, 0), (.0001, .0003)], (cx, y-.0032, cz), n=8, axis='y')
    elif k == 4:                                                          # lantern night: a dark sky full of lights over the hill
        q([(0, 0), (1, 0), (1, .18), (.7, .30), (.35, .22), (0, .33)], '#101a30', 1); q([(.44, .24), (.56, .24), (.53, .32), (.505, .50), (.5, .58), (.495, .50), (.47, .32)], '#d9a536', 2)
        for i in range(26): u, v = c.r.uniform(.06, .94), c.r.uniform(.36, .95); s = (.018+.03*(1-v))*min(w, h)*1.6; X, Z = x0+u*w, z0+v*h; c.face('gloss', c.r.choice(['#ffb45a', '#ffd58a', '#ff9a4a']), [(X-s*.7, y-.003, Z-s), (X+s*.7, y-.003, Z-s), (X+s, y-.003, Z+s*.6), (X, y-.003, Z+s), (X-s, y-.003, Z+s*.6)], vary=.05)
    elif k == 5:                                                          # leaves on cream paper
        for i, (u, v, a) in enumerate(((.28, .10, 1.9), (.36, .30, 1.2), (.50, .08, 1.57), (.62, .28, 1.95), (.74, .10, 1.2), (.50, .45, 1.45))):
            l, b = .46*h, .11*w; d = np.array((math.cos(a), math.sin(a))); n = np.array((-d[1], d[0])); o = np.array((x0+u*w, z0+v*h)); pts = [o]+[o+d*l*t+n*b*math.sin(math.pi*t) for t in (.2, .4, .6, .8)]+[o+d*l]+[o+d*l*t-n*b*math.sin(math.pi*t) for t in (.8, .6, .4, .2)]; pts = [(min(max(g[0], x0+.004), x1-.004), y-.001-.0002*i, min(max(g[1], z0+.004), z1-.004)) for g in pts]; c.face('gloss', ['#4f7f6a', '#c9743f', '#2f5f58', '#d9a648', '#7f9a5a', '#8a4a3a'][i], pts, vary=.04)
    else:
        for i, col in enumerate(['#2f7f8c', '#e0a33c', '#c9503c', '#f2ead6']): b = .8-.2*i; q([(0, 0), (1, 0), (1, b+.06), (.75, b-.05), (.5, b+.05), (.25, b-.04), (0, b+.05)], col, 1+i)


# ---------------------------------------------------------------- green
def pot(c, x, y, z, r=.13, h=.22, col='#a4613f', kind='round'):
    prof = dict(round=[(r*.62, 0), (r*.95, h*.55), (r*.92, h*.9), (r, h*.92), (r, h), (r*.86, h), (r*.8, h*.86), (.0001, h*.86)], tall=[(r*.7, 0), (r*.95, h*.94), (r, h*.95), (r, h), (r*.88, h), (r*.86, h*.94), (.0001, h*.94)], jar=[(r*.5, 0), (r*.82, h*.25), (r, h*.6), (r*.82, h*.9), (r*.86, h), (r*.72, h), (r*.68, h*.88), (.0001, h*.85)])[kind]
    c.turn('concrete' if kind != 'jar' else 'gloss', col, prof, (x, y, z), n=22); return z+h*.9


SAFE = .035                           # leaves and stems keep this far from the edge of the cell


def leaf(c, base, tip, w, col, bend=.0, m='leaf', **k):
    a, b = np.array(base, float), np.array(tip, float); d = b-a
    if len(c.stack) == 1 and (min(a[0], b[0])-w*.3 < SAFE or max(a[0], b[0])+w*.3 > W-SAFE): return
    side = np.cross(d, (0, 1., 0)); n = np.linalg.norm(side); side = side/n if n > 1e-6 else np.array((1., 0, 0)); up = np.array((0, 0, 1.))*bend*np.linalg.norm(d); P = []
    for t, q in ((0, .12), (.3, .85), (.6, 1.), (.85, .55), (1, .03)): p = a+d*t+up*math.sin(t*math.pi); P.append([p-side*w*q/2+np.array((0, -.12*w*q, 0)), p+np.array((0, .0, 0)), p+side*w*q/2+np.array((0, -.12*w*q, 0))])
    c.grid(m, col, np.array(P), vary=.16, **k)


def plant(c, x, y, z, h=.8, kind='palm', col=None, n=None, spread=1.):
    r = c.r; g = lambda a='#4f7a35', b='#7fa04a': mix(a, b, r.random())
    if kind == 'palm':
        for i in range(n or 9):
            a = i*2.4+r.uniform(-.3, .3); l = h*r.uniform(.75, 1.05); e = r.uniform(.35, .75)*spread; a = math.pi-a if not .10 < x+math.cos(a)*l*(e+.16) < W-.10 else a; top = np.array((x+math.cos(a)*l*e, y+math.sin(a)*l*e*.6, z+l*r.uniform(.6, .95))); base = np.array((x, y, z)); t = np.linspace(0, 1, 11); mid = np.stack([base+(top-base)*q+np.array((0, 0, 1))*l*.28*math.sin(q*math.pi) for q in t]); c.tube('leaf', '#7a9048', [tuple(p) for p in mid[::2]], .005, n=4)
            for q in range(3, 11):
                for s in (-1, 1): d = mid[q]-mid[q-1]; d /= np.linalg.norm(d); o = np.array((-d[2], 0, d[0]))*s; leaf(c, mid[q], mid[q]+(d*.75+o*.75)*h*.17*(1.2-q*.05), .022*h+.008, g(), -.05)
    elif kind == 'snake':
        for i in range(n or 11): a = r.uniform(0, 6.3); l = h*r.uniform(.6, 1.); q = r.uniform(0, .06); leaf(c, (x+math.cos(a)*q, y+math.sin(a)*q, z), (x+math.cos(a)*(q+l*.18), y+math.sin(a)*q*1.5, z+l), .055, mix('#3f6b3a', '#a9b45a', r.random()*.6), .0)
    elif kind == 'croton':
        for i in range(n or 46): a, e = r.uniform(0, 6.3), r.uniform(.1, 1.5); l = h*r.uniform(.25, .5); b = np.array((x+r.uniform(-.1, .1)*h, y+r.uniform(-.1, .1)*h, z+h*r.uniform(.12, .75))); leaf(c, b, b+np.array((math.cos(a)*math.cos(e), math.sin(a)*math.cos(e), math.sin(e)*.8))*l, .045*(h+.4), r.choice(['#4a7a34', '#6f9a3a', '#c9a93a', '#b8502f', '#3f6b35', '#7fa04a']), .05)
    elif kind == 'fern':
        for i in range(n or 22):
            a = r.uniform(0, 6.3); l = h*r.uniform(.6, 1.); t = np.linspace(0, 1, 9); mid = [np.array((x+math.cos(a)*l*q, y+math.sin(a)*l*q*.8, z+l*(.75*q-1.15*q*q))) for q in t]
            for q in range(1, 9):
                for s in (-1, 1): d = mid[q]-mid[q-1]; d /= np.linalg.norm(d); o = np.cross(d, (0, 1., .3)); o /= np.linalg.norm(o); leaf(c, mid[q], mid[q]+(d*.5+o*s)*l*.2*(1.1-q*.1), .035*l+.006, g('#4f8038', '#93b455'))
    elif kind == 'monstera':
        for i in range(n or 11):
            a, e = r.uniform(0, 6.3), r.uniform(.4, 1.3); l = h*r.uniform(.5, .95); p = np.array((x+math.cos(a)*math.cos(e)*l*.8, y+math.sin(a)*math.cos(e)*l*.5, z+math.sin(e)*l)); c.tube('leaf', '#6d8a40', [(x, y, z), tuple((np.array((x, y, z))+p)/2+np.array((0, 0, .1*l))), tuple(p)], .006, n=4); d = np.array((math.cos(a)*.6, -.25, -.55)); leaf(c, p, p+d*h*.42, h*.30, g('#3a6b33', '#5f8c40'), .12)
    elif kind == 'flower':
        for i in range(n or 60):
            a, e, l = r.uniform(0, 6.3), r.uniform(.1, 1.5), h*r.uniform(.3, 1.); p = np.array((x+math.cos(a)*math.cos(e)*l*spread, y+math.sin(a)*math.cos(e)*l*.6*spread, z+math.sin(e)*l)); leaf(c, p, p+np.array((r.uniform(-1, 1), r.uniform(-1, .2), r.uniform(-.3, 1)))*.08, .045, g())
            if r.random() < .5: q = col or '#d63f7a'; [leaf(c, p, p+np.array((math.cos(b)*.05, -.03, math.sin(b)*.05)), .045, q, m='leaf') for b in (0.3, 2.4, 4.5)]
    elif kind == 'hang':
        for i in range(n or 26):
            a = r.uniform(0, 6.3); l = h*r.uniform(.4, 1.); px, py = x+math.cos(a)*.10*spread, y+math.sin(a)*.10*spread; t = np.linspace(0, 1, 7); mid = [np.array((px+math.cos(a)*.07*math.sin(q*1.6), py+math.sin(a)*.05*q, z+.05*math.sin(q*2.5)-l*q)) for q in t]; c.tube('leaf', '#7a9048', [tuple(p) for p in mid], .003, n=4)
            for p in mid[1:]: [leaf(c, p, p+np.array((math.cos(b)*.05, r.uniform(-.03, .01), r.uniform(-.04, .02))), .038, g('#5a8a3a', '#a3c05a')) for b in (r.uniform(-.6, .6), 3.14+r.uniform(-.6, .6))]


def scooter(c, x, y, z, col='#c8372f', s=1., turn=0.):          # parked: its lamp is off
    """a step-through scooter from the front: wheel, mudguard, shield, lamp, handlebar, mirrors"""
    with c.at(x, y, z, rz=turn, k=s):
        c.turn('matte', '#1f2021', [(.20, -.045), (.262, -.04), (.27, 0), (.262, .04), (.20, .045)], (0, 0, .27), n=26, axis='x'); c.turn('steel', '#b8bcbc', [(.205, -.03), (.205, .03)], (0, 0, .27), n=20, axis='x'); c.turn('steel', '#9da1a1', [(.0001, -.05), (.05, -.05), (.05, .05), (.0001, .05)], (0, 0, .27), n=14, axis='x')
        for a in (-1, 1): c.rod('steel', '#a5a9a9', (a*.075, .01, .27), (a*.08, .12, .72), .017, n=8)
        P = np.array([[(u*.075*(1.0-.12*abs(math.cos(t))), -.30*math.cos(t)*.98, .27+.30*math.sin(t)-.035*u*u) for u in np.linspace(-1, 1, 7)] for t in np.linspace(.45, 2.2, 9)]); c.grid('gloss', col, P, vary=.02)
        S = np.array([[(u*w, y0+.09*u*u, z0) for u in np.linspace(-1, 1, 9)] for w, y0, z0 in ((.07, .16, .36), (.15, .13, .46), (.205, .09, .60), (.215, .04, .74), (.17, .0, .86), (.10, -.02, .93))]); c.grid('gloss', col, S, vary=.02)
        c.prism('gloss', mix(col, '#1b1b1b', .75), [(-.055, .47), (.055, .47), (.10, .66), (-.10, .66)], .02, .10, vary=0); c.ball('gloss', col, (0, .03, .98), (.15, .10, .10), n=16); c.ball('gloss', '#f2efe2', (0, -.045, .985), (.085, .045, .06), n=16, vary=0)
        for a in (-1, 1):
            c.ball('gloss', '#e8892b', (a*.165, .03, .80), (.03, .03, .05), n=10); c.rod('steel', '#9da1a1', (a*.10, .08, 1.02), (a*.33, .13, 1.04), .012, n=8); c.rod('matte', '#1c1c1c', (a*.24, .11, 1.03), (a*.36, .135, 1.04), .019, n=8); c.rod('matte', '#26282a', (a*.21, .09, 1.05), (a*.27, .07, 1.22), .006, n=6); c.box('gloss', '#26282a', a*.27-.065, a*.27+.065, .05, .08, 1.20, 1.29, b=.02); c.box('steel', '#cfd6d8', a*.27-.05, a*.27+.05, .045, .052, 1.21, 1.28, b=.002)
        c.box('matte', '#2a2b2c', -.13, .13, .55, 1.05, .74, .83, b=.03); c.box('gloss', col, -.14, .14, .60, 1.15, .45, .75, b=.05)


def shoes(c, x, y, z=.10, n=3):
    for i in range(n):
        col = c.r.choice(['#2f3336', '#7a4a34', '#c9c2b2', '#355a78', '#b5442f', '#e6d9b8'])
        for s in (0, .09): X = x+i*.24+s+c.r.uniform(-.01, .01); c.box('matte', col, X, X+.075, y, y+.22, z, z+.022, b=.008); c.rod('matte', mix(col, '#000000', .3), (X+.004, y+.05, z+.02), (X+.037, y+.015, z+.045), .007, n=5); c.rod('matte', mix(col, '#000000', .3), (X+.071, y+.05, z+.02), (X+.037, y+.015, z+.045), .007, n=5)
