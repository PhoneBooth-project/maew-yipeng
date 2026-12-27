"""small.py: scripture hall, open pavilion, monks' houses, bell tower, temple gate and temple wall"""
import math
import parts as p
import roofs as R
from halls import ceiling, cover, cover_far, field, soffit
from roofs import Roof, Step
from shape import Shape, TAU, lerp, rect, redent


# ---------------------------------------------------------------- HO_TRAI
def ho_trai(far=False):
    r = Roof([(0, 9.35, 1.85, 7.05, .04), (1.65, 6.82, 3.15, 5.70, .03)], [Step(-4.75, -1.7, .85, .86), Step(-2.4, 3.3, 1, 1), Step(2.6, 4.75, .86, .87)], 5.7)
    s = Shape('HO_TRAI', 21); f, m = r.steps[0], r.steps[1]; Z = 4.25; plan = rect(4.5, 7.4, .1); y0, y1 = -3.6, 3.8
    s.info = dict(walls=[4.5, 7.4], door=[0, -3.6], door_size=[1.0, 2.1], eaves=5.55, storeys=2)
    if far:
        cover_far(s, r, 'tile_brown', 'red', horn=1.45, tail=.7, split=(2, 1)); s.rise(plan, [(.45, 0), (.40, .5), (.02, .75), (.02, 3.4), (.35, 3.9), (.35, Z)], 'white', floor='red_dark'); u = rect(4.1, 5.6, 1.0); s.rise(u, [(0, Z), (0, 6.6)], 'mix', tone=.9)
        for _ in s.both(): s.quad((1.7, -3.4, Z), (2.05, -3.4, Z), (2.05, -3.4, 6.6), (1.7, -3.4, 6.6), 'gold'); [s.quad((2.32, q-.42, 1.45), (2.32, q+.42, 1.45), (2.32, q+.42, 3.05), (2.32, q-.42, 3.05), 'mix') for q in (-1.85, .1, 2.05)]
        T = r.edge(2.1, -2.1, f, 4, -.15, 6.35+.005); s.add([(-2.1, -3.45, 6.35), (2.1, -3.45, 6.35)]+[(x, -3.45, z) for x, z in T], [tuple(range(2+len(T)))], 'gilt', .85); s.quad((-.62, -3.75, .55), (.62, -3.75, .55), (.62, -3.75, 3.4), (-.62, -3.75, 3.4), 'mix'); return s
    cover(s, r, (8, 5), 'tile_brown', dict(fins=12, comb=.10, two=True, paint='red', trim='red', fin='red_bright', horn=1.5, seg=(5, 4), tail=.72, tail_paint='red'), dict(fins=7, comb=.10, fin='red_bright', horn=1.4, seg=(3, 2), paint='red', trim='red', crest=False, sides=3, tail=.68, under=False), dict(fins=0, horn=1.2, seg=(3, 2), paint='red', trim='red', crest=False, sides=3, tail=.62, under=False),
          wall_x=[2.0, 2.05, 2.0], patch=2.2, crown=.6, spikes=1, gap=1.7, core=(-1.9, 3.9))
    soffit(s, r, f, f.y0, -3.45, bars=(.5, .95)); ceiling(s, r, f, -3.45, -1.95, n=1)
    # lower floor: white stucco with heavy mouldings, blind panels of foliage, small windows
    s.rise(plan, [(.45, 0), (.45, .18), (.36, .24), (.16, .50), (.16, .60), (.22, .66), (.22, .74), (.05, .92), (0, 1.0)], 'white'); s.rise(plan, [(0, 3.25), (.06, 3.32), (.06, 3.42), (.14, 3.5), (.30, 3.78), (.36, 3.84), (.36, 4.05), (.26, 4.1), (.26, Z)], 'white', floor='teak')
    with s.put(at=(0, y0, 0)):
        s.wall(4.5, 1.0, 3.25, 'white', [(-.5, .5, 1.0, 2.55, 'red', .18)], x0=-2.25, rows=[1.4, 2.9]); p.door(s, 0, .55, 1.0, 2.0, deep=.1, head=.52, posts=False, rows=3, gold='stucco', leaf_paint='red', wfr=.13, leaves=5)
        for e in (-1, 1): p.frame(s, e*1.45-.38, e*1.45+.38, 1.3, 2.95, 0, .08, 'stucco'); p.tendrils(s, e*1.45-.40, e*1.45+.40, 1.28, 2.97, -.03)
    with s.put(at=(0, y1, 0), turn=180): s.wall(4.5, 1.0, 3.25, 'white', x0=-2.25, rows=[1.4, 2.9]); p.frame(s, -.8, .8, 1.3, 2.95, 0, .08, 'stucco')
    for _ in s.both():
        with s.put(at=(2.25, y0, 0), turn=90):
            s.wall(7.4, 1.0, 3.25, 'white', [(q-.32, q+.32, 1.55, 2.7, 'red', .16) for q in (1.75, 3.7, 5.65)], rows=[1.4, 2.9])
            for q in (1.75, 3.7, 5.65): p.window(s, q, 1.55, .64, 1.15, head=.45, gold='stucco', wfr=.08, leaves=0)
            for q in (.74, 6.66): p.tendrils(s, q-.38, q+.38, 1.45, 2.85, -.025, waves=2)
            for q in (.15, 7.25): s.block(q-.15, q+.15, -.08, 0, 1.0, 3.25, 'white', skip='bdu')
    # upper floor: lacquered boards with gilded flowers behind an open veranda
    for _ in s.both():
        with s.put(at=(2.05, -1.9, 0), turn=90):
            s.wall(5.6, Z, 6.62, 'red', rows=[4.8, 5.75], cols=[1.4, 2.8, 4.2])
            for z in (Z, 4.86, 5.8): s.block(0, 5.6, -.06, 0, z, z+.10, 'red_dark', skip='blr')
            for i in range(5): q = min(max(i*1.4, .09), 5.51); s.block(q-.09, q+.09, -.10, 0, Z, 6.62, 'red_dark', skip='bdu'); a = r.under(2.15, m)-.05; o = r.under(3.0, m)-.06; p.bracket(s, q, a, .85, 1.0, -.10, 'gold', fall=a-o)
            for i in range(4): p.flower(s, .7+1.4*i, 5.34, -.02, .34, 'gold', 'glass_green', 6); s.add([(.7+1.4*i-.42, -.02, 4.56), (.7+1.4*i, -.03, 4.44), (.7+1.4*i+.42, -.02, 4.56), (.7+1.4*i, -.03, 4.68)], [(0, 1, 2, 3)], 'gold')
        p.column(s, 1.9, -3.3, Z, 6.12, .15, 'gold', 'gold_deep', seg=6); p.column(s, .75, -3.3, Z, 6.3, .13, 'gold', 'gold_deep', seg=6); s.quad((0, -1.95, Z), (2.05, -1.95, Z), (2.05, -1.95, 7.2), (0, -1.95, 7.9), 'red', tone=.8)
        with s.put(at=(2.08, -3.3, 0), turn=90): s.block(0, 1.4, -.05, .05, Z+.72, Z+.82, 'red', skip='lr'); s.block(0, 1.4, -.03, .03, Z, Z+.66, 'red_dark', skip='lrud'); [p.flower(s, .35+.7*i, Z+.36, -.05, .17, 'gold', None, 5) for i in range(2)]
        s.block(.88, 1.78, -3.36, -3.26, Z+.72, Z+.82, 'red', skip='lr'); s.block(.88, 1.78, -3.34, -3.28, Z, Z+.66, 'red_dark', skip='lrud'); p.flower(s, 1.33, Z+.36, -3.36, .18, 'gold', None, 6); p.pelmet(s, .86, 1.8, 6.14, .42, -3.36, n=8, top=.06)
    s.quad((-.42, -1.98, Z), (.42, -1.98, Z), (.42, -1.98, 6.15), (-.42, -1.98, 6.15), 'dark'); p.frame(s, -.42, .42, Z, 6.15, -1.97, .1, 'gold', .06, 'lrt'); p.pelmet(s, -.64, .64, 6.3, .5, -3.36, n=8); s.block(-1.58, 1.58, -3.42, -3.2, 6.24, 6.42, 'gold', skip='b')
    q = field(s, r, f, -3.32, -1.55, 1.55, 6.42, 'red_dark', 'gold', .09); p.foliage(s, q, -2, 2, 6.46, 9, -3.38, .27, limit=5); p.stairs(s, 1.3, .8, .55, 3, y0-.42, 'step_grey', 'white', cw=.2)
    ceiling(s, r, r.steps[2], 4.0, 4.73, n=1)
    with s.put(at=(0, 4.0, 0), turn=180): T = r.edge(2.05, -2.05, r.steps[2], 8, -.12, Z+.005); s.add([(-2.05, 0, Z), (2.05, 0, Z)]+[(x, 0, z) for x, z in T], [tuple(range(2+len(T)))], 'red'); s.block(-2.05, 2.05, -.06, 0, 5.8, 5.92, 'red_dark', skip='blr'); [p.flower(s, x, 5.2, -.03, .4, 'gold', 'glass_green', 6) for x in (-1.1, 0, 1.1)]
    return s


