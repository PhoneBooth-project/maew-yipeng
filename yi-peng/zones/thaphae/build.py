"""Tha Phae, Chiang Mai. Run via blender -b --factory-startup --python build.py
Arguments after -- : check <name>, walk, export, card <1|2|3>. Default builds the game.
"""

import itertools
import math
import random
import sys
from math import atan2, cos, pi, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "lib")]

import kit
import props

import moat
import shops

args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
mode = args[0] if args else "export"
site = kit.fresh("thaphae")
rng = random.Random(2244)
gx, gy = site["gates"][0]["at"]
turn = -0.066


def gate(x, y, z=0):
    return (gx + x * cos(turn) - y * sin(turn), gy + x * sin(turn) + y * cos(turn), z)


def material(name, colour, **kw):
    prefix = "" if name.startswith(("GLOW_", "CLOTH_", "LEAF_", "GOLD_", "WATER_")) else "M_"
    return kit.mat(prefix + name, colour, **kw)


brick = material("Ruek_brick", "#ac7953")
mortar = material("Ruek_wall", "#655e56")
teak = material("Ruek_teak", "#6b4432")
iron = material("Ruek_iron", "#352e2a", metal=0.55, rough=0.45)
brass = material("Ruek_brass", "#d89742", metal=0.62, rough=0.4, detail="metal")
gold = material("GLOW_foil", "#ffac39", glow=0.56)
silk = material("GLOW_khom", "#ff852a", glow=3.8, detail="cloth")
sash = material("CLOTH_saa", "#c7312e")
stone = material("Ruek_paving", "#aa9080", rough=0.24)
green = material("LEAF_ruek", "leaf")
moss = material("Ruek_grass", "moss")
clay = [
    "#aa7650",
    "#ae6944",
    "#aa7353",
    "#ba8157",
    "#c5946b",
    "#966649",
    "#986349",
    "#b27c50",
    "#845844",
    "#cb9c71",
]
col_cache = {}


def colour(m, c=None, factor=1.0):
    c = c or m["col"]
    if c not in col_cache:
        col_cache[c] = kit.lin(kit.PAL.get(c, c))
    return tuple(channel * factor for channel in col_cache[c])


class Batch:
    """Store contiguous face colours, so thousands of differently fired bricks share one material."""

    def __init__(self):
        self.v, self.f, self.i, self.m, self.c = [], [], [], [], []

    def mesh(self, v, f, m, c=None, tint=1):
        if m not in self.m:
            self.m.append(m)
        n = len(self.v)
        self.v.extend(v)
        idx = self.m.index(m)
        rgb = colour(m, c, tint)
        for face in f:
            self.f.append(tuple(n + a for a in face))
            self.i.append(idx)
            self.c.append(rgb)

    def face(self, v, m, c=None, tint=1):
        self.mesh(v, [range(len(v))], m, c, tint)

    def box(self, p, d, m, c=None, tint=1, a=0):
        x, y, z = p
        dx, dy, dz = (w / 2 for w in d)
        v = [
            (x + u * cos(a) - w * sin(a), y + u * sin(a) + w * cos(a), z + h)
            for h in (-dz, dz)
            for u, w in ((-dx, -dy), (dx, -dy), (dx, dy), (-dx, dy))
        ]
        self.mesh(
            v,
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            m,
            c,
            tint,
        )

    def rod(self, p, q, r, m, c=None, sides=6, top=None, caps=True):
        b, e = Vector(p), Vector(q)
        w = (e - b).normalized()
        u = w.orthogonal().normalized()
        v = w.cross(u)
        dirs = [u * cos(i * tau / sides) + v * sin(i * tau / sides) for i in range(sides)]
        vs = [tuple(o + d * s) for o, s in ((b, r), (e, top if top is not None else r)) for d in dirs]
        fs = [(i, (i + 1) % sides, (i + 1) % sides + sides, i + sides) for i in range(sides)]
        if caps:
            fs += [tuple(reversed(range(sides))), tuple(range(sides, 2 * sides))]
        self.mesh(vs, fs, m, c)

    def emit(self, name, loc=(0, 0, 0), a=0, collection="Scene"):
        if not self.f:
            return
        o = kit.obj(name, self.v, (self.f, self.i), self.m, collection=collection)
        o.location, o.rotation_euler.z = loc, a
        me = o.data
        attr = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
        self.c = np.repeat(np.array(self.c, dtype="f4"), [len(f) for f in self.f], axis=0)
        attr.data.foreach_set("color", np.column_stack((self.c, np.ones(len(self.c), "f4"))).ravel())
        me.color_attributes.active_color = attr
        me["painted"] = True
        return o


def lamp(name, p, reach, energy, hue="#ff9c47", size=0.8):
    kit.mark("LAMP_" + name, p, color=hue, reach=reach)
    data = bpy.data.lights.new(name, "POINT")
    data.energy, data.color, data.shadow_soft_size = energy, kit.lin(hue), size
    o = bpy.data.objects.new(name, data)
    kit.coll("Beauty").objects.link(o)
    o.location = p
    if name.startswith("Teak"):
        o.visible_glossy = False


def wall_tile(b, x, y, z, length, height, side=1, deep=False):
    """An exposed bed and header, with one chipped arris and a slightly out-of-plumb face."""
    f = x + side * rng.uniform(0.013, 0.032)
    cut = min(length * 0.2, rng.uniform(0.003, 0.031))
    chip = min(height * 0.46, cut * rng.uniform(0.6, 1.5))
    u, v = y + 0.005, y + length - 0.005
    h = z + height - rng.uniform(0.006, 0.012)
    # Salt efflorescence on dry courses, flood staining below the weep holes.
    old = sin(y * 3 + z * 6) + 0.5 * cos(8 * y - z * 2) + 0.4 * sin(z * 8 + y)
    wet = z < 0.32 + 0.11 * old + rng.uniform(-0.05, 0.05)
    c = rng.choice(("#5b533d", "#69563e", "#62543f", "#775940", "#635e47")) if wet else rng.choice(clay)
    if not wet and old > 1.13 and rng.random() < 0.51:
        c = rng.choice(("#c6b49a", "#ceb28d", "#cab299", "#a08876"))
    factor = rng.uniform(0.80, 1.08) * min(1.0, 0.64 + z * 0.68)
    if deep:
        pts = [(u, z), (v, z), (v, h - chip), (v - cut, h), (u, h)]
        vs = [(f, k, l) for k, l in pts] + [(x - 0.004 * side, k, l) for k, l in pts]
        fs = [(0, 1, 2, 3, 4), (1, 6, 7, 2), (2, 7, 8, 3), (3, 8, 9, 4), (4, 9, 5, 0)]
        b.mesh(vs, fs if side > 0 else [q[::-1] for q in fs], brick, c, factor)
    else:
        vs = [(f, u, z), (f, v, z), (f, v, h), (f, u, h)]
        b.face(vs[::side], brick, c, factor)


