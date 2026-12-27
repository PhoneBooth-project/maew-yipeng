"""Yai Sri • Chiang Mai at lantern time. Metres, Z up, facing -Y.
The mesh sweeps, smile rig and packing routines follow Yai Sai's build.
Use blender -b --factory-startup --python build.py -- check 1 / export.
"""

import json
import math
import struct
import sys
import zlib
from itertools import pairwise
from math import cos, pi, sin, sqrt
from math import radians as deg
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "lib"))
sys.dont_write_bytecode = True
import kit

V = Vector
I = Matrix.Identity(3)
X, Y, Z = [V(v) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]


def rot(angle, axis):
    return Matrix.Rotation(deg(angle), 3, axis)


def rgb(h):
    return np.array(list(bytes.fromhex(h)), dtype=float)


# One atlas for both materials, including the woven face of the fan.
atlas = np.zeros((1024, 1024, 3), np.uint8)
palette = {}


def swatch(h):
    k = palette.setdefault(h, len(palette))
    x, y = 16 + 32 * (k % 32), 944 + 32 * (k // 32)
    assert y < 1024
    atlas[y - 16 : y + 16, x - 16 : x + 16] = rgb(h)
    return (x, y)


def polygon(path, colour):
    pts = np.array(path)
    x, y = pts.T
    x1, y1 = np.roll(pts, 1, axis=0).T
    c = rgb(colour)
    for j in range(max(0, math.floor(min(y))), min(1024, math.ceil(max(y)))):
        hit = (y <= j) != (y1 <= j)
        xs = sorted(x[hit] + (j - y[hit]) * (x1 - x)[hit] / (y1 - y)[hit])
        for a, b in zip(xs[::2], xs[1::2]):
            atlas[j, max(0, round(a)) : max(0, round(b))] = c


def save_atlas():
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    content = b"".join(b"\x00" + row.tobytes() for row in atlas[::-1])
    p = HERE / "scratch" / "weave.png"
    p.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">2I5B", 1024, 1024, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(content, 8))
        + chunk(b"IEND", b"")
    )
    image = bpy.data.images.load(str(p))
    image.pack()
    return image


# Sweep a ring grid. All weights are assigned when a section is cut, including
# the independently moving sides of the skirt.
verts, faces, uvs, weights = [], [], [], []
bones = {}


def bone(name, p, parent=None, length=0.05):
    bones[name] = (V(p), parent, length)
    return name


def ringgrid(rows, groups, colour, uv=None, *, closed=True, cap=True, flip=False):
    start = len(verts)
    n = len(rows[0])
    mono = swatch(colour)
    for row, g in zip(rows, groups):
        verts.extend(tuple(p) for p in row)
        weights.extend([g if isinstance(g, dict) else {g: 1.0}] * len(row))

    def face(indices, coords=None):
        faces.append(tuple(reversed(indices)) if flip else tuple(indices))
        uvs.extend((list(reversed(coords)) if flip else list(coords)) if coords else [mono] * len(indices))

    for i in range(len(rows) - 1):
        for j in range(n if closed else n - 1):
            a, b = start + i * n + j, start + i * n + (j + 1) % n
            face(
                (a, b, b + n, a + n),
                [uv(k, l) for k, l in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))] if uv else None,
            )
    if cap:
        face(range(start + n - 1, start - 1, -1))
        face(range(start + n * (len(rows) - 1), start + n * len(rows)))


def loft(profiles, group, col, n=20, *, uv=None, centre=(0, 0, 0), mat=I):
    rows = []
    for p in profiles:
        z, rx, ry, x, y = (list(p) + [0, 0])[:5]
        rows.append(
            [
                V(centre) + mat @ V((x + rx * sin(t), y - ry * cos(t), z))
                for t in np.arange(n) * 2 * pi / n - pi
            ]
        )
    ringgrid(rows, group if isinstance(group, list) else [group] * len(rows), col, uv)


def oval(p, r, g, col, n=12, m=8, mat=I, uv=None):
    rx, ry, rz = r
    loft(
        [(rz * sin(a), rx * cos(a), ry * cos(a)) for a in np.linspace(-1.545, 1.545, m + 1)],
        g,
        col,
        n,
        centre=p,
        mat=mat,
        uv=uv,
    )


def interpolate(points, steps):
    q = [V(p) for p in points]
    path = []
    for i in range(len(q) - 1):
        a, b, c, d = q[max(i - 1, 0)], q[i], q[i + 1], q[min(i + 2, len(q) - 1)]
        for j in range(steps):
            t = j / steps
            path.append(
                b + 0.5 * t * ((c - a) + t * ((2 * a - 5 * b + 4 * c - d) + t * (3 * b - a - 3 * c + d)))
            )
    return path + [q[-1]]


def tube(points, r, g, col, n=7, steps=2, *, axis=None, aspect=1):
    if isinstance(r, (float, int)):
        r = [r] * len(points)
    path = interpolate([(*p, s) for p, s in zip(points, r)], steps)
    rows = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).xyz.normalized()
        if axis is None:
            axis = t.orthogonal()
        u = t.cross(axis).normalized()
        v = u.cross(t)
        axis = v
        rows.append(
            [p.xyz + max(0.0001, p.w) * (cos(a) * v + sin(a) * u * aspect) for a in np.arange(n) * 2 * pi / n]
        )
    ringgrid(rows, [g] * len(rows), col)


def hoop(p, r, wire, axis, g, col, n=20, seg=6):
    u = axis.orthogonal().normalized()
    v = axis.cross(u).normalized()
    tube(
        [V(p) + r * (u * cos(t) + v * sin(t)) for t in np.arange(n + 1) * 2 * pi / n],
        wire,
        g,
        col,
        seg,
        1,
        axis=axis,
    )


skin, rose, lip, ink = "d58a60", "ba6349", "a02d42", "462535"
gold, honey, gilt = "ffca55", "c67425", "ffeb9a"
silver, ash, pearl = "bdb9b7", "77747e", "e9e5dc"
plum, violet, ruby = "47144c", "682078", "bf1643"
hips, head = "hips", "head"