# ---------------------------------------------------------------- SALA
def sala(far=False):
    r = Roof([(0, 5.15, 2.35, 3.62, .035), (2.12, 3.40, 4.3, 2.42, .03)], [Step(-5.85, -3.3, .88, .88), Step(-4.0, 4.0, 1, 1), Step(3.3, 5.85, .88, .88)], 2.42, .12)
    s = Shape('SALA', 22); s.info = dict(walls=[6.8, 9.8], door=[0, -4.9], open=True, eaves=2.3, storeys=1); Y = (-4.75, -2.4, 0, 2.4, 4.75)
    if far:
        cover_far(s, r, 'tile_brown', 'gold', horn=.8, tail=.55, split=(1, 1), up=.05, down=.17, comb=0); s.rise(rect(7.44, 10.64), [(0, 0), (0, .37)], 'white', floor='step')
        for y in Y:
            for _ in s.both(): s.quad((3.01, y, .37), (3.29, y, .37), (3.29, y, 2.7), (3.01, y, 2.7), 'red'); s.quad((3.15, y-.14, .37), (3.15, y+.14, .37), (3.15, y+.14, 2.7), (3.15, y-.14, 2.7), 'red')
        for _ in s.both(): s.quad((3.2, -4.75, 1.0), (3.2, 4.75, 1.0), (3.2, 4.75, 1.13), (3.2, -4.75, 1.13), 'red'); s.quad((3.2, -4.75, .55), (3.2, 4.75, .55), (3.2, 4.75, .65), (3.2, -4.75, .65), 'red'); s.quad((3.2, -4.9, 2.55), (3.2, 4.9, 2.55), (3.2, 4.9, 2.85), (3.2, -4.9, 2.85), 'teak_dark')
        for t in (0, 180):
            with s.put(turn=t): T = r.edge(2.9, -2.9, r.steps[0], 8, .02, 2.62+.005); s.add([(-2.95, -5.0, 2.62), (-1.95, -5.0, 2.79), (1.95, -5.0, 2.79), (2.95, -5.0, 2.62)]+[(x, -5.0, z) for x, z in T], [tuple(range(4+len(T)))], 'gilt', .7); s.quad((-3.1, -4.8, 2.43), (3.1, -4.8, 2.43), (3.1, -4.8, 2.62), (-3.1, -4.8, 2.62), 'teak_dark')
        return s
    look = dict(fins=8, comb=.09, horn=.85, seg=(3, 3), tail=.55, paint='gold', trim='gold_deep', up=.09, down=.17, thick=.09, under=False); cover(s, r, (6, 5), 'tile_brown', look, dict(look, fins=0, sides=3, seg=(2, 2), crest=False), dict(look, fins=0, sides=3, crest=False), patch=2.6, gap=0, wall_x=[None]*3, crown=None, fascia='red_dark', face='red')
    s.rise(rect(7.0, 10.2), [(.30, 0), (.30, .10), (.12, .16), (.12, .26), (.2, .3), (.2, .38)], 'white', floor='step')
    for S in r.steps: ceiling(s, r, S, S.y0+.1, S.y1-.1, 'teak_light', 1, 1., 1.0, (.42,) if S.y1-S.y0 > 5 else ())   # the open roof is seen from below
    for _ in s.both():
        for y in Y: p.column(s, 3.15, y, .38, 2.42, .13, 'red', 'gold_deep', 'gold', square=True, k=.8); s.beam((0, y, 2.52), (3.1, y, 2.52), .16, .18, 'teak_dark', skip='ab')
        s.block(3.06, 3.24, -4.85, 4.85, 2.40, 2.55, 'teak_dark', skip='fbu')
        with s.put(at=(3.15, -4.75, 0), turn=90): s.block(0, 9.5, -.05, .05, 1.02, 1.12, 'red', skip='lr'); s.block(0, 9.5, -.04, .04, .56, .64, 'red', skip='lr'); [s.block(q-.03, q+.03, -.03, .03, .64, 1.02, 'gold_deep', skip='udr') for q in [.68+i*1.36 for i in range(7)]]
    for t in (0, 180):
        with s.put(turn=t):
            q = field(s, r, r.steps[0], -5.0, -2.5, 2.5, 3.20, 'red', 'gold', .08, -.12); p.foliage(s, lambda x, z, u: q(x, z, u) and math.hypot(x, z-3.86) > .42+u*.6, -2.6, 2.6, 3.3, 5, -5.06, .30, limit=2); p.flower(s, 0, 3.86, -5.08, .42, 'gold', 'glass_green', 8); p.pelmet(s, -2.95, 2.95, 2.98, .42, -5.0, n=10, lobes=3); s.block(-2.75, 2.75, -5.08, -4.9, 2.98, 3.20, 'gold', skip='lr')
    p.stairs(s, 2.0, .5, .38, 2, -5.3, 'step', cheeks=False); return s


