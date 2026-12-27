"""Rebuild Doi Suthep in Blender 4.5.

With no arguments, write the baked game zone. With -- look <name> <camera>,
write a 960 px proof in scratch. With -- card N, render one final postcard.
-- walk writes all six kitten-height views to checks. Run bun verify.mjs
after the export to test the GLB with the game collision code.
"""

import random
import sys
from itertools import pairwise
from math import atan2, cos, dist, hypot, pi, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / "lib")]
import kit
import props

import valley
from forms import Mesh, offset, ramp, ring, slab, wall

S = kit.fresh("doisuthep")
rng = random.Random(23)
A = atan2(6.83, 11.36)
O = (2.635, 2.9575, 0.0)
H = 1.68
C = (O[0], O[1], H)
X0, Y0, X1, Y1 = S["cut"]


def court(x, y, z=0):
    return offset(O, A, x, y, z)


def uv(x, y):
    dx, dy = x - O[0], y - O[1]
    return dx * cos(A) + dy * sin(A), dy * cos(A) - dx * sin(A)


def mat(name, colour, *args, **kwargs):
    material = kit.mat(name, colour, *args, **kwargs)
    if name.startswith("GOLD_"):
        tree = material.node_tree
        inputs = tree.nodes["Principled BSDF"].inputs
        inputs["Metallic"].default_value = 1.0
        tree.links.new(inputs["Base Color"].links[0].from_socket, inputs["Specular Tint"])
    return material


gilt = mat("GOLD_chiangsaen", "#ffcb57", 0.24)
foil = mat("GOLD_sheet", "#ffe184", 0.2)
saffron = mat("GOLD_burnished", "#e7a32e", 0.31)
edge = mat("GOLD_tips", "#ffe697", 0.23)
antique = mat("GOLD_underleaf", "#b57123", 0.34)
bronze = mat("M_bronze", "#574238", 0.37, 0.71, detail="metal")
brass = mat("M_burnished", "#d49738", 0.34, 0.58, detail="metal")
red = mat("M_vermilion", "#a8251b", 0.53, detail="wood")
teak = mat("M_teak_dark", "#421c17")
rust = mat("M_roof", "#b14a25")
eave = mat("M_tile_oxblood", "#69281b")
clay = mat("M_roof_amber", "#d68039")
marble = mat("M_stone_marble", "#e6ddcb", 0.11)
cream = mat("M_wall_lime", "#f6ecd9")
stone = mat("M_stone", "#807268")
tile = mat("M_tile_rose", "#c89b7b", 0.4)
soil = mat("M_ground", "#43532d")
paving = mat("M_paving", "paving")
stepstone = mat("M_stone_granite", "#b48f78", 0.49)
lipstone = mat("M_stone_lip", "#c9af95")
emerald = mat("M_tile_emerald", "#115347", 0.2)
jade = mat("M_tile_jade", "#27956a", 0.21)
ochre = mat("M_tile_ochre", "#c3791d", 0.28)
m = Mesh("Mountaintop")


def plates(profile, outline):
    """Dark seams under separately painted sheets of gold round each facet."""
    for (r, z), (s, h) in pairwise(profile):
        if h - z < 0.095:
            continue
        for u, v in zip(outline, outline[1:] + outline[:1]):
            if dist(u, v) < 0.0001:
                continue
            count = max(1, round(dist(u, v) * r / 0.55))
            rows = max(1, round((h - z) / 0.45))

            def patch(x, y, r=r, s=s, u=u, v=v, z=z, h=h):
                radius = (r + (s - r) * y) + 0.018
                return (
                    C[0] + radius * (u[0] + x * (v[0] - u[0])),
                    C[1] + radius * (u[1] + x * (v[1] - u[1])),
                    H + z + (h - z) * y,
                )

            for i in range(count):
                for j in range(rows):
                    x0, x1 = (i + 0.014) / count, (i + 0.986) / count
                    y0, y1 = (j + 0.02) / rows, (j + 0.98) / rows
                    pts = [patch(x0, y0), patch(x1, y0), patch(x1, y1), patch(x0, y1)]
                    m.add(pts, [(0, 1, 2, 3)], rng.choices((gilt, foil, saffron), weights=(6, 2, 1))[0])


def offerings():
    flower = mat("M_marigold", "#ff8c08", detail="cloth")
    pink = mat("M_lotus", "#f17f9a", detail="cloth")
    leaves = mat("LEAF_lotus", "#397a43")
    for j in range(4):
        a = A + j * pi / 2
        for side in (-1, 1):
            p = offset(C, a, 9.46, side * 4.55, 0)
            m.block(offset(p, a, 0, 0, 0.69), (0.78, 3.9, 0.10), bronze, a, 0.036)
            for d in (-1, 1):
                m.block(offset(p, a, 0, 1.75 * d, 0.33), (0.58, 0.14, 0.66), bronze, a)
                m.block(offset(p, a, 0, 1.75 * d, 0.08), (0.71, 0.36, 0.16), brass, a, 0.032)
            wall(offset(p, a, 0, 0, 0.44), (0.88, 3.95, 0.88), a)
            for k in range(9):
                props.place("oil_lamp", offset(p, a, 0.16, (k - 4) * 0.4, 0.74), a, 0.92)
                props.place("candle", offset(p, a, -0.12, (k - 4) * 0.4, 0.74), a, rng.uniform(0.75, 1.33))
            for d in (-1, 1):
                v = offset(p, a, 0.06, 2.36 * d, 0)
                m.turn(
                    v,
                    [(0.25, 0), (0.31, 0.13), (0.26, 0.28), (0.34, 0.49), (0.33, 0.64), (0.27, 0.71), (0.33, 0.76)],
                    brass,
                    12,
                )
                for k in range(19):
                    t = k * 2.4
                    r = sqrt(k) * 0.089
                    q = offset(v, a, r * cos(t), r * sin(t), 1.14 - 0.07 * rng.random() - 0.22 * k / 19)
                    m.beam(offset(v, a, 0, 0, 0.58), q, 0.026, 0.032, leaves)
                    m.ball(q, (0.096, 0.086, 0.09), flower if k % 3 else pink, 6, 3)
            kit.mark("FX_wicks" + str(j) + str(side), offset(p, a, 0, 0, 0.9), kind="incense")
            kit.mark(
                "LAMP_" + str(2 * j + (1 if side < 0 else 2)), offset(p, a, 0, 0, 1.35), color="#ffa335", reach=4.7
            )


def parasol():
    p = Mesh("Sappathon")
    p.block((0, 0, 0.49), (1.24, 1.24, 0.98), red, bevel=0.046)
    for h in (0.08, 0.94):
        p.block((0, 0, h), (1.33, 1.33, 0.12), gilt, bevel=0.024)
    p.turn(
        (0, 0, 1),
        [(0.32, 0), (0.32, 0.08), (0.2, 0.2), (0.14, 4.73), (0.21, 4.88), (0.28, 5.26), (0.43, 5.45)],
        gilt,
        16,
    )
    for i in range(8):
        h = 1.24 + i * 0.64
        p.turn((0, 0, h), [(0.184, 0), (0.208, 0.023), (0.208, 0.064), (0.184, 0.084)], antique, 12)
    p.turn(
        (0, 0, 6.25),
        [
            (1.67, 0),
            (1.82, 0.04),
            (1.81, 0.16),
            (1.3, 0.36),
            (0.64, 0.54),
            (0.29, 0.61),
            (0.14, 0.79),
            (0.013, 1.26),
        ],
        gilt,
        32,
    )
    for h in (5.73, 6, 6.23, 6.42):
        p.turn((0, 0, h), [(1.82, 0), (1.85, 0.025), (1.82, 0.056), (1.805, 0.028), (1.82, 0)], edge, 32)
    for i, (x, y) in enumerate(ring(32)):
        p.beam((0, 0, 6.68), (1.81 * x, 1.81 * y, 6.28), 0.038, 0.052, antique)
        points = []
        for j in range(5):
            t = (i + j * 0.25) * tau / 32
            points.append((1.82 * cos(t), 1.82 * sin(t), 5.73 - 0.16 * sin(j * pi / 4)))
        p.tube(points, [0.022] * 5, gilt, 4)
        p.turn((1.82 * x, 1.82 * y, 5.52), [(0.008, 0), (0.046, 0.12), (0.019, 0.21), (0.022, 0.92)], gilt, 5)
        for j in range(2):
            a = i * tau / 32
            z = 5.87 + 0.29 * j
            p.add(
                [offset((0, 0, z), a, 1.82, u, v) for u, v in [(0, -0.15), (0.165, 0), (0, 0.15), (-0.165, 0)]],
                [(0, 1, 2, 3)],
                brass,
            )
    obj = p.emit()
    positions = [court(i * 9.08, j * 9.08, H) for i in (-1, 1) for j in (-1, 1)]
    obj.location = positions[0]
    obj.rotation_euler.z = A
    for loc in positions[1:]:
        kit.copy(obj, loc, A)