def paint():
    # A pair of cubic sides makes one pointed petal. Set five into a lotus
    # and carry the outer pair on a curling stem to the next repeat.
    def petal(x, y, length, width, angle, h):
        a = deg(angle)
        path = []
        for s in (-1, 1):
            for t in np.linspace(0, 1, 12)[::s]:
                v = length * (t * t * (3 - 2 * t) + 0.65 * t * (1 - t) * (1 - 2 * t))
                u = s * width * 4 * t * (1 - t) * (1.23 - 0.55 * t)
                path.append((x + u * cos(a) + v * sin(a), y + v * cos(a) - u * sin(a)))
        polygon(path, h)

    def diamond(x, y, w, h, c):
        polygon([(x - w, y), (x, y + h), (x + w, y), (x, y - h)], c)

    v, u = np.mgrid[:240, :1024]
    atlas[:240] = rgb("621c74") + (7 * np.sin(v * 0.11) + 4 * np.cos(u * 0.042))[..., None]
    for x in range(0, 1025, 128):
        for s in (-1, 1):
            for dx, dy, length, width, angle in [
                (2, 64, 68, 11, 50),
                (4, 66, 58, 10, 72),
                (2, 65, 85, 14, 26),
                (0, 66, 103, 16, 0),
            ]:
                petal(x + dx * s, dy, length, width, s * angle, "fbc15a")
                petal(x + dx * s, dy + 6, length * 0.77, width * 0.52, s * angle, "b25730")
                petal(x + dx * s, dy + 8, length * 0.6, width * 0.25, s * angle, "ffe692")
            petal(x + s * 62, 117, 56, 10, -27 * s, "ffce65")
            petal(x + s * 62, 113, 63, 3, 0, "e3933d")
            petal(x + s * 56, 59, 41, 8, -83 * s, "f6ab42")
        diamond(x + 64, 178, 6, 9, gilt)
        diamond(x, 58, 12, 8, gilt)
    for y in [0, 200]:
        for a, b, c in [(0, 40, "f9b84b"), (6, 34, "9f4c30"), (9, 31, "7c274e")]:
            atlas[y + a : y + b] = rgb(c)
        for x in range(0, 1025, 32):
            diamond(x, y + 20, 14, 10, gold)
            diamond(x, y + 20, 6, 5, "a0482e")
            diamond(x + 16, y + 20, 3, 4, gilt)
    v, u = np.mgrid[:380, :1024]
    brocade = atlas[240:620]
    brocade[:] = rgb("921937") + (7 * np.sin(u * 0.19) + 3 * np.cos(1.7 * v))[..., None]
    for j in range(10):
        x = abs((u + j % 2 * 32 + 32) % 64 - 32)
        y = abs(v - j * 42 - 28)
        d = x // 3 * 3 + y // 3 * 1.95
        for r, h in [
            (23, "ae422e"),
            (20, "edab46"),
            (17, "791531"),
            (14, "e69a38"),
            (11, "1d6947"),
            (4, "ffda77"),
        ]:
            brocade[d < r] = rgb(h)
    for a, b, c in [(0, 20, gold), (5, 8, honey), (10, 15, "8c2b2f"), (22, 25, gold)]:
        brocade[a:b] = rgb(c)
    # Crossed strips of palm-leaf, with a darker turn under the next strip.
    v, u = np.mgrid[:285, :400]
    a, b = (u + v) // 10, (u - v) // 10
    k = np.where((a + b) % 2, (u + v) % 10, (u - v) % 10)
    tint = np.where(k < 2, -55, np.where(k < 4, 23, 0)) + np.sin(a * 3 + b) * 13
    atlas[628:913, 624:] = np.clip(rgb("efba68") + tint[..., None], 0, 255)
    # Wrapped red and straw chevrons at the edge of the leaf.
    radial = np.hypot(u - 196, v - 142)
    fan_silk = atlas[628:913, 624:]
    fan_silk[abs(radial - 117) < 2.7] = rgb("af582a")
    fan_silk[abs(radial - 111) < 1.7] = rgb("ffc860")
    fan_silk[(abs(radial - 104) < 3.6) & (np.cos(28 * np.arctan2(v - 142, u - 196)) > -0.14)] = rgb("b15c30")
    for i in range(8):
        petal(820, 770, 44, 8, i * 45, "b76538")
        petal(820, 770, 35, 4, i * 45, "fdd67f")
    diamond(820, 770, 9, 9, "9e4431")
    v, u = np.mgrid[:285, :620]

    def dab(x, y, w, h):
        return np.exp(-(((abs(u - 310) - x) / w) ** 2) - ((v - y) / h) ** 2)

    face = (
        rgb("df986c")
        + dab(56, 86, 23, 22)[..., None] * [13, -53, -23]
        - dab(0, 191, 120, 22)[..., None] * [23, 26, 20]
    )
    for x, y, r in [
        (67, 92, 1.6),
        (57, 86, 1.3),
        (70, 86, 2),
        (50, 93, 1.1),
        (76, 101, 1.8),
        (52, 81, 1.3),
        (42, 153, 1.3),
    ]:
        face -= dab(x, y, r, r * 1.15)[..., None] * [53, 55, 37]
    atlas[628:913, :620] = np.clip(face, 0, 255)


face_profile = [
    (1.207, 0.021, 0.032, 0, -0.047),
    (1.217, 0.065, 0.086, 0, -0.048),
    (1.239, 0.115, 0.124, 0, -0.04),
    (1.275, 0.151, 0.147, 0, -0.03),
    (1.318, 0.174, 0.157, 0, -0.022),
    (1.353, 0.177, 0.158, 0, -0.018),
    (1.39, 0.171, 0.158, 0, -0.016),
    (1.44, 0.173, 0.16, 0, -0.012),
    (1.49, 0.167, 0.153, 0, -0.003),
    (1.536, 0.13, 0.127),
    (1.57, 0.078, 0.09),
    (1.58, 0.01, 0.015),
]


def front(x, z):
    for a, b in pairwise(face_profile):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            w, d, y = [a[k] * (1 - t) + b[k] * t for k in (1, 2, 4)]
            return V((x, y - d * sqrt(max(0.001, 1 - (x / w) ** 2)), z))
    raise ValueError(z)


