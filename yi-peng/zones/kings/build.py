"""The square of the Three Kings Monument and the old city hall of Chiang Mai.

  blender-slot.sh --factory-startup --python build.py -- check <view>[@dusk|@day|@night] ...     quick pictures of an unbaked scene
  blender-slot.sh --factory-startup --python build.py -- export                                 the game's file: kings.glb, zone.json, kings.blend
  blender-slot.sh --factory-startup --python card.py -- <try|final> [view]                      the postcard, from kings.blend
"""
import json, math, random, sys, time
from math import atan2, cos, pi, radians, sin, tau
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path[:0] = [str(HERE), str(HERE.parents[1]/'lib')]; sys.dont_write_bytecode = True
import bpy, numpy as np
from mathutils.bvhtree import BVHTree
import kit, forms, hall, square, figures, garden, feast
from forms import Batch
from square import Copies
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['export']
t0 = time.time(); S = kit.fresh('kings'); T = S['today']; YC = square.YC
H, Q, L, F = hall.mats(), square.mats(), garden.leafmats(), feast.mats()

# ---------------------------------------------------------------- the old city hall
b = Batch(11); w = hall.Wall((hall.FX, YC), (0, 1), (1, 0)); hall.front_wall(b, H, w, hall.HW, hall.SINGLE, (hall.PAIR,), hall.PIPES, gap=5.0); hall.centre(b, H); hall.porch(b, H); hall.roofs(b, H); D = 26.5
for s in (-1, 1): hall.front_wall(b, H, hall.Wall((hall.FX-D/2, YC+s*hall.HW), (1, 0) if s < 0 else (-1, 0), (0, s)), D/2, (1.5, 4.4, 7.3), (10.6,), (3.0, 12.6), detail=False)
hall.wings(b, H); hall.court(b, H); square.back_wall(b, Q, -90.6, -40.2, 40.1); V, W = feast.letters('ศาลากลางจังหวัดเชียงใหม่', .40, None, hall.TITLE, (0, 1, 0), (0, 0, 1), (1, 0, 0), None); b.mesh(V, W, H['wall'], '#d3c6ab', .01); b.emit('Old city hall')

# ---------------------------------------------------------------- floor, platform, wall
g = square.ground(Q, T); square.pattern(g, Q, T); square.apron(g, Q); g.emit('Floor of the square')
lines = square.walls(Q)
KINGS = figures.build(kit.mat('M_bronze', '#5d5247', detail='metal')); KINGS.location = (square.X0, YC, 3.2); n = next(q for q in KINGS.data.materials[0].node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); n.inputs['Roughness'].default_value = .52; n.inputs['Metallic'].default_value = .35
p, c = Batch(4), Batch(41); square.platform(p, Q); BENCH = [(7.7, YC-16.5, pi/2), (7.7, YC-23.0, pi/2), (7.7, YC+16.5, pi/2), (29.6, -11.0, .72), (31.0, 16.6, 0)]; [square.bench(p, Q, q[:2], q[2]) for q in BENCH]; square.pedestal(p, Q); feast.inscription(p, F, square.face, square.LEAN); feast.offerings(p, c, F, Q)
me = KINGS.data; tree = BVHTree.FromPolygons([tuple(v.co+KINGS.location) for v in me.vertices], [tuple(q.vertices) for q in me.polygons])
for x, y, yaw, z, tone, side in ((.06, -.85, 33, 1.46, '#e9b32a', .15), (-.17, .01, 5, 1.37, '#f0c040', 0.), (.06, .895, -35, 1.45, '#e9b32a', -.1)): feast.sash(c, F, tree, (square.X0+x, YC+y), radians(yaw), 3.2+z, tone, side)
zt = 3.10; R = [(square.X0+1.09, YC+y, zt) for y in (-1.62, -.54, .54, 1.62)]                                   # satin round the edge of the marble, gold and white
for a, e in zip(R, R[1:]): feast.swag(c, F, (a[0]-.012, a[1], a[2]-.01), (e[0]-.012, e[1], e[2]-.01), .085, .10, '#f6efe0', (1, 0)); feast.swag(c, F, a, e, .035, .12, '#edb52c', (1, 0))
for s in (-1, 1): a, e = (square.X0+1.08, YC+s*1.63, zt), (square.X0-1.08, YC+s*1.63, zt); feast.swag(c, F, a, e, .15, .10, '#f6efe0', (0, s*.9)); feast.swag(c, F, a, e, .07, .12, '#edb52c', (0, s))
for i, r in enumerate(R): feast.rosette(c, F, r, (1, 0), .12, ('#f2bd35', '#f6efe0')[i % 2], .24)
fl = Batch(45); feast.thai_flag(fl, F, hall.FLAG); fl.emit('Flag of the hall')
garden.chedi(p, Q, (-41.0, -31.6)); p.emit('Platform, pedestal and offerings')

