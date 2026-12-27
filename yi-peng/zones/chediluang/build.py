"""Wat Chedi Luang and Phan Tao. Run with blender -b --factory-startup --python build.py.
No arguments rebuilds the baked zone, GLB and .blend. Other modes after --
  check NAME VIEW ...  make quick studies of the current source
  verify [VIEW ...]    check the saved scene from the six play positions
  postcard N           render one final print from the saved scene
"""

import random
import sys
from itertools import pairwise
from math import atan2, cos, pi, radians, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "lib")]
import kit
import props

site = kit.fresh("chediluang")
rng = random.Random(1545)
rand, pick = rng.uniform, rng.choice
mat = kit.mat
brick = mat("M_Luang_brick", "#ad7956")
umber = mat("M_Luang_dark_brick", "#795947")
sienna = mat("M_Luang_sun_brick", "#c89565")
soot = mat("M_Luang_rain_brick", "#504a40")
lime = mat("M_Luang_plaster", "#ead4ab")
ash = mat("M_Luang_stone", "#978878")
charcoal = mat("M_Luang_worn_stone", "#584e44")
ivory = mat("M_Luang_ivory", "#fae3b7")
lac = mat("M_Luang_lacquer", "#612921")
gold = mat("GOLD_Luang", "#f8b63e")
bronze = mat("M_Luang_bell", "#bf8142", rough=0.38, metal=0.65, detail="metal")
bark = mat("M_Yang_bark", "#543829")
leaf = [mat(f"LEAF_Yang{i}", c) for i, c in enumerate(("#254539", "#3c6139", "#728039", "#93a947"))]
paving = mat("M_Luang_paving", "paving")
clay = mat("M_Luang_tile", "#955339")
flame = mat("GLOW_Luang_wick", "#ffae44", glow=13)
wax = mat("GLOW_Luang_wax", "#ff7029", glow=4.5)
teak = mat("M_Luang_teak", "#673522")
roof = mat("M_Luang_roof", "#89412d")
blackwood = mat("M_Luang_teak_dark", "#432825")

# The plan's nearly square footprint is very slightly off the cardinal grid.
base = site["buildings"][81]["outline"]
CX, CY = (sum(a) / len(a) for a in zip(*base))
theta = atan2(base[0][1] - base[1][1], base[0][0] - base[1][0])


def local(x, y, z, a=0):
    a += theta
    return (CX + x * cos(a) - y * sin(a), CY + x * sin(a) + y * cos(a), z)


def circle(n):
    return [(cos(tau * i / n), sin(tau * i / n)) for i in range(n)]


class Shapes:
    """Batch loose pieces, with flat normals on masonry and soft ones on carving."""

    def __init__(self):
        self.v, self.f, self.m, self.idx, self.soft = [], [], [], [], []
        self.place()

    def place(self, x=0, y=0, z=0, a=0):
        self.x, self.y, self.z, self.c, self.s = x, y, z, cos(a), sin(a)

    def pt(self, x, y, z):
        return self.x + x * self.c - y * self.s, self.y + y * self.c + x * self.s, self.z + z

    def add(self, m, v, f, smooth=False):
        k = len(self.v)
        self.v.extend(self.pt(*p) for p in v)
        self.f.extend([tuple(k + i for i in q) for q in f])
        if m not in self.m:
            self.m.append(m)
        self.idx.extend([self.m.index(m)] * len(f))
        self.soft.extend([smooth] * len(f))

    def skin(self, m, rings, smooth=False, cap=True):
        n, h = len(rings[0]), len(rings)
        f = [
            (i + j * n, (i + 1) % n + j * n, (i + 1) % n + (j + 1) * n, i + (j + 1) * n)
            for j in range(h - 1)
            for i in range(n)
        ]
        if cap:
            f += [tuple(reversed(range(n))), tuple(range(n * (h - 1), n * h))]
        self.add(m, [p for ring in rings for p in ring], f, smooth)

    def box(self, m, x, y, z, w, d, h):
        self.skin(m, [[(x + i * w / 2, y + j * d / 2, z + t * h / 2) for i, j in corners] for t in (-1, 1)])

    def spin(self, m, p, profile, n=12, square=False):
        x, y, z = p
        ring = corners if square else circle(n)
        self.skin(m, [[(x + i * r, y + j * r, z + h) for i, j in ring] for r, h in profile], not square)

    def ball(self, m, x, y, z, w, d, h, n=10, steps=6):
        ring = circle(n)
        lat = [-1.52 + 3.04 * i / steps for i in range(steps + 1)]
        self.skin(
            m, [[(x + w * u * cos(a), y + d * v * cos(a), z + h * sin(a)) for u, v in ring] for a in lat], True
        )

    def pipe(self, m, pts, radii, n=7):
        pts = [Vector(q) for q in pts]
        if isinstance(radii, (int, float)):
            radii = [radii] * len(pts)
        rings, ref = [], Vector((1, 0, 0))
        for i, (p, r) in enumerate(zip(pts, radii)):
            axis = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if abs(ref.dot(axis)) > 0.98:
                ref = axis.orthogonal().normalized()
            v = axis.cross(ref).normalized()
            ref = v.cross(axis)
            rings.append([p + r * (a * ref + b * v) for a, b in circle(n)])
        self.skin(m, rings, True)

    def emit(self, name, collection="Scene"):
        o = kit.obj(name, self.v, (self.f, self.idx), self.m, collection=collection)
        o.data.polygons.foreach_set("use_smooth", self.soft)
        return o


corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
stone = Shapes()
garden = Shapes()
extras = Shapes()
art = Shapes()


def wall(x, y, w, d, h=3, angle=0):
    kit.collide("WALL", (w, d, h), (x, y, h / 2), (0, 0, angle))


def crown():
    # Missing bell, with a high tooth in the southwest and a saddle at the east.
    N = 112
    angles = [tau * i / N for i in range(N)]
    peaks = [
        52
        + 3.3 * sin(2 * a - 2.1)
        + 1.65 * cos(3 * a + 0.4)
        + 0.7 * sin(7 * a)
        + 0.32 * sin(14 * a)
        + rand(-0.38, 0.38)
        for a in angles
    ]
    peaks = [60 - (max(peaks) - h) * 0.93 for h in peaks]
    rings = []
    for j in range(60):
        t = j / 59
        pts = []
        for a, h in zip(angles, peaks):
            z = 39 + (h - 39) * t
            r = (
                14.7
                - 3.7 * t
                - 1.35 * t**5
                + 0.5 * cos(5 * a + t * 2)
                + 0.27 * sin(9 * a - t * 4)
                + 0.16 * sin(a * 20 + 4 * t)
                + rand(-0.18, 0.19)
            )
            pts.append((r * cos(a), r * sin(a), z))
        rings.append(pts)
    rings.append([(x * 0.82, y * 0.82, z - 0.9 - rand(0, 1)) for x, y, z in rings[-1]])
    rings.append([(x * 0.63, y * 0.63, 46 + rand(-0.6, 0.6)) for x, y, z in rings[-1]])
    stone.skin(brick, rings, cap=False)
    stone.add(umber, rings[-1] + [(0, 0, 45)], [(i, (i + 1) % N, N) for i in range(N)])