def features():
    start_face = len(verts)
    loft(
        face_profile,
        head,
        skin,
        48,
        uv=lambda i, j: (8 + j * 604 / 48, 635 + 270 * (face_profile[i][0] - 1.207) / 0.373),
    )

    def line(coords, r, h, offset=0.003):
        tube([front(x, z) - Y * offset for x, z in coords], r, head, h, 5, 2)

    for s in (-1, 1):
        # Soft almond-shaped eyes and an upswept lash. Catchlights are geometry,
        # so the expression survives a flat game shader.
        pivot = front(s * 0.066, 1.358)
        mat = rot(s * 21, "Z")

        def eye(x, y, z, r, h, n=14, pivot=pivot, mat=mat, s=s):
            oval(pivot + mat @ V((x * s, y, z * 0.65)), (r[0] * 0.94, r[1], r[2] * 0.63), head, h, n, 6, mat)

        eye(0, 0.002, 0, (0.041, 0.014, 0.026), "fff0d9", 20)
        eye(-0.006, -0.009, 0.001, (0.024, 0.007, 0.025), "50252a", 18)
        eye(-0.006, -0.012, -0.003, (0.02, 0.005, 0.019), "a45124", 16)
        eye(-0.006, -0.016, 0.003, (0.015, 0.003, 0.018), "2e1823", 16)
        eye(-0.006 - 0.007 * s, -0.019, 0.011, (0.006, 0.002, 0.006), "fffaff", 10)
        eye(-0.006 + 0.008 * s, -0.018, -0.01, (0.003, 0.001, 0.003), "ffda90", 8)
        tube(
            [
                pivot + mat @ V((x * s * 0.94, y, z * 0.64))
                for x, y, z in [
                    (-0.039, -0.004, 0),
                    (-0.025, -0.011, 0.019),
                    (-0.003, -0.012, 0.026),
                    (0.023, -0.01, 0.021),
                    (0.041, -0.004, 0.008),
                    (0.05, -0.002, 0.014),
                ]
            ],
            [0.0004, 0.0028, 0.0038, 0.0045, 0.0035, 0.0003],
            head,
            ink,
            6,
            3,
        )

        def mirror(coords, s=s):
            return [(x * s, z) for x, z in coords]

        line(
            mirror(
                [(0.027, 1.399), (0.047, 1.407), (0.077, 1.405 + s * 0.003), (0.096, 1.402), (0.114, 1.392)]
            ),
            [0.001, 0.006, 0.006, 0.004, 0.0005],
            "704845",
        )
        for j in range(2):
            line(
                mirror([(0.109, 1.35 - j * 0.009), (0.117, 1.352 - j * 0.011), (0.127, 1.351 - j * 0.014)]),
                [0.0003, 0.0016, 0.0002],
                "bf5e4c",
                0.001,
            )
        line(
            mirror([(0.033, 1.334), (0.051, 1.327), (0.076, 1.325), (0.091, 1.329)]),
            [0.0002, 0.0014, 0.0015, 0.0002],
            "c36653",
            0.001,
        )
        line(
            mirror([(0.06, 1.294), (0.065, 1.288), (0.064, 1.28)]), [0.0002, 0.0017, 0.0002], "c7674f", 0.001
        )
        line(
            mirror([(0.028, 1.32), (0.049, 1.305), (0.065, 1.281), (0.063, 1.261)]),
            [0.0002, 0.0016, 0.002, 0.0002],
            "a45540",
            0.001,
        )
        line(
            mirror([(0.074, 1.286), (0.078, 1.271), (0.072, 1.253)]),
            [0.0002, 0.0013, 0.0002],
            "b9694c",
            0.001,
        )
        oval((0.168 * s, -0.01, 1.333), (0.031, 0.019, 0.044), head, skin)
        oval((0.174 * s, -0.028, 1.334), (0.017, 0.006, 0.028), head, rose)
        g = bone("blossom." + ("L" if s > 0 else "R"), (s * 0.174, -0.035, 1.312), head)
        p = V((s * 0.177, -0.05, 1.295))
        tube([(s * 0.169, -0.03, 1.317), (s * 0.174, -0.044, 1.316), p], 0.004, g, gold, 6, 2)
        for a in np.arange(8) * pi / 4:
            oval(
                p + 0.015 * V((sin(a), 0, cos(a))),
                (0.007, 0.007, 0.013),
                g,
                gold,
                7,
                4,
                rot(math.degrees(a), "Y"),
            )
        oval(p - Y * 0.008, (0.011, 0.007, 0.011), g, honey, 10, 6)
        oval(p - Y * 0.014, (0.007, 0.003, 0.007), g, gilt, 8, 5)
        oval(p - Z * 0.034, (0.008, 0.008, 0.012), g, gold, 8, 6)
    oval((0, -0.176, 1.319), (0.026, 0.019, 0.016), head, "df8d67", 18)
    for s in (-1, 1):
        oval((s * 0.01, -0.186, 1.312), (0.004, 0.002, 0.002), head, "9b4638", 8, 4)
    # Speech releases the lower lip by just a few mm. A narrow dark
    # ribbon between the two contours opens with it, without exposed teeth.
    bone("smile", (0, -0.16, 1.273), head, 0.016)
    seam = [front(x, 1.273 + 4.8 * x * x) - Y * 0.007 for x in np.linspace(-0.042, 0.042, 17)]
    ringgrid([[q - Z * 0.001 for q in seam], seam], ["smile", head], "72253a", closed=False, cap=False)
    lower_start = len(verts)
    line(
        [(-0.051, 1.286), (-0.032, 1.277), (0, 1.266), (0.032, 1.276), (0.055, 1.29)],
        [0.0004, 0.004, 0.009, 0.005, 0.0003],
        "ce455c",
        0.004,
    )
    for i in range(lower_start, len(verts)):
        blend = max(0, 1 - (abs(verts[i][0]) / 0.052) ** 2)
        weights[i] = {head: 1 - blend, "smile": blend}
    line(
        [
            (-0.054, 1.288),
            (-0.034, 1.28),
            (-0.012, 1.277),
            (0, 1.275),
            (0.011, 1.277),
            (0.033, 1.28),
            (0.056, 1.292),
        ],
        [0.0005, 0.003, 0.005, 0.004, 0.005, 0.003, 0.0005],
        lip,
        0.004,
    )
    line(
        [(-0.056, 1.289), (-0.033, 1.278), (0, 1.273), (0.031, 1.278), (0.057, 1.292)],
        [0.001, 0.0018, 0.002, 0.0018, 0.0008],
        "742333",
        0.008,
    )
    start = len(verts)
    line([(-0.013, 1.265), (-0.002, 1.264), (0.012, 1.266)], [0.0001, 0.0013, 0.0001], "ffa598", 0.011)
    for i in range(start, len(verts)):
        weights[i] = {"smile": 1.0}

    for z, w in [(1.433, 0.073), (1.447, 0.061)]:
        line(
            [(-w, z), (-0.035, z - 0.001), (0, z - 0.004), (0.037, z - 0.001), (w, z)],
            [0.0001, 0.0008, 0.001, 0.0008, 0.0001],
            "bf7454",
            0.0008,
        )
    shift = V((0, -0.035, -0.09))
    for i in range(start_face, len(verts)):
        verts[i] = tuple(V(verts[i]) + shift)
    for name in ("smile", "blossom.L", "blossom.R"):
        p, parent, l = bones[name]
        bone(name, p + shift, parent, l)


def coiffure():
    # Comb the locks back along ellipsoidal sections, gathering them towards
    # the nape. The variable crest makes soft waves at the high hairline.
    def scalp(a, t, d=0):
        h = 0.59 + 0.116 * cos(2 * a) - 0.5 * sin(a) ** 2
        b = h + (3.99 - h) * t + 0.064 * cos(4 * a) * (1 - t)
        u = a * (1 - 0.74 * t * t) + 0.092 * sin(3 * pi * t + 2 * a) + 0.084 * cos(4 * t)
        return V(
            (
                (0.193 + d) * sin(u),
                -0.017 - (0.188 + d) * cos(u) * cos(b),
                1.327 + (0.193 + d) * cos(u) * sin(b),
            )
        )

    rows = [[scalp(a, t) for a in np.linspace(-1.57, 1.57, 35)] for t in np.linspace(0, 1, 15)]
    rows.insert(0, [V((p.x * 0.83, p.y * 0.8, p.z - 0.022)) for p in rows[0]])
    ringgrid(rows, [head] * len(rows), ash, closed=False, cap=False)
    for i in range(-6, 7):
        a = i * 0.236
        points = [scalp(a, t, 0.001) for t in np.linspace(0, 1, 10)]
        radii = [0.003, 0.025, 0.026, 0.023, 0.024, 0.025, 0.023, 0.02, 0.015, 0.006]
        tube(points, radii, head, [silver, "aaa6aa", "c8c6c3", "a4a1a3"][i % 4], 8, 2, axis=X, aspect=1.06)
        tube(
            [scalp(a + 0.045, t, r * 0.99) for t, r in zip(np.linspace(0, 1, 10), radii)],
            [0.0002, 0.0035, 0.004, 0.003, 0.002, 0.0035, 0.003, 0.002, 0.001, 0.0001],
            head,
            pearl,
            4,
            2,
        )
    oval((0, 0.064, 1.31), (0.174, 0.114, 0.155), head, "918e96", 18, 9)
    # Flat overlapping temple waves tuck behind the ear and lead into
    # the back knot. Leave the cheek and earring in silhouette.
    for side in (-1, 1):
        for j in range(2):
            path = [
                V((x * side, y, z - j * 0.029))
                for x, y, z in [
                    (0.102, -0.151, 1.431),
                    (0.143, -0.133, 1.408),
                    (0.173, -0.096, 1.365),
                    (0.186, -0.049, 1.36),
                    (0.182, 0.013, 1.374),
                    (0.174, 0.071, 1.346),
                    (0.145, 0.118, 1.288),
                    (0.104, 0.168, 1.263),
                ]
            ]
            tube(
                path,
                [0.001, 0.014, 0.02, 0.022, 0.02, 0.023, 0.018, 0.002],
                head,
                silver if j == 0 else "aaa7a6",
                8,
                2,
                axis=Z,
                aspect=0.85,
            )
            tube(
                [p + V((side * 0.014, -0.005, 0.002)) for p in path[1:]],
                [0.0003, 0.003, 0.004, 0.003, 0.003, 0.002, 0.0001],
                head,
                pearl,
                4,
                2,
            )
    bun = bone("bun", (0, 0.139, 1.247), head)
    centre = V((0, 0.199, 1.249))
    oval(centre, (0.119, 0.096, 0.107), bun, "837f87", 18, 9)
    for j in range(8):
        m = rot(45 * j, "Y")
        pts = [
            centre + m @ V((0.109 * sin(t), 0.091 * cos(t), 0.029 * sin(2 * t)))
            for t in np.linspace(0.08, 2.21, 8)
        ]
        tube(
            pts,
            [0.01, 0.024, 0.034, 0.039, 0.041, 0.038, 0.025, 0.003],
            bun,
            ["a7a2a3", silver, "979298"][j % 3],
            7,
            2,
        )
    # Jasmine at her right, curling from above her ear around the bun.
    for j in range(7):
        t = 0.64 + j * 0.36
        p = centre + V((-0.127 * sin(t), 0.064 + 0.032 * sin(t), 0.113 * cos(t)))
        m = rot(47, "Z") @ rot(-15 * cos(t), "X")
        for k in range(5):
            axis = m @ rot(k * 72 + j * 17, "Y")
            oval(p + axis @ Z * 0.014, (0.013, 0.011, 0.019), bun, "fff9df", 5, 3, axis)
        oval(p + m @ Y * 0.009, (0.009, 0.009, 0.009), bun, gilt, 6, 4)
    # Set the crown exactly at the character's design height.
    top = max(p[2] for p in verts)
    for i, p in enumerate(verts):
        if p[2] > 1.4:
            verts[i] = (*p[:2], 1.4 + (p[2] - 1.4) * 0.13 / (top - 1.4))