def chedi():
    # The redented square projects three times on each face.
    def base(r):
        return [
            offset((0, 0, 0), A + j * pi / 2, x * r, y * r)[:2]
            for j in range(4)
            for x, y in (
                (1, -0.48),
                (1, 0.48),
                (0.928, 0.48),
                (0.928, 0.71),
                (0.82, 0.71),
                (0.82, 0.82),
                (0.71, 0.82),
                (0.71, 0.928),
                (0.48, 0.928),
            )
        ]

    m.block(court(0, 0, H + 0.38), (17.25, 17.25, 0.76), cream, A, 0.07)
    for z, r, h, ma in [
        (0.13, 17.8, 0.26, marble),
        (0.38, 17.42, 0.12, cream),
        (0.78, 17.73, 0.18, marble),
        (0.94, 17.33, 0.18, cream),
    ]:
        m.block(court(0, 0, H + z), (r, r, h), ma, A, 0.035)
    wall(court(0, 0, H + 3), (17.8, 17.8, 7), A)
    prof = [
        (6.86, 1),
        (6.86, 1.25),
        (6.67, 1.36),
        (6.45, 1.6),
        (6.22, 1.7),
        (6.22, 1.84),
        (6.08, 1.98),
        (5.95, 2.36),
        (5.94, 2.75),
        (6.17, 2.84),
        (6.17, 2.98),
        (5.92, 3.1),
        (5.97, 3.57),
        (6.25, 3.86),
        (6.48, 3.98),
        (6.48, 4.12),
        (6.65, 4.2),
        (6.65, 4.43),
        (6.47, 4.52),
        (6.48, 4.7),
        (6.17, 4.9),
        (5.97, 5.39),
        (5.83, 5.43),
        (5.83, 5.69),
        (5.62, 5.81),
        (5.54, 6.16),
    ]
    m.turn(C, prof, antique, outline=base(1))
    plates(prof, base(1))
    for r, z in prof[1:-1:3]:
        m.turn(
            C,
            [(r - 0.14, z - 0.078), (r + 0.04, z - 0.026), (r + 0.04, z + 0.02), (r - 0.1, z + 0.076)],
            edge,
            outline=base(1),
        )
    # Six facets of moulding in elevation, twelve in plan.
    for i in range(6):
        z = 6.12 + 0.78 * i
        r = 5.6 - 0.409 * i
        band = [(r, z), (r, z + 0.1), (r - 0.15, z + 0.24), (r - 0.29, z + 0.63), (r - 0.32, z + 0.79)]
        m.turn(C, band, antique, 12, A + pi / 12)
        plates(band, ring(12, A + pi / 12))
        m.turn(
            C,
            [(r - 0.02, z + 0.075), (r + 0.055, z + 0.1), (r + 0.035, z + 0.19), (r - 0.18, z + 0.24)],
            edge,
            12,
            A + pi / 12,
        )
    bell = [
        (3.26, 10.76),
        (3.3, 10.96),
        (3.04, 11.18),
        (2.78, 11.65),
        (2.53, 12.44),
        (2.17, 13.36),
        (1.67, 14.12),
        (1.2, 14.53),
        (1.19, 14.77),
        (1.42, 14.84),
        (1.41, 15.02),
        (1.15, 15.22),
        (0.97, 15.42),
        (0.92, 16.28),
    ]
    m.turn(C, bell, antique, 12, A + pi / 12)
    plates(bell, ring(12, A + pi / 12))
    for i in range(16):
        r = 1.06 - i * 0.052
        z = 16.1 + i * 0.251
        m.turn(
            C,
            [(r - 0.07, z), (r + 0.04, z + 0.09), (r, z + 0.17), (r - 0.1, z + 0.26)],
            edge if i % 4 == 0 else gilt,
            24,
        )
    m.turn(C, [(0.28, 19.82), (0.22, 20.8), (0.38, 21.25), (0.15, 21.5), (0.025, 24)], gilt, 24)
    for j in range(7):
        r, z = 0.66 - j * 0.079, 21.4 + j * 0.295
        m.turn(C, [(r, z), (r, z + 0.059), (0.13, z + 0.15)], edge, 20)
    for j in range(4):
        a = A + j * pi / 2
        for i in range(77):
            p = offset(C, a, 8.43, (i - 38) * 0.217, 0.92)
            m.turn(p, [(0.042, 0), (0.042, 1.13)], red, 6)
            m.turn(p, [(0.05, 1.08), (0.069, 1.19), (0.01, 1.46 + 0.1 * (i % 4 == 0))], gilt, 5)
        for h in (1.16, 1.95):
            m.block(offset(C, a, 8.43, 0, h), (0.09, 17, 0.066), brass, a)
    parasol()


def terraces():
    m.block(court(-1, 0, -8.04), (68, 53, 16), stone, A)
    m.block(court(-1, 0, -0.143), (68.2, 53.2, 0.286), tile, A, 0.046)
    slab(court(-1, 0), 68.2, 53.2, A)
    m.block(court(0, 0, 0.79), (38, 38, 1.6), cream, A, 0.055)
    m.block(court(0, 0, H - 0.085), (38.25, 38.25, 0.17), marble, A, 0.033)
    slab(court(0, 0, H), 38.25, 38.25, A)
    for j in range(4):
        a = A + j * pi / 2
        # Two west approaches straddle the gallery as on the site plan.
        flights = [(-1.75, 8.5), (10.0, 3.4)] if j == 2 else [(0, 6)]
        last = -19
        for y, width in flights:
            for i in range(12):
                h = (i + 1) * H / 12
                m.block(offset(O, a, 23.22 - i * 0.365, y, h / 2), (0.38, width, h), marble, a, 0.014)
            ramp(offset(O, a, 23.41, y), offset(O, a, 19.05, y, H), width)
            start = y - width / 2
            wall(offset(O, a, 18.95, (last + start) / 2, 0.76), (0.4, start - last, 1.65), a)
            last = y + width / 2
        wall(offset(O, a, 18.95, (last + 19) / 2, 0.76), (0.4, 19 - last, 1.65), a)
    for j in range(4):
        a = A + j * pi / 2
        x, y = ((33, 26.5), (26.5, 34), (35, 26.5), (26.5, 34))[j]
        mid = 0 if j % 2 == 0 else (-1 if j == 3 else 1)
        for i in range(int(2 * y) + 1):
            u = mid - y + i
            if j == 2 and -17 < u < -5:
                continue
            p = offset(O, a, x, u, 0)
            m.turn(
                p,
                [(0.14, 0), (0.14, 0.19), (0.092, 0.33), (0.136, 0.58), (0.14, 0.66), (0.088, 0.8), (0.13, 0.94)],
                cream,
                8,
            )
        for st, en in [(mid - y, -17), (-5, mid + y)] if j == 2 else [(mid - y, mid + y)]:
            for z, w, d, ma in [(0.085, 0.42, 0.17, cream), (0.98, 0.39, 0.14, cream), (1.07, 0.41, 0.065, brass)]:
                m.block(offset(O, a, x, (st + en) * 0.5, z), (w, en - st, d), ma, a, 0.02)
            wall(offset(O, a, x, (st + en) * 0.5, 0.68), (0.4, en - st, 1.4), a)