def sanctuary():
    stone.place(CX, CY, 0, theta)
    # Foot, convex courses, projecting shadow lines, then the elephant walkway.
    low = [
        (29, 0),
        (29, 0.45),
        (28.7, 0.58),
        (28.7, 1.2),
        (28.94, 1.32),
        (28.94, 1.6),
        (28.5, 1.76),
        (28.3, 4.15),
        (28.57, 4.25),
        (28.57, 4.6),
        (28.32, 4.75),
        (28.32, 5.24),
        (28.2, 5.45),
        (27.15, 7.0),
        (27, 7.6),
        (27, 9.2),
        (27.28, 9.32),
        (27.35, 9.79),
        (27.87, 10.17),
        (27.92, 10.5),
        (28.18, 10.6),
        (28.18, 11.25),
    ]
    for i, (a, b) in enumerate(pairwise(low)):
        stone.spin(
            soot if i in (2, 6, 9, 11, 16, 19) else (sienna if i == 14 else umber),
            (0, 0, 0),
            [a, b],
            square=True,
        )
    stone.spin(
        brick,
        (0, 0, 0),
        [
            (23.35, 11.18),
            (23.35, 16.7),
            (23.57, 16.86),
            (23.57, 17.1),
            (23.92, 17.35),
            (23.92, 17.65),
            (24.2, 17.8),
            (24.2, 18.04),
        ],
        square=True,
    )
    # Redented square drum. Four projecting porches remain open behind the stucco arches.
    boundary = []
    for k in range(4):
        for x, y in [
            (-14.9, -14.9),
            (-10.4, -14.9),
            (-10.4, -16.95),
            (-7.5, -16.95),
            (-7.5, -18.5),
            (-5.4, -18.5),
            (-5.4, -14.2),
            (5.4, -14.2),
            (5.4, -18.5),
            (7.5, -18.5),
            (7.5, -16.95),
            (10.4, -16.95),
            (10.4, -14.9),
        ]:
            a = k * pi / 2
            boundary.append((x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)))
    levels = [
        (1.1, 18),
        (1.1, 18.6),
        (1.074, 18.85),
        (1.056, 19.52),
        (1.05, 20.1),
        (1.021, 20.38),
        (1.021, 20.75),
        (1, 21.02),
        (1, 21.46),
        (0.987, 21.6),
        (0.987, 37.32),
        (1.006, 37.5),
        (1.006, 37.95),
        (1.03, 38.22),
        (1.038, 38.87),
        (1.06, 39.08),
        (1.06, 39.55),
        (1.025, 39.62),
        (1.025, 40.08),
        (0.94, 40.14),
        (0.9, 41.5),
        (0.89, 42.1),
    ]
    for i, ((s, z), (t, h)) in enumerate(pairwise(levels)):
        stone.skin(
            umber if i in (3, 5, 7, 11, 13, 15, 17, 20) else brick,
            [[(x * w, y * w, v) for x, y in boundary] for w, v in ((s, z), (t, h))],
            cap=False,
        )
    stone.box(brick, 0, 0, 40.25, 26.5, 26.5, 1.9)
    crown()
    wall(CX, CY, 62.4, 62.4, 20, theta)
    for k in range(4):
        a = k * pi / 2
        stone.place(CX, CY, 0, theta + a)
        # Recessed niche, dark back, crown of three flame-shaped archivolts.
        stone.box(lac, 0, -14.42, 28.8, 10.9, 0.85, 19)
        stone.box(brick, 0, -17.6, 38, 11.5, 6.8, 5)
        for sign in (-1, 1):
            stone.box(brick, sign * 4.85, -17.6, 27.7, 3.2, 7, 17)
            stone.box(lime, sign * 3.33, -18.26, 26.36, 0.31, 6.4, 13.36)
            for r, z, w, h in [
                (1, 20, 2.3, 1.5),
                (0.9, 21.1, 2.02, 0.6),
                (0.85, 26.58, 1.45, 10.4),
                (1, 31.61, 1.9, 0.8),
                (1, 32.45, 2.34, 0.86),
            ]:
                stone.box(lime if w < 2 else ash, sign * 4.03, -21.1, z, w, r * 1.7, h)
        for n in range(5):
            start = 3.2 + n * 0.46
            arch = [
                (start * sin(t), -21.5, 32.55 + (3.64 + n * 0.58) * cos(t) + n * 0.53 * (1 - abs(sin(t))) ** 4)
                for t in (-pi / 2 + j * pi / 36 for j in range(37))
            ]
            stone.pipe([ivory, ash, lime, ash, charcoal][n], arch, 0.33 if n % 2 == 0 else 0.45, 10)
        # Parapet with a pierced row of small angular openings.
        for sign in (-1, 1):
            stone.box(brick, sign * 14.5, -23.78, 18.28, 19.2, 0.75, 0.5)
            stone.box(umber, sign * 14.5, -23.78, 19.87, 19.35, 0.93, 0.34)
            for i in range(9):
                x = sign * (5.9 + i * 2.14)
                stone.skin(
                    brick,
                    [
                        [(x + u * w, -23.78 + v * 0.38, z) for u, v in corners]
                        for w, z in [(1.07, 18.53), (0.65, 18.91), (0.49, 19.1), (0.73, 19.49), (1.07, 19.72)]
                    ],
                )
        stairs(k)
    for x, y, a in [
        (7.3, -24.9, 0),
        (10.75, -24.9, 0),
        (14.25, -24.9, 0),
        (17.85, -24.9, 0),
        (21.6, -24.9, 0),
        (24.56, -24.56, pi / 4),
    ]:
        p = local(x, y, 11.25)
        stone.place(*p, theta + a)
        elephant(x > 21 and a == 0)


def stairs(k):
    # Eroded flights, rising from the yard to the terrace behind the handrail.
    x, y, _ = local(0, -34, 0, k * pi / 2)
    wall(x, y, 13.6, 8, 20, theta + k * pi / 2)
    stone.skin(
        umber,
        [
            [(-4.75, -36.4, 0.03), (4.75, -36.4, 0.03), (4.75, -21, 0.03), (-4.75, -21, 0.03)],
            [(-4.75, -36.4, 0.3), (4.75, -36.4, 0.3), (4.75, -21, 19.95), (-4.75, -21, 19.95)],
        ],
    )
    for j in range(78):
        t = (j + 0.5) / 78
        stone.box(charcoal if k != 1 else ash, 0, -36.4 + 15.4 * t, 0.265 + 19.65 * t, 8.0, 0.214, 0.33)
    for s in (-1, 1):
        x = s * 4.28
        stone.pipe(charcoal, [(x, -36, 1.05), (x, -21.5, 19.76), (x, -20.4, 20.04)], [0.87, 0.73, 0.62], 12)
        stone.pipe(ash, [(x, -36, 1.68), (x, -21.55, 20.4)], 0.35)
        for j in range(-2, 3):
            xx = x + j * 0.92
            h = 6.91 - abs(j) * 0.61
            stone.pipe(
                lime,
                [
                    (x + j * 0.49, -35.7, 0.1),
                    (x + j * 0.56, -35.84, 1.3),
                    (xx, -36.76, 3.13),
                    (xx, -36.12, h - 0.7),
                    (xx, -36.72, h),
                ],
                [0.46, 0.42, 0.4, 0.49, 0.35],
            )
            stone.pipe(
                ash, [(xx, -36.2, h - 0.74), (xx, -36.06, h + 0.28), (xx, -35.59, h + 1.4)], [0.72, 0.59, 0.035]
            )
            stone.ball(charcoal, xx, -36.78, h, 0.529, 0.91, 0.44, 7, 4)
            stone.pipe(ivory, [(xx, -36.64, h - 0.23), (xx, -37.41, h - 0.18)], 0.18)
            for side in (-1, 1):
                stone.ball(bronze, xx + side * 0.42, -37.22, h + 0.13, 0.091, 0.11, 0.09, 5, 3)


def elephant(old):
    m = ash
    stone.ball(m, 0, 0.44, 2.81, 1.33, 2.64, 1.51, 16, 9)
    stone.ball(m, 0, -1.43, 3.8, 1.24, 1.25, 1.28, 16, 9)
    for s in (-1, 1):
        x = s * 0.8
        stone.pipe(
            m,
            [(x, -0.79, 0), (x, -0.74, 0.22), (x, -0.78, 1.31), (x, -0.71, 2.47), (x, -0.39, 3.14)],
            [0.46, 0.44, 0.36, 0.49, 0.62],
            12,
        )
        for j in (-1, 0, 1):
            stone.ball(m, x + j * 0.19, -1.17, 0.16, 0.115, 0.09, 0.135, 6, 4)
        if not old or s < 0:
            stone.ball(m, s * 1.22, -1.37, 3.84, 0.846, 0.32, 1.03, 12, 8)
        stone.ball(charcoal, s * 0.79, -2.36, 3.99, 0.11, 0.08, 0.097)
        if not old:
            stone.pipe(
                ivory,
                [
                    (s * 0.62, -2.18, 3.47),
                    (s * 0.69, -2.99, 3.08),
                    (s * 0.74, -3.79, 3.06),
                    (s * 0.7, -4.13, 3.28),
                ],
                [0.19, 0.146, 0.085, 0.01],
                9,
            )
    if old:
        stone.pipe(m, [(0, -2.14, 4.12), (0, -2.72, 3.4), (0.16, -2.99, 2.99)], [0.55, 0.41, 0.34], 11)
    else:
        stone.pipe(
            m,
            [
                (0, -2.13, 4.32),
                (0, -2.54, 3.79),
                (0.02, -2.81, 3),
                (0.08, -2.89, 2.04),
                (0.18, -3, 1.13),
                (0.29, -3.15, 0.49),
                (0.47, -3.41, 0.4),
                (0.63, -3.48, 0.62),
            ],
            [0.56, 0.47, 0.39, 0.285, 0.235, 0.175, 0.16, 0.19],
            12,
        )


def lamps():
    for k in range(4):
        a = theta + pi * k / 2
        art.place(CX, CY, 0, a)
        for s in (-1, 1):
            art.box(umber, s * 19, -30.4, 0.39, 23.9, 0.87, 0.78)
            art.box(sienna, s * 19, -30.4, 0.83, 24.12, 1.02, 0.16)
            for row, count in enumerate((38, 32, 27, 28)):
                y, z = [(-30.4, 0.91), (-31.12, 0.48), (-31.7, 0.0), (-32.48, 0.0)][row]
                if row == 1:
                    art.box(umber, s * 19, y, 0.24, 23.9, 0.48, 0.48)
                for j in range(count):
                    x = s * (7.28 + (j + 0.2) * 23.54 / count + rand(-0.09, 0.09))
                    v = y + rand(-0.092, 0.092)
                    art.spin(clay, (x, v, z), [(0.058, 0), (0.113, 0.062), (0.115, 0.094)], 7)
                    art.spin(
                        flame, (x, v, z + 0.09), [(0.026, 0), (0.039, 0.044), (0.004, rand(0.124, 0.22))], 5
                    )


