"""cards.py: the pictures that are kept. One made-up temple yard out of the family (gate and wall on the street, hall and chedi on one axis as in every wat of the old town),
seen from the street, from a kitten's height and from above; then sheets of all models. Trees come from lib/props.py and are not part of lanna.glb."""
import math, random
import bpy
import numpy as np
import kit, props
import pictures as P


def flat(name, x0, x1, y0, y1, z, col, grain='stone'):
    m = kit.mat('M_card_'+name, col, .9, detail=grain); o = kit.obj(name, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], m, 'Beauty'); return o


def paint():
    """the shared props get their colours; what came out of the GLB keeps its own"""
    for me in P.GLB.values(): me['painted'] = True
    kit.paint(.08)


def yard(far=False):
    P.clear(); rng = random.Random(4); g = (lambda n, *a: P.place(n+'_FAR', *a)) if far else P.place
    flat('earth', -400, 400, -400, 400, -.02, '#8d7a5e', 'soil'); flat('street', -400, 400, -62, -49.5, .0, '#5b5653'); flat('kerb', -400, 400, -49.5, -45.2, .10, '#a59a8a'); kit.obj('kerbface', [(-400, -49.5, 0), (400, -49.5, 0), (400, -49.5, .1), (-400, -49.5, .1)], [(0, 1, 2, 3)], bpy.data.materials['M_card_kerb'], 'Beauty'); flat('court', -40, 46, -45.2, 36, .02, '#b09c84'); flat('walk', -2.4, 2.4, -45.2, -26, .03, '#9a5a42')
    g('GATE_KHONG', 0, -44); [g('WALL', e*(5.35+4*i), -44) for i in range(9) for e in (-1, 1)]; [g('WALL', -39.4, -42+4*i, 90) for i in range(1, 19)]; [g('WALL', 39.4, -42+4*i, 90) for i in range(1, 19)]
    g('VIHARN_L', 0, -12); g('CHEDI_BELL', 0, 14); g('UBOSOT', 19, -17); g('CHEDI_GOLD', 19, 3); g('HO_TRAI', -18, -22); g('TEAK_HALL', -21, 2); g('BELL_TOWER', -15, -36); g('SALA', 27, -34, 0);
    g('CHEDI_NICHES', -20, 24); g('KUTI_L', 29, 23, -90); g('KUTI_S', -33, -14, 90); g('CHEDI_RUIN', 8, 30) 
    for name, x, y, s in (('frangipani', 9.5, -30, 1.1), ('frangipani', -9, -31, 1.0), ('frangipani', 11, 8, 1.2), ('frangipani', -11, 16, 1.1), ('rain_tree', -33, 14, 1.0), ('rain_tree', 36, -10, .9), ('coconut_palm', -28, -34, 1.), ('coconut_palm', 34, -40, 1.1), ('coconut_palm', -34, -28, 1.05), ('jackfruit', 14, 27, 1.), ('rain_tree', -24, 42, 1.2), ('rain_tree', 18, 46, 1.2), ('banana', -35, -2, 1.), ('banana', 36, 8, 1.)):
        props.place(name, (x, y, .02), rng.uniform(0, 6), s)
    for i in range(16): e = -1 if i % 2 else 1; props.place('shrub', (e*(5.6+4.1*(i//2)+rng.uniform(-.4, .4)), -42.7+rng.uniform(-.3, .3), .02), rng.uniform(0, 6), rng.uniform(.55, .85))
    for x, y in ((3.3, -27.6), (-3.3, -27.6), (6.4, -25.5), (-6.4, -25.5), (21.6, -24.6), (16.4, -24.6), (-16.2, -28), (-19.8, -28), (-23.4, -7.6), (-18.6, -7.6)): props.place('pot_plant', (x, y, .02), rng.uniform(0, 6), rng.uniform(.8, 1.1))
    paint()


def every(J, kind, mood, say):
    """one small picture of each model, for the sheets that sheet.py puts together"""
    for n in [n for n in J if not n.endswith('_FAR')]:
        if kind == 'far': P.near_far(n, J, mood, tag='-'+mood, size=(720, 380), samples=32)
        else: P.one(kind, n, J, mood, '-'+mood)
    say('all models', kind, mood)


def air(J, say):
    """the yard from the air, once out of near and once out of far models: roof colours and gilded points have to agree"""
    for far in (False, True): yard(far); P.shot('air-'+('far' if far else 'near'), (150, -230, 95), (0, -6, 4), 80, 'day', (960, 540), 48); say('air', 'far' if far else 'near')


def take(J, say):
    out = 'pictures/'; shot = lambda *a, **k: (P.shot(out+a[0], *a[1:], **k), say('card', a[0])); (kit.Z['dir']/'pictures').mkdir(exist_ok=True)
    yard(); big = dict(size=(1600, 900), samples=96)
    shot('street-day', (12.5, -60.5, 1.6), (-1.2, -30, 6.6), 24, 'day', **big); shot('kitten-day', (7.6, -37.5, .6), (-1.6, -20, 5.4), 22, 'day', **big); shot('above-day', (52, -84, 60), (0, -9, 1), 34, 'day', **big)
    shot('street-dusk', (-13, -60, 1.6), (1.6, -28, 6.6), 24, 'dusk', **big); shot('kitten-dusk', (-12.6, -13.5, .6), (-20.5, -3, 4.6), 20, 'dusk', **big); shot('above-dusk', (-50, -82, 60), (0, -8, 1), 34, 'dusk', **big)
