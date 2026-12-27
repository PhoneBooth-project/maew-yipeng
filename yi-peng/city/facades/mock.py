"""mock.py: a test street made only of the finished files (colour.webp, light.webp, parts.glb), to judge seams, scale and repetition as the game would show them.

    $slot --factory-startup --python mock.py -- wall            6 x 3 cells in random order, day and dusk, from 6 m, 20 m and 80 m
    $slot --factory-startup --python mock.py -- street          a row of plausible houses
    $slot --factory-startup --python mock.py -- parts           every part of the box on its own
"""
import sys, math, json, random, time
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE))
import bpy
import numpy as np
from mathutils import Vector
from bits import lin

ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['wall']; OPT = dict(a.split('=', 1) for a in ARGS if '=' in a); OUT = HERE/'mock'; OUT.mkdir(exist_ok=True); CELLS = [c['name'] for c in json.loads((HERE/'cells.json').read_text())]
TINTS = ['#f4efe2', '#efe2c4', '#dfe8d6', '#c9dccb', '#f0d6cc', '#e9e2d4', '#cfdde4', '#f2e3b3', '#e6c9b4', '#dcd8cf', '#f6f2ea', '#b9d0c4']


def clear():
    for b in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.images):
        for x in list(b): b.remove(x)


def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); p = t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(p.outputs[0], o.inputs[0]); p.inputs['Roughness'].default_value = .85; return m, t, p