def texture(m, paving_tiles=False):
    """World scale staggered Lanna brick courses, wavy lime beds and downwash."""
    t = m.node_tree
    new, link = t.nodes.new, t.links.new
    p = next(q for q in t.nodes if q.type == "BSDF_PRINCIPLED")
    col = p.inputs["Base Color"].links[0].from_socket
    old_n = p.inputs["Normal"].links[0].from_socket
    pos = new("ShaderNodeNewGeometry").outputs["Position"]

    def op(kind, a, b):
        node = new("ShaderNodeMath")
        node.operation = kind
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)):
                node.inputs[i].default_value = x
            else:
                link(x, node.inputs[i])
        return node.outputs[0]

    def mottled(scale, stretch):
        stretch_node = new("ShaderNodeVectorMath")
        stretch_node.operation = "MULTIPLY"
        link(pos, stretch_node.inputs[0])
        stretch_node.inputs[1].default_value = stretch
        cloud = new("ShaderNodeTexNoise")
        link(stretch_node.outputs[0], cloud.inputs["Vector"])
        cloud.inputs["Scale"].default_value = scale
        cloud.inputs["Detail"].default_value = 6
        return cloud.outputs[0]

    v = new("ShaderNodeSeparateXYZ")
    link(pos, v.inputs[0])
    coords = new("ShaderNodeCombineXYZ")
    rough = mottled(1.4, (1, 1, 1))
    if paving_tiles:
        coord = pos
    else:
        link(op("ADD", v.outputs[0], v.outputs[1]), coords.inputs[0])
        link(op("ADD", v.outputs[2], op("MULTIPLY", rough, 0.088)), coords.inputs[1])
        coord = coords.outputs[0]
    tile = new("ShaderNodeTexBrick")
    link(coord, tile.inputs[0])
    for n, val in [
        ("Scale", 1.0),
        ("Mortar Size", 0.009 if paving_tiles else 0.008),
        ("Mortar Smooth", 0.55),
        ("Brick Width", 0.67 if paving_tiles else 0.44),
        ("Row Height", 0.38 if paving_tiles else 0.151),
    ]:
        tile.inputs[n].default_value = val
    tile.inputs["Color1"].default_value = (1.16, 1.10, 1.04, 1)
    tile.inputs["Color2"].default_value = (0.53, 0.48, 0.46, 1)
    tile.inputs["Mortar"].default_value = (0.22, 0.20, 0.19, 1)
    mix = new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 0.85
    link(col, mix.inputs[1])
    link(tile.outputs[0], mix.inputs[2])
    drip = mottled(0.53, (1, 1, 0.16))
    stain = new("ShaderNodeValToRGB")
    ramp = stain.color_ramp
    ramp.elements[0].position = 0.325
    ramp.elements[0].color = (0.22, 0.28, 0.3, 1)
    ramp.elements[1].position = 0.53
    ramp.elements[1].color = (1.17, 1.07, 1, 1)
    link(op("ADD", op("MULTIPLY", drip, 0.63), op("MULTIPLY", rough, 0.37)), stain.inputs[0])
    surface = new("ShaderNodeMixRGB")
    surface.blend_type = "MULTIPLY"
    surface.inputs[0].default_value = 0.35 if paving_tiles else 0.92
    link(mix.outputs[0], surface.inputs[1])
    link(stain.outputs[0], surface.inputs[2])
    link(surface.outputs[0], p.inputs["Base Color"])
    bump = new("ShaderNodeBump")
    bump.invert = True
    bump.inputs["Distance"].default_value = 0.025
    bump.inputs["Strength"].default_value = 0.55
    link(tile.outputs["Fac"], bump.inputs["Height"])
    link(old_n, bump.inputs["Normal"])
    link(bump.outputs[0], p.inputs["Normal"])


def spray():
    """Dappled sprays for full resolution against the sky."""
    leaves = Shapes()
    for i in range(250):
        x, y, z = [rand(-1, 1) for _ in range(3)]
        if x * x + y * y + z * z > 1:
            continue
        for j in range(4):
            a = tau * j / 4 + rand(-0.4, 0.4)
            d = Vector((cos(a), sin(a), rand(-0.8, 0.53))) * rand(0.15, 0.34)
            w = Vector((-sin(a), cos(a), rand(-0.36, 0.36))) * rand(0.045, 0.095)
            p = Vector((x, y, z * 0.52))
            center = p + d * 0.47
            leaves.add(
                pick(leaf),
                [p, center - w, p + d, center + w, center + Vector((0, 0, 0.034))],
                [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)],
            )
    return leaves.emit("Yang • backlit twigs", "Beauty")


def crown_spray(tip, radius, shade, seed):
    """Six fanning twigs with pointed leaf cards, including in the game mesh."""
    r = random.Random(seed)
    for n in range(6):
        a = n * tau / 6 + r.uniform(-0.36, 0.36)
        twig = Vector((cos(a), sin(a), r.uniform(-0.55, 0.74))) * radius * r.uniform(0.49, 0.8)
        edge = Vector((-sin(a), cos(a), 0.46)) * 0.018
        garden.add(bark, [tip - edge, tip + edge, tip + twig], [(0, 1, 2)])
        for i in range(5):
            angle = a + (-1) ** i * r.uniform(0.35, 1.42)
            base = tip + twig * (0.15 + i * 0.21)
            length = radius * r.uniform(0.39, 0.72)
            blade = Vector((cos(angle), sin(angle), r.uniform(-0.78, 0.59))) * length
            half = Vector((-sin(angle), cos(angle), r.uniform(-0.55, 0.55))) * length * 0.37
            mid = base + blade * 0.47 + Vector((0, 0, 0.065 * radius))
            garden.add(
                shade if i < 3 else r.choice(leaf),
                [base, mid - half, base + blade, mid + half],
                [(0, 1, 2, 3)],
            )


def tree(x, y, H, R, hero=False, giant=False):
    r = H * (0.035 if giant else 0.031)
    wall(x, y, 2 * r, 2 * r, H * 0.68)
    garden.place(x, y)
    garden.pipe(
        bark,
        [
            (0, 0, 0),
            (0.12, 0.17, H * 0.14),
            (-0.19, 0.17, H * 0.38),
            (0.05, -0.24, H * 0.59),
            (0.33, -0.28, H * 0.84),
        ],
        [1.4 * r, r, 0.86 * r, 0.6 * r, 0.09 * r],
        11,
    )
    for j in range(9):
        a = j * tau / 9
        d = Vector((cos(a), sin(a), 0))
        garden.pipe(
            bark,
            [d * 0.38 * r + Vector((0, 0, r * 2.3)), d * r + Vector((0, 0, 0.48 * r)), d * rand(2.2, 4.1) * r],
            [0.61 * r, 0.49 * r, 0.045],
            6,
        )
    for j in range(11 if hero else 7):
        a = 2.4 * j + rand(-0.28, 0.28)
        z = H * (0.36 + 0.037 * j if hero else 0.41 + 0.058 * j)
        d = Vector((cos(a), sin(a), 0))
        branch = Vector((0, 0, z))
        end = d * R * rand(0.54, 0.85) + Vector((0, 0, z + rand(0.12, 0.23) * H))
        bend = branch.lerp(end, 0.45) + Vector((rand(-0.55, 0.55), rand(-0.55, 0.55), -0.48))
        garden.pipe(bark, [branch, bend, end], [r * 0.55, r * 0.37, r * 0.14])
        for k in range(4 if hero else 3):
            a2 = a + (-1) ** k * rand(0.5, 1.62)
            tip = end + R * Vector((cos(a2) * 0.39, sin(a2) * 0.39, rand(-0.11, 0.44)))
            root = bend.lerp(end, k / 4 + 0.2)
            garden.pipe(
                bark, [root, root.lerp(tip, 0.65) + Vector((0, 0, -0.23)), tip], [r * 0.24, r * 0.099, 0.035], 5
            )
            s = R * rand(0.18, 0.33)
            crown_spray(tip, s, pick(leaf[:3]), int(x * 1000) + j * 4 + k)
            if hero:
                for q in range(6):
                    a3 = tau * q / 6
                    p = tip + Vector((x + s * cos(a3) * 0.95, y + s * sin(a3) * 0.93, rand(-0.43, 0.45) * s))
                    kit.copy(sprig, p, rand(0, tau), s * 0.94, collection="Beauty")
            else:
                # The smaller trees silhouette against both the sky and the candle pond.
                kit.copy(sprig, garden.pt(*tip), a2, s * 1.16, collection="Beauty")
    if giant:
        for j, c in enumerate((lac, bronze, lac)):
            garden.spin(c, (0.1, 0.14, 1.55 + j * 0.22), [(r * 1.28, 0), (r * 1.26, 0.21)], 14)


