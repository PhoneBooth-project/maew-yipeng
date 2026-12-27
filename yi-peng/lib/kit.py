"""kit.py: one toolbox for every scene of the Chiang Mai world, so that all scenes stand in one real city.

Inside Blender (each scene has its own build.py):
    import sys; sys.path.insert(0, '../../lib'); import kit
    S = kit.fresh('thaphae')          # empty file; S = the real plan of the place (zones/<zone>/site.json): roads, water, buildings with heights, trees, stairs, joins
    wood = kit.mat('M_teak', 'teak', rough=.65)
    ...build inside the rectangle S['cut'] = (x0, y0, x1, y1)...
    kit.finish()                      # paints, bakes shade into vertex colours, checks the rules, writes zone.json + <zone>.glb + <zone>.blend
    kit.shot('look-gate', loc=(20, -14, 5), aim=(0, 0, 4), lens=35)          # quick picture, 960x540, with the real city around it
    kit.kitten((3, -4, 0), heading=.5)                                       # our kitten, for pictures only
"""
import bpy, bmesh, json, math, sys, time
import numpy as np
from mathutils import Matrix, Vector
from pathlib import Path

WORLD = Path(__file__).resolve().parent.parent
LOOK = json.loads((WORLD/'lib/look.json').read_text())
SITE = {}                                                                       # the real plan, filled by fresh()
PAL = dict(brick='#a9674c', brick_old='#94604a', brick_dark='#74493a', plaster='#e9dcc3', teak='#6b4129', teak_dark='#432819', teak_red='#7d3b26', roof='#7a4432',
           roof_old='#5c4438', gold='#e8b23c', gold_deep='#b9791f', lacquer='#a5281f', naga_green='#2f7d5a', naga_blue='#2c5f8f', stone='#9c9488', stone_dark='#6d675f',
           paving='#a98f78', asphalt='#55504f', soil='#7b5b41', sand='#c9ae84', grass='#5c7f3c', leaf='#3f6b35', leaf_light='#7c9a42', leaf_dark='#28482c', bark='#5a4433',
           bamboo='#a9a04e', water='#1f7a7c', moss='#5f6f3a', red_truck='#c42a22', cloth_red='#c8352b', cloth_orange='#e8842c', cloth_yellow='#f0c23c', cloth_pink='#e0709a',
           cloth_purple='#7a4a9c', cloth_white='#f4ead8', lantern='#ffb45a', lantern_red='#ff6a3c', lantern_white='#ffe6b8', lantern_pink='#ff8fa8')
Z = dict(name=None)