def cast_bell():
    b = Mesh("Temple bell")
    p = (0, 0, 0)
    b.turn(
        p,
        [
            (0.205, 0.91),
            (0.244, 0.76),
            (0.279, 0.23),
            (0.37, 0),
            (0.42, 0),
            (0.42, 0.076),
            (0.349, 0.13),
            (0.318, 0.31),
            (0.298, 0.79),
            (0.264, 0.94),
            (0.19, 1.05),
            (0.076, 1.1),
            (0.05, 1.98),
        ],
        bronze,
        24,
    )
    for z, r in ((0.09, 0.392), (0.19, 0.352), (0.76, 0.305), (0.837, 0.295)):
        b.turn(p, [(r, z), (r + 0.021, z + 0.02), (r, z + 0.05)], brass, 24)
    b.turn(p, [(0.034, -0.24), (0.088, -0.15), (0.099, -0.06), (0.036, 0.047), (0.017, 0.95)], brass, 9)
    # Each cast stud starts with a rounded boss and curls up at the tail.
    for j in range(10):
        a = j * tau / 10
        curl = [(0.004, 0), (0.01, -0.026), (-0.026, -0.032), (-0.043, 0.008), (-0.011, 0.033), (0.055, 0.042)]
        b.tube(
            [offset(p, a, 0.312 - dz * 0.04, u, 0.618 + dz) for u, dz in curl],
            [0.024, 0.015, 0.013, 0.013, 0.015, 0.006],
            brass,
            4,
        )
    bell = b.emit(smooth=True)
    bell.data.set_sharp_from_angle(angle=0.84)
    return bell


def bells():
    bell = cast_bell()
    a = A + pi / 2
    for side in (-1, 1):
        m.block(court(-26 + side * 0.065, -10, 3.06), (0.18, 14.6, 0.28), teak, a - pi / 2)
    for i in range(11):
        p = court(-26, -16.5 + 1.3 * i, 0.94)
        kit.mark(f"BELL_{i + 1}", p)
        if i == 0:
            bell.location = p
            bell.rotation_euler.z = A
        else:
            kit.copy(bell, p, A)
        if i % 5 == 0:
            m.block(court(-26, -17.15 + 1.3 * i, 1.57), (0.32, 0.32, 3.14), red, A)
    m.block(court(-26, -3.0, 1.57), (0.32, 0.32, 3.14), red, A)
    wall(court(-26, -10, 1.3), (1, 14.6, 2.6), A)


def roof(p, a, length, width, rise, tiers=1, ornate=True):
    """Stacked Lanna gables. Each roof sweeps out to curved bargeboards."""

    def at(x, y, z):
        return offset(p, a, x, y, z)

    for k in range(tiers):
        l = length * 0.5 - k * 0.67
        w = width * 0.5 * (1 - 0.19 * k)
        z = k * rise * 0.58
        apex = z + rise * (1 - 0.09 * k)
        m.block(at(0, 0, apex), (2 * l + 0.25, 0.24, 0.18), brass if ornate else eave, a, 0.036)
        for side in (-1, 1):
            contour = [(0, apex), (0.29 * w, apex * 0.56 + z * 0.44), (0.64 * w, 0.24 * apex + z * 0.76), (w, z)]
            for j, ((y1, z1), (y2, z2)) in enumerate(pairwise(contour)):
                t = [at(u, side * v, h) for u, v, h in [(-l, y1, z1), (l, y1, z1), (l, y2, z2), (-l, y2, z2)]]
                m.skin([[(x, y, h - 0.18) for x, y, h in t], t], rust if k % 2 == 0 else clay)
                if ornate:
                    for r in range(1, 5):
                        y = y1 + (y2 - y1) * r / 4
                        h = z1 + (z2 - z1) * r / 4
                        m.block(at(0, y * side, h), (2 * l, 0.037, 0.046), eave, a)
            m.block(at(0, side * w, z - 0.12), (2 * l, 0.16, 0.24), teak, a)
            if ornate:
                m.block(at(0, side * w, z - 0.017), (2 * l + 0.14, 0.21, 0.073), gilt, a)
                for j in range(-int(l * 2), int(l * 2) + 1):
                    x = j * 0.49
                    m.add(
                        [
                            at(x + i, side * (w + 0.092), z + h)
                            for i, h in [(0, -0.02), (0.138, -0.13), (0, -0.28), (-0.138, -0.13)]
                        ],
                        [(0, 1, 2, 3)],
                        brass,
                    )
        for end in (-1, 1):
            x = l * end
            face = [(0, apex)] + contour[1:] + [(-u, v) for u, v in contour[:0:-1]]
            m.add([at(x, u, h - 0.075) for u, h in face], [range(len(face))], red if ornate else teak)
            if not ornate:
                continue
            m.block(at(x, 0, z - 0.12), (0.22, 2 * w, 0.23), gilt, a)
            for side in (-1, 1):
                spine = [at(x + end * 0.08, side * u, h + 0.04) for u, h in contour] + [
                    at(x + end * 0.09, side * (w + 0.23), z + 0.28),
                    at(x + end * 0.1, side * (w + 0.34), z + 0.82),
                ]
                m.tube(spine, [0.104, 0.123, 0.113, 0.119, 0.088, 0.008], gilt, 6)
                for i in range(1, 12):
                    t = i / 12
                    y, h = w * t, z + (apex - z) * (1 - t) ** 1.72
                    m.add(
                        [
                            at(x + end * 0.06, side * (y + b), h + c)
                            for b, c in [(-0.13, 0), (0.11, -0.075), (0.16, 0.3)]
                        ],
                        [(0, 1, 2)],
                        edge,
                    )
                for j in range(1, 7):
                    t = j / 8
                    h = (apex - z) * (1 - t) ** 1.75
                    m.add(
                        [
                            at(x + end * 0.041, side * (w * t + u), z + v)
                            for u, v in [(0, 0), (0.14, 0.36 * h), (0, 0.81 * h), (-0.14, 0.36 * h)]
                        ],
                        [(0, 1, 2, 3)],
                        gilt,
                    )
            m.tube(
                [
                    at(x + u * end, 0, apex + h)
                    for u, h in [(-0.15, 0), (0.19, 0.26), (0.32, 0.58), (0.24, 0.96), (0.51, 1.29)]
                ],
                [0.17, 0.145, 0.12, 0.075, 0.008],
                gilt,
                7,
            )


def column(p, a, h, wide=False):
    r = 0.25 if wide else 0.144
    m.turn(p, [(r * 1.3, 0), (r * 1.32, 0.31), (r, 0.55), (r * 0.87, h - 0.35), (r * 1.41, h)], red, 8, a)
    for z in (0.24, 0.45, h - 0.52, h - 0.24):
        m.turn(p, [(r * 1.38, z), (r * 1.4, z + 0.065), (r * 1.12, z + 0.09)], gilt, 8, a)


def galleries():
    # Preserve a through passage under the viharn and along both axes.
    for j in range(4):
        a = A + j * pi / 2
        major = j % 2 == 0
        w = 8.8 if major else 6.65
        length = 10.6 if major else 7.7
        h = 5.32 if major else 4.47
        centre = 21.25 if major else 19.45
        roof(offset(O, a, centre, 0, h), a, length, w, 2.86 if major else 2.1, 3 if major else 2)
        for side in (-1, 1):
            for x in (centre - length / 2 + 0.73, centre, centre + length / 2 - 0.73):
                column(offset(O, a, x, side * (w / 2 - 0.63), 0), a, h, True)
            m.block(offset(O, a, centre, side * (w / 2 - 0.63), h - 0.26), (length - 0.7, 0.37, 0.46), teak, a)
            m.block(offset(O, a, centre, side * (w / 2 - 0.63), h - 0.36), (length - 0.7, 0.42, 0.086), gilt, a)
        for side in (-1, 1):
            if (j, side) in ((3, 1), (0, -1)):
                continue
            L = 18.7 - w / 2
            centre_y = side * (18.7 - L / 2)
            roof(offset(O, a, 17.34, centre_y, 4.5), a + pi / 2, L + 0.6, 4.5, 1.53)
            for d in (-1, 1):
                m.block(offset(O, a, 17.34 + d * 1.54, centre_y, 4.35), (0.22, L, 0.32), teak, a)
                for i in range(6):
                    y = centre_y - L / 2 + L * i / 5
                    column(offset(O, a, 17.34 + d * 1.54, y, H), a, 2.8)
                    if d < 0 and i < 5:
                        props.place("lantern_octagon", offset(O, a, 15.76, y + L / 10, 4.24), a, 0.87)
            sections = [(centre_y - L / 2, centre_y + L / 2)]
            if j == 2:
                sections = [(-18.7, -6)] if side < 0 else [(4.4, 8.3), (11.7, 18.7)]
            for lo, hi in sections:
                m.block(offset(O, a, 18.9, (lo + hi) / 2, H + 1.32), (0.18, hi - lo, 2.64), cream, a)
                wall(offset(O, a, 18.9, (lo + hi) / 2, H + 1.32), (0.2, hi - lo, 2.64), a)
    # Three smaller votive pavilions on the outer walk.
    for x, y in ((-29, 20), (15, 22.8), (27, 11)):
        roof(court(x, y, 3.24), A, 6.5, 5.1, 1.9, 2)
        for i in (-1, 1):
            for j in (-1, 1):
                column(court(x + 2.27 * i, y + 1.78 * j), A, 3.28)
        m.block(court(x, y, 0.245), (5.5, 4.15, 0.49), cream, A, 0.048)
        wall(court(x, y, 0.76), (5.5, 4.15, 1.52), A)
    for i in range(25):
        m.block(court(0, i * 1.5 - 18, H + 0.001), (38, 0.012, 0.003), stone, A)
        m.block(court(i * 1.5 - 18, 0, H + 0.001), (0.012, 38, 0.003), stone, A)
    for sign in (-1, 1):
        for x in (10.2, 10.5, 14.5, 14.8):
            m.block(court(sign * x, 0, H + 0.004), (0.086, x * 2, 0.005), brass, A)
            m.block(court(0, sign * x, H + 0.004), (x * 2, 0.086, 0.005), brass, A)