# Ring height, radii, seated Y and Z and inclination about X.
skirt = [
    (0.145, 0.212, 0.161, -0.316, 0.171, 0),
    (0.166, 0.212, 0.161, -0.316, 0.192, 0),
    (0.253, 0.209, 0.153, -0.325, 0.291, -2),
    (0.344, 0.207, 0.155, -0.333, 0.396, -5),
    (0.402, 0.205, 0.151, -0.32, 0.469, -35),
    (0.468, 0.21, 0.15, -0.27, 0.499, -69),
    (0.53, 0.216, 0.15, -0.201, 0.531, -86),
    (0.603, 0.221, 0.152, -0.11, 0.557, -82),
    (0.678, 0.218, 0.151, -0.046, 0.579, -56),
    (0.73, 0.207, 0.145, 0, 0.606, -22),
    (0.792, 0.201, 0.144, 0, 0.647, 0),
]


def fold(i):
    return "hem" if not i else f"drape.{i:02d}"


def wrap():
    rows = []
    for i, (z, w, d, *_) in enumerate(skirt):
        g = bone(fold(i), (0, 0, z), hips)
        for side in (".front", ".back"):
            bone(g + side, (0, 0, z), g)
        row = []
        for j, t in enumerate(np.linspace(-0.61, 2 * pi - 0.45, 57)):
            f = 1 + 0.022 * sin(12 * t + z) + 0.014 * cos(18 * t) - 0.058 * (j < 2) + 0.035 * (j >= 54)
            row.append(V((w * f * sin(t), -d * f * cos(t), z)))
        rows.append(row)

    def bind(i, p):
        # Ankle and knee impulses travel up one continuous wrapped panel.
        a = min(1, abs(p.y) / 0.135)
        g = fold(i)
        return {g: 1 - a, g + (".front" if p.y < 0 else ".back"): a}

    start = len(verts)
    ringgrid(
        rows,
        [fold(i) for i in range(len(rows))],
        "891632",
        lambda i, j: (6 + j * 1012 / 56, 242 + 373 * (skirt[i][0] - 0.145) / 0.647),
        closed=False,
        cap=False,
    )
    weights[start:] = [bind(i, p) for i, row in enumerate(rows) for p in row]
    ringgrid(
        [[row[-1], row[-1] + X * 0.006 - Y * 0.002] for row in rows],
        [bind(i, row[-1]) for i, row in enumerate(rows)],
        gold,
        closed=False,
        cap=False,
    )


def flower(p, m, g, r):
    for i in range(9):
        a = m @ rot(i * 40, "Y")
        oval(p + a @ Z * r * 0.63, (r * 0.235, r * 0.18, r * 0.46), g, gold, 7, 4, a)
    oval(p - m @ Y * 0.008, (r * 0.56, 0.011, r * 0.56), g, honey, 12, 5, m)
    hoop(p - m @ Y * 0.016, r * 0.4, 0.004, m @ Y, g, gilt, 14, 5)
    oval(p - m @ Y * 0.018, (r * 0.34, 0.012, r * 0.34), g, ruby, 12, 6, m)
    oval(p + m @ V((-0.004, -0.029, 0.005)), (0.003, 0.002, 0.003), g, "fff1dd", 6, 4)


def dress():
    bone(hips, (0, 0, 0.772))
    bone("spine.01", (0, 0, 0.817), hips, 0.084)
    bone("spine.02", (0, 0, 0.901), "spine.01", 0.084)
    chest = bone("spine.03", (0, 0, 0.985), "spine.02", 0.081)
    bone("neck", (0, -0.014, 1.066), chest, 0.067)
    bone(head, (0, -0.032, 1.133), "neck", 0.218)
    wrap()
    loft(
        [
            (0.85, 0.19, 0.146),
            (0.906, 0.193, 0.151),
            (0.956, 0.209, 0.157),
            (1.008, 0.218, 0.137),
            (1.052, 0.2, 0.123),
            (1.074, 0.159, 0.109),
            (1.094, 0.097, 0.088, 0, -0.009),
            (1.112, 0.071, 0.072, 0, -0.02),
            (1.168, 0.073, 0.073, 0, -0.029),
            (1.208, 0.085, 0.09, 0, -0.032),
        ],
        ["spine.01", "spine.02", "spine.02", chest, chest, chest, chest, "neck", "neck", head],
        skin,
        36,
    )
    loft(
        [
            (0.768, 0.204, 0.148),
            (0.8, 0.205, 0.158),
            (0.838, 0.207, 0.157),
            (0.891, 0.211, 0.16),
            (0.922, 0.203, 0.164),
        ],
        [hips, hips, "spine.01", "spine.02", "spine.02"],
        violet,
        36,
    )
    # The diagonal shawl runs around the body, up over the left shoulder.
    rows = []
    for i, v in enumerate(np.linspace(0, 1, 13)):
        row = []
        for a in np.arange(48) * pi / 24 - pi:
            z = 0.799 + 0.065 * (1 + sin(a)) + v * (0.147 + 0.013 * sin(a))
            w = 0.219 + 0.008 * cos(4 * pi * v) - 0.015 * max(0, (z - 1.03) / 0.15)
            d = 0.177 + 0.006 * cos(4 * pi * v) - 0.07 * max(0, (z - 0.952) / 0.15)
            row.append(V((w * sin(a), -d * cos(a), z)))
        rows.append(row)

    def level(z):
        t = ease((z - 0.86) / 0.155)
        return {"spine.01": 1 - t, chest: t}

    start = len(verts)
    ringgrid(rows, [chest] * 13, violet, lambda i, j: (j * 1024 / 48, 2 + 236 * i / 12), cap=False)
    weights[start:] = [level(p.z) for row in rows for p in row]
    # Raised seam of gold at the neckline.
    start = len(verts)
    tube(rows[-1] + rows[-1][:1], 0.003, chest, gold, 5, 1)
    weights[start:] = [level(q.z) for q in rows[-1] + rows[-1][:1] for _ in range(5)]
    # Waist, buckle and jeweled shoulder clasp.
    loft(
        [(0.766, 0.211, 0.156), (0.773, 0.216, 0.16), (0.807, 0.216, 0.16), (0.812, 0.21, 0.156)],
        hips,
        honey,
        40,
    )
    for z in (0.774, 0.804):
        tube(
            [(0.216 * sin(a), -0.16 * cos(a), z) for a in np.linspace(0, 2 * pi, 41)], 0.005, hips, gold, 5, 1
        )
    for i in range(24):
        a = 2 * pi * i / 24
        oval(
            (0.218 * sin(a), -0.161 * cos(a), 0.789),
            (0.014, 0.005, 0.011),
            hips,
            gilt,
            6,
            4,
            rot(i * 15, "Z"),
        )
    flower(V((0, -0.172, 0.791)), I, hips, 0.044)
    chain = [
        V((x, y, z))
        for x, y, z in [
            (0, -0.183, 0.794),
            (0.053, -0.182, 0.855),
            (0.107, -0.159, 0.946),
            (0.139, -0.137, 1.005),
            (0.165, -0.081, 1.061),
            (0.18, 0, 1.092),
        ]
    ]
    pts = interpolate(chain, 4)
    start = len(verts)
    tube(pts, 0.004, chest, honey, 6, 1)
    weights[start:] = [level(p.z) for p in pts for _ in range(6)]
    for p in pts:
        oval(p, (0.008, 0.008, 0.009), level(p.z), gold, 6, 3)
    flower(chain[3] - Y * 0.009, rot(24, "Z"), chest, 0.043)
    train()