# ---------------------------------------------------------------- green, lamps
E = square.EAST; h = Batch(17); lawnW = 6.0
for s in (-1, 1): garden.hedge(h, L, [(E(YC+s*9.6)+1.0, YC+s*9.6), (E(YC+s*37)+1.0, YC+s*37)], .9, .62); garden.hedge(h, L, [(-19.6, YC+s*5.8), (-19.6, YC+s*22.0)], 1.1, .85); garden.hedge(h, L, [(-22.5, YC+s*24.0), (-45.5, YC+s*24.0)], .9, .8)
h.emit('Hedges')
bush = Copies(garden.bush(L), 'Clipped bush'); rng = random.Random(6)
for s in (-1, 1):
    for i in range(11): y = YC+s*(10.6+2.35*i); bush.put((E(y)+2.45+.15*(i % 2), y, .07), i*1.7, .80+.12*((i*5) % 3))
fr = Copies(garden.frangipani(L), 'Frangipani')
FR = ((-9.6, -16.6, 1.12), (-10.0, -21.6, 1.0), (-9.3, -33.0, 1.1), (-9.6, 15.2, 1.05), (-9.9, 20.6, 1.15), (-9.4, 32.6, 1.05), (24.0, -27.0, .95), (19.0, -33.0, 1.0), (28.5, -33.6, .95), (27.6, 26.0, 1.0), (20.5, 32.0, .95))
for i, (x, y, z) in enumerate(FR): fr.put((x, y, .05 if x > 0 else 0), i*2.3, z)
feast.blossoms(c, F, [(x, y, 3.0, .075 if x > 0 else 0) for x, y, z in FR]+[(14.0, -22.0, 4.5, 0), (20.0, 18.6, 3.5, 0), (4.0, YC-7.6, 2.0, .13)], 130)
ft = Copies(garden.flame_tree(L), 'Flame tree')
for i, (x, y, z) in enumerate(((36.4, -18.6, 1.0), (36.4, -33.8, 1.0), (13.5, -34.6, .95), (14.6, 34.0, 1.0), (33.8, 22.4, .98))): ft.put((x, y, .05), i*1.3+.4, z)
yt = Copies(garden.flame_tree(L, 21, 0., ('#52652f', '#596930', '#606c32', '#4b5e2b', '#676f34'), H=7.6, W=4.4), 'Yellowing street tree')
for i, (x, y, z) in enumerate(((1.2, YC-11.6, .84), (1.3, YC+10.6, .86), (.8, -29.5, .95), (.8, 28.0, .95), (-25.5, 35.2, 1.05), (-55.0, 35.4, 1.15), (-27.5, -32.4, 1.0), (-57.5, -32.6, 1.15))): yt.put((x, y, .05 if x > -5 else 0), i*2.1, z)
pl = Copies(garden.planter(L), 'Planter'); PL = [(11.4+2.55*i, -29.9+2.27*i) for i in range(9)]+[(9.0+0*i, 29.9+2.9*i) for i in range(2)]+[(19.2, 22.2), (22.1, 18.9), (25.6, 17.3), (28.8, 17.3), (32.0, 17.3), (35.2, 17.3)]
for i, (x, y) in enumerate(PL): pl.put((x, y, 0), i*1.1)
lp = Copies(garden.lamp(L), 'Bent lamp'); LP = [(3.4, YC-10.6, 0), (3.4, YC+10.1, 0), (18.6, -25.4, .8), (33.6, -11.9, .8), (21.2, 21.6, -.9), (37.9, 17.0, -1.6), (7.9, -34.5, 0), (7.6, 33.5, 0), (43.4, -24.0, pi), (43.4, 26.0, pi)]
for x, y, a in LP: lp.put((x, y, .05 if x < 5 else 0), a)

