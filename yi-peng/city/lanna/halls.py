"""halls.py: the roofed buildings. Every function returns a Shape; far=True gives the model for 150 m and more from the same numbers."""
import math
import parts as p
import roofs as R
from roofs import Roof, Step
from shape import Shape, lerp, rect


def ends(r):
    """which gables are seen: (step number, 'front' or 'rear', the lower step before it or None)"""
    out = []
    for i, S in enumerate(r.steps):
        a = r.steps[i-1] if i else None; b = r.steps[i+1] if i < len(r.steps)-1 else None
        if a is None or a.sz < S.sz: out.append((i, 'front', a))
        if b is None or b.sz < S.sz: out.append((i, 'rear', b))
    return out


def cover(s, r, rows, tile, front, inner=None, rear=None, patch=1.5, border=None, border_w=.7, old=.12, fascia='red', soffit='red_dark', rafter='teak_dark', face='red_dark', wall_x=None, gap=.9, skip=(), spikes=0, crown=None, cap='ridge', setback=.42, core=None):
    """the whole roof of a hall. core = (y0, y1): a dark sheet stands there in the middle under the ridge, so that nobody looks in under a row of tiles on one side and out on the other"""
    if core:
        for S in r.steps:
            a, b = max(S.y0+.45, core[0]), min(S.y1-.45, core[1])
            if b > a: s.quad((0, a, r.eave), (0, b, r.eave), (0, b, r.ridge(S)-.05), (0, a, r.ridge(S)-.05), 'black')
    R.tiles(s, r, rows, tile, patch, border, border_w, old); R.eaves(s, r, wall_x or [None]*len(r.steps), fascia, soffit, rafter, gap, skip); R.ridge(s, r, cap, spikes=spikes, crown=crown)
    for i, end, low in ends(r):
        S = r.steps[i]; look = front if (end == 'front' and low is None) else (rear if end == 'rear' and rear else inner or front)
        with s.put(at=(0, S.y0 if end == 'front' else S.y1, 0), turn=0 if end == 'front' else 180):
            R.boards(s, r, S, **look)
            if low: R.step_face(s, r, S, low, setback, face)


def cover_far(s, r, tile, board='gold_pale', cap='ridge', fascia='red_dark', tail=.95, horn=1.9, up=.13, down=.24, tone=.86, neck=True, split=(2, 1, 1), rear=True, comb=.05, first=None, border=None, border_w=.7, shut=(0, 1, 2)):
    """the same outline in as few triangles as it takes. first = paint of the foremost boards, border = tiles of another colour round every field,
    shut = layers where the gap between a step and the lower one before it is closed"""
    high = max(S.sz for S in r.steps)
    def patch(k, t0, t1, y0, y1, S, paint):
        a, b = r.at(k, t0, S, .02), r.at(k, t1, S, .02)
        if k == 0 and t0 == 0: a = (0., a[1]+.17)
        elif t0 == 0 and not (k == 1 or S.sz == high): a = (a[0], min((r.at(k-1, j/24, S, .02) for j in range(25)), key=lambda q: abs(q[0]-a[0]))[1])          # no neck here: the layer starts at the one above it
        s.add([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], [(0, 1, 2, 3)], paint, tone, shade=(.93, 1., 1., .93))
    cuts = [split if S.sz == high or i == 0 else (1,)*len(split) for i, S in enumerate(r.steps)]
    for S, cut in zip(r.steps, cuts):
        for _ in s.both():
            x, z = r.at(len(r.tiers)-1, 1, S); s.add([(x, S.y0, z-r.thick), (x, S.y1, z-r.thick), (x, S.y1, z+.02), (x, S.y0, z+.02)], [(0, 1, 2, 3)], fascia, .7)
            for k in range(len(r.tiers)):
                n = cut[k]
                if border:
                    e = (.2, .9) if k == 0 else (.14, .86); y0, y1 = S.y0+border_w, S.y1-border_w; patch(k, 0, e[0], S.y0, S.y1, S, border); patch(k, e[1], 1, S.y0, S.y1, S, border); patch(k, *e, S.y0, y0, S, border); patch(k, *e, y1, S.y1, S, border)
                    for j in range(n): patch(k, e[0]+(e[1]-e[0])*j/n, e[0]+(e[1]-e[0])*(j+1)/n, y0, y1, S, tile)
                else:
                    for j in range(n): patch(k, j/n, (j+1)/n, S.y0, S.y1, S, tile)
                if neck and k < len(r.tiers)-1 and (k == 0 or S.sz == high):
                    b = r.at(k, 1, S, .02); foot = min((r.at(k+1, j/20, S) for j in range(12)), key=lambda q: abs(q[0]-b[0])); s.add([(b[0], S.y0, foot[1]-.05), (b[0], S.y1, foot[1]-.05), (b[0], S.y1, b[1]), (b[0], S.y0, b[1])], [(0, 1, 2, 3)], fascia, .5)
    for i, end, low in ends(r):
        S = r.steps[i]
        if end == 'rear' and not rear and low: continue
        bd = first if first and i == 0 and end == 'front' else board
        with s.put(at=(0, S.y0 if end == 'front' else S.y1, 0), turn=0 if end == 'front' else 180):
            for _ in s.both():
                for k in range(len(r.tiers)):
                    n = cuts[i][k]; T = [j/n for j in range(n+1)]; hi, lo = ([r.at(k, t, S, q) for t in T] for q in (up+comb, -down))
                    if k == 0: hi[0] = (0., hi[0][1]); lo[0] = (0., lo[0][1])
                    s.band([(x, -.05, z) for x, z in lo], [(x, -.05, z) for x, z in hi], bd, tone=.95); a, b = lo[-1], hi[-1]
                    if low and k in shut: s.band([(x, .0, z) for x, z in (r.at(k, t, low, .0) for t in T)], [(x, .0, z) for x, z in lo], fascia, tone=.5)
                    if tail: g = 1. if k == len(r.tiers)-1 else .88; x, z = (a[0]+b[0])/2+.08, (a[1]+b[1])/2; s.add([(x-.12, -.05, a[1]-.02), (x+.54*tail*g, -.05, z+.16*tail*g), (x+.36*tail*g, -.05, z+1.12*tail*g)], [(0, 1, 2)], board, tone=.95)
            if horn: z = r.ridge(S); s.add([(-.10, 0, z), (.10, 0, z), (0, -.12, z+.12+horn)], [(0, 1, 2)], board, tone=.95); s.add([(0, .12, z), (0, -.16, z), (0, -.12, z+.12+horn)], [(0, 1, 2)], board, tone=.95)


