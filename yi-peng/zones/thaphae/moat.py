"""Ground, roads, moat banks and fountain for the Tha Phae zone.

The exported geometry is deliberately built in a few shared or batched meshes.
The ground is split at every moat-polygon vertex, so its two holes follow the
surveyed water edges rather than a rectangular approximation.
"""

import itertools
import math
import random

import bpy
import kit

CUT_EPSILON = 1.0e-4


def _clip_polygon(poly, box):
    """Clip a 2D polygon to an axis-aligned rectangle."""
    x0, y0, x1, y1 = box

    def clip(points, inside, intersect):
        if not points:
            return []
        out = []
        previous = points[-1]
        previous_inside = inside(previous)
        for current in points:
            current_inside = inside(current)
            if current_inside != previous_inside:
                out.append(intersect(previous, current))
            if current_inside:
                out.append(current)
            previous, previous_inside = current, current_inside
        return out

    def cross_x(a, b, x):
        t = (x - a[0]) / (b[0] - a[0])
        return (x, a[1] + t * (b[1] - a[1]))

    def cross_y(a, b, y):
        t = (y - a[1]) / (b[1] - a[1])
        return (a[0] + t * (b[0] - a[0]), y)

    points = [tuple(p) for p in poly]
    points = clip(points, lambda p: p[0] >= x0, lambda a, b: cross_x(a, b, x0))
    points = clip(points, lambda p: p[0] <= x1, lambda a, b: cross_x(a, b, x1))
    points = clip(points, lambda p: p[1] >= y0, lambda a, b: cross_y(a, b, y0))
    return clip(points, lambda p: p[1] <= y1, lambda a, b: cross_y(a, b, y1))


def _horizontal_interval(poly, y):
    xs = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        if (a[1] <= y < b[1]) or (b[1] <= y < a[1]):
            t = (y - a[1]) / (b[1] - a[1])
            xs.append(a[0] + t * (b[0] - a[0]))
    xs.sort()
    return (xs[0], xs[-1]) if len(xs) >= 2 else None


def _append_quad(verts, faces, a, b, c, d):
    start = len(verts)
    verts.extend((a, b, c, d))
    faces.append((start, start + 1, start + 2, start + 3))


def _signed_area(poly):
    return 0.5 * sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))


def _offset_polygon(poly, distance, box):
    """Return an outward mitered offset of a clipped water polygon."""
    x0, y0, x1, y1 = box
    winding = 1 if _signed_area(poly) > 0 else -1
    normals = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = max(math.hypot(dx, dy), CUT_EPSILON)
        normals.append((winding * dy / length, winding * -dx / length))

    outer = []
    for index, point in enumerate(poly):
        previous = normals[index - 1]
        current = normals[index]
        mx, my = previous[0] + current[0], previous[1] + current[1]
        miter_length = math.hypot(mx, my)
        if miter_length < CUT_EPSILON:
            mx, my, scale = current[0], current[1], distance
        else:
            mx, my = mx / miter_length, my / miter_length
            denominator = max(0.35, mx * current[0] + my * current[1])
            scale = min(distance / denominator, distance * 1.8)
        outer.append((max(x0, min(x1, point[0] + mx * scale)), max(y0, min(y1, point[1] + my * scale))))
    return outer


def _banded_ground(polygons, box):
    """Fill the rectangle outside the non-overlapping moat-bank rings."""
    x0, y0, x1, y1 = box
    breaks = {y0, y1}
    for polygon in polygons:
        breaks.update(max(y0, min(y1, point[1])) for point in polygon)
    breaks = sorted(breaks)
    verts, faces = [], []
    for band_y0, band_y1 in itertools.pairwise(breaks):
        if band_y1 - band_y0 < CUT_EPSILON:
            continue
        middle = (band_y0 + band_y1) * 0.5
        active = next((p for p in polygons if _horizontal_interval(p, middle)), None)
        if active is None:
            _append_quad(verts, faces, (x0, band_y0, 0), (x1, band_y0, 0), (x1, band_y1, 0), (x0, band_y1, 0))
            continue
        inset = min(CUT_EPSILON, (band_y1 - band_y0) * 0.1)
        low = _horizontal_interval(active, band_y0 + inset)
        high = _horizontal_interval(active, band_y1 - inset)
        if not low or not high:
            continue
        left0, right0 = low
        left1, right1 = high
        _append_quad(verts, faces, (x0, band_y0, 0), (left0, band_y0, 0), (left1, band_y1, 0), (x0, band_y1, 0))
        _append_quad(
            verts, faces, (right0, band_y0, 0), (x1, band_y0, 0), (x1, band_y1, 0), (right1, band_y1, 0)
        )
    return verts, faces