# ---------------------------------------------------------------- KUTI
def kuti_l(far=False):
    r = Roof([(0, 7.35, 2.9, 5.95, .02), (2.65, 5.72, 5.75, 4.55, .02)], [Step(-8.6, 8.6, 1, 1)], 4.55, .14); g = Roof([(0, 6.35, 2.45, 4.75, .035)], [Step(-9.0, -4, 1, 1)], 4.75, .12)
    s = Shape('KUTI_L', 23); s.info = dict(walls=[9.4, 15.0], door=[0, -7.5], door_size=[1.8, 2.2], eaves=4.4, storeys=2); W, Y0, Y1, F = 4.7, -7.5, 7.5, 2.85
    if far:
        cover_far(s, r, 'tile_brown', 'white', horn=0, tail=0, split=(1, 1), down=.2); cover_far(s, g, 'tile_brown', 'gold', horn=.8, tail=.45, split=(1,), rear=False, down=.2); s.rise(rect(2*W, 15), [(.1, 0), (0, .3), (0, F)], 'white'); s.rise(rect(2*W-.3, 14.6), [(0, F), (0, 5.2)], 'teak_light')
        for _ in s.both():
            for i in range(5): c = Y0+(i+.5)*3; s.quad((W+.03, c-.6, .9), (W+.03, c+.6, .9), (W+.03, c+.6, 2.1), (W+.03, c-.6, 2.1), 'teak_dark'); s.quad((W-.10, c-.6, 3.6), (W-.10, c+.6, 3.6), (W-.10, c+.6, 4.8), (W-.10, c-.6, 4.8), 'teak_dark')
            s.quad((2.1, -8.6, 0), (2.4, -8.6, 0), (2.4, -8.6, 4.7), (2.1, -8.6, 4.7), 'white')
        s.quad((-2.4, -8.6, 2.7), (2.4, -8.6, 2.7), (2.4, -8.6, 3.7), (-2.4, -8.6, 3.7), 'teak'); s.add([(-2.4, -8.6, 4.65), (2.4, -8.6, 4.65), (0, -8.6, 6.2)], [(0, 1, 2)], 'gilt'); s.quad((-1.0, -7.56, .3), (1.0, -7.56, .3), (1.0, -7.56, 2.5), (-1.0, -7.56, 2.5), 'teak_dark'); [s.quad((e*3.3-.7, -7.56, .9), (e*3.3+.7, -7.56, .9), (e*3.3+.7, -7.56, 2.2), (e*3.3-.7, -7.56, 2.2), 'teak_dark') for e in (-1, 1)]
        for t, q in ((0, Y0), (180, Y1)):
            with s.put(at=(0, q if t else q, 0), turn=t): T = r.edge(W, -W, r.steps[0], 4, -.1, 5.0+.005); s.add([(-W, 0, 5.0), (W, 0, 5.0)]+[(x, 0, z) for x, z in T], [tuple(range(2+len(T)))], 'teak')
        return s
    cover(s, r, (5, 5), 'tile_brown', dict(fins=0, horn=0, tail=.35, seg=(2, 2), paint='white', trim='white', crest=False, sides=3, down=.2, under=False), patch=4.4, gap=0, wall_x=[W-.1], fascia='teak_dark', soffit='teak', core=(-7.3, 7.3))
    cover(s, g, (6,), 'tile_brown', dict(fins=6, horn=.85, tail=.5, seg=(4,), paint='gold', trim='gold_deep', crest=False, down=.2), dict(fins=0, horn=0, tail=.01, seg=(1,), sides=3, crest=False), patch=2.6, gap=0, wall_x=[None], fascia='red_dark')
    ceiling(s, r, r.steps[0], -8.55, -7.3, 'teak'); ceiling(s, r, r.steps[0], 7.3, 8.55, 'teak'); ceiling(s, g, g.steps[0], -8.95, -7.4, 'red_dark')
    s.rise(rect(2*W, 15), [(.12, 0), (.12, .22), (0, .28)], 'stone')
    for _ in s.both():
        with s.put(at=(W, Y0, 0), turn=90):
            s.wall(15, .28, F, 'white', rows=[.6, F-.5], cols=[5, 10]); s.block(0, 15, -.10, .1, F-.10, F+.10, 'teak_dark', skip='blr')
            with s.put(at=(0, .15, 0)): s.wall(15, F, 4.88, 'teak_light', cols=[3*i for i in range(6)])
            for i in range(5):
                c = (i+.5)*3
                for z, y in ((.95, 0), (3.55, .15)):
                    pane(s, c-.6, c+.6, z, z+1.2, y)
                    if y == 0: s.add([(c-1.25, 0, z+1.46), (c-1.25, -.42, z+1.30), (c+1.25, -.42, z+1.30), (c+1.25, 0, z+1.46), (c-1.25, -.42, z+1.24), (c+1.25, -.42, z+1.24)], [(0, 1, 2, 3), (1, 4, 5, 2)], 'tile_brown')      # small tiled canopy
                    for e in (-1, 1): s.quad((c+e*.93-.27, y-.09, z-.02), (c+e*.93+.27, y-.09, z-.02), (c+e*.93+.27, y-.09, z+1.22), (c+e*.93-.27, y-.09, z+1.22), 'teak')
                    None
    for t, y in ((0, Y0), (180, Y1)):
        with s.put(at=(0, y, 0), turn=t):
            dr = [(-.9, .9, .28, 2.4, 'teak_dark', .15)] if t == 0 else []; s.wall(2*W, .28, F, 'white', dr, x0=-W, rows=[.6, F-.5]); s.block(-W, W, -.1, .1, F-.10, F+.10, 'teak_dark', skip='blr')
            with s.put(at=(0, .15, 0)): T = r.edge(W-.15, -W+.15, r.steps[0], 6, -.1, 4.88+.005); s.wall(2*W-.3, F, 4.88, 'teak_light', x0=-W+.15, cols=[-1.6, 1.6]); pane(s, -.8, .8, F+.05, 4.75, 0) if t == 0 else None; s.add([(-W+.15, 0, 4.88), (W-.15, 0, 4.88)]+[(x, 0, max(4.88, z)) for x, z in T], [tuple(range(2+len(T)))], 'teak')
            for e in (-1, 1): pane(s, e*3.3-.6, e*3.3+.6, .95, 2.15, 0); pane(s, e*3.3-.6, e*3.3+.6, 3.55, 4.75, .15)
            for i in range(5): s.quad((-4.0+i*2-.05, .1, 4.88), (-4.0+i*2+.05, .1, 4.88), (-4.0+i*2+.05, .1, r.under(abs(-4+i*2)+.05, r.steps[0])), (-4.0+i*2-.05, .1, r.under(abs(-4+i*2)+.05, r.steps[0])), 'teak_dark')
            if t == 0: p.frame(s, -.9, .9, .28, 2.4, 0, .1, 'teak', .07, 'lrt')
    # front balcony on four posts under its own Lanna gable
    s.block(-2.4, 2.4, -8.7, Y0, F-.18, F, 'teak_dark', skip='b'); s.block(-2.6, 2.6, -8.85, Y0-.1, 0, .16, 'stone', skip='bd')
    for _ in s.both():
        p.column(s, 2.2, -8.5, .16, F-.18, .15, 'white', 'white', 'white', seg=6, k=.6); p.column(s, 2.2, -8.5, F, 4.75, .11, 'teak', 'teak_dark', 'gold', seg=6, k=.6)
        with s.put(at=(2.3, -8.6, 0), turn=90): s.block(0, 1.2, -.04, .04, F+.78, F+.86, 'teak', skip='lr'); s.block(0, 1.2, -.02, .02, F+.1, F+.70, 'teak_light', skip='lrdu')
    s.block(-2.3, 2.3, -8.64, -8.56, F+.78, F+.86, 'teak', skip='lr'); [s.block(-2.0+i*.5-.05, -2.0+i*.5+.05, -8.62, -8.58, F, F+.78, 'teak_light', skip='udb') for i in range(9)]
    q = field(s, g, g.steps[0], -8.45, -2.25, 2.25, 4.78, 'red', 'gold', .08, -.1); p.flower(s, 0, 5.28, -8.52, .36, 'gold', 'glass_green', 8); [p.scroll(s, e*.88, 5.06, -8.51, .22, -e, -1.57, 'gold', 5, 5) for e in (-1, 1)]; s.block(-2.35, 2.35, -8.54, -8.4, 4.6, 4.8, 'gold_deep', skip='blr'); return s