def field(s, r, S, y, xa, xb, zb, paint, trim='gold', w=.12, lift=-.2, n=None, d=.05):
    """closed part of the gable under the roof between xa and xb above zb, with a gilded edge. Returns inside(x, z, radius) for the ornament"""
    n = n or (8 if xa < 0 < xb else 6); top = r.edge(xb, xa, S, n, lift, zb+.005); P = [(xa, zb), (xb, zb)]+top;          # an even number keeps the point of the gable
    s.add([(x, y, z) for x, z in P], [tuple(range(len(P)))], paint)
    if trim:
        cx, cz = sum(q[0] for q in P)/len(P), sum(q[1] for q in P)/len(P); Q = []
        for i in range(len(P)):
            a, b, c = P[i-1], P[i], P[(i+1) % len(P)]
            def nrm(u, v): h = math.hypot(v[0]-u[0], v[1]-u[1]) or 1; return (-(v[1]-u[1])/h, (v[0]-u[0])/h)
            n1, n2 = nrm(a, b), nrm(b, c); k = 1/max(.35, 1+n1[0]*n2[0]+n1[1]*n2[1]); Q.append((b[0]+(n1[0]+n2[0])*k*w, b[1]+(n1[1]+n2[1])*k*w))
        m = len(P); s.add([(x, y-d, z) for x, z in P]+[(x, y-d, z) for x, z in Q], [(i, (i+1) % m, m+(i+1) % m, m+i) for i in range(m)], trim)
    lo, hi = min(xa, xb), max(xa, xb)
    def inside(x, z, q):
        if x-q < lo+w*.6 or x+q > hi-w*.6 or z-q < zb+w*.3: return False
        return all(z+q*math.sin(a) < r.under(abs(x+q*math.cos(a)), S, lift)-w*.7 for a in (.5, .9, 1.3, 1.57, 1.84, 2.24, 2.64))
    return inside


def soffit(s, r, S, y0, y1, paint='red', purlin='red_dark', stars='gold', bars=(0, .5, 1), n=3):
    """underside of the deep front overhang with purlins and rows of gilded stars"""
    for _ in s.both():
        for k in range(len(r.tiers)):
            Q = [r.at(k, j/n, S, -r.thick+.01) for j in range(n+1)]
            if k == 0: Q[0] = (0., Q[0][1])
            s.band([(x, y1, z) for x, z in Q], [(x, y0, z) for x, z in Q], paint)
            for t in bars:
                if k == 0 and t == 0: continue
                x, z = r.at(k, min(.97, max(.04, t)), S, -r.thick-.07); s.block(x-.07, x+.07, y0+.03, y1, z-.09, z+.10, purlin, skip='bu')
            if stars:
                v, f = [], []
                for i in range(1, 5 if k == 0 else 4):
                    t = (i-.5)/(4 if k == 0 else 3); a, b = r.at(k, t, S, -r.thick-.015), r.dir(k, t, S)
                    for q in (.28, .72): c = y0+(y1-y0)*q; m = len(v); v += [(a[0]-b[0]*.17, c, a[1]-b[1]*.17), (a[0], c-.17, a[1]), (a[0]+b[0]*.17, c, a[1]+b[1]*.17), (a[0], c+.17, a[1])]; f.append((m, m+3, m+2, m+1))
                s.add(v, f, stars)


def ceiling(s, r, S, y0, y1, paint='red_dark', n=2, tone=.8, planks=0, purlins=()):
    """the underside of a whole step, hollow like the roof above it. planks = width of boards that differ in tone, purlins = where long beams lie under them (0 top, 1 eave)"""
    for _ in s.both():
        for k in range(len(r.tiers)):
            x0, z0, x1, z1, hollow = r.tiers[k]; Q = [r.at(k, j/n, S, -r.thick-(hollow*math.hypot(x1-x0, z1-z0) if n == 1 else 0)) for j in range(n+1)]         # one straight board has to lie below the hollow
            if k == 0: Q[0] = (0., Q[0][1])
            m = max(1, round((y1-y0)/planks)) if planks else 1
            for i in range(m): a, b = y0+(y1-y0)*i/m, y0+(y1-y0)*(i+1)/m; s.band([(x, b, z) for x, z in Q], [(x, a, z) for x, z in Q], paint, tone=tone*(1. if m == 1 else 1.22 if i % 2 else .72))
            for t in purlins: x, z = r.at(k, t, S, -r.thick-.05); s.block(x-.06, x+.06, y0, y1, z-.08, z+.05, 'teak', skip='bfu')