def _edge_on_cut(a, b, box):
    x0, y0, x1, y1 = box
    return any(
        abs(a[axis] - bound) < 0.002 and abs(b[axis] - bound) < 0.002
        for axis, bound in ((0, x0), (0, x1), (1, y0), (1, y1))
    )


def _ground_and_water(site, ground_mat, water_mat):
    waters = []
    for polygon in site["water"]:
        clipped = _clip_polygon(polygon, site["cut"])
        if len(clipped) >= 3:
            if _signed_area(clipped) < 0:
                clipped.reverse()
            waters.append(clipped)

    outer_rings = [_offset_polygon(polygon, 2.1, site["cut"]) for polygon in waters]
    ground_verts, ground_faces = _banded_ground(outer_rings, site["cut"])
    water_verts, water_faces = [], []
    bank_verts, bank_faces = [], []
    bank_edges = []
    for water, outer in zip(waters, outer_rings):
        start = len(water_verts)
        water_verts.extend((x, y, site["water_level"]) for x, y in water)
        water_faces.append(tuple(start + i for i in range(len(water))))
        for index, (a, b) in enumerate(zip(water, water[1:] + water[:1])):
            if _edge_on_cut(a, b, site["cut"]):
                continue
            oa, ob = outer[index], outer[(index + 1) % len(outer)]
            _append_quad(
                bank_verts,
                bank_faces,
                (oa[0], oa[1], 0),
                (ob[0], ob[1], 0),
                (b[0], b[1], site["water_level"]),
                (a[0], a[1], site["water_level"]),
            )
            dx, dy = b[0] - a[0], b[1] - a[1]
            length = max(math.hypot(dx, dy), CUT_EPSILON)
            bank_edges.append((oa, ob, (dy / length, -dx / length)))

    kit.obj("DryGround", ground_verts, ground_faces, ground_mat)
    kit.collide_mesh(ground_verts, ground_faces, "GROUND")
    kit.obj("MoatWater", water_verts, water_faces, water_mat)
    kit.collide_mesh(bank_verts, bank_faces, "GROUND")
    return bank_verts, bank_faces, bank_edges, waters


def _clip_segment(a, b, box):
    """Liang-Barsky clipping for one road centreline segment."""
    x0, y0, x1, y1 = box
    dx, dy = b[0] - a[0], b[1] - a[1]
    enter, leave = 0.0, 1.0
    for p, q in ((-dx, a[0] - x0), (dx, x1 - a[0]), (-dy, a[1] - y0), (dy, y1 - a[1])):
        if abs(p) < CUT_EPSILON:
            if q < 0:
                return None
            continue
        r = q / p
        if p < 0:
            enter = max(enter, r)
        else:
            leave = min(leave, r)
        if enter > leave:
            return None
    return ((a[0] + enter * dx, a[1] + enter * dy), (a[0] + leave * dx, a[1] + leave * dy))


def _road_quad(verts, faces, a, b, width, z=0.035):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dy)
    if length < 0.05:
        return
    nx, ny = -dy / length * width * 0.5, dx / length * width * 0.5
    _append_quad(
        verts,
        faces,
        (a[0] + nx, a[1] + ny, z),
        (a[0] - nx, a[1] - ny, z),
        (b[0] - nx, b[1] - ny, z),
        (b[0] + nx, b[1] + ny, z),
    )


def _roads(site, road_mat):
    verts, faces = [], []
    box = site["cut"]
    for road in site["roads"]:
        for a, b in itertools.pairwise(road["line"]):
            segment = _clip_segment(a, b, box)
            if segment:
                _road_quad(verts, faces, *segment, road["width"])

    x0, y0, x1, y1 = box
    verts = [(max(x0, min(x1, x)), max(y0, min(y1, y)), z) for x, y, z in verts]
    kit.obj("Roads", verts, faces, road_mat)