def battlement(b, x, y, z, width, depth, height, along=False):
    # Narrow, stepped shoulder and a short flat crown. The central slit goes right through.
    def block(u, w, bottom, h):
        pos = (x + u, y, z + bottom + h / 2) if along else (x, y + u, z + bottom + h / 2)
        b.box(pos, (w, depth, h) if along else (depth, w, h), brick, rng.choice(clay))

    block(0, width, 0, height * 0.35)
    for sign in (-1, 1):
        block(sign * (width / 4 + 0.036), width / 2 - 0.072, height * 0.35, height * 0.17)
    block(0, width, height * 0.52, height * 0.13)
    for j in range(7):
        block(0, width * (1 - (j + 1) * 0.102), height * (0.65 + j * 0.05), height * 0.05)


def masonry():
    b = Batch()
    for s in (-1, 1):
        y = s * 4.15
        b.box((0, y, 2.25), (4.75, 2.5, 4.5), mortar)
        for r in range(46):
            start = -1.25
            while start < 1.24:
                size = min(1.25 - start, 0.19 if start == -1.25 and r % 2 else rng.uniform(0.32, 0.41))
                if size > 0.02:
                    wall_tile(b, 2.375, y + start, r * 0.0978, size, 0.0978, 1, True)
                    wall_tile(b, -2.375, y + start, r * 0.0978, size, 0.0978, -1, False)
                start += size
        for sign in (-1, 1):
            x = sign * 2.34
            b.box((x, y - 0.45 * s, 2.37), (0.83, 1.38, 4.74), mortar)
            for row in range(46):
                for k in range(4 + row % 2):
                    lo = max(0, k - 0.5 * (row % 2)) * 0.345
                    hi = min(4, k + 1 - 0.5 * (row % 2)) * 0.345
                    wall_tile(
                        b, x + sign * 0.415, y - 0.45 * s - 0.69 + lo, 0.103 * row, hi - lo, 0.103, sign, True
                    )
            for z in (0.1, 0.68, 3.68, 4.47):
                for j in range(4):
                    w = (3 - j if z == 0.1 else j) * 0.066
                    b.box(
                        (x, y - 0.45 * s, z + j * 0.067), (0.89 + w, 1.45 + w, 0.068), brick, rng.choice(clay)
                    )
        for x in (-1.52, 0, 1.52):
            battlement(b, x, s * 3.67, 4.50, 1.37, 1.31, 1.82, True)
        for sign in (-1, 1):
            # A pointed, corbelled crown on each return as seen from the square.
            for row in range(19):
                width = 1.46 - max(0, row - 11) * 0.162
                n = max(1, round(width / 0.33))
                z = 4.67 + row * 0.094
                b.box((sign * 2.465, y - s * 0.45, z + 0.047), (0.82, width, 0.094), mortar)
                for k in range(n):
                    wall_tile(
                        b,
                        sign * 2.875,
                        y - s * 0.45 - width / 2 + k * width / n,
                        z,
                        width / n,
                        0.094,
                        sign,
                        True,
                    )
            for z in (3.94, 4.07, 4.23, 4.4):
                b.box((sign * 2.40, y - s * 0.45, z), (0.96, 1.43, 0.117), brick, rng.choice(clay))
        # Splayed foot of the pier.
        for z in (0.16, 0.26, 0.37, 0.51):
            b.box((0, s * 4.22, z), (5.24, 2.34, 0.08), brick, rng.choice(clay))
        kit.collide("WALL", (4.82, 2.48, 4.52), gate(0, y, 2.26), (0, 0, turn))
        kit.collide("FLOOR", (4.72, 2.45, 0.1), gate(0, y, 4.45), (0, 0, turn))
        # Teak leaves open against the deep jambs, pinned at the square side.
        yp = s * 2.79
        b.rod((1.5, yp, 0.03), (1.5, yp, 6.25), 0.205, teak, "#432e28", 12)
        for h in (0.26, 1.04, 3.6, 5.5):
            b.rod((1.5, yp, h), (1.5, yp, h + 0.098), 0.218, iron, None, 12)
        # Rotate the leaf about the heel pin. Keep the hinge and its iron hoops fixed.
        edge = len(b.v)
        for k in range(14):
            b.box(
                (1.23 - 0.207 * k, yp, 2.11),
                (0.201, 0.23, 3.94),
                teak,
                rng.choice(("#74503c", "#513425", "#845b40", "#603f2a")),
            )
        for x in (-1.58, 1.31):
            b.box((x, yp, 2.15), (0.23, 0.35, 4.23), teak, "teak_dark")
        for z in (0.45, 2.11, 3.87):
            b.box((-0.12, yp - s * 0.15, z), (3.02, 0.15, 0.21), teak, "#422c21")
            b.box((-0.12, yp - s * 0.235, z), (3.0, 0.036, 0.104), iron)
            for n in range(9):
                x = 1.21 - n * 0.343
                b.rod((x, yp - s * 0.25, z), (x, yp - s * 0.29, z), 0.038, brass, None, 7, 0.025)
        swing = s * 0.32

        def open_leaf(x, y, z, swing=swing, yp=yp):
            return (
                1.5 + (x - 1.5) * cos(swing) - (y - yp) * sin(swing),
                yp + (x - 1.5) * sin(swing) + (y - yp) * cos(swing),
                z,
            )

        b.v[edge:] = [open_leaf(*pt) for pt in b.v[edge:]]
        kit.collide("WALL", (3.24, 0.50, 4.23), gate(*open_leaf(-0.09, yp, 2.11)), (0, 0, turn + swing))
    b.emit("The two teak gates and their brick piers", gate(0, 0), turn)
    for v in range(3):
        b = Batch()
        # Hollow the drain into the front wythe. The stepped lintel catches light.
        b.box((-0.15, 0, 1.65), (2.40, 2.04, 3.30), mortar)
        b.box((1.15, 0, 0.40), (0.20, 2.04, 0.80), mortar)
        b.box((1.15, 0, 2.25), (0.20, 2.04, 2.10), mortar)
        for level, depth, gap in [(0.95, 0.30, 0.113), (1.15, 0.10, 0.067)]:
            for sign in (-1, 1):
                b.box((1.15, sign * (1.02 + gap) / 2, level), (0.20, 1.02 - gap, depth), mortar)
            b.box((1.054, 0, level), (0.007, gap * 2, depth), mortar, "#352d24")
        for s, x in ((1, 1.25), (-1, -1.35)):
            for row in range(33):
                n = 6 if row % 3 else 7
                size = 2.04 / n
                offset = 0.5 * size if row % 2 else 0
                for i in range(n + (1 if offset else 0)):
                    start = max(-1.02, -1.02 + i * size - offset)
                    end = min(1.02, -1.02 + (i + 1) * size - offset)
                    if s == 1 and 8 <= row <= 11:
                        gap = 0.113 if row < 11 else 0.067
                        spans = [(start, min(end, -gap)), (max(start, gap), end)]
                    else:
                        spans = [(start, end)]
                    for left, right in spans:
                        if right - left > 0.022:
                            wall_tile(b, x, left, row * 0.1, right - left, 0.1, s, s == 1 and row < 15)
        for j in range(4):
            b.box((0.08, 0, 3.32 + j * 0.073), (2.93 + j * 0.053, 2.04, 0.073), brick, rng.choice(clay))
        b.box((1.12, 0, 3.69), (0.92, 2.04, 0.2), brick)
        battlement(b, 1.12, 0, 3.79, 1.78, 0.92, 1.59)
        # A walkable brick pavement has worn down to sandy joints.
        for row in range(8):
            for k in range(4):
                x, y = -1.46 + k * 0.52, -1.02 + row * 0.255
                b.face(
                    [
                        (x, y, 3.583),
                        (x + 0.509, y, 3.583),
                        (x + 0.509, y + 0.243, 3.583),
                        (x, y + 0.243, 3.583),
                    ],
                    brick,
                    clay[(k * 7 + row + v) % len(clay)],
                    0.82,
                )
        # Individual sun-bleached courses on the crest around the cross-shaped vent.
        for j in range(16):
            w = 1.77 - max(0, j - 9) * 0.186
            for k in range(5):
                u = (k / 5 - 0.5) * w
                if j in (6, 7, 8) and k == 2:
                    continue
                wall_tile(b, 1.58, u, 3.79 + j * 0.098, w / 5, 0.098, 1, False)
                wall_tile(b, 0.66, u, 3.79 + j * 0.098, w / 5, 0.098, -1, False)
        for j in range(90):
            y = rng.uniform(-1.01, 1.01)
            z = rng.uniform(0.055, 0.31)
            d = rng.uniform(0.008, 0.057)
            if j < 55:
                x = 1.295
                b.face(
                    [
                        (x, y - d, z),
                        (x, y - 0.4 * d, z - d * 0.69),
                        (x, y + d, z - d * 0.18),
                        (x, y + 0.3 * d, z + d * 0.53),
                    ],
                    moss,
                    rng.choice(("#70733c", "#656037", "#394321", "#546133")),
                )
            else:
                z = 3.79 if abs(y) > 0.893 else 3.575
                x = rng.uniform(0.72, 1.24) if z == 3.79 else rng.uniform(0.55, 0.65)
                b.face(
                    [(x, y, z - 0.04), (x + 0.03, y - 0.02, z - 0.04), (x + d, y + 0.07, z + 3 * d)],
                    green,
                    rng.choice(("#84903d", "#53642c", "#908038")),
                )
        module = b.emit(f"Wall bond {v}")
        first = True
        for s in (-1, 1):
            for j in range(v, 25, 3):
                p = gate(0, s * (5.4 + (j + 0.5) * 2.04))
                if first:
                    module.location, module.rotation_euler.z = p, turn
                    first = False
                else:
                    kit.copy(module, p, turn)
    for s in (-1, 1):
        p = s * 30.9
        kit.collide("WALL", (2.6, 51, 3.45), gate(-0.05, p, 1.725), (0, 0, turn))
        kit.collide("WALL", (0.88, 51, 1.5), gate(1.12, p, 4.35), (0, 0, turn))
        kit.collide("FLOOR", (2.98, 51, 0.12), gate(0.08, p, 3.515), (0, 0, turn))
    b = Batch()
    b.box((1.34, 7.3, 2.25), (0.096, 2.46, 1.11), iron, "#473831")
    b.box((1.4, 7.3, 2.25), (0.035, 2.37, 1.02), brass, "#846447")
    for offset in (-1.10, 1.10):
        for z in (1.83, 2.67):
            b.rod((1.409, 7.3 + offset, z), (1.457, 7.3 + offset, z), 0.033, iron, None, 8, 0.022)
    for z in (1.8, 2.7):
        b.box((1.421, 7.3, z), (0.012, 2.31, 0.019), iron)
    b.emit("Inscribed plate", gate(0, 0), turn)
    kit.sign("ประตูท่าแพ", 0.39, iron, gate(1.432, 7.3, 2.13), rot=(pi / 2, 0, pi / 2 + turn))