def returns(s, plan, z0, zt, paint):
    """the short walls where a hall steps in, towards the front and towards the rear"""
    lo, hi = min(q[1] for q in plan), max(q[1] for q in plan)
    for a, b in zip(plan, plan[1:]+plan[:1]):
        if abs(a[1]-b[1]) < 1e-6 and lo+.01 < a[1] < hi-.01: s.quad((a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], zt), (a[0], a[1], zt), paint)


def upper(s, r, S, half, z, paint, y=0., n=8):
    """what a cross wall has above its straight part: it follows the roof"""
    T = r.edge(half, -half, S, n, -.1, z+.005); s.add([(-half, y, z), (half, y, z)]+[(x, y, q) for x, q in T], [tuple(range(2+len(T)))], paint)


def rear_gable(s, r, S, y, half, z0, zt, wall, up, trim='gold', rows=()):
    """closed back of a hall: plain wall, a beam, a coloured gable with a few gilded bars. Drawn in a frame that looks to the rear."""
    s.wall(2*half, z0, zt, wall, x0=-half, rows=[z0+.4, *rows, zt-.5]); top = r.edge(half, -half, S, 12, -.1, zt+.005); s.add([(-half, y, zt), (half, y, zt)]+[(x, y, z) for x, z in top], [tuple(range(2+len(top)))], up)
    if trim: s.block(-half, half, y-.12, y, zt-.12, zt+.12, trim, skip='blr')


def sides(s, x, y0, y1, z0, zt, paint, bays, win, pil='white', pd=.12, br=None, r=None, S=None, back='red', rows=(), pw=.3):
    """long wall on both sides with windows in the middle of each bay, pilasters and brackets between them. win: dict(z, w, h, ...) or None"""
    L = y1-y0
    for _ in s.both():
        with s.put(at=(x, y0, 0), turn=90):
            c = [(i+.5)*L/bays for i in range(bays)]; H = [(q-win['w']/2, q+win['w']/2, win['z'], win['z']+win['h'], back, .14) for q in c] if win else []
            s.wall(L, z0, zt, paint, H, rows=[z0+.35, zt-.75, *rows], reveal=win.get('gold', 'gold') if win else None)
            if win:
                for q in c: p.window(s, q, win['z'], win['w'], win['h'], **{k: v for k, v in win.items() if k not in 'zwh'})
            for i in range(bays+1):
                q = min(max(i*L/bays, pw/2), L-pw/2)
                if pil: s.block(q-pw/2, q+pw/2, -pd, 0, z0, zt, pil, skip='bdu'); s.block(q-pw*.7, q+pw*.7, -pd*1.6, 0, zt-.9, zt-.72, pil, skip='bu')
                if br: a = r.under(x+pd, S)-.05; o = r.under(x+pd+br[0], S)-.06; p.bracket(s, q, a, br[0], br[1], -pd, br[2], fall=a-o)


