"""build.py: the temple family of old Chiang Mai -> lanna.glb and lanna.json, then pictures of what is really in the file.

    B="blender -b"
    $B --factory-startup --python build.py                                  # everything, with baked shade
    $B --factory-startup --python build.py -- only=VIHARN_L,SALA bake=0 out=scratch/try shots=row,front:VIHARN_L
    $B --factory-startup --python build.py -- build=0 shots=cards           # only pictures of the finished file

shape.py, roofs.py, parts.py, halls.py, small.py, chedis.py draw the models without Blender; here they get their colours and their baked shade.
"""
import json, struct, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path[:0] = [str(HERE), str(HERE.parent.parent/'lib')]
import bpy
import numpy as np
import kit
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from shape import GOLD, PAINT, kin
from models import MODELS
from check import METAL, tones

T0 = time.time(); ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []) if '=' in a)
OUT = HERE/ARG.get('out', 'lanna'); OUT.parent.mkdir(exist_ok=True, parents=True); ONLY = ARG['only'].split(',') if 'only' in ARG else list(MODELS)
MAT = {}


def say(*a): print('LANNA', f'{time.time()-T0:5.1f} s', *a, flush=True)


def empty():
    for b in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for x in list(b): b.remove(x)
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)
    for n in ('Scene', 'Beauty', 'Collide', 'Marks', 'Stage'): kit.coll(n)
    kit.Z.update(name='lanna', dir=OUT.parent); MAT.clear()


def material(paint):
    if paint not in MAT: col, grain, rough, _ = PAINT[paint]; MAT[paint] = kit.mat(('GOLD_' if paint in GOLD else 'M_')+'lanna_'+paint, col, rough, .9 if paint in GOLD else 0., detail='metal' if paint in GOLD else grain)
    return MAT[paint]


def mesh(s, at):
    """Shape -> Blender mesh with the painted colours on its corners"""
    me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); names = sorted(set(s.paint)); slot = {n: i for i, n in enumerate(names)}
    for n in names: me.materials.append(material(n))
    me.polygons.foreach_set('material_index', [slot[p] for p in s.paint]); me.polygons.foreach_set('use_smooth', s.soft); c = np.ones((len(me.loops), 4), 'f4'); base = {n: np.array(kit.lin(PAINT[n][0])) for n in names}; i = 0
    for f, p, t, g in zip(s.f, s.paint, s.tone, s.shade): n = len(f); c[i:i+n, :3] = base[p]*np.array(t)*(np.array(g)[:, None] if g else 1.); i += n
    a = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); a.data.foreach_set('color', np.clip(c, 0, 1).ravel()); me['painted'] = True; me.update(); RAW[s.name] = np.clip(c[:, :3], 0, 1)
    o = bpy.data.objects.new(s.name, me); o.location = at; kit.coll('Scene').objects.link(o); return o


#           how much of the baked shade a paint takes: gilding and lacquer under the deep front roof would otherwise go black
SHADE = dict(gold=.50, gold_deep=.55, gold_pale=.55, bronze=.7, red=.62, red_bright=.6, red_dark=.55, maroon=.6, glass_green=.45, glass_blue=.45, black=.7, teak=.8, teak_dark=.75, teak_light=.8, cream=.7, stucco=.85, white=.88, silver=.8)


def soften(O, S):
    for name, o in O.items():
        me = o.data; m = len(me.loops)*4; now = np.empty(m, 'f4'); me.color_attributes['Col'].data.foreach_get('color', now); now = now.reshape(-1, 4); s = S[name]; k = np.repeat([SHADE.get(p, .85) for p in s.paint], [len(f) for f in s.f])[:, None]
        now[:, :3] = RAW[name]+(now[:, :3]-RAW[name])*k; me.color_attributes['Col'].data.foreach_set('color', np.clip(now, 0, 1).ravel())


RAW = {}                                                                    # the colours before the bake