def pane(s, x0, x1, z0, z1, y, w=.08):
    """plain window of a monks' house: dark glass in a teak frame, one bar"""
    q = (x0+x1)/2; s.quad((x0-w, y-.03, z0-w), (x1+w, y-.03, z0-w), (x1+w, y-.03, z1+w), (x0-w, y-.03, z1+w), 'teak_dark'); s.quad((x0, y-.045, z0), (x1, y-.045, z0), (x1, y-.045, z1), (x0, y-.045, z1), 'pane', shade=(1.1, 1.1, .7, .7)); s.quad((q-.03, y-.06, z0), (q+.03, y-.06, z0), (q+.03, y-.06, z1), (q-.03, y-.06, z1), 'teak_dark')


def kuti_s(far=False):
    r = Roof([(0, 4.45, 2.05, 3.12, .03), (1.85, 2.95, 3.85, 2.12, .025)], [Step(-4.8, -2.2, .84, .86), Step(-2.9, 4.8, 1, 1)], 2.12, .12)
    s = Shape('KUTI_S', 24); s.info = dict(walls=[5.8, 6.6], door=[0, -2.4], door_size=[1.1, 2.0], eaves=2.0, storeys=1); W = 2.9
    if far:
        cover_far(s, r, 'tile_brown', 'teak', horn=.55, tail=.42, split=(2, 2), up=.05, down=.17, comb=0); s.rise(rect(2*W, 6.6, .9), [(.1, 0), (0, .3), (0, 2.4)], 'cream'); s.block(-2.45, 2.45, -4.3, -2.4, 0, .3, 'stone', skip='bd')
        for _ in s.both():
            for c in (-.7, 2.4): s.quad((W+.03, c-.5, 1.0), (W+.03, c+.5, 1.0), (W+.03, c+.5, 2.0), (W+.03, c-.5, 2.0), 'teak_dark')
            s.quad((2.13, -4.15, .3), (2.37, -4.15, .3), (2.37, -4.15, 2.6), (2.13, -4.15, 2.6), 'teak'); s.quad((2.25, -4.27, .3), (2.25, -4.03, .3), (2.25, -4.03, 2.6), (2.25, -4.27, 2.6), 'teak'); s.quad((2.25, -4.1, .94), (2.25, -2.4, .94), (2.25, -2.4, 1.04), (2.25, -4.1, 1.04), 'teak'); [s.quad((2.25, q-.04, .3), (2.25, q+.04, .3), (2.25, q+.04, .95), (2.25, q-.04, .95), 'teak_light') for q in (-3.8, -3.4, -3.0, -2.6)]; s.quad((2.25, -4.1, 2.42), (2.25, -2.4, 2.42), (2.25, -2.4, 2.66), (2.25, -4.1, 2.66), 'teak_dark')
        s.quad((-.6, -2.45, .3), (.6, -2.45, .3), (.6, -2.45, 2.2), (-.6, -2.45, 2.2), 'teak_dark')
        for t, y, S in ((0, -4.2, r.steps[0]), (180, 4.2, r.steps[1])):
            with s.put(at=(0, y, 0), turn=t): T = r.edge(2.4, -2.4, S, 4, -.1, 2.55+.005); s.add([(-2.4, 0, 2.55), (2.4, 0, 2.55)]+[(x, 0, z) for x, z in T], [tuple(range(2+len(T)))], 'teak')
        return s
    cover(s, r, (7, 6), 'tile_brown', dict(fins=6, horn=.6, tail=.42, seg=(3, 3), paint='teak', trim='teak_dark', fin='teak', crest=False, up=.09, down=.17, tail_paint='gold_deep'), dict(fins=0, horn=.5, tail=.36, seg=(3, 2), paint='teak', trim='teak_dark', crest=False, sides=3, up=.09, down=.17), patch=2.0, gap=0, wall_x=[None, W], fascia='teak_dark', soffit='teak', face='teak_dark', cap='tile_dark', core=(-2.3, 4.1))
    s.rise(rect(2*W, 6.6, .9), [(.14, 0), (.14, .2), (0, .3)], 'stone'); s.rise(rect(4.9, 1.9, -3.35), [(.0, 0), (0, .3)], 'stone', floor='step')
    for _ in s.both():
        with s.put(at=(W, -2.4, 0), turn=90):
            s.wall(6.6, .3, 2.4, 'cream', [(c-.5, c+.5, .98, 2.02, 'pane', .1) for c in (1.6, 4.9)], rows=[.65], cols=[3.3])
            for c in (1.6, 4.9):
                p.frame(s, c-.5, c+.5, .98, 2.02, 0, .07, 'teak_dark', .05); s.quad((c-.03, .05, .98), (c+.03, .05, .98), (c+.03, .05, 2.02), (c-.03, .05, 2.02), 'teak')
                for e in (-1, 1): s.block(c+e*.80-.23, c+e*.80+.23, -.07, 0, .95, 2.05, 'teak', skip='bdu')
        p.column(s, 2.25, -4.15, .3, 2.30, .11, 'teak', 'teak_dark', 'teak_dark', seg=6, k=.6); s.block(2.17, 2.33, -4.2, -2.4, 2.26, 2.40, 'teak_dark', skip='b')
        with s.put(at=(2.25, -4.1, 0), turn=90): s.block(0, 1.6, -.04, .04, .95, 1.03, 'teak', skip='lr'); [s.block(q-.03, q+.03, -.02, .02, .3, .95, 'teak_light', skip='ud') for q in (.25, .65, 1.05, 1.45)]
    with s.put(at=(0, -2.4, 0)):
        T = r.edge(W, -W, r.steps[1], 6, -.1, 2.4+.005); s.wall(2*W, .3, 2.4, 'cream', [(-.55, .55, .3, 2.3, 'teak_dark', .12), (1.4, 2.2, 1.1, 2.0, 'pane', .1), (-2.2, -1.4, 1.1, 2.0, 'pane', .1)], x0=-W, rows=[.65]); s.add([(-W, 0, 2.4), (W, 0, 2.4)]+[(x, 0, z) for x, z in T], [tuple(range(2+len(T)))], 'teak'); p.frame(s, -.55, .55, .3, 2.3, 0, .1, 'teak', .07, 'lrt'); [p.frame(s, a, a+.8, 1.1, 2.0, 0, .07, 'teak_dark', .05, edge=False) for a in (1.4, -2.2)]
    q = field(s, r, r.steps[0], -4.2, -2.35, 2.35, 2.40, 'teak_light', 'teak_dark', .08, -.1); p.flower(s, 0, 3.18, -4.26, .30, 'gold', 'glass_green', 8); s.block(-2.4, 2.4, -4.28, -4.12, 2.28, 2.46, 'teak_dark', skip='blr'); [s.block(x-.03, x+.03, -4.25, -4.2, 2.46, r.under(abs(x), r.steps[0])-.1, 'teak_dark', skip='bdu') for x in (-1.5, -.9, .9, 1.5)]
    with s.put(at=(0, 4.2, 0), turn=180): T = r.edge(W, -W, r.steps[1], 6, -.1, 2.4+.005); s.wall(2*W, .3, 2.4, 'cream', x0=-W, rows=[.65]); s.add([(-W, 0, 2.4), (W, 0, 2.4)]+[(x, 0, z) for x, z in T], [tuple(range(2+len(T)))], 'teak'); s.block(-W, W, -.08, 0, 2.3, 2.44, 'teak_dark', skip='blr')
    ceiling(s, r, r.steps[0], -4.75, -2.4, 'teak'); ceiling(s, r, r.steps[1], 4.2, 4.75, 'teak'); ceiling(s, r, r.steps[1], -2.85, -2.4, 'teak', n=1)
    p.stairs(s, 1.5, .4, .3, 2, -4.3, 'step_grey', cheeks=False); return s