def gardens():
    global sprig
    sprig = spray()
    for x, y, h, r in [
        (40, -58.4, 19.5, 5.3),
        (57, -40, 22, 5.8),
        (108, -30, 39, 11),
        (70, -34, 29, 10),
        (102, -48, 27, 9),
    ]:
        tree(x, y, h, r, True, h > 20)
    for x, y in [
        (-53.5, -47.8),
        (-65.7, -76.1),
        (143, -29.7),
        (-42, -42),
        (-29, -48),
        (41, 39),
        (12, 45),
        (-32, 38),
        (-55, 26),
        (49, 82),
        (132, 20),
        (139, -60),
    ]:
        tree(x, y, rand(11, 19), 5.1)
    bpy.data.objects.remove(sprig, do_unlink=True)
    garden.emit("Dipterocarps • buttresses and crowns")
    for x, y, size in [
        (-43, -44, 1.16),
        (-53, -28, 0.96),
        (-35, -50, 0.88),
        (124, 18, 1.15),
        (98, -27, 0.93),
        (104, 22, 1.02),
        (72, 79, 0.91),
        (84, 87, 0.87),
    ]:
        props.place("frangipani", (x, y, 0.02), x * 0.37, size, dense=True)


def light(name, p, color, energy, radius, aim=None):
    data = bpy.data.lights.new(name, "AREA" if aim else "POINT")
    data.energy = energy
    data.color = kit.lin(color)
    o = bpy.data.objects.new(name, data)
    o.location = p
    if aim:
        data.shape = "DISK"
        data.size = radius
        o.rotation_euler = (Vector(aim) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    else:
        data.shadow_soft_size = radius
    kit.coll("Beauty").objects.link(o)


def washes():
    light("Silk • roots", (104, -26, 2.8), "#ffbf7c", 565, 3.4, (108, -30, 1.2))
    light("Silk • backlight", (109, -25, 6.5), "#9eb4dc", 440, 3.1, (108, -30, 3))
    light("Pavilion • doors", (103, -36, 4.2), "#ffcb91", 790, 3.2, (97, -39, 3.2))
    light("Naga • bounce", (11, -40, 3), "#ffb674", 1100, 5.2, (5, -35, 4))
    light("West • raking light", (-37, -49, 54), "#ffc581", 62000, 14, (12, -19, 23))
    light("East • reflected sky", (66, 3, 38), "#99bdfe", 49000, 33, (23, 0, 25))
    for k in range(4):
        a = k * pi / 2
        for x in (-22, -11, 11, 22):
            p = local(x, -31.8, 0.28, a)
            light("Votive wash", p, "#ffb657", 244, 1.25, local(x, -27, 6.4, a))
        light("Sanctuary", local(0, -18.8, 21.8, a), "#ffc65a", 480, 0.7)
        light("Lime", local(0, -26.1, 20.5, a), "#ffd39a", 1300, 1.8, local(0, -21.6, 30, a))
    for i, x in enumerate((-20, 15, 23)):
        kit.mark(f"LAMP_terrace{i}", local(x, -31, 1.15), color="#ff993e", reach=9.0)


def weather():
    for k in range(4):
        a = theta + pi * k / 2
        extras.place(CX, CY, 0, a)
        stone.place(CX, CY, 0, a)
        # Narrow fingers of old plaster end unevenly along the brick beds.
        for d, z0, z1, w in [
            (28.34, 4.82, 5.21, 27.7),
            (27.02, 7.65, 9.16, 26.97),
            (23.37, 11.3, 16.66, 23.2),
            (14.72, 21.7, 37.2, 14.66),
        ]:
            for j in range(35):
                cx = rand(-w, w)
                z = rand(z0, z1)
                r = rand(0.4, 3.3)
                m = pick((lime, ash, soot, sienna, umber))
                for i in range(12):
                    xx = cx + rand(-0.28, 0.28) * r
                    yy = z + (i - 6) * 0.15
                    size = rand(0.09, 1) * r * (1 - abs(i - 6) / 8)
                    if z0 < yy < z1 and abs(xx) + size * 0.5 < w:
                        extras.box(m, xx, -d - rand(0, 0.025), yy, size, 0.036, 0.149)
        for j in range(29):
            x = pick((-1, 1)) * rand(7.3, 23.2)
            h, d = pick([(1.67, 28.85), (10.62, 27.97), (18.06, 23.38), (7.43, 27.22)])
            for i in range(6):
                p = Vector((x + rand(-0.39, 0.39), -d - 0.09, h))
                end = p + Vector((rand(-0.5, 0.5), rand(-0.57, -0.18), rand(-0.88, 0.66)))
                stone.pipe(leaf[0], [p, end], [0.034, 0.007], 4)
                for l in range(6):
                    c = p.lerp(end, l / 6)
                    v = Vector(((-1) ** l * 0.17, -0.063, rand(-0.24, 0.1)))
                    w = Vector((-0.042, 0, 0.085))
                    extras.add(pick(leaf), [c, c + v * 0.5 + w, c + v, c + v * 0.5 - w], [(0, 1, 2, 3)])
        # Chipped leading edges at the surviving springing of the bell.
        for j in range(87):
            x = rand(-12.4, 12.4)
            h = 40 + rand(0.13, 1.66)
            extras.box(
                pick([brick, sienna, umber]), x, -(13.3 - abs(x) * 0.045), h, rand(0.36, 0.94), 0.62, 0.2
            )
    extras.emit("Old lime • damp courses and creepers", "Beauty")


def living_quarters():
    """Mapped ancillary halls, study buildings and monks' cells. Split L and U plans into wings."""
    b = Shapes()

    def wing(x, y, w, d, h, a=0):
        if d > w:
            w, d, a = d, w, a + pi / 2
        e = h - min(0.30 * d, h * 0.41)
        b.place(x, y, 0, a)
        wall(x, y, w, d, h, a)
        b.box(pick((lime, lime, ash, teak)), 0, 0, e / 2, w, d, e)
        b.box(umber, 0, 0, 0.235, w + 0.24, d + 0.24, 0.47)
        b.box(blackwood, 0, 0, e - 0.19, w + 0.2, d + 0.2, 0.36)
        cloth = pick((roof, roof, clay, blackwood))
        for side in (-1, 1):
            for i in range(max(1, int(w / 4))):
                u = (i + 0.5) * w / max(1, int(w / 4)) - w / 2
                b.box(blackwood, u, side * (d / 2 + 0.035), e * 0.56, 1.4, 0.14, min(e * 0.57, 2.3))
                b.box(teak, u, side * (d / 2 + 0.13), e * 0.56, 0.12, 0.12, min(e * 0.57, 2.3))
                b.box(lac, u, side * (d / 2 + 0.15), e * 0.84, 1.7, 0.29, 0.14)
            b.box(teak, 0, side * (d / 2 + 0.57), e - 0.08, w + 1.38, 0.21, 0.23)
        b.skin(
            cloth,
            [
                [(i * dx, j * dy, z) for i, j in corners]
                for dx, dy, z in [
                    (w / 2 + 0.72, d / 2 + 0.69, e - 0.01),
                    (w / 2 + 0.64, d / 2 + 0.65, e + 0.17),
                    (w / 2 - 0.115 * d, 0.12, h),
                ]
            ],
        )
        b.box(blackwood, 0, 0, h, w - 0.18 * d, 0.32, 0.25)

    # Wings whose concavities preserve the smaller courtyards and the gap by Phan Tao.
    for spec in [
        (67.6, 63.7, 16, 20.3, 4),
        (94, 57.4, 34, 6.2, 4),
        (124.8, 60.2, 26, 9.25, 4),
        (93, 40.5, 78.8, 11.7, 7.3),
        (92, 48.8, 13, 7.3, 6.7),
        (73, 97.3, 37.3, 11.5, 6.2),
        (71.6, 89.6, 12, 5.8, 5.9),
        (1.7, 95.5, 67.3, 17.7, 9.1),
        (1, 80.8, 14.4, 11.2, 7.4),
        (-67, 100, 44, 13.7, 10.3, 0.071),
        (-82.4, 81.5, 14.2, 23, 10.3, 0.079),
        (-52.4, 83.2, 14, 19, 10.3, 0.079),
        (136.6, -94.9, 24.2, 13.2, 8.2, 0.055),
        (142, 43.2, 13.2, 7.4, 2.9),
        (-73, -103.1, 9, 15.4, 6.5),
        (107, -105.3, 32.9, 4.1, 4.7),
    ]:
        wing(*spec)
    for i, q in enumerate(site["buildings"]):
        if not q["inside"] or i in {44, 48, 50, 59, 60, 61, 66, 69, 75, 80, 81, 105, 113, 120, 206}:
            continue
        pts = [Vector(p) for p in q["outline"]]
        axis = max((v - u for u, v in zip(pts, pts[1:] + pts[:1])), key=lambda v: v.length)
        axis.normalize()
        cross = Vector((-axis.y, axis.x))
        x0, x1 = min(p.dot(axis) for p in pts), max(p.dot(axis) for p in pts)
        y0, y1 = min(p.dot(cross) for p in pts), max(p.dot(cross) for p in pts)
        c = axis * ((x0 + x1) * 0.5) + cross * ((y0 + y1) * 0.5)
        wing(*c, x1 - x0 - 0.35, y1 - y0 - 0.35, q["height"], atan2(axis.y, axis.x))
    b.emit("Monastery • secondary halls and tiled cells")


def posts(b, x, y, r=1):
    b.spin(
        lime,
        (x, y, 0),
        [
            (0.58 * r, 0),
            (0.58 * r, 0.3 * r),
            (0.47 * r, 0.46 * r),
            (0.43 * r, 1.14 * r),
            (0.55 * r, 1.24 * r),
            (0.55 * r, 1.48 * r),
            (0.43 * r, 1.58 * r),
        ],
        square=True,
    )
    b.spin(
        gold,
        (x, y, 0),
        [
            (0.43 * r, 1.58 * r),
            (0.43 * r, 1.75 * r),
            (0.29 * r, 1.93 * r),
            (0.26 * r, 2.16 * r),
            (0.17 * r, 2.24 * r),
            (0.08 * r, 2.5 * r),
            (0.013, 2.96 * r),
        ],
        square=True,
    )


def precinct():
    b = Shapes()
    # All four sides remain permeable. The east entrances line up with the two viharns.
    for x, y, a, ranges in [
        (148, 0, pi / 2, [(-110, -7), (9, 82), (98, 110)]),
        (-108, 0, pi / 2, [(-110, -14), (6, 110)]),
        (0, -110, 0, [(-108, -9), (10, 148)]),
        (0, 110, 0, [(-108, 42), (52, 148)]),
    ]:
        b.place(x, y, 0, a)
        for start, end in ranges:
            L = end - start
            c = start + L / 2
            wall(*b.pt(c, 0, 0)[:2], L, 0.47, 1.65, a)
            b.box(lime, c, 0, 0.79, L, 0.46, 1.58)
            b.box(ash, c, 0, 0.22, L, 0.6, 0.44)
            b.box(roof, c, 0, 1.65, L, 0.67, 0.16)
            for i in range(1 + int(L / 5)):
                u = start + i * L / int(L / 5)
                b.box(lime, u, 0, 0.93, 0.69, 0.72, 1.86)
                b.box(roof, u, 0, 1.93, 0.78, 0.83, 0.17)
    for y in (1, 90):
        b.place(146, y, 0, pi / 2)
        for s in (-1, 1):
            posts(b, 7.35 * s, 0, 1.95)
            wall(146, y + s * 7.35, 2.25, 2.25, 5.6)
            b.box(lac, s * 6.18, 0, 2.64, 0.35, 0.4, 5.28)
            b.box(gold, s * 6.18, 0, 4.81, 0.48, 0.5, 0.38)
        b.box(blackwood, 0, 0, 5.25, 13.5, 0.68, 0.55)
        b.box(gold, 0, 0, 5.58, 13.6, 0.8, 0.11)
        for i in range(3):
            w = 8.5 - i * 1.96
            b.skin(
                roof,
                [
                    [(u * dx, v * dy, z + i * 0.74) for u, v in corners]
                    for dx, dy, z in [(w, 1.74, 5.52), (w, 1.76, 5.69), (w - 0.86, 0.07, 6.77)]
                ],
            )
            for s in (-1, 1):
                b.pipe(
                    gold,
                    [
                        (s * w, 0, 5.6 + i * 0.74),
                        (s * (w + 0.34), 0, 6.14 + i * 0.74),
                        (s * (w + 0.38), 0, 6.65 + i * 0.74),
                    ],
                    [0.135, 0.086, 0.008],
                )
    # Brass railing, glimpses of gold stupas, a bell rack on the south side.
    for k in range(4):
        a = k * pi / 2
        b.place(CX, CY, 0, theta + a)
        for s in (-1, 1):
            for i in range(13):
                x = s * (7.2 + i * 2.02)
                b.box(bronze, x, -31.64, 0.48, 0.064, 0.064, 0.96)
            for z in (0.32, 0.91):
                b.box(bronze, s * 19.32, -31.64, z, 24.28, 0.075, 0.061)
            for x in (7.12, 27.55):
                posts(b, s * x, -31.35, 0.94)
        for x in (-4.95, 4.95):
            posts(b, x, -37.5, 1.15)
    b.place()
    for j in range(3):
        x = -24 + j * 3.3
        for s in (-1, 1):
            b.box(teak, x + s * 1.41, -35.25, 1.4, 0.17, 0.19, 2.8)
            b.box(blackwood, x + s * 1.41, -35.25, 0.14, 0.42, 0.91, 0.28)
            b.box(bronze, x + s * 1.41, -35.25, 2.28, 0.24, 0.23, 0.11)
        b.box(teak, x, -35.25, 2.66, 3.23, 0.24, 0.23)
        for i in range(2):
            p = (x + (i - 0.5) * 1.22, -35.25, 2.59)
            props.place("bell", p, scale=1.22)
            kit.mark("BELL_%s" % (j * 2 + i + 1), (p[0], p[1], 1.54))
    wall(-20.7, -35.25, 9.76, 0.72)
    for x, y in [
        (125, -4.5),
        (125, 6.5),
        (94, -18),
        (130, 8),
        (130, -6),
        (101, 24),
        (-20, -41),
        (-42, -23),
        (70, 77),
        (116, 66),
        (115, 76),
        (43, 37),
        (-14, 41),
        (15, 42),
    ]:
        props.place("pot_plant", (x, y, 0.025), rot=rand(0, tau), scale=1.24)
    for x, y, a in [(87, -15, 0), (85, 16, pi), (112.2, 76, pi / 2), (37, 27, pi / 2), (-41, -27, -pi / 2)]:
        props.place("bench", (x, y, 0.025), a)
        wall(x, y, 1.9, 0.59, 1, a)
    b.emit("Boundary • eaves, gold stupas and bells")


def groundworks():
    b = Shapes()
    path = mat("M_Luang_path_paving", "#968170")
    texture(path, True)
    for i, (x, y, w, d) in enumerate(
        [
            (135, 1, 30, 11),
            (89, -18, 104, 8),
            (89, 18, 104, 8),
            (0, -40, 86, 9),
            (0, 39, 86, 9),
            (41, 6, 7.75, 105),
            (-37.8, 0, 8.1, 77),
            (48, 74, 7, 73),
            (116, 71, 10, 16),
            (143, 51, 6, 71),
            (79, 75, 61, 8),
            (103, -36, 7, 30),
        ]
    ):
        b.box(path, x, y, 0.006 + i * 0.00055, w, d, 0.02)
    for x, y, w, d in [
        (40, -57.5, 7, 7),
        (57, -40, 7, 6),
        (108, -30, 8, 6),
        (70, -34, 7, 7),
        (102, -48, 6, 6),
        (-30, -47, 8, 6),
        (-54, -48, 8, 6),
        (25, 49, 28, 5),
        (-20, 49, 30, 6),
        (58, -28, 13, 6),
        (130, 24, 15, 6),
    ]:
        b.box(mat("M_Luang_grass", "#5e633e"), x, y, 0.003, w, d, 0.044)
    b.emit("Paths • circumambulation and two forecourts")


def markers():
    # Game forward is Blender -Y. Keep waypoints at standing height above the paving.
    for i, key in enumerate(STOPS):
        (x, y, _), aim, _, _ = views[key]
        angle = atan2(aim[0] - x, y - aim[1])
        kit.mark("LANTERN_" + str(i) if i else "SPAWN", (x, y, 0.65 if i else 0.025), rot=angle)
    # Eastbound on the north side of the entrance lane, clear of the gateposts and the kitten's view.
    kit.mark("RIDE_1", (146.75, 4.4, 0.016), rot=pi / 2)
    kit.mark("FX_terrace_swifts", (-10, -40, 0.1), kind="pigeons")
    kit.mark("FX_morning_veil", (-33, 29, 0.28), kind="mist")
    kit.mark("FX_bell_incense", (-19.46, -34.96, 0.83), kind="incense")
    kit.mark("FX_yang", (106, -29, 1.7), kind="fireflies")
    for i, (x, y) in enumerate([(132, -6), (132, 8), (17, -34), (-20, -35), (104, -28), (99, -39)]):
        kit.mark(f"LAMP_walk{i}", (x, y, 2.2), color="#ffb25b", reach=7.0)


def niches():
    b = Shapes()
    for k in range(4):
        b.place(CX, CY, 0, theta + k * pi / 2)
        # A shaded chamber and the seated image well inside it, high above the walk.
        b.box(lac, 0, -15.02, 28.1, 6.86, 0.35, 17.6)
        b.box(umber, 0, -17.7, 19.32, 6.8, 5.88, 1.46)
        b.spin(
            lime,
            (0, -17.25, 20),
            [(2.45, 0), (2.46, 0.61), (2.21, 0.76), (2.05, 1.14), (2.19, 1.24), (2.22, 1.52)],
            18,
        )
        b.ball(gold, 0, -17.26, 22.1, 2.02, 1.24, 0.67, 14, 7)
        b.spin(
            gold,
            (0, -17.21, 22.21),
            [(1.21, 0), (0.95, 1), (1.16, 2.41), (1.13, 2.65), (0.62, 2.98), (0.44, 3.33)],
            16,
        )
        for s in (-1, 1):
            b.pipe(
                gold,
                [
                    (s * 0.92, -17.4, 24.81),
                    (s * 1.38, -17.45, 23.21),
                    (s * 0.98, -18.23, 22.86),
                    (s * 0.03, -18.29, 22.89),
                ],
                [0.37, 0.28, 0.21, 0.18],
                10,
            )
            b.ball(gold, s * 0.72, -17.27, 26.04, 0.125, 0.17, 0.41, 8, 4)
        b.ball(gold, 0, -17.32, 26.14, 0.73, 0.72, 0.91, 14, 8)
        b.spin(
            bronze,
            (0, -17.24, 26.34),
            [(0.76, 0), (0.71, 0.52), (0.43, 0.82), (0.28, 0.96), (0.21, 1.23), (0.012, 1.81)],
        )
        for i in range(29):
            a = -pi / 2 + i * pi / 28
            x, z = sin(a) * 4.38, 32.55 + 5.4 * cos(a) + 1.56 * (1 - abs(sin(a))) ** 4
            b.ball(lime, x, -21.92, z, 0.17, 0.16, 0.24, 7, 4)
        for s in (-1, 1):
            for i in range(10):
                b.box(ash, 4.1 * s, -21.98, 22.09 + i * 0.94, 0.36, 0.18, 0.38)
            b.pipe(
                ash,
                [(s * 4.98, -21.5, 32.25), (s * 5.65, -21.55, 33.36), (s * 5.26, -21.56, 35.59)],
                [0.24, 0.4, 0.01],
            )
    b.emit("Cardinal niches • stucco and gilt")


def offerings():
    b = Shapes()
    fine = Shapes()
    goldleaf = mat("M_tamarind_leaf", "#cd813a", detail="leaf")
    paper = mat("CLOTH_Luang_red", "#b72018")
    # A pair of curving rows of earthen cups draws the walker out of the dark trees.
    for s in (-1, 1):
        for j in range(40):
            t = j / 39
            x = 54 - 23 * t + s * (3.7 + 2.42 * sin(t * pi))
            y = -55 + 20 * t + s * (3.75 + 2.4 * sin(t * pi))
            p = (x + rand(-0.095, 0.095), y + rand(-0.095, 0.095), 0)
            size = rand(0.105, 0.163)
            b.spin(
                clay,
                p,
                [(size * 0.58, 0), (size, 0.082), (size, 0.128), (size * 0.89, 0.135), (size * 0.8, 0.099)],
                9,
            )
            b.spin(wax, p, [(size * 0.78, 0.094), (size * 0.78, 0.112)], 9)
            b.spin(flame, p, [(0.021, 0.107), (0.034, 0.154), (0.004, rand(0.211, 0.275))], 6)
            if j % 6 == 0:
                light("Path • small fires", (x, y, 0.23), "#ff9e47", 9, 0.22)
            for _ in range(4):
                a = rand(0, tau)
                r = rand(0.2, 0.51)
                c = Vector((x + r * cos(a), y + r * sin(a), 0.028))
                v = Vector((cos(a) * 0.147, sin(a) * 0.147, rand(0, 0.025)))
                w = Vector((-sin(a) * 0.054, cos(a) * 0.054, 0.014))
                b.add(
                    pick([goldleaf, umber, leaf[2]]),
                    [c, c + v * 0.5 + w, c + v, c + v * 0.5 - w],
                    [(0, 1, 2, 3)],
                )
    for x, y, R in [(40, -58.4, 3.8), (57, -40, 3.5), (108, -30, 3.6), (70, -34, 3.65), (102, -48, 2.65)]:
        for i in range(31):
            a = rand(0, tau)
            r = rand(0.82, R)
            p = (x + r * cos(a), y + r * sin(a), 0.018)
            props.place("grass", p, a, rand(0.48, 1.32), dense=(i % 3 != 0))
            if i % 6 == 0:
                props.place("rock", p, a, rand(0.21, 0.67))
            if i % 4 == 0:
                props.place("shrub", p, a, rand(0.5, 1.31), dense=True)
    # Pendants are tied to cords, far from all shrines.
    for x, y, z, x1, y1, z1, n in [
        (40, -58.4, 6, 30, -58.7, 8.1, 6),
        (57, -40, 6.4, 60, -48, 4.8, 5),
        (130, -6, 4.9, 146, -6.35, 4.3, 10),
        (130, 8, 4.9, 146, 8.35, 4.3, 10),
        (102, -48, 5, 108, -30, 5.5, 9),
        (108, -30, 4.5, 121, -28, 4.8, 8),
    ]:
        for px, py, h in [(x, y, z), (x1, y1, z1)]:
            b.spin(teak, (px, py, 0), [(0.092, 0), (0.068, h + 0.25)], 8)
            b.spin(gold, (px, py, h + 0.21), [(0.098, 0), (0.114, 0.14), (0.018, 0.34)], 8)
        props.lantern_string((x, y, z), (x1, y1, z1), n)
    for x, y in [(128, -6), (128, 8), (138, -6.2), (138, 8.2), (104, -40), (108, -28)]:
        light("Khom • silk", (x, y, 2.83), "#ff9b46", 125, 0.64)
    light("Viharn • carved door", (131, -10, 14), "#ffcf8a", 8800, 9, (118.8, 1, 7))
    light("Old lacquer", (109, -47, 9), "#ffc986", 2350, 6, (97, -39, 6))
    for x, y in [(79, 83), (75.4, 76), (75.65, 67), (82, 85), (89, 84.5), (91, 84)]:
        props.place("bamboo", (x, y, 0.025), rand(0, tau), 1.29)
        for i in range(4):
            props.place(
                "shrub",
                (x + rand(-1.1, 1.1), y + rand(-0.51, 0.38), 0.025),
                rand(0, tau),
                rand(1, 2.35),
                dense=True,
            )
    # Leaves on the verge and the long glint off scattered petals.
    for x, y in [(112, 67), (111, 75), (-19, -37), (99, -41), (40, -54), (105, -29), (130, -5), (130, 7)]:
        for i in range(95):
            a = rand(0, tau)
            r = rand(0.15, 3.41)
            p = Vector((x + r * cos(a), y + r * sin(a), 0.027))
            u = Vector((cos(a), sin(a), 0.12)) * rand(0.054, 0.17)
            v = Vector((-0.04 * sin(a), 0.04 * cos(a), 0.006))
            fine.add(
                pick((paper, goldleaf, leaf[2], ivory)),
                [p, p + u * 0.56 + v, p + u, p + u * 0.56 - v],
                [(0, 1, 2, 3)],
            )
    # Swifts seen in silhouette across the gap to the west, drawn as two swept wings.
    for i in range(17):
        x = rand(-31, -9)
        y = rand(-30, -22)
        z = 28 + sin(0.14 * x) * 3.8 + rand(-3.6, 6.2)
        fine.place(x, y, z, rand(0.14, 1.52))
        length = rand(0.64, 1.23)
        rise = rand(-0.1, 0.43)
        for s in (-1, 1):
            fine.add(
                charcoal,
                [
                    (0, 0.16, 0),
                    (s * 0.58 * length, 0.17, 0.21),
                    (s * length, -0.16, rise),
                    (s * 0.55 * length, -0.02, 0.11),
                    (0, -0.27, -0.03),
                ],
                [(0, 1, 3, 4), (1, 2, 3)],
            )
    fine.emit("Cloud of petals • swifts", "Beauty")
    b.emit("Khom cords and earthen cups")


def firelight():
    fine = Shapes()
    light("Great hall • doors", (110, 1, 5.2), "#ffbc74", 1450, 3.0)
    light("Great hall • colonnade", (85, 1, 5.9), "#ffc280", 2200, 3.0)
    light("Great hall • gilding", (62, 1, 5.1), "#ffd18a", 1180, 3.0)
    light("Ho Kham • east", (145, 86.9, 6.5), "#ffcd83", 1550, 4.2, (140, 90, 6))
    light("Ho Kham • teak", (131, 90.3, 4), "#ffc380", 480, 1.5)
    light("Bell • reflected sky", (-16, -40, 3.35), "#c0dbff", 75, 2.4, (-20, -38.5, 0.4))
    # Moonlight grazes the leaves, while the warm reflection climbs the trunk.
    light("Pond • moon", (88, 85, 16), "#87b5ff", 4800, 6, (92, 73, 8))
    light("Pond • lilies", (109, 71, 7), "#8da9f5", 1080, 6, (101, 71, 0))
    light("Pond • roots", (95, 72, 1.1), "#ffb549", 195, 1.3, (92, 73, 4))
    light("Pond • canopy", (98, 72, 4.4), "#ffa344", 750, 4, (94, 73, 9))
    light("Pond • back edge", (81, 78, 5.2), "#729de0", 1020, 4, (78, 74, 4))
    for o in kit.coll("Beauty").objects:
        if o.type == "LIGHT" and o.name.startswith("Pond"):
            o.visible_glossy = False
    for i in range(123):
        a = rand(0, tau)
        r = rand(4, 8.7)
        x, y, z = 92 + r * cos(a), 72.8 + r * sin(a), rand(0.46, 7.51)
        q = rand(0.009, 0.027)
        fine.ball(pick((flame, wax)), x, y, z, q, q, q, 5, 3)
    # A few warm flecks of melted wax and fresh marigolds surrounding the bell stands.
    flower = mat("M_Marigold", "#ffa819")
    for x, y in [
        (-25.6, -35.8),
        (-20.1, -35.8),
        (-15.66, -35.81),
        (101.3, -42.97),
        (107, -28.6),
        (-23.5, -36.46),
        (43, -54.4),
        (53, -45.4),
        (130, 7),
        (130, -5),
    ]:
        for j in range(5):
            a = rand(0, tau)
            p = (x + rand(-0.52, 0.52), y + rand(-0.44, 0.45), 0)
            fine.spin(clay, p, [(0.075, 0), (0.125, 0.061), (0.12, 0.117)], 10)
            fine.spin(wax, p, [(0.112, 0.11), (0.112, 0.118)], 10)
            fine.spin(flame, p, [(0.025, 0.11), (0.036, 0.164), (0.001, rand(0.231, 0.313))], 7)
            for i in range(10):
                r = rand(0.115, 0.32)
                fine.ball(
                    pick((flower, ivory)),
                    p[0] + r * cos(i * 2.4),
                    p[1] + r * sin(i * 2.4),
                    0.035,
                    0.046,
                    0.046,
                    0.035,
                    6,
                    3,
                )
        light("Clay lamps", (x, y, 0.31), "#ff9234", 15, 0.28)
    for x, y, a in [(-25.81, -34.2, 1), (-15, -34.3, 0.43), (128, -7, -0.51), (128, 9, 0.04)]:
        props.place("umbrella", (x, y, 0.025), a, 1.16, dense=True)
    for x, y in [(-22, -35.8), (-24, -35.7), (-19.86, -36)]:
        props.place("basket", (x, y, 0.025), rand(0, tau), 0.83, dense=True)
        for i in range(38):
            v = rand(0, tau)
            r = rand(0.05, 0.27)
            fine.ball(
                pick((flower, flower, ivory)),
                x + cos(v) * r,
                y + sin(v) * r,
                0.29 - 0.27 * r,
                0.036,
                0.036,
                0.031,
                7,
                4,
            )
    fine.emit("After the offering • jasmine and marigold", "Beauty")


def beside_the_stair():
    """A pause on the public path, looking northwest towards the south stair."""
    bx, by, angle = 22.25, -39.67, -2.03
    props.place("bench", (bx, by, 0.018), angle)
    wall(bx, by, 1.9, 0.66, 1, angle)
    b = Shapes()
    b.place(bx, by, 0.018, angle)
    cane = mat("M_broom_bamboo", "#daa65a")
    # A fan of bound grass rests against the end of the bench.
    b.pipe(cane, [(1.15, -0.16, 0.3), (0.95, 0.04, 0.74), (0.59, 0.38, 1.57)], 0.025)
    for i in range(35):
        u = (i - 17) / 17
        b.pipe(
            cane if i % 3 else sienna,
            [(1.14 + 0.032 * u, -0.15, 0.34), (1.23 + 0.12 * u, -0.22, 0.14), (1.27 + 0.24 * u, -0.28, 0.006)],
            [0.01, 0.012, 0.007],
            5,
        )
    b.pipe(lac, [(1.155, -0.17, 0.298), (1.12, -0.135, 0.38)], [0.053, 0.044])
    hair = mat("M_black_hair", "#281911")
    skin = mat("M_hands", "#bf7f5d")
    cotton = mat("M_cotton", "#faebcb", detail="cloth")
    indigo = mat("M_dyed_indigo", "#365377", detail="cloth")
    madder = mat("M_madder", "#a43728", detail="cloth")
    # Anonymous silhouettes are picture-only. The path stays open to the kitten.
    for woman, x, y, turn in [(True, 18.25, -41.24, 1.06), (False, 19.06, -40.78, 1.29)]:
        b.place(x, y, 0.018, turn)
        rise = 0 if woman else 0.115
        cloth = cotton if woman else indigo
        for side in (-1, 1):
            foot = side * (0.043 if woman else -0.093)
            b.ball(blackwood, side * 0.117, foot + 0.036, 0.045, 0.066, 0.139, 0.045)
            b.pipe(
                skin if woman else ash,
                [(side * 0.117, foot, 0.065), (side * 0.116, foot, 0.465), (side * 0.094, 0, 0.87 + rise)],
                [0.049 if woman else 0.084, 0.085, 0.108],
            )
            elbow = (side * 0.251, 0.015, 1.069 + rise)
            hand = (side * 0.094, 0.233, 1.258 + rise) if woman else (side * 0.247, 0.116, 0.808 + rise)
            b.pipe(
                cloth,
                [(side * 0.161, 0, 1.297 + rise), elbow, Vector(elbow).lerp(Vector(hand), 0.56)],
                [0.091, 0.076, 0.063],
            )
            b.pipe(skin, [elbow, hand], [0.057, 0.037])
            b.ball(skin, *hand, 0.045, 0.05, 0.075)
        if woman:
            b.spin(madder, (0, 0, 0), [(0.196, 0.151), (0.173, 0.51), (0.198, 0.8), (0.143, 0.94)], 16)
            for z in (0.178, 0.226, 0.254):
                b.spin(cane, (0, 0, z), [(0.197, 0), (0.196, 0.012)], 16)
        b.skin(
            cloth,
            [
                [(w * u, d * v, z + rise) for u, v in circle(14)]
                for z, w, d in [
                    (0.818, 0.212, 0.165),
                    (1.039, 0.168, 0.129),
                    (1.27, 0.219, 0.136),
                    (1.342, 0.164, 0.083),
                    (1.36, 0.083, 0.075),
                ]
            ],
            True,
        )
        b.spin(skin, (0, 0, 1.309 + rise), [(0.069, 0), (0.059, 0.164)])
        b.ball(skin, 0, 0.027, 1.5 + rise, 0.092, 0.105, 0.135)
        b.ball(hair, 0, -0.01, 1.538 + rise, 0.107, 0.11, 0.122)
        if woman:
            b.ball(hair, 0, -0.089, 1.589, 0.076, 0.084, 0.084)
            b.pipe(cane, [(-0.091, -0.102, 1.559), (0.117, -0.102, 1.641)], 0.012)
        else:
            b.pipe(cane, [(-0.131, -0.023, 1.46), (-0.07, -0.14, 1.345), (0.211, -0.136, 0.993)], 0.021)
            b.ball(teak, 0.199, -0.093, 0.941, 0.113, 0.115, 0.153)
    b.emit("Two visitors and a grass broom", "Beauty")
    light("Last light • shawl", (15.1, -42, 4.8), "#ffcf8e", 605, 3.4, (18.6, -41, 1.2))


def validate_walk():
    """Flood a half-metre grid of clearances from the gate. Treat the steps as blocked."""
    from collections import deque

    import numpy as np

    x0, y0, x1, y1 = site["cut"]
    x, y = np.meshgrid(np.arange(x0, x1, 0.5), np.arange(y0, y1, 0.5))
    closed = np.zeros(x.shape, dtype=bool)
    for o in kit.coll("Collide").objects:
        if not o.name.startswith("COL_WALL"):
            continue
        dx, dy = x - o.location.x, y - o.location.y
        c, s = cos(o.rotation_euler.z), sin(o.rotation_euler.z)
        closed |= (np.abs(dx * c + dy * s) < o.dimensions.x / 2 + 0.36) & (
            np.abs(-dx * s + dy * c) < o.dimensions.y / 2 + 0.36
        )

    def grid(u, v):
        return round(2 * (v - y0)), round(2 * (u - x0))

    start = grid(*bpy.data.objects["SPAWN"].location.xy)
    assert not closed[start]
    reached = {start}
    queue = deque([start])
    while queue:
        j, i = queue.popleft()
        for a, b in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)):
            if (
                0 <= a < closed.shape[0]
                and 0 <= b < closed.shape[1]
                and not closed[a, b]
                and (a, b) not in reached
            ):
                reached.add((a, b))
                queue.append((a, b))
    route = [tuple(bpy.data.objects["LANTERN_" + str(i)].location.xy) for i in range(1, 6)]
    route += [(-40, 0), (0, 39), (42, 0), (0, -42), (144, 90), (88, 62), (76.5, 79), (76.5, 68)]
    missed = [p for p in route if grid(*p) not in reached]
    print("WALK", len(route), "targets, unreachable:", missed, flush=True)
    if missed:
        raise ValueError("Walk blocked")