def train():
    # A shaped ribbon folds over the shoulder, flares at the hip, and falls
    # in two shallow flutes. The three pivots are linked to the scapula.
    a = bone("sabai.01", (0.159, 0.14, 1.016), "spine.03", -0.224)
    b = bone("sabai.02", (0.134, 0.192, 0.792), a, -0.233)
    c = bone("sabai.03", (0.138, 0.226, 0.559), b, -0.232)
    rows, groups = [], []
    key = [
        (0.17, -0.102, 1.01, 0.085),
        (0.172, -0.075, 1.07, 0.089),
        (0.173, 0.01, 1.099, 0.096),
        (0.165, 0.091, 1.055, 0.104),
        (0.149, 0.142, 1.017, 0.104),
        (0.136, 0.192, 0.858, 0.107),
        (0.129, 0.218, 0.689, 0.109),
        (0.139, 0.245, 0.509, 0.12),
        (0.153, 0.256, 0.319, 0.129),
    ]
    for x, y, z, w in interpolate(key, 4):
        row = []
        for u in np.linspace(-1, 1, 13):
            r = 0.011 * cos(2 * pi * u + 0.9 * z) + 0.005 * sin(4 * pi * u)
            row.append(
                V(
                    (
                        x + w * u,
                        y + r - 0.023 * u,
                        z + 0.037 * u * (1 - z) + 0.006 * cos(6 * u) - 0.025 * max(0, u) * (z > 0.98),
                    )
                )
            )
        rows.append(row)
        t = min(3, max(0, (1.11 - z) / 0.217 * 1.13))
        k = min(2, int(t))
        names = ["spine.03", a, b, c]
        groups.append({names[k]: 1 - t + k, names[k + 1]: t - k})
    ringgrid(rows, groups, violet, lambda i, j: (i * 31.8 + 3, 2 + 236 * j / 12), closed=False, cap=False)
    for j in (0, -1):
        start = len(verts)
        tube([r[j] for r in rows], 0.003, a, gold, 5, 1)
        weights[start:] = [g for g in groups for _ in range(5)]
    tube(rows[-1], 0.005, c, gold, 6, 1)
    for j in range(1, 13, 2):
        tip = rows[-1][j]
        tube([tip, tip - Z * 0.012, tip - Z * 0.027], [0.002, 0.006, 0.001], c, gold, 6, 1)


def limb(s):
    side = ".L" if s > 0 else ".R"
    q = 0.091 * s
    thigh = bone("thigh" + side, (q, 0, 0.772), hips, -0.354)
    shin = bone("shin" + side, (q, 0, 0.418), thigh, -0.34)
    # The planted foot is an independent IK target. Parenting it to the
    # rotating shin causes arcs between glTF samples, even with exact keys.
    foot = bone("foot" + side, (q, 0, 0.078), hips)
    loft(
        [
            (0.05, 0.033, 0.034),
            (0.094, 0.039, 0.041),
            (0.16, 0.044, 0.045),
            (0.25, 0.048, 0.047),
            (0.42, 0.042, 0.04),
        ],
        shin,
        skin,
        14,
        centre=(q, 0, 0),
    )
    oval((q, 0, 0.593), (0.048, 0.049, 0.174), thigh, "701737", 12, 6)
    loft(
        [(0, 0.054, 0.108, 0, -0.04), (0.006, 0.065, 0.115, 0, -0.041), (0.022, 0.065, 0.116, 0, -0.041)],
        foot,
        "472332",
        20,
        centre=(q, 0, 0),
    )
    loft(
        [
            (0.021, 0.065, 0.115, 0, -0.041),
            (0.042, 0.064, 0.114, 0, -0.04),
            (0.059, 0.057, 0.092, 0, -0.042),
            (0.064, 0.047, 0.074, 0, -0.034),
        ],
        foot,
        plum,
        20,
        centre=(q, 0, 0),
    )
    tube(
        [(q + 0.061 * sin(a), -0.077, 0.032 + 0.036 * cos(a)) for a in np.linspace(-1.49, 1.49, 13)],
        0.005,
        foot,
        gold,
        6,
        1,
    )
    x = 0.211 * s
    u = bone("upper_arm" + side, (x, 0, 1.023), "spine.03", -0.246)
    fore = bone("forearm" + side, (x, 0, 0.777), u, -0.238)
    hand = bone("hand" + side, (x, 0, 0.539), fore, 0.086)
    loft(
        [
            (-0.274, 0.03, 0.03),
            (-0.253, 0.053, 0.052),
            (-0.213, 0.058, 0.058),
            (-0.153, 0.06, 0.062),
            (-0.073, 0.072, 0.071),
            (-0.008, 0.073, 0.075),
            (0.032, 0.059, 0.06),
            (0.057, 0.034, 0.037),
            (0.062, 0.01, 0.01),
        ],
        u,
        skin,
        18,
        centre=(x, 0, 1.023),
    )
    if s > 0:
        profile = [
            (-0.138, 0.088, 0.089),
            (-0.103, 0.085, 0.087),
            (-0.034, 0.082, 0.084),
            (0.015, 0.079, 0.079),
            (0.052, 0.063, 0.061),
            (0.072, 0.041, 0.043),
            (0.079, 0.014, 0.014),
        ]
        loft(
            profile, u, violet, 24, centre=(x, 0, 1.023), uv=lambda i, j: (5 + j * 506 / 24, 3 + i * 232 / 6)
        )
    loft(
        [
            (-0.254, 0.022, 0.023),
            (-0.238, 0.035, 0.035),
            (-0.17, 0.038, 0.037),
            (-0.09, 0.052, 0.051),
            (-0.024, 0.056, 0.057),
            (0.019, 0.052, 0.052),
            (0.043, 0.035, 0.035),
            (0.053, 0.011, 0.011),
        ],
        fore,
        skin,
        16,
        centre=(x, 0, 0.777),
    )
    hoop((x, 0, 0.58), 0.044, 0.011, Z, fore, gold, 20, 7)
    hoop((x, 0, 0.58), 0.054, 0.002, Z, fore, honey, 20, 5)
    hoop((x, 0, 0.586), 0.053, 0.002, Z, fore, gilt, 16, 4)
    p = bones[hand][0]
    if s > 0:
        oval(p + Z * 0.042, (0.026, 0.043, 0.055), hand, skin, 12, 8)
        for j in range(4):
            oval(
                p + Z * (0.091 - 0.003 * (j - 1) ** 2) + Y * (0.029 - 0.019 * j),
                (0.015, 0.012, 0.039),
                hand,
                skin,
                8,
                5,
            )
        tube(
            [p + V((-0.011, -0.019, 0.026)), p + V((-0.024, -0.048, 0.056)), p + V((-0.023, -0.049, 0.083))],
            [0.018, 0.015, 0.008],
            hand,
            skin,
            8,
            2,
        )
    else:
        oval(p + Z * 0.04, (0.031, 0.035, 0.049), hand, skin)
        for j in range(3):
            knuckle = bone(f"finger.{j}.R", p + Z * (0.025 + j * 0.021) + V((0.022, -0.018, 0)), hand, 0.025)
            oval(bones[knuckle][0], (0.026, 0.024, 0.015), knuckle, skin, 9, 6)
        oval(p + V((0.027, 0.015, 0.064)), (0.017, 0.019, 0.029), hand, skin, 9, 5, rot(39, "Y"))
        fan(p + V((0.028, 0, 0.044)), hand)


