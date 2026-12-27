"""Yai Sai • lantern maker. Run with blender -b --factory-startup --python build.py.
After -- use stride <round>, acting <round>, check <round>, clips, export, proof <card> or card <card>.
With no arguments this writes the character, clips and three postcards.
Coordinates are metres, Z up, facing -Y, with the pink lock on her anatomical right.
"""

import json
import math
import random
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
import kit

V = Vector
I = Matrix.Identity(3)
X, Y, Z = [V(v) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]


def rot(angle, axis):
    return Matrix.Rotation(deg(angle), 3, axis)


def rgb(h):
    return np.array(list(bytes.fromhex(h)), dtype=float)


# The atlas contains a hand-drawn brocade, the skirt, painted face, lens tint,
# a little viewfinder landscape, and solid swatches for the remaining details.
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


def paint():
    # Tip, inward hook and split vein of a single flame. Each row is one cubic.
    flame = [
        (0, 0),
        (-5, 28, 44, 37, 27, 63),
        (25, 56, 22, 56, 18, 54),
        (30, 84, -20, 92, 8, 144),
        (-19, 121, -21, 96, -14, 80),
        (-24, 84, -26, 92, -25, 96),
        (-43, 63, -4, 60, -9, 43),
        (-15, 52, -35, 46, -31, 27),
        (-26, 37, -20, 29, -13, 25),
        (-4, 18, -4, 8, 0, 0),
    ]
    vein = [
        (0, 5),
        (0, 35, 30, 34, 18, 56),
        (16, 45, 11, 46, 9, 46),
        (11, 69, -23, 74, -8, 111),
        (-15, 72, 6, 77, 0, 44),
        (-3, 32, 10, 49, 0, 5),
    ]

    def leaf(shape, x, y, s, h, mirror=1, slope=0):
        path = [np.array(shape[0])]
        for cb in shape[1:]:
            a, b, c = np.array(cb).reshape(3, 2)
            prev = path[-1]
            for t in np.linspace(0.1, 1, 10):
                path.append(prev * (1 - t) ** 3 + 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + c * t**3)
        polygon([(x + s * (mirror * u + slope * v), y + s * v) for u, v in path], h)

    v, u = np.mgrid[:384, :1024]
    atlas[:384] = rgb("74237f") + (9 * np.cos(u * pi / 64) + 6 * np.sin(v * pi / 72))[..., None]
    for i in range(-1, 9):
        for j in range(-1, 3):
            x, y = i * 128 + 64 * (j % 2), j * 180 + 8
            for dx, dy, f, d, k in [
                (0, 0, 1, 1, 0),
                (1, 3, 0.52, 1, 0.66),
                (-1, 10, 0.53, -1, -0.72),
                (57, 83, 0.34, -1, 0),
            ]:
                leaf(flame, x + dx + 2, y + dy - 2, f, "521859", d, k)
                leaf(flame, x + dx, y + dy, f, "ffcb66", d, k)
                leaf(vein, x + dx, y + dy, f, "ab522f", d, k)
            for dx, dy, r in [(44, 56, 5), (58, 59, 3), (0, 164, 6)]:
                polygon(
                    [
                        (x + dx - r, y + dy),
                        (x + dx, y + dy + 1.7 * r),
                        (x + dx + r, y + dy),
                        (x + dx, y + dy - 1.7 * r),
                    ],
                    "ffe1a0",
                )
    v, u = np.mgrid[:236, :1024]
    atlas[384:620] = rgb("12545c") + (3 * np.cos(v * 1.2) + 5 * np.cos(u * pi / 32))[..., None]
    for lo, hi, h in [
        (3, 6, "efb35a"),
        (7, 11, "cb3664"),
        (13, 44, "71284e"),
        (45, 49, "eeaa49"),
        (51, 53, "d43a71"),
        (58, 59, "eaac51"),
        (64, 66, "368082"),
    ]:
        atlas[384 + lo : 384 + hi] = rgb(h)
    d = abs((u + 32) % 64 - 32) // 4 * 3 + abs(v - 28) // 3 * 3
    for limit, h in [(24, "ec467b"), (17, "ffca66"), (11, "672540"), (6, "ffefa9")]:
        atlas[384:620][(d <= limit) & (v >= 14) & (v < 43)] = rgb(h)
    v, u = np.mgrid[:285, :620]

    # blush, blush at the nose and a subtle shadow under the hairline
    def dab(x, y, w, h):
        return np.exp(-(((abs(u - 310) - x) / w) ** 2) - ((v - y) / h) ** 2)

    atlas[628:913, :620] = np.clip(
        rgb("f6ae7b")
        + dab(59, 89, 22, 23)[..., None] * [5, -58, -25]
        + dab(0, 93, 12, 14)[..., None] * [6, -22, -9]
        - dab(0, 190, 123, 31)[..., None] * [32, 41, 33],
        0,
        255,
    )
    for j in range(285):
        atlas[j + 628, 620:790] = rgb("854341") * (1 - j / 284) + rgb("241832") * (j / 284)
    # The lens gradient samples x=690. Reserve the unused strip beside it
    # for the heel pad and flex grooves exposed by the running kick.
    v, u = np.mgrid[-64:64, -32:32]
    tread = atlas[704:832, 720:784]
    tread[:] = rgb("442034")
    inside = (u / 22) ** 2 + (v / 49) ** 2 < 1
    tread[inside] = rgb("955054")
    tread[inside & (v < 11) & ((v + abs(u) // 2) % 13 < 5)] = rgb("55233c")
    tread[inside & (v > 10) & (v < 16)] = rgb("442034")
    tread[inside & (v > 21) & (v < 25)] = rgb("c57759")
    atlas[628:913, 790:] = rgb("282154")
    for i in range(3):
        polygon(
            [
                (790, 628),
                (790, 719 - i * 22),
                (858, 757 - i * 12),
                (907, 725 - i * 18),
                (985, 766 - i * 31),
                (1024, 725),
                (1024, 628),
            ],
            ["625593", "443b71", "182443"][i],
        )
    for x, y, r in [
        (851, 815, 8),
        (945, 789, 5),
        (906, 850, 13),
        (990, 866, 6),
        (826, 743, 3),
        (890, 778, 4),
        (960, 824, 2),
    ]:
        atlas[y - r : y + r, x - r : x + r] = rgb("ffb04c")
        atlas[y - r : y, x - r + 1 : x + r - 1] = rgb("ffedab")
    atlas[650:665, 895:911] = rgb("ff3358")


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
# narrow joints and the two independent curls at the corners of the jaw.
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
            [V(centre) + mat @ V((x + rx * sin(t), y - ry * cos(t), z)) for t in np.arange(n) * 2 * pi / n - pi]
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
            path.append(b + 0.5 * t * ((c - a) + t * ((2 * a - 5 * b + 4 * c - d) + t * (3 * b - a - 3 * c + d))))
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


skin, rose, lip, ink = "f3a573", "dc7963", "b5314a", "381c2a"
gold, honey, gilt = "ffca55", "c67425", "ffeb9a"
silver, ash, pearl, pink = "b9b6bb", "8b878f", "e9e3dc", "e3148c"
plum, violet, teal = "43144c", "772381", "11545a"
head = "head"
face_profile = [
    (1.207, 0.021, 0.032, 0, -0.047),
    (1.217, 0.065, 0.086, 0, -0.048),
    (1.239, 0.102, 0.117, 0, -0.04),
    (1.275, 0.14, 0.141, 0, -0.03),
    (1.318, 0.164, 0.157, 0, -0.022),
    (1.353, 0.17, 0.158, 0, -0.018),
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
            oval(pivot + mat @ V((x * s, y, z)), r, head, h, n, 7, mat)

        eye(0, 0.002, 0, (0.041, 0.014, 0.026), "fff0d9", 20)
        eye(-0.006, -0.009, 0.001, (0.024, 0.007, 0.025), "50252a", 18)
        eye(-0.006, -0.012, -0.003, (0.02, 0.005, 0.019), "a45124", 16)
        eye(-0.006, -0.016, 0.003, (0.015, 0.003, 0.018), "2e1823", 16)
        eye(-0.006 - 0.007 * s, -0.019, 0.011, (0.006, 0.002, 0.006), "fffaff", 10)
        eye(-0.006 + 0.008 * s, -0.018, -0.01, (0.003, 0.001, 0.003), "ffda90", 8)
        tube(
            [
                pivot + mat @ V((x * s, y, z))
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
            mirror([(0.027, 1.399), (0.047, 1.407), (0.077, 1.414 + s * 0.002), (0.096, 1.412), (0.114, 1.402)]),
            [0.001, 0.006, 0.006, 0.004, 0.0005],
            "633b39",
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
        line(mirror([(0.06, 1.294), (0.065, 1.288), (0.064, 1.28)]), [0.0002, 0.0017, 0.0002], "c7674f", 0.001)
        oval((0.168 * s, -0.01, 1.333), (0.031, 0.019, 0.044), head, skin)
        oval((0.174 * s, -0.028, 1.334), (0.017, 0.006, 0.028), head, rose)
        g = bone("blossom." + ("L" if s > 0 else "R"), (s * 0.165, -0.068, 1.312), head)
        p = V((s * 0.165, -0.088, 1.295))
        tube([(s * 0.169, -0.03, 1.317), (s * 0.169, -0.069, 1.316), p], 0.004, g, gold, 6, 2)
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
    oval((0, -0.176, 1.319), (0.021, 0.015, 0.014), head, "f3a27b", 18)
    for s in (-1, 1):
        oval((s * 0.01, -0.186, 1.312), (0.004, 0.002, 0.002), head, "bf6046", 8, 4)
    # The wave releases the lower lip by just a few mm. A narrow dark
    # ribbon between the two contours opens with it, without exposed teeth.
    bone("smile", (0, -0.16, 1.273), head, 0.016)
    seam = [front(x, 1.273 + 4.8 * x * x) - Y * 0.007 for x in np.linspace(-0.042, 0.042, 17)]
    ringgrid([[q - Z * 0.001 for q in seam], seam], ["smile", head], "72253a", closed=False, cap=False)
    lower_start = len(verts)
    line(
        [(-0.051, 1.286), (-0.032, 1.277), (0, 1.266), (0.032, 1.276), (0.055, 1.29)],
        [0.0004, 0.004, 0.007, 0.004, 0.0003],
        "e75364",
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


def coiffure():
    rows = []
    for a in np.linspace(0, 1, 15):
        row = []
        for t in np.arange(44) * pi / 22:
            edge = 1.25 + 0.236 * max(0, cos(t)) ** 2
            lat = math.asin((edge - 1.424) / 0.196)
            b = lat + (1.557 - lat) * a
            fullness = 1 + 0.031 * cos(12 * t + sin(2 * pi * a)) * (1 - a)
            row.append(
                (
                    0.208 * cos(b) * sin(t) * fullness,
                    0.035 - 0.202 * cos(b) * cos(t) * fullness,
                    1.424 + 0.196 * sin(b),
                )
            )
        rows.append(row)
    ringgrid(rows, [head] * len(rows), "a6a2a5")
    for s in (-1, 1):
        g = bone("curl." + ("L" if s > 0 else "R"), (s * 0.179, 0.012, 1.371), head)
        for k in range(2):
            b = k * 0.353 + 1.27
            pts = []
            # Loose overlapping S curves roll under the jaw. Staggering the
            # ends leaves channels of dark silver between neighbouring waves.
            for j, (z, r, offset) in enumerate(
                [
                    (1.584, 0.088, 0.16),
                    (1.53, 0.166, 0.03),
                    (1.457, 0.192, -0.135),
                    (1.38, 0.209, 0.053),
                    (1.315, 0.192, 0.23),
                    (1.252, 0.159, 0.125),
                    (1.244, 0.112, -0.06),
                ]
            ):
                t = b + offset + 0.066 * sin(k * 1.9 + s + j) + 0.1 * s
                r += 0.008 * sin(1.65 * k + j * 0.85)
                pts.append(V((s * r * sin(t), 0.032 - r * cos(t), z + 0.009 * sin(k * 1.62 + s + j * 0.3))))
            radii = [0.012, 0.035, 0.043, 0.041, 0.047, 0.036, 0.003]
            tube(pts, radii, g, [silver, "aaa7a7", "ccc7c8"][k % 3], 9, 3, axis=Z, aspect=1.1)
            off = [V((q.x, q.y - 0.032, 0)).normalized() for q in pts]
            for v, h, f in [(-0.026, ash, 0.006), (0.007, "dfd9d4", 0.004)]:
                tube(
                    [p + d * (r * 0.97 - abs(v) * 0.24) + v * d.cross(Z) for p, d, r in zip(pts, off, radii)],
                    [0.0001, f * 0.62, f, f * 0.95, f * 0.84, f * 0.45, 0.0001],
                    g,
                    h,
                    4,
                    2,
                )
    # Seven different paths across the nape. The broad lock sweeps under
    # the brooch, with two shorter hooks behind it and a turned-out tip.
    waves = [
        (0.042, [-0.97, -1.26, -1.17, -1.29, -1.37, -1.21, -1.04], 0.013),
        (0.054, [-0.46, -0.91, -0.84, -0.99, -0.86, -0.74, -0.94], -0.005),
        (0.033, [-0.27, -0.66, -0.56, -0.71, -0.51, -0.38, -0.54], 0.019),
        (0.059, [0.28, 0.11, -0.05, -0.28, -0.23, 0.007, -0.15], -0.007),
        (0.042, [0.41, 0.49, 0.51, 0.25, 0.18, 0.32, 0.47], 0.016),
        (0.055, [0.78, 0.86, 1.01, 0.84, 0.61, 0.74, 1.0], -0.006),
        (0.038, [1.44, 1.36, 1.16, 1.12, 1.34, 1.31, 1.06], 0.01),
    ]
    for k, (width, angles, offset) in enumerate(waves):
        g = "curl.R" if k < 4 else "curl.L"
        path, outline = [], []
        for j, (a, z, r) in enumerate(
            zip(
                angles,
                [1.589, 1.532, 1.461, 1.391, 1.31, 1.253, 1.246],
                [0.068, 0.151, 0.192, 0.195, 0.179, 0.139, 0.094],
            )
        ):
            outward = V((sin(a), cos(a), 0))
            d = r + 0.007 * sin(k * 2.1 + j * 0.72) + (0.014 if k == 3 and j in (1, 2, 3) else 0)
            path.append(V((0, 0.034, z + offset * j / 6)) + outward * d)
            outline.append(outward)
        radii = [width * q for q in (0.13, 0.79, 0.92, 1.0, 0.92, 0.63, 0.08)]
        start = len(verts)
        tube(
            path,
            radii,
            g,
            [silver, "a6a29f", "c9c7c3", "c1bcb9", "ada9a4", "bdbabc", "b9b6bb"][k],
            10,
            4,
            axis=Z,
            aspect=1.18,
        )
        for v, h, f in [(-0.47, ash, 0.0036), (0.29, "e1dcd5", 0.0038)]:
            tube(
                [p + d * (r * 0.94) + v * r * d.cross(Z) for p, d, r in zip(path, outline, radii)],
                [0.0001, f * 0.62, f, f * 0.95, f * 0.84, f * 0.45, 0.0001],
                g,
                h,
                5,
                3,
            )
        for i in range(start, len(verts)):
            end = ease((1.49 - verts[i][2]) / 0.18)
            weights[i] = {g: end, head: 1 - end}
    # A gold flower hair clasp echoes her earrings. Petals sit on the curve
    # of the bob with a small ruby stud and two wire leaves.
    clip = V((-0.117, 0.257, 1.436))
    axis = rot(29, "Z")
    tube(
        [
            clip + axis @ V((-0.064, -0.036, -0.024)),
            clip - axis @ Y * 0.009,
            clip + axis @ V((0.084, -0.031, 0.022)),
        ],
        0.007,
        head,
        honey,
        8,
        3,
    )
    for i in range(8):
        a = 45 * i + 8
        m = axis @ rot(a, "Y")
        oval(clip + m @ Z * 0.026, (0.012, 0.007, 0.023), head, gold, 9, 5, m)
        oval(clip + m @ Z * 0.023 + m @ Y * 0.005, (0.004, 0.003, 0.014), head, honey, 7, 4, m)
    oval(clip + axis @ Y * 0.006, (0.017, 0.009, 0.017), head, gilt, 12, 6, axis)
    oval(clip + axis @ Y * 0.014, (0.011, 0.007, 0.011), head, "cd245a", 10, 6, axis)
    for side in (-1, 1):
        tube(
            [
                clip + axis @ V((side * x, y, z * side))
                for x, y, z in [
                    (0, -0.012, 0),
                    (0.043, -0.008, 0.022),
                    (0.076, -0.013, 0.02),
                    (0.089, -0.021, 0.026),
                ]
            ],
            [0.004, 0.003, 0.003, 0.0006],
            head,
            gold,
            6,
            3,
        )
        oval(
            clip + axis @ V((0.06 * side, -0.009, 0.029 * side)),
            (0.009, 0.005, 0.019),
            head,
            gold,
            9,
            5,
            axis @ rot(56, "Y"),
        )

    def lock(points, radii, h, band):
        tube(points, radii, head, h, 10, 3, axis=Y, aspect=1.34)
        tube(
            [(x, y - r + 0.001, z) for (x, y, z), r in zip(points, radii)],
            [r * 0.14 for r in radii],
            head,
            band,
            5,
            3,
            axis=Y,
            aspect=1.7,
        )

    lock(
        [
            (0.064, -0.119, 1.524),
            (-0.015, -0.128, 1.557),
            (-0.095, -0.128, 1.531),
            (-0.166, -0.098, 1.454),
            (-0.212, -0.06, 1.409),
            (-0.24, -0.025, 1.429),
        ],
        [0.004, 0.034, 0.035, 0.033, 0.02, 0.001],
        "a7a3ae",
        pearl,
    )
    lock(
        [
            (0.057, -0.136, 1.514),
            (-0.016, -0.155, 1.512),
            (-0.09, -0.148, 1.469),
            (-0.151, -0.138, 1.405),
            (-0.195, -0.111, 1.374),
            (-0.207, -0.074, 1.331),
        ],
        [0.002, 0.019, 0.027, 0.031, 0.023, 0.001],
        pink,
        "ff5bb0",
    )
    lock(
        [
            (0.067, -0.125, 1.497),
            (0.021, -0.159, 1.529),
            (-0.047, -0.159, 1.513),
            (-0.101, -0.148, 1.457),
            (-0.143, -0.146, 1.426),
            (-0.179, -0.141, 1.43),
        ],
        [0.002, 0.023, 0.03, 0.021, 0.014, 0.001],
        silver,
        pearl,
    )
    lock(
        [
            (0.042, -0.13, 1.509),
            (0.089, -0.14, 1.514),
            (0.147, -0.112, 1.467),
            (0.183, -0.087, 1.441),
            (0.214, -0.05, 1.45),
        ],
        [0.005, 0.025, 0.033, 0.028, 0.001],
        silver,
        pearl,
    )
    lock(
        [
            (0.101, -0.114, 1.51),
            (0.163, -0.096, 1.49),
            (0.198, -0.067, 1.434),
            (0.211, -0.057, 1.37),
            (0.2, -0.03, 1.32),
        ],
        [0.004, 0.025, 0.03, 0.02, 0.001],
        "a49ca9",
        pearl,
    )
    bone("glasses", (0, -0.052, 1.445), head)
    # The crest is brushed across the part and over the single pink lock.
    for s in (-1, 1):
        lock(
            [
                (0.044, -0.13, 1.514),
                (0.021 + s * 0.053, -0.147, 1.534),
                (s * 0.119, -0.138, 1.504),
                (s * 0.17, -0.126, 1.462),
                (s * 0.2, -0.095, 1.459),
                (s * 0.222, -0.049, 1.492),
            ],
            [0.002, 0.011, 0.016, 0.015, 0.008, 0.0003],
            silver,
            pearl,
        )
        p = V((s * 0.076, -0.187, 1.555 + s * 0.003))
        m = rot(12 * s, "Z") @ rot(-21, "X")
        oval(
            p,
            (0.064, 0.009, 0.059),
            "glasses",
            ink,
            24,
            10,
            m,
            uv=lambda i, j: (690, 644 + 247 * (0.5 + 0.5 * sin(-1.545 + i * 3.09 / 10))),
        )
        tube(
            [p + m @ V((0.064 * cos(t), 0, 0.059 * sin(t))) for t in np.arange(37) * pi / 18],
            0.004,
            "glasses",
            gold,
            6,
            1,
            axis=m @ Y,
        )
        tube(
            [p + m @ V((x, -0.009, z)) for x, z in [(-0.045, 0.009), (-0.035, 0.026), (-0.018, 0.037)]],
            [0.0003, 0.0027, 0.0003],
            "glasses",
            "ecd0b7",
            5,
            3,
        )
        tube(
            [
                (s * 0.139, -0.173, 1.555),
                (s * 0.19, -0.119, 1.51),
                (s * 0.188, -0.045, 1.412),
                (s * 0.18, -0.012, 1.359),
            ],
            0.0035,
            "glasses",
            gold,
        )
    tube([(-0.017, -0.198, 1.562), (0, -0.203, 1.572), (0.017, -0.198, 1.566)], 0.004, "glasses", gold, 7, 4)


hips = "hips"
skirt = [
    # Standing Z, width, depth, then seated Y, Z and inclination of each fold.
    (0.142, 0.184, 0.137, -0.327, 0.178, 0),
    (0.158, 0.184, 0.137, -0.327, 0.194, 0),
    (0.302, 0.175, 0.12, -0.332, 0.335, 0),
    (0.39, 0.182, 0.12, -0.338, 0.425, -8),
    (0.45, 0.184, 0.123, -0.313, 0.476, -43),
    (0.508, 0.183, 0.12, -0.266, 0.514, -73),
    (0.562, 0.187, 0.11, -0.205, 0.547, -86),
    (0.642, 0.196, 0.12, -0.112, 0.57, -84),
    (0.698, 0.194, 0.135, -0.045, 0.575, -62),
    (0.766, 0.189, 0.138, 0.0, 0.594, -20),
    (0.825, 0.192, 0.135, 0.0, 0.635, 0),
]


def dress():
    bone(hips, (0, 0, 0.818), None, 0.055)
    bone("spine.01", (0, 0, 0.87), hips, 0.088)
    bone("spine.02", (0, 0, 0.958), "spine.01", 0.087)
    bone("spine.03", (0, 0, 1.045), "spine.02", 0.088)
    bone("neck", (0, 0, 1.133), "spine.03", 0.082)
    bone(head, (0, 0, 1.215), "neck", 0.231)
    loft(
        [
            (1.022, 0.11, 0.133),
            (1.067, 0.12, 0.14),
            (1.103, 0.105, 0.126),
            (1.138, 0.075, 0.089),
            (1.186, 0.061, 0.068),
            (1.229, 0.06, 0.064),
            (1.28, 0.079, 0.081),
        ],
        ["spine.02", "spine.03", "spine.03", "spine.03", "neck", "neck", head],
        skin,
        28,
    )
    shirt = "fff1db"
    profile = [
        (0.764, 0.208, 0.148, 0.38),
        (0.782, 0.211, 0.151, 0.35),
        (0.836, 0.193, 0.145, 0.29),
        (0.879, 0.182, 0.136, 0.26),
        (0.891, 0.185, 0.142, 0.25),
        (0.904, 0.176, 0.131, 0.24),
        (0.918, 0.18, 0.134, 0.231),
        (0.962, 0.183, 0.141, 0.221),
        (1.014, 0.203, 0.155, 0.235),
        (1.066, 0.214, 0.153, 0.26),
        (1.105, 0.214, 0.132, 0.44),
        (1.134, 0.183, 0.112, 0.477),
        (1.15, 0.117, 0.09, 0.59),
        (1.16, 0.094, 0.082, 0.62),
        (1.2, 0.105, 0.087, 0.76),
    ]
    bone("jacket", (0, 0, 0.764), hips)
    g = ["jacket", "jacket", hips] + ["spine.01"] * 5 + ["spine.02"] + ["spine.03"] * 6
    loft([(z, w - 0.009, d - 0.009) for z, w, d, a in profile[:10]] + [(1.075, 0.19, 0.145)], g[:11], shirt, 36)
    tube(
        [(0.188 * sin(t), -0.145 * cos(t), 1.075 - 0.012 * cos(t)) for t in np.linspace(-0.4, 0.4, 15)],
        0.004,
        "spine.03",
        "ffe5ba",
        6,
        1,
    )
    rows = []
    for z, w, d, a in profile:
        rows.append([V((w * sin(t), -d * cos(t), z)) for t in np.linspace(a, 2 * pi - a, 45)])
    ringgrid(
        rows,
        g,
        violet,
        lambda i, j: (4 + j * 1016 / 44, 6 + 370 * (profile[i][0] - 0.764) / 0.436),
        closed=False,
        cap=False,
    )
    for j in [0, -1]:
        for k, r, col in [(0, 0.008, plum), (0.004, 0.004, gold)]:
            for i in range(len(rows) - 1):
                p, q = rows[i][j] - Y * k, rows[i + 1][j] - Y * k
                # Anchor each end of the piping to its matching tunic row.
                tube([p, q], r, g[i], col, 7, 1)
    for i in (0, 13, 14):
        tube(rows[i], 0.004 if i != 1 else 0.002, g[i], gold, 6, 1)

    # Raised, curling gold braid on either side of the opening, following
    # the changing elliptical sections and weights of the jacket.
    def surface(i, t):
        z, w, d, _ = profile[i]
        return V(((w + 0.003) * sin(t), -(d + 0.003) * cos(t), z))

    for side in (-1, 1):
        for i in (2, 7, 10):
            start = i
            vine, groups = [], []
            for j in range(13):
                q = j / 12
                k = min(13, start + int(q * 3))
                a = q * 3 - int(q * 3)
                t = side * (0.63 + 0.185 * sin(2 * pi * q - 0.75))
                vine.append(surface(k, t).lerp(surface(k + 1, t), a))
                groups.append({g[k]: 1 - a, g[k + 1]: a} if g[k] != g[k + 1] else g[k])
            base = len(verts)
            tube(vine, [0.001 + 0.0035 * sin(pi * j / 12) ** 0.7 for j in range(13)], g[i], gold, 6, 1, axis=Y)
            for j, group in enumerate(groups):
                w = {group: 1.0} if isinstance(group, str) else group
                weights[base + 6 * j : base + 6 * j + 6] = [w] * 6
    for z, w, d, a in [profile[i] for i in (2, 4, 7, 8, 9)]:
        oval(
            (w * sin(a) + 0.011, -d * cos(a), z),
            (0.009, 0.007, 0.009),
            g[profile.index((z, w, d, a))],
            gold,
            9,
            5,
        )
    # The skirt is one wrapped panel with a short overlap, modelled pleats and
    # separate ring controls to carry the cloth over the knees when seated.
    rows, groups = [], []
    for i, (z, w, d, *_) in enumerate(skirt):
        groups.append(bone("hem" if not i else f"drape.{i:02d}", (0, 0, z), hips))
        row = []
        for j, t in enumerate(np.linspace(-0.76, 2 * pi - 0.56, 61)):
            f = (
                1
                + (0.013 + 0.012 * (1 - z)) * sin(12 * t + z)
                + 0.011 * cos(19 * t)
                - 0.055 * (j < 2)
                + 0.029 * (j >= 58)
            )
            row.append(V((w * f * sin(t), -d * f * cos(t), z)))
        rows.append(row)
    start = len(verts)
    ringgrid(
        rows,
        groups,
        teal,
        lambda i, j: (6 + 1012 * j / 60, 385 + 228 * (skirt[i][0] - 0.142) / 0.683),
        closed=False,
        cap=False,
    )
    for i in range(len(rows) - 1):
        a, b = rows[i][-1], rows[i + 1][-1]
        ringgrid(
            [[q, q + X * 0.005 - Y * 0.001] for q in (a, b)], groups[i : i + 2], "efa554", closed=False, cap=False
        )
    tube(rows[0], 0.003, groups[0], gold, 6, 1)
    # Carry the braid and overlap with the same panels as the cloth. Each
    # corner inherits the original ring unchanged in the three older poses.
    for i, ring in enumerate(groups[:9]):
        for side in (".L", ".R"):
            for edge in ("front", "back"):
                bone(ring + "." + edge + side, bones[ring][0], ring)
    for j in range(start, len(verts)):
        ring = next(iter(weights[j]))
        i = groups.index(ring)
        if i >= 9:
            continue
        x, y, z = verts[j]
        # A wider, nearly linear blend at the woven border spreads the pull
        # across adjacent diamonds instead of stretching the central one.
        left = ease(0.5 + x / 0.154)
        if i < 3:
            broad = max(0, min(1, 0.5 + x / 0.151))
            left += (broad - left) * (0.62 if i < 2 else 0.13)
        front = max(0, min(1, 0.5 - y / (2 * skirt[i][2])))
        weights[j] = {
            ring + "." + edge + side: w * v
            for edge, w in (("front", front), ("back", 1 - front))
            for side, v in ((".L", left), (".R", 1 - left))
            if w * v > 0
        }


def limb(s):
    side = ".L" if s > 0 else ".R"
    q = s * 0.092
    thigh = bone("thigh" + side, (q, 0, 0.818), hips, -0.374)
    shin = bone("shin" + side, (q, 0, 0.444), thigh, -0.366)
    # Independent targets keep the planted soles on straight paths even
    # when the player interpolates between two widely spaced knee poses.
    foot = bone("foot" + side, (q, 0, 0.078))
    toe = bone("toe" + side, (q, -0.081, 0.009), foot)
    loft(
        [
            (0.048, 0.033, 0.036),
            (0.076, 0.039, 0.038),
            (0.15, 0.044, 0.046),
            (0.213, 0.055, 0.057),
            (0.313, 0.052, 0.053),
            (0.408, 0.047, 0.049),
            (0.451, 0.047, 0.047),
        ],
        shin,
        skin,
        14,
        centre=(q, 0, 0),
    )
    oval((q, 0, 0.642), (0.049, 0.045, 0.169), thigh, "6d3644", 14, 9)
    sole = [
        (0, 0.052, 0.11, 0, -0.041),
        (0.004, 0.062, 0.117, 0, -0.041),
        (0.019, 0.063, 0.117, 0, -0.041),
        (0.026, 0.061, 0.115, 0, -0.041),
    ]
    start = len(verts)
    loft(sole, foot, "442034", 24, centre=(q, 0, 0))
    uvs[-48:-24] = [
        (752 + 490 * (x - q), 768 + 490 * (y + 0.041))
        for x, y, _ in reversed(verts[start : start + 24])
    ]
    loft(
        [
            (0.021, 0.062, 0.116, 0, -0.041),
            (0.041, 0.064, 0.115, 0, -0.041),
            (0.057, 0.06, 0.108, 0, -0.039),
            (0.068, 0.048, 0.073, 0, -0.018),
        ],
        foot,
        plum,
        24,
        centre=(q, 0, 0),
    )
    oval((q, -0.094, 0.06), (0.036, 0.025, 0.009), foot, gold, 12, 5)
    oval((q, -0.098, 0.068), (0.012, 0.011, 0.007), foot, pink, 10, 5)
    for i in range(start, len(verts)):
        amount = ease((-verts[i][1] - 0.042) / 0.073)
        if amount:
            weights[i] = {foot: 1 - amount, toe: amount}
    x = s * 0.207
    upper = bone("upper_arm" + side, (x, 0, 1.09), "spine.03", -0.257)
    fore = bone("forearm" + side, (x, 0, 0.833), upper, -0.253)
    hand = bone("hand" + side, (x, 0, 0.58), fore, 0.089)
    cuff = [
        (-0.228, 0.061, 0.061),
        (-0.217, 0.067, 0.067),
        (-0.2, 0.069, 0.07),
        (-0.184, 0.073, 0.075),
        (-0.171, 0.068, 0.071),
        (-0.156, 0.077, 0.081),
        (-0.069, 0.085, 0.088),
        (-0.008, 0.086, 0.087),
        (0.038, 0.07, 0.073),
        (0.064, 0.041, 0.044),
        (0.071, 0.012, 0.012),
    ]
    centre = (x, 0, 1.09)
    loft(
        cuff,
        upper,
        violet,
        24,
        centre=centre,
        uv=lambda i, j: (3 + j * 506 / 24, 5 + 365 * (cuff[i][0] + 0.286) / 0.357),
    )
    for z, r, h in [(-0.225, 0.062, gold), (-0.216, 0.067, honey), (-0.208, 0.067, gold)]:
        hoop((x, 0, 1.09 + z), r, 0.004, Z, upper, h, 22)
    loft(
        [
            (-0.271, 0.024, 0.024),
            (-0.25, 0.033, 0.033),
            (-0.215, 0.036, 0.036),
            (-0.128, 0.047, 0.046),
            (-0.064, 0.055, 0.054),
            (-0.012, 0.054, 0.053),
            (0.025, 0.051, 0.051),
            (0.046, 0.035, 0.035),
            (0.054, 0.014, 0.014),
        ],
        fore,
        skin,
        16,
        centre=(x, 0, 0.833),
    )
    if s < 0:
        for i in range(3):
            p = V((x, 0, 0.613 + 0.022 * i))
            hoop(p, 0.042 + i * 0.002, 0.009, Z, fore, gold, 20, 7)
            hoop(p, 0.05 + i * 0.002, 0.0021, Z, fore, honey, 18, 5)
    else:
        bone("phone", (0, 0, 0), hand)
    return hand


def mobile():
    # The screen side points back towards her, +Y. The two back lenses have
    # brass bezels. The camera view is painted in the same atlas as the silk.
    def plate(w, h, r, y, d, col, screen=False):
        rows = []
        for yy, k in [(y + d, 0.001), (y + d - 0.0006, 0), (y - d + 0.0006, 0), (y - d, 0.001)]:
            row = []
            for a in range(4):
                for t in np.linspace(a * pi / 2, (a + 1) * pi / 2, 5):
                    row.append(
                        V(
                            (
                                (w - r) * (1 if a in [0, 3] else -1) + (r - k) * cos(t),
                                yy,
                                (h - r) * (1 if a < 2 else -1) + (r - k) * sin(t),
                            )
                        )
                    )
            rows.append(row)
        ringgrid(rows, ["phone"] * 4, col)
        if screen:
            uvs[-40:-20] = [(905 + q.x * 2410, 772 + q.z * 1490) for q in reversed(rows[0])]

    plate(0.047, 0.091, 0.011, 0, 0.008, "231a2b")
    plate(0.0476, 0.0916, 0.011, 0, 0.004, "54435a")
    plate(0.042, 0.085, 0.008, 0.009, 0.0015, "112242", True)
    for z in (0.069, 0.045):
        hoop((-0.028, -0.01, z), 0.01, 0.002, -Y, "phone", gold, 12)
        oval((-0.028, -0.011, z), (0.009, 0.004, 0.009), "phone", "15243e", 10, 6)
        oval((-0.03, -0.015, z + 0.002), (0.003, 0.001, 0.003), "phone", "68bad1", 7, 4)
    oval((-0.006, -0.009, 0.07), (0.005, 0.002, 0.005), "phone", gilt, 8, 4)


def hands():
    # Palm and fingers are cut in local coordinates about the wrist.
    for s in (-1, 1):
        hand = "hand." + ("L" if s > 0 else "R")
        p = bones[hand][0]

        def at(x, y, z, p=p, s=s):
            return p + V((x * s, y, z))

        if s > 0:
            oval(at(-0.001, -0.001, 0.034), (0.025, 0.032, 0.048), hand, skin, 14, 9)
            for i in range(3):
                a = 0.025 + 0.02 * i
                tube(
                    [
                        at(0.002, -0.016, a),
                        at(-0.011, -0.036, a),
                        at(-0.034, -0.043, a + 0.002),
                        at(-0.056, -0.043, a + 0.005),
                    ],
                    [0.015, 0.014, 0.012, 0.008],
                    hand,
                    skin,
                    9,
                    2,
                )
            tube(
                [at(-0.005, 0.009, 0.018), at(-0.019, 0.027, 0.041), at(-0.046, 0.022, 0.066)],
                [0.018, 0.014, 0.01],
                hand,
                skin,
                9,
                3,
            )
        else:
            oval(at(0, 0, 0.04), (0.043, 0.024, 0.056), hand, skin, 14, 9)
            oval(at(0.012, 0, 0.084), (0.03, 0.021, 0.039), hand, skin, 14, 8)
            tube(
                [
                    at(-0.024, 0, 0.055),
                    at(-0.026, 0, 0.101),
                    at(-0.024, -0.002, 0.126),
                    at(-0.024, -0.002, 0.132),
                ],
                [0.017, 0.015, 0.012, 0.003],
                hand,
                skin,
                10,
                2,
            )
            tube(
                [
                    at(-0.019, 0, 0.023),
                    at(-0.044, -0.008, 0.044),
                    at(-0.059, -0.009, 0.066),
                    at(-0.06, -0.008, 0.073),
                ],
                [0.021, 0.017, 0.011, 0.003],
                hand,
                skin,
                9,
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
    # Put the bind phone in the hand as well as in each clip. The bind
    # skeleton remains useful in Blender with its action disabled.
    start = len(verts)
    mobile()
    grip = V((0.153, -0.021, 0.651))
    bones["phone"] = (grip, "hand.L", 0.085)
    verts[start:] = [tuple(V(p) + grip) for p in verts[start:]]
    hands()
    features()
    coiffure()
    print("Y2 triangles", sum(len(p) - 2 for p in faces), "vertices", len(verts), flush=True)
    material = bpy.data.materials.new("Orchid silk • hand painted")
    material.use_nodes = True
    tree = material.node_tree
    paint_node = tree.nodes.new("ShaderNodeTexImage")
    paint_node.image = save_atlas()
    paint_node.location = (-580, 320)
    bsdf = tree.nodes.get("Principled BSDF")
    tree.links.new(paint_node.outputs[0], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.55
    collection = kit.coll("Yaisai")
    body = kit.obj("Yai Sai", verts, faces, material, "Yaisai", True)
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
    arm = bpy.data.armatures.new("Yaisai")
    rig = bpy.data.objects.new("YaisaiRig", arm)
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


GAIT = {"walk": (16, 1.6), "run": (12, 4.5)}


def pose(clip, t):
    if clip in GAIT:
        transforms = stride(clip, t)
    elif clip in ACTING:
        transforms = acting_pose(clip, t)
    else:
        transforms = original_pose(clip, t)
    for name, (_, parent, _) in bones.items():
        if name not in transforms:
            transforms[name] = transforms[parent]
    return transforms


# Keys following the last flat contact. Y is backwards, Z is the ankle,
# pitch rolls the sole, and the last column flexes the ball of the foot.
RECOVERY = {
    "walk": [
        (0.309, 0.132, 21, -10),
        (0.286, 0.168, 30, -9),
        (0.191, 0.169, 26, -5),
        (0.042, 0.151, 17, -2),
        (-0.122, 0.129, 7, 0),
        (-0.244, 0.115, -5, 0),
        (-0.297, 0.102, -10, 0),
    ],
    "run": [
        (0.377, 0.204, 37, -15),
        (0.354, 0.238, 52, -11),
        (0.269, 0.251, 61, -6),
        (0.128, 0.245, 50, -2),
        (-0.029, 0.204, 34, 0),
        (-0.193, 0.162, 14, 0),
        (-0.310, 0.131, -3, 0),
        (-0.338, 0.134, -10, 0),
    ],
}


def footfall(clip, t):
    length, speed = GAIT[clip]
    end = length - len(RECOVERY[clip]) - 1
    frame = t % 1 * length
    reach = speed * end / 48
    if frame <= end:
        return (-reach + frame * speed / 24, 0.078, 0, 0)
    keys = [(reach, 0.078, 0, 0), *RECOVERY[clip], (-reach, 0.078, 0, 0)]
    j = int(frame) - end
    return tuple(a + (b - a) * (frame % 1) for a, b in zip(keys[j], keys[j + 1]))


def stride(clip, t):
    run = clip == "run"
    f = 2 * pi * t
    m = {}

    def place(name, p, r=I):
        m[name] = Matrix.Translation(p) @ r.to_4x4() @ Matrix.Translation(-bones[name][0])

    def base(name):
        p, parent, _ = bones[name]
        return m[parent] @ p

    def follow(name, r):
        place(name, base(name), m[bones[name][1]].to_3x3() @ r)

    def bend(upper, lower, end, pole, a, b):
        p = base(upper)
        line = end - p
        axis = line.normalized()
        pole = (pole - axis * pole.dot(axis)).normalized()
        along = (line.length_squared + a * a - b * b) / (2 * line.length)
        joint = p + axis * along + pole * sqrt(max(0, a * a - along * along))
        place(upper, p, (-Z).rotation_difference(joint - p).to_matrix())
        place(lower, joint, (-Z).rotation_difference(end - joint).to_matrix())
        return p, joint, end

    # The load arrives after contact. The pelvis leads, the ribcage opposes
    # it, and the chin floats above the shoulder line.
    weight = sin(f + (0.78 if run else 0))
    lead = cos(f - (0.51 if run else 0.12))
    drop = -0.065 - 0.046 * sin(2 * f) if run else -0.054 - 0.023 * sin(2 * f)
    centre = V(((0.025 if run else 0.041) * weight, 0, 0.818 + drop))
    twist = -(13 if run else 9) * lead
    bank = -(5 if run else 4) * weight
    place(hips, centre, rot(twist, "Z") @ rot(bank, "Y"))
    hike = 0.5 - 0.5 * cos(2 * f - 0.15) if run else 0
    follow("jacket", rot(-12 * hike, "X"))
    lean = (13 + 2.6 * sin(2 * f - 0.45)) if run else (3 + 1.3 * sin(2 * f - 0.45))
    for i in range(3):
        follow(f"spine.{i + 1:02d}", rot(-0.58 * twist, "Z") @ rot(lean / 3, "X") @ rot(-0.45 * bank, "Y"))
    for name, k in (("neck", 0.3), (head, 0.7)):
        follow(name, rot(k * (0.56 * twist + 5), "Z") @ rot(-k * (lean + 5 - 2 * sin(2 * f - 1)), "X"))
    follow("glasses", rot((1.9 if run else 0.5) * sin(2 * f - 1.7), "X"))
    m["smile"] = m[head] @ Matrix.Translation((0, 0, -0.004 if run else -0.001))
    for side, s in ((".L", 1), (".R", -1)):
        drag = sin(2 * f - 1.2 - 0.16 * s)
        follow("curl" + side, rot(3 * weight + 2 * s * drag, "Y") @ rot((5 if run else 2) * drag, "X"))
        follow("blossom" + side, rot(10 * sin(f - 0.62) + s * 6 * drag, "Y") @ rot(12 * drag, "X"))
        y, z, pitch, flex = footfall(clip, t + (0 if s == 1 else 0.5))
        ankle = V((s * 0.083, y, z))
        place("foot" + side, ankle, rot(pitch, "X"))
        follow("toe" + side, rot(flex, "X"))
        hip, knee, ankle = bend("thigh" + side, "shin" + side, ankle, -Y, 0.374, 0.366)

        # Lift the split sides of the border over the recovering instep.
        # Sample the bent leg at each fold, then leave room around the knee.
        for i, (rest, *_) in enumerate(skirt):
            ring = f"drape.{i:02d}" if i else "hem"
            m[ring] = m[hips]
            if i >= 9:
                if i == 9 and run:
                    follow(ring, rot(-13 * hike, "X"))
                continue
            low = (0.766 - rest) / 0.624
            height = rest + drop * (1 - low) + (z - 0.078) * low**1.4
            p, q = (ankle, knee) if height < knee.z else (knee, hip)
            axis = p.lerp(q, (height - p.z) / max(0.001, q.z - p.z))
            trail = 0.014 * low * sin(2 * f - 0.65)
            flare = low * (0.016 + 0.017 * abs(lead))
            for edge, sign in (("front", -1), ("back", 1)):
                tuck = ease((ankle.y - knee.y - 0.20) / 0.15)
                catch = tuck * low**2
                tilt = (0.053 if run else 0.033) * catch
                swing = axis.y + trail + sign * (flare + 0.035 * catch)
                shift = V((axis.x - 0.092 * s, swing, height - rest + sign * tilt))
                m[ring + "." + edge + side] = Matrix.Translation(shift)

    # The filming wrist damps the bounce. The other arm drives the stride
    # with a folded elbow in the sprint and a loose pendulum on the walk.
    phone = V((0.152 + 0.017 * weight, -0.419 if run else -0.33, (1.19 if run else 1.035) + 0.48 * drop))
    phone_m = rot(8 + 4 * lead, "Z") @ rot(-12 + 2 * sin(2 * f - 0.7), "X")
    place("phone", phone, phone_m)
    for side, s in ((".L", 1), (".R", -1)):
        if s > 0:
            hand = phone + phone_m @ V((0.054, 0.021, -0.071))
            wrist = phone_m
        else:
            drive = cos(f - (0.35 if run else 0.16))
            if run:
                hand = V((-0.324 + 0.042 * drive, -0.183 - 0.226 * drive, 0.939 + drop + 0.174 * drive))
                wrist = rot(40, "Z") @ rot(48 - 29 * drive, "X") @ rot(-16, "Y")
            else:
                hand = V((-0.303 + 0.014 * weight, -0.084 - 0.221 * drive, 0.632 + drop + 0.085 * drive**2 + 0.044 * drive))
                wrist = rot(101, "Z") @ rot(-161 + 34 * drive, "Y")
        bend("upper_arm" + side, "forearm" + side, hand, V((0.58 * s, 0.62, -1)), 0.257, 0.253)
        place("hand" + side, hand, wrist)
    return m


def acting_pose(clip, t):
    """Return one pose for ``talk``, ``cheer``, ``lookup`` or ``sit``."""
    seated = clip == "sit"
    transforms = original_pose("film" if seated else "stand", 0 if clip == "cheer" else t)

    def put(name, point, rotation=I):
        transforms[name] = (
            Matrix.Translation(point)
            @ rotation.to_4x4()
            @ Matrix.Translation(-bones[name][0])
        )

    def follow(name, rotation=I):
        point, parent, _ = bones[name]
        transforms[name] = (
            transforms[parent]
            @ Matrix.Translation(point)
            @ rotation.to_4x4()
            @ Matrix.Translation(-point)
        )

    def anchor(name):
        return transforms[bones[name][1]] @ bones[name][0]

    def aim(name, start, end):
        direction = end - start
        if direction.length < 1e-7:
            return
        put(name, start, (-Z).rotation_difference(direction.normalized()).to_matrix())

    def solve_arm(side, target, hand_rotation, pole_forward=0.18):
        sign = 1 if side == ".L" else -1
        upper = "upper_arm" + side
        forearm = "forearm" + side
        hand = "hand" + side
        shoulder = anchor(upper)
        reach = target - shoulder
        span = max(1e-5, min(reach.length, 0.5095))
        direction = reach.normalized()
        pole = V((sign * 0.67, pole_forward, -1.0))
        pole = pole - direction * pole.dot(direction)
        if pole.length < 1e-5:
            pole = V((sign, 0.0, 0.0))
        pole.normalize()
        upper_length, forearm_length = 0.257, 0.253
        along = (span * span + upper_length**2 - forearm_length**2) / (2.0 * span)
        bend = sqrt(max(0.0, upper_length**2 - along**2))
        elbow = shoulder + direction * along + pole * bend
        aim(upper, shoulder, elbow)
        aim(forearm, elbow, target)
        put(hand, target, hand_rotation)

    def refresh_face(overlap=0.0, smile=0.0):
        transforms["smile"] = transforms[head] @ Matrix.Translation((0.0, 0.0018 * smile, -0.006 * smile))
        for side, sign in ((".L", 1), (".R", -1)):
            follow(
                "curl" + side,
                rot(sign * overlap, "Y") @ rot(0.55 * overlap, "X"),
            )
            follow("blossom" + side, rot(2.1 * overlap + sign * overlap, "Y"))

    def follow_skirt(root, swing=0.0):
        for index, (z, *_) in enumerate(skirt):
            name = "hem" if index == 0 else f"drape.{index:02d}"
            put(name, V((0.0, 0.0, z)) + root * min(1.0, z / 0.74), rot(swing * (0.86 - z), "Z"))

    def legs(lift=0.0, compression=0.0):
        for side, sign in ((".L", 1), (".R", -1)):
            hip = anchor("thigh" + side)
            ankle = V((0.092 * sign, 0.0, 0.078 + lift))
            reach = ankle - hip
            axis = reach.normalized()
            forward = -Y
            pole = (forward - axis * axis.dot(forward)).normalized()
            along = (reach.length_squared + 0.374**2 - 0.366**2) / (2 * reach.length)
            knee = hip + axis * along + pole * sqrt(max(0.018**2, 0.374**2 - along**2))
            put("foot" + side, ankle)
            aim("shin" + side, knee, ankle)
            aim("thigh" + side, hip, knee)
        for i, (z, *_) in enumerate(skirt):
            name = "hem" if not i else f"drape.{i:02d}"
            bow = max(0, 1 - abs(z - 0.444) / 0.32)
            transforms[name] = Matrix.Translation((0, -compression * bow, lift * (1 - min(1, z / 0.74)))) @ transforms[name]

    phase = 2.0 * pi * t

    if clip == "talk":
        # She stays engaged with the friend on her right, with two explanatory
        # beats, a phone-showing beat, and a shoulder laugh near the end.
        explain = (0.5 - 0.5 * cos(2.0 * phase)) * (0.88 + 0.12 * sin(phase))
        show = ease((t - 0.33) / 0.10) * ease((0.66 - t) / 0.10)
        laugh = ease((t - 0.67) / 0.08) * ease((0.90 - t) / 0.09)
        sway = sin(phase)
        root = V((-0.012 - 0.008 * explain, 0.0, -0.006 * laugh))
        put(hips, bones[hips][0] + root, rot(-2.2 - 1.8 * sway, "Z"))
        follow("jacket")
        follow_skirt(root, 2.0 * sway)
        for index in range(3):
            follow(
                f"spine.{index + 1:02d}",
                rot((-7.5 - 3.0 * show) / 3.0, "Z")
                @ rot((1.8 * sway - 3.5 * laugh) / 3.0, "X")
                @ rot((-2.0 * laugh) / 3.0, "Y"),
            )
        chuckle = laugh * (0.5 - 0.5 * cos(phase * 8))
        transforms["spine.03"] = Matrix.Translation((0, 0, 0.021 * chuckle)) @ transforms["spine.03"]
        legs(compression=0.016 * laugh)
        follow("neck", rot(-7.0, "Z") @ rot(2.0 - 2.0 * laugh, "X"))
        follow(
            head,
            rot(-16.0 - 5.0 * sway + 10.0 * show, "Z")
            @ rot(4.0 - 3.0 * laugh + 4.5 * chuckle + 7.0 * show, "X")
            @ rot(-4.0 - 3.0 * sway, "Y"),
        )

        phone_rotation = rot(12.0 + 50.0 * show, "Z") @ rot(-18.0 + 9.0 * show, "X")
        phone_point = V((0.118 - 0.105 * show, -0.302 - 0.025 * show, 1.04 + 0.038 * show))
        put("phone", phone_point, phone_rotation)
        left_target = phone_point + phone_rotation @ V((0.054, 0.021, -0.071))
        solve_arm(".L", left_target, phone_rotation)

        gesture = sin(2.0 * phase - 0.3) + 0.22 * sin(phase)
        right_target = V(
            (
                -0.34 - 0.045 * explain,
                -0.18 - 0.035 * cos(phase),
                0.89 + 0.18 * explain + 0.035 * gesture,
            )
        )
        right_rotation = rot(18.0 + 15.0 * gesture, "X") @ rot(-92.0 + 26.0 * gesture, "Y")
        solve_arm(".R", right_target, right_rotation, 0.28)
        refresh_face(2.0 * sin(phase - 0.4) + chuckle, max(0.65 * laugh, 0.48 * explain, chuckle))

    elif clip == "cheer":
        # A single joyful hop.  The smooth envelope makes frame 0 and frame 40
        # exactly the approved first stand pose.
        if t == 0 or t == 1:
            return transforms
        frame = 40 * t
        raise_arms = ease((frame - 3) / 11) * ease((40 - frame) / 16)
        lift = max(0, 0.5 * 9.81 * (frame - 13) * (21 - frame) / 24**2)
        anticipation = ease(frame / 7) * ease((13 - frame) / 6)
        landing = ease((frame - 21) / 4) * ease((36 - frame) / 11)
        dip = 0.047 * anticipation + 0.06 * landing
        root = V((-0.025 * (1 - raise_arms), 0, lift - dip))
        put(hips, bones[hips][0] + root)
        follow("jacket")
        follow_skirt(root, -3.0 * sin(phase) * raise_arms)
        legs(lift, 0.76 * sqrt(dip))
        for index in range(3):
            follow(f"spine.{index + 1:02d}", rot(1 - raise_arms, "Z") @ rot(38 * dip - 1.7 * raise_arms, "X"))
        for name, k in (("neck", 0.27), ("head", 0.73)):
            follow(name, rot(k * 19 * (1 - raise_arms), "Z") @ rot(k * (25 - 35 * raise_arms), "X") @ rot(-2 * k, "Y"))
        base_phone = V((0.122, -0.306, 1.047))
        phone_point = base_phone.lerp(V((0.29, -0.212, 1.464)), raise_arms) + V((0, 0, lift - dip))
        phone_rotation = rot(15 - 22 * raise_arms, "Z") @ rot(-22 + 12 * raise_arms, "X")
        put("phone", phone_point, phone_rotation)
        solve_arm(".L", phone_point + phone_rotation @ V((0.054, 0.021, -0.071)), phone_rotation, 0.15)
        right = V((-0.309, -0.105, 0.611)).lerp(V((-0.365, -0.117, 1.486)), raise_arms)
        right += V((-0.216 * sin(pi * raise_arms), -0.136 * sin(pi * raise_arms), lift - dip))
        solve_arm(".R", right, rot(32 * (1 - raise_arms), "Z") @ rot(-176 + 170 * raise_arms, "Y"), 0.15)
        refresh_face(5.0 * sin(2 * phase - 0.8) * raise_arms, raise_arms)

    elif clip == "lookup":
        # The raised filming silhouette is held for the whole loop.  A slow
        # leftward pan eases out and returns, with quieter secondary motion.
        pan = 23.0 * (0.5 - 0.5 * cos(phase))
        breathe = 0.5 - 0.5 * cos(2.0 * phase)
        root = V((0.012 * sin(phase), 0.0, -0.004 * breathe))
        put(hips, bones[hips][0] + root, rot(0.35 * pan, "Z"))
        follow("jacket")
        follow_skirt(root, -1.8 * sin(phase))
        for index in range(3):
            follow(
                f"spine.{index + 1:02d}",
                rot((0.48 * pan) / 3.0, "Z") @ rot((-5.0 - 1.5 * breathe) / 3.0, "X"),
            )
        legs(compression=0.012 * breathe)
        follow("neck", rot(0.09 * pan, "Z") @ rot(-9.0, "X"))
        follow(head, rot(0.22 * pan, "Z") @ rot(-20.0 - 2.0 * breathe, "X") @ rot(-2.0, "Y"))

        phone_rotation = rot(pan, "Z") @ rot(-43.0 - 2.0 * breathe, "X")
        phone_point = rot(pan, "Z") @ V((0.024, -0.296, 1.443 + 0.008 * breathe))
        put("phone", phone_point, phone_rotation)
        left_target = phone_point + phone_rotation @ V((0.054, 0.021, -0.071))
        right_target = phone_point + phone_rotation @ V((-0.078, 0.024, -0.086))
        solve_arm(".L", left_target, phone_rotation, 0.08)
        solve_arm(".R", right_target, phone_rotation @ rot(27.0, "Y") @ rot(66.0, "Z"), 0.08)
        refresh_face(2.8 * sin(phase - 0.55), 0.18 + 0.12 * breathe)

    else:  # sit
        # Relax the formal filming pose into a lap-held phone, curious glances,
        # and asynchronous dangling feet suited to the red truck bench.
        glance = 26.0 * sin(phase) + 3.5 * sin(3 * phase)
        swing = sin(phase)
        other_swing = sin(phase + 0.85)
        settle = 0.5 - 0.5 * cos(2.0 * phase)
        for index in range(3):
            follow(
                f"spine.{index + 1:02d}",
                rot((0.22 * glance) / 3.0, "Z") @ rot((4.0 + settle) / 3.0, "X"),
            )
        follow("neck", rot(0.30 * glance, "Z") @ rot(3.0, "X"))
        follow(head, rot(0.70 * glance, "Z") @ rot(9.0 - 2.0 * settle, "X") @ rot(3.0 * sin(phase), "Y"))

        for side, sign, foot_swing in ((".L", 1, swing), (".R", -1, other_swing)):
            hip_point = anchor("thigh" + side)
            knee = V((0.092 * sign, -0.331, 0.457))
            ankle = V((0.092 * sign, -0.326 + 0.034 * foot_swing, 0.092 + 0.005 * foot_swing**2))
            put("foot" + side, ankle, rot(5.5 * foot_swing, "X"))
            aim("shin" + side, knee, ankle)
            aim("thigh" + side, hip_point, knee)

        phone_rotation = rot(3.0 * sin(phase), "Z") @ rot(68.0, "X")
        phone_point = V((0.025, -0.308, 0.703 + 0.006 * settle))
        put("phone", phone_point, phone_rotation)
        left_target = phone_point + phone_rotation @ V((0.054, 0.021, -0.071))
        right_target = phone_point + phone_rotation @ V((-0.070, 0.021, -0.082))
        solve_arm(".L", left_target, phone_rotation, 0.32)
        solve_arm(".R", right_target, phone_rotation @ rot(25.0, "Y") @ rot(64.0, "Z"), 0.32)
        refresh_face(2.2 * sin(phase - 0.5), 0.16 + 0.12 * settle)

    return transforms


def original_pose(clip, t):
    # Absolute bone transforms in character space. Analytic arm targets keep
    # the phone rigid in both grips and both shoes planted through the bounce.
    transforms = {}

    def put(name, p, m=I):
        transforms[name] = Matrix.Translation(p) @ m.to_4x4() @ Matrix.Translation(-bones[name][0])

    def follow(name, delta=I):
        p, parent, _ = bones[name]
        transforms[name] = transforms[parent] @ Matrix.Translation(p) @ delta.to_4x4() @ Matrix.Translation(-p)

    def anchor(g):
        return transforms[bones[g][1]] @ bones[g][0]

    def aim(g, p, q):
        put(g, p, (-Z).rotation_difference((q - p).normalized()).to_matrix())

    f = 2 * pi * t
    sit = clip == "film"
    wave = clip == "wave"
    raise_arm = ease(t / 0.29) * ease((1 - t) / 0.29) if wave else 0
    up = 0.5 - 0.5 * cos(f)
    look = ease((t - 0.09) / 0.23) * ease((0.92 - t) / 0.2) if not wave else ease(t / 0.18) * ease((1 - t) / 0.18)
    sway = sin(f)
    lift = 0.016 * ease((t - 0.33) / 0.13) * ease((0.65 - t) / 0.13) if sit else 0.004 * sin(2 * f)
    drop = -0.022 * raise_arm * (0.55 + 0.45 * cos(2 * f)) if wave else 0
    pan = 6 + 14 * up
    root = V((0, 0, -0.257)) if sit else V((-0.025 + 0.008 * sway, 0, drop))
    put(hips, bones[hips][0] + root)
    if sit:
        put("jacket", (0, -0.017, 0.578), rot(-31, "X"))
    else:
        follow("jacket")
    for i, (z, w, d, y, h, angle) in enumerate(skirt):
        name = "hem" if not i else f"drape.{i:02d}"
        if sit:
            put(name, (0, y, h), rot(angle, "X"))
        else:
            put(name, V((0, 0, z)) + root * min(1, z / 0.74), rot(1.2 * sway * (0.85 - z), "Z"))
    for i in range(3):
        g = f"spine.{i + 1:02d}"
        follow(
            g, rot((pan * 0.46 if sit else (3 - 5 * look)) / 3, "Z") @ rot((4 if sit else 0.7 * sway) / 3, "X")
        )
        transforms[g] = Matrix.Translation(Z * lift / 3) @ transforms[g]
    yaw = pan if sit else 19 - 21 * look
    nod = 10 * ease((t - 0.41) / 0.095) * ease((0.64 - t) / 0.135)
    pitch = -14 - 4 * up + nod if sit else 25 - 23 * look
    pitch += 12.4 * raise_arm
    roll = 2.5 * sway if sit else -2 + 5 * look + 3.2 * raise_arm
    for g, k in [("neck", 0.27), (head, 0.73)]:
        follow(g, rot(k * yaw, "Z") @ rot(k * pitch, "X") @ rot(k * roll, "Y"))
    follow("smile")
    transforms["smile"] = transforms[head] @ Matrix.Translation((0, 0.0016 * raise_arm, -0.006 * raise_arm))
    for side in (".R", ".L"):
        s = 1 if side == ".L" else -1
        follow("curl" + side, rot(2 * s * sin(f) + 0.8 * sin(2 * f), "Y") @ rot(1.4 * sin(2 * f), "X"))
        follow("blossom" + side, rot(6 * sin(2 * f) + s * 3 * sin(3 * f), "Y"))
        q = 0.092 * s
        k = V((q, -0.331 if sit else -0.018, 0.457 if sit else 0.444 + drop * 0.5))
        ankle = V((q, -0.326 if sit else 0, 0.078))
        put("foot" + side, ankle)
        aim("shin" + side, k, ankle)
        aim("thigh" + side, anchor("thigh" + side), k)
    if sit:
        phone_m = rot(pan, "Z") @ rot(-17 - 3 * up, "X")
        phone_p = rot(pan, "Z") @ V((0.012, -0.384, 1.055 + lift + 0.009 * up))
    else:
        phone_m = rot(15 - 5 * look, "Z") @ rot(-22 + 13 * look, "X")
        phone_p = V((0.122 + 0.011 * sway, -0.306 + 0.034 * look, 1.047 - 0.024 * look + drop + lift))
    put("phone", phone_p, phone_m)
    for s, side in [(-1, ".R"), (1, ".L")]:
        u, g, h = "upper_arm" + side, "forearm" + side, "hand" + side
        a = anchor(u)
        if s > 0:
            b = phone_p + phone_m @ V((0.054, 0.021, -0.071))
            hand_m = phone_m
        elif sit:
            b = phone_p + phone_m @ V((-0.078, 0.025, -0.087))
            hand_m = phone_m @ rot(28, "Y") @ rot(67, "Z")
        else:
            wag = sin(4 * pi * max(0, min(1, (t - 0.235) / 0.53)))
            b0 = V((-0.309, -0.105, 0.611 + drop))
            b1 = V((-0.414 + 0.048 * wag, -0.24, 1.29 + drop + 0.009 * cos(4 * f)))
            b = b0.lerp(b1, raise_arm)
            b.x -= 0.117 * sin(raise_arm * pi)
            b.y -= 0.158 * sin(raise_arm * pi)
            hand_m = rot(32 * (1 - raise_arm), "Z") @ rot(-176 + raise_arm * (168 + 22 * wag), "Y")
        span = (b - a).length
        direction = (b - a).normalized()
        pole = V((s * 0.67, 0.15, -1.0))
        pole = (pole - pole.dot(direction) * direction).normalized()
        along = (span * span + 0.257**2 - 0.253**2) / (2 * span)
        elbow = a + direction * along + pole * sqrt(max(0, 0.257**2 - along**2))
        aim(u, a, elbow)
        aim(g, elbow, b)
        put(h, b, hand_m)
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
    scene.cycles.samples = 5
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
    cam.data.ortho_scale = 6.0
    scene.render.resolution_x = 960
    scene.render.resolution_y = 580
    scene.render.resolution_percentage = 100
    body.hide_render = True
    grid = poses and len(poses) == 32
    contact = poses and len(poses) in (12, 32)
    if grid:
        scene.cycles.samples = 3
        light((5, -3, 3), "ffe9d7", 390, 5)
        scene.render.resolution_x = 1536
        cam.data.ortho_scale = 9.6
    if contact:
        scene.render.resolution_y = 1152 if grid else 864
        cam.location.z = 0.83
    for i, (clip, t, angle) in enumerate(poses or [("stand", 0.5, a) for a in (0, 90, 180, 38)]):
        transforms = pose(clip, t)
        points = [
            sum((transforms[b] @ V(p) * f for b, f in w.items()), V((0, 0, 0))) for p, w in zip(verts, weights)
        ]
        me = body.data.copy()
        me.vertices.foreach_set("co", np.array(points, np.float32).ravel())
        me.update()
        for k in range(1 if contact else 2):
            copy = bpy.data.objects.new("Study", me)
            scene.collection.objects.link(copy)
            copy.rotation_euler.z = deg(angle)
            scale = 2.82 if k else 1
            copy.scale = (scale,) * 3
            copy.location = (
                (i - 1.5) * 1.5,
                0,
                (-0.115 - scale * (1.62 - (0.257 if clip == "film" else 0))) if k else 0.10,
            )
            if contact:
                copy.location = ((i % 4 - 1.5) * 1.5, 0, (1 - i // 4) * 1.8)
            if grid:
                copy.location = ((i % 8 - 3.5) * 1.2, 0, (1.5 - i // 8) * 1.8)
    scene.render.filepath = str(HERE / "scratch" / f"sheet-{number}.png")
    bpy.ops.render.render(write_still=True)


MATERIALS = {}


def _collection(name):
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


def _link(obj, collection="Beauty"):
    _collection(collection).objects.link(obj)
    return obj


def _mat(name, colour, rough=0.55, metal=0.0, glow=0.0):
    key = (name, colour, rough, metal, glow)
    if key in MATERIALS:
        return MATERIALS[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = (*kit.lin(colour), 1)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if glow:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = glow
    MATERIALS[key] = m
    return m


def _cube(name, loc, scale, material, bevel=0.025, rotation=(0, 0, 0), collection="Beauty"):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rotation)
    o = bpy.context.object
    o.name = name
    o.scale = tuple(s / 2 for s in scale)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new("Soft handmade edges", "BEVEL")
        mod.width = min(bevel, min(scale) * 0.22)
        mod.segments = 2
    o.data.materials.append(material)
    for c in tuple(o.users_collection):
        c.objects.unlink(o)
    return _link(o, collection)


def _sphere(name, loc, scale, material, segments=16, rings=8, collection="Beauty"):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    for c in tuple(o.users_collection):
        c.objects.unlink(o)
    return _link(o, collection)


def _cylinder(name, a, b, radius, material, vertices=10, collection="Beauty"):
    a, b = Vector(a), Vector(b)
    direction = b - a
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=direction.length, location=(a + b) / 2
    )
    o = bpy.context.object
    o.name = name
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = direction.to_track_quat("Z", "Y")
    o.data.materials.append(material)
    for c in tuple(o.users_collection):
        c.objects.unlink(o)
    return _link(o, collection)


def _paper_lantern(name, loc, radius=0.18, colour="#ffad62", squash=1.25, tassel=True):
    # Folding octagonal paper lanterns with a cut-paper petal on every panel.
    # The skirt of each is eight narrow strips suspended from a bamboo hoop.
    materials = [
        _mat("paper " + colour, colour, 0.77, glow=1.75),
        _mat("bamboo rim", "#703421", 0.64),
        _mat("pressed gold leaf", "#ec9e38", 0.45, 0.39),
        _mat("paper cutouts", "#a82f3d", 0.68, glow=0.22),
        _mat("silk tails " + colour, colour, 0.69, glow=0.56),
    ]
    points, panels, shaders = [], [], []

    def face(items, index):
        panels.append(tuple(range(len(points), len(points) + len(items))))
        points.extend(items)
        shaders.append(index)

    def corner(i, z, r):
        a = i * pi / 4 + pi / 8
        return V(loc) + radius * V((r * sin(a), -r * cos(a), z * squash))

    for i in range(8):
        levels = [(-0.93, 0.57), (-0.86, 0.59), (-0.5, 1), (0.48, 1), (0.83, 0.58), (0.90, 0.6)]
        for k, ((z1, w1), (z2, w2)) in enumerate(pairwise(levels)):
            face(
                [corner(i, z1, w1), corner(i + 1, z1, w1), corner(i + 1, z2, w2), corner(i, z2, w2)],
                [1, 0, 0, 0, 1][k],
            )
            face(
                [
                    corner(i, z1, w1 + 0.009),
                    corner(i + 0.041, z1, w1 + 0.009),
                    corner(i + 0.041, z2, w2 + 0.009),
                    corner(i, z2, w2 + 0.009),
                ],
                2,
            )
        c = corner(i + 0.5, -0.035, 0.929)
        d = corner(i + 1, 0, 1) - corner(i, 0, 1)
        for k, w in [(3, 0.17), (2, 0.088)]:
            face([c - Z * w * radius * 1.67, c + d * w, c + Z * w * radius * 2.06, c - d * w], k)
            c += (c - V(loc)) * 0.007
        if tassel:
            a, b = corner(i, -0.925, 0.52), corner(i + 0.34, -0.925, 0.52)
            down = radius * (Z * (-0.8 - 0.12 * sin(i * 3.4)) + X * (0.041 * sin(i * 1.6)))
            face([a, b, b + down, (a + b) * 0.5 + down * 0.86, a + down], 4)
    return kit.obj(name, points, (panels, shaders), materials, "Beauty")


def _light(name, loc, energy, colour, size=3.0, kind="AREA"):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = kit.lin(colour)
    if kind == "AREA":
        data.shape = "DISK"
        data.size = size
    elif kind == "POINT":
        data.shadow_soft_size = size
    o = _link(bpy.data.objects.new(name, data), "Stage")
    o.location = loc
    return o


def _aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


def _camera(name, loc, aim, lens, fstop, focus=None):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.sensor_width = 36
    data.dof.use_dof = True
    data.dof.aperture_fstop = fstop
    data.dof.focus_distance = (Vector(focus or aim) - Vector(loc)).length
    data.dof.aperture_blades = 8
    data.dof.aperture_ratio = 1.0
    o = _link(bpy.data.objects.new(name, data), "Stage")
    o.location = loc
    _aim(o, aim)
    bpy.context.scene.camera = o
    return o


def _clear_stage():
    for name in ("Beauty", "Stage"):
        coll = bpy.data.collections.get(name)
        if coll:
            for o in list(coll.objects):
                bpy.data.objects.remove(o, do_unlink=True)


def _world(colour, strength=0.12):
    w = bpy.context.scene.world or bpy.data.worlds.new("Postcard World")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*kit.lin(colour), 1)
    bg.inputs["Strength"].default_value = strength


def _shop_floor():
    floor = _mat("warm terra cotta", "#7c493c", 0.82)
    grout = _mat("tile grout", "#4c3230", 0.9)
    _cube("Shop floor", (0, 0.15, -0.055), (7.2, 8.0, 0.11), floor, 0.01)
    for x in np.arange(-3.5, 3.6, 0.72):
        _cube("floor joint", (x, -0.2, 0.006), (0.006, 7.0, 0.003), grout, 0)
    for y in np.arange(-3.5, 3.5, 0.72):
        _cube("floor joint", (0, y, 0.007), (7.0, 0.006, 0.003), grout, 0)


def _shop_architecture(full_figure):
    teak = _mat("old teak", "#4b291f", 0.7)
    dark = _mat("deep carved teak", "#271a18", 0.78)
    silk = _mat("mulberry silk", "#7b315f", 0.72)
    gold = _mat("aged gold leaf", "#c48a33", 0.34, 0.65)
    plaster = _mat("warm shop plaster", "#371e2a", 0.9)
    _shop_floor()
    _cube("shop back wall", (0, 2.95, 1.9), (6.6, 0.24, 3.8), plaster, 0.035)
    for j in range(-10, 11):
        _cube("timber wall", (0.217 * j, 2.802, 1.44), (0.209, 0.06, 2.88), teak if j % 3 else dark, 0.008)
    for x in (-2.38, 2.38):
        _cube("teak shop post", (x, 0.15, 1.75), (0.22, 0.24, 3.5), teak, 0.045)
        _cube("gold post foot", (x, 0.15, 0.22), (0.31, 0.33, 0.32), gold, 0.035)
    _cube("shop lintel", (0, 0.15, 3.32), (5.0, 0.28, 0.28), dark, 0.045)
    for x in np.linspace(-2.05, 2.05, 9):
        _cylinder(
            "carved lintel rays",
            (x, 0.0, 3.25),
            (x + 0.14 * math.sin(x * 4), 0.0, 3.39),
            0.025,
            gold,
            7,
        )
    for x in (-2.72, 2.72):
        _cube(
            "silk drape",
            (x, 1.75, 2.0),
            (0.55, 0.06, 3.0),
            silk,
            0.025,
            rotation=(0, 0, 0.035 if x < 0 else -0.035),
        )
    # Product shelves and stacks give the shop a life beyond the portrait.
    for side in (-1, 1):
        x = side * 2.85
        _cube("display upright", (x, 2.1, 1.22), (0.10, 1.3, 2.44), teak, 0.025)
        for z in (0.35, 1.0, 1.65, 2.3):
            _cube(
                "display shelf",
                (x - side * 0.25, 2.1, z),
                (0.52, 1.35, 0.09),
                teak,
                0.02,
            )
            for j in range(3):
                c = ("#d86456", "#efb85d", "#c14771")[(j + (side > 0)) % 3]
                _paper_lantern(
                    "shelf lantern",
                    (x - side * 0.29, 1.72 + j * 0.36, z + 0.22),
                    0.11,
                    c,
                    1.0,
                    False,
                )
    # A low counter is useful in the portrait, but stays clear of the full body.
    y = 2.28 if full_figure else 1.96
    _cube("lantern counter", (0, y, 0.45), (2.65, 0.64, 0.88), dark, 0.055)
    _cube("counter top", (0, y - 0.02, 0.93), (2.9, 0.78, 0.10), gold, 0.025)
    for j in range(15):
        x = (j - 7) * 0.17
        _cube("carved panel", (x, y - 0.341, 0.48), (0.155, 0.038, 0.746), teak, 0.019)
        _cube("brass inlay", (x, y - 0.367, 0.77), (0.039, 0.009, 0.039), gold, 0.003, (0, pi / 4, 0))
    for z in [0.115, 0.842, 0.877]:
        _cube("counter inlay", (0, y - 0.369, z), (2.608, 0.019, 0.018), gold, 0.004)
    # Keep the light disks clear of the waving fingers and the silver bob.
    row = (-1.29, -0.51, 0.22, 0.63, 1.15) if full_figure else (-1.0, -0.5, 0, 0.5, 1.0)
    for j, x in enumerate(row):
        _paper_lantern(
            "counter lantern",
            (x, y - 0.35, 1.2 + 0.06 * (j % 2)),
            0.16,
            ("#ff9560", "#ffd27b", "#f05e76")[j % 3],
            1.15,
            True,
        )


def _shop_ceiling(number):
    wire = _mat("lantern wire", "#2a1d1a", 0.72)
    palette = ("#ff8d5f", "#ffd071", "#ed5d7b", "#f7b069")
    rows = ((-0.45, 2.55), (0.45, 2.82), (1.25, 3.05), (2.05, 3.18))
    for row, (y, z) in enumerate(rows):
        _cylinder("lantern string", (-3.6, y, z + 0.18), (3.6, y, z + 0.18), 0.009, wire, 5)
        for j, x in enumerate(np.linspace(-3.15, 3.15, 11)):
            # Keep a clean halo immediately behind the head.
            if number == 1 and row < 2 and abs(x) < 0.62:
                continue
            size = 0.13 + 0.035 * ((j + row) % 3)
            _paper_lantern(
                "hanging khom",
                (x, y, z - 0.13 * math.cos(j * 1.7)),
                size,
                palette[(j + row * 2) % len(palette)],
                1.25,
                True,
            )
    # Very close cut-off lanterns form soft framing bokeh.
    _paper_lantern("near left lantern", (-2.3, -1.05, 2.15), 0.43, "#ff9356", 1.32)
    _paper_lantern("near right lantern", (2.7, -0.75, 1.42), 0.33, "#ee5572", 1.25)


def _shop_lighting(number):
    key = _light("large warm key", (-2.5, -3.0, 3.7), 360, "#ffd3a0", 3.1)
    _aim(key, (0, 0, 1.1))
    fill = _light("cool evening fill", (3.4, -1.4, 2.8), 275, "#8bb9e8", 3.0)
    _aim(fill, (0, 0, 1.0))
    rim = _light("pink lantern rim", (-2.4, 0.55, 2.2), 186, "#ff527b", 2.0)
    _aim(rim, (0, 0, 1.2))
    _light("counter amber", (0, 1.0, 1.8), 42, "#ff9b55", 0.75, "POINT")
    if number == 2:
        _light("kitten softbox", (1.5, -2.5, 1.6), 250, "#ffe6c7", 1.6)


def _lantern_shop(number):
    _world("#172242", 0.16)
    _shop_architecture(number == 2)
    _shop_ceiling(number)
    _shop_lighting(number)
    for n, x in enumerate([-0.85, -0.63, -0.44, -0.27, 0.34, 0.58, 0.74, 0.94]):
        height = 1.7 + 0.11 * sin(n * 1.4)
        _sphere(
            "fairy light",
            (x, 1.17, height),
            (0.017, 0.017, 0.019),
            _mat("warm fairy lights", "#ffb956", glow=6),
            10,
            6,
        )
    for j, x in enumerate([-0.96, -0.665, -0.39, 0.445, 0.815, 1.12]):
        if number == 2 and j == 2:
            x -= 0.19
        h = 1.765 + 0.207 * math.sin(1.8 * j)
        r = 0.093 + (j % 3) * 0.021
        col = ["#ff8150", "#ff5481", "#ffb965"][j % 3]
        _paper_lantern("shop window", (x, 0.78, h), r, col, 1.23)
        _cylinder("red silk cord", (x, 0.78, h + r * 1.21), (x, 0.78, 2.72), 0.0035, _mat("cord", "#932630"), 6)
    if number == 1:
        _paper_lantern("near khom", (-0.66, -0.935, 1.147), 0.153, "#ff8541", 1.51)
        _paper_lantern("near khom", (0.507, -0.655, 1.536), 0.138, "#ff385f", 1.32)
    if number == 1:
        _camera(
            "Portrait camera",
            (-0.31, -2.87, 1.42),
            (0.0, 0, 1.264),
            74,
            1.7,
            (0, -0.164, 1.35),
        )
    else:
        kit.kitten((0.695, -0.026, 0), heading=-0.20, size=0.6)
        arm = bpy.data.objects["KittenRig"]
        arm.animation_data.action = None
        for name, share in [("neck.01", 0.3), ("ctrl_head", 0.7)]:
            b = arm.pose.bones[name]
            rest = b.bone.matrix_local.to_3x3()
            b.matrix_basis = (rest.transposed() @ rot(-17 * share, "Z") @ rot(-11 * share, "X") @ rest).to_4x4()
        # A foreground basket and lantern make the full-figure frame feel inhabited.
        basket = _mat("woven bamboo", "#8d6a38", 0.82)
        _cylinder("basket base", (-1.215, -0.72, 0.04), (-1.215, -0.72, 0.20), 0.31, basket, 12)
        for z in (0.06, 0.09, 0.16, 0.19):
            _cylinder(
                "willow bands",
                (-1.215, -0.72, z),
                (-1.215, -0.72, z + 0.011),
                0.316,
                _mat("willow", "#4e2b1f"),
                12,
            )
        _paper_lantern("basket lantern", (-1.215, -0.72, 0.43), 0.22, "#ffd071", 1.1)
        _camera(
            "Full figure camera",
            (0.88, -5.0, 1.23),
            (0.05, 0, 0.84),
            49,
            4.5,
            (0.21, -0.16, 0.93),
        )


def _bench():
    teak = _mat("bench teak", "#3d2825", 0.75)
    bronze = _mat("bench fittings", "#7b5a37", 0.44, 0.75)
    # Seat is exactly 0.45 m high. The character is already seated over it.
    _cube("bench seat", (0, 0.10, 0.40), (1.62, 0.62, 0.10), teak, 0.055)
    _cube(
        "bench back rail",
        (0, 0.32, 0.71),
        (1.65, 0.08, 0.198),
        teak,
        0.045,
        rotation=(math.radians(-7), 0, 0),
    )
    for x in (-0.69, 0.69):
        _cube("bench leg", (x, 0.12, 0.22), (0.13, 0.42, 0.44), teak, 0.035)
        _sphere("bench cap", (x, 0.10, 0.47), (0.08, 0.08, 0.08), bronze, 10, 5)
    for x in (-0.47, 0, 0.47):
        _cube(
            "back slat",
            (x, 0.31, 0.637),
            (0.068, 0.065, 0.35),
            bronze,
            0.02,
            rotation=(math.radians(-7), 0, 0),
        )


def _terrace():
    rng = random.Random(120126)
    _world("#6575bf", 0.28)
    _bench()
    # Frame the valley in camera coordinates, so the same focal line takes in
    # the streak on her right and the illuminated face of the tilted phone.
    eye, focus = V((-2.95, 1.285, 1.565)), V((0.02, -0.13, 1.135))
    ahead = (focus - eye).normalized()
    right = ahead.cross(Z).normalized()
    up = right.cross(ahead)

    def here(x, y, d):
        return eye + d * (ahead + right * x + up * y)

    def patch(name, coords, faces, mat):
        return kit.obj(name, coords, faces, mat, "Beauty")

    # Indigo sky. Interpolated bands give the horizon a warmer, lighter edge.
    sky = _mat("horizon", "#102046", glow=1)
    n = sky.node_tree
    colours = n.nodes.new("ShaderNodeVertexColor")
    colours.layer_name = "Haze"
    shader = n.nodes.get("Principled BSDF")
    n.links.new(colours.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
    stops = [(-0.32, "#d6997a"), (-0.06, "#435995"), (0.015, "#253e77"), (0.11, "#111f4b"), (0.28, "#030b2b")]
    backdrop = patch(
        "Across the Ping",
        [here(x, h, 48) for h, c in stops for x in (-0.6, 0.6)],
        [(i, i + 1, i + 3, i + 2) for i in range(0, 8, 2)],
        sky,
    )
    attr = backdrop.data.color_attributes.new(name="Haze", type="FLOAT_COLOR", domain="POINT")
    for i, (_, c) in enumerate(stops):
        for j in range(2):
            attr.data[2 * i + j].color = (*kit.lin(c), 1.0)
    for k, col in enumerate(("#28427a", "#1a315c", "#0c193a")):
        strip = []
        for i, x in enumerate(np.linspace(-0.5, 0.5, 190)):
            y = -0.039 - 0.021 * k + 0.019 * sin(x * 31 + k * 3) + 0.005 * sin(x * 67 + k) + rng.random() * 0.002
            strip.extend([here(x, y, 33 - k * 5), here(x, -0.35, 33 - k * 5)])
        patch(
            "Blue hills",
            strip,
            [(i, i + 1, i + 3, i + 2) for i in range(0, len(strip) - 2, 2)],
            _mat("ridge" + str(k), col, glow=0.73),
        )
    # Small distant city lights and stars in one mesh each.
    for count, h0, h1, col, radius, brightness, depth in [
        (560, -0.175, -0.082, "#ffbc73", 0.00093, 4, 17),
        (290, -0.18, -0.085, "#afceff", 0.00079, 2.6, 18),
        (360, -0.04, 0.21, "#aaccff", 0.00042, 2.0, 37),
    ]:
        pts = []
        for i in range(count):
            x, y = rng.uniform(-0.373, 0.373), rng.uniform(h0, h1)
            r = radius * rng.uniform(0.2, 1.5)
            pts.extend(here(x + dx * r, y + dy * r, depth) for dx, dy in ((0, 1), (-1, 0), (0, -1), (1, 0)))
        patch(
            "Lights",
            pts,
            [(i, i + 1, i + 2, i + 3) for i in range(0, len(pts), 4)],
            _mat("light" + col + str(depth), col, glow=brightness),
        )
    _cube("terrace", (0, 0.4, -0.07), (3.6, 3.7, 0.14), _mat("stone", "#3c4768"), 0.025)
    # Closed paper crown, darker bamboo lip and hot burner inside the skirt.
    paper = [
        _mat("Khom " + col, col, glow=e)
        for col, e in [("#ff8142", 2.5), ("#ffac58", 3.1), ("#ffdd9c", 4.1), ("#ffe495", 6.8), ("#c55721", 1.1)]
    ]
    pts, polys, indices = [], [], []

    def float_light(x, y, d, r):
        center = here(x, y, d)
        a = rng.uniform(-0.21, 0.21)
        nr = 10
        for k, (z, w) in enumerate(
            [(-1.35, 0.14), (-1.08, 0.75), (-1.16, 0.88), (-0.92, 0.95), (0.82, 1.0), (1.11, 0.8), (1.15, 0.005)]
        ):
            for i in range(nr):
                phi = i * 2 * pi / nr
                pts.append(center + r * d * (right * (w * cos(phi) + a * z) + ahead * w * sin(phi) + Z * z))
                if k:
                    q = len(pts) - 1
                    b = q + 1 if i < nr - 1 else q - nr + 1
                    polys.append((q - nr, b - nr, b, q))
                    indices.append([3, 4, 2, 1, 0, 0][k - 1])

    for i in range(165):
        x, y = rng.uniform(-0.37, 0.37), rng.uniform(-0.104, 0.225)
        if abs(x) < 0.085 and y < 0.105:
            continue
        float_light(x, y, rng.uniform(7, 17), 0.0008 + 0.0046 * rng.random() ** 3)
    for x, y, d, r in [
        (-0.232, 0.058, 5.1, 0.024),
        (-0.146, 0.117, 7, 0.012),
        (0.271, 0.095, 6.8, 0.021),
        (0.171, 0.041, 6.4, 0.013),
        (-0.299, -0.042, 6, 0.011),
        (0.236, -0.039, 7.7, 0.007),
    ]:
        float_light(x, y, d, r)
    patch("Yi Peng", pts, (polys, indices), paper)
    moon = _light("blue silk", (-2.8, 2.0, 4.0), 182, "#e4deea", 3.7)
    _aim(moon, (0, 0, 1.0))
    rim = _light("lantern edge", (1.1, -0.6, 1.85), 105, "#ff9748", 1.35)
    _aim(rim, (0, 0, 1.0))
    _light("phone light", (0.09, -0.275, 1.06), 0.44, "#9ecaff", 0.08, "POINT")
    # Only in the beauty scene, light the viewfinder using its painted pixels.
    screen = body.data.materials[0].copy()
    n = screen.node_tree
    shader = n.nodes.get("Principled BSDF")
    n.links.new(shader.inputs["Base Color"].links[0].from_socket, shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 4.5
    body.data.materials.append(screen)
    for face in body.data.polygons:
        x, y = uvs[face.loop_start]
        if x > 790 and 625 < y < 915:
            face.material_index = 2
    _camera("Film camera", eye, focus, 61, 4.2, (0, -0.132, 1.094))


def _render_settings(number, final):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 160 if final else 8
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 2
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.035 if final else 0.08
    try:
        kit._gpu()
    except (RuntimeError, TypeError, AttributeError):
        scene.cycles.device = "CPU"
    scene.render.resolution_x = 1280 if final else 640
    scene.render.resolution_y = 720 if final else 360
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = False
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    scene.render.image_settings.color_depth = "8"
    scene.render.filepath = str(HERE / (f"card-{number}.png" if final else f"scratch/proof-{number}.png"))
    scene.render.use_file_extension = True
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.48 if number < 3 else -0.05
    scene.render.use_compositing = True
    scene.use_nodes = True
    nodes, links = scene.node_tree.nodes, scene.node_tree.links
    nodes.clear()
    layers = nodes.new("CompositorNodeRLayers")
    glare = nodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    for key, value in [("Threshold", 1.1), ("Size", 0.38), ("Strength", 0.19)]:
        if key in glare.inputs:
            glare.inputs[key].default_value = value
    composite = nodes.new("CompositorNodeComposite")
    links.new(layers.outputs["Image"], glare.inputs["Image"])
    links.new(glare.outputs["Image"], composite.inputs["Image"])
    scene.render.filepath = str(Path(scene.render.filepath))


def postcard(number, final=False):
    """Build and render one of the three 1280x720 beauty cards.

    Proofs are 640x360. Card 1 is a shop-lit portrait, card 2 is the full
    figure with the kitten, and card 3 is a three-quarter rear night view.
    """
    if number not in (1, 2, 3):
        raise ValueError("postcard number must be 1, 2 or 3")
    _clear_stage()
    _collection("Beauty")
    _collection("Stage")
    if number < 3:
        _lantern_shop(number)
    else:
        _terrace()
    _render_settings(number, final)
    Path(bpy.context.scene.render.filepath).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(write_still=True)
    return Path(bpy.context.scene.render.filepath)


ACTING = {"talk": 96, "cheer": 40, "lookup": 96, "sit": 96}
CLIPS = {"stand": 96, "wave": 48, "film": 120, **{k: n for k, (n, _) in GAIT.items()}, **ACTING}


def clearance_test():
    """Test triangle intersections against the moving jacket, face and skirt."""
    from mathutils.bvhtree import BVHTree

    def part(names):
        indices = [i for i, w in enumerate(weights) if names(next(iter(w)))]
        remap = {i: j for j, i in enumerate(indices)}
        polys = [[remap[i] for i in face] for face in faces if all(i in remap for i in face)]
        return indices, polys

    torso = part(
        lambda name: not name.startswith(("phone", "hand", "upper_arm", "forearm", "foot", "shin", "thigh"))
    )
    checks = {name: part(lambda x, name=name: x == name) for name in ["phone", "hand.L", "hand.R"]}

    def get_tree(piece, m):
        indices, polys = piece
        p = [sum((m[g] @ V(verts[i]) * v for g, v in weights[i].items()), V((0, 0, 0))) for i in indices]
        return BVHTree.FromPolygons(p, polys)

    for clip, length in CLIPS.items():
        hits = {}
        for frame in range(length + 1):
            m = pose(clip, frame / length)
            trunk = get_tree(torso, m)
            for name, part_data in checks.items():
                if trunk.overlap(get_tree(part_data, m)):
                    hits.setdefault(name, []).append(frame)
        print("Y2 intersections", clip, hits, flush=True)
        assert not hits


def export():
    scene = bpy.context.scene
    gait = {k: {"seconds": n / 24, "metres": n * speed / 24} for k, (n, speed) in GAIT.items()}
    (HERE / "gait.json").write_text(json.dumps(gait, indent=2) + "\n")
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
    scene.frame_set(42)
    rig.select_set(True)
    body.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(HERE / "yaisai.glb"),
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
    path = HERE / "yaisai.glb"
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
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "yaisai.blend"), compress=True)
    print("Y2 export", (HERE / "yaisai.glb").stat().st_size, "bytes", flush=True)


def main(args):
    mode = args[0] if args else "all"
    assemble()
    if mode == "acting":
        sheet(args[1], [
            (c, t, a) for c, studies in (
                ("talk", [(0, 0), (.2, -31), (.44, 0), (.5, -64), (.65, -45), (.72, 0), (.8, 15), (.9, -30)]),
                ("cheer", [(0, 0), (.15, 0), (.25, 0), (.375, 0), (.45, 90), (.55, 0), (.7, 0), (1, 0)]),
                ("lookup", [(0, 0), (0, 90), (.25, -35), (.5, 0), (.5, 90), (.5, -128), (.6, 160), (.8, 45)]),
                ("sit", [(0, 0), (.125, 35), (.25, 90), (.375, -40), (.5, 0), (.625, 70), (.75, -90), (.875, 130)]),
            ) for t, a in studies
        ])
    if mode == "stride":
        sheet(args[1], [(c, i / 8, a) for c in GAIT for a in (180, 90) for i in range(8)])
    if mode == "clips":
        sheet(
            "clips",
            [
                (clip, frame / CLIPS[clip], a)
                for clip, poses in (
                    ("stand", [(0, 0), (20, 10), (48, 0), (82, 53)]),
                    ("wave", [(8, -17), (14, 0), (21, 0), (34, 13)]),
                    ("film", [(0, -32), (39, 90), (60, -124), (98, 57)]),
                )
                for frame, a in poses
            ],
        )
    if mode in ("check", "motion"):
        studies = [("wave", 0.38, 0), ("film", 0.4, 90), ("film", 0.45, 142), ("stand", 0, 27)]
        sheet(args[1], studies if mode == "motion" else None)
    if mode in ("export", "all"):
        export()
        clearance_test()
    if mode in ("card", "proof", "all"):
        if rig.animation_data:
            rig.animation_data.action = None
        for number in [int(args[1])] if mode != "all" else [1, 2, 3]:
            clip, t = [("stand", 0.43), ("wave", 0.388), ("film", 0.084)][number - 1]
            apply_pose(pose(clip, t))
            bpy.context.view_layer.update()
            postcard(number, mode != "proof")


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