WEST, EAST = [[sum(v) / 2 for v in zip(p, q)] for p, q in zip(*S["walls"][:2])]
F = (*WEST, -37.25)
T = (*EAST, -2.3)
D = dist(WEST, EAST)
B = atan2(T[1] - F[1], T[0] - F[0])
COUNT = [25, 25, 26, 25, 26, 26, 25, 26, 25, 25]
RUN = (D - 9 * 1.36) / sum(COUNT)
RISE = (T[2] - F[2]) / sum(COUNT)
P = S["stairs"][0]["line"]
RIDE = (-182.38, -49.77, kit.ground(-182.38, -49.77) + 0.105)
GATE = (*P[0], -41.2)
TURN = (*P[1], -39.36)
ENTRY = (*P[3], 0)
BASE = (-163, -8.55, F[2])
FOOT = (-148.0, -8.85, F[2])
WALK = []
step_count = 0


def stair(x, y=0, z=0):
    return offset(F, B, x, y, z)


def tread(p, q, width, count):
    """One ramp per flight. Riser tops sit half a riser above its centre line."""
    global step_count
    step_count += count
    a = atan2(q[1] - p[1], q[0] - p[0])
    run = dist(p[:2], q[:2]) / count
    rise = (q[2] - p[2]) / count
    for i in range(count):
        t = offset(p, a, run * (i + 0.5), 0, rise * (i + 1))
        m.block(offset(t, a, 0, 0, -2.44), (run + 0.004, width, 4.72), stone, a)
        m.block(offset(t, a, 0, 0, -0.049), (run + 0.026, width + 0.02, 0.098), stepstone, a, 0.017)
        m.block(
            offset(t, a, -run * 0.5, 0, -0.048),
            (0.042, width - 0.12, 0.061),
            lipstone,
            a,
            0.009 + 0.008 * abs(sin(i * 4.1)),
        )
    ramp(p, q, width)
    WALK.append((p, q))


def landing(p, q, width):
    l = dist(p[:2], q[:2])
    a = atan2(q[1] - p[1], q[0] - p[0])
    t = tuple((x + y) / 2 for x, y in zip(p, q))
    m.block(offset(t, a, 0, 0, -2.42), (l + 0.085, width, 4.8), stone, a)
    m.block(offset(t, a, 0, 0, -0.105), (l + 0.05, width, 0.21), stepstone, a, 0.014)
    slab(t, l + 0.04, width, a)
    WALK.append((p, q))


def stairs():
    import naga

    naga.build(kit, F, B)
    kit.mark("RIDE_1", RIDE, pi * 0.52)
    kit.mark("SPAWN", FOOT, pi * 0.5)
    kit.mark("LANTERN_1", stair(-3, -1.1, 0.55))
    # Road approach and two broad runs of shallow steps before the naga gate.
    m.beam(offset(RIDE, 0, 0, 0, -0.16), offset(GATE, 0, 0, 0, -0.16), 6.45, 0.32, paving)
    ramp(RIDE, GATE, 6.45)
    WALK.append((RIDE, GATE))
    top = (-182, -11.3, TURN[2])
    tread(GATE, top, 6.45, 15)
    landing((-186, TURN[1], TURN[2]), (-177, TURN[1], TURN[2]), 7.8)
    tread((-177, TURN[1], TURN[2]), BASE, 8, 17)
    landing(BASE, F, 15.5)
    for i in range(23):
        m.block((-163.1 + 1.11 * i, -8.8, F[2] + 0.001), (0.019, 14.9, 0.003), stone, B)
    for y in range(-16, -1):
        m.block((-150.1, y, F[2] + 0.002), (25.2, 0.015, 0.003), stone, B)
    # The surveyed walls give both the width and the axis of the main flight.
    x = z = 0.0
    joints = [(0.0, 0.0)]
    for k, n in enumerate(COUNT):
        dx, dz = n * RUN, n * RISE
        tread(stair(x, 0, z), stair(x + dx, 0, z + dz), 9.36, n)
        x += dx
        z += dz
        joints.append((x, z))
        if k + 1 < len(COUNT):
            landing(stair(x, 0, z), stair(x + 1.36, 0, z), 9.36)
            if k == 4:
                kit.mark("LANTERN_2", stair(x + 0.68, -0.74, z + 0.52))
            x += 1.36
            joints.append((x, z))
    assert abs(x - D) < 1e-6
    tread(T, ENTRY, 9.36, 20)
    assert step_count == 306
    # The upper ticket landing turns onto the west side of the terrace.
    landing(ENTRY, (*P[4], 0), 9.36)
    landing((*P[4], 0), (*P[5], 0), 9.36)
    # The last riser must remain exposed. Fill only the outside corner,
    # never a whole landing across the incoming slope.
    end_angle = atan2(ENTRY[1] - T[1], ENTRY[0] - T[0])
    next_angle = atan2(P[4][1] - ENTRY[1], P[4][0] - ENTRY[0])
    corner = [ENTRY, offset(ENTRY, end_angle, 0, -4.68), offset(ENTRY, next_angle, 0, -4.68)]
    m.skin([[(x, y, -5) for x, y, z in corner], corner], stepstone)
    kit.collide_mesh(corner, [(0, 1, 2)], "FLOOR")
    bend = (*P[4], 0)
    m.turn(bend, [(4.685, -5), (4.685, -0.012)], stepstone, 20)
    slab(bend, 7.1, 7.1, B)
    for side in (-1, 1):
        y = side * 4.53

        def height(u):
            for (i, h), (j, g) in pairwise(joints):
                if u <= j:
                    return h + (g - h) * (u - i) / (j - i)
            return joints[-1][1]

        def neck(u):
            return height(u) + 1.04 + 0.158 * sin(u * 1.38) - 0.07 * cos(u * 2.76)

        wall(stair(1.05, y, 1.55), (3.48, 2.53, 3.14), B)
        for (i, h), (j, g) in pairwise(joints):
            a, b = stair(i, y, h + 0.34), stair(j, y, g + 0.34)
            m.beam(a, b, 0.68, 1.01, cream)
            m.beam(stair(i, y, h + 0.21), stair(j, y, g + 0.21), 0.82, 0.14, ochre)
            m.beam(stair(i, y, h + 0.714), stair(j, y, g + 0.714), 0.78, 0.11, gilt)
        # Long low wall colliders protect the edges without catching paws at each tread.
        for u in (0, D / 2):
            v = u + D / 2
            wall(
                stair((u + v) / 2, y, (height(u) + height(v)) / 2),
                ((v - u) + 0.3, 0.9, height(v) - height(u) + 4),
                B,
            )
        p = stair(D, y, T[2] - F[2] + 0.62)
        q = offset(ENTRY, B, 0, y, 0.62)
        m.beam(p, q, 0.65, 1.48, cream)
        m.beam(offset(p, 0, 0, 0, 0.72), offset(q, 0, 0, 0, 0.72), 0.69, 0.11, gilt)
        wall(stair(D + 3, y, -F[2] - 0.51), (6.4, 0.68, 4.35), B)
        count = 328

        def skin(u, t, r=0.42, y=y):
            return stair(u, y + cos(t) * r, neck(u) + sin(t) * r)

        # Overlapping lozenges of fired enamel with a raised scallop on the ridge.
        steps = [2.28 + (D - 2.28) * i / count for i in range(count + 1)]
        m.skin([[skin(u, t * tau / 12, 0.397) for t in range(12)] for u in steps], emerald)
        for j, u in enumerate(steps[1:-1]):
            for k in range(-2, 11):
                angle = k * pi / 8
                centre = u + 0.124 * (k % 2)
                pts = [
                    skin(centre + dx, angle + dy, 0.422)
                    for dx, dy in ((-0.172, 0), (0, -0.216), (0.172, 0), (0, 0.216))
                ]
                glaze = (
                    ochre
                    if k in (-1, 9)
                    else (gilt if (j + 2 * k) % 11 == 0 else (jade if (j + k) % 3 else emerald))
                )
                m.add(pts + [skin(centre, angle, 0.456)], [(4, i, (i + 1) % 4) for i in range(4)], glaze)
            if j % 2 == 0:
                mid = neck(u)
                m.tube(
                    [stair(u, y, mid + 0.34), stair(u + 0.04, y, mid + 0.535), stair(u + 0.23, y, mid + 0.73)],
                    [0.137, 0.085, 0.005],
                    gilt,
                    5,
                )
        for i in range(11):
            u = 3 + i * 8.03
            p = stair(u, y + side * 0.84, height(u) - 0.06)
            m.turn(p, [(0.28, -4.6), (0.29, 0.27), (0.196, 0.44), (0.179, 0.55)], stone, 8)
            props.place("street_lamp", offset(p, 0, 0, 0, 0.49), B, 0.71)
            if i in (0, 5, 10):
                kit.mark(f"LAMP_stair{i}_{side}", offset(p, 0, 0, 0, 3.25), color="#ffab57", reach=7.0)
    # Offering flags at the foot and the gilded name board at the summit.
    for side in (-1, 1):
        for i in range(2):
            t = -9 + 6 * i
            p = stair(t, side * 7, 0.04)
            m.turn(p, [(0.18, -0.11), (0.14, 0.31), (0.084, 0.4), (0.064, 5.97)], teak, 9)
            m.turn(p, [(0.21, 5.9), (0.15, 6.13), (0.015, 6.45)], gilt, 9)
            m.block(stair(t, side * 6.37, 5.71), (0.16, 1.71, 0.131), teak, B)
            props.place("lantern_octagon", stair(t, side * 5.75, 5.7), B, 1.48)
            props.place("flag", stair(t, side * 6.44, 5.76), B + pi * 0.5, 1.65)
        for u in range(1, 9):
            props.place("shrub", stair(-1.6 - u * 1.36, side * 6.36, 0), u * 0.5, 1.18)
    roof(offset(ENTRY, B, 0.8, 0, 4.76), B, 4.3, 10.5, 3.0, 2)
    for side in (-1, 1):
        column(offset(ENTRY, B, 0, side * 4.12, 0), B, 4.8, True)
    m.block(offset(ENTRY, B, -0.96, 0, 3.96), (0.18, 6.1, 0.97), red, B, 0.036)
    kit.sign("วัดพระธาตุดอยสุเทพ", 0.48, gilt, offset(ENTRY, B, -1.07, 0, 3.69), rot=(pi / 2, 0, B - pi / 2))