# ---------------------------------------------------------------- roofs with four sides
def tent(s, prof, rows, paint, z=0., old=.12, hip='white', hook=.5, gold='gold', soffit='red_dark', thick=.12, wall=0.):
    """four-sided roof with hollow slopes: prof = [(half width, height)] from the top down, hips with a white rib and a small tail at every corner"""
    n = len(prof)-1
    def at(t): i = min(int(t*n), n-1); u = t*n-i; return lerp(prof[i], prof[i+1], u)
    for k in range(4):
        with s.put(at=(0, 0, z), turn=90*k):
            v, f, T, G = [], [], [], []
            for j in range(rows):
                a, b = at(max(0, (j-.2)/rows)), at((j+1)/rows); m = max(1, round(b[0]*2/1.5)); o = s.rng.uniform(-.2, .2)
                for i in range(m):
                    p0, p1 = (i+(o if 0 < i else 0))/m*2-1, (i+1+(o if i+1 < m else 0))/m*2-1; q = len(v); t = s.rng.gauss(1, .06)*(1-old*s.rng.random()); v += [(b[0]*p0, -b[0]-.012, b[1]+.02), (b[0]*p1, -b[0]-.012, b[1]+.02), (a[0]*p1, -a[0]+.012, a[1]-.015), (a[0]*p0, -a[0]+.012, a[1]-.015)]; f.append((q, q+1, q+2, q+3)); T.append((t, t, t)); G.append((1.07, 1.07, .7, .7))
            s.add(v, f, paint, T, shade=G); h, w = prof[-1]; s.quad((-h, -h, w-thick), (h, -h, w-thick), (h, -h, w+.02), (-h, -h, w+.02), 'red'); s.quad((-wall, -wall, w-thick), (wall, -wall, w-thick), (h, -h, w-thick), (-h, -h, w-thick), soffit)
            m = 4; P = [at(j/m) for j in range(m+1)]; s.tube([(q[0], -q[0], q[1]+.04) for q in P], .075, hip, sides=4, side=(1, 1, 0), ends='b')
            if hook: a, b = P[-2], P[-1]; s.tube([(b[0], -b[0], b[1]+.04), (b[0]+.16*hook, -b[0]-.16*hook, b[1]+.10*hook), (b[0]+.26*hook, -b[0]-.26*hook, b[1]+.42*hook), (b[0]+.22*hook, -b[0]-.22*hook, b[1]+.72*hook), (b[0]+.32*hook, -b[0]-.32*hook, b[1]+1.1*hook)], [.09*hook*1.6, .12*hook*1.6, .09*hook*1.6, .055*hook*1.6, 0], gold, sides=4, side=(1, 1, 0))