def _bank_details(bank_edges, bank_mat, wall_mat, reed_mat):
    if bank_edges:
        kit.obj("SlopingBrickBanks", *bank_mat[1], bank_mat[0])

    wall = kit.box("MoatLowWall", (1, 0.46, 0.55), (0, 0, 0), wall_mat, bevel=0.07)
    reed = kit.obj(
        "Reed",
        [(-0.025, 0, 0), (0.025, 0, 0), (0.018, 0, 0.82), (0, -0.025, 0), (0, 0.025, 0), (0, 0.018, 0.82)],
        [(0, 1, 2), (3, 4, 5)],
        reed_mat,
    )
    rng = random.Random(20261227)
    for a, b, outward in bank_edges:
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        if length < 0.5:
            continue
        angle = math.atan2(dy, dx)
        midpoint = ((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, 0.3)
        # Leave a generous break around the northern fountain overlook.
        overlook_gap = 90 < midpoint[1] < 116 and midpoint[0] < 0
        if not overlook_gap:
            kit.copy(wall, midpoint, angle, (length, 1, 1))
            kit.collide("WALL", (length, 0.46, 0.55), midpoint, rot=(0, 0, angle))
        else:
            for y0, y1 in ((min(a[1], b[1]), 101.8), (106.2, max(a[1], b[1]))):
                span = (y1 - y0) * length / abs(dy)
                cy = (y0 + y1) / 2
                pos = (a[0] + dx * (cy - a[1]) / dy, cy, 0.273)
                kit.copy(wall, pos, angle, (span, 1, 1))
                kit.collide("WALL", (span, 0.46, 0.55), pos, (0, 0, angle))
        count = max(1, int(length / 0.41))
        for i in range(count):
            t = (i + 0.25 + rng.random() * 0.5) / count
            x = a[0] + dx * t - outward[0] * 1.75
            y = a[1] + dy * t - outward[1] * 1.75 + rng.uniform(-0.22, 0.22)
            kit.copy(reed, (x, y, -1.26), rng.random() * math.pi, rng.uniform(0.57, 1.42))
    # The linked copies retain their meshes after the two origin masters go.
    bpy.data.objects.remove(wall)
    bpy.data.objects.remove(reed)


def _tube_curve(name, points, radius, material, collection="Beauty", radii=None):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 12
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for index, (point, co) in enumerate(zip(spline.bezier_points, points)):
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
        if radii:
            point.radius = radii[index]
    curve.materials.append(material)
    obj = bpy.data.objects.new(name, curve)
    kit.coll(collection).objects.link(obj)
    return obj


def _beauty_spray_material(name, colour, emission, opacity):
    """Partly transparent water material for curves without vertex colours."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    transparent = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    pale = (*kit.lin(colour), 1)
    shader.inputs["Base Color"].default_value = pale
    shader.inputs["Roughness"].default_value = 0.08
    shader.inputs["Metallic"].default_value = 0.0
    shader.inputs["IOR"].default_value = 1.333
    shader.inputs["Emission Color"].default_value = pale
    shader.inputs["Emission Strength"].default_value = emission
    mix.inputs[0].default_value = opacity
    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(shader.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], output.inputs[0])
    return material


def _annuli(name, rings, material, segments=18):
    """Batch horizontal foam and impact ripples into one Beauty mesh."""
    verts, faces = [], []
    for x, y, z, radius, width in rings:
        start = len(verts)
        for i in range(segments):
            angle = math.tau * i / segments
            ca, sa = math.cos(angle), math.sin(angle)
            verts.append((x + ca * (radius - width), y + sa * (radius - width), z))
            verts.append((x + ca * (radius + width), y + sa * (radius + width), z))
        for i in range(segments):
            a = start + 2 * i
            b = start + 2 * ((i + 1) % segments)
            faces.append((a, b, b + 1, a + 1))
    return kit.obj(name, verts, faces, material, collection="Beauty")


def _fountain(wall_mat, metal_mat, basin_water_mat, spray_mats):
    x, y = 1.9, 105.0
    kit.lathe(
        "FountainPlinth",
        [
            (2.65, -1.52),
            (3.0, -1.38),
            (3.0, -1.05),
            (2.7, -0.92),
            (2.45, -0.82),
            (2.45, -0.595),
            (2.36, -0.595),
            (2.36, -0.72),
        ],
        wall_mat,
        (x, y, 0),
        seg=32,
    )
    kit.lathe(
        "FountainBowl",
        [(1.8, -0.82), (1.95, -0.68), (1.8, -0.56), (0.75, -0.50), (0.62, -0.28), (0.42, 0.05), (0.28, 0.18)],
        metal_mat,
        (x, y, 0),
        seg=28,
    )
    kit.lathe(
        "FountainCrown",
        [(0.22, 0.05), (0.35, 0.34), (0.25, 0.63), (0.12, 1.05)],
        metal_mat,
        (x, y, 0),
        seg=20,
    )
    basin_verts = [(x, y, -0.635)]
    basin_verts.extend(
        (x + math.cos(i * math.tau / 36) * 2.38, y + math.sin(i * math.tau / 36) * 2.38, -0.635)
        for i in range(36)
    )
    basin_faces = [(0, i + 1, (i + 1) % 36 + 1) for i in range(36)]
    kit.obj("FountainBasinWater", basin_verts, basin_faces, basin_water_mat)

    # Tapered, irregular strands retain a strong night silhouette without
    # reading as identical glowing cables from the nearby lantern viewpoint.
    rng = random.Random(861)
    impact_rings = []
    impact_points = []
    for i in range(14):
        angle = i * math.tau / 14 + rng.uniform(-0.025, 0.025)
        ca, sa = math.cos(angle), math.sin(angle)
        reach = rng.uniform(1.92, 2.22)
        apex = rng.uniform(1.38, 1.74)
        end_x, end_y = x + reach * ca, y + reach * sa
        trail_x, trail_y = x + (reach - 0.30) * ca, y + (reach - 0.30) * sa
        _tube_curve(
            "FountainJet",
            [
                (x + 0.18 * ca, y + 0.18 * sa, 0.76),
                (x + 0.70 * ca, y + 0.70 * sa, apex),
                (x + 1.24 * ca, y + 1.24 * sa, apex - 0.08),
                (x + reach * 0.783 * ca, y + reach * 0.783 * sa, 0.48),
                (trail_x, trail_y, -0.03),
            ],
            rng.uniform(0.014, 0.021),
            spray_mats[i % 3],
            radii=(1.0, 0.88, 0.68, 0.32, 0.045),
        )
        impact_points.append((trail_x, trail_y, end_x, end_y, angle))
        impact_rings.extend(((end_x, end_y, -0.615, 0.16, 0.012), (end_x, end_y, -0.618, 0.31, 0.009)))
    _tube_curve(
        "FountainJet",
        [(x, y, 1.02), (x - 0.025, y, 2.55), (x + 0.035, y, 3.48), (x + 0.08, y, 3.76)],
        0.031,
        spray_mats[0],
        radii=(1.0, 0.78, 0.32, 0.04),
    )

    # Fine crown strands catch the distant night lighting around the tall jet.
    for i in range(6):
        angle = i * math.tau / 6 + 0.18
        ca, sa = math.cos(angle), math.sin(angle)
        _tube_curve(
            "FountainCrownJet",
            [(x, y, 3.46), (x + 0.28 * ca, y + 0.28 * sa, 3.70), (x + 0.52 * ca, y + 0.52 * sa, 3.34)],
            0.009,
            spray_mats[(i + 1) % 3],
            radii=(0.8, 0.5, 0.03),
        )

    drop = kit.lathe(
        "FountainSprayDrop",
        [(0.0, 0), (0.035, 0.05), (0.0, 0.11)],
        spray_mats[0],
        (x, y, 0),
        seg=6,
    )
    # lathe has no collection argument; move its source into Beauty, then copy.
    kit.coll("Scene").objects.unlink(drop)
    kit.coll("Beauty").objects.link(drop)
    # The final quarter of each arc breaks into drops before the bowl impact.
    for trail_x, trail_y, end_x, end_y, angle in impact_points:
        for index, t in enumerate((0.18, 0.43, 0.70, 0.94)):
            kit.copy(
                drop,
                (trail_x + (end_x - trail_x) * t, trail_y + (end_y - trail_y) * t, -0.03 + (-0.50 * t)),
                angle,
                (0.48 + index * 0.06, 0.48 + index * 0.06, 1.15 + index * 0.12),
                "Beauty",
            )
        # Broken groups of tiny foam beads sit just above each ripple centre.
        for bead in range(6):
            bead_angle = angle + (bead - 2.5) * 0.42 + rng.uniform(-0.12, 0.12)
            bead_radius = rng.uniform(0.035, 0.19)
            kit.copy(
                drop,
                (
                    end_x + math.cos(bead_angle) * bead_radius,
                    end_y + math.sin(bead_angle) * bead_radius,
                    rng.uniform(-0.585, -0.515),
                ),
                bead_angle,
                (rng.uniform(0.18, 0.34), rng.uniform(0.18, 0.34), rng.uniform(0.22, 0.46)),
                "Beauty",
            )
    for _ in range(24):
        angle = rng.random() * math.tau
        radius = rng.uniform(0.35, 1.65)
        kit.copy(
            drop,
            (x + math.cos(angle) * radius, y + math.sin(angle) * radius, rng.uniform(0.45, 2.35)),
            angle,
            (rng.uniform(0.4, 0.8), rng.uniform(0.4, 0.8), rng.uniform(0.75, 1.35)),
            "Beauty",
        )
    for i in range(7):
        angle = i * 2.4
        radius = 0.12 + i * 0.035
        kit.copy(
            drop,
            (x + math.cos(angle) * radius, y + math.sin(angle) * radius, 3.55 + (i % 3) * 0.12),
            angle,
            (0.5, 0.5, 1.25),
            "Beauty",
        )
    drop.hide_render = True
    drop.hide_viewport = True
    _annuli("FountainImpactRipples", impact_rings, spray_mats[1], segments=14)
    _annuli(
        "FountainFoamRing",
        [
            (x, y, -0.61, 2.25, 0.045),
            (x + 0.03, y - 0.02, -0.613, 2.30, 0.018),
            (x - 0.02, y + 0.04, -0.616, 1.92, 0.012),
        ],
        spray_mats[2],
        segments=36,
    )
    kit.mark("FX_FOUNTAIN", (x, y, -1.25), kind="fountain")


def build(site):
    """Build the zone base and return the reachable LANTERN_3 position."""
    ground_mat = kit.mat("M_moat_ground", "soil", rough=0.92)
    road_mat = kit.mat("M_moat_roads", "paving", rough=0.84)
    water_mat = kit.mat("WATER_moat", "water")
    bank_material = kit.mat("M_moat_bank", "brick_dark", rough=0.91)
    wall_mat = kit.mat("M_moat_wall", "brick_old", rough=0.88)
    reed_mat = kit.mat("LEAF_moat_reeds", "leaf_dark", rough=0.9)
    metal_mat = kit.mat("M_fountain_bronze", "#506662", rough=0.32, metal=0.78)
    basin_water_mat = kit.mat("WATER_fountain_basin", "#4aa7ad")
    spray_mats = (
        _beauty_spray_material("BeautySprayPale", "#d7f7f2", 0.55, 0.62),
        _beauty_spray_material("BeautySprayBlue", "#8fd5dd", 0.36, 0.48),
        _beauty_spray_material("BeautySprayWarm", "#fff0cf", 0.72, 0.43),
    )

    bank_verts, bank_faces, bank_edges, _ = _ground_and_water(site, ground_mat, water_mat)
    _roads(site, road_mat)
    _bank_details(bank_edges, (bank_material, (bank_verts, bank_faces)), wall_mat, reed_mat)
    _fountain(wall_mat, metal_mat, basin_water_mat, spray_mats)

    # A small worn overlook interrupts the west parapet beside the fountain.
    lantern = (-10.05, 104.0, 0.18)
    kit.box("FountainOverlook", (4.6, 4.2, 0.18), (lantern[0], lantern[1], 0.09), wall_mat, bevel=0.06)
    kit.collide("FLOOR", (4.6, 4.2, 0.18), (lantern[0], lantern[1], 0.09))
    return lantern
