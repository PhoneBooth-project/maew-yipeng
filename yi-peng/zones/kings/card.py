"""The postcard of the square, rendered from the finished scene (kings.blend, made by build.py -- export).

  blender-slot.sh --factory-startup --python card.py -- try <view> [<view>...]     960 x 540 into scratch/
  blender-slot.sh --factory-startup --python card.py -- final <view>               card-1.png, 1920 x 1080, 160 samples"""
import math, random, sys
from math import cos, pi, sin, tau
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path[:0] = [str(HERE), str(HERE.parents[1]/'lib')]; sys.dont_write_bytecode = True
import bpy
from mathutils import Matrix, Vector
import numpy as np
import forms, kit, props
mode, *views = sys.argv[sys.argv.index('--')+1:]; YC = -.6; kit.reopen('kings')
#            camera                aim                 lens  aperture  kitten (x, y, z), heading (0 = south), turn of the head
VIEWS = dict(axis=((28.4, YC+1.35, .60), (2, YC+.25, 4.55), 30, None, (24.1, YC-.15, 0), -pi/2-.30, (-20, 11)),
             wide=((31.5, YC+1.0, .62), (3, YC+.3, 4.5), 28, None, (27.0, YC-.45, 0), -pi/2-.30, (-20, 11)),
             steps=((14.6, 3.6, .66), (.2, YC-.3, 3.2), 27, None, (11.3, 1.15, 0), -pi/2+.10, (12, 14)))


def feathers(name, step=9):
    """real leaflets on both sides of every blade of a tree, laid over all its copies"""
    src = bpy.data.objects[name]; me = src.data; b = forms.Batch(3); R = b.rng; col = me.color_attributes['Col'].data; leaf = next(i for i, m in enumerate(me.materials) if m.name.startswith('LEAF')); M = kit.mat('LEAF_fine', '#4f7c35', rough=.6)
    for q in me.polygons:
        if q.material_index != leaf or len(q.vertices) != 3: continue
        p0, p1, tip = (Vector(me.vertices[i].co) for i in q.vertices); root = (p0+p1)/2; ax = tip-root; L = ax.length; ax.normalize(); side = (p1-p0).normalized(); up = ax.cross(side); c = col[q.loop_start].color; h = '#%02x%02x%02x' % tuple(int(255*max(0, min(1, (12.92*k if k < .0031308 else 1.055*k**(1/2.4)-.055)))) for k in c[:3])
        for i in range(step):
            t = .10+.90*i/(step-1); l = .20*(1-.45*abs(t-.4))
            for s in (-1, 1): d = (ax*.62+side*s*.80+up*R.uniform(-.25, .10)).normalized(); w = ax.cross(d).cross(d).normalized()*.032; a = root+ax*L*t; b.mesh([tuple(a), tuple(a+d*l*.45+w), tuple(a+d*l), tuple(a+d*l*.45-w)], [(0, 1, 2, 3)], M, h, .22)
    o = b.emit('fine '+name, 'Beauty'); o.matrix_world = src.matrix_world.copy(); n = 1
    for k in kit.coll('Scene').objects:
        if k.data == me and k is not src: c = o.copy(); c.matrix_world = k.matrix_world.copy(); kit.coll('Beauty').objects.link(c); n += 1
    print('FINE', name, len(b.f), 'leaflets on', n, 'trees', flush=True)


def lamp(at, power, hue='#ffb35c', size=.35):
    d = bpy.data.lights.new('glow', 'POINT'); d.energy, d.color, d.shadow_soft_size = power, kit.lin(hue), size; o = bpy.data.objects.new('glow', d); kit.coll('Beauty').objects.link(o); o.location = at; o.visible_glossy = False