def tent_far(s, prof, paint, z=0., split=2):
    n = len(prof)-1; idx = [round(i*n/split) for i in range(split+1)]; s.loft([[(-prof[i][0], -prof[i][0], z+prof[i][1]), (prof[i][0], -prof[i][0], z+prof[i][1]), (prof[i][0], prof[i][0], z+prof[i][1]), (-prof[i][0], prof[i][0], z+prof[i][1])] for i in reversed(idx)], paint, tone=.86)


def hollow(w0, z0, w1, z1, sag=.10, n=5):
    """profile of a hollow slope from (w0, z0) at the top to (w1, z1) at the eave"""
    return [(w0+(w1-w0)*t, z0+(z1-z0)*t-sag*4*t*(1-t)) for t in (i/n for i in range(n+1))]


# ---------------------------------------------------------------- BELL_TOWER
def bell_tower(far=False):
    s = Shape('BELL_TOWER', 25); s.info = dict(walls=[3.0, 3.0], door=None, eaves=5.5, storeys=2, open=True); plan = redent(1.5, [.14]); F = 3.5; lo, hi = hollow(1.05, 6.75, 2.38, 5.55, .12), hollow(.12, 7.95, 1.12, 7.0, .08, 3)
    if far:
        s.rise(rect(3.0, 3.0), [(.42, 0), (.37, .22), (.13, .5), (.03, .86), (0, 2.8), (.34, 3.24), (.34, F)], 'white', floor='step'); tent_far(s, [(a+.03, b+.04) for a, b in lo], 'tile_red'); tent_far(s, [(a+.05, b+.05) for a, b in hi], 'tile_red', split=1); s.rise(rect(2.0, 2.0), [(0, 6.7), (0, 7.05)], 'red')
        for x in (-1.25, 1.25):
            for y in (-1.25, 1.25): s.quad((x-.14, y, F), (x+.14, y, F), (x+.14, y, 5.7), (x-.14, y, 5.7), 'red'); s.quad((x, y-.14, F), (x, y+.14, F), (x, y+.14, 5.7), (x, y-.14, 5.7), 'red')
        for k in range(4):
            with s.put(turn=90*k): [s.quad((x-.05, -1.25, F), (x+.05, -1.25, F), (x+.05, -1.25, F+.62), (x-.05, -1.25, F+.62), 'gold_deep') for x in (-.75, -.25, .25, .75)]; s.quad((-.68, -1.56, 1.1), (.68, -1.56, 1.1), (.68, -1.56, 2.65), (-.68, -1.56, 2.65), 'gilt' if k == 0 else 'mix')
        s.lathe([(.47, 4.25), (.36, 4.75), (.22, 5.2), (.06, 5.6)], 'bronze', seg=6, soft=True, cap=False); s.lathe([(.12, 7.9), (.05, 8.3), (0, 9.0)], 'gold', seg=4, cap=False); s.rise(rect(2.5, 2.5), [(0, F+.61), (0, F+.73)], 'red', tone=.9); s.rise(rect(4.76, 4.76), [(0, 5.43), (0, 5.57)], 'red_dark'); s.rise(rect(2.7, 2.7), [(0, 5.36), (0, 5.84)], 'red_dark')
        for k in range(4):
            with s.put(turn=90*k):
                s.add([(-.82, -2.1, 5.94), (.82, -2.1, 5.94), (0, -2.1, 7.03)], [(0, 1, 2)], 'gilt'); s.beam((1.28, -1.28, 5.6), (1.0, -1.0, 5.6), .1, .1, 'red') if False else None
                for e in (-1, 1): a, b, c, d = (0, -2.12, 7.03), (e*.86, -2.12, 5.96), (e*.86, -1.6, 5.96), (0, -1.1, 7.03); s.quad(*((a, b, c, d) if e > 0 else (d, c, b, a)), 'tile_red')
                s.add([(2.2, -2.2, 5.52), (2.46, -2.46, 5.46), (2.58, -2.58, 6.1)], [(0, 1, 2)], 'gold')
        return s
    s.rise(plan, [(.42, 0), (.42, .16), (.34, .22), (.14, .46), (.14, .54), (.2, .6), (.2, .7), (.04, .86), (0, .94), (0, 1.9), (0, 2.75), (.05, 2.82), (.05, 2.92), (.12, 3.0), (.28, 3.2), (.34, 3.26), (.34, F)], 'white', floor='step')
    for k in range(4):
        with s.put(turn=90*k):
            p.frame(s, -.62, .62, 1.15, 2.6, -1.5, .07, 'gold' if k == 0 else 'stucco', .05)
            if k == 0: s.quad((-.62, -1.51, 1.15), (.62, -1.51, 1.15), (.62, -1.51, 2.6), (-.62, -1.51, 2.6), 'red'); p.flower(s, 0, 1.88, -1.54, .46, 'gold', 'glass_green', 10)
            elif k != 2: p.tendrils(s, -.60, .60, 1.17, 2.58, -1.53, waves=2)
            p.column(s, 1.25, -1.25, F, 5.72, .13, 'red', 'gold_deep', 'gold', seg=6, k=.8); s.block(-1.12, 1.12, -1.31, -1.19, F+.62, F+.72, 'red', skip='lr'); [s.block(x-.035, x+.035, -1.28, -1.22, F, F+.62, 'gold_deep', skip='ud') for x in [-.9+i*.3 for i in range(7)]]
            s.block(-1.38, 1.38, -1.36, -1.14, 5.62, 5.82, 'red_dark', skip='lr'); p.pelmet(s, -1.12, 1.12, 5.62, .42, -1.3, 'gold', 10)
            s.quad((-1.0, -1.0, 6.72), (1.0, -1.0, 6.72), (1.0, -1.0, 7.05), (-1.0, -1.0, 7.05), 'red'); s.add([(-.62, -1.95, 6.0), (.62, -1.95, 6.0), (0, -1.95, 6.85)], [(0, 1, 2)], 'red'); p.flower(s, 0, 6.28, -1.98, .2, 'gold', None, 6)
            for e in (-1, 1):                                            # small gable on every side
                a, b, c, d = (0, -2.12, 6.98), (e*.82, -2.12, 5.98), (e*.82, -1.6, 5.98), (0, -1.1, 6.98); s.quad(*((a, b, c, d) if e > 0 else (d, c, b, a)), 'tile_red'); s.beam((0, -2.12, 6.95), (e*.9, -2.12, 5.92), .07, .16, 'gold', skip='')
    tent(s, lo, 6, 'tile_red', hook=.5, wall=1.2); tent(s, hi, 4, 'tile_red', hook=.32, wall=.9); s.quad((-1.3, 1.3, 5.8), (1.3, 1.3, 5.8), (1.3, -1.3, 5.8), (-1.3, -1.3, 5.8), 'red_dark')
    s.lathe([(.16, 0), (.18, .1), (.08, .16), (.13, .26), (.06, .36), (.09, .44), (.03, .55), (0, 1.05)], 'gold', at=(0, 0, 7.93), seg=8, soft=False)
    s.lathe([(.46, 0), (.47, .06), (.40, .14), (.36, .5), (.31, .78), (.18, .95), (0, 1.0)], 'bronze', at=(0, 0, 4.25), seg=14); s.lathe([(.06, 0), (.06, .5)], 'black', at=(0, 0, 5.2), seg=5, cap=False); s.lathe([(.05, 0), (.05, .3)], 'black', at=(0, 0, 4.05), seg=5); return s