# ---------------------------------------------------------------- VIHARN_L
def viharn_l(far=False):
    r = Roof([(0, 12.30, 3.0, 8.35, .035), (2.68, 8.02, 4.85, 6.10, .03), (4.55, 5.82, 6.75, 4.30, .03)], [Step(-13.55, -8.7, .82, .84), Step(-9.35, -4.2, .91, .92), Step(-5.05, 9.3, 1, 1), Step(8.6, 13.5, .90, .91)], 4.3)
    s = Shape('VIHARN_L', 11); f, m = r.steps[0], r.steps[2]; H = 1.2; plan = [(-4.6, -12.0), (4.6, -12.0), (4.6, -4.5), (5, -4.5), (5, 8.9), (4.6, 8.9), (4.6, 12.9), (-4.6, 12.9), (-4.6, 8.9), (-5, 8.9), (-5, -4.5), (-4.6, -4.5)]
    s.info = dict(walls=[10.0, 21.2], door=[0, -8.3], door_size=[1.6, 2.9], eaves=4.1, storeys=1)
    if far:
        cover_far(s, r, 'tile_burnt', horn=2.1, first='cream', shut=(0,)); hall_far(s, r, plan, H, -8.3, 5.3, 'white', 'gold', cols=[(2.0, 7.1), (4.35, 4.6)], cy=-11.6, win=(1.0, 2.0, 1.75, [(-4.5, 8.9, 5.0, 4)]), stair=(3.2, 1.55)); return s
    cover(s, r, (12, 7, 6), 'tile_burnt', dict(fins=23, two=True, paint='cream', trim='gold', horn=2.15, seg=(6, 4, 4)), dict(fins=18, horn=2.0, seg=(4, 3, 3), paint='gold_pale', crest=False, sides=3, under=False), dict(fins=0, horn=1.7, seg=(3, 2, 2), crest=False, sides=3, under=False),
          wall_x=[4.5, 4.55, 5.0, 4.6], crown=1.0, spikes=3, patch=2.1, gap=1.8, core=(-8.2, 12.8))
    soffit(s, r, f, f.y0, -11.6, bars=(.5, 1)); ceiling(s, r, f, -11.6, -8.3)
    s.rise(plan, [(.42, 0), (.42, .17), (.12, .40), (.12, .50), (.19, .55), (.19, .65), (.12, .70), (.12, .80), (.34, 1.02), (.34, H)], 'white', floor='step')
    # front: two tall columns, two short ones, the gilded fields between them
    for _ in s.both():
        p.column(s, 2.0, -11.6, H, 7.15, .27, 'gold', 'gold_deep', 'gold', foot=.18, bands=((.30, 'red'),)); p.column(s, 4.35, -11.6, H, 4.65, .25, 'gold', 'gold_deep', 'gold', foot=.18)
        p.rail(s, 2.36, 4.02, -11.7, H, .78, 'white', n=4)
        with s.put(at=(4.38, -11.3, 0), turn=90): p.rail(s, 0, 2.9, 0, H, .78, 'white', n=5)
        q = field(s, r, f, -11.6, 2.24, 4.62, 4.85, 'red'); p.foliage(s, q, 2.24, 4.62, 4.93, 7.9, -11.66, .40, mirror=False, limit=12, glass=('glass_green', 'glass_blue')); s.block(2.2, 4.66, -11.76, -11.5, 4.62, 4.87, 'gold', skip='blr'); p.pelmet(s, 2.24, 4.12, 4.62, .72, -11.68, n=10)
    q = field(s, r, f, -11.62, -2.2, 2.2, 7.42, 'red'); p.foliage(s, lambda x, z, u: q(x, z, u) and math.hypot(x, z-8.62) > .50+u*.9, -2.2, 2.2, 7.5, 11, -11.68, .44, limit=12, glass=('glass_green', 'glass_blue')); p.flower(s, 0, 8.62, -11.72, .56, 'gold', 'glass_green', 10)
    s.block(-2.3, 2.3, -11.84, -11.45, 7.1, 7.42, 'gold', skip='b'); p.pelmet(s, -1.76, 1.76, 7.1, 1.35, -11.68, n=16, lobes=3)
    # front wall with the great door
    with s.put(at=(0, -8.3, 0)):
        s.wall(9.2, H, 5.2, 'white', [(-.8, .8, H, H+2.9, 'red', .2), (-3.6, -2.7, 2.0, 3.7, 'red', .14), (2.7, 3.6, 2.0, 3.7, 'red', .14)], x0=-4.6, rows=[1.6, 4.4], reveal='gold'); upper(s, r, f, 4.6, 5.2, 'white')
        p.door(s, 0, H, 1.6, 2.9, head=1.5)
        for e in (-1, 1): p.window(s, e*3.15, 2.0, .9, 1.7, head=.7, buds=2)
    win = dict(z=2.0, w=1.0, h=1.75, head=.85); br = (1.35, 1.55, 'gold')
    sides(s, 5.0, -4.5, 8.9, H, 5.35, 'white', 4, win, br=br, r=r, S=m); sides(s, 4.6, -8.3, -4.5, H, 5.2, 'white', 1, win, br=br, r=r, S=r.steps[1]); sides(s, 4.6, 8.9, 12.9, H, 5.2, 'white', 1, win, br=br, r=r, S=r.steps[3])
    returns(s, plan, H, 5.2, 'white')
    ceiling(s, r, r.steps[3], 12.9, 13.48)
    with s.put(at=(0, 12.9, 0), turn=180): rear_gable(s, r, r.steps[3], 0, 4.6, H, 5.2, 'white', 'red')
    lie = p.stairs(s, 3.2, 1.55, H, 6, -12.34)
    for _ in s.both():
        with s.put(at=(1.73, -13.50, 0)): p.naga(s, 1.85, lie=lambda y: lie(-13.5+y), rail_run=1.25, body=.18)
    return s


def hall_far(s, r, plan, H, wy, zt, wall, trim, cols=(), cy=0, win=None, stair=None, plinth=None, gable='red', back=True, front=True, post=None):
    """walls, plinth, gable and dark openings of a hall seen from far away. win: (w, z, h, [(y0, y1, x, bays)])"""
    s.rise(plan, [(.38, 0), (.30, H)], plinth or wall); ys = sorted({q[1] for q in plan}); f, b = r.steps[0], r.steps[-1]
    for _ in s.both():
        for (x0, y0), (x1, y1) in zip(plan[1:], plan[2:]):
            if x0 > 0 and x0 == x1 and y1 > wy: s.quad((x0, max(y0, wy), H), (x0, y1, H), (x0, y1, zt), (x0, max(y0, wy), zt), wall, tone=.86)
    hw = max(q[0] for q in plan if abs(q[1]-min(ys)) < 1e-6); hb = max(q[0] for q in plan if abs(q[1]-max(ys)) < 1e-6)
    if front: s.quad((-hw, wy, H), (hw, wy, H), (hw, wy, zt), (-hw, wy, zt), 'mix', tone=.62 if cols else .9)
    returns(s, plan, H, zt, wall)
    if back:
        with s.put(at=(0, max(ys), 0), turn=180): s.add([(-hb, 0, H), (hb, 0, H), (hb, 0, zt), (-hb, 0, zt)], [(0, 1, 2, 3)], wall, .9); T = r.edge(hb, -hb, b, 2, 0., zt+.005); s.add([(-hb, 0, zt), (hb, 0, zt)]+[(x, 0, z) for x, z in T], [tuple(range(2+len(T)))], gable)
    if win:
        w, z, h, runs = win
        for y0, y1, x, n in runs:
            for _ in s.both():
                for i in range(n): c = y0+(i+.5)*(y1-y0)/n; s.quad((x+.05, c-w*.7, z-.1), (x+.05, c+w*.7, z-.1), (x+.05, c+w*.7, z+h+.3), (x+.05, c-w*.7, z+h+.3), 'mix', tone=.95)
    for x, z in cols:
        for _ in s.both(): s.quad((x-.28, cy, H), (x+.28, cy, H), (x+.28, cy, z), (x-.28, cy, z), post or trim)
    if cols:
        x0, z0 = cols[0]; T = r.edge(x0, -x0, f, 2, 0., z0+.005); s.add([(-x0, cy-.02, z0), (x0, cy-.02, z0)]+[(x, cy-.02, z) for x, z in T], [tuple(range(2+len(T)))], 'gilt', .8)
        for _ in s.both():
            if len(cols) > 1: x1, z1 = cols[1]; T = [(x1, r.under(x1, f, 0.)), (x0, r.under(x0, f, 0.))]; s.add([(x0, cy, z1), (x1, cy, z1)]+[(x, cy, z) for x, z in T], [tuple(range(2+len(T)))], 'gilt', .8)
    else: T = r.edge(hw, -hw, f, 6, 0., zt+.005); s.add([(-hw, wy, zt), (hw, wy, zt)]+[(x, wy, z) for x, z in T], [tuple(range(2+len(T)))], 'mix' if wall == 'teak' else 'gilt', .8)
    if stair: w, run = stair; y = min(ys)-.3; s.add([(-w/2, y-run, 0), (w/2, y-run, 0), (w/2, y, H), (-w/2, y, H)], [(0, 1, 2, 3)], 'step')


