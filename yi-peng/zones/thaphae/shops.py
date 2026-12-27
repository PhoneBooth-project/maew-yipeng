"""Shophouse kit for the Tha Phae zone.

Everything visible is deliberately batched into one mesh.  The module owns the
plan buildings, their street furniture, and the climb to the fifth lantern.
"""

from __future__ import annotations

import itertools
import math
import random

import kit
import numpy as np

from fern import balcony_fern


def build(site):
    """Build the plan's shophouses and return the LANTERN_5 floor point."""
    materials = [
        kit.mat("M_shop_plaster", "#d7c4a3", rough=0.86),
        kit.mat("M_shop_plaster_warm", "#b98967", rough=0.88),
        kit.mat("M_shop_teak", "teak_dark", rough=0.72),
        kit.mat("M_shop_roof", "roof_old", rough=0.82),
        kit.mat("M_shop_iron", "#3b3b39", rough=0.62, metal=0.35),
        kit.mat("GLOW_shop_windows", "#ffbd63", glow=0.92),
        kit.mat("CLOTH_shop_awning", "#b24b36", rough=0.8),
        kit.mat("CLOTH_shop_awning_gold", "#d89b3c", rough=0.8),
        kit.mat("CLOTH_shop_leaf", "#346765", rough=0.82),
        kit.mat("CLOTH_shop_cream", "#efce9a", rough=0.82),
        kit.mat("LEAF_shop_plants", "leaf", rough=0.9),
        kit.mat("M_shop_pot", "#8f4f36", rough=0.88),
        kit.mat("M_shop_crates", "#855b37", rough=0.78),
        kit.mat("GLOW_street_lantern", "lantern", glow=3.6),
        kit.mat("M_roof_terracotta", "#8c4938", rough=0.84),
        kit.mat("M_roof_green", "#496b63", rough=0.76, metal=0.10),
        kit.mat("M_roof_zinc", "#777873", rough=0.58, metal=0.30),
        kit.mat("M_shop_signboard", "#5b3827", rough=0.76),
    ]
    M = {m.name: i for i, m in enumerate(materials)}
    verts, faces, face_mats = [], [], []

    corner_paint = []

    def add_face(points, mat, colours=None):
        k = len(verts)
        verts.extend(points)
        faces.append(tuple(range(k, k + len(points))))
        face_mats.append(M[mat])
        if colours is not None:
            corner_paint.append((k, colours))

    def add_box(name, size, loc, mat, rot=0.0):
        del name
        sx, sy, sz = (q * 0.5 for q in size)
        c, s = math.cos(rot), math.sin(rot)
        points = []
        for x, y, z in (
            (-sx, -sy, -sz),
            (sx, -sy, -sz),
            (sx, sy, -sz),
            (-sx, sy, -sz),
            (-sx, -sy, sz),
            (sx, -sy, sz),
            (sx, sy, sz),
            (-sx, sy, sz),
        ):
            points.append((loc[0] + c * x - s * y, loc[1] + s * x + c * y, loc[2] + z))
        for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            add_face([points[i] for i in f], mat)

    def add_prism(poly, height, wall_mat, roof_mat):
        poly = [(max(-74.45, min(74.45, x)), max(-129.45, min(129.45, y))) for x, y in poly]
        for i, a in enumerate(poly):
            b = poly[(i + 1) % len(poly)]
            add_face(
                [(a[0], a[1], 0.03), (b[0], b[1], 0.03), (b[0], b[1], height), (a[0], a[1], height)], wall_mat
            )
        add_face([(x, y, height) for x, y in poly], roof_mat)

    def add_panel(center, width, height, z, tangent, normal, mat, depth=0.08):
        angle = math.atan2(tangent[1], tangent[0])
        add_box("panel", (width, depth, height), (center[0], center[1], z + height * 0.5), mat, angle)

    def add_rod(a, b, radius, mat, sides=6):
        dx, dy, dz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        if length < 0.001:
            return
        ux, uy, uz = dx / length, dy / length, dz / length
        # A stable pair of vectors perpendicular to the rod.
        if abs(uz) < 0.9:
            vx, vy, vz = -uy, ux, 0.0
        else:
            vx, vy, vz = 1.0, 0.0, -ux / max(abs(uz), 0.001)
        vl = math.sqrt(vx * vx + vy * vy + vz * vz)
        vx, vy, vz = vx / vl, vy / vl, vz / vl
        wx, wy, wz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        rings = []
        for p in (a, b):
            ring = []
            for i in range(sides):
                q = 2 * math.pi * i / sides
                ring.append(
                    (
                        p[0] + radius * (vx * math.cos(q) + wx * math.sin(q)),
                        p[1] + radius * (vy * math.cos(q) + wy * math.sin(q)),
                        p[2] + radius * (vz * math.cos(q) + wz * math.sin(q)),
                    )
                )
            rings.append(ring)
        for i in range(sides):
            add_face([rings[0][i], rings[0][(i + 1) % sides], rings[1][(i + 1) % sides], rings[1][i]], mat)

    def nearest_road_point(point):
        px, py = point
        best = None
        for road in site["roads"]:
            line = road["line"]
            for a, b in itertools.pairwise(line):
                dx, dy = b[0] - a[0], b[1] - a[1]
                den = dx * dx + dy * dy
                t = 0 if den == 0 else max(0, min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / den))
                qx, qy = a[0] + t * dx, a[1] + t * dy
                d = (px - qx) ** 2 + (py - qy) ** 2
                if best is None or d < best[0]:
                    best = (d, qx, qy)
        return best

    def facade_edge(poly):
        best = None
        for i, a in enumerate(poly):
            b = poly[(i + 1) % len(poly)]
            mx, my = (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5
            d, qx, qy = nearest_road_point((mx, my))
            if best is None or d < best[0]:
                best = (d, a, b, qx, qy)
        _, a, b, qx, qy = best
        dx, dy = b[0] - a[0], b[1] - a[1]
        width = math.hypot(dx, dy)
        tx, ty = dx / width, dy / width
        nx, ny = -ty, tx
        mx, my = (a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5
        if (qx - mx) * nx + (qy - my) * ny < 0:
            nx, ny = -nx, -ny
        return (mx, my), (tx, ty), (nx, ny), width

    def add_leaf_fan(loc, tangent=(1.0, 0.0), scale=1.0):
        tx, ty = tangent
        nx, ny = -ty, tx
        for i, spread in enumerate((-0.95, -0.62, -0.31, 0, 0.31, 0.62, 0.95)):
            reach = scale * (0.56 + 0.10 * (i % 3))
            side = spread * scale * 0.42
            base = (loc[0], loc[1], loc[2])
            tip = (
                loc[0] + tx * side + nx * reach * 0.18,
                loc[1] + ty * side + ny * reach * 0.18,
                loc[2] + reach,
            )
            across = (-ty * scale * 0.08, tx * scale * 0.08, 0)
            mid = ((base[0] + tip[0]) * 0.5, (base[1] + tip[1]) * 0.5, (base[2] + tip[2]) * 0.5)
            add_face(
                [
                    base,
                    (mid[0] + across[0], mid[1] + across[1], mid[2]),
                    tip,
                    (mid[0] - across[0], mid[1] - across[1], mid[2]),
                ],
                "LEAF_shop_plants",
            )

    def add_polygon_collider(poly, height):
        p = [(max(x0 + 0.05, min(x1 - 0.05, x)), max(y0 + 0.05, min(y1 - 0.05, y))) for x, y in poly]
        v = [(x, y, 0) for x, y in p] + [(x, y, height) for x, y in p]
        n = len(p)
        f = []
        for i in range(n):
            f.append((i, (i + 1) % n, n + (i + 1) % n, n + i))
        f.append(tuple(range(n - 1, -1, -1)))
        f.append(tuple(range(n, 2 * n)))
        kit.collide_mesh(v, f, kind="WALL")

    def add_roof(poly, height, tangent, normal, source_index):
        tx, ty = tangent
        nx, ny = normal
        projected_t = [x * tx + y * ty for x, y in poly]
        projected_n = [x * nx + y * ny for x, y in poly]
        ta, tb = min(projected_t), max(projected_t)
        na, nb = min(projected_n), max(projected_n)
        # Pull an overhang back at the cut edges.
        lift = 0.55 + 0.10 * (source_index % 3)

        def world(t, n, z):
            return (tx * t + nx * n, ty * t + ny * n, z)

        ridge_n = (na + nb) * 0.5
        mat = ("M_roof_terracotta", "M_roof_green", "M_roof_zinc")[source_index % 3]
        add_face(
            [
                world(ta, na, height),
                world(tb, na, height),
                world(tb, ridge_n, height + lift),
                world(ta, ridge_n, height + lift),
            ],
            mat,
        )
        add_face(
            [
                world(ta, ridge_n, height + lift),
                world(tb, ridge_n, height + lift),
                world(tb, nb, height),
                world(ta, nb, height),
            ],
            mat,
        )
        # Tile courses and corrugations read as real roof construction.
        ribs = 5 if source_index % 3 == 2 else 3
        for i in range(1, ribs + 1):
            t = ta + (tb - ta) * i / (ribs + 1)
            add_rod(world(t, na, height + 0.03), world(t, ridge_n, height + lift + 0.03), 0.025, mat, 5)
            add_rod(world(t, ridge_n, height + lift + 0.03), world(t, nb, height + 0.03), 0.025, mat, 5)

    # A window is a shallow stage. A painted pool of light sits behind the
    # silhouettes, the wooden glazing bars sit in front of them. All of these
    # layers travel in the game mesh, including the colour at each corner.
    def room(p, tangent, normal, width, height, bottom, seed, lit, ground=False):
        rnd = random.Random(seed)
        tx, ty = tangent
        nx, ny = normal
        wood = "M_shop_teak"
        light = "GLOW_shop_windows"

        def at(u, z, depth):
            return (
                p[0] + u * width * tx + depth * nx,
                p[1] + u * width * ty + depth * ny,
                bottom + height * z,
            )

        def strip(left, right, low, high, depth, mat=wood):
            add_face(
                [at(left, low, depth), at(right, low, depth), at(right, high, depth), at(left, high, depth)],
                mat,
            )

        if lit:
            bulb = rnd.uniform(-0.26, 0.26)
            line = rnd.uniform(0.54, 0.76)
            hue = kit.lin(rnd.choice(("#ffad59", "#ffcd85", "#ff9652", "#ffd490", "#ffb65b")))
            gain = rnd.uniform(0.63, 0.99)
            # Piecewise-linear falloff in both axes, slightly brighter under
            # the lampshade. Offset the peak to avoid a row of identical rooms.
            xs = [(-0.5, 0.24), (bulb, gain), (0.5, 0.13)]
            zs = [(0, 0.28), (line, 1), (1, 0.54)]
            for a, b in itertools.pairwise(xs):
                for c, d in itertools.pairwise(zs):
                    corners = [(a, c), (b, c), (b, d), (a, d)]
                    rgb = [tuple(v * x[1] * z[1] for v in hue) for x, z in corners]
                    add_face([at(x[0], z[0], 0) for x, z in corners], light, rgb)

            strip(bulb - 0.011, bulb + 0.011, line + 0.11, 1, 0.006)
            shade = rnd.uniform(0.09, 0.16)
            add_face(
                [
                    at(bulb + dx, line + h, 0.009)
                    for dx, h in [(-shade, 0), (shade, 0), (0.054, 0.105), (-0.054, 0.105)]
                ],
                rnd.choice((wood, "M_roof_green", "M_shop_pot")),
            )
            strip(bulb - 0.065, bulb + 0.065, line - 0.029, line, 0.01, light)
            shelf = rnd.uniform(0.14, 0.31)
            strip(-0.5, 0.5, shelf - 0.036, shelf, 0.012)
            for j in range(rnd.randint(2, 4) if ground else 1):
                x = -0.37 + 0.22 * j + rnd.uniform(-0.04, 0.04)
                h = rnd.uniform(0.059, 0.17)
                w = rnd.uniform(0.038, 0.074)
                # Wide shoulders, narrow lids and little ceramic tumblers.
                add_face(
                    [
                        at(x + w * dx, shelf + h * z, 0.014)
                        for dx, z in [(-0.78, 0), (0.78, 0), (1, 0.72), (0.52, 1), (-0.52, 1), (-1, 0.72)]
                    ],
                    rnd.choice((wood, "M_shop_iron", "M_shop_pot", "M_roof_green")),
                )
        else:
            strip(-0.5, 0.5, 0, 1, 0, "M_shop_iron")

        beam = rnd.uniform(-0.15, 0.15)
        transom = rnd.uniform(0.68, 0.86)
        strip(beam - 0.026, beam + 0.026, 0, 1, 0.027)
        strip(-0.5, 0.5, transom, transom + 0.033, 0.028)
        # A few casements partly closed on alternate sides of the room.
        if not lit or rnd.random() < 0.53:
            side = rnd.choice((-1, 1))
            reach = rnd.uniform(0.1, 0.31) if lit else rnd.uniform(0.26, 0.58)
            left, right = sorted((side * 0.5, side * (0.5 - reach)))
            strip(left, right, 0, 1, 0.043, rnd.choice((wood, "M_roof_green", "M_shop_pot")))
            for z in (0.14, 0.43, 0.72, 0.93):
                strip(left, right, z, z + 0.029, 0.047, "M_shop_signboard")

    def awning(where, d, span, seed, projection=1.28):
        # Tensioned two-sided canvas, scalloped hems and a dark edge rail.
        colours = (
            ("CLOTH_shop_awning", "CLOTH_shop_cream"),
            ("CLOTH_shop_leaf", "CLOTH_shop_awning_gold"),
            ("CLOTH_shop_awning", "CLOTH_shop_awning_gold"),
            ("CLOTH_shop_leaf", "CLOTH_shop_cream"),
        )[seed % 4]
        count = max(5, 2 * int(span / 1.06) + 1)
        edge = 2.32 + 0.07 * (seed % 3)
        for i in range(count):
            u = d + (i / count - 0.5) * span
            v = u + span / count
            cloth = colours[i % 2]
            add_face(
                [
                    where(u, 0.03, 2.63),
                    where(v, 0.03, 2.63),
                    where(v, projection, edge),
                    where(u, projection, edge),
                ],
                cloth,
            )
            add_face(
                [
                    where(u, projection, edge),
                    where(v, projection, edge),
                    where(v, projection, edge - 0.16),
                    where((u + v) * 0.5, projection, edge - 0.23),
                    where(u, projection, edge - 0.16),
                ],
                cloth,
            )
        for side in (-1, 1):
            t = d + side * span * 0.47
            add_rod(where(t, 0.035, 1.94), where(t, projection, edge), 0.026, "M_shop_iron", 4)
        add_rod(
            where(d - span / 2, projection, edge),
            where(d + span / 2, projection, edge),
            0.024,
            "M_shop_teak",
            4,
        )

    def wares(where, d, angle, seed):
        # A low trestle with stacked bolts of cotton or clay jars of spices.
        kit.collide("WALL", (1.69, 0.74, 0.91), where(d, 0.76, 0.48), rot=(0, 0, angle))
        # A strip of lamps tucked below the valance catches the goods.
        for off in (-0.5, 0, 0.5):
            add_rod(where(d + off, 1.13, 2.16), where(d + off, 1.13, 2.51), 0.011, "M_shop_teak", 3)
            add_box("shade", (0.16, 0.14, 0.087), where(d + off, 1.13, 2.16), "GLOW_street_lantern", angle)
        for leg in (-0.67, 0.67):
            add_box("foot", (0.12, 0.61, 0.65), where(d + leg, 0.76, 0.35), "M_shop_teak", angle)
        add_box("trestle", (1.69, 0.74, 0.09), where(d, 0.76, 0.715), "M_shop_crates", angle)
        colours = (
            "CLOTH_shop_awning_gold",
            "CLOTH_shop_leaf",
            "CLOTH_shop_cream",
            "CLOTH_shop_awning",
            "M_shop_pot",
        )
        for i in range(4):
            t = d + (i - 1.5) * 0.39
            if seed % 2:
                for j in range(2 + (i + seed) % 3):
                    add_box(
                        "cotton",
                        (0.34, 0.59, 0.095),
                        where(t, 0.77, 0.81 + j * 0.098),
                        colours[(i + j + seed) % 5],
                        angle,
                    )
            else:
                h = 0.31 + 0.075 * ((i + seed) % 3)
                add_rod(where(t, 0.77, 0.76), where(t, 0.77, 0.76 + h), 0.155, "M_shop_pot", 8)
                add_rod(where(t, 0.77, 0.755 + h), where(t, 0.77, 0.82 + h), 0.17, colours[(i + seed) % 5], 8)

    def dress_return(a, b, exterior, height, index):
        """Street arcades on the returns facing the gate and the moat."""
        dx, dy = b[0] - a[0], b[1] - a[1]
        run = math.hypot(dx, dy)
        tx, ty = dx / run, dy / run
        nx, ny = ty * exterior, -tx * exterior
        theta = math.atan2(dy, dx)
        n = max(2, round(run / 3.15))
        span = run / n

        def where(d, u, z):
            return (a[0] + d * tx + nx * u, a[1] + d * ty + ny * u, z)

        labels = {
            177: {0: "ชาเย็น", 2: "ข้าวซอย"},
            44: {0: "โรตี", 2: "ไส้อั่ว", 4: "ผ้าฝ้ายพื้นเมือง"},
            68: {0: "ชาเย็น"},
            70: {2: "ร่มบ่อสร้าง"},
            149: {1: "ชาเย็น"},
            152: {1: "นวดแผนไทย"},
            162: {0: "โรตี"},
        }
        for k in range(n):
            d = (k + 0.5) * span
            width = min(2.4, span * 0.82)
            seed = index * 179 + k * 7
            add_box("arcade", (width, 0.13, 2.46), where(d, 0.05, 1.26), "M_shop_teak", theta)
            for side in (-1, 1):
                p = where(d + side * width * 0.229, 0.134, 0)
                room(
                    p,
                    (tx, ty),
                    (nx, ny),
                    width * 0.43,
                    1.54,
                    0.49,
                    seed + side,
                    (k + index + side) % 5 != 0,
                    True,
                )
            awning(where, d, span * 0.986, seed, 1.23 + 0.075 * (k % 3))
            add_box("post", (0.115, 0.12, 2.46), where(d - 0.47 * span, 1.21, 1.24), "M_shop_teak", theta)
            if k in labels.get(index, {}) and (index != 44 or run > 20):
                text = labels[index][k]
                bw = min(2.65, span * 0.94)
                tone = ("M_roof_green", "M_shop_signboard", "M_shop_pot")[k % 3]
                add_box("painted board", (bw, 0.11, 0.65), where(d, 0.18, 2.95), tone, theta)
                for z in (2.665, 3.23):
                    add_box(
                        "pinstripe",
                        (bw - 0.07, 0.018, 0.021),
                        where(d, 0.242, z),
                        "CLOTH_shop_awning_gold",
                        theta,
                    )
                sign_mounts.append((text, where(d, 0.248, 2.735), math.atan2(nx, -ny)))
                wares(where, d, theta, seed)
            elif index == 177 or (index == 44 and run > 20 and k < 4):
                wares(where, d, theta, seed)
            for level in range(1, max(2, int(height / 2.6))):
                z = level * 2.57 + 1.47
                add_box("shutter surround", (1.57, 0.085, 1.67), where(d, 0.045, z), "M_shop_teak", theta)
                room(
                    where(d, 0.097, 0),
                    (tx, ty),
                    (nx, ny),
                    0.98,
                    1.37,
                    z - 0.685,
                    seed + 2 + level,
                    (k + level + index) % 5 < 3,
                )
                for end in (-1, 1):
                    add_box(
                        "shutter",
                        (0.29, 0.17, 1.44),
                        where(d + end * 0.66, 0.15, z),
                        "M_roof_green",
                        theta + end * 0.28,
                    )
                add_box("sill", (1.76, 0.31, 0.098), where(d, 0.14, z - 0.76), "M_shop_teak", theta)

    sign_mounts = []

    x0, y0, x1, y1 = site["cut"]
    shop_index = 0
    for source_index, building in enumerate(site["buildings"]):
        if not building.get("inside", False):
            continue
        poly = building["outline"]
        cx = sum(x for x, _ in poly) / len(poly)
        cy = sum(y for _, y in poly) / len(poly)
        # Tiny edge fragments read as sheds and do not support the requested
        # two-to-four storey streetscape.
        if abs(cx + 13.0) < 17 and abs(cy) < 24:
            continue
        height = max(5.8, min(11.4, float(building.get("height", 6.0))))
        floors = max(2, min(4, round(height / 2.8)))
        height = max(height, floors * 2.65)
        wall_mat = "M_shop_plaster" if source_index % 3 else "M_shop_plaster_warm"
        add_prism(poly, height, wall_mat, "M_shop_roof")
        add_polygon_collider(poly, height)
        if source_index in (44, 177):
            if source_index == 44:
                dress_return(poly[6], poly[7], 1, height, source_index)
                dress_return(poly[5], poly[6], 1, height, source_index)
            else:
                dress_return(poly[2], poly[3], 1, height, source_index)
        if source_index in (63, 65, 66, 68, 69, 70, 149, 152, 162):
            i = min(range(len(poly)), key=lambda j: poly[j - 1][0] + poly[j][0])
            a, b = poly[i - 1], poly[i]
            # Stop the northernmost eaves inside the cut, including the
            # 0.35 m northward overhang of this oblique facade.
            if a[1] > y1 - 0.5:
                t = (y1 - 0.5 - a[1]) / (b[1] - a[1])
                a = (a[0] + (b[0] - a[0]) * t, y1 - 0.5)
            dress_return(a, b, -1 if b[1] > a[1] else 1, height, source_index)

        # Edge buildings are clipped to the ownership rectangle above. Leave
        # their street dressing to the neighbouring zone so awnings and signs
        # never protrude past our export bounds.
        if cx < x0 + 5 or cx > x1 - 5 or cy < y0 + 5 or cy > y1 - 5:
            continue

        center, tangent, normal, width = facade_edge(poly)
        add_roof(poly, height, tangent, normal, source_index)
        width = min(width, 18.0)
        # These short end walls already carry their street arcade.
        if width < 3.1 or source_index in (63, 69, 162):
            continue
        shop_index += 1
        angle = math.atan2(tangent[1], tangent[0])
        front = (center[0] + normal[0] * 0.09, center[1] + normal[1] * 0.09)

        # Teak storefront, warm panes and shutters. Variation comes from the
        # real footprint plus a deterministic facade pattern.
        frame_width = min(width * 0.78, 7.0)
        add_panel(front, frame_width, 2.25, 0.15, tangent, normal, "M_shop_teak", 0.11)
        panes = 2 + source_index % 3
        pane_w = min(0.95, (frame_width - 0.35) / panes)
        for n in range(panes):
            off = (n - (panes - 1) * 0.5) * (pane_w + 0.13)
            p = (
                front[0] + tangent[0] * off + normal[0] * 0.07,
                front[1] + tangent[1] * off + normal[1] * 0.07,
            )
            room(p, tangent, normal, pane_w, 1.45, 0.48, 50000 + source_index * 100 + n, True, True)

        def along(t, u, z, front=front, tangent=tangent, normal=normal):
            return (front[0] + t * tangent[0] + u * normal[0], front[1] + t * tangent[1] + u * normal[1], z)

        awning(along, 0, min(width * 0.9, 8.5), source_index)
        if source_index in (61, 144, 187, 192):
            wares(along, 0, angle, source_index)

        # Arched timber trim, iron grilles, and louvres keep long streets from
        # reading as repeated flat boxes.
        if source_index % 5 == 0:
            arc = []
            for step in range(9):
                q = math.pi * step / 8
                arc.append(
                    (
                        front[0] + tangent[0] * math.cos(q) * frame_width * 0.42 + normal[0] * 0.13,
                        front[1] + tangent[1] * math.cos(q) * frame_width * 0.42 + normal[1] * 0.13,
                        1.92 + math.sin(q) * 0.58,
                    )
                )
            for a, b in itertools.pairwise(arc):
                add_rod(a, b, 0.065, "M_shop_teak", 6)
        if source_index % 4 == 1:
            for bar in range(-3, 4):
                off = bar * frame_width / 8
                add_rod(
                    (
                        front[0] + tangent[0] * off + normal[0] * 0.14,
                        front[1] + tangent[1] * off + normal[1] * 0.14,
                        0.42,
                    ),
                    (
                        front[0] + tangent[0] * off + normal[0] * 0.14,
                        front[1] + tangent[1] * off + normal[1] * 0.14,
                        1.98,
                    ),
                    0.025,
                    "M_shop_iron",
                    5,
                )
        if source_index % 4 == 2:
            for louvre in range(5):
                z = 1.03 + louvre * 0.23
                p = (front[0] + normal[0] * 0.154, front[1] + normal[1] * 0.154)
                add_box("louvre", (frame_width * 0.88, 0.055, 0.10), (p[0], p[1], z), "M_shop_teak", angle)

        sign_texts = {
            177: "ข้าวซอย",
            187: "ไส้อั่ว",
            192: "ผ้าฝ้ายพื้นเมือง",
            149: "ชาเย็น",
            150: "โรตี",
            152: "นวดแผนไทย",
        }
        if source_index in sign_texts:
            text = sign_texts[source_index]
            board_w = min(frame_width * 0.88, 4.5 if len(text) > 7 else 3.0)
            board = (front[0] + normal[0] * 0.21, front[1] + normal[1] * 0.21, 2.90)
            add_box("shop_signboard", (board_w, 0.10, 0.72), board, "M_shop_signboard", angle)
            for side in (-1, 1):
                bx = front[0] + tangent[0] * side * board_w * 0.42
                by = front[1] + tangent[1] * side * board_w * 0.42
                add_rod(
                    (bx, by, 2.83), (bx + normal[0] * 0.22, by + normal[1] * 0.22, 2.83), 0.035, "M_shop_iron"
                )
            sign_mounts.append(
                (
                    text,
                    (board[0] + normal[0] * 0.065, board[1] + normal[1] * 0.065, 2.685),
                    math.atan2(normal[0], -normal[1]),
                )
            )

        for floor in range(1, floors):
            z = floor * 2.62 + 0.50
            count = max(2, min(4, int(width / 2.1)))
            for n in range(count):
                off = (n - (count - 1) * 0.5) * min(1.75, width / (count + 0.25))
                p = (
                    front[0] + tangent[0] * off + normal[0] * 0.04,
                    front[1] + tangent[1] * off + normal[1] * 0.04,
                )
                # Half-open teak shutters around a warm or dark window.
                room(
                    p,
                    tangent,
                    normal,
                    0.82,
                    1.05,
                    z,
                    50000 + source_index * 100 + floor * 10 + n,
                    (n + floor + source_index) % 5 < 2,
                )
                for side in (-1, 1):
                    q = (p[0] + tangent[0] * side * 0.54, p[1] + tangent[1] * side * 0.54)
                    add_panel(q, 0.23, 1.12, z - 0.03, tangent, normal, "M_shop_teak", 0.07)

        # Every third facade gets a planted balcony. The special climbable one
        # is authored separately below so its collider heights stay exact.
        if shop_index % 3 == 0 and not (-51 < cx < -39 and -15 < cy < 0):
            bw = min(width * 0.68, 5.6)
            bc = (front[0] + normal[0] * 0.58, front[1] + normal[1] * 0.58)
            add_box("balcony", (bw, 1.15, 0.16), (bc[0], bc[1], 3.00), "M_shop_teak", angle)
            for side in (-1, 1):
                qx = bc[0] + tangent[0] * side * bw * 0.47 + normal[0] * 0.43
                qy = bc[1] + tangent[1] * side * bw * 0.47 + normal[1] * 0.43
                add_rod((qx, qy, 3.02), (qx, qy, 3.93), 0.045, "M_shop_iron")
            add_rod(
                (
                    bc[0] - tangent[0] * bw * 0.48 + normal[0] * 0.45,
                    bc[1] - tangent[1] * bw * 0.48 + normal[1] * 0.45,
                    3.88,
                ),
                (
                    bc[0] + tangent[0] * bw * 0.48 + normal[0] * 0.45,
                    bc[1] + tangent[1] * bw * 0.48 + normal[1] * 0.45,
                    3.88,
                ),
                0.055,
                "M_shop_iron",
            )
            for p in (-0.33, 0.31):
                px = bc[0] + tangent[0] * p * bw + normal[0] * 0.47
                py = bc[1] + tangent[1] * p * bw + normal[1] * 0.47
                add_box("pot", (0.34, 0.34, 0.32), (px, py, 3.25), "M_shop_pot", angle)
                add_leaf_fan((px, py, 3.40), tangent, 0.75)

    # The five-stage crate/awning climb ends at the west-side street balcony.
    # Each crate overlaps the one below in plan and height, so the stack is
    # physically supported while still reading as a playful staircase.
    def add_slatted_crate(loc, size, rot):
        sx, sy, sz = size
        bottom = loc[2] - sz * 0.5
        for i in range(5):
            add_box(
                "lid",
                (sx, 0.18, 0.05),
                (loc[0], loc[1] + 0.184 * (i - 2), bottom + sz - 0.025),
                "M_shop_crates",
                rot,
            )
        for dx in (-sx * 0.44, sx * 0.44):
            for dy in (-sy * 0.44, sy * 0.44):
                add_box(
                    "crate_post", (0.09, 0.09, sz), (loc[0] + dx, loc[1] + dy, loc[2]), "M_shop_crates", rot
                )
        for level in (0.16, 0.36, 0.56):
            z = bottom + level
            for dy in (-sy * 0.48, sy * 0.48):
                add_box("crate_slat", (sx * 0.92, 0.08, 0.12), (loc[0], loc[1] + dy, z), "M_shop_crates", rot)
            for dx in (-sx * 0.48, sx * 0.48):
                add_box("crate_slat", (0.08, sy * 0.92, 0.12), (loc[0] + dx, loc[1], z), "M_shop_crates", rot)
        for dy in (-sy * 0.49, sy * 0.49):
            add_rod(
                (loc[0] - sx * 0.40, loc[1] + dy, bottom + 0.10),
                (loc[0] + sx * 0.40, loc[1] + dy, bottom + sz - 0.10),
                0.028,
                "M_shop_iron",
                5,
            )
            add_rod(
                (loc[0] + sx * 0.40, loc[1] + dy, bottom + 0.10),
                (loc[0] - sx * 0.40, loc[1] + dy, bottom + sz - 0.10),
                0.028,
                "M_shop_iron",
                5,
            )

    climb = [
        ((-49.10, 0.10, 0.34), (1.16, 0.94, 0.68)),
        ((-48.58, -0.08, 0.94), (1.16, 0.94, 0.68)),
        ((-48.06, -0.26, 1.54), (1.16, 0.94, 0.68)),
        ((-47.54, -0.44, 2.14), (1.16, 0.94, 0.68)),
        ((-47.02, -0.62, 2.74), (1.16, 0.94, 0.68)),
    ]
    for i, (loc, size) in enumerate(climb):
        add_slatted_crate(loc, size, -0.06 + i * 0.015)
        kit.collide(
            "FLOOR", (size[0] * 0.92, size[1] * 0.92, 0.10), (loc[0], loc[1], loc[2] + size[2] * 0.5 - 0.05)
        )

    add_box("climb_awning", (2.35, 1.22, 0.18), (-45.35, -1.10, 3.16), "CLOTH_shop_awning_gold", -0.03)
    add_rod((-46.35, -1.50, 2.45), (-46.35, -0.95, 3.16), 0.045, "M_shop_iron")
    add_rod((-44.35, -1.50, 2.45), (-44.35, -0.95, 3.16), 0.045, "M_shop_iron")
    kit.collide("FLOOR", (2.20, 1.08, 0.10), (-45.35, -1.10, 3.20))

    balcony = (-45.0, -1.60)
    add_box("lantern_balcony", (5.2, 1.65, 0.18), (balcony[0], balcony[1], 3.26), "M_shop_teak", 0.0)
    kit.collide("FLOOR", (5.0, 1.45, 0.10), (balcony[0], balcony[1], 3.30))
    # The railing is on the road-facing edge. A 2.1 m central gap receives the
    # awning climb and keeps the lantern reachable.
    for x in (-47.45, -46.35, -43.65, -42.55):
        add_rod((x, -0.80, 3.35), (x, -0.80, 4.18), 0.045, "M_shop_iron")
    add_rod((-47.5, -0.80, 4.14), (-46.25, -0.80, 4.14), 0.06, "M_shop_iron")
    add_rod((-43.75, -0.80, 4.14), (-42.5, -0.80, 4.14), 0.06, "M_shop_iron")
    for seed, x in enumerate((-46.7, -43.20)):
        balcony_fern((x, -1.89, 3.35), seed)

    # Weathered utility poles and softly sagging wires frame Ratchadamnoen.
    pole_x = [-30.0, -40.0, -50.0, -60.0, -70.0]
    for x in pole_x:
        add_rod((x, 7.7, 0), (x, 7.7, 6.2), 0.10, "M_shop_teak", 8)
        add_rod((x - 0.55, 7.7, 5.62), (x + 0.55, 7.7, 5.62), 0.055, "M_shop_iron")
        # Low lantern brackets guide the eye into the old-city street.
        add_rod((x, 7.7, 4.2), (x, 6.7, 4.2), 0.045, "M_shop_iron")
        add_box("street_lantern", (0.32, 0.32, 0.45), (x, 6.64, 3.94), "GLOW_street_lantern")
    for a, b in itertools.pairwise(pole_x):
        for offset in (-0.38, 0.38):
            points = [(a, 7.7 + offset, 5.78), ((a + b) * 0.5, 7.7 + offset, 5.50), (b, 7.7 + offset, 5.78)]
            add_rod(points[0], points[1], 0.022, "M_shop_iron", 5)
            add_rod(points[1], points[2], 0.022, "M_shop_iron", 5)

    # Some source footprints are tagged inside while their far corner crosses
    # the cut. Clip the entire authored kit as the final ownership guarantee.
    verts[:] = [(max(x0 + 0.05, min(x1 - 0.05, x)), max(y0 + 0.05, min(y1 - 0.05, y)), z) for x, y, z in verts]
    mesh = kit.obj("Shophouse_Kit", verts, (faces, face_mats), materials).data
    # add_face owns its corners, so face loops follow insertion order.
    layer = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    palette = np.array([(*kit.lin(m["col"]), 1) for m in materials], "f4")
    rgba = np.repeat(palette[face_mats], [len(f) for f in faces], axis=0)
    for start, colours in corner_paint:
        rgba[start : start + len(colours), :3] = colours
    layer.data.foreach_set("color", rgba.ravel())
    mesh.color_attributes.active_color = layer
    mesh["painted"] = True

    # Thai-only signs use the shared glyph kit. Their variety makes the street
    # feel inhabited without importing any brand identity.
    sign_mat = kit.mat("GLOW_shop_sign_letters", "#ffdfa0", glow=0.45)
    lettering = {}
    for text, loc, rot in sign_mounts:
        if text in lettering:
            kit.copy(lettering[text], loc, rot)
        else:
            lettering[text] = kit.sign(
                text, 0.52 if len(text) < 7 else 0.37, sign_mat, loc=loc, rot=(math.pi / 2, 0, rot), depth=0.0
            )

    return (balcony[0], balcony[1], 3.35)
