"""Small geometry vocabulary. Batch static ornaments and keep instanced groups local."""

from math import atan2, cos, hypot, sin, tau

import kit
from mathutils import Vector


def offset(p, angle, x, y, z=0):
    c, s = cos(angle), sin(angle)
    return (p[0] + x * c - y * s, p[1] + x * s + y * c, p[2] + z)


def ring(n, phase=0):
    return [(cos(tau * i / n + phase), sin(tau * i / n + phase)) for i in range(n)]


class Mesh:
    def __init__(self, name):
        self.name = name
        self.v, self.f, self.ids, self.m = [], [], [], {}

    def add(self, points, faces, material):
        start = len(self.v)
        self.v.extend(points)
        key = self.m.setdefault(material, len(self.m))
        for face in faces:
            self.f.append(tuple(start + i for i in face))
            self.ids.append(key)

    def skin(self, sections, m, cap=True):
        n = len(sections[0])
        last = (len(sections) - 1) * n
        faces = [
            (i + j, i + (j + 1) % n, i + n + (j + 1) % n, i + j + n) for i in range(0, last, n) for j in range(n)
        ]
        if cap:
            faces += [range(n - 1, -1, -1), range(last, last + n)]
        self.add([p for row in sections for p in row], faces, m)

    def turn(self, p, profile, m, n=12, a=0, outline=None):
        points = outline or ring(n, a)
        x, y, z = p
        self.skin([[(x + r * u, y + r * v, z + h) for u, v in points] for r, h in profile], m)

    def block(self, p, size, m, a=0, bevel=0):
        w, d, h = (s * 0.5 for s in size)
        c, s = cos(a), sin(a)
        b = min(bevel, w * 0.8, d * 0.8, h * 0.8)
        layers = [(-h, 0), (h, 0)] if not b else [(-h, b), (-h + b, 0), (h - b, 0), (h, b)]

        def level(z, inset):
            x, y = w - inset, d - inset
            return [
                (p[0] + u * c - v * s, p[1] + u * s + v * c, p[2] + z)
                for u, v in ((-x, -y), (x, -y), (x, y), (-x, y))
            ]

        self.skin([level(*q) for q in layers], m)

    def beam(self, p, q, w, h, m):
        v = (Vector(q) - Vector(p)).normalized()
        side = Vector((-v.y, v.x, 0)).normalized() if abs(v.z) < 0.99999 else Vector((1, 0, 0))
        up = v.cross(side)
        self.skin(
            [
                [
                    tuple(Vector(t) + i * w * 0.5 * side + j * h * 0.5 * up)
                    for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
                ]
                for t in (p, q)
            ],
            m,
        )

    def tube(self, points, radii, m, n=6):
        path = list(map(Vector, points))
        normal = None
        sections = []
        for i, (p, r) in enumerate(zip(path, radii)):
            axis = (path[min(i + 1, len(path) - 1)] - path[max(0, i - 1)]).normalized()
            if normal is None:
                normal = Vector((0, 0, 1)) if abs(axis.z) < 0.96 else Vector((1, 0, 0))
            side = axis.cross(normal).normalized()
            normal = side.cross(axis).normalized()
            sections.append([tuple(p + r * (u * normal + v * side)) for u, v in ring(n)])
        self.skin(sections, m)

    def ball(self, p, scale, m, n=8, k=5, a=0):
        self.skin(
            [
                [offset(p, a, x * scale[0] * cos(t), y * scale[1] * cos(t), scale[2] * sin(t)) for x, y in ring(n)]
                for t in [-1.49 + 2.98 * i / k for i in range(k + 1)]
            ],
            m,
        )

    def emit(self, collection="Scene", smooth=False):
        return kit.obj(self.name, self.v, (self.f, self.ids), list(self.m), collection, smooth)


def wall(p, size, a=0):
    return kit.collide("WALL", size, p, (0, 0, a))


def slab(p, w, d, a=0):
    return kit.collide("FLOOR", (w, d, 0.24), (p[0], p[1], p[2] - 0.12), (0, 0, a))


def ramp(p, q, width):
    dx, dy, dz = (b - a for a, b in zip(p, q))
    t = atan2(dz, hypot(dx, dy))
    mid = [(a + b) * 0.5 for a, b in zip(p, q)]
    mid[2] -= 0.08 / cos(t)
    return kit.collide("RAMP", (hypot(dx, dy, dz) + 0.035, width, 0.16), mid, (0, -t, atan2(dy, dx)))