# ---------------------------------------------------------------- VIHARN_M
def viharn_m(far=False):
    r = Roof([(0, 10.0, 3.02, 6.25, .035), (2.7, 5.92, 5.25, 3.9, .03)], [Step(-9.75, -2.9, .87, .88), Step(-3.7, 6.6, 1, 1), Step(5.9, 9.7, .88, .89)], 3.9)
    s = Shape('VIHARN_M', 12); f, m = r.steps[0], r.steps[1]; H = .95; plan = [(-3.45, -8.35), (3.45, -8.35), (3.45, -3.1), (3.8, -3.1), (3.8, 6.2), (3.45, 6.2), (3.45, 9.1), (-3.45, 9.1), (-3.45, 6.2), (-3.8, 6.2), (-3.8, -3.1), (-3.45, -3.1)]
    s.info = dict(walls=[7.6, 14.7], door=[0, -5.6], door_size=[1.45, 2.5], side_door=[3.8, 4.6], eaves=3.75, storeys=1)
    if far:
        cover_far(s, r, 'tile_orange', 'gold', horn=1.85, split=(1, 1), first='tile_green', border='tile_green', border_w=.65); hall_far(s, r, plan, H, -5.6, 4.7, 'white', 'gold', cols=[(1.6, 5.4), (3.2, 4.0)], cy=-8.0, post='red', win=(.9, 1.6, 1.55, [(-3.1, 6.2, 3.8, 3)]), stair=(2.6, 1.2)); return s
    cover(s, r, (10, 7), 'tile_orange', dict(fins=20, two=True, paint='tile_green', trim='gold', horn=1.95, seg=(5, 4)), dict(fins=14, horn=1.8, seg=(4, 3), paint='gold', crest=False, sides=3, under=False), dict(fins=0, horn=1.5, seg=(3, 2), paint='gold', crest=False, sides=3, under=False), patch=2.4, gap=2.0,
          border='tile_green', border_w=.65, wall_x=[3.3, 3.8, 3.45], crown=.8, spikes=1, fascia='white', soffit='red_dark', face='white', cap='white', core=(-5.5, 9.0))
    soffit(s, r, f, f.y0, -8.0, bars=(.5, .95)); ceiling(s, r, f, -8.0, -5.6)
    s.rise(plan, [(.36, 0), (.36, .15), (.12, .32), (.12, .42), (.18, .46), (.18, .55), (.12, .60), (.30, .80), (.30, H)], 'white', floor='step')
    for _ in s.both():
        p.column(s, 1.6, -8.0, H, 5.45, .22, 'red', 'gold', 'gold', seg=7, foot=.15, bands=((.45, 'gold'),)); p.column(s, 3.2, -8.0, H, 4.05, .2, 'red', 'gold', 'gold', seg=7, foot=.15); p.rail(s, 1.9, 2.95, -8.05, H, .68, 'white', n=3)
        with s.put(at=(3.22, -7.7, 0), turn=90): p.rail(s, 0, 2.0, 0, H, .68, 'white', n=3)
        q = field(s, r, f, -8.0, 1.78, 3.4, 4.25, 'glass_blue'); p.foliage(s, q, 1.78, 3.4, 4.3, 6, -8.06, .32, mirror=False, limit=7); s.block(1.75, 3.42, -8.14, -7.9, 4.03, 4.27, 'gold', skip='blr'); p.pelmet(s, 1.8, 3.0, 4.03, .55, -8.07, n=8)
    q = field(s, r, f, -8.02, -1.78, 1.78, 5.72, 'glass_blue'); p.foliage(s, lambda x, z, u: q(x, z, u) and (abs(x) > .40+u*.7 or z > 7.6), -1.8, 1.8, 5.78, 9, -8.08, .38, limit=6)
    with s.put(at=(0, -8.02, 5.78)): p.crown(s, .85, 1.5, 0, .1, 'gold', 'red', True, 7, True)
    s.block(-1.85, 1.85, -8.2, -7.85, 5.44, 5.72, 'gold', skip='b'); p.pelmet(s, -1.4, 1.4, 5.44, 1.0, -8.07, n=14, lobes=3)
    with s.put(at=(0, -5.6, 0)):
        s.wall(6.9, H, 4.3, 'white', [(-.72, .72, H, H+2.5, 'red', .18), (-2.75, -2.0, 1.6, 3.0, 'red', .14), (2.0, 2.75, 1.6, 3.0, 'red', .14)], x0=-3.45, rows=[1.3, 3.8], reveal='gold'); upper(s, r, f, 3.45, 4.3, 'white')
        p.door(s, 0, H, 1.44, 2.5, head=1.2, rows=5)
        for e in (-1, 1): p.window(s, e*2.375, 1.6, .75, 1.4, head=.6, wfr=.08, leaves=3, buds=2)
    win = dict(z=1.6, w=.9, h=1.55, head=.75); br = (1.05, 1.25, 'gold')
    sides(s, 3.8, -3.1, 3.35, H, 4.85, 'white', 2, win, br=br, r=r, S=m); sides(s, 3.45, -5.6, -3.1, H, 4.6, 'white', 1, None, br=br, r=r, S=f); sides(s, 3.45, 6.2, 9.1, H, 4.6, 'white', 1, win, br=br, r=r, S=r.steps[2])
    # last bay of the middle: a window on the left, the side door on the right
    for side in (1, -1):
        with s.put(size=(side, 1, 1)):
            with s.put(at=(3.8, 3.35, 0), turn=90):
                if side > 0:
                    s.wall(2.85, H, 4.85, 'white', [(.95, 1.9, H, H+2.1, 'red', .16)], rows=[1.3, 4.1], reveal='gold'); p.door(s, 1.425, H, .95, 2.1, head=1.0, rows=2, posts=False, wfr=.13, leaves=4)
                    with s.put(at=(1.425, 0, 0)): p.stairs(s, 1.3, .95, H, 5, -.30, cw=.2)
                else: s.wall(2.85, H, 4.85, 'white', [(.975, 1.875, 1.6, 3.15, 'red', .14)], rows=[1.3, 4.1], reveal='gold'); p.window(s, 1.425, 1.6, .9, 1.55, head=.75)
                s.block(2.55, 2.85, -.12, 0, H, 4.85, 'white', skip='bdu')
    returns(s, plan, H, 4.6, 'white')
    ceiling(s, r, r.steps[2], 9.1, 9.68, n=1)
    with s.put(at=(0, 9.1, 0), turn=180): rear_gable(s, r, r.steps[2], 0, 3.45, H, 4.6, 'white', 'white')
    lie = p.stairs(s, 2.6, 1.2, H, 5, -8.65)
    for _ in s.both():
        with s.put(at=(1.43, -9.52, 0)): p.naga(s, 1.6, 'glass_green', 'gold_pale', lie=lambda y: lie(-9.52+y), rail_run=.98, body=.165)
    return s


