"""pictures.py: puts the finished lanna.glb back into an empty Blender file and photographs it. Nothing is shown that is not in the file.

shots:  row                 all models in one picture with a man-high post
        front:NAME side:NAME cat:NAME street:NAME top:NAME far:NAME back:NAME   one model (add @dusk or @day)
        flip:NAME           faces that look the wrong way come out magenta
        cards               the temple yard: six pictures that are kept
        all:KIND@MOOD       every model once, for the sheets
"""
import json, math
import bpy
import numpy as np
import kit
from mathutils import Vector

GLB = {}


def load(path):
    """the file as three.js will see it; both materials get the grain and the metal of the game"""
    for c in ('Scene', 'Stage', 'Beauty', 'Collide', 'Marks'): kit.coll(c)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    kit.Z.update(name='lanna', dir=path.parent); bpy.ops.import_scene.gltf(filepath=str(path.with_suffix('.glb')), merge_vertices=False); body = kit.mat('M_lanna_BODY', '#ffffff', .8, detail='plaster'); gold = kit.mat('GOLD_lanna_GOLD', '#ffffff', .35, .9); GLB.clear()
    for o in list(bpy.data.objects):
        if o.type != 'MESH': continue
        me = o.data; me.color_attributes[0].name = 'Col'
        for i, m in enumerate(me.materials): me.materials[i] = gold if m.name.startswith('GOLD') else body
        GLB[o.name] = me; bpy.data.objects.remove(o)
    J = json.loads(path.with_suffix('.json').read_text())['models']; return J


def place(name, x=0., y=0., turn=0., size=(1, 1, 1)):
    o = bpy.data.objects.new(name, GLB[name]); o.location = (x, y, 0); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, math.radians(turn)); o.scale = size; kit.coll('Scene').objects.link(o); return o


def clear():
    for c in ('Scene', 'Beauty'):
        for o in list(kit.coll(c).objects): bpy.data.objects.remove(o)


def ground(size=400, col='#a08a72', x=0, y=0):
    """paving stones close by, earth further off"""
    m = kit.mat('M_paving_lanna', col, .9, detail='stone'); o = kit.obj('Floor', [(x-size, y-size, 0), (x+size, y-size, 0), (x+size, y+size, 0), (x-size, y+size, 0)], [(0, 1, 2, 3)], m, 'Beauty'); a = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); a.data.foreach_set('color', np.tile([*kit.lin(col), 1.], 4).astype('f4')); return o


def post(x, y, h=1.7):
    """a man-high post, red and white, one stripe is .34 m"""
    for i in range(5):
        c = '#c02a20' if i % 2 == 0 else '#f2ede2'; m = kit.mat('M_post_'+c[1:], c, .6, detail='none'); o = kit.box('Post', (.12, .12, h/5), (x, y, h*(i+.5)/5), m, collection='Beauty'); a = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); a.data.foreach_set('color', np.tile([*kit.lin(c), 1.], len(o.data.loops)).astype('f4'))


