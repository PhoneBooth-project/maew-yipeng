"""bits.py: the mason's bench for the facade cells. One Cell collects faces (boxes, rods, turned shapes, sheets) and becomes one mesh.

Local coordinates of a cell: x 0..4 left to right as seen from the street, z 0..3.2 up, y > 0 goes back into the building, y < 0 stands out over the pavement.
Colour lives per face ('Col'), a random number per piece ('rnd') moves grain and dirt, the materials below add the surface.
Every material knows two hours: day (soft sky, lamps off) and night (sky off, lamps on); the switch is one number in the node group 'HOUR'.
"""
import bpy, math, random
import numpy as np
from mathutils import Matrix, Vector
np.seterr(all='ignore')               # numpy on this Mac warns about matrix products that are fine

W, H = 4.0, 3.2                       # one cell
EDGE = .10                            # pilaster (half of the party wall) at both borders
BAND = 3.02                           # the floor band runs from here to the top of every cell
PROUD = .03                           # how far pilasters and band stand out
PLASTER = '#e9e6de'                   # near white, the game tints it


def lin(h):
    if not isinstance(h, str): return tuple(h[:3])
    h = h.lstrip('#'); h = ''.join(q*2 for q in h) if len(h) == 3 else h; c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in c)


def mix(a, b, t):
    a, b = lin(a), lin(b); return tuple(p+(q-p)*t for p, q in zip(a, b))


def _solid(V, F):
    """turn the faces of a convex solid round its middle so that they look outwards"""
    V = np.asarray(V, float); out = []
    for f in F:
        p = V[list(f)]; n = np.cross(p[1]-p[0], p[2]-p[0]); out.append(tuple(f) if np.dot(n, p.mean(0)) > 0 else tuple(reversed(f)))
    return out


def _chamfer():
    idx, S, O = {}, [], []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for a in range(3): idx[(sx, sy, sz, a)] = len(S); S.append((sx, sy, sz)); O.append([0 if k == a else 1 for k in range(3)])
    F = []
    for a in range(3):
        b, c = (a+1) % 3, (a+2) % 3
        for s in (-1, 1):
            q = []
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0]*3; k[a], k[b], k[c] = s, u, v; q.append(idx[(*k, a)])
            F.append(q)
        for sb in (-1, 1):
            for sc in (-1, 1):
                def g(sa, ax): k = [0]*3; k[a], k[b], k[c] = sa, sb, sc; return idx[(*k, ax)]
                F.append([g(-1, b), g(1, b), g(1, c), g(-1, c)])
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1): F.append([idx[(sx, sy, sz, a)] for a in range(3)])
    S, O = np.array(S, float), np.array(O, float); F = _solid(S*(1-.2*O), F)
    return S, O, np.concatenate([np.array(f) for f in F]), np.array([len(f) for f in F])


_CS, _CO, _CL, _CN = _chamfer()
_BV = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
_BF = _solid(_BV, [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)])
_BL, _BN = np.array(_BF).ravel(), np.full(6, 4)