def borrow(far, near, s, sn):
    """every corner of a far face takes the mean of what the near model shows there (baked shade, windows, gilding and all): the two change places without a jump"""
    me, q = far.data, near.data; tree = BVHTree.FromPolygons([tuple(v.co) for v in q.vertices], [tuple(p.vertices) for p in q.polygons]); m = len(q.loops); c = np.empty(m*4, 'f4'); q.color_attributes['Col'].data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]
    start = [p.loop_start for p in q.polygons]; mean = np.array([c[p.loop_start:p.loop_start+p.loop_total].mean(0) for p in q.polygons]); gold = np.array([k in GOLD for k in sn.paint]); names = np.array(sn.paint); ok = {k: np.isin(names, list(kin(k))) for k in set(s.paint)}; rng = np.random.default_rng(5); shift = []; out = np.empty(len(me.loops)*4, 'f4'); me.color_attributes['Col'].data.foreach_get('color', out); out = out.reshape(-1, 4); lost = 0
    for p, paint in zip(me.polygons, s.paint):
        V = np.array([me.vertices[i].co for i in p.vertices]); n = np.array(p.normal); mine = paint in GOLD; every = []; fit = []
        for j in range(len(V)):
            got = []
            for _ in range(26):
                w = rng.dirichlet(np.ones(len(V))*.8); u = rng.random()**.8*.75; x = V[j]*(1-u)+(w @ V)*u
                for h, d, reach in ((x+n*.7, -n, 1.5), (x-n*.02, n, .5)):
                    co, no, i, _ = tree.ray_cast(Vector(h), Vector(d), reach)
                    if i is not None and no.dot(Vector(n)) > .15: break
                    i = None
                if i is None:
                    co, no, i, _ = tree.find_nearest(Vector(x), .5)
                    if i is not None and abs(no.dot(Vector(n))) < .3: i = None
                if i is None: continue
                every.append(mean[i]); ok[paint][i] and (got.append(mean[i]*(METAL if gold[i] and not mine else 1.)), fit.append(mean[i]))
            if len(got) > 3: out[p.loop_start+j, :3] = np.mean(got, 0)
            else: lost += 1
        if fit and paint.startswith('tile'): shift.append((p.area, np.mean(every, 0)/np.mean(fit, 0), p.loop_start, len(V)))
    if shift:                                                                # ridge, trim and shadow of the near roof shift all far tiles a little, all by the same
        g = (sum(a*q for a, q, _, _ in shift)/sum(a for a, *_ in shift))**.8
        for _, _, i, n in shift: out[i:i+n, :3] *= g
    me.color_attributes['Col'].data.foreach_set('color', np.clip(out, 0, 1).ravel()); return lost


def arrays(o):
    """triangles of one object, split into BODY and GOLD, each corner once: positions as floats, normals as bytes, colours as bytes (linear)"""
    me = o.data; me.calc_loop_triangles(); n, m = len(me.loop_triangles), len(me.loops); tri, mi, vi, col, nor, co = (np.empty(k, t) for k, t in ((n*3, 'i4'), (n, 'i4'), (m, 'i4'), (m*4, 'f4'), (m*3, 'f4'), (len(me.vertices)*3, 'f4')))
    me.loop_triangles.foreach_get('loops', tri); me.loop_triangles.foreach_get('material_index', mi); me.loops.foreach_get('vertex_index', vi); me.color_attributes['Col'].data.foreach_get('color', col); me.corner_normals.foreach_get('vector', nor); me.vertices.foreach_get('co', co)
    co, col, nor, tri = co.reshape(-1, 3), col.reshape(-1, 4), nor.reshape(-1, 3), tri.reshape(-1, 3); gold = np.array([x.name.startswith('GOLD') for x in me.materials])[mi]; out = {}
    area = np.linalg.norm(np.cross(co[vi[tri[:, 1]]]-co[vi[tri[:, 0]]], co[vi[tri[:, 2]]]-co[vi[tri[:, 0]]]), axis=1) > 1e-7
    for name, pick in (('BODY', ~gold & area), ('GOLD', gold & area)):
        L = tri[pick].ravel()
        if not len(L): continue
        p, q, c = co[vi[L]], nor[L], np.clip(np.round(col[L, :3]*255), 0, 255).astype('u1')
        p = np.c_[p[:, 0], p[:, 2], -p[:, 1]].astype('<f4'); q = np.c_[q[:, 0], q[:, 2], -q[:, 1]]; q = np.clip(np.round(q*127), -127, 127).astype('i1')       # Y up, as glTF wants it
        key = np.zeros(len(L), dtype=[('p', '<f4', 3), ('n', 'i1', 4), ('c', 'u1', 4)]); key['p'] = np.round(p, 4); key['n'][:, :3] = q; key['c'][:, :3] = c; key['c'][:, 3] = 255
        u, inv = np.unique(key, return_inverse=True); out[name] = (u['p'], u['n'], u['c'], inv.ravel())
    return out