def lantern_model(name, hue, rich=False):
    b = Batch()
    n = 8
    profile = [
        (0.135, 0.00),
        (0.135, -0.072),
        (0.318, -0.245),
        (0.318, -0.54),
        (0.145, -0.74),
        (0.145, -0.80),
    ]

    def pos(i, r, h):
        return (r * cos(tau * i / n), r * sin(tau * i / n), h)

    for i in range(n):
        for k, ((r, z), (R, Z)) in enumerate(itertools.pairwise(profile)):
            p, q = pos(i, r, z), pos(i + 1, r, z)
            t, u = pos(i, R, Z), pos(i + 1, R, Z)
            b.face(
                [p, t, u, q],
                gold if k in (0, 4) else silk,
                hue,
                (0.45, 0.77, 1, 0.67, 0.4)[k] * (1 if i % 2 else 0.83),
            )
            if k in (1, 2, 3):
                w = 0.047 if rich else 0.036
                b.face([p, t, pos(i + w, R * 1.005, Z), pos(i + w, r * 1.005, z)], brass)
            if rich and k in (1, 2):
                b.rod(t, u, 0.009, gold, None, 4)
        # Scissored paper tails in pairs with a central spear.
        l = 1.26 if i % 2 else 1.36
        b.face(
            [
                pos(i - 0.34, 0.145, -0.795),
                pos(i - 0.22, 0.18, -l + 0.09),
                pos(i, 0.205, -l),
                pos(i + 0.24, 0.18, -l + 0.09),
                pos(i + 0.34, 0.145, -0.795),
            ],
            sash,
            hue,
        )
        if rich:
            b.face(
                [pos(i - 0.18, 0.177, -l + 0.17), pos(i, 0.19, -l + 0.06), pos(i + 0.18, 0.177, -l + 0.17)],
                gold,
            )
            # Gold paper on each flat face. Eight-petal rosette with a cut diamond border.
            a = (i + 0.5) * tau / n

            def panel(u, v, d=0.296, a=a):
                return (d * cos(a) - u * sin(a), d * sin(a) + u * cos(a), v - 0.3925)

            for s in (-1, 1):
                for j in range(7):
                    x = (j - 3) * 0.033
                    b.face(
                        [panel(x - 0.016, s * 0.142), panel(x + 0.016, s * 0.142), panel(x, s * 0.109)],
                        brass,
                        "#913418",
                    )
                for t in (-1, 1):
                    b.face(
                        [
                            panel(0.118 * s, t * 0.128),
                            panel(0.055 * s, t * 0.104),
                            panel(0.107 * s, t * 0.048),
                        ],
                        gold,
                    )
            for k in range(8):
                q = k * tau / 8
                points = [
                    panel(r * cos(q + t), r * sin(q + t))
                    for r, t in ((0.021, 0), (0.057, -0.30), (0.09 if k % 2 else 0.103, 0), (0.057, 0.30))
                ]
                b.face(points, brass, "#93321d")
                b.face(
                    [
                        panel(r * cos(q + t), r * sin(q + t), 0.297)
                        for r, t in ((0.029, 0), (0.057, -0.166), (0.078, 0), (0.057, 0.166))
                    ],
                    gold,
                    "#ffd583",
                )
            b.face([panel(0.018 * cos(j * tau / 8), 0.018 * sin(j * tau / 8)) for j in range(8)], gold)
            for z in (-0.23, -0.56):
                b.rod(pos(i, 0.309, z), pos(i + 1, 0.309, z), 0.005, brass, None, 5)
            for k in range(5):
                z = -0.87 - k * 0.068
                r = 0.15 + k * 0.009
                b.face(
                    [
                        pos(i - 0.15, r, z),
                        pos(i, r + 0.004, z - 0.034),
                        pos(i + 0.15, r, z),
                        pos(i, r - 0.002, z + 0.034),
                    ],
                    gold,
                )
            for t in (-1, 1):
                b.rod(
                    pos(i + t * 0.28, 0.145, -0.80),
                    pos(i + t * 0.23, 0.182, -l + 0.09),
                    0.0027,
                    brass,
                    None,
                    4,
                )
    # The folded sleeve closes over both bamboo hoops.
    for z, r in ((0, 0.135), (-0.80, 0.145)):
        b.face([pos(k, r, z) for k in range(n)], gold, "#af5821")
    return b.emit(name)


