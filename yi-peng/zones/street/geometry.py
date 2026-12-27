"""A little local carpentry. Share one indexed mesh per surface, with colour at corners."""
import math
from functools import lru_cache
from random import Random

import numpy as np
from mathutils import Vector

import kit

tau = math.tau
SURFACES = {
    'base': ('M_market', 'plaster', .72, 0, 0),
    'stone': ('M_masonry', 'stone', .77, 0, 0),
    'road': ('M_damp_asphalt', 'stone', .39, 0, 0),
    'wood': ('M_teak_street', 'wood', .63, 0, 0),
    'tile': ('M_scale_tiles', 'tile', .55, 0, 0),
    'metal': ('M_pewter', 'metal', .28, .66, 0),
    'gold': ('GOLD_gilt', 'metal', .25, .91, 0),
    'cloth': ('CLOTH_street', 'cloth', .78, 0, 0),
    'leaf': ('LEAF_street', 'leaf', .67, 0, 0),
    'glow': ('GLOW_rice_paper', 'none', .55, 0, 5.5),
    'window': ('GLOW_honey', 'none', .52, 0, 1.45),
    'water': ('WATER_rain', 'water', .05, 0, 0),
    'soil': ('M_soil_street', 'soil', .9, 0, 0),
}


@lru_cache(None)
def pigment(key):
    surface, _, color = key.rpartition(':')
    surface = 'base' if surface in ('','plaster') else surface
    return surface, kit.lin(kit.PAL.get(color, color))


def material(kind):
    name, detail, rough, metal, glow = SURFACES[kind]
    m = kit.mat(name, '#ffffff', rough=rough, metal=metal, glow=glow, detail=detail)
    if kind == 'water':
        for n in m.node_tree.nodes:
            if n.type == 'BUMP':
                n.inputs['Distance'].default_value = .008
    return m


class Batch:
    def __init__(self):
        self.groups = {}
        self.rng = Random(9041)

    def add(self, key, verts, faces, smooth=False):
        kind, rgb = pigment(key)
        vertices, polygons, colors, normals = self.groups.setdefault(kind, ([], [], [], []))
        base = len(vertices)
        vertices.extend(verts)
        factor = self.rng.uniform(.88, 1.06) if kind not in ('water','glow','window') else 1
        rgba = (*[min(1., c * factor) for c in rgb], 1.)
        for f in faces:
            normals.append(smooth)
            polygons.append(tuple(base+i for i in f))
            colors.extend([rgba]*len(f))

    def flush(self, name='Ratchadamnoen', collection='Scene'):
        objects = []
        for kind, (v, f, c, normals) in self.groups.items():
            o = kit.obj(name+'_'+kind, v, f, material(kind), collection)
            me = o.data
            me.polygons.foreach_set("use_smooth", np.array(normals, dtype=bool))
            col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
            col.data.foreach_set('color', np.asarray(c,'f4').ravel())
            me.color_attributes.active_color = col
            me['painted'] = True
            objects.append(o)
        self.groups.clear()
        return objects


CUBE = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]


@lru_cache(None)
def circle(n):
    return [(math.cos(i*tau/n), math.sin(i*tau/n)) for i in range(n)]


@lru_cache(None)
def strips(n, count, caps=True):
    faces = [(i+j*n,(i+1)%n+j*n,(i+1)%n+(j+1)*n,i+(j+1)*n)
             for j in range(count-1) for i in range(n)]
    if caps:
        faces += [tuple(reversed(range(n))), tuple(range((count-1)*n, count*n))]
    return faces


class Frame:
    def __init__(self, batch=None, origin=(0,0,0), angle=0):
        self.batch = batch or Batch()
        self.origin = origin
        self.a = angle
        self.c, self.s = math.cos(angle), math.sin(angle)

    def xyz(self, p):
        x,y,z = p
        a,b,h = self.origin
        return a+x*self.c-y*self.s, b+x*self.s+y*self.c, h+z

    def sub(self, x,y,z,angle=0):
        return Frame(self.batch, self.xyz((x,y,z)), self.a+angle)

    def mesh(self, color, verts, faces):
        self.batch.add(color, map(self.xyz,verts), faces)

    def poly(self, color, points):
        self.mesh(color, points, [tuple(range(len(points)))])

    def box(self, color, center, size, rot=0):
        f = self.sub(*center, rot)
        x,y,z = (s*.5 for s in size)
        f.mesh(color, [(u,v,w) for w in (-z,z) for u,v in ((-x,-y),(x,-y),(x,y),(-x,y))], CUBE)

    def rod(self, color, start, end, radius, n=6):
        a,b = Vector(start),Vector(end)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()*radius
        v = axis.cross(u)
        self.mesh(color, [p+u*c+v*s for p in (a,b) for c,s in circle(n)],strips(n,2))

    def turn(self, color, center, profile, n=10):
        x,y,z = center
        self.mesh(color, [(x+r*c,y+r*s,z+h) for r,h in profile for c,s in circle(n)], strips(n,len(profile)))

    def ball(self, color, center, radii, n=8, rings=4):
        x,y,z = center
        a,b,d = radii
        v = [(x,y,z-d)]
        for j in range(1,rings):
            r = math.sin(j*math.pi/rings)
            v.extend((x+a*r*c,y+b*r*s,z-d*math.cos(j*math.pi/rings)) for c,s in circle(n))
        v.append((x,y,z+d))
        last = len(v)-1
        faces = [tuple(k+1 for k in f) for f in strips(n,rings-1,False)]
        for i in range(n):
            faces += [(0,1+(i+1)%n,1+i),(last-n+i,last-n+(i+1)%n,last)]
        self.batch.add(color, map(self.xyz,v), faces, smooth=True)

    def solid(self, kind, center, size, tilt=0):
        kit.collide(kind,size,self.xyz(center),(tilt,0,self.a))
