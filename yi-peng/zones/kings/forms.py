"""Shapes for the square: one batch gathers thousands of small faces into one mesh, each face with its own colour.
A mesh costs one draw call for every material in it, so walls, frames, shutters and stones share a few materials and differ by colour."""
import math, random
from math import cos, pi, sin, tau
import bpy, numpy as np
from mathutils import Vector
import kit

_LIN = {}


def lin(c):
    if c not in _LIN: _LIN[c] = kit.lin(kit.PAL.get(c, c))
    return _LIN[c]


class Batch:
    def __init__(self, seed=1):
        self.v, self.f, self.i, self.m, self.c, self.s = [], [], [], [], [], []; self.rng = random.Random(seed)

    # ------------------------------------------------ faces
    def mesh(self, v, f, m, col, vary=.05, smooth=False, each=False):
        """v = points, f = faces, one colour for the whole piece (a little lighter or darker by chance), or one for each face"""
        if m not in self.m: self.m.append(m)
        n, k = len(self.v), self.m.index(m); self.v.extend(v); r, g, b = lin(col); t = 1+self.rng.uniform(-vary, vary)
        for face in f:
            if each: t = 1+self.rng.uniform(-vary, vary)
            self.f.append(tuple(n+a for a in face)); self.i.append(k); self.c.append((r*t, g*t, b*t)); self.s.append(smooth)

    def face(self, p, m, col, vary=.05): self.mesh(p, [range(len(p))], m, col, vary)

    def box(self, at, size, m, col, vary=.05, rot=0., skip='', taper=None):
        """at = middle of the box; skip = sides nobody sees, of b t w e s n; taper = size of the top in x, y"""
        x, y, z = at; a, b, h = (q/2 for q in size); c, s = cos(rot), sin(rot); ta, tb = (taper[0]/2, taper[1]/2) if taper else (a, b)
        P = [(x+u*c-w*s, y+u*s+w*c, z+k) for k, p, q in ((-h, a, b), (h, ta, tb)) for u, w in ((-p, -q), (p, -q), (p, q), (-p, q))]
        F = dict(b=(3, 2, 1, 0), t=(4, 5, 6, 7), s=(0, 1, 5, 4), e=(1, 2, 6, 5), n=(2, 3, 7, 6), w=(3, 0, 4, 7))
        self.mesh(P, [q for k, q in F.items() if k not in skip], m, col, vary)

    def span(self, x0, x1, y0, y1, z0, z1, m, col, vary=.05, skip=''):
        """the same box by its limits"""
        self.box(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), (abs(x1-x0), abs(y1-y0), abs(z1-z0)), m, col, vary, skip=skip)

    def rod(self, a, b, r, m, col, n=6, tip=None, caps=True, vary=.05, smooth=True):
        a, b = Vector(a), Vector(b); w = (b-a).normalized(); u = w.orthogonal().normalized(); v = w.cross(u); D = [u*cos(tau*i/n)+v*sin(tau*i/n) for i in range(n)]
        P = [tuple(o+d*s) for o, s in ((a, r), (b, r if tip is None else tip)) for d in D]
        self.mesh(P, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], m, col, vary, smooth)
        if caps: self.mesh(P, [tuple(reversed(range(n))), tuple(range(n, 2*n))], m, col, vary)

    def path(self, pts, r, m, col, n=5, vary=.03):
        """a bent wire or pipe through points, one skin"""
        P = [Vector(p) for p in pts]; V = []; u0 = None
        for i, p in enumerate(P):
            w = (P[min(i+1, len(P)-1)]-P[max(i-1, 0)]).normalized(); u = (u0-w*u0.dot(w)).normalized() if u0 else w.orthogonal().normalized(); u0 = u; v = w.cross(u); q = r[i] if isinstance(r, (list, tuple)) else r
            V += [tuple(p+(u*cos(tau*k/n)+v*sin(tau*k/n))*q) for k in range(n)]
        self.mesh(V, [(i*n+k, i*n+(k+1) % n, (i+1)*n+(k+1) % n, (i+1)*n+k) for i in range(len(P)-1) for k in range(n)], m, col, vary, True)

    def turn(self, prof, m, col, at=(0, 0, 0), n=12, square=False, rot=0., vary=.05, smooth=None, caps=True, each=False):
        """turn a profile [(radius, z)...] round Z; square=True: four sides, radius = half the width"""
        n = 4 if square else n; x, y, z = at; k = math.sqrt(2) if square else 1; o = pi/4 if square else 0; P = [(x+r*k*cos(tau*i/n+o+rot), y+r*k*sin(tau*i/n+o+rot), z+h) for r, h in prof for i in range(n)]
        self.mesh(P, [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(len(prof)-1) for i in range(n)], m, col, vary, (not square) if smooth is None else smooth, each)
        if caps: self.mesh(P, [tuple(reversed(range(n))), tuple(range((len(prof)-1)*n, len(prof)*n))], m, col, vary)

    def prism(self, poly, depth, m, col, frame, vary=.05, back=False, sides=True, side_col=None):
        """a flat outline [(a, b)...] (counter-clockwise) with thickness. frame = (origin, ua, ub, out): a along ua, b along ub, thickness along out"""
        o, ua, ub, w = (Vector(q) for q in frame); n = len(poly); lo = [tuple(o+ua*a+ub*b) for a, b in poly]; hi = [tuple(o+ua*a+ub*b+w*depth) for a, b in poly]
        self.mesh(hi, [range(n)], m, col, vary)
        if back: self.mesh(lo, [tuple(reversed(range(n)))], m, col, vary)
        if sides: self.mesh(lo+hi, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], m, side_col or col, vary)

    def add(self, other, at=(0, 0, 0), rot=0., scale=1.):
        """another batch, moved and turned, poured into this one"""
        c, s = cos(rot), sin(rot); n = len(self.v); self.v += [(at[0]+(x*c-y*s)*scale, at[1]+(x*s+y*c)*scale, at[2]+z*scale) for x, y, z in other.v]
        for m in other.m:
            if m not in self.m: self.m.append(m)
        R = [self.m.index(m) for m in other.m]; self.f += [tuple(n+a for a in f) for f in other.f]; self.i += [R[i] for i in other.i]; self.c += other.c; self.s += other.s

    # ------------------------------------------------ into Blender
    def emit(self, name, collection='Scene', shade=None):
        """shade = f(x, y, z) -> factor on the colour, for grime and wear"""
        if not self.f: return None
        o = kit.obj(name, self.v, (self.f, self.i), self.m, collection=collection); me = o.data; me.polygons.foreach_set('use_smooth', self.s); a = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        nl = np.array([len(f) for f in self.f]); c = np.repeat(np.array(self.c, 'f4'), nl, axis=0)
        if shade: V = np.array(self.v, 'f4')[np.array([q for f in self.f for q in f])]; c = c*np.asarray(shade(V[:, 0], V[:, 1], V[:, 2]), 'f4')[:, None]
        if len(me.loops) != len(c): raise ValueError(f'{name}: {len(me.loops)} corners, {len(c)} colours')
        a.data.foreach_set('color', np.c_[np.clip(c, 0, 1), np.ones(len(c), 'f4')].astype('f4').ravel()); me.color_attributes.active_color = a; me['painted'] = True; return o


def tris(b): return sum(len(f)-2 for f in b.f)