def landmarks():
    import elephant

    monument = elephant.build(kit, court(-28, 6, 0), A)
    monument[0]["story"] = "legend of the white elephant"
    wall(court(-28, 6, 1.52), (4.55, 5.36, 3.1), A)
    kit.mark("LANTERN_3", court(-28, -10, 0.48))
    kit.mark("LANTERN_4", court(-29.75, 0.32, 0.48))
    props.place("jackfruit", court(-31.7, 11.6), 0.97, 1.38)
    wall(court(-31.7, 11.6, 1.5), (1.24, 1.24, 3.2), A)
    kit.mark("LANTERN_5", court(28, -24, 0.48))
    kit.mark("FX_finale", court(28, -41.5, 1.5), kind="finale", dream=True)
    kit.mark("FX_pollen", court(-31.7, 11, 1.0), kind="fireflies")
    for i in (-1, 1):
        props.place("street_lamp", court(28 + 3.2 * i, -25.85), A, 0.84)
        kit.mark(f"LAMP_view{i}", court(28 + 3.2 * i, -25.85, 3.23), color="#ffb159", reach=6.6)
    for x in (16.5, 21.5):
        props.place("bench", court(x, -25.23), A + pi)


def clip(poly):
    """Sutherland-Hodgman cut of the three outlying roofs and road joins."""
    for i, bound, sign in [(0, X0, 1), (0, X1, -1), (1, Y0, 1), (1, Y1, -1)]:
        out = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            a, b = sign * (p[i] - bound), sign * (q[i] - bound)
            if a >= 0:
                out.append(p)
            if (a < 0) != (b < 0):
                out.append([u + (v - u) * a / (a - b) for u, v in zip(p, q)])
        poly = out
    return poly


def side_steps():
    """The smaller hillside stairs are separate from the numbered pilgrimage."""
    for path in S["stairs"][3:]:
        for p, q in pairwise(path["line"]):
            # Clip to an inset edge to keep the entire width within the zone.
            t0, t1 = 0.0, 1.0
            for i, lo, hi in ((0, X0 + 1.22, X1 - 1.22), (1, Y0 + 1.22, Y1 - 1.22)):
                delta = q[i] - p[i]
                if not delta:
                    if not lo <= p[i] <= hi:
                        t0 = 2.0
                    continue
                r, s = sorted(((lo - p[i]) / delta, (hi - p[i]) / delta))
                t0, t1 = max(t0, r), min(t1, s)
            if t0 >= t1:
                continue

            def endpoint(t, p=p, q=q):
                x, y = (a + t * (b - a) for a, b in zip(p, q))
                return (x, y, kit.ground(x, y) + 0.14)

            p0, p1 = endpoint(t0), endpoint(t1)
            if p0[2] > p1[2]:
                p0, p1 = p1, p0
            n = max(1, round((p1[2] - p0[2]) / 0.157))
            length = dist(p0[:2], p1[:2])
            a = atan2(p1[1] - p0[1], p1[0] - p0[0])
            for j in range(n):
                z = (p1[2] - p0[2]) * (j + 1) / n
                m.block(
                    offset(p0, a, length * (j + 0.5) / n, 0, z - 1.12),
                    (length / n + 0.003, 2.26, 2.24),
                    stepstone,
                    a,
                )
            ramp(p0, p1, 2.26)
    # Third mapped wall at the first bend. Terminate it in stone piers.
    for p, q in pairwise(S["walls"][2]):
        a = atan2(q[1] - p[1], q[0] - p[0])
        r = dist(p, q)
        h = max(kit.ground(*p), kit.ground(*q)) + 0.96
        mid = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, h)
        m.block(offset(mid, a, 0, 0, -1.84), (r, 0.49, 3.68), stone, a)
        m.block(mid, (r, 0.64, 0.17), cream, a, 0.026)
        wall(offset(mid, a, 0, 0, -0.78), (r, 0.49, 1.7), a)


def roads():
    strips = Mesh("Huai Kaeo")
    for road in S["roads"]:
        if road["kind"] not in ("secondary", "service", "residential"):
            continue
        half = road["width"] * 0.5
        path = road["line"]
        for p, q in pairwise(path):
            dx, dy = q[0] - p[0], q[1] - p[1]
            l = hypot(dx, dy)
            parts = int(l / 2.3) + 1

            def pt(i, k, p=p, dx=dx, dy=dy, l=l, parts=parts):
                return [p[0] + dx * i / parts - dy * k / l, p[1] + dy * i / parts + dx * k / l]

            for i in range(parts):
                for k in range(2):
                    poly = clip(
                        [pt(i, (k - 1) * half), pt(i + 1, (k - 1) * half), pt(i + 1, k * half), pt(i, k * half)]
                    )
                    if len(poly) > 2:
                        strips.add([(x, y, kit.ground(x, y) + 0.105) for x, y in poly], [range(len(poly))], paving)
        for x, y in path:
            poly = clip([(x + u * half, y + v * half) for u, v in ring(16)])
            if len(poly) > 2:
                strips.add([(u, v, kit.ground(u, v) + 0.091) for u, v in poly], [range(len(poly))], paving)
    strips.emit()
    kit.collide_mesh(strips.v, strips.f, "FLOOR")
    for t in range(5):
        x = -203 + t * 5.3
        y = -42.88
        props.place("street_lamp", (x, y, kit.ground(x, y) - 0.1), 0, 0.91)