lanterns = {}


def hang(p, scale=1, style=0, rich=False, angle=0):
    key = style, rich
    hues = ["#ff6310", "#ffae25", "#ea2864", "#ffe695", "#ed220c"]
    if key not in lanterns:
        o = lanterns[key] = lantern_model(f"Khom paet liam {style}", hues[style], rich)
        o.location, o.rotation_euler.z, o.scale = p, angle, (scale,) * 3
    else:
        kit.copy(lanterns[key], p, angle, scale)


def pendulum(b, p, drop, size, style, fine=False):
    x, y, z = p
    anchor = (x, y, z - drop)
    b.rod(p, anchor, 0.013 if size > 1 else 0.008, teak, None, 4, caps=False)
    hang(anchor, size, style, fine, rng.random() * pi)


def festival():
    b = Batch()
    last = None
    # Three sweeps of split bamboo joined at the crown. The two biggest
    # lanterns hang from their own transverse struts. The centre stays open.
    for s in (-1, 1):
        x, y = -3, 0.5 + s * 7.6
        b.box((x, y, 0.28), (1.1, 1.1, 0.52), brick)
        for size, h in ((1.18, 0.13), (0.88, 0.57), (0.72, 0.65)):
            b.box((x, y, h), (size, size, 0.10), stone, "#ac8056")
        b.rod((x, y, 0.35), (x, y, 9.64), 0.19, teak, None, 10, 0.125)
        for h in (0.5, 0.79, 5.6, 7.98, 8.24, 9.4):
            b.rod((x, y, h), (x, y, h + 0.12), 0.204, brass, None, 10)
        end = y + (1.50 if s < 0 else 1.97)
        support = 9.15 if s < 0 else 11.62
        b.rod((x, y, 9.15), (x, y, support + 0.40), 0.114, teak)
        b.rod((x, y, support), (x, end + 0.15, support), 0.096, teak)
        b.rod((x, y, support + 0.40), (x, end, support), 0.055, brass)
        pendulum(b, (x, end, support), 0.32, 5.35 if s < 0 else 4.50, 0 if s < 0 else 1, True)
        lamp("Gate" + str(s), (-6.5, y - s * 1.34, 2.8), 9, 375, "#ffb760", 1.5)
        kit.collide("WALL", (1, 1, 9.6), (x, y, 4.8))
        for x2, h in [(-7.4, 8.36), (2.8, 7.1), (8.4, 6.9)]:
            b.rod((x2, y, 0.02), (x2, y, h), 0.085, teak, None, 8, 0.053)
            b.rod((x2, y, h - 0.2), (x2, y, h + 0.26), 0.115, brass, None, 8, 0.013)
            kit.collide("WALL", (0.24, 0.24, h), (x2, y, h / 2))
        for x0, x1, h0, h1 in [(-7.4, -3, 8.36, 8.3), (-3, 2.8, 8.3, 7.1), (2.8, 8.4, 7.1, 6.9)]:
            for j in range(8):
                u = j / 7
                p = (x0 + (x1 - x0) * u, y, h0 + (h1 - h0) * u - 3.7 * u * (1 - u))
                if j:
                    b.rod(last, p, 0.027, teak, None, 4, caps=False)
                    pendulum(b, p, rng.uniform(0.14, 1.7), rng.uniform(0.77, 1.47), rng.choice([0, 1, 1, 2, 4]))
                last = p
    for k, (x, h, camber) in enumerate(
        [(-7.4, 8.36, -0.31), (-3, 8.14, 1.76), (-3, 9.4, 1.13), (2.8, 7.1, 0.4), (8.4, 6.9, -0.27)]
    ):
        for j in range(25):
            u = j / 12 - 1
            p = (x, 0.5 + 7.6 * u, h + camber * (1 - u * u))
            if j:
                b.rod(last, p, 0.094 if k in (1, 2) else 0.023, teak, None, 6, caps=False)
            if k == 1:
                b.rod(p, (p[0], p[1], 9.4 + 1.13 * (1 - u * u)), 0.035, brass, None, 4)
            if j not in (0, 24) and (k != 1 or abs(u) < 0.6):
                size = rng.uniform(0.65, 1.14) + (0.31 if (j + 2 * k) % 6 == 0 else 0)
                drop = rng.uniform(0.1, 0.74) + 0.47 * abs(u)
                if k in (0, 3, 4) or k == 1:
                    pendulum(b, p, drop, size, (0, 1, 4, 3, 0, 2, 1)[(j + k) % 7])
                elif j % 2:
                    pendulum(b, p, 0.13, 0.58, 1)
            last = p
    # Lantern street beyond the gate, in perspective along Ratchadamnoen.
    for j in range(10):
        x = -18 - 5.8 * j
        y = 0.5 - 0.07 * (x + 13)
        for s in (-1, 1):
            b.rod((x, y + s * 3.85, 0), (x, y + s * 3.85, 5.45), 0.078, teak, None, 6, 0.047)
        for k in range(-5, 6):
            z = 4.58 + 0.77 * (k / 5) ** 2
            p = (x, y + k * 0.77, z)
            if k > -5:
                b.rod(last, p, 0.021, teak, None, 4, caps=False)
            last = p
            pendulum(b, p, rng.uniform(0.08, 0.72), rng.uniform(0.72, 1.25), rng.choice([0, 0, 1, 3, 4]))
    # The walk north turns the corner under a second canopy.
    for j in range(27):
        y = 10.5 + j * 1.39
        for s in (-1, 1):
            x = 1.5 + s * 3.7
            b.rod((x, y, 0.02), (x, y, 4.2), 0.114, teak, None, 7, 0.083)
            b.rod((x, y, 0.02), (x, y, 0.58), 0.22, brass, None, 8, 0.14)
            if j:
                b.rod((x, y - 1.39, 3.77), (x, y, 3.77), 0.046, brass, None, 5)
                pendulum(b, (x, y - 0.72, 3.77), rng.uniform(0.2, 0.81), rng.uniform(0.65, 1.22), j % 5)
        for i in range(15):
            a = pi * i / 14
            p = (1.5 + 3.7 * cos(a), y, 4.2 + 3.6 * sin(a))
            if i:
                b.rod(last, p, 0.081, teak, None, 6, caps=False)
            if i in (3, 7, 11) and j:
                b.rod(p, (p[0], y - 1.39, p[2]), 0.035, brass, None, 5)
            last = p
            pendulum(
                b,
                p,
                rng.uniform(0.11, 1.20) + 0.61 * sin(a) ** 2,
                rng.uniform(0.78, 1.4),
                (0, 1, 2, 1, 4, 3)[(i + j // 2) % 6],
            )
    b.emit("Bamboo arcade and silk cords")
    lamp("Walk", (1.5, 14, 3.8), 9, 420)
    lamp("Distant", (-21, 1, 3.2), 10, 530)
    lamp("TeakN", gate(3.85, 3.77, 0.39), 6, 122, "#ffb76a", 0.83)
    lamp("TeakS", gate(3.85, -3.77, 0.39), 6, 122, "#ffb76a", 0.83)


def plaza():
    b = Batch()
    wet = material("Plaza_rain_stone", "#9d8a79", rough=0.157, metal=0.12)
    for m in (stone, wet):
        for node in m.node_tree.nodes:
            if node.type == "BUMP":
                node.inputs["Distance"].default_value = 0.002 if m == wet else 0.009
    # Dark setts with alternating aprons of russet soldier courses.
    for row in range(126):
        y = -58 + row * 0.96
        for col in range(32):
            x = -21 + col * 1.2
            if (y > 22 and x > 14.8) or (y < -51 and x > 6):
                continue
            apron = row % 8 == 1 or col % 8 == 1
            c = rng.choice(["#857871", "#897c78", "#8e827a", "#98877c", "#8e7a72"]) if not apron else "#925b44"
            m = (
                wet
                if sin(y * 0.51 + x * 0.47) + sin(x * 1.2 - y * 0.63) + rng.uniform(-0.37, 0.37) > -0.63
                else stone
            )
            gap = rng.uniform(0.009, 0.021)
            n = 4 if apron else 1
            for k in range(n):
                a = x + k * 1.2 / n
                w = 1.2 / n - gap
                b.face(
                    [(a, y, 0.025), (a + w, y, 0.025), (a + w, y + 0.946, 0.025), (a, y + 0.946, 0.025)],
                    m,
                    c,
                    rng.uniform(0.84, 1.1),
                )
    b.emit("Plaza paving")


def walk_wall():
    """Stairs on the inside face, with a full-depth landing at the top."""
    b = Batch()
    h, run, steps = 3.59, 7.04, 22
    for side in (-1, 1):
        for i in range(steps):
            z = h * (i + 1) / steps
            y = side * (16.5 - (i + 0.5) * run / steps)
            b.box((-2.25, y, z / 2), (1.82, run / steps, z), brick, rng.choice(clay))
            b.box((-2.25, y, z - 0.03), (1.89, run / steps + 0.014, 0.06), stone, "#a07d63")
        b.box((-2.25, side * 8.39, h / 2), (1.84, 2.14, h), brick, "brick_old")
        slope = -side * atan2(h, run)
        kit.collide(
            "RAMP",
            (1.87, math.hypot(h, run), 0.10),
            gate(-2.25, side * (16.5 - run / 2), h / 2 + 0.02),
            (slope, 0, turn),
        )
        kit.collide("FLOOR", (1.9, 2.15, 0.10), gate(-2.25, side * 8.39, h - 0.05), (0, 0, turn))
        kit.collide("WALL", (1.8, 2.1, h - 0.05), gate(-2.25, side * 8.39, h / 2 - 0.025), (0, 0, turn))
    b.emit("Inside stair and lookout", gate(0, 0), turn)


def furniture():
    b = Batch()
    # Octagonal stone risers and a circular seat around each tree.
    for j in range(20):
        a, t = tau * j / 20, tau * (j + 1) / 20
        for r, R, z, Z, m, c in (
            (1.59, 1.59, 0, 0.33, brick, "brick_old"),
            (1.64, 1.64, 0.33, 0.43, stone, "#d8b48f"),
            (1.64, 1.20, 0.43, 0.43, stone, "#ba9576"),
            (1.20, 1.20, 0.43, 0.27, stone, "soil"),
            (1.20, 0, 0.27, 0.27, moss, "soil"),
        ):
            vs = [
                (r * cos(a), r * sin(a), z),
                (r * cos(t), r * sin(t), z),
                (R * cos(t), R * sin(t), Z),
                (R * cos(a), R * sin(a), Z),
            ]
            b.face(vs[:3] if not R else vs, m, c, rng.uniform(0.87, 1.06))
    bed = b.emit("Seat around a tree")
    b = Batch()
    for s in (-1, 1):
        b.box((0, s * 0.84, 0.23), (0.46, 0.17, 0.44), iron)
        b.rod((0.24, s * 0.84, 0.30), (0.34, s * 0.84, 1.02), 0.047, iron)
    for i in range(5):
        b.box((-0.244 + i * 0.122, 0, 0.48), (0.105, 2.35, 0.079), teak, "#98532b", 1 - 0.035 * i)
    for i in range(3):
        b.box((0.219 + i * 0.023, 0, 0.663 + i * 0.144), (0.075, 2.35, 0.119), teak, "#854322", 1 + 0.04 * i)
    bench = b.emit("Teak bench")
    trees = ("rain_tree", "frangipani")
    for i, (x, y) in enumerate([(x, y) for x, y in site["trees"] if -74 < x < 74 and -129 < y < 129]):
        # Smaller spreading trees nearest the boundary and parapets.
        k = int(abs(y) > 117 or i % 3 == 1)
        scale = rng.uniform(0.71, 0.96)
        props.place(trees[k], (x, y, 0.22), rng.uniform(0, tau), scale)
        kit.copy(bed, (x, y, 0))
        kit.collide("WALL", (0.84, 0.84, 3.8), (x, y, 1.9))
        if i % 3 == 0 and abs(y) < 74:
            kit.copy(bench, (x + 1.94, y, 0.015))
            kit.collide("WALL", (0.61, 2.32, 0.85), (x + 1.94, y, 0.44))
    for s in (-1, 1):
        kit.copy(bench, (4.4, s * 8.15, 0.025), s * pi / 2)
    for o in [bed, bench]:
        bpy.data.objects.remove(o, do_unlink=True)


def market():
    # Temporary stalls face the gate. Eight baskets of marigolds surround each parasol.
    stalls = [(5.4, -8.9, 0.18), (-1.83, 6.52, -0.17), (8.8, 18, -0.3), (-6.0, -14, 0.21), (-6.0, 55, 0.22)]
    for x, y, a in stalls:
        props.place("umbrella", (x, y, 0.03), a, 1.16)
        kit.collide("WALL", (1.34, 2.33, 0.83), (x, y, 0.45), (0, 0, a))
    b = Batch()
    for d in (-1, 1):
        for u in (-0.38, 0.38):
            b.box((u, d * 0.94, 0.4), (0.10, 0.10, 0.76), teak)
        b.box((0, d * 0.94, 0.63), (1, 0.11, 0.13), teak, "teak_red")
    for j in range(7):
        b.box(((j - 3) * 0.151, 0, 0.81), (0.146, 2.25, 0.097), teak, "#995632", rng.uniform(0.79, 1.1))
    for j in range(4):
        for i in (-1, 1):
            x, y = i * 0.295, (j - 1.5) * 0.51
            b.rod((x, y, 0.85), (x, y, 1.10), 0.15, teak, "#ab7139", 8, 0.24)
            b.rod((x, y, 1.075), (x, y, 1.118), 0.245, teak, "#e7b865", 8)
            for k in range(12):
                q = k * 2.400
                r = 0.215 * math.sqrt(k / 12)
                h = 1.17 + rng.uniform(0, 0.09) - r * 0.39
                p = (x + r * cos(q), y + r * sin(q), h)
                c = rng.choice(
                    [["#f9ac1e", "#ff7923"], ["#ee4260", "#bd2843"], ["#ffe8b7", "#ffcf61"]][(i + j) % 3]
                )
                b.rod((p[0], p[1], h - 0.104), p, 0.031, sash, c, 5, 0.074)
                b.rod(p, (p[0], p[1], h + 0.052), 0.074, sash, c, 5, 0.02)
    cart = b.emit("Garlands at dusk")
    for x, y, a in stalls:
        kit.copy(cart, (x, y, 0.03), a)
        hang((x + 0.22, y - 0.92, 2.54), 0.72, 1)
    bpy.data.objects.remove(cart, do_unlink=True)
    for x, y, rot in [(-5.73, 8.36, -2.74), (16.36, 23, 0.22), (27.8, -11.8, 0.24)]:
        props.place("red_truck", (x, y, 0.036), rot)
        kit.collide("WALL", (1.83, 4.45, 2.2), (x, y, 1.12), (0, 0, rot))
    b = Batch()
    for i, (x, y) in enumerate(
        [
            (-7, -10),
            (-7, 12),
            (3.6, -11),
            (4, 10.4),
            (10, -8.5),
            (10, 8.9),
            (-9, 20),
            (-9, 32),
            (7.1, 35),
            (7.1, 46),
            (1, 61),
            (-10, 71),
        ]
    ):
        s = (-1) ** i
        b.rod((x, y, 0.03), (x, y, 6.1), 0.075, teak, "#563021", 8, 0.042)
        b.rod((x, y, 5.86), (x, y + s * 1.04, 5.86), 0.045, brass)
        b.rod((x, y, 6.08), (x, y, 6.46), 0.117, brass, None, 7, 0.005)
        b.rod((x, y, 0), (x, y, 0.52), 0.23, stone, "#836756", 8, 0.16)
        props.place("flag", (x, y + s * 0.61, 5.83), s * pi / 2, 1.76)
    b.emit("Tung posts")
    # An open approach from the arcaded walk up to a three-step viewing platform.
    b = Batch()
    for j in range(3):
        b.box((1.5, 49.9, 0.1 * j + 0.065), (6 - j * 0.60, 4.7 - j * 0.60, 0.10), stone, "#c6aa87")
    b.emit("Lantern dais")
    kit.collide("FLOOR", (4.8, 3.5, 0.11), (1.5, 49.9, 0.26))
    for side in (-1, 1):
        kit.collide("RAMP", (4.8, 0.955, 0.08), (1.5, 49.9 + side * 2.00, 0.136), (-side * 0.32, 0, 0))
    for s in (-1, 1):
        kit.collide("RAMP", (0.955, 3.5, 0.08), (1.5 + s * 2.65, 49.9, 0.136), (0, s * 0.32, 0))


def pigeons():
    # The game supplies the live flock through FX_Pigeons.
    for k in range(3):
        b = Batch()

        def plumage(p, r, c, b=b):
            x, y, z = p
            rx, ry, rz = r
            rings = [
                (x + rx * cos(a) * sin(t), y + ry * sin(a) * sin(t), z - rz * cos(t))
                for t in [j * pi / 6 for j in range(7)]
                for a in [i * tau / 10 for i in range(10)]
            ]
            b.mesh(
                rings,
                [
                    (j * 10 + i, j * 10 + (i + 1) % 10, j * 10 + (i + 1) % 10 + 10, j * 10 + i + 10)
                    for i in range(10)
                    for j in range(6)
                ],
                stone,
                c,
            )

        col = ["#797c86", "#c0b8a0", "#656776"][k]
        plumage((0, 0, 0.155), (0.084, 0.151, 0.083), col)
        plumage((0, 0.098, 0.212), (0.061, 0.061, 0.094), "#476061")
        plumage((0, 0.115, 0.296), (0.055, 0.066, 0.056), "#454857")
        b.rod((0, 0.162, 0.296), (0, 0.223, 0.28), 0.019, teak, "#362e2b", 6, 0.003)
        b.face(
            [(-0.051, -0.06, 0.17), (0.051, -0.06, 0.17), (0.062, -0.252, 0.19), (-0.062, -0.252, 0.19)],
            stone,
            "#383947",
        )
        for s in (-1, 1):
            plumage((s * 0.062, -0.035, 0.17), (0.035, 0.147, 0.071), col)
            plumage((s * 0.052, 0.139, 0.31), (0.008, 0.01, 0.01), "#f2ae40")
            b.rod((s * 0.04, 0, 0.12), (s * 0.04, 0.01, 0.01), 0.009, sash, "#bb5744", 5)
            for t in (-1, 1):
                b.rod((s * 0.04, 0.01, 0.01), (s * 0.04 + t * 0.021, 0.06, 0.005), 0.006, sash, "#bb5744", 5)
            for y in (-0.05, -0.082):
                b.rod((s * 0.090, y, 0.20), (s * 0.082, y - 0.043, 0.117), 0.012, iron, "#28252d", 5)
        bird = b.emit("Rock dove", collection="Beauty")
        for j in range(11):
            x, y = rng.choice([(-5.1, -3.21), (3.7, 1.7), (7, -3.1), (-7.1, 6)])
            px, py = x + rng.uniform(-1.45, 1.45), y + rng.uniform(-1.52, 1.52)
            if math.hypot(px + 4.27, py + 1.38) < 1.14:
                py -= 1.21
            kit.copy(bird, (px, py, 0.025), rng.uniform(0, tau), rng.uniform(0.84, 1.14), "Beauty")
        bpy.data.objects.remove(bird, do_unlink=True)


def at_the_water():
    # Glints of warm light link the wet paving to the moat.
    for j in range(18):
        p = (rng.uniform(-4.2, 10.7), rng.uniform(80, 126), -1.4)
        props.place("krathong", p, rng.uniform(0, tau), rng.uniform(0.74, 1.28))
    for j in range(8):
        p = (rng.uniform(-13.6, -6), rng.uniform(-129, -116.5), -1.4)
        props.place("krathong", p, rng.uniform(0, tau), rng.uniform(0.74, 1.28))
    b = Batch()
    for side in (-1, 1):
        x, y, z = -8.33, 104 + side * 1.80, 0.18
        b.rod((x, y, z), (x, y, 3.10), 0.072, teak)
        b.rod((x, y, 2.99), (x, y - side * 0.58, 2.99), 0.032, brass)
        pendulum(b, (x, y - side * 0.47, 2.99), 0.12, 0.98, 1)
    for side in (-1, 1):
        x, y = 1.5 + side * 3.38, 49.9
        b.rod((x, y, 0.02), (x, y, 9.4), 0.155, teak, None, 10, 0.091)
        b.rod((x, y, 6.84), (1.5 + side * 0.96, y, 8.85), 0.078, brass)
        b.rod((x, y, 0.02), (x, y, 0.8), 0.32, stone, "#875b34", 8, 0.25)
        for k in range(6):
            pendulum(b, (1.5 + side * (1.35 + 0.33 * k), y, 8.84), 0.3 + 0.72 * k, 0.65 + 0.11 * k, (k + 1) % 5)
    b.rod((-2.06, 49.9, 8.85), (5.06, 49.9, 8.85), 0.112, teak)
    pendulum(b, (1.5, 49.9, 8.85), 0.34, 4.12, 0, True)
    for i in range(27):
        for s in (-1, 1):
            y = 10.5 + 1.39 * i
            x = 1.5 + 3.69 * s
            b.rod((x, y, 0.26), (x, y, 0.33), 0.26, gold, None, 8)
            if i % 2 == 0:
                props.place("oil_lamp", (x - s * 0.57, y, 0.027), 0, 1.54)
    for j in range(22):
        for s in (-1, 1):
            props.place("oil_lamp", gate(1.28, s * (5.40 + 2.04 * j), 3.79), 0, 1.32)
    b.emit("The last lantern")
    for x, y, z in [
        (-8.4, -4.75, 0.027),
        (-8.0, 4.98, 0.027),
        (-10.7, 13, 0.027),
        (5.5, 6.28, 0.03),
        (5.3, -6.46, 0.03),
        (-3.6, 10, 0.03),
        (6.1, 11, 0.03),
        (-11.28, 105.5, 0.18),
    ]:
        props.place("pot_plant", (x, y, z), rng.random() * tau, 0.68)


def sky_and_petals():
    b = Batch()
    for j in range(1100):
        x, y = rng.uniform(-10.1, 10.2), rng.uniform(-7.7, 14.7)
        if j % 3:
            x, y = rng.gauss(-3.5, 3.6), rng.choice((-1, 1)) * rng.uniform(4.1, 7.6)
        a, r = rng.uniform(0, tau), rng.uniform(0.012, 0.061)
        u, v = r * cos(a), r * sin(a)
        b.face(
            [
                (x - u, y - v, 0.03),
                (x - v * 0.47, y + u * 0.47, 0.037),
                (x + u, y + v, 0.043),
                (x + v * 0.38, y - u * 0.38, 0.031),
            ],
            sash,
            rng.choice(["#d27b18", "#bb7644", "#e79661", "#e7b22c", "#eed0af"]),
        )
    b.emit("Windblown petals", collection="Beauty")
    # A few distant points in the west, in advance of the mass release in the game.
    for j in range(115):
        x = rng.uniform(-238, -57)
        y = rng.uniform(-0.67, 0.63) * abs(x)
        z = rng.uniform(0.094, 0.39) * abs(x)
        props.place("sky_lantern", (x, y, z), rng.random(), rng.uniform(0.52, 1.37), dense=True)


def depth():
    # A shaded street behind the doors, with the centre of the carriageway kept clear.
    for j in range(6):
        x = -33.7 - 6.8 * j
        y = 0.5 - 0.07 * (x + 13)
        side = 1 if j % 2 else -1
        props.place("umbrella", (x, y + side * 3.90, 0.036), j * 0.44, 0.86)
        props.place("pot_plant", (x + 0.40, y + side * 3.40, 0.035), j, 0.48)
        kit.collide("WALL", (0.27, 0.27, 2.1), (x, y + side * 3.90, 1.07))
    # Leaflets along real twig axes. Linked sprays dress the shade trees in the postcard.
    b = Batch()
    for k in range(42):
        a = k * 2.396
        p = Vector((0, 0, 0))
        q = Vector((cos(a), sin(a), rng.uniform(-0.58, 0.82))) * rng.uniform(0.51, 1.6)
        b.rod(p, q, 0.014, teak, "#554025", 4, 0.003)
        for j in range(10):
            x, y, z = q * (0.29 + 0.068 * j)
            for s in (-1, 1):
                d = a + s * rng.uniform(0.66, 1.37)
                u, v = 0.19 * cos(d), 0.19 * sin(d)
                b.face(
                    [
                        (x, y, z),
                        (x + u * 0.5 - v * 0.23, y + v * 0.5 + u * 0.23, z + 0.031),
                        (x + u, y + v, z - 0.044),
                        (x + u * 0.55 + v * 0.21, y + v * 0.55 - u * 0.21, z + 0.012),
                    ],
                    green,
                    rng.choice(("#44642d", "#80933c", "#355024", "#364727", "#626e31")),
                )
    spray = b.emit("Leaflets", collection="Beauty")
    b = Batch()
    for x, y, z in [
        (-18.75, 8.2, 7.7),
        (-19.45, -10.1, 7.5),
        (-26.2, 12.1, 8.8),
        (8.8, 8.65, 5.44),
        (8.32, -9.7, 6.15),
        (-5.5, 57.1, 6.5),
        (10.6, 46.8, 6.8),
        (-4.5, 67.3, 8.8),
        (-13, 83, 6.6),
        (17.1, 95, 7.5),
        (-12, 119, 8.1),
    ]:
        # Trees by temporary market beds use the same palette as the mapped planting.
        b.rod((x, y, 0.01), (x + 0.11, y, z * 0.73), 0.36, teak, "#554236", 9, 0.154)
        for j in range(13):
            a, r = j * 2.399, rng.uniform(1.52, 4.52)
            mid = (x + 0.52 * r * cos(a), y + 0.52 * r * sin(a), z * 0.93 + rng.uniform(-0.74, 0.23))
            q = (x + r * cos(a), y + r * sin(a), z + rng.uniform(-1.06, 1.56))
            b.rod((x + 0.08, y, z * rng.uniform(0.37, 0.7)), mid, 0.106, teak, "#433926", 6, 0.055)
            b.rod(mid, q, 0.055, teak, "#433926", 5, 0.018)
            for t in (0.64, 1):
                kit.copy(spray, Vector(mid).lerp(Vector(q), t), a + t, rng.uniform(0.96, 1.42), "Beauty")
    b.emit("Shade branches", collection="Beauty")
    bpy.data.objects.remove(spray, do_unlink=True)
    # Stagger the smaller lanterns beside the arcade. These give the wall a wash of gold.
    for y in (-19, 25, 42):
        lamp("Wall" + str(y), gate(2.4, y, 0.62), 6, 192, "#ffb158", 0.76)
    lamp("Square", (1, -1.6, 6.6), 11, 460, "#a5d6ff", 3.5)


def draw():
    water = moat.build(site)
    roof = shops.build(site)
    plaza()
    masonry()
    walk_wall()
    rng.seed(148)
    festival()
    furniture()
    market()
    pigeons()
    at_the_water()
    sky_and_petals()
    depth()
    lamp("Landing", (-8.83, 104, 2.40), 6, 268, "#ffb067", 1.3)
    lamp("Fountain", (1.9, 105, 1.82), 10, 390, "#94daff", 1.5)
    lamp("Porch", (-44.30, -0.86, 4.55), 6, 125, "#fff3c4", 0.64)
    lamp("Watch", gate(-0.65, 16, 4.8), 7, 260)
    lamp("Arcade", (1.5, 32, 3.6), 9, 390)
    lamp("Last", (1.5, 45, 3.8), 9, 520)
    kit.mark("SPAWN", (10.8, -1.15, 0.025), -1.64)
    kit.mark("RIDE_1", (22, 8.6, 0.04), 0.38)
    kit.mark("FX_Pigeons", (-5.3, -2, 0.025), kind="pigeons")
    kit.mark("FX_Blossom", (11, 24, 0.25), kind="petals")
    points = [gate(-0.33, 18, 3.59), gate(0, 0, 0.025), water, (1.5, 46.8, 0.025), roof]
    for j, (x, y, z) in enumerate(points, 1):
        kit.mark(f"LANTERN_{j}", (x, y, z + 0.62))
    return points


cards = {
    1: ((7.65, -1.8, 2.90), (-11.8, 1.83, 3.63), 28, "dusk"),
    2: ((-1.06, -2.60, 0.61), (-7.25, 0.46, 0.97), 36, "dusk"),
    3: ((1.1, 8.9, 0.65), (1.7, 21, 3.72), 23, "night"),
}


def kitten_portrait():
    # Stage only. Follow the rig's local axes so the eye and whisker controls
    # move with the head, sharing the turn between neck and skull.
    cat = kit.kitten((-4.27, -1.38, 0.029), heading=0.70)
    yaw, pitch = math.radians(26), math.radians(5)
    arm = bpy.data.objects["KittenRig"]
    arm.animation_data.action = None
    for name, share in (("neck.01", 0.3), ("ctrl_head", 0.7)):
        pb = arm.pose.bones[name]
        b = pb.bone.matrix_local.to_3x3()
        turn_head = Matrix.Rotation(yaw * share, 3, "Z") @ Matrix.Rotation(-pitch * share, 3, "X")
        pb.matrix_basis = (b.transposed() @ turn_head @ b).to_4x4()

    # Diffuse lantern light across the mask and a narrow amber rim on the ears.
    focus = Vector((-4.05, -1.55, 0.61))
    for name, position, tint, power, size in (
        ("Lantern bounce", (-2.76, -2.72, 1.65), "#ffcf95", 42, 1.24),
        ("Sun on fur", (-5.26, -0.56, 1.58), "#ffab55", 74, 0.72),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.shape, data.size = "DISK", size
        data.color, data.energy = kit.lin(tint), power
        light = bpy.data.objects.new(name, data)
        kit.coll("Stage").objects.link(light)
        light.location = position
        light.rotation_euler = (focus - light.location).to_track_quat("-Z", "Y").to_euler()
    return cat, focus


def postcard(j, name, final=False):
    loc, aim, lens, mood = cards[j]
    animal = dof = None
    kit.stage(mood)
    if j == 2:
        animal, focus = kitten_portrait()
        # kit.shot focuses at the aim distance. Project the face onto
        # the optical axis so the off-centre framing stays unchanged.
        axis = (Vector(aim) - Vector(loc)).normalized()
        aim = Vector(loc) + axis * (focus - Vector(loc)).dot(axis)
        dof = 5.6
    kit.shot(
        name,
        loc,
        aim,
        lens=lens,
        samples=160 if final else 24,
        size=(1920, 1080) if final else (960, 540),
        mood=mood,
        dof=dof,
    )
    if animal:
        bpy.data.objects.remove(animal, do_unlink=True)


def walk(points):
    stops = [("spawn", (10.8, -1.15, 0.025))] + [(f"lantern-{i}", p) for i, p in enumerate(points, 1)]
    aims = [
        (-12, 0.5, 2.9),
        gate(-0.30, 5, 4.55),
        (-34, 2, 2.58),
        (1.9, 105, 1.1),
        (1.5, 30, 3.31),
        (-14, 1, 3.65),
    ]
    for (name, (x, y, z)), aim in zip(stops, aims):
        floor = kit.floor_at(x, y, z + 1.5)
        assert floor is not None and abs(floor - z) < 0.07, (name, floor, z)
        print("Walking", name, (x, y, z), "floor", floor)
        kit.shot("checks/" + name, (x, y, z + 0.60), aim, lens=24, samples=10)


points = draw()
if mode == "export":
    result = kit.finish()
    assert not result["broken"], result["broken"]
elif mode == "walk":
    kit.paint()
    kit.check()
    (HERE / "checks").mkdir(exist_ok=True)
    walk(points)
    for j in args[1:]:
        postcard(int(j), "scratch/review-" + j)
elif mode == "card":
    kit.paint()
    postcard(int(args[1]), "card-" + args[1], True)
else:
    kit.paint()
    kit.check()
    for j in [int(a) for a in args[2:]] or [1]:
        postcard(j, "scratch/" + args[1] + "-" + str(j))