def fan(p, hand):
    g = bone("fan", p, hand, 0.17)
    tube([p - Z * 0.083, p - Z * 0.073, p + Z * 0.172], [0.008, 0.012, 0.009], g, "ab532c", 10, 1)
    for z in (-0.07, 0.078):
        hoop(p + Z * z, 0.011, 0.003, Z, g, gold, 10, 5)
    centre = p + Z * 0.205
    ring = [centre + V((0.132 * sin(t), 0, 0.129 * cos(t))) for t in np.linspace(0, 2 * pi, 41)]
    # Concave palm fan woven in crossed strips on both faces.
    for s in [-1, 1]:
        rows = [
            [centre + (q - centre) * r + Y * (s * 0.003 + 0.011 * (1 - r * r)) for q in ring]
            for r in (0.001, 0.36, 0.72, 1)
        ]
        ringgrid(
            rows,
            [g] * 4,
            "fcce78",
            lambda i, j, rows=rows: (
                820 + 1000 * (rows[i][j].x - centre.x),
                770 + 1000 * (rows[i][j].z - centre.z),
            ),
            closed=False,
            cap=False,
            flip=s > 0,
        )
    tube(ring, 0.007, g, "ae5225", 7, 1)
    tube([q + Y * 0.005 for q in ring], 0.003, g, gold, 5, 1)
    for i in [-1, 0, 1]:
        tube(
            [p + Z * 0.081, centre + V((i * 0.048, -0.003, -0.061)), centre + V((i * 0.094, -0.005, 0.032))],
            [0.006, 0.004, 0.001],
            g,
            "c18442",
            6,
            3,
        )