def buildings():
    """Use every in-cut footprint. Fit roof ridges to the long axis of each wing."""
    built = 0
    for i, b in enumerate(S["buildings"]):
        if not b["inside"]:
            continue
        built += 1
        if b["name"] == "พระธาตุดอยสุเทพ":
            continue
        poly = clip(b["outline"])
        heights = [kit.ground(*p) for p in poly]
        low = min(heights) - 3.25
        high = max(heights) + 3.8
        # The hillslope group east of the view is a lower tier of outbuildings.
        if i in (18, 21, 27):
            high = min(high, -6.9 if i == 27 else -4.8)
        if i == 35:
            high = 3.42
        m.skin([[(x, y, z) for x, y in poly] for z in (low, high)], cream if i % 3 else tile)
        # Three irregular outlines get several ridges.
        if i == 0:
            wings = [[poly[k] for k in indices] for indices in ((0, 1, 2, 7, 8, 9), (2, 3, 4, 5, 6, 7))]
        elif i == 27:
            wings = [[poly[k] for k in (0, 3, 6, 7)]]
        else:
            wings = [poly]
        for wing in wings:
            p, q = max(zip(wing, wing[1:] + wing[:1]), key=lambda t: dist(*t))
            a = atan2(q[1] - p[1], q[0] - p[0])
            pts = [offset((0, 0, 0), -a, x, y) for x, y in wing]
            u, v, _ = zip(*pts)
            centre = offset((0, 0, high), a, (min(u) + max(u)) * 0.5, (min(v) + max(v)) * 0.5)
            L, W = max(u) - min(u), max(v) - min(v)
            if i in (6, 11, 24, 25, 43):
                # Terminate cut buildings flush with the world seam.
                mid = [(x, y, high + 0.3) for x, y in wing]
                m.skin([[(x, y, high - 0.16) for x, y in wing], mid], eave)
                continue
            roof(centre, a, L + 0.84, W + 1, min(4.2, W * 0.34), 1, i in (19, 34, 35, 36))
            if i not in (18, 21, 27, 35):
                wall(offset(centre, a, 0, 0, (low - high) / 2), (L - 0.25, W - 0.25, high - low), a)
            for side in (-1, 1):
                for j in range(max(1, int(L / 3.15))):
                    x = (j + 0.5) * L / int(L / 3.15) - L / 2
                    p = offset(centre, a, x, side * (W / 2 + 0.04), -1.75)
                    m.block(p, (1.26, 0.13, 1.79), teak, a)
                    for k in (-1, 1):
                        m.block(
                            offset(p, a, k * 0.266, 0.085 * side, 0),
                            (0.43, 0.055, 1.41),
                            red if j % 3 else brass,
                            a,
                        )
                m.block(offset(centre, a, 0, W * side / 2, -0.18), (L, 0.25, 0.3), teak, a)
    assert built == 34


def edges():
    # Stringcourses and buttresses continue below the deck down to the hillside.
    for j in range(4):
        a = A + j * pi / 2
        x, span, mid = ((33, 53, 0), (26.5, 68, 1), (35, 53, 0), (26.5, 68, -1))[j]
        for z, h, w, ma in (
            (-0.23, 0.42, 0.35, cream),
            (-0.62, 0.34, 0.41, stone),
            (-0.9, 0.18, 0.52, cream),
            (-2.1, 0.27, 0.32, stone),
            (-4.72, 0.39, 0.41, stone),
            (-7.33, 0.47, 0.42, stone),
        ):
            m.block(offset(O, a, x, mid, z), (w, span + 0.27, h), ma, a, 0.038)
        for i in range(int(span / 4) + 1):
            y = mid - span / 2 + span * i / int(span / 4)
            if j == 2 and -17 < y < -5:
                continue
            p = offset(O, a, x, y, 0)
            m.block(offset(p, a, 0, 0, -7.6), (0.8, 0.76, 15.1), stone, a, 0.074)
            m.block(offset(p, a, 0, 0, 0.54), (0.47, 0.51, 1.08), cream, a, 0.035)
            m.block(offset(p, a, 0, 0, 1.12), (0.59, 0.6, 0.15), cream, a, 0.031)
            m.turn(offset(p, a, 0, 0, 1.19), [(0.151, 0), (0.186, 0.092), (0.16, 0.21), (0.014, 0.42)], brass, 8, a)
    # A second belt course terminates the upper marble platform.
    for i in range(4):
        a = A + i * pi / 2
        ranges = [(-19, -6), (2.5, 8.3), (11.7, 19)] if i == 2 else [(-19, -3), (3, 19)]
        for start, end in ranges:
            for z, d, h, ma in (
                (0.11, 0.62, 0.22, stone),
                (0.32, 0.41, 0.23, cream),
                (1.34, 0.37, 0.16, stone),
                (1.51, 0.52, 0.18, cream),
            ):
                m.block(offset(O, a, 18.94, (start + end) / 2, z), (d, end - start, h), ma, a, 0.026)


FOREST = []


def woods():
    """Distinct overstorey and mixed understorey on both sides of the approach."""
    seed = random.Random(962)
    bark = mat("M_bark_heart", "#4a3224")
    dark = mat("LEAF_shade", "#193c2a")
    middle = mat("LEAF_canopy", "#345f39")
    sun = mat("LEAF_tips", "#70883c")
    tree = Mesh("Hill evergreen")
    tree.tube([(0, 0, -1.4), (0.1, 0.3, 2.1), (0.01, 0, 5.6), (0.58, 0.21, 9.9)], [0.59, 0.45, 0.3, 0.18], bark, 7)
    for i in range(9):
        a = 2.4 * i
        h = 7.2 + 0.42 * i
        r = seed.uniform(1.2, 3.3) * (1 - i * 0.045)
        p = (r * cos(a), r * sin(a), h)
        tree.tube([(0.1, 0, h * 0.53), (0.8 * p[0], 0.8 * p[1], h - 1.2), p], [0.2, 0.12, 0.033], bark, 5)
        tree.ball(p, (2.34, 2.15, 1.48), dark if i < 3 else middle, 6, 3, a)
        tree.ball(offset(p, a, 0.24, 0, 0.73), (2.07, 1.8, 1.17), middle if i < 6 else sun, 6, 2, a)
    template = tree.emit(smooth=True)

    def add(x, y, s):
        p = (x, y, kit.ground(x, y) - 0.64)
        a = seed.uniform(0, tau)
        if not FOREST:
            template.location = p
            template.rotation_euler.z = a
            template.scale = (s, s, s)
        else:
            kit.copy(template, p, a, s)
        FOREST.append((p, a, s))

    for side in (-1, 1):
        for i in range(13):
            x, y, _ = stair(-18 + 8.4 * i, side * seed.uniform(9, 13))
            add(x, y, seed.uniform(0.79, 1.49))
            if i % 6 == 0:
                props.place("dipterocarp", (x + 2.4, y, kit.ground(x + 2.4, y) - 1.46), i * 1.1, 0.83)
        for i in range(8):
            x, y, _ = stair(-11 + 3 * i, side * 7.1)
            props.place("shrub", (x, y, F[2] - 0.085), i, 1.13)
    for x, y in ((-33, -20), (-33, 23), (11, -23), (30, 17), (22, 23), (-21, -21)):
        props.place("frangipani", court(x, y), x, 0.91)
        wall(court(x, y, 1), (0.56, 0.56, 2), A)
        m.turn(court(x, y), [(0.68, 0), (0.72, 0.3), (0.79, 0.44), (0.78, 0.53), (0.55, 0.53)], cream, 10)
    for i in range(600):
        x, y = seed.uniform(-198, 108), seed.uniform(-108, 68)
        u, v = uv(x, y)
        if abs(u + 1) < 39 and abs(v) < 30:
            continue
        if -194 < x < -35 and abs(y + 10) < 14:
            continue
        if x < -135 and y < -30:
            continue
        if any(
            min(q[0] for q in b["outline"]) - 1 < x < max(q[0] for q in b["outline"]) + 1
            and min(q[1] for q in b["outline"]) - 1 < y < max(q[1] for q in b["outline"]) + 1
            for b in S["buildings"]
            if b["inside"]
        ):
            continue
        if any(hypot(x - p[0], y - p[1]) < 6.6 for p, a, s in FOREST):
            continue
        add(x, y, seed.uniform(0.52, 1.39))
        if len(FOREST) >= 81:
            break


