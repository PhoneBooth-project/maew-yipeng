"""Small hero-detail fern for the lantern-five balcony."""

from __future__ import annotations

import itertools
import math
import random

import kit


def balcony_fern(loc, seed):
    """Create one glazed porcelain fern, with ``loc`` at the pot's bottom centre."""
    rng = random.Random(90210 + seed)
    materials = [
        kit.mat("M_fern_celadon", "#88b8aa", rough=0.24, detail="none"),
        kit.mat("M_fern_indigo", "#253f72", rough=0.28, detail="none"),
        kit.mat("LEAF_fern_emerald", "#2e814a", rough=0.76),
        kit.mat("LEAF_fern_lime", "#83b64c", rough=0.72),
    ]
    verts, faces, face_mats, face_cols = [], [], [], []

    def colour(hex_colour, amount=1.0):
        r, g, b = kit.lin(hex_colour)
        return (min(1, r * amount), min(1, g * amount), min(1, b * amount), 1.0)

    def add_face(points, mat, col):
        k = len(verts)
        verts.extend(points)
        faces.append(tuple(range(k, k + len(points))))
        face_mats.append(mat)
        face_cols.append(col)

    # The pot is a softly shouldered northern celadon form. Indigo rows and
    # broken brush dashes are geometry/material bands, so they survive export.
    sides = 26
    profile = [
        (0.20, 0.00),
        (0.25, 0.045),
        (0.285, 0.11),
        (0.325, 0.32),
        (0.31, 0.45),
        (0.335, 0.50),
        (0.31, 0.56),
        (0.265, 0.60),
    ]
    rings = []
    for radius, z in profile:
        ring = []
        for i in range(sides):
            a = 2 * math.pi * i / sides
            ring.append((loc[0] + radius * math.cos(a), loc[1] + radius * math.sin(a), loc[2] + z))
        rings.append(ring)
    for row in range(len(rings) - 1):
        for i in range(sides):
            # Two continuous indigo bands plus irregular hand-painted dashes.
            indigo = row in (1, 5) or (row == 3 and (i + seed * 3) % 4 == 0)
            mat = 1 if indigo else 0
            if indigo:
                col = colour("#28477d", 0.82 + rng.random() * 0.24)
            else:
                col = colour("#90c2b3", 0.91 + rng.random() * 0.12)
            add_face(
                [
                    rings[row][i],
                    rings[row][(i + 1) % sides],
                    rings[row + 1][(i + 1) % sides],
                    rings[row + 1][i],
                ],
                mat,
                col,
            )
    add_face(list(reversed(rings[0])), 1, colour("#243a68", 0.9))
    # A dark glazed inner well makes the pot read as hollow between the stems.
    inner = []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        inner.append((loc[0] + 0.255 * math.cos(a), loc[1] + 0.255 * math.sin(a), loc[2] + 0.575))
    for i in range(sides):
        j = (i + 1) % sides
        add_face([rings[-1][i], rings[-1][j], inner[j], inner[i]], 0, colour("#9dd1c3"))
    add_face(inner, 1, colour("#1c3158", 0.72))

    base_z = loc[2] + 0.575
    frond_count = 10
    golden = math.pi * (3 - math.sqrt(5))
    for frond in range(frond_count):
        angle = seed * 0.43 + frond * golden + rng.uniform(-0.13, 0.13)
        ux, uy = math.cos(angle), math.sin(angle)
        vx, vy = -uy, ux
        length = rng.uniform(0.82, 1.10)
        spread = rng.uniform(0.54, 0.78)
        # At the wall the fronds grow more upright. Outward fronds nod
        # beyond the rim, with the oldest tips hanging lowest.
        arch = 0.93 + 0.29 * (frond % 3) + 0.22 * max(0, uy)
        if uy < 0:
            spread = min(spread, 0.23 / -uy)
        steps = 9
        centre = []
        for j in range(steps):
            t = j / (steps - 1)
            radius = 0.035 + spread * (t**1.18)
            # Rise first, then let the tip bow down into a graceful fern arc.
            z = base_z + length * (1.88 * t - arch * t * t)
            sideways = math.sin(t * math.pi) * rng.uniform(-0.018, 0.018)
            centre.append((loc[0] + ux * radius + vx * sideways, loc[1] + uy * radius + vy * sideways, z))

        # A tapered ribbon stem is cheaper and more graceful than a cylinder.
        for j, (a, b) in enumerate(itertools.pairwise(centre)):
            t = j / (steps - 1)
            width = 0.012 * (1 - t) + 0.003
            add_face(
                [
                    (a[0] - vx * width, a[1] - vy * width, a[2]),
                    (a[0] + vx * width, a[1] + vy * width, a[2]),
                    (b[0] + vx * width * 0.78, b[1] + vy * width * 0.78, b[2]),
                    (b[0] - vx * width * 0.78, b[1] - vy * width * 0.78, b[2]),
                ],
                2,
                colour("#277044", 0.85 + rng.random() * 0.18),
            )

        # Six pairs of individually bent pinnae make each frond unmistakably
        # fern-like. Their inner crease uses the second green for luminous depth.
        for pair in range(1, 7):
            t = 0.165 + pair * 0.129
            at = min(steps - 2, int(t * (steps - 1)))
            local_t = t * (steps - 1) - at
            a, b = centre[at], centre[at + 1]
            stem = tuple(a[k] + (b[k] - a[k]) * local_t for k in range(3))
            remaining = 1 - t
            blade_len = (0.068 + 0.18 * remaining) * rng.uniform(0.88, 1.10)
            blade_w = (0.019 + 0.035 * remaining) * rng.uniform(0.90, 1.08)
            for side in (-1, 1):
                # Pinnae sweep slightly toward the frond tip and bend downward.
                forward = 0.30 * blade_len
                bx, by, bz = stem
                mx = bx + vx * side * blade_len * 0.58 + ux * forward
                my = by + vy * side * blade_len * 0.58 + uy * forward
                mz = bz + blade_len * 0.10
                tx = bx + vx * side * blade_len + ux * forward * 0.65
                ty = by + vy * side * blade_len + uy * forward * 0.65
                tz = bz - blade_len * (0.08 + 0.08 * pair / 6)
                edge_x, edge_y = ux * blade_w, uy * blade_w
                leaf_mat = 2 if (frond + pair + side) % 2 else 3
                green = "#318b4d" if leaf_mat == 2 else "#91c853"
                shade = 0.84 + rng.random() * 0.23
                # Broad blade and a narrow brighter crease. Both are bent at midspan.
                add_face(
                    [(bx, by, bz), (mx + edge_x, my + edge_y, mz), (tx, ty, tz)],
                    leaf_mat,
                    colour(green, shade),
                )
                add_face(
                    [(bx, by, bz), (tx, ty, tz), (mx - edge_x, my - edge_y, mz)],
                    leaf_mat,
                    colour(green, shade * 0.92),
                )
                crease_w = blade_w * 0.16
                add_face(
                    [
                        (bx + ux * 0.006, by + uy * 0.006, bz + 0.004),
                        (mx + ux * crease_w, my + uy * crease_w, mz + 0.004),
                        (tx, ty, tz + 0.004),
                    ],
                    3,
                    colour("#a8d75f", 0.90 + rng.random() * 0.14),
                )

    # Keep the crown below eye level when the kitten lands beside the pot.
    verts = [tuple((u - v) * scale for u, v, scale in zip(point, loc, (0.77, 0.77, 0.66))) for point in verts]
    obj = kit.obj(f"BalconyFern_{seed}", verts, (faces, face_mats), materials)
    obj.location = loc
    mesh = obj.data
    layer = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for polygon, col in zip(mesh.polygons, face_cols):
        for loop in range(polygon.loop_start, polygon.loop_start + polygon.loop_total):
            layer.data[loop].color = col
    mesh.color_attributes.active_color = layer
    mesh["painted"] = True
    return obj