def assemble():
    global rig, body
    bpy.ops.wm.read_factory_settings(use_empty=True)
    (HERE / "scratch").mkdir(exist_ok=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start, scene.frame_end = 0, 120
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    bpy.context.preferences.filepaths.save_version = 0
    paint()
    dress()
    for s in (-1, 1):
        limb(s)
    features()
    coiffure()
    print("Y3 triangles", sum(len(p) - 2 for p in faces), "vertices", len(verts), flush=True)
    material = bpy.data.materials.new("Lotus silk • hand painted")
    material.use_nodes = True
    tree = material.node_tree
    paint_node = tree.nodes.new("ShaderNodeTexImage")
    paint_node.image = save_atlas()
    paint_node.location = (-580, 320)
    bsdf = tree.nodes.get("Principled BSDF")
    tree.links.new(paint_node.outputs[0], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.55
    collection = kit.coll("Yaisri")
    body = kit.obj("Yai Sri", verts, faces, material, "Yaisri", True)
    trim = material.copy()
    trim.name = "Gilded thread"
    finish = trim.node_tree.nodes.get("Principled BSDF")
    finish.inputs["Roughness"].default_value = 0.27
    finish.inputs["Metallic"].default_value = 0.48
    body.data.materials.append(trim)
    bright = {swatch(h) for h in (gold, honey, gilt)}
    for poly in body.data.polygons:
        if uvs[poly.loop_start] in bright:
            poly.material_index = 1
    tex = body.data.uv_layers.new(name="Brocade")
    tex.data.foreach_set("uv", (np.array(uvs, dtype=np.float32) / 1024).ravel())
    arm = bpy.data.armatures.new("Yaisri")
    rig = bpy.data.objects.new("YaisriRig", arm)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (p, parent, length) in bones.items():
        b = arm.edit_bones.new(name)
        b.head, b.tail = p, p + Z * length
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for name in bones:
        group = body.vertex_groups.new(name=name)
        group.add([i for i, w in enumerate(weights) if w.get(name, 0) == 1.0], 1.0, "REPLACE")
        for i, w in enumerate(weights):
            if 0 < w.get(name, 0) < 1:
                group.add([i], w[name], "REPLACE")
    body.parent = rig
    body.modifiers.new("Tailored joints", "ARMATURE").object = rig
    arm.display_type = "STICK"
    rig.animation_data_create()
    rig.show_in_front = False


def ease(x):
    t = min(1, max(0, x))
    return t * t * (3 - 2 * t)


CLIPS = {"stand": 96, "walk": 18, "run": 12, "wave": 48, "talk": 96, "cheer": 40, "lookup": 96, "sit": 96}
STANCE = {"walk": 9, "run": 4}
GAIT = {"walk": {"seconds": 0.75, "metres": 1.2}, "run": {"seconds": 0.5, "metres": 2.25}}


def stride(clip, t):
    contact = STANCE[clip] / CLIPS[clip]
    travel = GAIT[clip]["metres"]
    if t <= contact:
        return (t - contact / 2) * travel, 0
    u = (t - contact) / (1 - contact)
    # Let the heel continue behind her briefly before it swings forwards.
    y = travel * contact * (0.5 - ease(u)) + 0.042 * sin(2 * pi * u) * (1 - u)
    lift = (0.175 if clip == "run" else 0.09) * sin(pi * u) ** 2
    return y, lift


def pose(clip, t):
    transforms = {}

    def put(name, p, m=I):
        transforms[name] = Matrix.Translation(p) @ m.to_4x4() @ Matrix.Translation(-bones[name][0])

    def follow(name, delta=I):
        p, parent, _ = bones[name]
        transforms[name] = (
            transforms[parent] @ Matrix.Translation(p) @ delta.to_4x4() @ Matrix.Translation(-p)
        )

    def anchor(g):
        return transforms[bones[g][1]] @ bones[g][0]

    def aim(g, p, q):
        put(g, p, (-Z).rotation_difference((q - p).normalized()).to_matrix())

    f = 2 * pi * t
    moving = clip in GAIT
    run = clip == "run"
    sit = clip == "sit"

    def raised(start, peak, fall, end):
        return ease((t - start) / (peak - start)) * ease((end - t) / (end - fall))

    def blend(a, b, k):
        return a.to_quaternion().slerp(b.to_quaternion(), k).to_matrix()

    wai = raised(0, 0.29, 0.7, 1) if clip == "wave" else 0
    bow = raised(0.2, 0.46, 0.54, 0.81) if clip == "wave" else 0
    cheer = raised(0, 0.24, 0.76, 1) if clip == "cheer" else 0
    clap = cheer * (0.5 + 0.5 * cos(6 * f))
    talk = clip == "talk"
    point = raised(0.14, 0.26, 0.3, 0.4) + raised(0.4, 0.5, 0.55, 0.68) if talk else 0
    sky = clip == "lookup"
    sway = sin(f)
    breath = 0.5 - 0.5 * cos(f)
    bounce = (
        -0.022 + 0.013 * cos(2 * f + 0.83) if run else -0.018 - 0.012 * cos(2 * f + 0.10) if moving else 0
    )
    bounce += -0.017 * bow + 0.008 * clap
    root = V((0.018 * sin(f + 0.02) if moving else 0.006 * sway, 0, -0.181 if sit else bounce))
    put(hips, bones[hips][0] + root)
    for i in range(3):
        name = f"spine.{i + 1:02d}"
        follow(
            name,
            rot(((8 if run else 2) + 9 * bow - 4 * sky) / 3, "X")
            @ rot(((4 if moving else 1) * cos(f) + 12 * talk) / 3, "Z")
            @ rot(sway * (0.9 if moving else 0.32), "Y"),
        )
        transforms[name] = Matrix.Translation(Z * (0.002 * breath + 0.003 * clap)) @ transforms[name]
    yaw = 2 * sway if moving else 10 - 13 * breath
    pitch = -7 if run else -1 if moving else 5 - 7 * breath
    if talk:
        yaw = 23 + 10 * sin(2 * f - 0.9)
        pitch = 2 + 4 * point
    elif sky:
        yaw = 12 * sin(f)
        pitch = -24 - 7 * breath
    elif sit:
        yaw = 24 * sin(f)
        pitch = 7 + 3 * cos(2 * f)
    yaw *= 1 - wai
    pitch += 17 * bow - 9 * cheer
    for g, k in [("neck", 0.28), (head, 0.72)]:
        follow(g, rot(k * yaw, "Z") @ rot(k * pitch, "X") @ rot(k * (-2 - sway), "Y"))
    smile = 0.0055 * (0.5 - 0.5 * cos(7 * f)) if talk else 0.006 * cheer
    transforms["smile"] = transforms[head] @ Matrix.Translation((0, 0.22 * smile, -smile))
    follow("bun", rot(2 * sin(f - 0.8), "X"))
    for i in range(3):
        delay = f - 0.61 * i - 0.29
        follow(
            f"sabai.{i + 1:02d}",
            rot((5 if run else 1.25) + sin(2 * delay) * (3.4 if moving else 0.6), "X")
            @ rot((6.5 if run else 4.8 if moving else 1.6) * sin(delay), "Y"),
        )
    legs = {}
    for s, side in [(-1, ".R"), (1, ".L")]:
        follow("blossom" + side, rot(5 * sin(2 * f + s * 0.2), "Y"))
        y, h = stride(clip, (t + (0.5 if s < 0 else 0)) % 1) if moving else (0, 0)
        ankle = V((0.091 * s, -0.316 if sit else y, 0.078 + h))
        # A flat sole during contact. In recovery the toe follows the
        # heel first, then the foot rolls up in advance of the next step.
        phase = (t + (0.5 if s < 0 else 0)) % 1
        roll = 0
        if moving:
            plant = STANCE[clip] / CLIPS[clip]
            swing = max(0, (phase - plant) / (1 - plant))
            roll = (32 if run else 19) * sin(pi * swing) ** 2 * cos(pi * (swing - 0.15))
        put("foot" + side, ankle, rot(roll, "X"))
        hip = anchor("thigh" + side)
        k = (hip + ankle) * 0.5
        k.y -= 0.02 + (0.127 * h / 0.175 if moving else 0)
        if sit:
            k = V((0.091 * s, -0.322, 0.438))
        aim("thigh" + side, hip, k)
        shin = "shin" + side
        aim(shin, k, ankle)
        transforms[shin] = (
            Matrix.Translation(ankle - transforms[shin] @ bones["foot" + side][0]) @ transforms[shin]
        )
        legs[side] = (ankle, k)
    for i, (z, w, d, y, h, angle) in enumerate(skirt):
        name = fold(i)
        if sit:
            put(name, (0, y, h), rot(angle, "X"))
        else:
            put(name, V((0, 0, z)) + root * min(1, z / 0.724))
        for side, edge in [(".front", min), (".back", max)]:
            ankle, knee = edge(legs.values(), key=lambda pair: pair[0].y)
            if moving:
                blend = ease((z - 0.09) / 0.325)
                loc = ankle.lerp(knee, blend)
                delta = V((0, loc.y * 0.692, (ankle.z - 0.078) * 0.48 + abs(loc.y) * 0.164)) * (
                    1 - ease((z - 0.31) / 0.45)
                )
                transforms[name + side] = Matrix.Translation(delta) @ transforms[name]
            else:
                follow(name + side)
                if sit and side == ".back":
                    # Compress the underside of the folds against a 45 cm seat.
                    dz = [0, 0, 0, 0, 0.024, 0.095, 0.073, 0.048, 0, 0, 0][i]
                    dy = -0.062 if i < 5 else -0.028 if i == 5 else 0
                    transforms[name + side] = Matrix.Translation((0, dy, dz)) @ transforms[name + side]
    # The two hands approach from outside the chest. Keep the handle
    # upright between the palms during the wai and tilt the leaf forward.
    fan_turn = I
    # Absolute wrist targets keep the fanning arc out in front of the face.
    for s, side in [(-1, ".R"), (1, ".L")]:
        u, g, h = "upper_arm" + side, "forearm" + side, "hand" + side
        a = anchor(u)
        if s > 0:
            b = V((0.099, -0.247, 0.748 + 0.009 * breath))
            hand_m = rot(-66, "Y") @ rot(-37, "Z")
            if moving:
                b = V((0.17, -0.237, 0.844 + 0.006 * cos(2 * f)))
                hand_m = rot(-33, "Y") @ rot(-11, "X") @ rot(46, "Z")
        else:
            fan_up = raised(0.14, 0.28, 0.69, 0.88) if clip == "stand" else 0
            # From trough to trough twice. Hold the wrist still while the
            # elbow returns the fan to her belt.
            flick = -cos(4 * pi * min(1, max(0, (t - 0.1875) / 0.5)))
            b = V((-0.136, -0.266, 0.733 + 0.172 * fan_up))
            hand_m = rot(-12, "Z") @ rot(-42 + 32 * fan_up, "Y") @ rot(8 + fan_up * (14 + 20 * flick), "X")
            if moving:
                b = V(
                    (
                        -0.324,
                        -0.226 + (0.128 if run else 0.081) * cos(f - 0.25),
                        0.807 + (0.052 if run else 0.019) * sin(f),
                    )
                )
                hand_m = (
                    rot(-14, "Z")
                    @ rot(-31 + (22 if run else 9) * sin(f - 0.25), "Y")
                    @ rot(-14 * cos(f), "X")
                )
        if sit:
            b = V((s * 0.103, -0.301, 0.905 + 0.006 * breath))
            if s < 0:
                b.z += 0.084 * breath
                hand_m = rot(-29 + 17 * breath, "Y") @ rot(25 + 18 * sin(2 * f), "X")
            else:
                hand_m = rot(-61, "Y") @ rot(-68, "Z")
        if talk and s < 0:
            b = V((-0.081 + 0.082 * point, -0.33 - 0.037 * point, 0.886 + 0.042 * sin(f)))
            hand_m = rot(16, "Z") @ rot(22 + 36 * point, "Y") @ rot(13 + 10 * point, "X")
        if sky and s < 0:
            b = V((-0.222 + 0.025 * sway, -0.343, 1.313 + 0.011 * breath))
            hand_m = rot(7 * sway, "Z") @ rot(70 + 4 * sway, "Y") @ rot(90, "Z")
        if wai:
            b = b.lerp(V((s * 0.032, -0.303 - 0.045 * bow, 0.941 - 0.043 * bow)), wai)
            hand_m = blend(hand_m, rot(12 + 11 * bow, "X"), wai)
            fan_turn = blend(I, rot(27, "X") @ rot(90, "Z"), wai)
        if cheer:
            if s < 0:
                b = b.lerp(V((-0.214 + 0.088 * clap, -0.319, 0.878 + 0.035 * clap)), cheer)
                hand_m = blend(hand_m, rot(-12 + 54 * clap, "Y"), cheer)
            else:
                b = b.lerp(V((0.258 - 0.093 * clap, -0.323, 0.936 + 0.006 * clap)), cheer)
                hand_m = blend(hand_m, rot(-6, "Y"), cheer)
        b += root
        span = (b - a).length
        direction = (b - a).normalized()
        pole = V((s * 0.64, 0.27, -1))
        pole = (pole - pole.dot(direction) * direction).normalized()
        along = (span * span + 0.246**2 - 0.238**2) / (2 * span)
        elbow = a + direction * along + pole * sqrt(max(0, 0.246**2 - along**2))
        aim(u, a, elbow)
        aim(g, elbow, b)
        put(h, b, hand_m)
    for j in range(3):
        name = f"finger.{j}.R"
        origin = bones["hand.R"][0] + V((0.004, 0.022 * (j - 1), 0.091))
        p = bones[name][0].lerp(origin, wai)
        transforms[name] = (
            transforms["hand.R"]
            @ Matrix.Translation(p)
            @ rot(-90 * wai, "Y").to_4x4()
            @ Matrix.Translation(-bones[name][0])
        )
    follow("fan", fan_turn)
    return transforms


def apply_pose(transforms, key=None):
    for name, (p, parent, length) in bones.items():
        b = rig.pose.bones[name]
        basis = b.bone.matrix_local
        change = transforms[name]
        if parent:
            change = transforms[parent].inverted() @ change
        b.matrix_basis = basis.inverted() @ change @ basis
        if key is not None:
            b.keyframe_insert("location", frame=key, group=name)
            b.keyframe_insert("rotation_quaternion", frame=key, group=name)


def sheet(number, poses=None):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 2
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    w = scene.world = bpy.data.worlds.new("Powder blue")
    w.color = (0.32, 0.41, 0.58)

    def light(p, col, power, size):
        bulb = bpy.data.lights.new("Softbox", "AREA")
        bulb.energy, bulb.color, bulb.shape, bulb.size = power, kit.lin(col), "DISK", size
        lamp = bpy.data.objects.new("Softbox", bulb)
        scene.collection.objects.link(lamp)
        lamp.location = p
        lamp.rotation_euler = (V((0, 0, 0.65)) - V(p)).to_track_quat("-Z", "Y").to_euler()

    light((-3, -4, 5), "ffdec5", 625, 4)
    light((2, -3, 1.8), "ffebda", 225, 4)
    light((0, 2, 3), "ffe1bf", 625, 3)
    cam = bpy.data.objects.new("Inspections", bpy.data.cameras.new("Orthographic"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0, -9, 0)
    cam.rotation_euler = (pi / 2, 0, 0)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 8.48
    scene.render.resolution_x = 1424
    scene.render.resolution_y = 584
    scene.render.resolution_percentage = 100
    body.hide_render = True
    with bpy.data.libraries.load(str(HERE.parent / "yaisai" / "yaisai.blend")) as (_, dest):
        dest.collections = ["Yaisai"]
    other = dest.collections[0]
    scene.collection.children.link(other)
    scene.frame_set(42)
    sai = next(o for o in other.all_objects if o.type == "MESH")
    mesai = bpy.data.meshes.new_from_object(sai.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    sai.hide_render = True

    def show(mesh, x, z, angle, scale=1):
        copy = bpy.data.objects.new("Study", mesh)
        scene.collection.objects.link(copy)
        copy.rotation_euler.z = deg(angle)
        copy.scale = (scale,) * 3
        copy.location = (x, 0, z)

    def study(clip, t, angle, x, z, zoom=False):
        apply_pose(pose(clip, t))
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        show(me, x, z, angle)
        if zoom:
            show(me, x, -3.25, angle, 2.09)

    def acting_sheet():
        cam.location.z = 0.83
        for i, (clip, times) in enumerate(
            [
                ("wave", [0.22, 0.5, 0.55]),
                ("talk", [0.08, 0.28, 0.55]),
                ("cheer", [0.26, 0.5, 0.72]),
                ("lookup", [0.03, 0.51, 0.87]),
                ("sit", [0.03, 0.5, 0.69]),
            ]
        ):
            for j, t in enumerate(times):
                k = 3 * i + j
                study(clip, t, [0, 46, 90][j], (k % 8 - 3.5) * 1.06, 0.9 - (k // 8) * 1.74)
        show(mesai, 3.71, -0.84, 0)
        scene.render.filepath = str(HERE / "scratch" / f"clips-{number}.png")
        bpy.ops.render.render(write_still=True)

    if poses:
        return acting_sheet()
    for i, angle in enumerate([0, 90, 180, -36]):
        x = (i - 1.5) * 2.12
        show(mesai, x + 0.53, 0.064, angle)
        show(mesai, x + 0.53, -3.34, angle, 2.01)
        study("stand", 0.03, angle, x - 0.52, 0.064, True)
    scene.render.filepath = str(HERE / "scratch" / f"sheet-{number}.png")
    bpy.ops.render.render(write_still=True)
    for ob in scene.objects:
        if ob.name.startswith("Study"):
            ob.hide_render = True
    cam.location.z = 0.83
    for i, clip in enumerate(["walk", "run"]):
        for j, (t, angle) in enumerate(
            [(0, 90), (0.17, 90), (0.32, 90), (0.46, 90), (0.57, 0), (0.74, 155), (0.9, 180)]
        ):
            study(clip, t, angle, (j - 3.5) * 1.06, 0.9 - i * 1.74)
        show(mesai, 3.71, 0.9 - i * 1.74, 180 - 90 * i)
    scene.render.filepath = str(HERE / "scratch" / f"stride-{number}.png")
    bpy.ops.render.render(write_still=True)
    if number == "final":
        for ob in scene.objects:
            if ob.name.startswith("Study"):
                ob.hide_render = True
        acting_sheet()


def clearance_test():
    """Test triangle intersections against the moving sabai, face and skirt."""
    from mathutils.bvhtree import BVHTree

    def part(names):
        indices = [i for i, w in enumerate(weights) if names(next(iter(w)))]
        remap = {i: j for j, i in enumerate(indices)}
        polys = [[remap[i] for i in face] for face in faces if all(i in remap for i in face)]
        return indices, polys

    torso = part(
        lambda name: (
            not name.startswith(("fan", "hand", "finger", "upper_arm", "forearm", "foot", "shin", "thigh"))
        )
    )
    checks = {
        name: part(lambda x, name=name: x == name or (name == "hand.R" and x.startswith("finger")))
        for name in ["fan", "hand.L", "hand.R"]
    }

    def get_tree(piece, m):
        indices, polys = piece
        p = [sum((m[g] @ V(verts[i]) * v for g, v in weights[i].items()), V((0, 0, 0))) for i in indices]
        return BVHTree.FromPolygons(p, polys)

    failures = []
    for clip, length in CLIPS.items():
        hits = {}
        for frame in range(length + 1):
            m = pose(clip, frame / length)
            trunk = get_tree(torso, m)
            for name, part_data in checks.items():
                if trunk.overlap(get_tree(part_data, m)):
                    hits.setdefault(name, []).append(frame)
        print("Y3 intersections", clip, hits, flush=True)
        if hits:
            failures.append(clip)
    assert not failures, failures


def export(save=True):
    scene = bpy.context.scene
    actions = {}
    for clip, length in CLIPS.items():
        action = actions[clip] = bpy.data.actions.new(clip)
        action.use_fake_user = True
        rig.animation_data.action = action
        for frame in range(length + 1):
            apply_pose(pose(clip, frame / length), frame)
        for fc in action.fcurves:
            for p in fc.keyframe_points:
                p.interpolation = "LINEAR"
    rig.animation_data.action = actions["stand"]
    if not save:
        return actions
    scene.frame_set(42)
    rig.select_set(True)
    body.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(HERE / "yaisri.glb"),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_skins=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_range=False,
        export_optimize_animation_size=True,
        export_reset_pose_bones=True,
        export_image_format="AUTO",
    )
    # Blender emits one identical sampler reference for each shader node.
    # Share a single texture object as well as a single 1024 PNG in the GLB.
    path = HERE / "yaisri.glb"
    raw = path.read_bytes()
    n = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20 : 20 + n])
    assert all(tex == doc["textures"][0] for tex in doc["textures"])
    doc["textures"] = doc["textures"][:1]
    for material in doc["materials"]:
        material["pbrMetallicRoughness"]["baseColorTexture"]["index"] = 0
    meta = json.dumps(doc, separators=(",", ":")).encode()
    meta += b" " * (-len(meta) % 4)
    binary = raw[20 + n :]
    path.write_bytes(
        struct.pack("<4sIII4s", b"glTF", 2, 20 + len(meta) + len(binary), len(meta), b"JSON") + meta + binary
    )
    scene.frame_end = 96
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "yaisri.blend"), compress=True)
    print("Y3 export", (HERE / "yaisri.glb").stat().st_size, "bytes", flush=True)

    (HERE / "gait.json").write_text(json.dumps(GAIT, indent=2) + "\n")
    return actions


def main(args):
    mode = args[0] if args else "all"
    assemble()
    if mode in ("check", "clips"):
        sheet(args[1], mode == "clips")
    if mode in ("export", "all", "card"):
        actions = export(mode != "card")
        if mode != "card":
            clearance_test()
        if mode != "export":
            sys.path.insert(0, str(HERE))
            import cards

            for n in [int(args[1])] if mode == "card" else [1, 2, 3]:
                cards.render(n, rig, actions)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