def blue_day():
    """blue sky with white heaps of cloud and a high sun; the kit's day has the clouds of the evening"""
    w = bpy.context.scene.world; w.use_nodes = True; n = w.node_tree; n.nodes.clear(); N, K = n.nodes.new, n.links.new; G = N('ShaderNodeTexCoord').outputs['Generated']; sp = N('ShaderNodeSeparateXYZ'); K(G, sp.inputs[0]); z = sp.outputs['Z']
    r = N('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].color = (*kit.lin('#cfe2ee'), 1); e[1].color = (*kit.lin('#2f6cb8'), 1); e[1].position = .75; r.color_ramp.elements.new(.18).color = (*kit.lin('#86b7e2'), 1); K(z, r.inputs[0])
    def M(op, a, b): q = N('ShaderNodeMath'); q.operation = op; [K(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return q.outputs[0]
    d = M('ADD', M('MAXIMUM', z, 0.), .16); cx = N('ShaderNodeCombineXYZ'); K(M('DIVIDE', sp.outputs['X'], d), cx.inputs[0]); K(M('DIVIDE', sp.outputs['Y'], d), cx.inputs[1]); t = N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = .62; t.inputs['Detail'].default_value = 7; K(cx.outputs[0], t.inputs['Vector'])
    m = N('ShaderNodeMapRange'); m.interpolation_type = 'SMOOTHSTEP'; m.inputs[1].default_value = .52; m.inputs[2].default_value = .70; K(t.outputs[0], m.inputs[0]); mx = N('ShaderNodeMixRGB'); K(M('MULTIPLY', m.outputs[0], .85), mx.inputs[0]); K(r.outputs[0], mx.inputs[1]); mx.inputs[2].default_value = (.93, .95, .97, 1); bg = N('ShaderNodeBackground'); K(mx.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1.25; o = N('ShaderNodeOutputWorld'); K(bg.outputs[0], o.inputs[0])
    s = bpy.data.objects['Sun']; s.data.energy = 6.2; s.data.color = kit.lin('#fff1da'); a, el = math.radians(SUN[0]), math.radians(SUN[1]); s.rotation_euler = Vector((math.sin(a)*math.cos(el), math.cos(a)*math.cos(el), math.sin(el))).to_track_quat('Z', 'Y').to_euler()


SUN = [148, 36]                                                             # where the sun stands in the daylight pictures: compass direction and height; the halls look to the south


def shot(name, loc, aim, lens, mood='day', size=(960, 600), samples=32):
    s = bpy.context.scene
    if s.get('mood') != mood: kit.stage(mood); mood == 'day' and blue_day()
    kit.shot(name, loc, aim, lens, size, samples, mood, city=False)


def flipped():
    """paint the back of every face magenta"""
    for m in {m for me in GLB.values() for m in me.materials}:
        t = m.node_tree; N, K = t.nodes.new, t.links.new; g = N('ShaderNodeNewGeometry'); e = N('ShaderNodeEmission'); e.inputs[0].default_value = (1, 0, 1, 1); e.inputs[1].default_value = 3; o = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL'); mx = N('ShaderNodeMixShader'); p = o.inputs[0].links[0].from_socket
        K(g.outputs['Backfacing'], mx.inputs[0]); K(p, mx.inputs[1]); K(e.outputs[0], mx.inputs[2]); K(mx.outputs[0], o.inputs[0])


def one(kind, name, J, mood, tag=''):
    clear(); ground(); place(name); q = J[name]; w, l, h = q['width'], q['length'], q['height']; b = max(w, l); y0 = q['box'][0][1]
    if kind != 'top': post(w*.5+.6, y0-.4)
    f = f'{kind}-{name}{tag}'.lower(); see = lambda lens, k=1.12, a=1.6: max(w*1.25, h*k*a)*lens/36           # how far back the whole of it fits into the picture
    d = see(35); far = {'front': ((0, y0-d, 1.6), (0, 0, h*.47), 35), 'side': ((max(w, l)*.62+w*.3+h*.25, y0-h*.75-l*.10, 1.6), (w*.03, -l*.06, h*.42), 27), 'cat': ((w*.36, y0-3.0-h*(.12 if h < 1.3*w else .42), .6), (0, y0+l*.10, h*(.36 if h < 1.3*w else .40)), 20), 'street': ((-w*.55-l*.22-2, y0-6-h*.35, 1.6), (0, -l*.16, h*.42), 28),
        'top': ((b*.75+9, y0-b*.45-12, 24+h), (0, 0, h*.35), 40), 'back': ((w*.8+l*.35+3, l*.5+h*.9+2, 1.6), (0, l*.06, h*.42), 27)}
    a, c, lens = far[kind]; shot(f, a, c, lens, mood)


def near_far(name, J, mood='day', d=150., tag='', turn=35, size=(960, 480), samples=48):
    """near (left) and far (right) side by side, seen from the distance where they change places, through a long lens that fills the picture"""
    clear(); ground(); q = J[name]; w, l, h = q['width'], q['length'], q['height']; c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); g = (w*c+l*s)*.5+.6; place(name, -g, 0, turn); place(name+'_FAR', g, 0, turn)
    wide = max(4*g*1.06, h*1.25*size[0]/size[1]); shot(f'far-{name}{tag}'.lower(), (0, -d, 9), (0, 0, h*.46), 36*d/wide, mood, size, samples)


def row(J, names, mood='day', name='row', size=(1920, 1080), samples=32, loc=None, aim=None, lens=None):
    """everything on one square: big halls behind, small things in front"""
    clear(); ground(600)
    spots = dict(VIHARN_L=(-36, 27, 32), VIHARN_M=(-12, 27, 32), UBOSOT=(8, 26, 32), TEAK_HALL=(27, 25, 32), HO_TRAI=(45, 23, 32), CHEDI_BELL=(-40, 0, 12), CHEDI_GOLD=(-26, 1, 12), CHEDI_NICHES=(-13, 0, 12), CHEDI_BURMESE=(0, 0, 0), CHEDI_RUIN=(12.5, 0, 0), BELL_TOWER=(22, 0, -12), KUTI_L=(36, -2, 28), KUTI_S=(50, -6, 28),
                 SALA=(-27, -20, 18), GATE_KHONG=(-6, -21, 0))
    for n in names:
        if n in spots and n in GLB: place(n, *spots[n])
    if 'WALL' in names:
        for i in range(1, 6): place('WALL', -4.65+4*i, -21, 0)
        for i in range(3): place('WALL', -11.35-4*i, -21, 0)
    post(4, -23); post(-20, -24); post(27, -14); shot(name, loc or (4, -63, 21), aim or (3.5, 8, 2.5), lens or 24, mood, size, samples)


def take(path, shots, say, arg):
    J = load(path); say('read back', len(GLB), 'models')
    for q in shots:
        q, _, mood = q.partition('@'); kind, _, name = q.partition(':'); mood = mood or 'day'; tag = '' if mood == 'day' else '-'+mood
        if kind == 'row': row(J, [n for n in J if not n.endswith('_FAR')], mood, 'row'+tag, size=(1600, 900))
        elif kind == 'far': near_far(name, J, mood, tag=tag)
        elif kind == 'near':                                                # near:NAME:x,y,z:x,y,z:lens  a free look at one model
            n, p, c, l = name.split(':'); clear(); ground(); place(n); shot(f'near-{n}{tag}'.lower(), tuple(map(float, p.split(','))), tuple(map(float, c.split(','))), float(l), mood)
        elif kind == 'flip': flipped(); one('side', name, J, mood, '-flip')
        elif kind == 'cards': import cards; cards.take(J, say)
        elif kind == 'air': import cards; cards.air(J, say)
        elif kind == 'all': import cards; cards.every(J, name, mood, say)              # all:cat@dusk
        else: one(kind, name, J, mood, tag)
        say('picture', q, mood)