def wall_material(night):
    """the lead's shader in small: colour * mix(white, tint, alpha) + light * on"""
    m, t, p = nodes('Wall'); N, K = t.nodes.new, t.links.new; size = '-half' if 'half' in ARGS else ''
    def tex(f): i = bpy.data.images.load(str(HERE/f'{f}{size}.webp')); i.alpha_mode = 'CHANNEL_PACKED'; q = N('ShaderNodeTexImage'); q.image = i; q.interpolation = 'Linear'; return q
    a, b = tex('colour'), tex('light'); ti, on = N('ShaderNodeAttribute'), N('ShaderNodeAttribute'); ti.attribute_name = 'tint'; on.attribute_name = 'on'; mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (1, 1, 1, 1); K(a.outputs['Alpha'], mx.inputs[0]); K(ti.outputs['Color'], mx.inputs[7]); mu = N('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; K(a.outputs['Color'], mu.inputs[6]); K(mx.outputs[2], mu.inputs[7]); K(mu.outputs[2], p.inputs['Base Color'])
    K(b.outputs['Color'], p.inputs['Emission Color']); s = N('ShaderNodeMath'); s.operation = 'MULTIPLY'; K(on.outputs['Fac'], s.inputs[0]); s.inputs[1].default_value = night; K(s.outputs[0], p.inputs['Emission Strength']); return m


def plain(name, col, rough=.9):
    m = bpy.data.materials.get(name)
    if m: return m
    m, t, p = nodes(name); p.inputs['Base Color'].default_value = (*lin(col), 1); p.inputs['Roughness'].default_value = rough; return m


class Town:
    def __init__(s, night=0.): s.V, s.F, s.UV, s.T, s.On = [], [], [], [], []; s.night = night; s.c = bpy.context.scene.collection; s.lib = {}
    def cell(s, name, x, z, tint, on=1., flip=False, y=0.):
        i = CELLS.index(name); u, v = (i % 8)/8, 1-(i//8+1)/8; e, f = .5/4096, .5/3280; k = len(s.V); s.V += [(x, y, z), (x+4, y, z), (x+4, y, z+3.2), (x, y, z+3.2)]; s.F.append((k, k+1, k+2, k+3)); a = [(u+e, v+f), (u+.125-e, v+f), (u+.125-e, v+.125-f), (u+e, v+.125-f)]; s.UV += [a[1], a[0], a[3], a[2]] if flip else a; s.T.append((*lin(tint), 1)); s.On.append(on)
    def box(s, name, col, x0, x1, y0, y1, z0, z1):
        me = bpy.data.meshes.new(name); V = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]; me.from_pydata(V, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); me.materials.append(plain(name, col)); o = bpy.data.objects.new(name, me); s.c.objects.link(o); return o
    def parts(s):
        bpy.ops.import_scene.gltf(filepath=str(HERE/'parts.glb')); got = [o for o in bpy.context.selected_objects if o.type == 'MESH']
        for n in ('PART', 'PART_GLOW'):
            m, t, p = nodes('My'+n); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = got[0].data.color_attributes[0].name; ob = t.nodes.new('ShaderNodeObjectInfo'); mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (1, 1, 1, 1); t.links.new(a.outputs['Alpha'], mx.inputs[0]); t.links.new(ob.outputs['Color'], mx.inputs[7]); mu = t.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; t.links.new(a.outputs['Color'], mu.inputs[6]); t.links.new(mx.outputs[2], mu.inputs[7]); t.links.new(mu.outputs[2], p.inputs['Base Color'])
            if n == 'PART_GLOW': t.links.new(a.outputs['Color'], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.6*s.night
        for o in got:
            for k, m in enumerate(o.data.materials): o.data.materials[k] = bpy.data.materials['MyPART_GLOW' if 'GLOW' in m.name else 'MyPART']
            s.lib[o.name] = o.data; bpy.data.objects.remove(o)
    def put(s, name, x, y, z, tint='#ffffff', rot=0.): o = bpy.data.objects.new(name, s.lib[name]); o.location = (x, y, z); o.rotation_euler.z = rot; o.color = (*lin(tint), 1); s.c.objects.link(o); return o
    def done(s):
        me = bpy.data.meshes.new('Walls'); me.from_pydata(s.V, [], s.F); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', np.array(s.UV, 'f4').ravel()); a = me.attributes.new('tint', 'FLOAT_COLOR', 'FACE'); a.data.foreach_set('color', np.array(s.T, 'f4').ravel()); a = me.attributes.new('on', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.array(s.On, 'f4')); me.materials.append(wall_material(s.night)); o = bpy.data.objects.new('Walls', me); s.c.objects.link(o)


def light(hour):
    s = bpy.context.scene; w = bpy.data.worlds.new('Sky'+hour); s.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); N, K = t.nodes.new, t.links.new; sp = N('ShaderNodeSeparateXYZ'); K(N('ShaderNodeTexCoord').outputs['Generated'], sp.inputs[0]); r = N('ShaderNodeValToRGB'); K(sp.outputs[2], r.inputs[0]); e = r.color_ramp; lo, hi, st = dict(day=('#d5e4ee', '#5f93c9', 1.05), dusk=('#8a6f86', '#26305a', .34))[hour]
    e.elements[0].color = (*lin(lo), 1); e.elements[1].color = (*lin(hi), 1); e.elements[1].position = .55; b = N('ShaderNodeBackground'); K(r.outputs[0], b.inputs[0]); b.inputs[1].default_value = st; K(b.outputs[0], N('ShaderNodeOutputWorld').inputs[0]); d = bpy.data.lights.new('Sun', 'SUN'); d.energy, d.color, d.angle = (3.6, (1., .93, .82), .01) if hour == 'day' else (.12, (.62, .70, 1.), .05); o = bpy.data.objects.new('Sun', d); s.collection.objects.link(o); o.rotation_euler = (math.radians(46), 0, math.radians(38))
    s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(q, 'use', q.type == 'METAL') for q in p.devices]; s.cycles.device = 'GPU'; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.max_bounces = 4; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Punchy'; s.view_settings.exposure = .95 if hour == 'day' else .55; s.render.image_settings.file_format = 'WEBP'; s.render.image_settings.quality = 88