# ---------------------------------------------------------------- UBOSOT
def ubosot(far=False):
    r = Roof([(0, 8.35, 2.2, 5.55, .035), (1.95, 5.27, 3.85, 3.75, .03)], [Step(-6.7, -1.4, .86, .87), Step(-2.2, 5.2, 1, 1), Step(4.5, 6.75, .87, .88)], 3.75)
    s = Shape('UBOSOT', 13); f, m = r.steps[0], r.steps[1]; H = .9; plan = [(-2.3, -5.3), (2.3, -5.3), (2.3, -1.7), (2.6, -1.7), (2.6, 4.7), (2.3, 4.7), (2.3, 6.1), (-2.3, 6.1), (-2.3, 4.7), (-2.6, 4.7), (-2.6, -1.7), (-2.3, -1.7)]
    s.info = dict(walls=[5.2, 11.4], door=[0, -5.3], door_size=[1.3, 2.5], eaves=3.6, storeys=1)
    if far:
        cover_far(s, r, 'tile_flame', 'gold', horn=1.6, tail=.8, split=(2, 1), first='gold_pale'); hall_far(s, r, plan, H, -5.3, 4.4, 'white', 'gold', win=(.7, 1.6, 1.5, [(-1.7, 4.7, 2.6, 3)]), stair=(1.7, 1.1), gable='gold'); s.quad((-.9, -5.42, H), (.9, -5.42, H), (.9, -5.42, 4.6), (-.9, -5.42, 4.6), 'gilt')
        for x, y in ((3.5, -6.1), (3.5, 6.2)):
            for _ in s.both(): s.quad((x-.27, y, 0), (x+.27, y, 0), (x+.2, y, 1.1), (x-.2, y, 1.1), 'white')
        return s
    cover(s, r, (10, 6), 'tile_flame', dict(fins=18, two=True, paint='gold_pale', trim='gold', horn=1.65, seg=(5, 4), tail=.85, comb=.11), dict(fins=11, horn=1.5, seg=(4, 3), paint='gold', crest=False, sides=3, tail=.8, comb=.11, under=False), dict(fins=0, horn=1.3, seg=(3, 2), paint='gold', crest=False, sides=3, tail=.75, under=False),
          wall_x=[2.3, 2.6, 2.3], crown=.7, spikes=4, patch=1.9, gap=1.3, core=(-5.2, 6.0))
    soffit(s, r, f, f.y0, -5.3, bars=(.05, .5, .95))
    s.rise(plan, [(.40, 0), (.40, .14), (.14, .32), (.14, .40), (.20, .45), (.20, .53), (.14, .58), (.30, .76), (.32, H)], 'white', floor='white')
    with s.put(at=(0, -5.3, 0)):
        s.wall(4.6, H, 4.2, 'white', [(-.65, .65, H, H+2.35, 'red_bright', .18)], x0=-2.3, rows=[1.25, 3.6], reveal='gold'); p.door(s, 0, H, 1.3, 2.35, head=1.15, leaf_paint='red_bright', rows=5)
        for _ in s.both():
            s.block(1.98, 2.3, -.14, 0, H, 4.2, 'gold', skip='bdu'); p.frame(s, 1.22, 1.78, 1.35, 3.3, 0, .07, 'gold', .05)
            p.tendrils(s, 1.22, 1.78, 1.35, 3.3, -.03, 'gold')
        [s.block(*sorted((e*.86, e*2.42)), -.16, 0, 4.2, 4.42, 'gold', skip='b') for e in (-1, 1)]
    q = field(s, r, f, -5.3, -2.25, 2.25, 4.42, 'white'); p.foliage(s, lambda x, z, u: q(x, z, u) and math.hypot(x, z-5.86) > .44+u*.8 and (abs(x) > .55+u*.6 or z > 5.4), -2.3, 2.3, 4.5, 8, -5.36, .30); p.flower(s, 0, 5.86, -5.4, .50, 'gold', 'glass_blue', 12)
    win = dict(z=1.6, w=.72, h=1.45, head=.75, wfr=.09); br = (.95, 1.15, 'gold')
    sides(s, 2.6, -1.7, 4.7, H, 4.4, 'white', 3, win, br=br, r=r, S=m, pil='gold', pd=.08, pw=.2); sides(s, 2.3, -5.3, -1.7, H, 4.2, 'white', 2, win, br=br, r=r, S=f, pil='gold', pd=.08, pw=.2); sides(s, 2.3, 4.7, 6.1, H, 4.2, 'white', 1, None, br=br, r=r, S=r.steps[2], pil='gold', pd=.08, pw=.2)
    returns(s, plan, H, 4.2, 'white')
    ceiling(s, r, r.steps[2], 6.1, 6.73)
    with s.put(at=(0, 6.1, 0), turn=180): rear_gable(s, r, r.steps[2], 0, 2.3, H, 4.2, 'white', 'white')
    lie = p.stairs(s, 1.7, 1.1, H, 5, -5.62)
    for _ in s.both():
        with s.put(at=(.98, -6.42, 0)): p.naga(s, 1.4, 'white', 'gold_pale', 'red', 'gold', lie=lambda y: lie(-6.42+y), rail_run=.88, body=.145, eye='gold')
        for x, y, a in ((3.55, -6.2, 45), (3.6, 0, 90), (3.55, 6.45, 135)): p.sema(s, x, y, a)
    return s