class Cell:
    def __init__(s, name, i=0, floor='any'):
        s.name, s.i, s.floor = name, i, floor; s.r = random.Random(name); s.np = np.random.default_rng(sum(ord(q)*(k+7) for k, q in enumerate(name)))
        s.V, s.L, s.N, s.I, s.C, s.Q, s.S = [], [], [], [], [], [], []; s.n = 0; s.mats = []; s.lamps = []; s.stack = [Matrix.Identity(4)]; s.dirt = .5; s.foot = 1. if floor == 'ground' else 0.
        s.deep = 0.; s.j = random.Random(name+'j')

    # ---- transforms
    class _At:
        def __init__(s, c, m): s.c, s.m = c, m
        def __enter__(s): s.c.stack.append(s.c.stack[-1] @ s.m); return s.c
        def __exit__(s, *a): s.c.stack.pop()

    def at(s, x=0, y=0, z=0, rx=0, ry=0, rz=0, k=1.):
        k = k if isinstance(k, (tuple, list)) else (k,)*3
        return Cell._At(s, Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*k, 1)))

    # ---- faces
    def add(s, m, col, V, L, N, smooth=False, vary=.05, rnd=None):
        V = np.asarray(V, float); M = np.array(s.stack[-1]); V = V @ M[:3, :3].T + M[:3, 3]
        if np.linalg.det(M[:3, :3]) < 0: L = _flip(L, N)
        if m not in s.mats: s.mats.append(m)
        k = len(N); c = np.array(lin(col))*(1+s.r.uniform(-vary, vary)); s.V.append(V); s.L.append(np.asarray(L)+s.n); s.N.append(np.asarray(N)); s.n += len(V)
        s.I.append(np.full(k, s.mats.index(m))); s.C.append(np.tile(np.r_[np.clip(c, 0, 4), 1.], (k, 1))); s.Q.append(np.full(k, s.r.random() if rnd is None else rnd)); s.S.append(np.full(k, smooth))

    def box(s, m, col, x0, x1, y0, y1, z0, z1, b=.003, exact=False, **k):
        if not exact: y0 -= s.j.random()*.0007                             # no two faces in one plane: where they overlap they would shade each other
        h = np.array([x1-x0, y1-y0, z1-z0])/2; c = np.array([x0+x1, y0+y1, z0+z1])/2; b = min(b, abs(h).min()*.8)
        if b > 0: s.add(m, col, _CS*(h-b*_CO)+c, _CL, _CN, **k)
        else: s.add(m, col, _BV*h+c, _BL, _BN, **k)

    def face(s, m, col, pts, **k): s.add(m, col, pts, np.arange(len(pts)), np.array([len(pts)]), **k)

    def grid(s, m, col, P, smooth=True, **k):
        """a sheet through a field of points P[row][column] (curtains, corrugated iron, slats)"""
        P = np.asarray(P, float); a, b = P.shape[:2]; i, j = np.meshgrid(np.arange(a-1), np.arange(b-1), indexing='ij'); q = (i*b+j).ravel()
        s.add(m, col, P.reshape(-1, 3), np.c_[q, q+1, q+b+1, q+b].ravel(), np.full(len(q), 4), smooth=smooth, **k)

    def rod(s, m, col, a, b, r=.02, r2=None, n=10, cap=True, **k):
        a, b = np.asarray(a, float), np.asarray(b, float); d = b-a; l = np.linalg.norm(d)
        if l < 1e-6: return
        d /= l; e = np.array((0, 0, 1.)) if abs(d[2]) < .9 else np.array((1., 0, 0)); u = np.cross(e, d); u /= np.linalg.norm(u); v = np.cross(d, u); t = np.arange(n)*2*math.pi/n+math.pi/n
        ring = np.cos(t)[:, None]*u+np.sin(t)[:, None]*v; V = np.r_[a+ring*r, b+ring*(r if r2 is None else r2)]; i = np.arange(n); j = (i+1) % n
        k.setdefault('smooth', n > 6); k.setdefault('rnd', s.r.random()); st = s.r.getstate(); s.add(m, col, V, np.c_[i, j, j+n, i+n].ravel(), np.full(n, 4), **k)
        if cap: s.r.setstate(st); k['smooth'] = False; s.add(m, col, V, np.r_[i[::-1], i+n], np.array([n, n]), **k)

    def tube(s, m, col, pts, r=.012, n=8, **k):
        k.setdefault('rnd', s.r.random()); k.setdefault('vary', 0)
        for a, b in zip(pts, pts[1:]): s.rod(m, col, a, b, r, n=n, cap=False, **k)
        for p in pts[1:-1]: s.ball(m, col, p, r*1.0, n=n, rows=4, **k)

    def turn(s, m, col, prof, at=(0, 0, 0), n=20, axis='z', smooth=True, **k):
        """turned shape: prof = [(radius, height), ...] round the axis z (up), y (towards the street = -y) or x"""
        p = np.asarray(prof, float); t = np.arange(n)*2*math.pi/n; r, h = p[:, 0][:, None], p[:, 1][:, None]*np.ones(n); a, b = r*np.cos(t), r*np.sin(t)
        P = dict(z=(a, b, h), y=(a, -h, b), x=(h, a, b))[axis]; V = np.stack(P, -1).reshape(-1, 3)+np.asarray(at, float); m_, i = np.meshgrid(np.arange(len(p)-1), np.arange(n), indexing='ij'); j = (i+1) % n
        L = np.stack([m_*n+i, m_*n+j, (m_+1)*n+j, (m_+1)*n+i], -1).reshape(-1, 4)
        if axis == 'x': L = L
        s.add(m, col, V, L.ravel(), np.full(len(L), 4), smooth=smooth, **k)

    def ball(s, m, col, at, r=.05, n=12, rows=7, **k):
        r = r if isinstance(r, (tuple, list)) else (r,)*3; t = np.linspace(-math.pi/2, math.pi/2, rows)
        with s.at(*at, k=r): s.turn(m, col, np.c_[np.maximum(np.cos(t), 1e-4), np.sin(t)], n=n, **k)

    def prism(s, m, col, pts, y0, y1, back=False, **k):
        """an outline [(x, z), ...] (counter-clockwise as seen from the street) from y0 (front) to y1"""
        p = np.asarray(pts, float); n = len(p); V = np.r_[np.c_[p[:, 0], np.full(n, y0), p[:, 1]], np.c_[p[:, 0], np.full(n, y1), p[:, 1]]]; i = np.arange(n); j = (i+1) % n
        L = [i]; N = [n]; L.append(np.c_[j, i, i+n, j+n].ravel()); N += [4]*n
        if back: L.append(i[::-1]+n); N.append(n)
        s.add(m, col, V, np.concatenate(L), np.array(N), **k)

    # ---- light
    def lamp(s, x, y, z, w, d, power, col='#ffd9a0', way='down', day=0.):
        """a soft lamp (area). way: down, front (towards the street), back, up, into (from the pavement down into the shop). day = how much of it (in white) helps to see the room by day."""
        p = s.stack[-1] @ Vector((x, y, z)); s.lamps.append((tuple(p), w, d, power, lin(col), way, day))

    # ---- done: one mesh object
    def build(s, coll, x=0., y=0., z=0.):
        V, L, N = np.concatenate(s.V).astype('f4'), np.concatenate(s.L).astype('i4'), np.concatenate(s.N).astype('i4'); me = bpy.data.meshes.new(s.name)
        me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(len(L)); me.loops.foreach_set('vertex_index', L)
        me.polygons.add(len(N)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(N)[:-1]].astype('i4'))
        for m in s.mats: me.materials.append(material(m))
        me.polygons.foreach_set('material_index', np.concatenate(s.I).astype('i4')); me.polygons.foreach_set('use_smooth', np.concatenate(s.S))
        a = me.attributes.new('Col', 'FLOAT_COLOR', 'FACE'); a.data.foreach_set('color', np.concatenate(s.C).astype('f4').ravel()); a = me.attributes.new('rnd', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.concatenate(s.Q).astype('f4'))
        me.update(calc_edges=True); o = bpy.data.objects.new(s.name, me); o.location = (x, y, z); o['dirt'] = float(s.dirt); o['foot'] = float(s.foot); o['seed'] = float(s.i*3.7+.3); coll.objects.link(o)
        for k, (p, w, d, power, c, way, day) in enumerate(s.lamps):
            l = bpy.data.lights.new(f'{s.name}.{k}', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = w, d; l['night'] = power; l['day'] = day; l['col'] = c; q = bpy.data.objects.new(l.name, l); q.location = (p[0]+x, p[1]+y, p[2]+z)
            q.rotation_euler = dict(down=(0, 0, 0), up=(math.pi, 0, 0), front=(-math.pi/2, 0, 0), back=(math.pi/2, 0, 0), into=(math.radians(30), 0, 0))[way]; coll.objects.link(q)
        vis = V[(V[:, 0] > .1) & (V[:, 0] < W-.1) & (V[:, 2] > 0) & (V[:, 2] < H)]; s.deep = float(vis[:, 1].max()) if len(vis) else 0.; s.front = float(-vis[:, 1].min()) if len(vis) else 0.; return o


def _flip(L, N):
    out, k = [], 0
    for n in N: out.append(np.asarray(L[k:k+n])[::-1]); k += n
    return np.concatenate(out)


# ------------------------------------------------------------------------------------------------ surfaces
def hour():
    g = bpy.data.node_groups.get('HOUR')
    if g: return g
    g = bpy.data.node_groups.new('HOUR', 'ShaderNodeTree'); g.interface.new_socket('Night', in_out='OUTPUT', socket_type='NodeSocketFloat'); v = g.nodes.new('ShaderNodeValue'); v.name = 'V'; o = g.nodes.new('NodeGroupOutput'); g.links.new(v.outputs[0], o.inputs[0]); return g


def set_hour(night):
    """day: the lamps help a little, in white; night: they shine in their own colour"""
    hour().nodes['V'].outputs[0].default_value = 1. if night else 0.
    for l in bpy.data.lights:
        if 'night' in l: l.energy = l['night'] if night else l['day']; l.color = tuple(l['col']) if night else (1., .97, .92)


def material(key):
    m = bpy.data.materials.get(key)
    if m: return m
    m = bpy.data.materials.new(key); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N, K = t.nodes.new, t.links.new; kind, _, arg = key.partition(':')
    out = N('ShaderNodeOutputMaterial'); at = N('ShaderNodeAttribute'); at.attribute_name = 'Col'; rn = N('ShaderNodeAttribute'); rn.attribute_name = 'rnd'; rnd = rn.outputs['Fac']; tc = N('ShaderNodeTexCoord').outputs['Object']; hr = N('ShaderNodeGroup'); hr.node_tree = hour(); night = hr.outputs[0]
    def put(i, v):
        if hasattr(v, 'links'): K(v, i)
        else: i.default_value = v
    def M(op, *a, clamp=False):
        q = N('ShaderNodeMath'); q.operation = op; q.use_clamp = clamp
        for i, v in enumerate(a): put(q.inputs[i], v)
        return q.outputs[0]
    def ob(name): q = N('ShaderNodeAttribute'); q.attribute_type = 'OBJECT'; q.attribute_name = name; return q.outputs['Fac']
    def ramp(v, a, b, lo=0., hi=1.):
        q = N('ShaderNodeMapRange'); q.interpolation_type = 'SMOOTHSTEP'; put(q.inputs[0], v)
        for i, x in ((1, a), (2, b), (3, lo), (4, hi)): put(q.inputs[i], x)
        return q.outputs[0]
    def noise(scale, w=None, detail=3., rough=.55):
        mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale if isinstance(scale, tuple) else (scale,)*3; K(tc, mp.inputs[0]); q = N('ShaderNodeTexNoise'); q.noise_dimensions = '4D'; K(mp.outputs[0], q.inputs['Vector']); q.inputs['Scale'].default_value = 1.; q.inputs['Detail'].default_value = detail; q.inputs['Roughness'].default_value = rough
        put(q.inputs['W'], M('MULTIPLY', rnd, 40.) if w is None else w); return q.outputs[0]
    def scale(c, f): q = N('ShaderNodeVectorMath'); q.operation = 'SCALE'; K(c, q.inputs[0]); put(q.inputs['Scale'], f); return q.outputs[0]
    def blend(f, a, b):
        q = N('ShaderNodeMix'); q.data_type = 'RGBA'; put(q.inputs[0], f)
        for i, v in ((6, a), (7, b)): put(q.inputs[i], v if hasattr(v, 'links') else (*lin(v), 1.))
        return q.outputs[2]
    def bump(h, st, d=.004): q = N('ShaderNodeBump'); q.inputs['Strength'].default_value = st; q.inputs['Distance'].default_value = d; K(h, q.inputs['Height']); return q.outputs[0]
    sp = N('ShaderNodeSeparateXYZ'); K(tc, sp.inputs[0]); X, Y, Z = sp.outputs; col = at.outputs['Color']
    p = N('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = .7; surf = p.outputs[0]; seed = ob('seed')
    if kind in ('plaster', 'wash'):                                       # wash = the same wall, but its colour stays (inner walls, two-tone paint)
        inside = ramp(M('MINIMUM', X, M('SUBTRACT', W, X)), .09, .40); dirt = M('MULTIPLY', ob('dirt'), .025 if kind == 'plaster' else .01); foot = ob('foot'); seep = M('SUBTRACT', 3.02, Z)
        big = noise(1.3, seed, 4.); fine = noise(26., seed, 3.); st = noise((15., 1., .26), seed, 5., .66); st2 = noise((47., 1., .42), seed, 4., .6); reach = noise((2.3, 1., .01), seed, 2.)
        length = M('ADD', .10, M('MULTIPLY', ramp(reach, .30, .78), 2.1)); run = ramp(M('DIVIDE', seep, length), 1., .0); top = ramp(Z, 3.03, 2.98)              # the floor band itself stays clean, so floors join
        streak = M('MULTIPLY', M('ADD', M('MULTIPLY', ramp(st, .47, .70), .75), M('MULTIPLY', ramp(st2, .52, .74), .40)), run); black = M('MULTIPLY', M('MULTIPLY', ramp(st2, .40, .66), ramp(seep, .34, .0)), .55)
        speck = noise(9., seed, 6., .7); blot = M('MULTIPLY', ramp(big, .50, .74), ramp(speck, .36, .66)); amount = M('MULTIPLY', M('MULTIPLY', M('ADD', M('ADD', streak, M('MULTIPLY', black, dirt)), M('MULTIPLY', blot, .26)), M('MULTIPLY', inside, top)), dirt)
        c = scale(col, M('ADD', .965, M('MULTIPLY', M('SUBTRACT', fine, .5), .12))); c = blend(M('MULTIPLY', M('MINIMUM', amount, .95), .72), c, '#5a574c')
        splash = M('MULTIPLY', ramp(M('ADD', Z, M('MULTIPLY', M('SUBTRACT', speck, .5), -.9)), .62, .04), M('ADD', .35, M('MULTIPLY', ramp(speck, .34, .62), .5))); low = M('MULTIPLY', M('MULTIPLY', foot, M('ADD', M('MULTIPLY', ramp(Z, .50, .08), .22), M('MULTIPLY', splash, inside))), .025 if kind == 'plaster' else .012); c = blend(low, c, '#6d6455')
        put(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .9; K(bump(fine, .25), p.inputs['Normal'])
        if kind == 'plaster': a = N('ShaderNodeOutputAOV'); a.aov_name = 'mask'; a.inputs['Value'].default_value = 1.
    elif kind == 'stain':                                                 # a run of dirt lying on the wall: 'rnd' is how dense it is there
        g = noise((60., 1., 1.5), seed, 4., .65); a = 0.; clear = N('ShaderNodeBsdfTransparent'); di = N('ShaderNodeBsdfDiffuse'); K(col, di.inputs[0]); mx = N('ShaderNodeMixShader'); put(mx.inputs[0], a); K(clear.outputs[0], mx.inputs[1]); K(di.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind in ('wood', 'woodh'):
        a = (24., 24., 1.1) if kind == 'wood' else (1.1, 24., 24.); b = (95., 95., 3.) if kind == 'wood' else (3., 95., 95.); g = noise(a, None, 4., .6); f = noise(b, None, 2.)
        v = M('ADD', M('MULTIPLY', ramp(g, .28, .74), .5), M('MULTIPLY', f, .32)); c = scale(col, M('ADD', .58, v)); low = M('MULTIPLY', M('MULTIPLY', ob('foot'), ramp(Z, .85, .10)), M('ADD', .12, M('MULTIPLY', noise(5., seed, 4.), .55))); c = blend(low, c, '#8f8373'); put(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .62; K(bump(g, .3, .004), p.inputs['Normal'])
    elif kind == 'oak':
        grain = noise((28., 28., 1.4), None, 3., .55)
        put(p.inputs['Base Color'], scale(col, M('ADD', .88, M('MULTIPLY', grain, .22))))
        p.inputs['Roughness'].default_value = .56; K(bump(grain, .12, .002), p.inputs['Normal'])
    elif kind == 'microcement':
        grain = noise(4.5, seed, 4.); fine = noise(85., seed, 2.)
        put(p.inputs['Base Color'], scale(col, M('ADD', .94, M('MULTIPLY', grain, .12))))
        p.inputs['Roughness'].default_value = .82; K(bump(fine, .12, .002), p.inputs['Normal'])
    elif kind == 'terrazzo':
        grain = noise(62., None, 2., .65); chips = ramp(grain, .60, .68)
        c = blend(chips, col, '#9c8877'); c = blend(ramp(grain, .33, .24), c, '#e7ded0')
        put(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .48
        K(bump(grain, .08, .001), p.inputs['Normal'])
    elif kind == 'steel': g = noise((3., 60., 160.) if arg == 'h' else (90., 60., 2.), None, 2.); put(p.inputs['Base Color'], scale(col, M('ADD', .9, M('MULTIPLY', g, .2)))); p.inputs['Metallic'].default_value = .85; p.inputs['Roughness'].default_value = .36
    elif kind == 'gold': g = noise(30., None, 3.); put(p.inputs['Base Color'], scale(col, M('ADD', .8, M('MULTIPLY', g, .4)))); p.inputs['Metallic'].default_value = .75; p.inputs['Roughness'].default_value = .38
    elif kind == 'galv':
        r = noise((7., 1., 1.1), seed, 5., .65); s_ = noise(38., seed, 2.); c = scale(col, M('ADD', .84, M('MULTIPLY', s_, .3))); rust = M('MULTIPLY', ramp(r, .56, .70), M('ADD', .35, ramp(Z, 1.1, .0, 0., .7))); # Refinished galvanised metal: no rust layer.
        put(p.inputs['Base Color'], c); p.inputs['Metallic'].default_value = .25; p.inputs['Roughness'].default_value = .55
    elif kind == 'paint':                                                 # enamel on iron and doors: dust, small chips
        g = noise(5., None, 4.); f = noise((60., 60., 9.), None, 3.); c = scale(col, M('ADD', .9, M('MULTIPLY', g, .2)));  run = noise((26., 1., .7), seed, 3.); dust = M('MULTIPLY', M('ADD', M('MULTIPLY', ramp(run, .5, .75), .30), M('MULTIPLY', M('MULTIPLY', ob('foot'), ramp(Z, .62, .10)), M('ADD', .15, M('MULTIPLY', ramp(noise(7., seed, 4.), .35, .7), .45)))), ob('dirt')); c = blend(M('MULTIPLY', dust, .025), c, '#aaa69d'); put(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .5
    elif kind == 'gloss': put(p.inputs['Base Color'], col); p.inputs['Roughness'].default_value = .28
    elif kind == 'matte': g = noise(9., None, 3.); put(p.inputs['Base Color'], scale(col, M('ADD', .92, M('MULTIPLY', g, .16)))); p.inputs['Roughness'].default_value = .85
    elif kind in ('concrete', 'brick'):
        g = noise(6. if kind == 'concrete' else 22., seed if kind == 'concrete' else None, 5., .62); f = noise(55., seed, 2.); c = scale(col, M('ADD', .70, M('ADD', M('MULTIPLY', g, .4), M('MULTIPLY', f, .2)))); put(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .92; K(bump(f, .5, .006), p.inputs['Normal'])
    elif kind == 'tile':                                                  # tile:<width>:<height>:<row shift>  glazed wall tiles with joints
        w, h, sh = [float(q) for q in (arg.split(':')+['0'])[:3]]; q = N('ShaderNodeTexBrick'); q.offset = sh; q.inputs['Scale'].default_value = 1.; q.inputs['Mortar Size'].default_value = .0028; q.inputs['Mortar Smooth'].default_value = .2; q.inputs['Brick Width'].default_value = w; q.inputs['Row Height'].default_value = h; q.inputs['Bias'].default_value = 0.
        cm = N('ShaderNodeCombineXYZ'); K(M('ADD', X, Y), cm.inputs[0]); K(Z, cm.inputs[1]); K(cm.outputs[0], q.inputs['Vector']); K(scale(col, 1.03), q.inputs['Color1']); K(scale(col, .93), q.inputs['Color2']); K(scale(col, .55), q.inputs['Mortar']); put(p.inputs['Base Color'], q.outputs['Color']); p.inputs['Roughness'].default_value = .3
    elif kind in ('leaf', 'cloth', 'paper'):
        g = noise(14. if kind == 'leaf' else (150., 150., 60.), None, 2.); c = scale(col, M('ADD', .82, M('MULTIPLY', g, .36))); put(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .8; tr = N('ShaderNodeBsdfTranslucent'); K(c, tr.inputs[0]); mx = N('ShaderNodeMixShader'); mx.inputs[0].default_value = dict(leaf=.3, cloth=.42, paper=.6)[kind]; K(p.outputs[0], mx.inputs[1]); K(tr.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind == 'glass':                                                 # the room is seen through it; by day the pale sky and the houses opposite lie on it
        clear = N('ShaderNodeBsdfTransparent'); put(clear.inputs[0], blend(1., '#ffffff', arg or '#e4ece8')); off = M('MULTIPLY', rnd, 9.); wn = N('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '1D'; K(M('FLOOR', M('ADD', M('MULTIPLY', X, .74), off)), wn.inputs['W']); up = M('SUBTRACT', 1., ob('foot')); roofs = M('SUBTRACT', M('ADD', 1.62, M('MULTIPLY', wn.outputs['Value'], .95)), M('MULTIPLY', up, .60)); sky = ramp(M('SUBTRACT', Z, roofs), -.035, .045); haze = noise((.7, 1., .5), off, 2.); em = N('ShaderNodeEmission'); put(em.inputs[0], blend(sky, '#4d5654', '#c6d3d8')); put(em.inputs[1], M('SUBTRACT', 1., night))
        mx = N('ShaderNodeMixShader'); put(mx.inputs[0], M('MULTIPLY', M('SUBTRACT', 1., night), M('ADD', .06, M('MULTIPLY', sky, M('ADD', M('ADD', .06, M('MULTIPLY', up, .025)), M('MULTIPLY', haze, .15)))))); K(clear.outputs[0], mx.inputs[1]); K(em.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind == 'clear':                                                 # the glass of a balustrade: a tint and a breath of light
        clear = N('ShaderNodeBsdfTransparent'); put(clear.inputs[0], blend(1., '#ffffff', arg or '#d3deda')); em = N('ShaderNodeEmission'); put(em.inputs[0], blend(1., '#ffffff', '#b9cbca')); put(em.inputs[1], M('SUBTRACT', 1., night)); mx = N('ShaderNodeMixShader'); mx.inputs[0].default_value = .07; K(clear.outputs[0], mx.inputs[1]); K(em.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind == 'frost':                                                 # milky glass and blinds: the lamp behind makes it glow
        tr = N('ShaderNodeBsdfTranslucent'); K(col, tr.inputs[0]); put(p.inputs['Base Color'], col); p.inputs['Roughness'].default_value = .35; mx = N('ShaderNodeMixShader'); mx.inputs[0].default_value = .5; K(p.outputs[0], mx.inputs[1]); K(tr.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind == 'glow':                                                  # glow:<strength>  a lamp: white by day, its colour by night
        em = N('ShaderNodeEmission'); K(col, em.inputs[0]); em.inputs[1].default_value = float(arg or 1.); put(p.inputs['Base Color'], blend(.5, col, '#f4f0e6')); p.inputs['Roughness'].default_value = .4; mx = N('ShaderNodeMixShader'); K(night, mx.inputs[0]); K(p.outputs[0], mx.inputs[1]); K(em.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind == 'screen':                                                # a display: dark by day (laptops, chargers, controls)
        em = N('ShaderNodeEmission'); K(col, em.inputs[0]); em.inputs[1].default_value = float(arg or 1.); put(p.inputs['Base Color'], scale(col, .12)); p.inputs['Roughness'].default_value = .12; mx = N('ShaderNodeMixShader'); K(night, mx.inputs[0]); K(p.outputs[0], mx.inputs[1]); K(em.outputs[0], mx.inputs[2]); surf = mx.outputs[0]
    elif kind == 'black': surf = N('ShaderNodeBsdfDiffuse').outputs[0]; surf.node.inputs[0].default_value = (0, 0, 0, 1)
    else: raise ValueError(key)
    if kind not in ('glass', 'clear', 'stain'): a = N('ShaderNodeOutputAOV'); a.aov_name = 'depth'; put(a.inputs['Value'], Y)              # how far back a thing lies; panes and dirt are looked through
    K(surf, out.inputs[0]); return m


# ------------------------------------------------------------------------------------------------ the picture
def stage(coll_all):
    """soft sky without a sun: a wall in the open gets about its own colour, sills get more, undersides less"""
    s = bpy.context.scene; w = bpy.data.worlds.get('Sky') or bpy.data.worlds.new('Sky'); s.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); N, K = t.nodes.new, t.links.new
    sp = N('ShaderNodeSeparateXYZ'); K(N('ShaderNodeTexCoord').outputs['Generated'], sp.inputs[0]); r = N('ShaderNodeValToRGB'); e = r.color_ramp; mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value = -1.; mr.inputs[2].default_value = 1.; K(sp.outputs[2], mr.inputs[0]); K(mr.outputs[0], r.inputs[0])
    stops = [(0., .50, .47, .43), (.46, .60, .57, .53), (.52, .92, .93, .93), (.68, 1.12, 1.14, 1.16), (1., 1.62, 1.66, 1.72)]
    e.elements[0].position, e.elements[0].color = stops[0][0], (*stops[0][1:], 1); e.elements[1].position, e.elements[1].color = stops[-1][0], (*stops[-1][1:], 1)
    for q in stops[1:-1]: e.elements.new(q[0]).color = (*q[1:], 1)
    bg = N('ShaderNodeBackground'); K(r.outputs[0], bg.inputs[0]); bg.name = 'BG'; o = N('ShaderNodeOutputWorld'); K(bg.outputs[0], o.inputs[0])
    s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    c = s.cycles; c.device = 'GPU'; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 8; c.diffuse_bounces = 4; c.glossy_bounces = 2; c.transparent_max_bounces = 24; c.transmission_bounces = 4; c.sample_clamp_indirect = 3; c.sample_clamp_direct = 12; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.pixel_filter_type = 'BLACKMAN_HARRIS'; c.filter_width = 1.3
    s.render.use_persistent_data = True; s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.view_settings.exposure = 0; s.view_settings.gamma = 1; s.render.film_transparent = False
    vl = s.view_layers[0]
    for n in ('mask', 'depth'):
        if not any(a.name == n for a in vl.aovs): a = vl.aovs.add(); a.name = n; a.type = 'VALUE'
    vl.use_pass_diffuse_color = True; vl.use_pass_ambient_occlusion = True; w.light_settings.distance = .30; vl.cycles.denoising_store_passes = False
    cam = bpy.data.objects.get('Front') or bpy.data.objects.new('Front', bpy.data.cameras.new('Front'))
    if cam.name not in s.collection.all_objects: s.collection.objects.link(cam)
    cam.data.type = 'ORTHO'; cam.rotation_euler = (math.pi/2, 0, 0); cam.data.clip_start = .01; cam.data.clip_end = 60.; s.camera = cam; return cam


def sky(on): bpy.context.scene.world.node_tree.nodes['BG'].inputs[1].default_value = 1. if on else 0.