def lin(h):
    c = [int(h.lstrip('#')[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in c)


def fresh(zone):
    """empty file for one scene: metres, Z up, +X east, +Y north, origin and rectangle as in site.json. Gives the real plan back."""
    for b in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for x in list(b): b.remove(x)
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)
    _site(zone); bpy.context.scene.unit_settings.system = 'METRIC'
    for n in ('Scene', 'Beauty', 'Collide', 'Marks', 'Stage'): coll(n)
    return SITE


def _site(zone):
    Z.update(name=zone, dir=WORLD/'zones'/zone); SITE.clear(); SITE.update(json.loads((Z['dir']/'site.json').read_text()))
    m = json.loads((WORLD/'city/hill.json').read_text()); Z['hill'] = (m, np.frombuffer((WORLD/'city/hill.bin').read_bytes(), '<i2').reshape(m['nz'], m['nx'])*m['unit'])


def ground(x, y):
    """height of the land at site place (x, y), 0 at the site's origin. Flat 0 in the city; the real mountain at doisuthep. Works on arrays too.
    Your own ground must have this height where it meets the edge of the rectangle."""
    m, a = Z['hill']; X, Y = np.asarray(x, float)+SITE['at_city'][0], SITE['at_city'][1]-np.asarray(y, float); u, v = (X-m['x0'])/m['step'], (Y-m['z0'])/m['step']
    i, j = np.clip(np.floor(u).astype(int), 0, m['nx']-2), np.clip(np.floor(v).astype(int), 0, m['nz']-2); s, t = np.clip(u-i, 0, 1), np.clip(v-j, 0, 1)
    h = a[j, i]*(1-s)*(1-t)+a[j, i+1]*s*(1-t)+a[j+1, i]*(1-s)*t+a[j+1, i+1]*s*t; q = Z.setdefault('ground0', {}); k = Z['name']
    if k not in q: q[k] = 0.; q[k] = float(ground(0., 0.))
    r = h-q[k]; return float(r) if np.ndim(r) == 0 else r


def coll(name):
    c = bpy.data.collections.get(name)
    if not c: c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c


DETAIL = dict(none=0, stone=1, plaster=2, wood=3, tile=4, leaf=5, cloth=6, soil=7, metal=8, water=9)      # the game's shader knows the same nine


def mat(name, col, rough=.75, metal=0., glow=0., detail=None):
    """one material. Names: M_ plain, GOLD_ temple gold, GLOW_ lights at night, WATER_ water (moves), LEAF_ sways in the wind, CLOTH_ flags and paper.
    The colour lives in the vertex colour 'Col'. detail = the grain of the surface, made by noise here and by the same noise in the game:
    stone, plaster, wood, tile, leaf, cloth, soil, metal, none. Guessed from the name when left out."""
    m = bpy.data.materials.get(name)
    if m: return m
    kind = name.split('_')[0]; assert kind in ('M', 'GOLD', 'GLOW', 'WATER', 'LEAF', 'CLOTH'), name
    if not detail:
        w = name.lower(); hit = [v for k, v in dict(brick='stone', stone='stone', rock='stone', laterite='stone', plaster='plaster', wall='plaster', teak='wood', wood='wood', plank='wood', bark='wood', bamboo='wood', roof='tile', tile='tile', soil='soil', sand='soil', grass='soil', ground='soil', paving='stone', asphalt='stone', iron='metal', steel='metal').items() if k in w]
        detail = dict(GOLD='metal', GLOW='none', WATER='water', LEAF='leaf', CLOTH='cloth').get(kind) or (hit[0] if hit else 'plaster')
    col = PAL.get(col, col); m = bpy.data.materials.new(name); m['col'] = col; m['detail'] = detail; m.use_nodes = True; t = m.node_tree; N, K = t.nodes.new, t.links.new
    p = next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED'); a = N('ShaderNodeVertexColor'); a.layer_name = 'Col'
    if kind == 'GOLD': rough, metal = min(rough, .3), max(metal, .9)
    if kind == 'WATER': rough, metal = .05, 0.
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; colour = a.outputs['Color']; g = N('ShaderNodeNewGeometry'); pos = g.outputs['Position']
    def noise(scale, detail_=4., stretch=None):
        n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail_
        if stretch: mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; K(pos, mp.inputs[0]); K(mp.outputs[0], n.inputs['Vector'])
        else: K(pos, n.inputs['Vector'])
        return n.outputs[0]
    #        (scale, stretch, bump strength, bump distance, colour change)
    how = LOOK['grain'].get(detail)
    if how:
        sc, stretch, st, di, ch = how; f = noise(sc, 5., stretch); f2 = noise(sc*.13, 3.); bu = N('ShaderNodeBump'); bu.inputs['Strength'].default_value = st; bu.inputs['Distance'].default_value = di; K(f, bu.inputs['Height']); K(bu.outputs[0], p.inputs['Normal'])
        ad = N('ShaderNodeMath'); ad.operation = 'ADD'; K(f, ad.inputs[0]); K(f2, ad.inputs[1]); mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value = .7; mr.inputs[2].default_value = 1.3; mr.inputs[3].default_value = 1-ch; mr.inputs[4].default_value = 1+ch*.6; K(ad.outputs[0], mr.inputs[0])
        mu = N('ShaderNodeVectorMath'); mu.operation = 'SCALE'; K(colour, mu.inputs[0]); K(mr.outputs[0], mu.inputs['Scale']); colour = mu.outputs[0]
    if kind == 'WATER': f3 = noise(3.2, 3.); b2 = N('ShaderNodeBump'); b2.inputs['Strength'].default_value = .35; b2.inputs['Distance'].default_value = .05; K(f3, b2.inputs['Height']); K(p.inputs['Normal'].links[0].from_socket, b2.inputs['Normal']); K(b2.outputs[0], p.inputs['Normal']); p.inputs['IOR'].default_value = 1.33
    K(colour, p.inputs['Base Color'])
    if kind in ('LEAF','CLOTH'):   # light shines through leaves
        tr = N('ShaderNodeBsdfTranslucent'); K(colour, tr.inputs[0]); mx = N('ShaderNodeMixShader'); mx.inputs[0].default_value = .35; o = next(q for q in t.nodes if q.type == 'OUTPUT_MATERIAL'); K(p.outputs[0], mx.inputs[1]); K(tr.outputs[0], mx.inputs[2]); K(mx.outputs[0], o.inputs[0])
    if kind == 'GLOW':
        glow = glow or LOOK['glow']['default']; K(a.outputs['Color'], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = glow
    m['glow'] = glow; m.diffuse_color = (*lin(col), 1); m.use_backface_culling = False
    return m


def obj(name, verts, faces, material, collection='Scene', smooth=False):
    """mesh object from lists. material may be one material or a list with a matching per-face index list in faces=(faces, idx)."""
    me = bpy.data.meshes.new(name); idx = None
    if isinstance(faces, tuple): faces, idx = faces
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update()
    for m in (material if isinstance(material, (list, tuple)) else [material]): me.materials.append(m)
    if idx is not None: me.polygons.foreach_set('material_index', idx)
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); coll(collection).objects.link(o); return o


def box(name, size, loc, material, rot=0., bevel=0., collection='Scene'):
    """box with its middle at loc; bevel in metres softens the edges (use it: soft edges catch the light)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges, offset=min(bevel, min(size)*.45), segments=2, profile=.6, affect='EDGES')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(material)
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler.z = rot; coll(collection).objects.link(o); return o


def lathe(name, profile, material, loc=(0, 0, 0), seg=32, smooth=True, square=False):
    """turn a profile [(radius, z), ...] round Z: chedis, pots, finials. square=True gives stepped square chedis (4 corners)."""
    n = 4 if square else seg; v, f = [], []
    for r, z in profile:
        for i in range(n):
            a = 2*math.pi*(i+.5)/n if square else 2*math.pi*i/n; k = math.sqrt(2) if square else 1; v.append((r*k*math.cos(a), r*k*math.sin(a), z))
    for j in range(len(profile)-1):
        for i in range(n): f.append((j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i))
    f += [tuple(reversed(range(n))), tuple((len(profile)-1)*n+i for i in range(n))]
    o = obj(name, v, f, material, smooth=smooth and not square); o.location = loc; return o


def copy(o, loc, rot=0., scale=1., collection='Scene'):
    """a linked copy (shares the mesh). Use it for everything that repeats: the game draws all copies in one go."""
    c = bpy.data.objects.new(o.name, o.data); c.location = loc; c.rotation_euler = (o.rotation_euler.x, o.rotation_euler.y, rot) if not isinstance(rot, (tuple, list)) else rot
    c.scale = (scale,)*3 if not isinstance(scale, (tuple, list)) else scale; coll(collection).objects.link(c); return c


def join(objects, name):
    """merge objects into one mesh (fewer draw calls). Do it for things that never repeat."""
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = name; return o


def collide(kind, size, loc, rot=(0, 0, 0)):
    """invisible box the kitten cannot walk through or can stand on. kind: WALL, FLOOR, RAMP (use a tilted RAMP over every stair)."""
    o = box(f'COL_{kind}', size, loc, _plain(), collection='Collide'); o.rotation_euler = rot; o.display_type = 'WIRE'; o.hide_render = True; return o


def collide_mesh(verts, faces, kind='GROUND'):
    """invisible ground of any shape (a hillside, a curved bank), at most a few thousand triangles. The kitten stands on it."""
    o = obj(f'COL_{kind}', verts, faces, _plain(), collection='Collide'); o.display_type = 'WIRE'; o.hide_render = True; return o


def _plain():
    m = bpy.data.materials.get('COL') or bpy.data.materials.new('COL'); return m


def mark(name, loc, rot=0., **props):
    """a named point for the game: SPAWN, LANTERN_1..5, LAMP_x(color, reach), FX_x(kind), BELL_x, NPC_x(kind), RIDE_1..n."""
    e = bpy.data.objects.new(name, None); e.location = loc; e.rotation_euler.z = rot; e.empty_display_size = .5; coll('Marks').objects.link(e)
    for k, v in props.items(): e[k] = v
    return e


def sign(text, height, material, loc=(0, 0, 0), rot=(math.pi/2, 0, 0), depth=.03):
    """correct Thai lettering as a mesh. The text must be in lib/signs.json: add it with  uv run lib/make_signs.py 'ข้อความ'"""
    d = json.loads((WORLD/'lib/signs.json').read_text())[text]; cu = bpy.data.curves.new('Sign', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = depth/2
    for c in d['contours']:
        s = cu.splines.new('POLY'); s.points.add(len(c)-1); s.use_cyclic_u = True
        for q, (x, y) in zip(s.points, c): q.co = ((x-d['width']/2)*height, y*height, 0, 1)
    t = bpy.data.objects.new('Sign', cu); bpy.context.scene.collection.objects.link(t); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t); me.materials.clear(); me.materials.append(material)
    o = bpy.data.objects.new('Sign', me); o.location = loc; o.rotation_euler = rot; coll('Scene').objects.link(o); return o


# ---------------------------------------------------------------- finishing
def paint(vary=.07, seed=1):
    """vertex colour = material colour, a little different on every loose piece (tiles, bricks, planks), unless the mesh was painted by hand."""
    rng = np.random.default_rng(seed)
    for me in {o.data for q in ('Scene', 'Beauty') for o in coll(q).all_objects if o.type == 'MESH'}:
        if me.get('painted'): me.color_attributes.active_color = me.color_attributes['Col']; continue
        a = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = a
        n = len(me.polygons); mi, ls, lt = np.empty(n, 'i4'), np.empty(n, 'i4'), np.empty(n, 'i4')
        me.polygons.foreach_get('material_index', mi); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt)
        cols = np.array([lin(m['col']) if m and 'col' in m else (.5, .5, .5) for m in me.materials] or [(.5, .5, .5)])
        still = np.array([bool(m) and m.name.split('_')[0] in ('GLOW', 'WATER') for m in me.materials] or [False])
        lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); root = _pieces(me, lv); jit = 1+rng.uniform(-vary, vary, root.max()+1)[root[lv]]
        face = np.repeat(np.arange(n), lt); mi = np.clip(mi, 0, len(cols)-1); c = cols[mi[face]]*np.where(still[mi[face]], 1, jit)[:, None]
        rgba = np.c_[np.clip(c, 0, 1), np.ones(len(c))].astype('f4'); a.data.foreach_set('color', rgba.ravel())


def _pieces(me, lv):
    p = np.arange(len(me.vertices)); e = np.empty(len(me.edges)*2, 'i4'); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    while True:
        q = p.copy(); m = np.minimum(q[e[:, 0]], q[e[:, 1]]); np.minimum.at(q, e[:, 0], m); np.minimum.at(q, e[:, 1], m); q = q[q]
        if (q == p).all(): return np.unique(p, return_inverse=True)[1]
        p = q


def bake_shade(strength=.8, samples=24, reach=2.5):
    """ambient shade (corners, under roofs, between bricks) baked into the vertex colours: this is what makes flat colours look solid."""
    s = bpy.context.scene; s.render.engine = 'CYCLES'; _gpu(); s.cycles.samples = samples; s.render.bake.target = 'VERTEX_COLORS'
    w = s.world or bpy.data.worlds.new('World'); s.world = w; w.light_settings.distance = reach
    todo, seen = [], set()
    for o in coll('Scene').all_objects:
        if o.type == 'MESH' and o.data.name not in seen and not o.hide_render: seen.add(o.data.name); todo.append(o)
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in todo:
        me = o.data; a = me.color_attributes.get('AO') or me.color_attributes.new('AO', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = a; o.select_set(True)
    bpy.context.view_layer.objects.active = todo[0]; coll('Beauty').hide_render = True; bpy.ops.object.bake(type='AO'); coll('Beauty').hide_render = False
    for o in todo:
        me = o.data; k = len(me.loops)*4; ao, c = np.empty(k, 'f4'), np.empty(k, 'f4'); me.color_attributes['AO'].data.foreach_get('color', ao); me.color_attributes['Col'].data.foreach_get('color', c)
        ao, c = ao.reshape(-1, 4), c.reshape(-1, 4); v = 1-strength*(1-np.clip(ao[:, :1], 0, 1)); cool = np.array([[.72, .96, 1.08]]); c[:, :3] *= v*(1-(1-v)*(1-cool))
        n = len(me.polygons); mi, lt = np.empty(n, 'i4'), np.empty(n, 'i4'); me.polygons.foreach_get('material_index', mi); me.polygons.foreach_get('loop_total', lt)
        still = np.array([bool(m) and m.name.startswith('GLOW') for m in me.materials] or [False]); keep = still[np.clip(np.repeat(mi, lt), 0, len(still)-1)]
        # Porous materials retain damp and moss in sheltered joints. Dry
        # exposed edges catch pale dust. Keep painted lights and water clean.
        weather=LOOK['weathering']
        details=np.array([m.get('detail','none') if m else 'none' for m in me.materials] or ['none'])
        kinds=details[np.clip(np.repeat(mi,lt),0,len(details)-1)]
        exposed=np.isin(kinds,['stone','wood','tile','plaster','soil'])[:,None]
        shelter=(1.-v)*exposed
        c[:,:3] *= 1.-weather['damp']*shelter
        c[:,:3] += weather['moss']*shelter**2*np.array([.056,.15,.036])
        c[:,:3] += weather['dust']*exposed*v**7*np.array([.12,.09,.05])
        # Angular deficit between adjacent faces highlights worn edges.
        angles=np.empty((len(me.vertices),3),'f4'); me.vertices.foreach_get('normal',angles.ravel())
        face_normals=np.empty((n,3),'f4'); me.polygons.foreach_get('normal',face_normals.ravel())
        lv=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',lv)
        corners=1.-np.clip((angles[lv]*np.repeat(face_normals,lt,axis=0)).sum(axis=1),0,1)
        c[:,:3] *= 1.+corners[:,None]*weather['edge']*exposed*v
        still |= np.array([bool(m) and m.name.startswith('WATER') for m in me.materials] or [False])
        keep=still[np.clip(np.repeat(mi,lt),0,len(still)-1)]
        old = np.empty(k, 'f4'); me.color_attributes['Col'].data.foreach_get('color', old); c[keep] = old.reshape(-1, 4)[keep]
        me.color_attributes['Col'].data.foreach_set('color', np.clip(c, 0, 1).ravel()); me.color_attributes.remove(me.color_attributes['AO']); me.color_attributes.active_color = me.color_attributes['Col']
    print('KIT shade baked on', len(todo), 'meshes', flush=True)


def floor_at(x, y, top=200):
    """height of the highest floor collider (COL_FLOOR, COL_RAMP, COL_GROUND) at (x, y), or None"""
    best = None; bpy.context.view_layer.update()
    for o in coll('Collide').all_objects:
        if not o.name.startswith(('COL_FLOOR', 'COL_RAMP', 'COL_GROUND')): continue
        m = o.matrix_world.inverted(); ok, p, _, _ = o.ray_cast(m @ Vector((x, y, top)), (m.to_3x3() @ Vector((0, 0, -1))).normalized())
        if ok: z = (o.matrix_world @ p).z; best = z if best is None else max(best, z)
    return best


def check():
    """the rules of WORLD.md in numbers. Prints every broken rule; the game loads only scenes with none."""
    bad = []; O = [o for o in coll('Scene').all_objects if o.type == 'MESH']; tris = {}; x0, y0, x1, y1 = SITE['cut']
    for me in {o.data for o in O}: me.calc_loop_triangles(); tris[me.name] = len(me.loop_triangles)
    total = sum(tris[o.data.name] for o in O); draws = sum(len(me.materials) or 1 for me in {o.data for o in O}); marks = [e.name for e in coll('Marks').all_objects]
    if total > 600000: bad.append(f'{total} triangles, at most 600000')
    if draws > 160: bad.append(f'{draws} draw calls, at most 160: join() what never repeats, copy() what does')
    for me in {o.data for o in O}:
        for m in me.materials:
            if not m or 'col' not in m: bad.append(f'{me.name}: material not made with kit.mat()')
    if sum(n.startswith('LANTERN_') for n in marks) != 5: bad.append('needs exactly 5 LANTERN_ marks')
    if 'SPAWN' not in marks: bad.append('no SPAWN mark')
    if sum(n.startswith('LAMP_') for n in marks) > 16: bad.append('more than 16 LAMP_ marks')
    if not any(o.name.startswith('COL_') for o in coll('Collide').all_objects): bad.append('no colliders')
    for e in coll('Marks').all_objects:
        if e.name.startswith(('SPAWN', 'LANTERN_')):
            q = floor_at(e.location.x, e.location.y, e.location.z+1.5)
            if q is None or e.location.z-q > 4: bad.append(f'{e.name}: nothing to stand on below it')
    for j in SITE['joins']:
        x, y = j['at']; ix, iy = min(max(x, x0+1), x1-1), min(max(y, y0+1), y1-1); q = floor_at(ix, iy)
        if q is None or abs(q-ground(ix, iy)) > .4: bad.append(f"road {j['name'] or j['kind']} at ({x}, {y}): floor {q}, the city's road is at {ground(ix, iy):.2f}")
    if O:
        P = np.array([tuple(o.matrix_world @ Vector(c)) for o in O for c in o.bound_box]); lo, hi = P.min(0), P.max(0)
        if lo[0] < x0-1 or lo[1] < y0-1 or hi[0] > x1+1 or hi[1] > y1+1: bad.append(f'sticks out of the rectangle: X {lo[0]:.1f}..{hi[0]:.1f}, Y {lo[1]:.1f}..{hi[1]:.1f}, allowed {SITE["cut"]}')
    else: lo = hi = np.zeros(3); bad.append('empty scene')
    out = dict(zone=Z['name'], at_city=SITE['at_city'], ground=SITE['ground'], cut=SITE['cut'], triangles=total, meshes=len(tris), draws=draws, objects=len(O), box=[lo.round(1).tolist(), hi.round(1).tolist()], marks=sorted(marks), broken=bad)
    print('KIT CHECK', json.dumps(out, ensure_ascii=False), flush=True); return out


def finish(bake=True, vary=.07):
    paint(vary); bake and bake_shade(); out = check(); d = Z['dir']; f = str(d/f"{Z['name']}.glb")
    for o in bpy.context.selected_objects: o.select_set(False)
    for c in ('Scene', 'Collide', 'Marks'):
        for o in coll(c).all_objects: o.hide_set(False); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_extras=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_normals=True, export_texcoords=False, export_animations=False, export_lights=False, export_cameras=False)
    out['glb_mb'] = round(Path(f).stat().st_size/1e6, 2); out['glb_mb'] > 25 and out['broken'].append(f"{out['glb_mb']} MB, at most 25"); (d/'zone.json').write_text(json.dumps(out, indent=1, ensure_ascii=False)); bpy.ops.wm.save_as_mainfile(filepath=str(d/f"{Z['name']}.blend"), compress=True)
    print('KIT GLB', f, out['glb_mb'], 'MB', 'BROKEN RULES: '+'; '.join(out['broken']) if out['broken'] else 'all rules kept', flush=True); return out


# ---------------------------------------------------------------- pictures
def _gpu():
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    bpy.context.scene.cycles.device = 'GPU'


def stage(mood='dusk'):
    """the shared evening. dusk: a pale sun low over Doi Suthep (west, -X), peach sky with thin streaks of cloud, blue ridges in mist.
    night: indigo, stars, the lanterns do the work. dawn: soft and cool from the east."""
    for o in [o for o in coll('Stage').objects if not o.name.startswith('Ctx')]: bpy.data.objects.remove(o)
    look = LOOK['moods'][mood]
    low,mid,top,cloud,sun,power,fog,el,az,amb,cam,shade = [look[q] for q in
        ('low','mid','top','cloud','sun','power','fog','elevation','azimuth','ambient','camera','shadow')]
    cfg,night = LOOK['sky'],mood=='night'
    s = bpy.context.scene; w = s.world or bpy.data.worlds.new('World'); s.world = w
    w.use_nodes = True; n = w.node_tree; n.nodes.clear(); N, K = n.nodes.new, n.links.new
    def M(op,*values):
        q = N('ShaderNodeMath'); q.operation = op
        for i,x in enumerate(values):
            if hasattr(x,'links'): K(x,q.inputs[i])
            else: q.inputs[i].default_value=x
        return q.outputs[0]
    def remap(x,lo,hi):
        q=N('ShaderNodeMapRange'); q.interpolation_type='SMOOTHSTEP'
        q.inputs[1].default_value=lo; q.inputs[2].default_value=hi
        K(x,q.inputs[0]); return q.outputs[0]
    def mix(a,b,f,mode='MIX'):
        r=N('ShaderNodeMixRGB'); r.blend_type=mode
        for i,x in enumerate((f,a,b)):
            if hasattr(x,'links'): K(x,r.inputs[i])
            elif isinstance(x,str): r.inputs[i].default_value=(*lin(x),1)
            else: r.inputs[i].default_value=x
        return r.outputs[0]
    G=N('ShaderNodeTexCoord').outputs['Generated']
    sp=N('ShaderNodeSeparateXYZ'); K(G,sp.inputs[0]); zz=sp.outputs['Z']
    sd=(math.sin(math.radians(az))*math.cos(math.radians(el)), math.cos(math.radians(az))*math.cos(math.radians(el)), math.sin(math.radians(el)))
    dt=N('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; dt.inputs[1].default_value=sd
    K(G,dt.inputs[0]); c=dt.outputs['Value']
    # The sky fades to one horizon colour shared with the distance pass.
    grad=N('ShaderNodeValToRGB'); e=grad.color_ramp
    e.elements[0].color=(*lin(low),1); e.elements[1].color=(*lin(top),1)
    e.elements[1].position=cfg['stops'][2]
    e.elements.new(cfg['stops'][1]).color=(*lin(mid),1)
    K(zz,grad.inputs[0]); sky=grad.outputs[0]
    up=remap(zz,0.,.084)
    # Warp the direction slowly before sampling the high wisps. Mixing the
    # broad cell field back in interrupts long, parallel streaks.
    def clouds(direction,stretch,scale,detail):
        mapping=N('ShaderNodeMapping'); mapping.inputs['Scale'].default_value=stretch
        K(direction,mapping.inputs[0]); noise=N('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=scale; noise.inputs['Detail'].default_value=detail
        noise.inputs['Distortion'].default_value=.19; K(mapping.outputs[0],noise.inputs[0])
        return noise
    flow=clouds(G,(1.,1.,1.),1.35,2.)
    warp=N('ShaderNodeVectorMath'); warp.operation='SCALE'
    K(flow.outputs['Color'],warp.inputs[0]); warp.inputs['Scale'].default_value=.245
    direction=N('ShaderNodeVectorMath'); direction.operation='ADD'
    K(warp.outputs[0],direction.inputs[0]); K(G,direction.inputs[1])
    ray=direction.outputs[0]
    fine=clouds(ray,(3.2,3.2,9.) if night else (4.4,4.4,24.),1.45,cfg['cloudDetail']).outputs[0]
    f=clouds(ray,(1.85,1.85,3.7) if night else (2.85,2.85,7.7),1.53,4.).outputs[0]
    weight=.27 if night else .54
    field=M('ADD',M('MULTIPLY',fine,weight),M('MULTIPLY',f,1.-weight))
    wisp=remap(zz,.049,.244)
    bank=remap(field,.411,.68)
    rim=M('SUBTRACT',remap(field,.36,.544),remap(field,.544,.71))
    powerCos=lambda exp: M('POWER',M('MAXIMUM',c,0.),exp)
    # A 60% reduction in cloud contrast after dark. Only the side of the
    # bank facing the moon has a silver edge.
    contrast=.4 if night else 1.
    side=powerCos(14 if night else 3)
    tint=mix('#566684' if night else '#927787',cloud,side)
    sky=mix(sky,tint,M('MULTIPLY',wisp,M('MULTIPLY',bank,.34*contrast)))
    edgeLight=M('MULTIPLY',rim,side) if night else rim
    sky=mix(sky,cloud,M('MULTIPLY',wisp,M('MULTIPLY',edgeLight,.18*contrast)))
    cover=M('MULTIPLY',remap(zz,.084,.32),remap(f,.395,.661))
    edge=remap(M('ADD',M('MULTIPLY',zz,.5),f),.57,.79)
    cool=mix('#fa9763' if not night else '#69799a','#444879' if not night else '#111f46',edge)
    if night: cool=mix('#111f46',cool,side)
    sky=mix(sky,cool,M('MULTIPLY',cover,.83*contrast))
    # Atmospheric aureole with a feathered disc, occluded by high cloud.
    if night:
        vo=N('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=cfg['starDensity']; K(G,vo.inputs['Vector'])
        stars=M('MULTIPLY',remap(vo.outputs['Distance'],.088,.021),remap(zz,.025,.21))
        sky=mix(sky,'#ffffff',M('MULTIPLY',stars,M('SUBTRACT',1.,bank)),'ADD')
    r=cfg['discDegrees']; dr=.085 if night else cfg['softnessDegrees']
    disc=remap(c,math.cos(math.radians(r+dr)),math.cos(math.radians(r-dr)))
    strength=M('MULTIPLY',disc,4.6 if night else 6.2)
    for scale,exp in zip(cfg['haloStrengths'],cfg['haloPowers']):
        strength=M('ADD',strength,M('MULTIPLY',powerCos(exp),scale*(.19 if night else 1.)))
    strength=M('MULTIPLY',strength,M('SUBTRACT',1.,M('MULTIPLY',bank,.77*contrast)))
    light=N('ShaderNodeVectorMath'); light.operation='SCALE'; light.inputs[0].default_value=lin('#cedfff' if night else '#ffcb85')
    K(M('MULTIPLY',strength,up),light.inputs['Scale']); sky=mix(sky,light.outputs[0],1.,'ADD')
    # Cool skylight fills shade independently of the reflected sky.
    lp=N('ShaderNodeLightPath')
    visible=M('MAXIMUM',lp.outputs['Is Camera Ray'],lp.outputs['Is Glossy Ray'])
    bg=N('ShaderNodeBackground'); K(mix(shade,sky,visible),bg.inputs[0])
    K(M('ADD',amb,M('MULTIPLY',visible,cam-amb)),bg.inputs[1])
    ou=N('ShaderNodeOutputWorld'); K(bg.outputs[0],ou.inputs[0])
    d = bpy.data.lights.new('Sun', 'SUN'); d.energy = power; d.color = lin(sun); d.angle = .052; o = bpy.data.objects.new('Sun', d); coll('Stage').objects.link(o); o.rotation_euler = Vector(sd).to_track_quat('Z', 'Y').to_euler()
    s.render.engine = 'CYCLES'; _gpu(); s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.adaptive_threshold = .03; s.cycles.sample_clamp_indirect = 4
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Punchy'; s.view_settings.exposure = LOOK['glow']['exposure']
    far = Z['name'] == 'doisuthep'; vl = s.view_layers[0]; vl.use_pass_mist = vl.use_pass_environment = True; w.mist_settings.start = 15; w.mist_settings.depth = 19000; w.mist_settings.falloff = 'LINEAR'
    s.render.film_transparent = True; s.use_nodes = True; t = s.node_tree; t.nodes.clear(); C, W = t.nodes.new, t.links.new
    def M(op, *a, clamp=False):
        q = C('CompositorNodeMath'); q.operation = op; q.use_clamp = clamp
        for i, x in enumerate(a): W(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', x)
        return q.outputs[0]
    rl = C('CompositorNodeRLayers'); env = next(o for o in rl.outputs if o.name.startswith('Env'))
    # Cycles denoises the picture only: without this, soft-focus edges keep a stippled sky and a stippled haze.
    # The denoiser smears the outermost rows, so the last 6 pixels keep the raw pass.
    xy = C('CompositorNodeImageCoordinates'); W(rl.outputs['Image'], xy.inputs[0]); sp = C('CompositorNodeSeparateXYZ'); W(xy.outputs['Normalized'], sp.inputs[0])
    within = M('MULTIPLY', *(M('LESS_THAN', M('ABSOLUTE', M('SUBTRACT', sp.outputs[k], .5)), .5-6/size) for k, size in ((0, 1920), (1, 1080))))
    def clean(x):
        q = C('CompositorNodeDenoise'); W(x, q.inputs['Image'])
        mx = C('CompositorNodeMixRGB'); W(within, mx.inputs[0]); W(x, mx.inputs[1]); W(q.outputs['Image'], mx.inputs[2]); return mx.outputs[0]
    al, env, mist = clean(rl.outputs['Alpha']), clean(env), clean(rl.outputs['Mist'])
    density=LOOK['haze']
    depth=density['depth']
    w.mist_settings.start=density['start']; w.mist_settings.depth=depth
    # Mist includes the fraction of the pixel occupied by sky. De-premultiply
    # before evaluating optical depth, then restore the geometry coverage.
    m=M('DIVIDE',M('ADD',M('SUBTRACT',mist,1.),al),M('MAXIMUM',al,.002),clamp=True)
    a1,k1,a2,k2=density['mountain' if far else 'near']
    def fade(k): return M('SUBTRACT',1.,M('POWER',math.e,M('MULTIPLY',m,-depth/k)))
    f=M('ADD',M('MULTIPLY',fade(k1),a1),M('MULTIPLY',fade(k2),a2),clamp=True)
    def mist_in(image,factor,rgb):
        pm=C('CompositorNodeMixRGB'); pm.blend_type='MULTIPLY'; pm.inputs[0].default_value=1
        W(al,pm.inputs[2]); pm.inputs[1].default_value=(*rgb,1)
        mx=C('CompositorNodeMixRGB'); W(factor,mx.inputs[0]); W(image,mx.inputs[1]); W(pm.outputs[0],mx.inputs[2])
        return mx
    near=mist_in(rl.outputs['Image'],f,lin(fog))
    lo,hi=density['horizon']
    veil=M('DIVIDE',M('SUBTRACT',m,lo),hi-lo,clamp=True)
    veil=M('MULTIPLY',M('MULTIPLY',veil,veil),M('SUBTRACT',3.,M('MULTIPLY',veil,2.)))
    mx=mist_in(near.outputs[0],veil,tuple(x*cam for x in lin(low)))
    ad = C('CompositorNodeMixRGB'); ad.blend_type = 'ADD'; ad.inputs[0].default_value = 1; W(mx.outputs[0], ad.inputs[1]); W(env, ad.inputs[2]); so = C('CompositorNodeSetAlpha'); so.mode = 'REPLACE_ALPHA'; so.inputs[1].default_value = 1; W(ad.outputs[0], so.inputs[0])
    gl = C('CompositorNodeGlare'); co = C('CompositorNodeComposite'); W(so.outputs[0], gl.inputs[0]); W(gl.outputs[0], co.inputs[0])
    try: gl.glare_type = 'BLOOM'
    except Exception: gl.glare_type = 'FOG_GLOW'
    for k,v in [(key,LOOK['glow'][key.lower()]) for key in ('Threshold','Strength','Size')]:
        if k in gl.inputs: gl.inputs[k].default_value = v
    s['mood'] = mood


def _big(name, tris=None, v=None, loops=None, n=None, mats=(), idx=None, ident=None):
    me = bpy.data.meshes.new(name)
    if tris is not None: v, loops, n = tris, np.arange(len(tris), dtype='i4'), np.full(len(tris)//3, 3, 'i4')
    if not len(v): return None
    me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, 'f4').ravel()); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops)
    me.polygons.add(len(n)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(n)[:-1]].astype('i4'))
    for m in mats: me.materials.append(m)
    if idx is not None: me.polygons.foreach_set('material_index', idx.astype('i4'))
    if ident is not None: a = me.attributes.new('house', 'FLOAT', 'FACE'); a.data.foreach_set('value', ident.astype('f4'))
    me.update(calc_edges=True); me.validate(); me.shade_flat(); o = bpy.data.objects.new(name, me); coll('Stage').objects.link(o); return o


def _tint(o, col):
    a = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); c = np.tile([*lin(PAL.get(col, col)), 1.], len(o.data.loops)).astype('f4'); a.data.foreach_set('color', c)


def _town_inside(p, polygon):
    """Cheap point-in-polygon test used to keep props out of mapped water."""
    x, y = p; inside = False
    for a, b in zip(polygon, polygon[1:] + polygon[:1]):
        if (a[1] > y) != (b[1] > y):
            q = (b[0] - a[0]) * (y - a[1]) / ((b[1] - a[1]) or 1e-9) + a[0]
            if x < q: inside = not inside
    return inside


def _town_box(v, f, mi, at, size, material, ux=(1., 0.), uy=(0., 1.)):
    """Append an oriented box to shared raw mesh buffers."""
    x, y, z = at; sx, sy, sz = (q * .5 for q in size); j = len(v)
    def p(a, b, c): return (x + ux[0]*a + uy[0]*b, y + ux[1]*a + uy[1]*b, z+c)
    v += [p(a, b, c) for c in (-sz, sz) for a, b in ((-sx,-sy),(sx,-sy),(sx,sy),(-sx,sy))]
    f += [(j,j+3,j+2,j+1),(j+4,j+5,j+6,j+7),(j,j+1,j+5,j+4),
          (j+1,j+2,j+6,j+5),(j+2,j+3,j+7,j+6),(j+3,j,j+4,j+7)]
    mi += [material] * 6


def _town_column(v, f, mi, at, radius, height, material, sides=6):
    x, y, z = at; j = len(v)
    for h in (0., height):
        v += [(x + radius*math.cos(math.tau*i/sides), y + radius*math.sin(math.tau*i/sides), z+h) for i in range(sides)]
    f += [tuple(j+i for i in reversed(range(sides))), tuple(j+sides+i for i in range(sides))]
    mi += [material, material]
    for i in range(sides):
        q = (i+1) % sides; f.append((j+i,j+q,j+sides+q,j+sides+i)); mi.append(material)


def _town_rail(v, f, mi, a, b, radius, material, sides=5):
    """Append a light cylinder between arbitrary 3D points."""
    a=np.asarray(a,float); b=np.asarray(b,float); axis=b-a; length=float(np.linalg.norm(axis))
    if length < 1e-5: return
    axis /= length; ref=np.array((0.,0.,1.)) if abs(axis[2]) < .9 else np.array((1.,0.,0.))
    u=np.cross(axis,ref); u/=np.linalg.norm(u); w=np.cross(axis,u); j=len(v)
    for p in (a,b):
        v += [tuple(p+radius*(math.cos(math.tau*i/sides)*u+math.sin(math.tau*i/sides)*w)) for i in range(sides)]
    f += [tuple(j+i for i in reversed(range(sides))),tuple(j+sides+i for i in range(sides))]; mi += [material,material]
    for i in range(sides):
        q=(i+1)%sides; f.append((j+i,j+q,j+sides+q,j+sides+i)); mi.append(material)


def _town_architecture(f):
    """Make sills, balcony slabs and railings aligned to actual house walls."""
    V, F, I = [], [], []
    verts, loops, totals = f['house_v'], f['house_loops'], f['house_n']
    mats, ids = f['house_mat'], f['house_id']; cursor = 0; walls = []
    x0, y0, x1, y1 = SITE['cut']; roofs=[]; tops={}
    for face, total in enumerate(totals):
        idx = loops[cursor:cursor+int(total)]; cursor += int(total)
        p = verts[idx]
        centre=p.mean(0); ident=int(ids[face])
        if mats[face]:
            if not (x0-2 < centre[0] < x1+2 and y0-2 < centre[1] < y1+2):
                roofs.append((float(np.hypot(centre[0],centre[1])),ident,p))
                old=tops.get(ident)
                if old is None or centre[2] > old[0]: tops[ident]=(float(p[:,2].max()),centre,p)
            continue
        if len(idx) != 4: continue
        low = p[np.argsort(p[:,2])[:2]]; high = p[np.argsort(p[:,2])[-2:]]
        a, b = low; length = float(np.linalg.norm(b[:2]-a[:2])); height = float(high[:,2].mean()-low[:,2].mean())
        if length < 2.2 or height < 2.5 or (x0-2 < centre[0] < x1+2 and y0-2 < centre[1] < y1+2): continue
        walls.append((float(np.hypot(centre[0],centre[1])), ident, a, b, length, height))
    # Nearest walls are the ones visible behind the authored site.  A hard cap
    # keeps stage construction and Cycles BVH work stable for every location.
    for _, ident, a, b, length, height in sorted(walls,key=lambda q:q[0] if q[5]<14 else 0)[:260]:
        ux = ((b[0]-a[0])/length, (b[1]-a[1])/length); out = (ux[1], -ux[0])
        floors = max(1, min(5, int(height//3)))
        windows = max(1, int(length//2.7))
        for floor in range(floors):
            z = float(a[2]) + floor*3 + 1.05
            if z + 1.25 > a[2] + height: continue
            for q in range(windows):
                t = (q+.5)/windows; x = a[0] + (b[0]-a[0])*t + out[0]*.055; y = a[1] + (b[1]-a[1])*t + out[1]*.055
                _town_box(V,F,I,(x,y,z),(min(1.18,length/windows*.7),.11,.085),0,ux,out)
                # Upright side trim makes windows read correctly even on walls
                # whose world-space edge runs diagonally.
                if (ident+q+floor) % 3 == 0:
                    for s in (-1,1):
                        _town_box(V,F,I,(x+ux[0]*s*.56,y+ux[1]*s*.56,z+.66),(.07,.105,1.25),0,ux,out)
        if ident % 7 == 0 and length > 4.6 and height > 5.2:
            t = .38 + .22*((ident*37)%11)/10; bx = a[0]+(b[0]-a[0])*t+out[0]*.65; by = a[1]+(b[1]-a[1])*t+out[1]*.65; bz = float(a[2])+3.15
            _town_box(V,F,I,(bx,by,bz),(min(2.8,length*.48),1.25,.13),1,ux,out)
            width = min(2.8,length*.48)
            for s in (-1,1):
                x,y = bx+ux[0]*s*width*.48+out[0]*.49, by+ux[1]*s*width*.48+out[1]*.49
                _town_column(V,F,I,(x,y,bz+.05),.035,.84,2,5)
            for q in range(6):
                s = q/5-.5; x,y = bx+ux[0]*s*width+out[0]*.49, by+ux[1]*s*width+out[1]*.49
                _town_column(V,F,I,(x,y,bz+.05),.025,.72,2,5)
            _town_box(V,F,I,(bx+out[0]*.49,by+out[1]*.49,bz+.78),(width,.055,.065),2,ux,out)
        if ident % 11 == 3 and length > 4.2:
            # Crooked cloth awnings break the repeated-window cadence at street level.
            width=min(3.4,length*.56); t=.52; x=a[0]+(b[0]-a[0])*t+out[0]*.52; y=a[1]+(b[1]-a[1])*t+out[1]*.52
            _town_box(V,F,I,(x,y,float(a[2])+2.32),(width,1.0,.08),3,ux,out)
    # Strong eaves turn the distant roof masses into recognisable Chiang Mai
    # houses instead of unbounded slabs.  Use the closest roof faces only.
    used=set()
    for _,ident,p in sorted(roofs,key=lambda q:q[0])[:170]:
        for a,b in zip(p,np.roll(p,-1,axis=0)):
            key=(ident,*sorted((tuple(np.round(a,1)),tuple(np.round(b,1)))))
            if key in used: continue
            used.add(key); _town_rail(V,F,I,a+(0,0,.025),b+(0,0,.025),.055,4,5)
    # Flat urban roofs often carry modest cylindrical water tanks.  Their
    # selective placement and support feet add an irregular skyline.
    for ident,(z,c,p) in tops.items():
        if (ident%9 not in (2,7) and z<12) or float(np.ptp(p[:,2])) > .22: continue
        x,y=float(c[0]),float(c[1]); _town_column(V,F,I,(x,y,z+.18),.41,.98,5,10)
        if z>12:
            _town_box(V,F,I,(x+1.4,y,z+1.25),(4.2,3.2,2.5),1)
            _town_box(V,F,I,(x+1.4,y,z+2.52),(4.6,3.6,.18),4)
            _town_column(V,F,I,(x,y,z+2.52),.75,1.66,5,12)
            _town_column(V,F,I,(x+1,y+1,z+2.52),.04,4.7,2,5)
            for a,b in zip(p,np.roll(p,-1,axis=0)):
                _town_rail(V,F,I,a,b,.28,4,6)
        _town_column(V,F,I,(x,y,z+.10),.41,.10,4,8)
    if V:
        _big('CtxFacadeDetail', v=np.asarray(V,'f4'), loops=np.concatenate([np.asarray(q,'i4') for q in F]), n=np.asarray([len(q) for q in F],'i4'),
             mats=[_ctx('CtxWindowTrim','#d4c2a5',.72), _ctx('CtxBalcony','#7f674f',.8), _ctx('CtxBalconyIron','#292d2e',.38),
                   _ctx('CtxAwning','#a34f36',.82), _ctx('CtxRoofEdge','#49352d',.8), _ctx('CtxWaterTank','#304e5a',.35)], idx=np.asarray(I,'i4'))


def _town_road_points():
    """Yield spaced points along mapped roads, offset onto both pavements."""
    x0, y0, x1, y1 = SITE['cut']; seen = set()
    for ri, road in enumerate(SITE.get('roads', [])):
        pts = road.get('line', []); width = float(road.get('width', 6.))
        if road.get('kind') in ('footway','path','track'): continue
        for a, b in zip(pts, pts[1:]):
            dx,dy=b[0]-a[0],b[1]-a[1]; length=math.hypot(dx,dy)
            if length < 8: continue
            nx,ny=-dy/length,dx/length; step=24. if width > 8 else 31.; count=max(1,int(length//step))
            for q in range(count):
                t=(q+.5)/count
                for side in (-1,1):
                    x=a[0]+dx*t+nx*side*(width*.5+1.15); y=a[1]+dy*t+ny*side*(width*.5+1.15)
                    key=(round(x/3),round(y/3))
                    if key in seen or (x0-2 < x < x1+2 and y0-2 < y < y1+2): continue
                    if any(_town_inside((x,y), w) for w in SITE.get('water', [])): continue
                    seen.add(key); yield ri,q,side,x,y


def _town_furniture():
    """Batch Lanna-inspired street lamps and layered roadside tree crowns."""
    LV, LF, LI, TV, TF, TI = [], [], [], [], [], []
    lamp_points = list(_town_road_points())[:120]
    for ri,q,side,x,y in lamp_points:
        z=float(ground(x,y)); _town_column(LV,LF,LI,(x,y,z),.085,3.25,0,8)
        _town_column(LV,LF,LI,(x,y,z+3.15),.18,.14,1,8)
        _town_column(LV,LF,LI,(x,y,z+3.29),.27,.45,2,6)
        _town_column(LV,LF,LI,(x,y,z+3.74),.34,.11,1,6)
        _town_column(LV,LF,LI,(x,y,z+3.85),.045,.22,1,6)
    if LV:
        _big('CtxStreetFurniture',v=np.asarray(LV,'f4'),loops=np.concatenate([np.asarray(q,'i4') for q in LF]),n=np.asarray([len(q) for q in LF],'i4'),
             mats=[_ctx('CtxLampIron','#202a2d',.32),_ctx('CtxLampBrass','#b27b2c',.26),_ctx('CtxLampGlow','#ffd083',.25,glow=5.)],idx=np.asarray(LI,'i4'))

    # Preserve surveyed trees, then use every fourth lamp interval to soften
    # the long bare street corridors around sites whose source has few trees.
    planted = [(float(x),float(y),i) for i,(x,y) in enumerate(SITE.get('trees', []))]
    planted += [(x,y,2000+i) for i,(_,q,side,x,y) in enumerate(lamp_points) if (i+q+side)%4 == 0]
    x0,y0,x1,y1=SITE['cut']
    planted = [(x,y,i) for x,y,i in planted if not (x0-3<x<x1+3 and y0-3<y<y1+3) and not any(_town_inside((x,y),w) for w in SITE.get('water',[]))][:180]
    for x,y,seed in planted:
        z=float(ground(x,y)); h=4.8+(seed*37%33)/10; spread=2.2+(seed*19%18)/10
        _town_column(TV,TF,TI,(x,y,z),.16,h*.7,0,7)
        for ring in range(3):
            count=5+ring; rr=spread*(.25+.24*ring); cz=z+h*(.68+.11*ring)
            for j in range(count):
                a=math.tau*(j/count+ring*.13); cx=x+math.cos(a)*rr; cy=y+math.sin(a)*rr
                # Two crossed leaf cards with a peaked outline.  Their varied
                # scale and height make a canopy without expensive spheres.
                s=spread*(.62+.12*((seed+j*11)%4)); base=len(TV)
                TV += [(cx-s,cy,cz),(cx,cy,cz+s*.46),(cx+s,cy,cz),(cx,cy,cz-s*.31),
                       (cx,cy-s,cz+.08),(cx,cy,cz+s*.49),(cx,cy+s,cz+.08),(cx,cy,cz-s*.28)]
                TF += [(base,base+1,base+2,base+3),(base+4,base+5,base+6,base+7)]; TI += [1+(j+ring)%2]*2
    if TV:
        _big('CtxStreetTrees',v=np.asarray(TV,'f4'),loops=np.concatenate([np.asarray(q,'i4') for q in TF]),n=np.asarray([len(q) for q in TF],'i4'),
             mats=[_ctx('CtxTreeBark','#4b3728',.92),_ctx('CtxLeafShade','#203d2a',.86),_ctx('CtxLeafSun','#52703c',.82)],idx=np.asarray(TI,'i4'))


def _streets(f):
    """Add picture-only facade, lamp and tree detail around an authored site."""
    # The mountain context contains the entire 117k-house city.  It is already
    # many kilometres away, so facade geometry would be invisible and costly.
    if Z['name'] != 'doisuthep': _town_architecture(f)
    _town_furniture()


def _ctx(name, col, rough=.85, windows=0., glow=0.):
    """Context material with stable house variation, upright windows and grain."""
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True
    t=m.node_tree; t.nodes.clear(); N,K=t.nodes.new,t.links.new
    out=N('ShaderNodeOutputMaterial'); p=N('ShaderNodeBsdfPrincipled'); K(p.outputs[0],out.inputs[0]); p.inputs['Roughness'].default_value=rough
    def M(op,*a):
        q=N('ShaderNodeMath'); q.operation=op
        for i,x in enumerate(a): K(x,q.inputs[i]) if hasattr(x,'links') else setattr(q.inputs[i],'default_value',x)
        return q.outputs[0]
    at=N('ShaderNodeAttribute'); at.attribute_name='house'; wn=N('ShaderNodeTexWhiteNoise'); wn.noise_dimensions='1D'; K(at.outputs['Fac'],wn.inputs['W'])
    base=N('ShaderNodeRGB'); base.outputs[0].default_value=(*lin(col),1)
    hs=N('ShaderNodeHueSaturation'); K(base.outputs[0],hs.inputs['Color']); K(M('ADD',M('MULTIPLY',wn.outputs['Value'],.38),.78),hs.inputs['Value'])
    colour=hs.outputs[0]
    geo=N('ShaderNodeNewGeometry'); pos=N('ShaderNodeSeparateXYZ'); nor=N('ShaderNodeSeparateXYZ'); K(geo.outputs['Position'],pos.inputs[0]); K(geo.outputs['Normal'],nor.inputs[0])
    # Fine surface variation is aligned in world space, so neighbouring houses
    # do not share a conspicuous procedural origin.
    noise=N('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=9 if name!='CtxRoof' else 2.8; noise.inputs['Detail'].default_value=3.5; K(geo.outputs['Position'],noise.inputs['Vector'])
    ramp=N('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position=.25; ramp.color_ramp.elements[0].color=(.78,.78,.78,1); ramp.color_ramp.elements[1].position=.77; ramp.color_ramp.elements[1].color=(1.08,1.08,1.08,1); K(noise.outputs['Fac'],ramp.inputs[0])
    multiply=N('ShaderNodeMixRGB'); multiply.blend_type='MULTIPLY'; multiply.inputs[0].default_value=.32; K(colour,multiply.inputs[1]); K(ramp.outputs[0],multiply.inputs[2]); colour=multiply.outputs[0]
    if name=='CtxRoof':
        # Narrow, staggered tile courses follow Z on pitched planes and world X/Y
        # around the hip, giving roofs texture at medium distance.
        scale=N('ShaderNodeMapping'); scale.inputs['Scale'].default_value=(2.2,2.2,7.); K(geo.outputs['Position'],scale.inputs[0]); brick=N('ShaderNodeTexBrick'); brick.offset=.5; brick.offset_frequency=2; brick.squash=.62; brick.squash_frequency=2; brick.inputs['Scale'].default_value=4.5; brick.inputs['Mortar Size'].default_value=.025; brick.inputs['Color1'].default_value=(*lin('#7f4837'),1); brick.inputs['Color2'].default_value=(*lin('#4f342f'),1); brick.inputs['Mortar'].default_value=(*lin('#392c29'),1); K(scale.outputs[0],brick.inputs['Vector']); colour=brick.outputs['Color']
    emission=None
    if windows:
        # Tangent coordinate is derived from the planar wall normal, keeping
        # panes vertical even on diagonal walls.
        tangent=M('SUBTRACT',M('MULTIPLY',pos.outputs['Y'],nor.outputs['X']),M('MULTIPLY',pos.outputs['X'],nor.outputs['Y']))
        u=M('DIVIDE',tangent,M('ADD',2.25,M('MULTIPLY',wn.outputs['Value'],.92)))
        vv=M('DIVIDE',pos.outputs['Z'],M('ADD',2.7,M('MULTIPLY',wn.outputs['Value'],.58))); fu,fv=M('FRACT',u),M('FRACT',vv)
        # Seed by street frontage, row and bay. Leave occasional unlit
        # stairwell strips, and let adjoining rooms share a lit interior.
        row=N('ShaderNodeTexWhiteNoise'); row.noise_dimensions='1D'
        K(M('ADD',M('FLOOR',vv),at.outputs['Fac']),row.inputs['W'])
        u=M('ADD',u,M('MULTIPLY',M('FLOOR',M('MULTIPLY',row.outputs[0],3.)),.11))
        fu=M('FRACT',u)
        cell=N('ShaderNodeCombineXYZ'); K(M('FLOOR',u),cell.inputs[0]); K(M('FLOOR',vv),cell.inputs[1]); K(at.outputs['Fac'],cell.inputs[2])
        random=N('ShaderNodeTexWhiteNoise'); K(cell.outputs[0],random.inputs['Vector'])
        rnd=random.outputs['Value']
        halfw=M('ADD',.145,M('MULTIPLY',wn.outputs['Value'],.14))
        halfh=M('ADD',.163,M('MULTIPLY',row.outputs[0],.115))
        dx=M('ABSOLUTE',M('SUBTRACT',fu,.5)); dy=M('ABSOLUTE',M('SUBTRACT',fv,.52))
        wall=M('LESS_THAN',M('ABSOLUTE',nor.outputs['Z']),.42)
        def window(b):
            return M('MULTIPLY',M('GREATER_THAN',rnd,.22),M('MULTIPLY',wall,M('MULTIPLY',
                     M('LESS_THAN',dx,M('ADD',halfw,b)),M('LESS_THAN',dy,M('ADD',halfh,b)))))
        pane=M('MULTIPLY',window(0),M('GREATER_THAN',dx,.013))
        frame=window(.027)
        shop=M('MULTIPLY',wall,M('LESS_THAN',pos.outputs['Z'],2.55))
        dark=N('ShaderNodeMixRGB'); dark.inputs[2].default_value=(*lin('#233238'),1)
        K(M('MAXIMUM',M('MULTIPLY',frame,.79),M('MULTIPLY',shop,.36)),dark.inputs[0])
        K(colour,dark.inputs[1]); colour=dark.outputs[0]
        warm=N('ShaderNodeMixRGB'); warm.inputs[1].default_value=(*lin('#ff913a'),1); warm.inputs[2].default_value=(*lin('#ffe1a8'),1)
        K(row.outputs[0],warm.inputs[0])
        bias=M('ADD',.61,M('MULTIPLY',row.outputs[0],.32))
        intensity=M('POWER',M('MAXIMUM',M('SUBTRACT',rnd,bias),0.),.7)
        lit=M('MULTIPLY',M('MULTIPLY',pane,intensity),windows*1.95); emission=warm.outputs[0]
        K(lit,p.inputs['Emission Strength'])
    elif glow:
        emission=base.outputs[0]; p.inputs['Emission Strength'].default_value=glow
    K(colour,p.inputs['Base Color'])
    if emission is not None: K(emission,p.inputs['Emission Color'])
    return m


def _sea():
    """Shallow jade shelf, crossed wind ripples and a long, broken reflection."""
    cfg=LOOK['sea']
    m=mat('WATER_sea',cfg['shallow'])
    if m.get('shelf'): return m
    m['shelf']=True; t=m.node_tree; N,K=t.nodes.new,t.links.new
    p=next(q for q in t.nodes if q.type=='BSDF_PRINCIPLED')
    p.inputs['Roughness'].default_value=cfg['roughness']
    p.inputs['IOR'].default_value=cfg['ior']
    pos=N('ShaderNodeNewGeometry').outputs['Position']
    depth=N('ShaderNodeVectorMath'); depth.operation='DOT_PRODUCT'
    depth.inputs[1].default_value=(.17,1.,0.); K(pos,depth.inputs[0])
    r=N('ShaderNodeMapRange'); r.inputs[1].default_value=-cfg['shelf']; r.inputs[2].default_value=2.
    K(depth.outputs['Value'],r.inputs[0])
    ramp=N('ShaderNodeMixRGB'); ramp.inputs[1].default_value=(*lin(cfg['deep']),1)
    ramp.inputs[2].default_value=(*lin(cfg['shallow']),1); K(r.outputs[0],ramp.inputs[0])
    K(ramp.outputs[0],p.inputs['Base Color'])
    normal=None
    for scale,h,stretch in zip(cfg['scales'],cfg['heights'],((.72,2.1,1.),(1.,2.7,1.))):
        mapping=N('ShaderNodeMapping'); mapping.inputs['Scale'].default_value=stretch; K(pos,mapping.inputs[0])
        n=N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=4.
        K(mapping.outputs[0],n.inputs[0]); b=N('ShaderNodeBump')
        b.inputs['Distance'].default_value=h; b.inputs['Strength'].default_value=.62
        K(n.outputs[0],b.inputs['Height'])
        if normal: K(normal,b.inputs['Normal'])
        normal=b.outputs[0]
    K(normal,p.inputs['Normal'])
    # Limiting grazing-angle glare keeps the colour of the sunlit shelf.
    layer=N('ShaderNodeBsdfDiffuse'); K(ramp.outputs[0],layer.inputs[0]); K(normal,layer.inputs['Normal'])
    mix=N('ShaderNodeMixShader'); mix.inputs[0].default_value=.29
    K(layer.outputs[0],mix.inputs[1]); K(p.outputs[0],mix.inputs[2])
    K(mix.outputs[0],next(q for q in t.nodes if q.type=='OUTPUT_MATERIAL').inputs[0])
    return m


def _mountain(v,wood):
    """Keep the surveyed ridge. Roughen only the distant high ground, then
    scatter low-poly crowns onto it. Close terrain still meets ground()."""
    x,y,z=v.T
    h=z+SITE['ground']
    relief=np.clip((h-14)/80,0,1)*np.clip((np.hypot(x,y)-820)/900,0,1)
    z += relief*(8*np.sin(.016*x+.005*y+2*np.sin(.014*y))+4*np.cos(.035*y+.017*x)+3*np.sin(.077*x-.014*y))
    # A pale low bank above the wooded valley floor, broken by the folds.
    t=wood.node_tree; N,K=t.nodes.new,t.links.new
    p=next(a for a in t.nodes if a.type=='BSDF_PRINCIPLED')
    split=N('ShaderNodeSeparateXYZ'); geo=N('ShaderNodeNewGeometry')
    K(geo.outputs['Position'],split.inputs[0])
    mist=N('ShaderNodeMapRange')
    mist.inputs[1].default_value=240-SITE['ground']; mist.inputs[2].default_value=32-SITE['ground']
    mist.inputs[4].default_value=.47; K(split.outputs[2],mist.inputs[0])
    veil=N('ShaderNodeMixRGB'); veil.inputs[2].default_value=(*lin('#7398a2'),1)
    K(mist.outputs[0],veil.inputs[0]); K(p.inputs['Base Color'].links[0].from_socket,veil.inputs[1]); K(veil.outputs[0],p.inputs[0])
    rng=np.random.default_rng(317)
    sample=np.flatnonzero((relief>.6)&(np.hypot(x,y)<11800))
    if not len(sample): return
    pick=rng.choice(sample, min(14500,len(sample)),replace=False)
    # Broad clumps represent the forest at 40 m DEM resolution.
    base=v[pick]; r=rng.uniform(8,29,len(pick))
    shape=np.array([(1,0,0),(0,1,0),(-1,0,0),(0,-1,0),(.13,-.07,1.05),(0,0,-1.15)])
    V=(base[:,None,:]+shape[None]*r[:,None,None]).reshape(-1,3)
    F=np.array([(0,1,4),(1,2,4),(2,3,4),(3,0,4),(1,0,5),(2,1,5),(3,2,5),(0,3,5)])
    loops=(F[None]+(np.arange(len(r))*len(shape))[:,None,None]).reshape(-1)
    crowns=_big('CtxCanopy',v=V,loops=loops.astype('i4'),n=np.full(len(loops)//3,3,'i4'),mats=[wood],ident=np.repeat(pick%157,8))
    crowns.data.shade_smooth()


def _near_forest():
    """Make dark, attached branch crowns at the original Doi Suthep sites."""
    x0,y0,x1,y1=SITE['cut']; rng=np.random.default_rng(4)
    p=np.c_[rng.uniform(-620,540,5200),rng.uniform(-520,480,5200)]
    p=p[~((p[:,0]>x0-4)&(p[:,0]<x1+4)&(p[:,1]>y0-4)&(p[:,1]<y1+4))]
    # Keep this draw immediately after the position draws.  It reproduces the
    # old per-tree size sequence while changing only the crown construction.
    s=rng.uniform(3.2,6.5,len(p)); yaw=rng.uniform(0,math.tau,len(p)); earth=ground(p[:,0],p[:,1])

    tv,tf,tm=[],[],[]
    # A slightly tapered hexagonal trunk.  With no hidden end caps, each face
    # contributes visibly to the silhouette from kitten height and above.
    for z,r in ((0.,.105),(1.12,.064)):
        tv += [(r*math.cos(math.tau*i/6),r*math.sin(math.tau*i/6),z) for i in range(6)]
    for i in range(6):
        q=(i+1)%6; tf.append((i,q,6+q,6+i)); tm.append(0)

    # Seven real attached boughs distributed through the crown.  Every bough
    # owns three pointed leaf cards placed along its outer half.  This reads as
    # layered foliage instead of a field of green spheres, while remaining one
    # compact vectorised mesh for all trees.
    for branch in range(7):
        a=math.tau*(branch/7+.071*(branch%3)); ux,uy=math.cos(a),math.sin(a); vx,vy=-uy,ux
        z0=.67+.07*(branch%3); reach=.57+.09*((branch*5)%4); rise=.34+.06*((branch*3)%4)
        start=np.array((ux*.045,uy*.045,z0)); tip=np.array((ux*reach,uy*reach,z0+rise))
        width=.034; j=len(tv)
        tv += [tuple(start+(-width*vx,-width*vy,0)),tuple(start+(width*vx,width*vy,0)),
               tuple(tip+(width*.45*vx,width*.45*vy,0)),tuple(tip+(-width*.45*vx,-width*.45*vy,0))]
        tf.append((j,j+1,j+2,j+3)); tm.append(0)
        for leaf in range(3):
            t=.58+.19*leaf; centre=start*(1-t)+tip*t
            la=a+(-.56,0.,.51)[leaf]+.14*(branch%2); lx,ly=math.cos(la),math.sin(la); sx,sy=-ly,lx
            length=.39+.045*((branch+leaf)%3); half=.13+.018*((branch*2+leaf)%3); lift=.08*(leaf-1)
            base=centre-np.array((lx*length*.28,ly*length*.28,.025)); point=centre+np.array((lx*length*.72,ly*length*.72,lift))
            mid=base*.42+point*.58; k=len(tv)
            # A pointed, shallow-folded card catches warm sun on one side and
            # cool shade on the other.  kit context materials are two-sided.
            tv += [tuple(base),tuple(mid+np.array((sx*half,sy*half,.035))),tuple(point),tuple(mid-np.array((sx*half,sy*half,.035)))]
            tf.append((k,k+1,k+2,k+3)); tm.append(1+(branch+leaf)%2)

    tv=np.asarray(tv,'f4'); tf=np.asarray(tf,'i4'); tm=np.asarray(tm,'i4')
    c=np.cos(yaw)[:,None]; sn=np.sin(yaw)[:,None]
    # Tree-by-tree lean and width keep the repeated topology from reading as
    # instanced clip art.  Positions remain byte-for-byte the old RNG sites.
    width=.88+.2*((np.arange(len(p))*37)%17)/16
    x=(tv[None,:,0]*c-tv[None,:,1]*sn)*(s*width)[:,None]+p[:,0,None]
    y=(tv[None,:,0]*sn+tv[None,:,1]*c)*(s*width)[:,None]+p[:,1,None]
    z=tv[None,:,2]*s[:,None]+earth[:,None]
    V=np.stack((x,y,z),axis=2).reshape(-1,3)
    F=(tf[None]+(np.arange(len(p))*len(tv))[:,None,None]).reshape(-1)
    faces=len(tf)*len(p)
    o=_big('CtxTrees',v=V,loops=F.astype('i4'),n=np.full(faces,4,'i4'),
           mats=[_ctx('CtxForestBark','#302b25',.92),_ctx('CtxForestLeafDark','#183026',.88),_ctx('CtxForestLeafLit','#35513a',.84)],
           idx=np.tile(tm,len(p)),ident=np.repeat(np.arange(len(p))%97,len(tf)))
    # Flat leaf normals are intentional, but the narrow bough ribbons benefit
    # from consistent normal generation at render time.
    o.data.validate(); print('KIT near forest',len(p),'trees',faces*2,'triangles',flush=True)
    return o


def context():
    """the real city around the scene (streets, water, houses with lit windows), Doi Suthep in the west, the made-up sea beyond the map; from the mountain: the whole city. For pictures only, never exported."""
    if bpy.data.objects.get('CtxHouses'): return
    f = np.load(Z['dir']/'context.npz'); hill = Z['name'] == 'doisuthep'; land, road, wood = _ctx('CtxLand', '#5d5a3c' if not hill else '#36502f'), _ctx('CtxRoad', PAL['paving'], .7), _ctx('CtxForest', '#2f4a34')
    x0, y0, x1, y1 = SITE['cut']; m, a = Z['hill']; cx, cz = SITE['at_city']; box_ = (-620, -520, 540, 480) if hill else (1e9, 1e9, 1e9, 1e9)
    def grid(X, Y, skip):
        gx, gy = np.meshgrid(X, Y); V = np.dstack([gx, gy, ground(gx, gy)]).reshape(-1, 3); n = len(X); i, j = np.meshgrid(np.arange(n-1), np.arange(len(Y)-1)); mx, my = (X[i]+X[i+1])/2, (Y[j]+Y[j+1])/2
        k = (j*n+i)[~((mx > skip[0]) & (mx < skip[2]) & (my > skip[1]) & (my < skip[3]))]; q = np.c_[k, k+1, k+n+1, k+n].astype('i4'); return V, q.ravel(), np.full(len(q), 4, 'i4')
    v, l, n = grid(np.arange(m['x0'], m['x0']+m['step']*(m['nx']-1)+1, m['step'])-cx, (cz-np.arange(m['z0'], m['z0']+m['step']*(m['nz']-1)+1, m['step']))[::-1], box_); _mountain(v,wood); o = _big('CtxFar', v=v, loops=l, n=n, mats=[wood]); o.data.shade_smooth()
    g = -SITE['ground']-2.; R = 90000.; _big('CtxPlain', f['land'], mats=[_ctx('CtxPlain', '#4a5638')]); _big('CtxSea', np.array([(-R, -R, g), (R, -R, g), (R, R, g), (-R, -R, g), (R, R, g), (-R, R, g)], 'f4'), mats=[_sea()])
    if not hill:
        _big('CtxGround', f['ground'], mats=[land]); _big('CtxRoad', f['road'], mats=[road]); _big('CtxBank', f['bank'], mats=[_ctx('CtxBank', PAL['stone_dark'])]); _big('CtxWater', f['water'], mats=[mat('WATER_ctx', 'water')]); w = bpy.data.objects.get('CtxWater'); w and _tint(w, 'water')
    else:
        v, l, n = grid(np.arange(-620, 541, 10.), np.arange(-520, 481, 10.), (x0, y0, x1, y1)); _big('CtxNear', v=v, loops=l, n=n, mats=[land]); _big('CtxLamps', f['streetlight'], mats=[_ctx('CtxLamps', '#ffb45e', glow=2.2)])
        _near_forest()
    _big('CtxHouses', v=f['house_v'], loops=f['house_loops'], n=f['house_n'], mats=[_ctx('CtxWall', '#a8977f' if not hill else '#6f665c', windows=2.2 if not hill else 4.), _ctx('CtxRoof', PAL['roof'])], idx=f['house_mat'], ident=f['house_id'])


    _streets(f)


def picture_ground(x, y, z, reach=.3):
    """height of the highest surface a picture shows at (x, y) within `reach` of z, or None. Looks through colliders, markers and petals."""
    dg = bpy.context.evaluated_depsgraph_get(); p = Vector((x, y, z+reach))
    for _ in range(24):
        ok, q, n, _i, o, _m = bpy.context.scene.ray_cast(dg, p, Vector((0, 0, -1)), distance=max(p.z-(z-reach), 1e-4))
        if not ok: return None
        small = max(o.dimensions) < .3                                                        # a petal or a pebble carries no cat
        if not (o.hide_render or small or o.name.startswith(('COL_', 'FX_', 'LAMP_', 'MARK_', 'LANTERN_'))) and abs(n.z) > .5: return q.z
        p = Vector((x, y, q.z-1e-4))
    return None


def kitten(loc, heading=0., size=.6):
    """our Siamese kitten with real fur, for beauty pictures only (never exported). heading 0 = looks south (-Y); about .85 m tall at size .6."""
    f = WORLD/'kitten/kitten.blend'
    if not bpy.data.collections.get('Kitten'):
        with bpy.data.libraries.load(str(f), link=False) as (a, b): b.collections = ['Kitten']
    # stand on what the picture shows, not on a height typed by hand: look for the ground under each of the four paws
    body = next(o for o in bpy.data.collections['Kitten'].all_objects if o.type == 'MESH' and o.name.startswith('Body')); v = np.empty(len(body.data.vertices)*3, 'f4'); body.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    v = v[v[:, 2] < .06]; mid = (v[:, 1].min()+v[:, 1].max())/2; ch, sh = math.cos(heading), math.sin(heading); found = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = v[(v[:, 0]*sx > 0) & ((v[:, 1]-mid)*sy > 0)].mean(0)*size; g = picture_ground(loc[0]+q[0]*ch-q[1]*sh, loc[1]+q[0]*sh+q[1]*ch, loc[2])
            if g is not None: found.append(g)
    if len(found) >= 3: z = float(np.median(found))-float(v[:, 2].min())*size-.001; print('KITTEN stands at %.3f instead of %.3f, ground under the paws' % (z, loc[2]), ' '.join('%.3f' % g for g in found)); loc = (loc[0], loc[1], z)
    else: print('KITTEN keeps z %.3f: ground found under %d paws' % (loc[2], len(found)))
    e = bpy.data.objects.new('KittenHere', None); e.instance_type = 'COLLECTION'; e.instance_collection = bpy.data.collections['Kitten']
    e.location = loc; e.rotation_euler.z = heading; e.scale = (size,)*3; coll('Stage').objects.link(e); return e


def shot(name, loc, aim, lens=35, size=(960, 540), samples=48, mood='dusk', dof=None, city=True):
    """picture into the scene folder. Check pictures: 960x540, 48 samples. Final postcards: size=(1920, 1080), samples=160. city=False leaves the surroundings out."""
    s = bpy.context.scene; city and context()
    if s.get('mood') != mood or not bpy.data.objects.get('Sun'): keep = [o for o in coll('Stage').objects if o.name.startswith('KittenHere')]; k = [(o.location.copy(), o.rotation_euler.z, o.scale.x) for o in keep]; stage(mood); [kitten(*q) for q in k]
    c = bpy.data.objects.get('Shot') or bpy.data.objects.new('Shot', bpy.data.cameras.new('Shot'))
    if c.name not in s.collection.all_objects: s.collection.objects.link(c)
    c.location = loc; c.rotation_euler = (Vector(aim)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; c.data.clip_end = 30000; s.camera = c
    c.data.dof.use_dof = bool(dof)
    if dof: c.data.dof.focus_distance = (Vector(aim)-Vector(loc)).length; c.data.dof.aperture_fstop = dof
    s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100; s.cycles.samples = samples; s.render.filepath = str(Z['dir']/f'{name}.png'); t = time.time()
    bpy.ops.render.render(write_still=True); print('KIT SHOT', s.render.filepath, round(time.time()-t, 1), 's', flush=True)


def reopen(zone):
    """open the finished scene again only to take pictures."""
    _site(zone); bpy.ops.wm.open_mainfile(filepath=str(Z['dir']/f'{zone}.blend')); return SITE