def patina():
    fine = Shapes()
    for k in range(4):
        fine.place(CX, CY, 0, theta + k * pi / 2)
        for side in (-1, 1):
            x = 4.28 * side
            for j in range(-2, 3):
                xx = x + j * 0.92
                h = 6.91 - abs(j) * 0.61
                # Repeated belly scutes and recurved clouds on the crest.
                for n in range(11):
                    p = n / 11
                    z = 3.15 + p * (h - 3.77)
                    y = -37.1 + p * 0.56
                    fine.pipe(
                        ash,
                        [(xx - 0.27, y + 0.08, z), (xx, y - 0.08, z - 0.11), (xx + 0.27, y + 0.08, z)],
                        0.048,
                        5,
                    )
                fine.ball(lac, xx, -37.38, h - 0.16, 0.32, 0.445, 0.102, 9, 4)
                fine.pipe(
                    lime,
                    [(xx, -36.98, h + 0.14), (xx, -37.44, h + 0.19), (xx, -37.69, h + 0.36)],
                    [0.39, 0.24, 0.052],
                    8,
                )
                for u in (-1, 1):
                    fine.pipe(
                        lime,
                        [
                            (xx + 0.31 * u, -36.85, h + 0.01),
                            (xx + 0.4 * u, -36.51, h + 0.53),
                            (xx + 0.16 * u, -36.31, h + 0.97),
                            (xx, -35.89, h + 1.41),
                            (xx, -36.11, h + 1.57),
                        ],
                        [0.11, 0.105, 0.095, 0.061, 0.01],
                        6,
                    )
                    for n in range(5):
                        fine.ball(ivory, xx + u * 0.27, -37.14 - n * 0.095, h - 0.11, 0.04, 0.038, 0.083, 6, 3)
    # Loops of individual jasmine buds and the layered petals of calendula.
    for x, y in [(-22, -35.8), (-24, -35.7), (-19.86, -36)]:
        fine.place(x, y, 0)
        for i in range(62):
            a = i * 0.106
            fine.ball(
                ivory, 0.299 * cos(a), 0.299 * sin(a), 0.32 + 0.095 * sin(3 * a), 0.026, 0.026, 0.032, 6, 3
            )
        for i in range(16):
            a = 2.41 * i
            r = sqrt(i) * 0.056
            x1, y1, z1 = r * cos(a), r * sin(a), 0.43 - r * 0.32
            for j in range(9):
                v = j * tau / 9
                fine.ball(
                    bpy.data.materials["M_Marigold"],
                    x1 + 0.038 * cos(v),
                    y1 + 0.038 * sin(v),
                    z1 + rand(-0.01, 0.013),
                    0.025,
                    0.025,
                    0.035,
                    5,
                    3,
                )
            fine.ball(bronze, x1, y1, z1 + 0.018, 0.021, 0.021, 0.026, 5, 3)
    fine.place()
    for i in range(430):
        x, y = rand(36, 59), rand(-59, -37)
        a = rand(0, tau)
        c = Vector((x, y, 0.024 if (37.125 < x < 44.875 or -44.5 < y < -35.5 and x < 43) else 0.002))
        v = Vector((cos(a), sin(a), rand(0.025, 0.117))) * rand(0.08, 0.22)
        w = Vector((-sin(a), cos(a), 0.12)) * 0.04
        fine.add(
            pick((leaf[2], bpy.data.materials["M_tamarind_leaf"], umber)),
            [c, c + v * 0.5 + w, c + v, c + v * 0.5 - w],
            [(0, 1, 2, 3)],
        )
    fine.emit("Scutes and garlands", "Beauty")
    # Airy stems in the joint where the broken bell catches the last light.
    for x, y in [(-7, -12), (5.5, -13), (8, -10.6), (-12, -4.3), (-12.1, -3.8)]:
        props.place("shrub", local(x, y, 41.14), rot=rand(0, tau), scale=0.95, dense=True)
    for x, y, z, r in [
        (41.5, -55.1, 6.78, 1.45),
        (42.15, -54.55, 6.41, 1.17),
        (54.9, -42.99, 7.35, 1.42),
        (55.58, -43.62, 6.8, 1.16),
    ]:
        # Cords attach to branches with a forked, rising limb.
        left = x < 50
        root = (40, -58.4, 6.98) if left else (57, -40, 8.13)
        p = (x, y, z + 2.23)
        arm = Shapes()
        arm.pipe(bark, [root, ((x + root[0]) / 2, (y + root[1]) / 2, z + 1.41), p], [0.18, 0.12, 0.056])
        arm.pipe(teak, [p, (x, y, z)], 0.012, 5)
        arm.emit("Khom support", "Beauty")
        props.place("lantern_octagon" if r > 1.3 else "lantern_round", (x, y, z), rand(0, tau), r, dense=True)
    light("Canopy edge", (43, -55, 6), "#ffae52", 135, 0.47)
    light("Canopy rim", (55, -43, 7), "#ffae52", 135, 0.47)