def leafy():
    """Small leaves around the crown edges, outside the game triangle budget."""
    seed = random.Random(602)
    tree = Mesh("Foliage")
    mats = []
    for col in ("#1a4229", "#3e6b34", "#709044", "#8e9e54"):
        material = bpy.data.materials.new("Sun dapple")
        material.use_nodes = True
        bsdf = material.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*kit.lin(col), 1)
        bsdf.inputs["Roughness"].default_value = 0.73
        mats.append(material)
    for i in range(1750):
        a = seed.uniform(0, tau)
        r = 4.55 * sqrt(seed.random())
        z = seed.uniform(7.65, 12.85) - 0.7 * max(0, r - 2) + 0.42 * sin(4 * a)
        p = (r * cos(a), r * sin(a), z)
        t = a + seed.uniform(-1.5, 1.5)
        size = seed.uniform(0.22, 0.67)
        tree.add(
            [
                offset(p, t, u * size, v * size, h * size)
                for u, v, h in [
                    (0, 0, 0),
                    (0.32, -0.26, 0.21),
                    (1, 0, seed.uniform(-0.24, 0.5)),
                    (0.34, 0.31, 0.07),
                ]
            ],
            [(0, 1, 2), (2, 3, 0)],
            mats[seed.choice([0, 1, 2, 3] if z > 10 else [0, 1, 1, 2])],
        )
    obj = tree.emit("Beauty")
    for i, (p, a, s) in enumerate(FOREST):
        if i == 0:
            obj.location = p
            obj.rotation_euler.z = a
            obj.scale = (s, s, s)
        else:
            kit.copy(obj, p, a, s, "Beauty")