def match(near, far, rounds=2):
    """turn the colours of the far model until front, side and top show the same mean colour as the near one: every corner by the views its normal faces"""
    see = lambda q: [(k, v[0].astype('f8'), v[1][:, :3]/127., v[2][:, :3]/255., v[3].reshape(-1, 3)) for k, v in q.items()]; N = see(near)
    for _ in range(rounds):
        r = np.array([np.clip(a/np.maximum(b, 1e-3), .6, 1.7) for a, b in tones(N, see(far))])[[1, 2, 0]]                                                   # as x (side), y (top), z (front)
        for k, (p, n, c, i) in far.items(): w = (n[:, :3]/127.)**2; w /= w.sum(1, keepdims=True); c = c.copy(); c[:, :3] = np.clip(np.round(c[:, :3]*(w @ r)), 0, 255); far[k] = (p, n, c, i)


def write_glb(path, models):
    """models: {name: (arrays, extras)}. Plain glTF 2.0 with KHR_mesh_quantization (small numbers for normals and colours); three.js reads it without a decoder."""
    blobs = dict(p=b'', n=b'', c=b'', i=b''); acc, meshes, nodes = [], [], []; view = dict(p=0, n=1, c=2, i=3)
    def add(kind, data, **k): acc.append(dict(bufferView=view[kind], byteOffset=len(blobs[kind]), **k)); blobs[kind] += data; blobs[kind] += b'\0'*(-len(blobs[kind]) % 4); return len(acc)-1
    for name, (parts, extra) in models.items():
        prim = []
        for i, mat in enumerate(('BODY', 'GOLD')):
            if mat not in parts: continue
            p, n, c, idx = parts[mat]; k = len(p); wide = k > 65535
            prim.append(dict(attributes=dict(POSITION=add('p', p.tobytes(), componentType=5126, count=k, type='VEC3', min=p.min(0).astype(float).tolist(), max=p.max(0).astype(float).tolist()), NORMAL=add('n', n.tobytes(), componentType=5120, normalized=True, count=k, type='VEC3'),
                COLOR_0=add('c', c.tobytes(), componentType=5121, normalized=True, count=k, type='VEC4')), indices=add('i', idx.astype('<u4' if wide else '<u2').tobytes(), componentType=5125 if wide else 5123, count=len(idx), type='SCALAR'), material=i))
        meshes.append(dict(name=name, primitives=prim)); nodes.append(dict(name=name, mesh=len(meshes)-1, extras=extra))
    B, views = b'', []
    for k, st, tg in (('p', 12, 34962), ('n', 4, 34962), ('c', 4, 34962), ('i', None, 34963)): views.append(dict(buffer=0, byteOffset=len(B), byteLength=len(blobs[k]), target=tg, **(dict(byteStride=st) if st else {}))); B += blobs[k]
    g = dict(asset=dict(version='2.0', generator='lanna build.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes,
             materials=[dict(name='BODY', doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0., roughnessFactor=.8)), dict(name='GOLD', doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=.9, roughnessFactor=.35))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))])
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); B += b'\0'*(-len(B) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(B))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(B), b'BIN\0')+B); return path.stat().st_size