def build_zone():
    x0, y0, x1, y1 = site["cut"]
    kit.box("Courtyard", (x1 - x0, y1 - y0, 0.24), ((x1 + x0) / 2, (y1 + y0) / 2, -0.12), paving)
    kit.collide("FLOOR", (x1 - x0, y1 - y0, 0.25), ((x1 + x0) / 2, (y1 + y0) / 2, -0.1))
    for m in (brick, umber, sienna, soot, paving):
        texture(m, m == paving)
    gardens()
    living_quarters()
    groundworks()
    precinct()
    markers()
    sanctuary()
    lamps()
    weather()
    washes()
    niches()
    offerings()
    firelight()
    beside_the_stair()
    patina()
    stone.emit("Luang • terraces and the broken bell")
    art.emit("A thousand wicks")


views = {"hero": ((57, -59, 1.3), (0, -2, 24), 21, "dusk")}


views.update(
    {
        "spawn": ((145, 1, 0.625), (116, 1, 7.9), 23, "dusk"),
        "pond": ((111, 68, 1.72), (92, 73, 2.66), 22, "night"),
        "south": ((17, -42, 0.625), (7, -24, 8.4), 18, "dusk"),
        "yang": ((103, -23, 0.625), (105.1, -31, 4.05), 19, "dusk"),
        "bells": ((-22, -39, 0.625), (-20.5, -35, 1.47), 20, "dusk"),
        "pillar": ((105, -39, 0.625), (94, -39, 4.8), 16, "dusk"),
        "bank": ((111, 70, 0.625), (92, 73, 2.98), 22, "night"),
        "cat": ((-16.54, -39.94, 0.585), (-21.32, -36.25, 0.85), 39, "dusk"),
        "teak": ((144.75, 89, 1.4), (140, 90.3, 4.12), 12, "dusk"),
    }
)