# ---------------------------------------------------------------- Yi Peng: strings of lanterns that lead to the kings and leave them the sky
ROWS = [s*r for r in (4.4, 7.3, 10.2) for s in (-1, 1)]; cords, posts, nl = feast.lanterns(F, ROWS, 16.4, 42.8, 1.72); STALLS = [(23.8, 14.4, 0, 0), (27.7, 14.4, 0, 1), (25.0, -13.6, 3.86, 1), (21.6, -16.6, 3.86, 0)]
for i, (x, y, a, k) in enumerate(STALLS): feast.stall(cords, c, F, Q, (x, y, 0), a, k); o = next(q for q in kit.coll('Scene').objects if q.name.startswith('Khom of gold')); kit.copy(o, (x+.1*cos(a)-.25*sin(a), y+.1*sin(a)+.25*cos(a), 2.50), a+i, .9)      # one lantern lights each stall
cords.emit('Poles, cords and stalls')
c.emit('Satin, garlands and flowers')

# ---------------------------------------------------------------- what stops a kitten, what lights a night
def wall(x0, x1, y0, y1, z0, z1): kit.collide('WALL', (x1-x0, y1-y0, z1-z0), ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2))
x0, y0, x1, y1 = S['cut']; kit.collide('FLOOR', (x1-x0, y1-y0, .4), ((x0+x1)/2, (y0+y1)/2, -.2)); front = lambda y: 6.27+(2.85*(1-((y-YC)/7.0)**2) if abs(y-YC) < 7 else 0); EDGE = [(front(y), y) for y in (YC-9.3+18*i/18 for i in range(19))]
kit.collide_mesh([(-5.6, YC-9.3, .13), (-5.6, YC+8.7, .13)]+[(x, y, .13) for x, y in EDGE], [(0, 2, 3)]+[(0, 2+i, 3+i) for i in range(1, 18)]+[(0, 20, 1)], 'FLOOR_step')             # the low granite step in its true outline
for i, l in enumerate(T['lawns']): v = [q for t in square.ears(l) for q in t]; kit.collide_mesh([(x, y, .06) for x, y in v], [(3*j, 3*j+1, 3*j+2) for j in range(len(v)//3)], f'FLOOR_lawn_{i}')
for x, y, a in BENCH: kit.collide('FLOOR', (2.1, .5, .45), (x, y, .225), (0, 0, a))
kit.collide('FLOOR', (1.2, 8.0, .4), (-19.3, YC, .75)); d = math.hypot(1.55, .95); kit.collide('RAMP', (d, 8.0, .1), (-18.01, YC, .475-.05), (0, atan2(.95, 1.55), 0))    # landing and steps under the porch
wall(-4.6, 5.3, YC-5.8, YC+5.8, 0, 6.2)                                         # platform and steps: the kings are left in peace
wall(-47.2, hall.FX, YC-hall.HW, YC+hall.HW, 0, 11); wall(hall.FX, hall.FX+1.0, YC-5.0, YC+5.0, 0, 11); wall(-78.2, -47.2, YC-hall.HW, YC+hall.HW, 0, 11)
for (ax, ay), (bx, by) in lines: d = math.dist((ax, ay), (bx, by)); o = kit.collide('WALL', (d+.4, .5, 2.2), ((ax+bx)/2, (ay+by)/2, 1.1), (0, 0, atan2(by-ay, bx-ax)))
wall(-90.85, -90.35, -40.5, 40.5, 0, 2.2); wall(-45.9, -36.1, -36.5, -26.7, 0, 9)
for x, y in PL: wall(x-.46, x+.46, y-.46, y+.46, 0, 1.3)
for x, y, a, k in STALLS: wall(x-1.25, x+1.25, y-.85, y+.85, 0, 2.2)
for s in (-1, 1): wall(5.9, 6.8, YC+s*7.4-.45, YC+s*7.4+.45, 0, 1.2); [wall(x-.5, x+.5, YC+s*y-.5, YC+s*y+.5, 0, 4) for x, y in ((-12.95, 4.4), (-12.95, 1.52), (-17.2, 4.4))]; wall(-18.8, -16.6, *sorted((YC+s*4.0, YC+s*4.75)), 0, 1.4)
PIN = [(o.location.x, o.location.y, .20 if o.name.startswith('Frang') else .32) for o in kit.coll('Scene').objects if o.name.startswith(('Frangipani', 'Flame tree', 'Yellowing'))]+[(x, y, .12) for x, y, _ in LP]+[(x, y, .20) for x, y in posts]
v, f = [], []
for x, y, r in PIN:
    n = len(v); v += [(x+r*sx, y+r*sy, z) for z in (0, 2.6) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f += [tuple(n+i for i in q) for q in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7))]
kit.collide_mesh(v, f, 'WALL_POSTS')
kit.mark('SPAWN', (27.5, YC, .02), -pi/2); kit.mark('RIDE_1', (44.9, 15.5, .02), pi); kit.mark('FX_incense', (2.95, YC, 1.42), kind='incense')


def light(name, p, reach, power, hue, size=.5):
    kit.mark('LAMP_'+name, p, color=hue, reach=reach); d = bpy.data.lights.new(name, 'POINT'); d.energy, d.color, d.shadow_soft_size = power, kit.lin(hue), size; o = bpy.data.objects.new('Lamp '+name, d); o['power'] = power; kit.coll('Beauty').objects.link(o); o.location = p; o.visible_glossy = False
for s, n in ((-1, 'south'), (1, 'north')): light('kings_'+n, (4.5, YC+s*2.7, 5.6), 7.6, 620, '#ffdcaa'); light('hall_'+n, (-9.8, YC+s*10.5, 8.2), 25, 3300, '#dcae76'); light('wing_'+n, (-9.8, YC+s*21.0, 8.0), 24, 2700, '#dcae76')
light('porch', (-10.4, YC, 5.6), 12, 900, '#dcb888'); light('way', (20, YC, 4.6), 15, 260, '#ffcf94')

tri = {}
for o in kit.coll('Scene').all_objects:
    if o.type == 'MESH': o.data.calc_loop_triangles(); tri.setdefault(o.data.name, [len(o.data.loop_triangles), 0, len(o.data.materials)]); tri[o.data.name][1] += 1
print('BUILT', round(time.time()-t0, 1), 's  triangles', sum(a*c for a, c, m in tri.values()), 'of them only once', sum(a for a, c, m in tri.values()), 'draws', sum(m for a, c, m in tri.values()), flush=True)
if 'count' in args:
    for o in ('Old city hall', 'Platform, pedestal and offerings', 'Floor of the square'):
        me = bpy.data.objects[o].data; mi = np.empty(len(me.polygons), 'i4'); lt = np.empty(len(me.polygons), 'i4'); me.polygons.foreach_get('material_index', mi); me.polygons.foreach_get('loop_total', lt); print('  ', o, {m.name: int((lt[mi == i]-2).sum()) for i, m in enumerate(me.materials)})
for n, (a, c, m) in sorted(tri.items(), key=lambda q: -q[1][0]*q[1][1]): print('   %7d = %6d x %3d  %d  %s' % (a*c, a, c, m, n))
VIEWS = dict(front=((31, YC, 1.6), (0, YC, 4.4), 25), hero=((22, -8.6, 1.35), (-3, 1.4, 4.3), 27), top=((52, -40, 36), (-12, -1, 0), 27), kitten=((12.6, 2.6, .6), (0, -.7, 3.0), 28), statue=((9.4, -2.2, 2.3), (0, YC, 3.75), 46), porch=((-7.5, -17, 1.6), (-19, 1, 4.6), 24), street=((45.5, 12, 1.7), (0, -2, 4.2), 27), spawn=((30.5, YC, 1.25), (12, YC, 1.8), 24), back=((-60, -70, 40), (-30, 0, 4), 28), offer=((7.4, .9, 1.65), (1.6, YC, 1.55), 34), garden=((-24, -37, 1.7), (-44, -29, 5), 24), gable=((6, 2, 6), (-19, YC, 13), 50), roof1=((-52, 32, 34), (-33, 4, 11), 32), roof2=((-10, -30, 34), (-34, -4, 11), 32), plan=((-22, .7, 190), (-22, .75, 0), 45))
def mood(m):
    """by day no lamp burns and paper is only paper, as in the game"""
    day = m == 'day'
    for o in kit.coll('Beauty').objects:
        if o.type == 'LIGHT': o.data.energy = 0 if day else o['power']*(1.25 if m == 'night' else 1)
    for q in bpy.data.materials:
        if q.name.startswith('GLOW_') and q.use_nodes: p = next((n for n in q.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); p and p.inputs['Emission Strength'].__setattr__('default_value', .22 if day else q['glow'])


def colours():
    """the painted colours before the shade is baked in"""
    out = {}
    for me in {o.data for o in kit.coll('Scene').all_objects if o.type == 'MESH'}: c = np.empty(len(me.loops)*4, 'f4'); me.color_attributes['Col'].data.foreach_get('color', c); out[me.name] = c.reshape(-1, 4)
    return out


def warm_shade(before, names=('M_hall_plaster', 'M_marble'), soft=.72):
    """kit bakes a cool, greenish shade, right for old stone. Lime wash and marble by lamp and evening sun shade towards warm grey"""
    for me in {o.data for o in kit.coll('Scene').all_objects if o.type == 'MESH'}:
        mine = [i for i, m in enumerate(me.materials) if m.name in names]
        if not mine: continue
        n = len(me.polygons); mi, lt = np.empty(n, 'i4'), np.empty(n, 'i4'); me.polygons.foreach_get('material_index', mi); me.polygons.foreach_get('loop_total', lt); k = np.isin(np.repeat(mi, lt), mine); c = np.empty(len(me.loops)*4, 'f4'); a = me.color_attributes['Col'].data; a.foreach_get('color', c); c = c.reshape(-1, 4); b = before[me.name]
        v = np.clip(c[k, 1]/np.maximum(b[k, 1], 1e-4), .05, 1)**soft; c[k, :3] = b[k, :3]*v[:, None]*(1-(1-v)[:, None]*np.array([[.0, .05, .16]])); a.foreach_set('color', np.clip(c, 0, 1).ravel())


def seen_from(o):
    """the shade of a smooth body belongs to its points, not to every corner of every triangle: fewer points in the file, no speckles"""
    me = o.data; n = len(me.loops); a = me.color_attributes['Col']; c = np.empty(n*4, 'f4'); a.data.foreach_get('color', c); c = c.reshape(-1, 4); v = np.empty(n, 'i4'); me.loops.foreach_get('vertex_index', v)
    s, k = np.zeros((len(me.vertices), 4)), np.zeros(len(me.vertices)); np.add.at(s, v, c); np.add.at(k, v, 1); a.data.foreach_set('color', (s/k[:, None])[v].astype('f4').ravel())


def rules(out):
    """the numbers of this smaller place: no lanterns of the quest, 160,000 triangles, 45 draws, 6 MB, 8 lamps"""
    bad = [q for q in out['broken'] if 'LANTERN_' not in q]; lamps = sum(m.startswith('LAMP_') for m in out['marks'])
    for name, have, most in (('triangles', out['triangles'], 160000), ('draw calls', out['draws'], 45), ('MB', out['glb_mb'], 6), ('LAMP_ marks', lamps, 8), ('LANTERN_ marks', sum(m.startswith('LANTERN_') for m in out['marks']), 0)):
        if have > most: bad.append(f'{have} {name}, at most {most}')
    out['broken'] = bad; (HERE/'zone.json').write_text(json.dumps(out, indent=1, ensure_ascii=False)); print('KINGS RULES', 'all kept' if not bad else '; '.join(bad), out['triangles'], 'triangles', out['draws'], 'draws', out['glb_mb'], 'MB', flush=True)


if args[0] == 'export':
    t = time.time(); kit.paint(); print('paint', round(time.time()-t, 1), flush=True); t = time.time(); before = colours(); kit.bake_shade(strength=.70, samples=64); warm_shade(before); warm_shade(before, ('M_hall_roof',), .5); print('bake', round(time.time()-t, 1), flush=True)
    for o in kit.coll('Scene').all_objects:
        if o.type == 'MESH': o.data['painted'] = True
    seen_from(KINGS); rules(kit.finish(bake=False))
if args[0] == 'check':
    kit.paint()
    for v in args[1:] or ['front']:
        name, _, m = v.partition('@'); m = m or 'dusk'; mood(m); loc, aim, lens = VIEWS[name]; kit.shot(f'scratch/{name}-{m}', loc, aim, lens, mood=m)