def build(bake=True):
    empty(); S, O = {}, {}; k = 0
    for name in ONLY:
        for far in (False, True):
            s = MODELS[name](far); s.name = name+('_FAR' if far else ''); S[s.name] = s; O[s.name] = mesh(s, (k % 6*45., k//6*45., 0)); k += 1
    say('drawn', len(S), 'models', sum(s.tris() for s in S.values()), 'triangles')
    if bake:
        g = kit.obj('Ground', [(-60, -60, -.01), (320, -60, -.01), (320, 320, -.01), (-60, 320, -.01)], [(0, 1, 2, 3)], material('stone'), 'Stage'); kit.bake_shade(strength=.78, samples=int(ARG.get('samples', 48)), reach=2.4); bpy.data.objects.remove(g); soften(O, S); say('shade baked')
    lost = {n: borrow(o, O[n[:-4]], S[n], S[n[:-4]]) for n, o in O.items() if n.endswith('_FAR')}; say('far models coloured from the near ones; corners without an answer:', {k: v for k, v in lost.items() if v})
    models, table = {}, {}; parts = {n: arrays(o) for n, o in O.items()}
    if bake: [match(parts[n[:-4]], parts[n]) for n in parts if n.endswith('_FAR')]; say('far models matched to the near ones from three sides')
    for name, o in O.items():
        a = parts[name]; s = S[name]; P = np.concatenate([q[0] for q in a.values()]); lo, hi = P.min(0), P.max(0); tris = sum(len(q[3])//3 for q in a.values())
        size = dict(width=round(float(hi[0]-lo[0]), 2), length=round(float(hi[2]-lo[2]), 2), height=round(float(hi[1]), 2), box=[[round(float(v), 2) for v in (lo[0], -hi[2], lo[1])], [round(float(v), 2) for v in (hi[0], -lo[2], hi[1])]])
        models[name] = (a, dict(model=name)); table[name] = dict(size, triangles=tris, materials=list(a), **({k: v for k, v in s.info.items()} if not name.endswith('_FAR') else {}))
    b = write_glb(OUT.with_suffix('.glb'), models); about = ('Lanna temple family for the old town. Metres; origin in the middle of the footprint on the ground. Axes here are Blender axes: front to -Y, Z up; in the GLB Y is up and the front looks to +Z. '
        'walls = width and length of the walls without eaves and stairs; door = its middle (x, y) on the wall; box = lowest and highest corner with eaves, tails and stairs. Each model is one node without scale; its meshes carry the materials BODY (vertex colours, matt) and GOLD (metal, needs a sky to reflect). Both are double-sided on purpose.')
    row = ',\n'.join(f'  {json.dumps(n)}: {json.dumps(q, ensure_ascii=False)}' for n, q in table.items()); total = sum(q['triangles'] for q in table.values())
    OUT.with_suffix('.json').write_text(f'{{\n "about": {json.dumps(about)},\n "bytes": {b}, "triangles": {total},\n "models": {{\n{row}\n }}\n}}\n'); json.loads(OUT.with_suffix('.json').read_text())
    say('GLB', OUT.with_suffix('.glb'), round(b/1e6, 3), 'MB,', total, 'triangles')
    for n, t in table.items(): print(f"  {n:20s} {t['triangles']:6d}  {t['width']:6.2f} x {t['length']:6.2f} x {t['height']:6.2f}", flush=True)


if ARG.get('build', '1') != '0': build(ARG.get('bake', '1') != '0')
if ARG.get('shots'):
    import pictures
    pictures.take(OUT, [q for q in ARG['shots'].split(';' if ';' in ARG['shots'] else ',') if q], say, ARG)
say('done')