CARDS = ("hero", "cat", "pond")
STOPS = ("spawn", "south", "yang", "bells", "pillar", "bank")


def kitten_at_bells(camera):
    """Pose only the postcard instance. See kitten/README.md for the rig axes."""
    cat = (-19.67, -38.47, 0.025)
    assert 3 <= (Vector(cat) - Vector(camera)).length <= 6
    kit.kitten(cat, heading=1.83)
    arm = bpy.data.objects["KittenRig"]
    arm.animation_data.action = None
    yaw, pitch = radians(-32), radians(6.5)
    for name, share in (("neck.01", 0.3), ("ctrl_head", 0.7)):
        pose = arm.pose.bones[name]
        basis = pose.bone.matrix_local.to_3x3()
        turn = Matrix.Rotation(yaw * share, 3, "Z") @ Matrix.Rotation(-pitch * share, 3, "X")
        pose.matrix_basis = (basis.transposed() @ turn @ basis).to_4x4()
    face = (-19.36, -38.54, 0.585)
    light("Bells • warm silk", (-17.72, -38.19, 1.77), "#ffd1a1", 125, 1.4, face)
    light("Bells • fur rim", (-20.97, -38.82, 1.76), "#ffc683", 235, 0.74, face)


def picture(name, view, final=False):
    for o in list(kit.coll("Stage").objects):
        if o.name.startswith("KittenHere"):
            bpy.data.objects.remove(o)
    loc, aim, lens, mood = views[view]
    if final or view == "cat":
        kit.stage(mood)
    if final:
        # Reserve a few seconds of the 90 second postcard slot for denoising and PNG output.
        cycles = bpy.context.scene.cycles
        cycles.use_adaptive_sampling = True
        cycles.adaptive_threshold = 0.043
        cycles.adaptive_min_samples = 8
        cycles.max_bounces = 5
        cycles.diffuse_bounces = 2
        cycles.glossy_bounces = 3
        cycles.time_limit = 80
    if view == "cat":
        kitten_at_bells(loc)
    kit.shot(
        name,
        loc,
        aim,
        lens,
        mood=mood,
        samples=160 if final else 10,
        size=(1920, 1080) if final else (960, 540),
    )


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    command = args[0] if args else "build"
    if command in ("postcard", "verify"):
        kit.reopen("chediluang")
    else:
        import halls
        import pond

        build_zone()
        halls.build(site)
        pond.build(site)
        bpy.context.view_layer.update()
        validate_walk()
        # The runtime builds a BVH for each collision mesh. Preserve individual ramps
        # and let one BVH handle the many disjoint walls of the monastery.
        walls = [o for o in kit.coll("Collide").objects if o.name.startswith("COL_WALL")]
        kit.join(walls, "COL_WALL_precinct")
        lines = [o for o in kit.coll("Scene").objects if o.name.startswith("Festoon")]
        if len(lines) > 1:
            kit.join(lines, "Hemp • lantern cords")
        bpy.context.view_layer.update()
        if command == "check":
            kit.paint(vary=0.12)
            kit.check()
        elif command in ("build", "export"):
            info = kit.finish(bake=command == "build", vary=0.12)
            if info["broken"]:
                raise RuntimeError(info["broken"])
        else:
            raise ValueError(f"Unknown command {command!r}")
    if command == "postcard":
        for n in map(int, args[1:]):
            picture(f"card-{n}", CARDS[n - 1], final=True)
    elif command == "verify":
        for key in args[1:] or STOPS:
            i = STOPS.index(key)
            picture(f"check-lantern-{i}" if i else "check-spawn", key)
    elif command in ("check", "export"):
        for view in args[2:]:
            picture(f"{args[1]}-{view}", view)


if __name__ == "__main__":
    main()