def shot(name, loc, aim, lens=28, size=(1280, 720), samples=40):
    s = bpy.context.scene; c = bpy.data.objects.get('Cam') or bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    if c.name not in s.collection.objects: s.collection.objects.link(c)
    c.location = loc; c.rotation_euler = (Vector(aim)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; c.data.clip_end = 900; s.camera = c; s.render.resolution_x, s.render.resolution_y = size; s.cycles.samples = samples; s.render.filepath = str(OUT/f'{name}.webp'); t = time.time(); bpy.ops.render.render(write_still=True); print('MOCK', name, round(time.time()-t, 1), 's', flush=True)


def pavement(t, x0, x1):
    t.box('Road', '#4d4b4a', x0-60, x1+60, -90, -2.4, -.2, -.12); t.box('Walk', '#a19a8f', x0-60, x1+60, -2.4, .6, -.2, .0)
    for k in range(int((x1-x0)/1.)+1): t.box('KerbR' if k % 2 else 'KerbW', '#b9473c' if k % 2 else '#e6e2d8', x0+k, x0+k+1, -2.5, -2.38, -.2, .02)


GROUND, UPPER = CELLS[:32], CELLS[32:48]+['teak_boards_window', 'teak_boards', 'teak_balcony', 'school_windows', 'small_window', 'plaster_stained']


def wall(hour, seed=7):
    """6 x 3 cells in random order, every cell with a tint of its own: the hardest test for the seams"""
    clear(); r = random.Random(seed); t = Town(0. if hour == 'day' else 1.25); t.parts(); pavement(t, -12, 36); g, u = r.sample(GROUND, 6), r.sample(UPPER, 12)
    for i in range(6):
        for f, n in enumerate((g[i], u[i], u[i+6])): t.cell(n, i*4, f*3.2, r.choice(TINTS), 1. if f == 0 or r.random() < .6 else 0.)
    t.box('Roof', '#8f8a80', 0, 24, .02, 9, 9.6, 9.9); t.box('Back', '#cfc9bb', 0, 24, .3, 9, 0, 9.6); t.done(); light(hour); return g, u


def street(hour, seed=3):
    """plausible houses: one to four units of a kind, the ground floor differs from unit to unit"""
    clear(); r = random.Random(seed); t = Town(0. if hour == 'day' else 1.25); t.parts(); x = 0; pavement(t, 0, 128); bag = []
    kinds = [('shop', ['windows_three_ac', 'windows_grille', 'louvre_glass', 'balcony_steel_rail', 'vent_blocks_window', 'closed_wall_ac', 'teak_shutters', 'laundry_line', 'balcony_plants']), ('teak', ['teak_boards_window', 'teak_balcony', 'teak_boards']), ('stay', ['hotel_balcony', 'hotel_window', 'french_windows', 'brick_arch', 'balcony_concrete']), ('new', ['glass_big', 'office_band', 'hotel_window'])]
    while x < 120:
        k, ups = r.choices(kinds, (6, 2, 2, 1))[0]; n = r.choice((1, 2, 2, 3, 4)); fl = dict(shop=r.choice((1, 2, 2, 3)), teak=1, stay=r.choice((2, 3)), new=2)[k]; tint = r.choice(TINTS); main = r.choice(ups)
        for i in range(n):
            if not bag: bag = r.sample([g for g in GROUND if g not in ('garden_wall_with_gate',)], 31)
            g = 'teak_house_ground' if k == 'teak' and r.random() < .5 else bag.pop(); open_ = CELLS.index(g) > 7; t.cell(g, x+i*4, 0, tint, 1. if open_ or r.random() < .3 else 0., flip=r.random() < .4)
            own = tint if r.random() < .75 else r.choice(TINTS)
            for f in range(fl): t.cell(main if r.random() < .72 else r.choice(ups), x+i*4, 3.2*(f+1), own, 1. if r.random() < .5 else 0., flip=r.random() < .4)
            if k == 'shop' or r.random() < .3: t.put('CANOPY', x+i*4+2, 0, 3.02, tint)
            elif k == 'teak': t.put('CANOPY_TILES', x+i*4+2, 0, 3.05)
            q = r.random(); col = r.choice(['#b9473c', '#2f7f86', '#3f6fa0', '#d9a63c', '#4f8a5a', '#a8563a'])
            if q < .3: t.put(r.choice(['AWNING_STRIPE', 'AWNING_PLAIN', 'AWNING_ROLL']), x+i*4+2, -.02, 2.95, col)
            if r.random() < .45: t.put('SIGN_FLAT', x+i*4+2, 0, 3.75, r.choice(['#c8433a', '#f2efe7', '#2f5a48', '#33476b', '#e3b03a']))
            if r.random() < .22: t.put('SIGN_BLADE', x+i*4+.0, 0, 4.4, r.choice(['#c8433a', '#f2efe7', '#2f5a48', '#e3b03a']))
            if r.random() < .3: t.put('PLANT_ROW', x+i*4+r.choice((.9, 3.1)), 0, 0)
            if r.random() < .14: t.put('PLANT_BIG', x+i*4+.4, 0, 0)
            if r.random() < .10: t.put('BENCH_TABLE', x+i*4+2, 0, 0)
            if r.random() < .25: t.put('LANTERN_LANNA', x+i*4+r.choice((.05, 3.95)), 0, 2.75)
            top = 3.2*(fl+1)
            if r.random() < .5: t.put(r.choice(['WATER_TANK_STEEL', 'WATER_TANK_BLUE', 'DISH']), x+i*4+r.uniform(.8, 3.2), r.uniform(1.2, 4), top)
            if r.random() < .2 and fl > 1: t.put('ROOF_HUT', x+i*4+2, 5, top, tint)
        h = 3.2*(fl+1); t.box('Wall%d' % int(x), tint, x, x+4*n, .3, 11, 0, h-.05); t.box('Roof', '#8f8a80', x, x+4*n, .0, 11, h-.05, h+.35 if k != 'teak' else h+.1)
        if k == 'teak': me = bpy.data.meshes.new('Gable'); w = 4*n; me.from_pydata([(x-.4, -.7, h-.1), (x+w+.4, -.7, h-.1), (x+w+.4, 5, h+2.6), (x-.4, 5, h+2.6), (x-.4, 10.7, h-.1), (x+w+.4, 10.7, h-.1)], [], [(0, 1, 2, 3), (3, 2, 5, 4), (0, 3, 4), (1, 5, 2)]); me.materials.append(plain('Tiles', '#7a4636')); t.c.objects.link(bpy.data.objects.new('Gable', me))
        x += 4*n+(0 if r.random() < .8 else 1.6)
    t.done(); light(hour); return x


def show_parts():
    """all parts along one wall, seven pictures of three neighbours"""
    clear(); t = Town(.6); t.parts(); L = ['AWNING_STRIPE', 'AWNING_PLAIN', 'AWNING_ROLL', 'CANOPY', 'CANOPY_TILES', 'BALCONY_STEEL', 'BALCONY_CONCRETE', 'BALCONY_TEAK', 'AC_UNIT', 'SIGN_FLAT', 'SIGN_BLADE', 'LANTERN_LANNA', 'PLANT_BIG', 'PLANT_ROW', 'BENCH_TABLE', 'WATER_TANK_STEEL', 'WATER_TANK_BLUE', 'DISH', 'ROOF_HUT']; t.box('Floor', '#a19a8f', -40, 160, -60, 30, -.2, -.0); t.box('W', '#d9d3c6', -3, 78, 0, .2, 0, 3.6)
    for i, n in enumerate(L): stand = n.startswith(('PLANT', 'BENCH', 'WATER', 'DISH', 'ROOF')); t.put(n, i*4.6, -1.0 if n.startswith(('WATER', 'DISH')) else 0. if not n.startswith('ROOF') else -1.6, 0 if stand else 2.7 if 'AWN' in n or 'CAN' in n else 1.5 if 'BALC' in n else 1.7 if n != 'LANTERN_LANNA' else 2.5, '#b9473c' if 'AWN' in n else '#efe2c4' if n.startswith(('CAN', 'BALC', 'ROOF')) else '#e3b03a' if 'SIGN' in n else '#ffffff')
    light('day')
    for i in range(7): x = i*3*4.6+4.6; shot(f'parts-{i+1}', (x-3.2, -8.2, 1.5 if i < 5 else 3.4), (x+.1, 0, 1.9 if i < 5 else 1.2), 24, (1100, 500), 32)


if 'parts' in ARGS: show_parts()
if 'wall' in ARGS:
    for hour in OPT.get('hours', 'day,dusk').split(','):
        names = wall(hour, int(OPT.get('seed', 7))); print('MOCK ground', names[0], 'upper', names[1], flush=True); [shot(f'wall-{hour}-{d}m', *q) for d, q in (('6', ((7.2, -6.0, 1.6), (9.4, 0, 2.5), 24)), ('20', ((12, -20, 1.7), (12, 0, 4.6), 30)), ('80', ((30, -80, 2.2), (12, 0, 5.), 40))) if d in OPT.get('from', '6,20,80').split(',')]
if 'street' in ARGS:
    for hour in OPT.get('hours', 'day,dusk').split(','): x = street(hour, int(OPT.get('seed', 3))); [shot(f'street-{hour}-{d}', *q) for d, q in (('walk', ((14, -5.2, 1.5), (30, -.5, 3.4), 24)), ('20m', ((40, -20, 1.7), (44, 0, 4.6), 28)), ('80m', ((50, -80, 3.), (60, 0, 6.), 34))) if d in OPT.get('from', 'walk,20m,80m').split(',')]