def extras():
    """only for the picture: sky lanterns far away over the old town, petals close to the lens"""
    R = random.Random(4)
    for i in range(46): a = pi+R.uniform(-1.05, 1.05); d = R.uniform(70, 330); props.place('sky_lantern', (d*cos(a), d*sin(a), 14+d*R.uniform(.10, .46)), R.random()*tau, 1.0+d/260, dense=True)
    for q in bpy.data.objects:
        if q.type == 'LIGHT' and 'power' in q: q.data.energy = q['power']*(2.6 if 'hall' in q.name or 'wing' in q.name else 1.7 if 'kings' in q.name else 1)
    for n in ('Flame tree', 'Yellowing street tree'): feathers(n)
    for y in (-10.2, -7.3, -4.4, 4.4, 7.3, 10.2):
        for x in (18.5, 23.5, 28.5): lamp((x, YC+y, 3.9), 26)                    # what ninety paper lanterns throw on the stones
    for y in (-1.3, 1.3): lamp((2.45, YC+y, 1.75), 16, '#ff9a45', .2)            # candles
    for y in (-7.4, 7.4):                                                        # the two real floodlights, low behind the granite cubes, aimed at the three figures
        d = bpy.data.lights.new('flood', 'SPOT'); d.energy, d.color, d.spot_size, d.spot_blend, d.shadow_soft_size = 5200, kit.lin('#ffdcae'), math.radians(25), .5, .12; o = bpy.data.objects.new('flood', d); kit.coll('Beauty').objects.link(o); o.location = (7.2, YC+y, .75); o.rotation_euler = (Vector((0, YC, 4.95))-o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_glossy = False
    me = bpy.data.objects['Floor of the square'].data; z = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', z); z = z.reshape(-1, 3); k = (z[:, 2] > .003) & (z[:, 2] < .0155); z[k, 2] *= .07; me.vertices.foreach_set('co', z.ravel()); me.update()      # the dark bands lie flat: no shadow lines close to the lens
    kit.paint(); p = next(n for n in bpy.data.materials['M_plaza_paving'].node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Roughness'].default_value = .40; p.inputs['Specular IOR Level'].default_value = .30      # worn granite, not a mirror


def cat_model():
    """the kitten's Blender file is not in git; a worktree borrows it from the main folder beside it"""
    f = next(q for q in (kit.WORLD/'kitten/kitten.blend', kit.WORLD.parent/'world/kitten/kitten.blend') if q.exists())
    with bpy.data.libraries.load(str(f), link=False) as (a, b): b.collections = ['Kitten']; b.actions = ['sit']


def sit(cat, turn, face):
    """the kitten sits down and looks up; two soft warm lamps for the fur"""
    rig = bpy.data.objects['KittenRig']; act = bpy.data.actions['sit']; rig.animation_data_create(); rig.animation_data.action = act
    if hasattr(rig.animation_data, 'action_slot') and act.slots: rig.animation_data.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(act.frame_range[1])); bpy.context.view_layer.update(); keep = {b.name: b.matrix_basis.copy() for b in rig.pose.bones}; rig.animation_data.action = None
    for b in rig.pose.bones: b.matrix_basis = keep[b.name]
    for name, share in (('neck.01', .3), ('ctrl_head', .7)):
        p = rig.pose.bones[name]; m = p.bone.matrix_local.to_3x3(); q = Matrix.Rotation(math.radians(turn[0])*share, 3, 'Z') @ Matrix.Rotation(-math.radians(turn[1])*share, 3, 'X'); p.matrix_basis = keep[name] @ (m.transposed() @ q @ m).to_4x4()
    x, y, z = cat
    for name, at, hue, power, size in (('warm on the fur', (x+1.5, y-1.7, 1.7), '#ffd3a2', 46, 1.1), ('rim of the fur', (x-1.6, y+.9, 1.5), '#ffb566', 60, .6)):
        o = bpy.data.objects.get(name)
        if not o: d = bpy.data.lights.new(name, 'AREA'); d.shape = 'DISK'; o = bpy.data.objects.new(name, d); kit.coll('Beauty').objects.link(o); o.visible_glossy = False
        o.data.size, o.data.color, o.data.energy = size, kit.lin(hue), power; o.location = at; o.rotation_euler = (Vector((x, y, .5))-Vector(at)).to_track_quat('-Z', 'Y').to_euler()


extras(); cat_model()
for v in views or ['axis']:
    loc, aim, lens, stop, cat, turn, head = VIEWS[v]
    for o in [o for o in kit.coll('Stage').objects if o.name.startswith('KittenHere')]: bpy.data.objects.remove(o)
    kit.context(); kit.stage('dusk') if not bpy.data.objects.get('Sun') else None; kit.kitten(cat, turn); sit(cat, head, None)
    if mode == 'final': kit.shot('card-1', loc, aim, lens, (1920, 1080), 160, 'dusk', stop)
    else: kit.shot(f'scratch/card-{v}', loc, aim, lens, (960, 540), 40, 'dusk', stop)