# ---------------------------------------------------------------- TEAK_HALL
def teak_hall(far=False):
    r = Roof([(0, 9.15, 2.95, 5.45, .045), (2.62, 5.08, 5.1, 3.25, .04)], [Step(-8.7, -4.7, .78, .80), Step(-5.5, -1.4, .89, .90), Step(-2.2, 6.4, 1, 1), Step(5.7, 8.75, .88, .89)], 3.25)
    s = Shape('TEAK_HALL', 14); f, m = r.steps[0], r.steps[2]; H = .75; plan = [(-3.2, -7.5), (3.2, -7.5), (3.2, -4.9), (3.55, -4.9), (3.55, -1.6), (3.95, -1.6), (3.95, 5.9), (3.5, 5.9), (3.5, 8.0), (-3.5, 8.0), (-3.5, 5.9), (-3.95, 5.9), (-3.95, -1.6), (-3.55, -1.6), (-3.55, -4.9), (-3.2, -4.9)]
    s.info = dict(walls=[7.9, 15.5], door=[0, -7.5], door_size=[1.5, 2.7], eaves=3.1, storeys=1)
    if far:
        cover_far(s, r, 'tile_dark', 'gold', horn=1.75, tail=1.3, split=(2, 1), up=.16, down=.30, comb=0); hall_far(s, r, plan, H, -7.5, 4.3, 'teak', 'teak_dark', plinth='white', gable='teak_dark', stair=(1.9, 1.0)); s.quad((-1.25, -7.75, H), (1.25, -7.75, H), (1.25, -7.75, 5.4), (-1.25, -7.75, 5.4), 'gilt'); return s
    gilt = dict(fins=0, paint='gold', trim='gold_deep', style='curl', fat=1.05)
    cover(s, r, (12, 8), 'tile_dark', dict(gilt, horn=1.8, seg=(6, 5), tail=1.2, up=.16, down=.34, band=('black', 14)), dict(gilt, horn=1.65, seg=(5, 4), tail=1.0, sides=3, crest=False, down=.28, under=False), dict(gilt, horn=1.4, seg=(3, 2), tail=.9, sides=3, crest=False, under=False),
          wall_x=[3.2, 3.55, 3.95, 3.5], fascia='teak_dark', soffit='teak_dark', rafter='teak_dark', face='teak_dark', cap='tile_dark', crown=1.0, spikes=1, old=.2, patch=2.4, gap=1.6, core=(-7.4, 7.9))
    soffit(s, r, f, f.y0, -7.5, 'teak_dark', 'black', None, bars=(.05, .5, .95))
    s.rise(plan, [(.40, 0), (.40, .16), (.16, .30), (.16, .42), (.30, .56), (.32, H)], 'white', floor='teak_light')
    def boards(x, y0, y1, zt, bays, S):
        """dark teak panels between posts, a lattice window in every bay"""
        L = y1-y0; w = L/bays; zt = min(zt, r.under(x+.13, S)+.03)                 # posts end under the tiles
        for _ in s.both():
            with s.put(at=(x, y0, 0), turn=90):
                H1 = [((i+.5)*w-.42, (i+.5)*w+.42, 1.75, 2.95, 'black', .12) for i in range(bays)]; s.wall(L, H, zt, 'teak', H1, rows=[1.15, 1.55, 3.2, 3.65], cols=[i*w for i in range(bays)])
                for z, h in ((H, .14), (1.5, .12), (3.12, .12), (min(3.62, zt-.22), .10)): s.block(0, L, -.07, 0, z, z+h, 'teak_dark', skip='blr')
                for i in range(bays):
                    c = (i+.5)*w; p.window(s, c, 1.75, .84, 1.2, lattice=True, head=0, sill=False, wfr=.07, gold='teak_light')
                    for e in (-1, 1):
                        a, b = sorted((c+e*.55, c+e*(w/2-.13)))
                        if b-a > .2: s.block(a+.06, b-.06, -.05, 0, 1.72, 3.0, 'teak_light', skip='bd', top=0)
                    s.block(c-w/2+.2, c+w/2-.2, -.045, 0, .98, 1.4, 'teak_light', skip='bd')
                for i in range(bays+1):
                    q = min(max(i*w, .13), L-.13); s.block(q-.13, q+.13, -.13, 0, H, zt, 'teak_dark', skip='bdu'); a = r.under(x+.13, S)-.05; o = r.under(x+1.1, S)-.06; p.bracket(s, q, a, .98, 1.15, -.13, 'gold_deep', fall=a-o)
    boards(3.95, -1.6, 5.9, 4.35, 4, m); boards(3.55, -4.9, -1.6, 4.25, 2, r.steps[1]); boards(3.2, -7.5, -4.9, 4.1, 1, f); boards(3.5, 5.9, 8.0, 4.2, 1, r.steps[3])
    with s.put(at=(0, -7.5, 0)):
        s.wall(6.4, H, 3.9, 'teak', [(-.75, .75, H, H+2.7, 'dark', .5), (1.45, 2.65, 1.5, 3.05, 'black', .12), (-2.65, -1.45, 1.5, 3.05, 'black', .12)], x0=-3.2, rows=[1.2, 3.3], reveal='gold_deep')
        for e in (-1, 1): p.window(s, e*2.05, 1.5, 1.2, 1.55, lattice=True, head=0, sill=False, wfr=.10); s.block(e*2.05-.7, e*2.05+.7, -.05, 0, .92, 1.36, 'gold_deep', skip='bd'); s.block(e*3.0-.16, e*3.0+.16, -.16, 0, H, 3.9, 'gold', skip='bdu'); s.block(e*1.08-.17, e*1.08+.17, -.24, 0, H, 5.4, 'gold', skip='bd')
        p.door(s, 0, H, 1.5, 2.7, head=1.6, deep=.5, posts=False, wfr=.14, leaf_paint='teak_dark', field='black'); s.block(-3.2, 3.2, -.10, 0, 3.75, 3.95, 'gold_deep', skip='blr')
    q = field(s, r, f, -7.5, -3.1, 3.1, 3.95, 'teak_dark', None)
    # the stepped frame of the gable (ม้าต่างไหม): beams, short posts, panels with a gilded flower
    for z, x in ((4.75, 2.35), (5.75, 1.75), (6.65, 1.2)):
        while r.under(x, f) < z+.24: x -= .05
        s.block(-x, x, -7.62, -7.5, z, z+.16, 'teak', skip='b')
        for a in (1.42, x-.1) if x > 1.6 else (x-.1,):
            for e in (-1, 1): s.block(e*a-.07, e*a+.07, -7.60, -7.5, z-.8, z, 'teak', skip='bdu')
    for x, z, u in ((1.78, 4.35, .28), (1.55, 5.33, .30), (0, 5.33+.92, .30), (.60, 6.24, .22), (0, 7.05, .22)):
        for e in ((-1, 1) if x else (1,)): s.block(e*x-u*1.15, e*x+u*1.15, -7.55, -7.5, z-u, z+u, 'red_dark', skip='bd'); p.flower(s, e*x, z, -7.58, u*.95, 'gold', 'glass_green', 8)
    returns(s, plan, H, 4.1, 'teak'); ceiling(s, r, r.steps[3], 8.0, 8.73, 'teak_dark')
    with s.put(at=(0, 8.0, 0), turn=180):
        rear_gable(s, r, r.steps[3], 0, 3.5, H, 4.1, 'teak', 'teak_dark', None)
        for x in (-3.37, -1.2, 1.2, 3.37): s.block(x-.13, x+.13, -.12, 0, H, 4.1, 'teak_dark', skip='bdu')
        for z in (1.5, 3.1, 4.05): s.block(-3.5, 3.5, -.08, 0, z, z+.13, 'teak_dark', skip='blr')
    lie = p.stairs(s, 1.9, 1.0, H, 4, -7.82, 'step_grey')
    for _ in s.both():
        with s.put(at=(1.08, -8.52, 0)): p.naga(s, 1.6, 'silver', 'white', 'red', 'silver', lie=lambda y: lie(-8.52+y), rail_run=.80, body=.16, eye='gold')
    return s