# ---------------------------------------------------------------- GATE_KHONG
def gate_khong(far=False):
    s = Shape('GATE_KHONG', 26); s.info = dict(walls=[6.6, 2.2], clear=[3.4, 3.4], door=[0, 0], door_size=[3.4, 3.4]); C, A = 1.7, 3.4
    tiers = [(2.35, .98, 4.75, 5.55), (1.85, .80, 5.55, 6.2), (1.38, .62, 6.2, 6.75), (.95, .46, 6.75, 7.2)]
    def arch(n, top=.75): return [(-C+2*C*i/n, A+top*(1-abs(2*i/n-1)**2.2)) for i in range(n+1)]
    n = 4 if far else 12; Q = arch(n)
    for t in (0, 180):
        with s.put(turn=t):
            for i in range(n): a, b = Q[i], Q[i+1]; s.quad((a[0], -1.0, a[1]), (b[0], -1.0, b[1]), (b[0], -1.0, 4.75), (a[0], -1.0, 4.75), 'white')
    for i in range(n): a, b = Q[i], Q[i+1]; s.quad((a[0], 1.0, a[1]), (b[0], 1.0, b[1]), (b[0], -1.0, b[1]), (a[0], -1.0, a[1]), 'white', tone=.7)
    for _ in s.both():
        if far: s.rise([(C, -1.0), (3.18, -1.0), (3.18, 1.0), (C, 1.0)], [(0, 0), (0, 3.7)], 'white', floor='white'); s.block(C, 3.37, -1.02, 1.02, 0, .5, 'white', skip='dl'); s.block(C, 2.96, -1.24, 1.24, 0, .55, 'white', skip='dl'); s.block(2.2, 3.33, -1.10, 1.10, 3.3, 3.64, 'white', skip='dl')
        else:
            s.rise([(C, -1.0), (2.75, -1.0), (2.75, -.8), (3.15, -.8), (3.15, .8), (2.75, .8), (2.75, 1.0), (C, 1.0)], [(0, 0), (0, .9), (0, 3.62)], 'white', floor='white')
            for t in (0, 180):                                           # plinth and cornice go round the outside only, the way through stays 3.4 m wide
                with s.put(turn=t, size=(1 if t == 0 else -1, 1, 1)):
                    for y0, z0, z1, d in ((-1.0, 0, .28, .22), (-1.0, .28, .52, .12), (-1.0, .52, .6, .17), (-1.0, 3.2, 3.32, .08), (-1.0, 3.32, 3.5, .18), (-1.0, 3.5, 3.62, .12)): s.block(C+.0, 2.75+d, y0-d, -.8, z0, z1, 'white', skip='bd'); s.block(2.75, 3.15+d, -.8-d, 0, z0, z1, 'white', skip='bdl' if z0 else 'bl')
                    p.tendrils(s, 1.83, 2.62, .93, 3.07, -1.03); p.frame(s, 1.85, 2.6, .95, 3.05, -1.0, .06, 'stucco', .05)
        z = 3.62 if not far else 3.7; s.block(C, 2.42, -1.0, 1.0, z, 4.75, 'white', skip='dl')
        if not far:                                                      # small spires over the outer piers
            s.lathe([(.42, 0), (.42, .1), (.3, .2), (.34, .34), (.22, .5), (.26, .6), (.15, .74), (.17, .84), (.05, 1.1), (0, 1.5)], 'white', at=(2.86, 0, z), seg=8, soft=False)
        else: s.lathe([(.42, 0), (.28, .5), (0, 1.5)], 'white', at=(2.86, 0, z), seg=4, phase=.5, soft=False, cap=False); [s.add([(2.35, y, 3.25), (3.08, y, 3.3), (3.02, y, 4.4)], [(0, 1, 2)], 'cream') for y in (-1.31, 1.31)]
    for i, (w, d, z0, z1) in enumerate(tiers):
        h = z1-z0
        if far:
            s.rise(rect(2*w, 2*d+.14), [(-.05, z0), (-.06, z0+h*.62), (.06, z0+h*.84), (.06, z1)], 'white', floor='white')
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))[:4 if i < 2 else 2]: a, b = x*(w-.1), y*(d-.1); s.add([(a-.1, b, z1), (a+.1, b, z1), (a, b, z1+.5)], [(0, 1, 2)], 'white')
        else:
            s.rise(rect(2*w, 2*d), [(0, z0), (0, z0+h*.12), (-.12, z0+h*.2), (-.12, z0+h*.66), (-.03, z0+h*.74), (.06, z0+h*.88), (.06, z1)], 'white', floor='white')
            for t in (0, 180):
                with s.put(turn=t):
                    with s.put(at=(0, -d+.12, z0+h*.1)): p.crown(s, w*.62, h*1.05, -.02, .10, 'stucco', 'ochre', False, 5 if i < 3 else 0)
                    for e in (-1, 1):
                        with s.put(at=(e*w*.68, -d+.12, z0+h*.1)): p.crown(s, w*.34, h*.72, -.02, .07, 'stucco', 'ochre', False, 0)
            for x in (-1, 1):
                for y in (-1, 1): s.lathe([(.10, 0), (.12, .08), (.06, .16), (.08, .24), (0, .5)], 'white', at=(x*(w-.1), y*(d-.1), z1), seg=4, soft=False)
    if far: s.lathe([(.45, 7.2), (.3, 7.7), (.12, 8.0), (0, 9.0)], 'gold', seg=5, cap=False); W = p.arch_line(4.9, 2.6, 6); I = [(-C, 3.4), (C, 3.4)]
    else:
        s.lathe([(.50, 0), (.52, .08), (.42, .14), (.40, .34), (.30, .52), (.16, .60)], 'white', at=(0, 0, 7.2), seg=10); s.lathe([(.16, 0), (.17, .08), (.12, .12), (.14, .2), (.09, .26), (.11, .33), (.06, .4), (.08, .47), (.03, .6), (0, 1.2)], 'gold', at=(0, 0, 7.8), seg=8, soft=False)
    # the flame arch over the way through, naga heads at its lower ends
    for t in (0, 180):
        with s.put(at=(0, 0, 0), turn=t):
            m = 5 if far else 14; o, q = [], []
            for i in range(m+1): u = 2*i/m-1; y = -1.18 if far else -1.16; o.append((2.55*u, y, 3.35+2.15*(1-abs(u)**1.5)**.85)); q.append((1.78*u, y, 3.34+.92*(1-abs(u)**2.2)))
            s.band(q, o, 'cream'); s.band(o, [(x, -.98, z) for x, y, z in o], 'cream')
            if not far:
                s.band([(x, -.98, z) for x, y, z in q], q, 'cream'); v, f = [], []
                for i in range(m): a, b = o[i], o[i+1]; k = len(v); c = lerp(a, b, .5); g = 1 if c[0] > 0 else -1; v += [(a[0], -1.12, a[2]), (b[0], -1.12, b[2]), (c[0]+g*.12, -1.12, c[2]+.42)]; f.append((k, k+1, k+2))
                s.add(v, f, 'cream'); i2 = [lerp(a, b, .12) for a, b in zip(q, o)]; s.band([(x, -1.19, z-.05) for x, y, z in i2], [(x, -1.19, z+.05) for x, y, z in i2], 'gold')
                for i in range(7):
                    u = (i+.5)/7*2-1; a, b = lerp(q[0], q[-1], .5), 0; xx = 2.14*u; zo = 3.35+2.15*(1-abs(xx/2.55)**1.5)**.85; zi = 3.34+.92*(1-min(1, abs(xx/1.78))**2.2); p.scroll(s, xx, (zo+zi)/2+(.06 if abs(u) > .8 else 0), -1.19, .31, (1 if u > 0 else -1)*(1 if i % 2 else -1), -1.57+(.5 if u > 0 else -.5), 'white', 3, 6)
                for e in (-1, 1): s.tube([(e*2.3, -1.1, 3.45), (e*2.62, -1.14, 3.38), (e*2.92, -1.16, 3.55), (e*2.98, -1.16, 3.88), (e*2.86, -1.16, 4.12), (e*3.02, -1.16, 4.45)], [.17, .19, .17, .14, .10, 0], 'cream', sides=6, side=(0, 1, 0), soft=True, phase=0)
    return s