def hill():
    X = np.linspace(X0, X1, 67)
    Y = np.linspace(Y0, Y1, 41)
    xx, yy = np.meshgrid(X, Y)
    z = kit.ground(xx, yy)
    u, v = uv(xx, yy)
    z = np.where((abs(u + 1) < 39) & (abs(v) < 31), np.minimum(z, -0.35), z)
    # Cut into the DEM below the stair and its turning landings.
    for p, q in WALK:
        dx, dy = q[0] - p[0], q[1] - p[1]
        t = np.clip(((xx - p[0]) * dx + (yy - p[1]) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(xx - p[0] - dx * t, yy - p[1] - dy * t)
        bank = p[2] + t * (q[2] - p[2]) - (0.15 if p == RIDE else 0.84)
        z = np.where(d < 10.7, np.minimum(z, bank), z)
    vtx = np.dstack([xx, yy, z]).reshape(-1, 3).tolist()
    n = len(X)
    faces = [
        f
        for j in range(len(Y) - 1)
        for i in range(n - 1)
        for t in [i + j * n]
        for f in [(t, t + 1, t + n + 1), (t, t + n + 1, t + n)]
    ]
    kit.obj("Suthep ridge", vtx, faces, soil, smooth=True)
    kit.collide_mesh(vtx, faces)


def point(name, p, watts, size, color="#ffac50"):
    d = bpy.data.lights.new(name, "POINT")
    d.energy = watts
    d.color = kit.lin(color)
    d.shadow_soft_size = size
    obj = bpy.data.objects.new(name, d)
    obj.location = p
    kit.coll("Beauty").objects.link(obj)


def evening(mood):
    kit.stage(mood)
    cycles = bpy.context.scene.cycles
    point("Memorial", court(-29.25, 1.62, 3.37), 225, 1.2, "#ffca87")
    point("Belfry", court(-28.2, -8, 2.28), 178, 1.15, "#ffbd67")
    cycles.max_bounces = 4
    cycles.diffuse_bounces = 2
    cycles.glossy_bounces = 2
    cycles.transparent_max_bounces = 7
    cycles.adaptive_threshold = 0.047
    for x in (24.8, 31.2):
        point("Promenade", court(x, -25.85, 3.13), 180, 0.64, "#ffab55")
    for i in range(4):
        a = A + i * pi / 2
        for side in (-1, 1):
            point("Uplight", offset(C, a, 8, side * 3.3, 2.26), 625, 0.98, "#ffbc58")
            point("Oil", offset(C, a, 9.55, side * 4.55, 1.18), 112, 0.67, "#ff9d38")
    d = bpy.data.lights.new("Gold leaf bounce", "AREA")
    d.shape = "RECTANGLE"
    d.size, d.size_y = 9, 17
    d.energy, d.color = 3200, kit.lin("#ffbf70")
    ob = bpy.data.objects.new(d.name, d)
    ob.location = (-5, 14, 15)
    ob.rotation_euler = (Vector(court(0, 0, 10)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    kit.coll("Beauty").objects.link(ob)
    for node in marble.node_tree.nodes:
        if node.type == "BUMP":
            node.inputs["Strength"].default_value = 0.012
        if node.type == "BSDF_PRINCIPLED":
            node.inputs["Coat Weight"].default_value = 0.86
            node.inputs["Coat Roughness"].default_value = 0.075


def stair_lighting():
    for sign in (-1, 1):
        point("Gate light", stair(-3, sign * 5.4, 4.98), 260, 0.6, "#ffb056")
        point("Guardian light", stair(-2.4, sign * 4.3, 2.4), 380, 1.2, "#ffd470")
    for x in range(6, 84, 10):
        for side in (-1, 1):
            point("Stair light", stair(x, side * 3.97, x * (T[2] - F[2]) / D + 2.76), 394, 1.15, "#ffb850")
    point("Warm flagstones", stair(-6, -1.7, 3.4), 218, 1.45, "#ffcc91")


def stair_kitten():
    """A glance back from the first landing. Only the postcard loads the rig."""
    kit.kitten(stair(-11.7, -0.335, 0.004), B - pi / 2 - 0.73)
    arm = bpy.data.objects["KittenRig"]
    arm.animation_data.action = None
    yaw, pitch = 0.51, 0.085
    for name, share in (("neck.01", 0.3), ("ctrl_head", 0.7)):
        pb = arm.pose.bones[name]
        b = pb.bone.matrix_local.to_3x3()
        pb.matrix_basis = (
            b.transposed() @ Matrix.Rotation(yaw * share, 3, "Z") @ Matrix.Rotation(-pitch * share, 3, "X") @ b
        ).to_4x4()
    point("Paper lantern key", stair(-12.96, 0.25, 1.42), 64, 0.54, "#ffdaa6")
    point("Ear and whisker rim", stair(-10.86, -0.84, 1.2), 159, 0.36, "#ffb75e")


def picture(name, camera, final=False):
    loc, aim, lens, mood = {
        "1": (court(-26.6, -12.1, 10.87), (16, -5.4, 14.46), 16.9, "dusk"),
        "roof": (court(-25.5, -11.9, 9.7), (16, -8.2, 14.3), 17.5, "dusk"),
        "close": (court(-14.25, -3.25, 6.09), (12, -4.7, 14.6), 12.65, "dusk"),
        "2": (stair(-14.8, 0, 0.6), stair(2, 0, 2.12), 28.5, "dusk"),
        "3": (court(28, -24.56, 2.49), court(40, -40.7, 3.52), 24.5, "night"),
    }[camera]
    evening(mood)
    if final:
        # Reserve a few seconds of the shared 90 s slot for denoising and PNG output.
        cycles = bpy.context.scene.cycles
        cycles.time_limit = 82
        cycles.adaptive_min_samples = 6
        cycles.adaptive_threshold = 0.06
    leafy()
    if camera == "2":
        stair_kitten()
        stair_lighting()
    if camera != "2":
        valley.vista(mood)
        kit.paint()
    kit.shot(
        name,
        loc,
        aim,
        lens,
        size=(1920, 1080) if final else (960, 540),
        samples=160 if final else 6,
        mood=mood,
        city=camera != "2",
    )


def devotional_images():
    """Seated images under cover. The whole plinth is inside the wall collider."""
    p = Mesh("Meditation")
    p.block((0, 0, 0.17), (2.68, 1.64, 0.34), red, bevel=0.035)
    p.block((0, 0, 0.36), (2.75, 1.71, 0.09), brass, bevel=0.015)
    p.turn((0, 0, 0.38), [(1.02, 0), (0.93, 0.09), (0.88, 0.23), (0.96, 0.26)], gilt, 18)
    p.ball((0, -0.23, 0.81), (0.87, 0.46, 0.207), gilt, 14, 6)
    p.ball((0, 0.08, 1.32), (0.521, 0.31, 0.685), gilt, 16, 8)
    p.ball((0, 0.064, 1.778), (0.566, 0.285, 0.22), gilt, 14, 6)
    p.turn((0, 0, 1.82), [(0.18, 0), (0.126, 0.24), (0.21, 0.34)], gilt, 10)
    p.ball((0, -0.022, 2.207), (0.285, 0.245, 0.37), gilt, 14, 8)
    p.ball((0, 0.019, 2.406), (0.294, 0.246, 0.236), antique, 14, 6)
    p.turn((0, 0.014, 2.55), [(0.137, 0), (0.12, 0.14), (0.075, 0.18), (0.092, 0.24), (0.009, 0.43)], gilt, 12)
    for d in (-1, 1):
        p.tube(
            [
                (d * 0.46, 0.027, 1.79),
                (d * 0.583, 0, 1.41),
                (d * 0.57, -0.18, 1.2),
                (d * 0.32, -0.41, 1.1),
                (d * 0.085, -0.423, 1.103),
            ],
            [0.143, 0.11, 0.101, 0.079, 0.061],
            gilt,
            8,
        )
        p.ball((d * 0.152, -0.45, 1.115), (0.178, 0.1, 0.064), gilt, 9, 4)
        p.ball((d * 0.278, -0.03, 2.17), (0.062, 0.051, 0.147), gilt, 7, 4)
        p.tube(
            [(d * 0.043, -0.26, 2.246), (d * 0.11, -0.255, 2.234), (d * 0.18, -0.213, 2.254)],
            [0.008, 0.012, 0.005],
            bronze,
            5,
        )
        p.tube(
            [(d * 0.025, -0.26, 2.275), (d * 0.096, -0.255, 2.315), (d * 0.205, -0.186, 2.304)],
            [0.008, 0.018, 0.005],
            antique,
            5,
        )
        p.tube(
            [(d * 0.63, -0.25, 0.79), (d * 0.45, -0.52, 0.831), (-d * 0.17, -0.492, 0.932)],
            [0.132, 0.155, 0.091],
            gilt,
            8,
        )
    p.ball((0, -0.252, 2.17), (0.042, 0.046, 0.058), gilt, 6, 4)
    p.tube([(-0.061, -0.244, 2.109), (0, -0.257, 2.104), (0.061, -0.244, 2.109)], [0.005, 0.01, 0.005], antique, 5)
    p.tube(
        [(-0.39, -0.152, 1.88), (-0.28, -0.261, 1.67), (0.17, -0.24, 1.39), (0.43, -0.132, 1.34)],
        [0.053, 0.055, 0.052, 0.033],
        brass,
        7,
    )
    obj = p.emit(smooth=True)
    obj.location = court(-29, 20, 0.48)
    obj.rotation_euler.z = A
    for x, y in ((15, 22.8), (27, 11)):
        kit.copy(obj, court(x, y, 0.48), A)


def check_walk():
    """Photograph the exact collection points, 0.6 m above the collision floor."""
    path = HERE / "checks"
    path.mkdir(exist_ok=True)
    targets = [
        stair(4, 0, 3.55),
        stair(8, 2, 4.6),
        stair(65, 0, 27),
        court(-26, -6, 1.64),
        court(-28, 6, 1.95),
        court(44, -40, 3.6),
    ]
    for idx, aim in enumerate(targets):
        name = "LANTERN_" + str(idx) if idx else "SPAWN"
        x, y, _ = bpy.data.objects[name].location
        at = (x, y, kit.floor_at(x, y) + 0.6)
        if idx == 5:
            valley.vista("dusk")
            kit.paint()
        print("WALK", name, at, flush=True)
        kit.shot("checks/" + name, at, aim, lens=20, samples=7, city=idx == 5)


def votives():
    blossom = mat("M_saffron", "#f8ad23", detail="cloth")
    rose = mat("M_rose", "#d76059", detail="cloth")
    petal = mat("M_jasmine", "#f4e7cb", detail="cloth")
    # Bells beneath the southern eave. The larger bronze row on the lower court rings.
    for i in range(10):
        x = -17.86 + i * 1.37
        props.place("bell", court(x, -15.8, 4.37), A, 0.73)
    # Candle cups on both stringers, always outside the clear walking line.
    for side in (-1, 1):
        z = x = 0
        for n in COUNT:
            for k in (2, n - 3):
                p = stair(x + (k + 0.5) * RUN, side * 3.98, z + (k + 1) * RISE)
                props.place("oil_lamp", p, 0, 1.12)
            x += RUN * n + 1.36
            z += RISE * n
        for k in range(3):
            p = stair(-0.9 - 0.42 * k, side * (3.34 + 0.34 * k))
            m.turn(p, [(0.16, 0), (0.22, 0.05), (0.26, 0.21), (0.26, 0.27), (0.17, 0.31)], brass, 10)
            for t in range(13):
                r = 0.044 * sqrt(t)
                pos = offset(p, 2.4 * t, r, 0, 0.49 - 0.009 * t)
                m.ball(pos, (0.085, 0.078, 0.067), blossom if k != 1 else petal, 5, 3)
    # Bunches of dropped petals collect at the joints and in the lee of the plinth.
    rand = random.Random(182)
    for centre in [
        stair(-1.46, 3.7),
        stair(-1.8, -3.82),
        stair(-6.65, 2.6),
        stair(-5.65, -3.1),
        court(-26, -7),
        court(-26, -15),
        court(-28, 2.5),
        court(25, -24.5),
        court(-10, 7, H),
        court(-10, -7, H),
        court(10, -8, H),
        court(9, 9, H),
    ]:
        for i in range(94):
            r = rand.uniform(0.08, 1.7)
            p = offset(centre, rand.random() * tau, r, 0, 0.009 + rand.random() * 0.006)
            a = rand.random() * tau
            m.add(
                [
                    offset(p, a, u, v, w)
                    for u, v, w in [
                        (-0.056, 0, 0),
                        (-0.012, -0.026, 0.008),
                        (0.039, -0.017, 0.026),
                        (0.041, 0.013, 0.022),
                        (-0.012, 0.024, 0.004),
                    ]
                ],
                [(0, 1, 2, 3, 4)],
                rand.choice((blossom, blossom, rose, petal)),
            )


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    (HERE / "scratch").mkdir(exist_ok=True)
    stairs()
    hill()
    landmarks()
    buildings()
    edges()
    roads()
    side_steps()
    woods()
    terraces()
    chedi()
    bells()
    galleries()
    offerings()
    devotional_images()
    votives()
    valley.markers()
    m.emit()
    # One spatial tree per static collision layer, with independent index
    # buffers for walls and floors. Keep the individual ramp for each flight.
    bpy.context.view_layer.update()
    for name in ("COL_WALL", "COL_FLOOR"):
        kit.join([o for o in kit.coll("Collide").objects if o.name.startswith(name)], name)
    if not args:
        result = kit.finish()
        assert not result["broken"], result["broken"]
    else:
        kit.paint()
        kit.check()
        if args[0] == "walk":
            evening("dusk")
            stair_lighting()
            leafy()
            check_walk()
        if args[0] == "preview":
            kit.finish(bake=False)
        if args[0] == "card":
            picture("card-" + args[1], args[1], True)
        elif args[0] in ("look", "preview"):
            for name, camera in zip(args[1::2], args[2::2]):
                for o in list(kit.coll("Beauty").objects):
                    bpy.data.objects.remove(o)
                picture("scratch/" + name, camera)


if __name__ == "__main__":
    main()
