"""parts.py: the box of 3D parts that stand out from the walls or on the roofs: parts.glb. At most 260 triangles each, one material PART (PART_GLOW for what shines).

Axes in Blender: the wall is the plane y = 0, a part stands out towards -y, z is up, x runs along the wall with its middle at 0. Roof and street parts stand on z = 0.
Vertex colour: colour times soft shade. Its alpha says how far a tint may change the face: 1 = cloth or paint that takes the house's colour, 0 = steel, wood, white stripes.
Signs: the face carries uv 0..1, every other corner of the mesh has uv (-1, -1).
"""
import json, math, struct, time
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
import bits
from bits import lin, mix

HERE = Path(__file__).resolve().parent
WHITE_ = '#ece9e1'


class Part(bits.Cell):
    """collects faces like a wall cell, with a tint mask and uv; becomes a light mesh with its shade painted into the corners"""
    def __init__(s, name, stand='wall'): super().__init__(name); s.T, s.U, s.G = [], {}, []; s.stand = stand; s.tint = 0.; s.shine = False

    def add(s, m, col, V, L, N, smooth=False, vary=.03, rnd=None):
        super().add('matte', col, V, L, N, smooth, vary, rnd); s.T.append(np.full(len(N), s.tint)); s.G.append(np.full(len(N), s.shine))

    def quad(s, col, a, b, c, d, uv=False, **k):
        if uv: s.U[sum(len(n) for n in s.N)] = [(0, 0), (1, 0), (1, 1), (0, 1)]
        s.add('matte', col, [a, b, c, d], np.arange(4), np.array([4]), **k)

    def slab(s, col, x0, x1, y0, y1, z0, z1, skip='', **k):
        """a box without the faces nobody sees: skip from  l r f b u d  (left right front back up down)"""
        P = dict(f=[(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], b=[(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], l=[(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], r=[(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], u=[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], d=[(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)])
        f = [q for q in P if q not in skip]; s.add('matte', col, np.concatenate([P[q] for q in f]), np.arange(4*len(f)), np.full(len(f), 4), **k)

    def bar(s, col, a, b, r=.015, n=3, **k): s.rod('matte', col, a, b, r, n=n, cap=False, smooth=False, **k)

    def tris(s): return sum(int((n-2).sum()) for n in s.N)

    def mesh(s):
        V, L, N = np.concatenate(s.V), np.concatenate(s.L).astype('i4'), np.concatenate(s.N).astype('i4'); C, T, G, S = np.concatenate(s.C)[:, :3], np.concatenate(s.T), np.concatenate(s.G), np.concatenate(s.S); start = np.r_[0, np.cumsum(N)[:-1]]
        faces = [L[a:a+n] for a, n in zip(start, N)]; ground = [((-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0))] if s.stand == 'floor' else [((-30, .012, -30), (30, .012, -30), (30, .012, 30), (-30, .012, 30))]
        vv = [tuple(p) for p in V]+[p for g in ground for p in g]; ff = [tuple(f) for f in faces]+[tuple(range(len(V)+4*i, len(V)+4*i+4)) for i in range(len(ground))]; tree = BVHTree.FromPolygons(vv, ff); near = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(f) for f in faces])
        rng = np.random.default_rng(5); k = 72; u = (np.arange(k)+rng.random(k))/k; t = np.arange(k)*2.399963; r = np.sqrt(u); D = np.c_[r*np.cos(t), r*np.sin(t), np.sqrt(1-u)]; col = np.zeros((len(L), 4), 'f4'); i = 0
        norm = lambda v: v/max(np.linalg.norm(v), 1e-9)
        for f, n in enumerate(N):
            p = V[faces[f]]; c = p.mean(0); m = norm(np.cross(p[1]-p[0], p[2]-p[0]) if n > 2 else (0, 0, 1)); a = norm(np.cross(m, (0, 0, 1) if abs(m[2]) < .9 else (1, 0, 0))); b = np.cross(m, a); R = np.c_[a, b, m]
            for q in range(n):
                if G[f]: sh = 1.
                else:
                    o = p[q]*.94+c*.06+m*.006; sh = 0.
                    for d in D@R.T: hit = tree.ray_cast(o, d, 2.2)[0]; z = d[2]; sky = 1.0+.55*z if z > 0 else .58+.5*min(0, z+.0)*.3; sh += sky if hit is None else .30
                    sh = sh/k/.80
                col[i] = (*np.clip(C[f]*min(sh, 1.18), 0, 1), T[f]); i += 1
        me = bpy.data.meshes.new(s.name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype('f4').ravel()); me.loops.add(len(L)); me.loops.foreach_set('vertex_index', L); me.polygons.add(len(N)); me.polygons.foreach_set('loop_start', start.astype('i4')); me.polygons.foreach_set('use_smooth', S)
        for n in ('PART',)+(('PART_GLOW',) if G.any() else ()): me.materials.append(surface(n))
        me.polygons.foreach_set('material_index', G.astype('i4')); me.update(calc_edges=True); a = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); a.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = a; me.color_attributes.render_color_index = 0
        if s.U:
            uv = me.uv_layers.new(name='UV'); q = np.full((len(L), 2), -1., 'f4')
            for f, c in s.U.items(): q[start[f]:start[f]+4] = c
            uv.data.foreach_set('uv', q.ravel())
        o = bpy.data.objects.new(s.name, me); return o


def surface(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; t.links.new(a.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .85; p.inputs['Metallic'].default_value = 0.; m.use_backface_culling = False
    if name == 'PART_GLOW': t.links.new(a.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.
    return m


# ---------------------------------------------------------------- awnings: 3.6 m wide, 1.2 m out, the wall edge at z = 0
def awning_frame(p, zf, drop=.0):
    for x in (-1.72, 0, 1.72): p.bar('#8f9494', (x, -.02, -.52), (x, -1.16, zf-.03), .014); p.bar('#8f9494', (x, -.02, -.03), (x, -1.18, zf-.02), .014)
    p.bar('#8f9494', (-1.78, -1.17, zf-.03), (1.78, -1.17, zf-.03), .016)


def AWNING_STRIPE():
    p = Part('AWNING_STRIPE'); n = 12; w = 3.6/n; zf = -.42; awning_frame(p, zf)
    for i in range(n):
        a, b = -1.8+w*i, -1.8+w*(i+1); on = i % 2 == 0; p.tint = 1. if on else 0.; col = '#d2cfc8' if on else '#f3f0e8'; m = (0, -.62, -.18)
        p.quad(col, (a, -1.2, zf), (b, -1.2, zf), (b, m[1], m[2]), (a, m[1], m[2])); p.quad(col, (a, m[1], m[2]), (b, m[1], m[2]), (b, 0, 0), (a, 0, 0))
        k = [(a, -1.2, zf), (a, -1.21, zf-.17), (a+w*.25, -1.21, zf-.215), (a+w*.5, -1.21, zf-.23), (a+w*.75, -1.21, zf-.215), (b, -1.21, zf-.17), (b, -1.2, zf)]; p.add('matte', col, k, np.arange(7), np.array([7]))
    p.tint = 1.; [p.add('matte', '#d2cfc8', [(x, -1.2, zf), (x, -.62, -.18), (x, 0, 0), (x, -.62, -.42), (x, -1.2, zf-.14)], np.arange(5), np.array([5])) for x in (-1.8, 1.8)]; return p


def AWNING_PLAIN():
    """painted corrugated iron on a steel frame, the commonest roof over a pavement"""
    p = Part('AWNING_PLAIN'); zf = -.30; n = 30; w = 3.6/n; awning_frame(p, zf-.03); p.tint = 1.; x = -1.8+w*np.arange(n+1); d = np.where(np.arange(n+1) % 2, .022, -.004)
    p.add('matte', '#dcdad3', np.r_[np.c_[x, np.full(n+1, -1.2), zf+d], np.c_[x, np.zeros(n+1), d]], np.c_[np.arange(n), np.arange(n)+1, np.arange(n)+n+2, np.arange(n)+n+1].ravel(), np.full(n, 4))
    p.slab('#c9c7c0', -1.8, 1.8, -1.215, -1.20, zf-.13, zf+.02, skip='lr'); p.tint = 0.; [p.bar('#8f9494', (-1.8, y, zf*-y/1.2-.025), (1.8, y, zf*-y/1.2-.025), .014) for y in (-.05, -.62)]; p.slab('#8f9494', -1.8, 1.8, -.03, 0, -.05, .035, skip='blr'); return p


def AWNING_ROLL():
    """a cloth that rolls out of a box on two folding arms, with a sun blind let down half way in front"""
    p = Part('AWNING_ROLL'); zf = -.36; p.slab('#dfdcd4', -1.8, 1.8, -.17, 0, -.04, .13, skip='b'); p.tint = 1.; n = 8; w = 3.56/n
    for i in range(n): a, b = -1.78+w*i, -1.78+w*(i+1); p.quad('#e6e3db', (a, -1.17, zf), (b, -1.17, zf), (b, -.62, zf*.46), (a, -.62, zf*.46)); p.quad('#e6e3db', (a, -.62, zf*.46), (b, -.62, zf*.46), (b, -.14, 0), (a, -.14, 0)); y = -1.19-.012*(i % 2); y1 = -1.19-.012*((i+1) % 2); p.quad('#d9d5cb', (a, y, zf-.66), (b, y1, zf-.66), (b, -1.19, zf-.04), (a, -1.19, zf-.04))
    p.tint = 0.; p.slab('#b9bcbb', -1.8, 1.8, -1.21, -1.15, zf-.045, zf+.02, skip='b'); p.rod('matte', '#c9c5ba', (-1.78, -1.2, zf-.70), (1.78, -1.2, zf-.70), .05, n=7, smooth=True)
    for s in (-1, 1): p.bar('#a9acab', (s*1.45, -.10, -.02), (s*.70, -.62, zf*.5-.06), .02, 4); p.bar('#a9acab', (s*.70, -.62, zf*.5-.06), (s*1.45, -1.15, zf-.02), .02, 4); p.bar('#8a7a62', (s*1.5, -1.2, zf-.72), (s*1.5, -1.2, zf-1.25), .005)
    return p


def CANOPY():
    """the thin concrete roof over the pavement that runs along a whole row; joins its neighbour at both ends"""
    p = Part('CANOPY'); n = 4; p.tint = 1.
    for i in range(n): a, b = -2+i, -1+i; p.quad('#cfcbc1', (a, -1.1, .12), (b, -1.1, .12), (b, 0, .12), (a, 0, .12)); p.quad('#dedbd2', (a, -1.1, .0), (b, -1.1, .0), (b, -1.1, .12), (a, -1.1, .12)); p.quad('#d6d2c8', (a, -.55, 0), (b, -.55, 0), (b, -1.1, 0), (a, -1.1, 0)); p.quad('#d6d2c8', (a, 0, 0), (b, 0, 0), (b, -.55, 0), (a, -.55, 0))
    for x in (-2, 2): p.quad('#d6d2c8', *(((x, 0, 0), (x, -1.1, 0), (x, -1.1, .12), (x, 0, .12)) if x < 0 else ((x, -1.1, 0), (x, 0, 0), (x, 0, .12), (x, -1.1, .12))))
    p.slab('#dedbd2', -2, 2, -1.125, -1.1, -.035, .02, skip='b'); p.tint = 0.
    for x in (-1.0, 1.0): p.slab('#e9e7e0', x-.32, x+.32, -.62, -.54, -.055, 0, skip='u')
    p.slab('#6f7472', 1.86, 1.92, -1.17, -1.10, -.16, .0, skip='bu'); p.slab('#8d8a80', -2, 2, -.07, 0, .12, .17, skip='bd'); return p


def CANOPY_TILES():
    p = Part('CANOPY_TILES'); rows, n = 6, 15; w = 4./n; y0, z0, y1, z1 = -1.1, .0, 0., .52
    for r in range(rows):
        a, b = r/rows, (r+1)/rows; ya, yb = y0+(y1-y0)*a, y0+(y1-y0)*b; za, zb = z0+(z1-z0)*a+.035, z0+(z1-z0)*b+.012
        for i in range(n):
            u, v = -2+w*i, -2+w*(i+1); p.quad(mix('#9a5238', '#6f3a2b', p.r.random()), (u, ya, za), (v, ya, za), (v, yb, zb), (u, yb, zb), vary=.10)
        p.quad('#5a3226', (-2, ya, za-.035), (2, ya, za-.035), (2, ya, za), (-2, ya, za))
    p.quad('#5a4030', (-2, 0, z1-.02), (2, 0, z1-.02), (2, y0, z0-.0), (-2, y0, z0-.0)); p.slab('#6b4529', -2, 2, y0+.02, y0+.05, -.10, .01, skip='blru')
    for x in (-1.9, 0, 1.9): p.bar('#5a3a26', (x, -.02, -.42), (x, -1.02, -.03), .035, 4)
    [p.quad('#7a4a34', *q) for q in (((-2, 0, 0), (-2, y0, 0), (-2, y0, .035), (-2, 0, z1)), ((2, y0, 0), (2, 0, 0), (2, 0, z1), (2, y0, .035)))]; return p


# ---------------------------------------------------------------- balconies: 4.0 x 0.95 m, the floor's upper side at z = 0
def deck(p, col, t=.14, d=.95, tint=1.): p.tint = tint; p.slab(col, -2, 2, -d, 0, -t, 0, skip='b'); p.tint = 0.


def BALCONY_STEEL():
    p = Part('BALCONY_STEEL'); deck(p, '#d9d6cd'); c = '#4a5458'; h = .95; e = .93
    p.slab(c, -1.99, 1.99, -e-.025, -e+.015, h-.045, h, skip='lr'); p.slab(c, -1.99, 1.99, -e-.012, -e+.008, .08, .10, skip='lrb'); [p.slab(c, x-.02, x+.02, -e, 0, h-.045, h, skip='fb') for x in (-1.96, 1.96)]
    [p.bar(c, (x, -e, .0), (x, -e, h-.03), .0125) for x in np.linspace(-1.96, 1.96, 23)]; [p.bar(c, (x, y, 0), (x, y, h-.03), .0125) for x in (-1.96, 1.96) for y in (-.70, -.47, -.24)]; return p


def BALCONY_CONCRETE():
    """slab, turned balusters (cut-out outlines, seen from both sides), broad handrail: on every second house of the old town"""
    p = Part('BALCONY_CONCRETE'); deck(p, '#d5d1c6', .16); p.tint = 1.; c = '#dedad0'; p.slab(c, -2, 2, -.95, -.83, 0, .16, skip='d'); p.slab(c, -2, 2, -.98, -.80, .78, .90); half = [(.050, .16), (.028, .22), (.066, .36), (.060, .44), (.028, .60), (.046, .70), (.046, .78)]
    for x in np.linspace(-1.70, 1.70, 13): q = [(x-w, -.89, z) for w, z in half[::-1]]+[(x+w, -.89, z) for w, z in half]; p.add('matte', c, q, np.arange(14), np.array([14]))
    for x in (-2, 1.86): p.slab(c, x, x+.14, -.95, -.81, .16, .78, skip='ud')
    for x in (-2, 1.88): p.slab(c, x, x+.12, -.81, 0, 0, .90, skip='bdf')
    p.tint = 0.; p.slab('#8f8a7e', 1.55, 1.60, -1.06, -.95, -.10, -.05, skip='b'); return p


def BALCONY_TEAK():
    p = Part('BALCONY_TEAK'); c, d = '#8a5c3a', '#5f3d27'; p.slab(c, -2, 2, -.95, 0, -.05, 0, skip='b'); p.slab(d, -2, 2, -.96, -.88, -.17, -.05, skip='u'); [p.slab(d, x-.04, x+.04, -.90, 0, -.15, -.05, skip='fub') for x in (-1.9, -.63, .63, 1.9)]
    for x in (-1.94, 0, 1.94): p.slab(d, x-.045, x+.045, -.93, -.84, 0, 1.0, skip='d')
    p.slab(c, -2, 2, -.94, -.83, .88, .94); p.slab(c, -2, 2, -.91, -.86, .16, .21, skip='lr'); [p.slab(c, x-.045, x+.045, -.895, -.875, .21, .88, skip='udlr') for x in np.linspace(-1.76, 1.76, 19) if abs(x) > .08]
    for x in (-1.94, 1.94): p.slab(c, x-.03, x+.03, -.84, 0, .88, .94, skip='fb'); p.slab(c, x-.02, x+.02, -.84, 0, .16, .21, skip='fb'); [p.slab(c, x-.01, x+.01, y-.045, y+.045, .21, .88, skip='udfb') for y in (-.62, -.38, -.14)]
    [p.bar(d, (x, 0, -.62), (x, -.80, -.12), .04, 4) for x in (-1.9, 1.9)]; return p


# ---------------------------------------------------------------- on the wall
def AC_UNIT():
    """origin: middle of the lower edge, at the wall"""
    p = Part('AC_UNIT'); c = '#e0dfd8'; x0, x1, y0, y1, h = -.40, .40, -.36, -.08, .55; fx, fz, r = -.11, .275, .225; n = 16
    k = [(x0, y0, 0), (x1, y0, 0), (x1, y0, h), (x0, y0, h)]; t = np.arange(n)*2*math.pi/n+math.pi/n; ring = [(fx+r*math.cos(a), y0, fz+r*math.sin(a)) for a in t]
    order = [int(np.argmin([math.hypot(q[0]-v[0], q[2]-v[2]) for v in ring])) for q in k]                              # front plate with a round hole
    for a in range(4):
        i, j = order[a], order[(a+1) % 4]; run = [i]; q = i
        while q != j: q = (q+1) % n; run.append(q)
        pts = [k[a], k[(a+1) % 4]]+[ring[v] for v in run[::-1]]; p.add('matte', c, pts, np.arange(len(pts)), np.array([len(pts)]))
    p.slab(c, x0, x1, y0, y1, 0, h, skip='f'); inner = [(x, y0+.05, z) for x, _, z in ring]; p.add('matte', '#303435', inner, np.arange(n), np.array([n]))
    for i in range(n): j = (i+1) % n; p.quad('#7d8180', ring[i], ring[j], inner[j], inner[i])
    for q in (.42, .72): m = [(fx+r*q*math.cos(a), y0+.004, fz+r*q*math.sin(a)) for a in t[::2]+.1]; o = [(fx+r*(q+.045)*math.cos(a), y0+.004, fz+r*(q+.045)*math.sin(a)) for a in t[::2]+.1]; [p.quad('#c9cac4', o[i], o[(i+1) % 8], m[(i+1) % 8], m[i]) for i in range(8)]
    for a in (.4, .4+math.pi/2, .4+math.pi, .4+1.5*math.pi): d, e = np.array((math.cos(a), math.sin(a))), np.array((-math.sin(a), math.cos(a)))*.007; p.quad('#c9cac4', *[(fx+v[0], y0+.002, fz+v[1]) for v in (d*.03-e, d*r-e, d*r+e, d*.03+e)])
    [p.quad('#a9aba6', (.18, y0-.002, z), (.36, y0-.002, z), (.36, y0-.002, z+.018), (.18, y0-.002, z+.018)) for z in (.16, .23, .30, .37)]
    for x in (-.30, .30): p.slab('#7c8182', x-.018, x+.018, -.38, 0, -.035, 0, skip='bu'); p.bar('#7c8182', (x, 0, -.28), (x, -.33, -.03), .014)
    p.bar('#d9d5ca', (.40, -.16, .10), (.47, -.16, .10), .02, 4); p.bar('#d9d5ca', (.47, -.16, .10), (.47, -.02, .06), .02, 4); p.bar('#d9d5ca', (.47, -.02, .06), (.47, -.02, -.70), .02, 4); return p


def SIGN_FLAT():
    """board 3.2 x 0.8 m, origin in its middle at the wall; two lamps on arms above"""
    p = Part('SIGN_FLAT'); p.tint = 1.; y = -.10; p.quad('#f2efe7', (-1.56, y, -.36), (1.56, y, -.36), (1.56, y, .36), (-1.56, y, .36), uv=True, vary=0); p.tint = 0.; f = '#5a4636'
    for a, b, q, r in ((-1.6, 1.6, .36, .40), (-1.6, 1.6, -.40, -.36), (-1.6, -1.56, -.36, .36), (1.56, 1.6, -.36, .36)): p.slab(f, a, b, y-.02, 0, q, r, skip='b')
    for x in (-.85, .85): p.bar('#2f3436', (x, 0, .46), (x, -.42, .60), .012); p.rod('matte', '#2f3436', (x, -.42, .62), (x, -.36, .50), .035, r2=.085, n=8, cap=False); p.shine = True; p.turn('matte', '#ffe6b8', [(.055, 0), (.0001, .0)], (x, -.375, .53), n=6, axis='z', smooth=False); p.shine = False
    return p


def SIGN_BLADE():
    """0.9 x 1.4 m, stands out from the wall, readable from both ways along the street; origin at the wall, middle of its height"""
    p = Part('SIGN_BLADE'); y0, y1, h, t = -1.05, -.15, .70, .045; p.tint = 1.; p.quad('#f2efe7', (-t, y1-.035, -h+.035), (-t, y0+.035, -h+.035), (-t, y0+.035, h-.035), (-t, y1-.035, h-.035), uv=True, vary=0); p.quad('#f2efe7', (t, y0+.035, -h+.035), (t, y1-.035, -h+.035), (t, y1-.035, h-.035), (t, y0+.035, h-.035), uv=True, vary=0); p.tint = 0.; f = '#4a4038'
    for a, b, q, r in ((y0, y1, h-.035, h), (y0, y1, -h, -h+.035), (y0, y0+.035, -h+.035, h-.035), (y1-.035, y1, -h+.035, h-.035)): p.slab(f, -t-.012, t+.012, a, b, q, r)
    for z in (h-.12, -h+.12): p.slab('#2f3436', -.016, .016, y1, 0, z-.016, z+.016, skip='bf')
    p.slab('#2f3436', -.05, .05, -.02, 0, -h, h, skip='b'); p.bar('#2f3436', (0, 0, h+.32), (0, y0+.2, h), .010); p.bar('#2f3436', (0, y0+.10, h), (0, y0+.10, h+.10), .012); return p


def LANTERN_LANNA():
    """paper lantern on a wrought hook; origin: the hook's plate on the wall, 2.0 m or more above the ground"""
    p = Part('LANTERN_LANNA'); c = '#3a2a20'; p.slab(c, -.03, .03, -.015, 0, -.16, .10, skip='b'); pts = [(0, 0, -.12), (0, -.22, -.04), (0, -.42, .02), (0, -.50, -.03), (0, -.46, -.08)]; [p.bar(c, a, b, .011) for a, b in zip(pts, pts[1:])]; p.bar(c, (0, 0, .08), (0, -.30, .01), .008); y = -.46; z = -.62; p.bar(c, (0, y, -.08), (0, y, z+.50), .006); prof = [(.085, .02), (.155, .15), (.155, .33), (.085, .46)]
    p.shine = True; p.turn('matte', '#ffdf9e', prof, (0, y, z), n=8, smooth=False, vary=0); p.shine = False; [p.turn('matte', '#a9762e', [(a, b), (a*1.02, b+.022)], (0, y, z), n=8, smooth=False) for a, b in ((.090, .0), (.160, .14), (.160, .318), (.090, .455))]
    for k in range(8): a = k*math.pi/4+math.pi/8; X, Y = math.cos(a)*.075, y+math.sin(a)*.075; w = np.array((-math.sin(a), math.cos(a)))*.022; l = .30+.06*(k % 2); p.shine = True; p.quad('#f0a868', (X-w[0], Y-w[1], z+.01), (X+w[0], Y+w[1], z+.01), (X+w[0]*.7, Y+w[1]*.7, z-l), (X-w[0]*.7, Y-w[1]*.7, z-l), vary=.08); p.shine = False
    return p


# ---------------------------------------------------------------- on the roof
def drum(p, col, prof, tone):
    """a turned shape whose facets are light and dark in turn: polished steel mirrors sky and roofs, a matt shader does not"""
    n = len(tone); a = np.arange(n+1)*2*math.pi/n
    for i, t in enumerate(tone):
        k = tuple(min(1, v*t) for v in lin(col)); P = [[(r*math.cos(b), r*math.sin(b), z) for r, z in prof] for b in a[i:i+2]]
        for j in range(len(prof)-1):
            q = [P[0][j], P[1][j], P[1][j+1], P[0][j+1]]; q = q[:3] if prof[j+1][0] < .001 else q; p.add('matte', k, q, np.arange(len(q)), np.array([len(q)]), vary=0)


def WATER_TANK_STEEL():
    p = Part('WATER_TANK_STEEL', 'floor'); c = '#c3c9ca'; prof = [(.46, .42), (.50, .46), (.50, .78), (.475, .81), (.50, .84), (.50, 1.16), (.475, 1.19), (.50, 1.22), (.50, 1.52), (.16, 1.70), (.16, 1.75), (.0001, 1.75)]; n = 9; drum(p, c, prof, (1.10, .92, .74, .90, 1.16, 1.0, .78, .88, 1.04))
    [p.slab('#7f8686', x-.03, x+.03, y-.03, y+.03, 0, .42, skip='ud') for x in (-.34, .34) for y in (-.34, .34)]; [p.slab('#7f8686', -.40, .40, y-.025, y+.025, .37, .42, skip='lr') for y in (-.34, .34)]; p.bar('#5f8fb0', (.52, 0, .50), (.52, 0, 0), .02); return p


def WATER_TANK_BLUE():
    p = Part('WATER_TANK_BLUE', 'floor'); c = '#2f6fa8'; prof = [(.50, .10), (.55, .14), (.56, .50), (.535, .53), (.56, .56), (.56, .92), (.50, 1.05), (.20, 1.14), (.20, 1.20), (.0001, 1.21)]; p.turn('matte', c, prof, (0, 0, 0), n=11, smooth=False, vary=0); p.slab('#a9a397', -.60, .60, -.60, .60, 0, .10, skip='d'); p.bar('#c9ced0', (.58, 0, .22), (.80, 0, .22), .02); p.bar('#c9ced0', (.80, 0, .22), (.80, 0, 0), .02); return p


def DISH():
    """the big mesh dish of Thai roofs"""
    p = Part('DISH', 'floor'); p.bar('#8a8f8f', (0, 0, 0), (0, 0, .95), .035, 5); [p.bar('#8a8f8f', (math.cos(a)*.42, math.sin(a)*.42, 0), (0, 0, .55), .016) for a in (0.5, 2.6, 4.7)]; R = .75; n = 14; tilt = Matrix.Translation((0, .04, 1.05)) @ Matrix.Rotation(math.radians(52), 4, 'X'); p.stack.append(p.stack[-1] @ tilt); p.tint = 1.
    rings = [(.0001, 0), (R*.38, .035), (R*.72, .125), (R, .24)]; [p.turn('matte', c, q, (0, 0, 0), n=n, smooth=False, vary=0) for c, q in (('#c9c9c4', rings[:2]), ('#bdbdb8', rings[1:3]), ('#d2d2cd', rings[2:]))]
    p.tint = 0.; [p.bar('#6f7474', (math.cos(a)*R*.98, math.sin(a)*R*.98, .24), (0, 0, .66), .010) for a in (.3, 2.4, 4.5)]; p.slab('#e4e2da', -.05, .05, -.05, .05, .60, .74); p.stack.pop(); return p


def ROOF_HUT():
    """the head of the stairs on a flat roof, 3 x 3 x 2.4 m, door towards the street"""
    p = Part('ROOF_HUT', 'floor'); p.tint = 1.; c = '#dedad0'
    for i in range(3):
        for j in range(2): a, b, q, r = -1.5+i, -.5+i, 1.12*j, 1.12*(j+1); p.quad(c, (a, -1.5, q), (b, -1.5, q), (b, -1.5, r), (a, -1.5, r)); p.quad(c, (1.5, -1.5+i, q), (1.5, -.5+i, q), (1.5, -.5+i, r), (1.5, -1.5+i, r)); p.quad(c, (-1.5, -.5+i, q), (-1.5, -1.5+i, q), (-1.5, -1.5+i, r), (-1.5, -.5+i, r)); p.quad(c, (b, 1.5, q), (a, 1.5, q), (a, 1.5, r), (b, 1.5, r))
    p.slab('#cfcbc0', -1.7, 1.7, -1.72, 1.7, 2.24, 2.40); p.tint = 0.; p.slab('#7a8a90', -.95, -.10, -1.525, -1.5, .06, 2.02, skip='b'); p.slab('#5f6d72', -1.02, -.03, -1.54, -1.5, 2.02, 2.09, skip='b'); p.quad('#4a5254', (-.88, -1.53, 1.55), (-.17, -1.53, 1.55), (-.17, -1.53, 1.85), (-.88, -1.53, 1.85)); [p.slab('#8f8d84', .35, 1.15, -1.53, -1.5, z, z+.09, skip='b') for z in (1.42, 1.56, 1.70, 1.84)]; p.quad('#33383a', (.33, -1.505, 1.40), (1.17, -1.505, 1.40), (1.17, -1.505, 1.95), (.33, -1.505, 1.95)); p.slab('#cfcbc0', -1.15, .1, -2.05, -1.5, 2.08, 2.14, skip='b')
    for k in range(5): p.slab('#8a8f8f', 1.55, 1.62, .55, 1.0, .35+.42*k, .39+.42*k, skip='lr')
    [p.slab('#8a8f8f', 1.55, 1.60, y-.02, y+.02, .1, 2.6, skip='ud') for y in (.55, 1.0)]; return p


# ---------------------------------------------------------------- on the pavement
def frond(p, base, a, l, rise, droop, w, col, n=3):
    """a bent palm leaf of n+1 pieces, two halves folded like a roof"""
    d = np.array((math.cos(a), math.sin(a), 0)); s = np.array((-math.sin(a), math.cos(a), 0)); P = []
    for k in range(n+1): t = k/n; c = np.array(base)+d*l*t*.72+np.array((0, 0, 1))*(rise*math.sin(t*1.9)-droop*t*t); c[1] = min(c[1], -.10) if c[1] > -.10 else c[1]; h = w*math.sin(math.pi*min(.98, .12+t*.86)); P.append((c-s*h+np.array((0, 0, -h*.45)), c, c+s*h+np.array((0, 0, -h*.45))))
    for k in range(n): (a0, b0, c0), (a1, b1, c1) = P[k], P[k+1]; p.quad(col, a0, b0, b1, a1, vary=.10); p.quad(mix(col, '#000000', .12), b0, c0, c1, b1, vary=.10)


def tub(p, x, y, r, h, col, n=8, rim=True):
    p.turn('matte', col, [(r*.72, 0), (r*.96, h*.86), (r*1.04, h*.88), (r*1.04, h), (r*.86, h*.96)] if rim else [(r*.72, 0), (r, h)], (x, y, 0), n=n, smooth=False, vary=0); t = np.arange(n)*2*math.pi/n; p.add('matte', '#4a3828', [(x+math.cos(a)*r*.9, y+math.sin(a)*r*.9, h*.94) for a in t], np.arange(n), np.array([n]))


def PLANT_BIG():
    p = Part('PLANT_BIG', 'floor'); y = -.34; tub(p, 0, y, .24, .42, '#9a5a3c')
    for i in range(11): a = i*2.4+.3; e = .5+.5*((i*7) % 5)/4; frond(p, (0, y, .40), a, .62+.32*e, .75+.55*(1-e), .22*e, .10, mix('#5c8f48', '#a3c465', ((i*5) % 7)/7))
    [p.bar('#6d7a45', (0, y, .38), (math.cos(q)*.06, y+math.sin(q)*.06, 1.0), .016) for q in (0, 2.1, 4.2)]; return p


def PLANT_ROW():
    """three pots of different size against the wall, 1.7 m in all"""
    p = Part('PLANT_ROW', 'floor')
    for k, (x, r, h, col, pot, n, l) in enumerate(((-.62, .17, .28, '#6f9f4c', '#a4613f', 5, .55), (0, .14, .24, '#9dbd55', '#5f7f84', 4, .42), (.56, .19, .32, '#5c8f48', '#8d4f33', 5, .62))):
        tub(p, x, -.24, r, h, pot, 7, False)
        for i in range(n): a = i*2.4+k; e = ((i*7) % 5)/4; frond(p, (x, -.24, h*.9), a, l*(.6+.4*e), l*(1.05-.45*e), l*.25*e, .075, mix(col, '#c6cc62' if k != 1 else '#d8623c', ((i*3) % 5)/7), 2)
    return p


def BENCH_TABLE():
    """the round terrazzo table with four curved benches that stands before so many houses; origin at the wall, the set stands 1 m in front"""
    p = Part('BENCH_TABLE', 'floor'); y = -1.0; c, d = '#b9b2a4', '#8f887b'; p.turn('matte', c, [(.44, .68), (.47, .70), (.47, .755), (.0001, .76)], (0, y, 0), n=14, smooth=False, vary=0); p.turn('matte', d, [(.24, 0), (.12, .12), (.12, .58), (.26, .69)], (0, y, 0), n=6, smooth=False, vary=0)
    for k in range(4):
        m = k*math.pi/2+math.pi/4; t = np.linspace(m-.42, m+.42, 3); r0, r1 = .66, .94; o = np.array((0, y))
        P = lambda r, a, z: (math.cos(a)*r, y+math.sin(a)*r, z)
        for a, b in zip(t, t[1:]): p.quad(c, P(r0, a, .44), P(r1, a, .44), P(r1, b, .44), P(r0, b, .44)); p.quad(c, P(r1, a, .37), P(r1, b, .37), P(r1, b, .44), P(r1, a, .44)); p.quad(c, P(r0, b, .37), P(r0, a, .37), P(r0, a, .44), P(r0, b, .44))
        p.quad(c, P(r1, t[0], .37), P(r1, t[0], .44), P(r0, t[0], .44), P(r0, t[0], .37)); p.quad(c, P(r0, t[2], .37), P(r0, t[2], .44), P(r1, t[2], .44), P(r1, t[2], .37))
        for a in (m-.28, m+.28):
            u, v = np.array((math.cos(a), math.sin(a))), np.array((-math.sin(a), math.cos(a))); k4 = [o+u*(.80+i*.09)+v*j*.05 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for q in range(4): e, f = k4[q], k4[(q+1) % 4]; p.quad(d, (*e, 0), (*f, 0), (*f, .37), (*e, .37))
    return p


ALL = [AWNING_STRIPE, AWNING_PLAIN, AWNING_ROLL, CANOPY, CANOPY_TILES, BALCONY_STEEL, BALCONY_CONCRETE, BALCONY_TEAK, AC_UNIT, SIGN_FLAT, SIGN_BLADE, LANTERN_LANNA, WATER_TANK_STEEL, WATER_TANK_BLUE, DISH, ROOF_HUT, PLANT_BIG, PLANT_ROW, BENCH_TABLE]


def make(coll):
    out = []
    for f in ALL: p = f(); o = p.mesh(); coll.objects.link(o); out.append((o, p.tris()))
    return out


def glb(objects, path):
    """write the meshes by hand: Blender's exporter drops the alpha of the vertex colours, and that alpha is the tint mask. Axes turn from z up to y up."""
    buf, views, acc, meshes, nodes = bytearray(), [], [], [], []; mats = [dict(name='PART', doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.85)), dict(name='PART_GLOW', doubleSided=True, emissiveFactor=[1, .72, .40], pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.85))]
    def put(a, kind, comp, target, **k):
        while len(buf) % 4: buf.append(0)
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); buf.extend(a.tobytes()); acc.append(dict(bufferView=len(views)-1, componentType=comp, count=len(a), type=kind, **k)); return len(acc)-1
    for o in objects:
        me = o.data; me.calc_loop_triangles(); n = len(me.loops); tri = np.empty(len(me.loop_triangles)*3, 'i4'); me.loop_triangles.foreach_get('loops', tri); mi = np.empty(len(me.loop_triangles), 'i4'); me.loop_triangles.foreach_get('material_index', mi); vi = np.empty(n, 'i4'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices)*3, 'f4'); me.vertices.foreach_get('co', co)
        nor = np.empty(n*3, 'f4'); me.corner_normals.foreach_get('vector', nor); col = np.empty(n*4, 'f4'); me.color_attributes['Col'].data.foreach_get('color', col); turn = lambda v: np.c_[v[:, 0], v[:, 2], -v[:, 1]]; row = np.c_[turn(co.reshape(-1, 3)[vi]).round(5), turn(nor.reshape(-1, 3)).round(4), col.reshape(-1, 4).round(4)]
        if me.uv_layers: uv = np.empty(n*2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); row = np.c_[row, uv[:, 0], np.where(uv[:, 1] < 0, uv[:, 1], 1-uv[:, 1])]                              # glTF counts v downwards
        prims = []
        for m in range(len(me.materials)):
            t = tri.reshape(-1, 3)[mi == m].ravel()
            if not len(t): continue
            q, inv = np.unique(row[t], axis=0, return_inverse=True); q = q.astype('f4'); at = dict(POSITION=put(q[:, :3], 'VEC3', 5126, 34962, min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist()), NORMAL=put(q[:, 3:6], 'VEC3', 5126, 34962), COLOR_0=put((np.clip(q[:, 6:10], 0, 1)*65535+.5).astype('<u2'), 'VEC4', 5123, 34962, normalized=True))
            if q.shape[1] > 10: at['TEXCOORD_0'] = put(q[:, 10:12].copy(), 'VEC2', 5126, 34962)
            prims.append(dict(attributes=at, indices=put(inv.ravel().astype('<u2'), 'SCALAR', 5123, 34963), material=0 if me.materials[m].name == 'PART' else 1))
        meshes.append(dict(name=o.name, primitives=prims)); nodes.append(dict(name=o.name, mesh=len(meshes)-1))
    while len(buf) % 4: buf.append(0)
    j = json.dumps(dict(asset=dict(version='2.0', generator='city/facades/parts.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))]), separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 12+8+len(j)+8+len(buf))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(buf), b'BIN\0')+bytes(buf))


def main(opt):
    t0 = time.time()
    for b in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for x in list(b): b.remove(x)
    coll = bpy.data.collections.new('Parts'); bpy.context.scene.collection.children.link(coll); made = make(coll)
    for o, n in made: o.select_set(True); print('%-18s %4d triangles  %s' % (o.name, n, 'TOO MANY' if n > 260 else ''), ' x %.2f..%.2f  y %.2f..%.2f  z %.2f..%.2f' % tuple(v for k in range(3) for v in (min(c[k] for c in o.bound_box), max(c[k] for c in o.bound_box))), flush=True)
    f = HERE/'parts.glb'; glb([o for o, _ in made], f)
    print('PARTS', len(made), 'meshes', round(f.stat().st_size/1000), 'kB', round(time.time()-t0, 1), 's', flush=True)