# ---------------------------------------------------------------- WALL
def wall(far=False):
    s = Shape('WALL', 27); s.info = dict(walls=[4.0, .4], step=4.0)
    if far: 
        s.loft([[(x, -y, z) for y, z in ((.23, 0), (0, 1.42), (-.23, 0))] for x in (1.77, -1.77)], 'white', closed=False)                     # leans in like a tent: closed from above with two faces
        for x in (-1, 1):                                                # two half posts with the point of the pyramid at the joint
            a, b, w, u = x*1.76, x*2., .255, .195; v = [(a, -w, 0), (b, -w, 0), (b, -u, 1.46), (a, -u, 1.46), (a, w, 0), (b, w, 0), (b, u, 1.46), (a, u, 1.46), (b, 0, 1.70)]; F = [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 8, 2), (3, 2, 8), (6, 7, 8), (7, 3, 8)]; s.add(v, F if x > 0 else [tuple(reversed(f)) for f in F], 'white')
        return s
    P = [(.21, 0), (.21, .22), (.15, .28), (.15, 1.12), (.23, 1.20), (.23, 1.30), (.0, 1.42)]                 # section of the wall and its coping
    for t in (0, 180):
        with s.put(turn=t): s.loft([[(x, -y, z) for y, z in P] for x in (1.76, .6, -.6, -1.76)], ['white_old', 'white_old', 'white', 'white', 'white', 'stone']*3, closed=False, tone=[s.rng.uniform(.95, 1.03) for _ in range(18)])
    for x in (-1, 1):                                                    # half posts, two walls make a whole one
        a, b = sorted((x*1.76, x*2.0)); s.add([(x*2., -.25*x, 0), (x*2., .25*x, 0), (x*2., .25*x, .26), (x*2., .21*x, .26), (x*2., .21*x, 1.36), (x*2., -.21*x, 1.36), (x*2., -.21*x, .26), (x*2., -.25*x, .26)], [(0, 1, 2, 7), (6, 3, 4, 5)], 'white')      # the end of a row is closed
        s.block(a, b, -.25, .25, 0, .26, 'white', skip='dr' if x > 0 else 'dl'); s.block(a, b, -.21, .21, .26, 1.36, 'white', skip='dur' if x > 0 else 'dul'); s.block(a-(.04 if x > 0 else 0), b+(.04 if x < 0 else 0), -.27, .27, 1.36, 1.46, 'white', skip=''); s.add([(a if x > 0 else b, -.22, 1.46), (a if x > 0 else b, .22, 1.46), (x*2., .22, 1.46), (x*2., -.22, 1.46), (x*2., 0, 1.70)], [(0, 3, 4), (1, 4, 2), (0, 4, 1)] if x > 0 else [(3, 0, 4), (4, 1, 2), (4, 0, 1)][:3], 'white')
    for t in (0, 180):
        with s.put(turn=t): p.frame(s, -1.5, 1.5, .42, .98, -.15, .05, 'white_old', .025, edge=False)
    return s
