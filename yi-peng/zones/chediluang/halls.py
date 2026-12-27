"""Hand-built temple halls for the Chedi Luang zone.

The footprints follow site.json.  The architecture is deliberately made from a
small set of shared, low-poly meshes so the large chedi can keep most of the
zone's triangle and draw-call budget.
"""

import math

import bpy
import kit
from mathutils import Vector


def _mats():
    return {
        "plaster": kit.mat("M_hall_plaster", "#dfc79f", rough=0.78),
        "plaster_dark": kit.mat("M_hall_plaster_worn", "#9f795b", rough=0.9),
        "teak": kit.mat("M_hall_teak", "teak_dark", rough=0.77),
        "teak_red": kit.mat("M_hall_red_teak", "teak_red", rough=0.68),
        "roof": kit.mat("M_hall_roof", "roof_old", rough=0.86),
        "roof_red": kit.mat("M_hall_roof_red", "roof", rough=0.78),
        "gold": kit.mat("GOLD_hall_ornament", "gold", rough=0.27),
        "glass": kit.mat("GOLD_hall_glass", "#5d978d", rough=0.18),
        "mosaic": kit.mat("GOLD_hall_mosaic", "#c9d2c4", rough=0.22),
        "ivory": kit.mat("M_hall_ivory", "#ece1c8", rough=0.64),
        "red": kit.mat("M_hall_naga_mouth", "#76251e", rough=0.7),
        "stone": kit.mat("M_hall_stone", "stone", rough=0.9),
        "dark": kit.mat("M_hall_door_shadow", "#17130f", rough=0.96),
    }


def _scene_meshes():
    return {o.as_pointer() for o in kit.coll("Scene").all_objects if o.type == "MESH"}


def _join_new(before, name):
    """Join one hall, then collapse duplicate material slots to true draw calls."""
    objects = [o for o in kit.coll("Scene").all_objects if o.type == "MESH" and o.as_pointer() not in before]
    if not objects:
        return None
    joined = kit.join(objects, name)
    old = list(joined.data.materials)
    unique = []
    remap = []
    for material in old:
        if material not in unique:
            unique.append(material)
        remap.append(unique.index(material))
    wanted = [remap[polygon.material_index] for polygon in joined.data.polygons]
    joined.data.materials.clear()
    for material in unique:
        joined.data.materials.append(material)
    for polygon, index in zip(joined.data.polygons, wanted):
        polygon.material_index = index
    return joined


def _shrine_light(prefix, loc, color=(1.0, 0.48, 0.16), energy=75):
    light = bpy.data.lights.new(prefix + "_shrine_light", "POINT")
    light.color = color
    light.energy = energy
    light.shadow_soft_size = 1.8
    obj = bpy.data.objects.new(light.name, light)
    obj.location = loc
    kit.coll("Beauty").objects.link(obj)
    return obj


def _gable(name, x, cy, half_width, eave_z, ridge_z, depth, material):
    """A triangular pediment perpendicular to the hall's east-west axis."""
    verts = []
    for xx in (x - depth / 2, x + depth / 2):
        verts += [(xx, cy - half_width, eave_z), (xx, cy + half_width, eave_z), (xx, cy, ridge_z)]
    faces = [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    return kit.obj(name, verts, faces, material)


def _roof_pair(name, cx, cy, length, width, eave_z, ridge_z, material, tiers=3, end_sweep=0.45):
    """Layered Lanna roof, with successively shorter raised roof stages."""
    made = []
    for tier in range(tiers):
        inset_x = tier * length * 0.105
        span = length - 2 * inset_x
        half = width * (0.54 - tier * 0.07)
        rise = (ridge_z - eave_z) * (1 - tier * 0.12)
        base = eave_z + tier * 1.25
        slope_len = math.hypot(half, rise)
        angle = math.atan2(rise, half)
        for side in (-1, 1):
            y = cy + side * half * 0.5
            z = base + rise * 0.5
            q = kit.box(f"{name}_roof", (span + 2.4, slope_len, 0.18), (cx, y, z), material, bevel=0.06)
            # Positive-Y eaves must fall away from the ridge, and vice versa.
            q.rotation_euler.x = -side * angle
            made.append(q)
        # The lifted gold ridge and long finials give the characteristic silhouette.
        ridge = kit.box(
            f"{name}_ridge", (span + 2.7, 0.15, 0.17), (cx, cy, base + rise + 0.08), _mats()["gold"], bevel=0.05
        )
        made.append(ridge)
        for side in (-1, 1):
            for end in (-1, 1):
                x = cx + end * (span / 2 + 1.1)
                y = cy + side * (half + 0.08)
                fin = _tube(
                    f"{name}_naga_finial",
                    [
                        (x - end * 0.9, y, base + 0.1),
                        (x, y, base + 0.2),
                        (x + end * 0.55, y, base + 1.0 + end_sweep),
                    ],
                    0.07,
                    _mats()["gold"],
                    5,
                )
                made.append(fin)
        _roof_tiles(name, cx, cy, span, half, rise, base, tier, material)
        # Strong hooked chofah at each ridge end, rising above the roof silhouette.
        for end in (-1, 1):
            x = cx + end * (span / 2 + 1.25)
            _tube(
                f"{name}_chofah",
                [
                    (x - end * 0.8, cy, base + rise + 0.1),
                    (x, cy, base + rise + 0.55),
                    (x + end * 0.22, cy, base + rise + 1.45),
                    (x - end * 0.18, cy, base + rise + 2.1),
                ],
                0.11,
                _mats()["gold"],
                7,
            )
    return made


def _roof_tiles(name, cx, cy, span, half, rise, base, tier, material):
    """Thousands of overlapping crowned tiles, emitted as one efficient mesh."""
    verts, faces = [], []
    cols = max(5, int(span / 1.15))
    rows = max(3, min(8, int(half / 0.95)))
    dx = span / cols
    for side in (-1, 1):
        for row in range(rows):
            a0 = row / rows
            a1 = min(1.035, (row + 1.12) / rows)
            for col in range(cols):
                x0 = cx - span / 2 + col * dx + 0.035
                x1 = cx - span / 2 + (col + 1) * dx - 0.035
                xm = (x0 + x1) / 2
                y0 = cy + side * half * a0
                y1 = cy + side * half * a1
                z0 = base + rise * (1 - a0) + 0.11
                z1 = base + rise * (1 - a1) + 0.11
                top = [
                    (x0, y0, z0),
                    (xm, y0, z0 + 0.075),
                    (x1, y0, z0),
                    (x0, y1, z1),
                    (xm, y1, z1 + 0.075),
                    (x1, y1, z1),
                ]
                bottom = [(x, y, z - 0.055) for x, y, z in top]
                k = len(verts)
                verts += top + bottom
                faces += [
                    (k, k + 3, k + 4, k + 1),
                    (k + 1, k + 4, k + 5, k + 2),
                    (k + 6, k + 7, k + 10, k + 9),
                    (k + 7, k + 8, k + 11, k + 10),
                    (k, k + 1, k + 7, k + 6),
                    (k + 1, k + 2, k + 8, k + 7),
                    (k + 3, k + 9, k + 10, k + 4),
                    (k + 4, k + 10, k + 11, k + 5),
                    (k, k + 6, k + 9, k + 3),
                    (k + 2, k + 5, k + 11, k + 8),
                ]
    kit.obj(f"{name}_tiles_{tier}", verts, faces, material)


def _tube(name, points, radius, material, sides=6):
    """Low-poly tube following a short polyline."""
    verts = []
    for i, p in enumerate(points):
        p = Vector(p)
        tangent = Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])
        tangent.normalize()
        up = Vector((0, 0, 1))
        if abs(tangent.dot(up)) > 0.9:
            up = Vector((0, 1, 0))
        u = tangent.cross(up).normalized()
        v = tangent.cross(u).normalized()
        for j in range(sides):
            a = 2 * math.pi * j / sides
            verts.append(tuple(p + radius * (math.cos(a) * u + math.sin(a) * v)))
    faces = []
    for i in range(len(points) - 1):
        for j in range(sides):
            faces.append(
                (
                    i * sides + j,
                    i * sides + (j + 1) % sides,
                    (i + 1) * sides + (j + 1) % sides,
                    (i + 1) * sides + j,
                )
            )
    faces += [tuple(reversed(range(sides))), tuple((len(points) - 1) * sides + j for j in range(sides))]
    return kit.obj(name, verts, faces, material, smooth=True)


def _stairs(name, east_x, cy, width, top_z, material, naga_material):
    steps = []
    count = 5
    run = 3.5
    # The landing begins just east of the facade and descends farther east.
    for i in range(count):
        h = top_z * (count - i) / count
        q = kit.box(
            f"{name}_step",
            (run / count + 0.08, width, h),
            (east_x + (i + 0.5) * run / count, cy, h / 2),
            material,
            bevel=0.035,
        )
        steps.append(q)
    for side in (-1, 1):
        y = cy + side * (width / 2 + 0.35)
        _tube(
            f"{name}_stair_naga",
            [
                (east_x - 0.12, y, top_z + 0.82),
                (east_x + 0.3, y, top_z + 0.4),
                (east_x + run * 0.62, y, 0.55),
                (east_x + run + 0.15, y, 0.18),
            ],
            0.13,
            naga_material,
            7,
        )
    angle = math.atan2(top_z, run)
    kit.collide(
        "RAMP",
        (math.hypot(run, top_z), width - 0.2, 0.15),
        (east_x + run / 2, cy, top_z / 2 + 0.04),
        (0, angle, 0),
    )
    return steps


def _peacock(x, cy, z, gold, glass):
    """Stylised royal peacock and fan, readable at postcard distance."""
    # Fan rays sit on the east gable plane.
    for i in range(-6, 7):
        a = math.radians(90 + i * 10)
        y = cy + 1.85 * math.cos(a)
        zz = z + 1.85 * math.sin(a)
        _tube("PhanTao_peacock_tail", [(x, cy, z), (x + 0.03, y, zz)], 0.075, gold, 5)
        eye = kit.lathe(
            "PhanTao_peacock_glass", [(0, 0), (0.16, 0.03), (0, 0.06)], glass, (x + 0.08, y, zz), seg=8
        )
        eye.rotation_euler.y = math.pi / 2
    kit.lathe(
        "PhanTao_peacock_body",
        [(0, 0), (0.24, 0.15), (0.18, 0.85), (0.09, 1.18), (0, 1.25)],
        gold,
        (x + 0.1, cy, z - 0.15),
        seg=10,
    )
    # Curved neck and tiny crown above the spread fan.
    _tube(
        "HoKham_neck",
        [
            (x + 0.31, cy, z + 0.18),
            (x + 0.37, cy - 0.09, z + 0.59),
            (x + 0.4, cy + 0.14, z + 0.95),
            (x + 0.4, cy + 0.1, z + 1.21),
        ],
        0.109,
        gold,
        8,
    )
    kit.lathe(
        "HoKham_head",
        [(0.04, 0), (0.158, 0.075), (0.15, 0.2), (0.04, 0.29)],
        gold,
        (x + 0.4, cy + 0.1, z + 1.13),
        seg=10,
    )
    _tube("HoKham_beak", [(x + 0.42, cy + 0.22, z + 1.27), (x + 0.43, cy + 0.4, z + 1.23)], 0.043, gold, 5)
    for j in (-1, 0, 1):
        _tube(
            "HoKham_crown",
            [(x + 0.4, cy + 0.1, z + 1.38), (x + 0.4, cy + 0.1 + j * 0.13, z + 1.59)],
            0.027,
            gold,
            5,
        )
    for sign in (-1, 1):
        _tube(
            "HoKham_foot", [(x + 0.1, cy + sign * 0.08, z), (x + 0.17, cy + sign * 0.23, z - 0.35)], 0.042, gold
        )


def _bay_details(prefix, west, east, cy, width, base_h, wall_h, bays, teak, gold, glass, dark):
    """Deep windows, cross-lattice screens, and rhythmic eave brackets."""
    for i in range(1, bays):
        xx = west + i * (east - west) / bays
        for side in (-1, 1):
            yy = cy + side * (width / 2 + 0.2)
            wz = base_h + wall_h * 0.5
            kit.box(prefix + "_window_recess", (2.05, 0.08, 1.8), (xx, yy, wz), dark, bevel=0.03)
            for dx in (-1.05, 1.05):
                kit.box(
                    prefix + "_window_gold",
                    (0.10, 0.10, 2.05),
                    (xx + dx, yy + side * 0.03, wz),
                    gold,
                    bevel=0.02,
                )
            for dz in (-0.93, 0.93):
                kit.box(
                    prefix + "_window_gold",
                    (2.2, 0.10, 0.10),
                    (xx, yy + side * 0.03, wz + dz),
                    gold,
                    bevel=0.02,
                )
            # Fine timber screen and a single green-glass jewel at its heart.
            for dx in (-0.48, 0, 0.48):
                kit.box(prefix + "_window_lattice", (0.055, 0.12, 1.7), (xx + dx, yy + side * 0.055, wz), teak)
            for dz in (-0.42, 0, 0.42):
                kit.box(prefix + "_window_lattice", (1.95, 0.12, 0.055), (xx, yy + side * 0.055, wz + dz), teak)
            gem = kit.lathe(
                prefix + "_window_glass",
                [(0, 0), (0.13, 0.03), (0.09, 0.09), (0, 0.12)],
                glass,
                (xx, yy + side * 0.14, wz),
                seg=8,
            )
            gem.rotation_euler.x = side * math.pi / 2
            # Paired S-like corbels visibly carry the projecting eave.
            for dx in (-0.55, 0.55):
                _tube(
                    prefix + "_eave_bracket",
                    [
                        (xx + dx, cy + side * (width / 2 - 0.05), base_h + wall_h - 0.65),
                        (xx + dx, cy + side * (width / 2 + 0.48), base_h + wall_h - 0.15),
                        (xx + dx, cy + side * (width / 2 + 1.0), base_h + wall_h - 0.1),
                    ],
                    0.075,
                    gold,
                    5,
                )


def _gable_carving(prefix, x, cy, width, eave_z, ridge_z, teak, gold, glass):
    """Curled Lanna vegetal carving and central timber lattice on the front gable."""
    height = ridge_z - eave_z
    # Vertical/horizontal timber lattice recedes behind the gold scrolls.
    for frac in (-0.45, -0.22, 0, 0.22, 0.45):
        half_y = width * 0.38 * (1 - abs(frac) * 1.45)
        z = eave_z + height * (0.26 + abs(frac) * 0.42)
        kit.box(prefix + "_gable_lattice", (0.09, half_y * 2, 0.085), (x + 0.03, cy, z), teak, bevel=0.015)
    for frac in (-0.55, -0.27, 0, 0.27, 0.55):
        y = cy + width * 0.34 * frac
        top = ridge_z - abs(frac) * height * 0.48
        kit.box(
            prefix + "_gable_lattice",
            (0.09, 0.075, top - eave_z - 0.25),
            (x + 0.035, y, (top + eave_z + 0.25) / 2),
            teak,
            bevel=0.012,
        )
    # Mirrored curls fill the pediment without relying on a flat decal.
    for side in (-1, 1):
        for band in range(3):
            scale = 1 - band * 0.18
            pts = []
            for j in range(13):
                t = j / 12 * math.pi * 1.35
                y = cy + side * (0.3 + width * (0.08 + band * 0.06) + scale * t / math.pi * width * 0.13)
                z = (
                    eave_z
                    + 0.52
                    + band * 0.6
                    + math.sin(t) * height * (0.12 + 0.02 * band)
                    + t / math.pi * 0.28
                )
                pts.append((x + 0.16, y, z))
            _tube(prefix + "_gable_scroll", pts, 0.065, gold, 6)
            gem_y = pts[-2][1]
            gem_z = pts[-2][2]
            gem = kit.lathe(
                prefix + "_gable_glass",
                [(0, 0), (0.12, 0.025), (0.08, 0.08), (0, 0.1)],
                glass,
                (x + 0.24, gem_y, gem_z),
                seg=8,
            )
            gem.rotation_euler.y = math.pi / 2


def _dense_foliage(prefix, x, cy, y_radius, z0, z1, gold, glass, count=10):
    """Broad mirrored leaf scrolls that read as a plated carved surface."""
    for i in range(count):
        side = -1 if i % 2 else 1
        level = i // 2
        width = y_radius * (0.88 - level * 0.11)
        base = z0 + (z1 - z0) * (0.13 + level * 0.14)
        pts = []
        for j in range(11):
            t = j / 10 * math.pi * 1.7
            y = cy + side * (0.15 + width * (j / 10) * 0.78 + math.sin(t) * width * 0.14)
            z = base + math.sin(t) * 0.36 + math.sin(t * 0.5) * 0.5
            pts.append((x, y, z))
        _tube(prefix + "_broad_gold_leaf", pts, 0.105, gold, 7)
        tip = pts[-1]
        jewel = kit.lathe(
            prefix + "_leaf_jewel",
            [(0, 0), (0.16, 0.03), (0.11, 0.09), (0, 0.12)],
            glass,
            (x + 0.08, tip[1], tip[2]),
            seg=8,
        )
        jewel.rotation_euler.y = math.pi / 2


def _beauty_rosettes(prefix, x, points, gold):
    """Render-only embossed flower field for close postcards."""
    verts, faces = [], []
    petals = 8
    for y, z, scale in points:
        center = len(verts)
        verts.append((x + 0.07, y, z))
        for i in range(petals):
            a = 2 * math.pi * i / petals
            verts += [
                (x, y + math.cos(a) * scale * 0.18, z + math.sin(a) * scale * 0.18),
                (x + 0.045, y + math.cos(a) * scale * 0.42, z + math.sin(a) * scale * 0.42),
                (x, y + math.cos(a + 0.32) * scale * 0.2, z + math.sin(a + 0.32) * scale * 0.2),
            ]
            k = center + 1 + i * 3
            faces += [(center, k, k + 1), (center, k + 1, k + 2)]
    kit.obj(prefix + "_beauty_rosettes", verts, faces, gold, collection="Beauty")


def _naga_head(prefix, loc, side, gold, glass, red):
    """Large crested ground-level head, legible from a 0.6 m camera."""
    x, y, z = loc
    head = kit.lathe(
        prefix + "_naga_head",
        [(0, 0), (0.22, 0.04), (0.36, 0.28), (0.48, 0.62), (0.43, 1.02), (0.25, 1.25), (0.10, 1.42), (0, 1.5)],
        gold,
        (x, y, z),
        seg=12,
    )
    head.rotation_euler.y = math.pi / 2
    # Open red mouth and bright eye sit toward the approaching camera.
    kit.box(prefix + "_naga_mouth", (0.34, 0.55, 0.16), (x + 1.18, y, z + 0.02), red, bevel=0.06)
    for yy in (-0.23, 0.23):
        eye = kit.lathe(
            prefix + "_naga_eye",
            [(0, 0), (0.09, 0.025), (0.06, 0.07), (0, 0.09)],
            glass,
            (x + 1.1, y + yy, z + 0.35),
            seg=8,
        )
        eye.rotation_euler.y = math.pi / 2
    # Five fan points suggest the multi-headed/crested Lanna guardian silhouette.
    for i in range(-2, 3):
        _tube(
            prefix + "_naga_crest",
            [
                (x + 0.65, y + side * 0.08, z + 0.45),
                (x + 0.48, y + side * (0.25 + abs(i) * 0.09), z + 0.72 + (0.18 * (2 - abs(i)))),
                (x + 0.22, y + side * (0.38 + i * 0.11), z + 0.85 + (0.12 * (2 - abs(i)))),
            ],
            0.065,
            gold,
            6,
        )


def _front_signature(
    prefix, east, west, cy, width, base_h, wall_h, door_w, door_h, eave_z, ridge_z, style, mats
):
    """Photo-specific east facade treatment for the two signature halls."""
    upper_h = max(0.5, eave_z - (base_h + door_h))
    panel_mat = mats["mosaic"] if style == "great" else mats["teak"]
    # Close the void above the door and the missing west roof end.
    kit.box(
        prefix + "_overdoor_panel",
        (0.20, door_w + 0.35, upper_h),
        (east + 0.02, cy, base_h + door_h + upper_h / 2),
        panel_mat,
        bevel=0.035,
    )
    _gable(
        prefix + "_rear_gable",
        west - 0.19,
        cy,
        width * 0.47,
        eave_z + 0.05,
        ridge_z - 0.05,
        0.35,
        mats["plaster"] if style == "great" else mats["teak"],
    )
    # A solid mosaic/teak front field gives the ornament visual weight.
    _gable(
        prefix + "_signature_gable",
        east + 0.57,
        cy,
        width * 0.425,
        eave_z + 0.42,
        ridge_z - 0.35,
        0.09,
        panel_mat,
    )
    if style == "great":
        # The real facade is a dense gold filigree field supported by four pale columns.
        for yy in (-width * 0.43, -door_w * 0.58, door_w * 0.58, width * 0.43):
            kit.box(
                prefix + "_front_column",
                (0.62, 0.62, wall_h + 0.55),
                (east + 0.52, cy + yy, base_h + (wall_h + 0.55) / 2),
                mats["ivory"],
                bevel=0.10,
            )
            for zz, rad in ((base_h + 0.18, 0.48), (base_h + wall_h - 0.15, 0.44)):
                kit.lathe(
                    prefix + "_column_cap",
                    [(0, 0), (rad, 0.08), (rad * 0.8, 0.24), (0, 0.32)],
                    mats["gold"],
                    (east + 0.52, cy + yy, zz),
                    seg=12,
                )
        wing = (width - door_w) / 2
        for side in (-1, 1):
            kit.box(
                prefix + "_gold_front_field",
                (0.13, wing - 0.25, wall_h - 1.0),
                (east + 0.16, cy + side * (door_w / 2 + wing / 2), base_h + (wall_h - 1.0) / 2 + 0.2),
                mats["mosaic"],
                bevel=0.04,
            )
            _dense_foliage(
                prefix,
                east + 0.27,
                cy + side * (door_w / 2 + wing * 0.5),
                wing * 0.42,
                base_h + 0.45,
                eave_z - 0.35,
                mats["gold"],
                mats["glass"],
                count=6,
            )
        _dense_foliage(
            prefix,
            east + 0.69,
            cy,
            width * 0.39,
            eave_z + 0.35,
            ridge_z - 0.55,
            mats["gold"],
            mats["glass"],
            count=12,
        )
        flowers = []
        for row in range(6):
            z = eave_z + 0.75 + row * (ridge_z - eave_z - 0.95) / 6
            span = width * 0.33 * (1 - row / 7)
            for col in range(-4, 5):
                y = cy + span * col / 4
                flowers.append((y, z, 0.72 if (row + col) % 2 else 0.56))
        wing = (width - door_w) / 2
        for side in (-1, 1):
            for row in range(3):
                for col in range(2):
                    flowers.append(
                        (cy + side * (door_w / 2 + wing * (0.25 + 0.45 * col)), base_h + 1.0 + row * 1.45, 0.62)
                    )
        _beauty_rosettes(prefix, east + 0.72, flowers, mats["gold"])
        # Scalloped gilt valance over the wide dark doorway.
        for i in range(7):
            y0 = cy - door_w / 2 + (i + 0.5) * door_w / 7
            _tube(
                prefix + "_door_scallop",
                [
                    (east + 0.55, y0 - door_w / 14, base_h + door_h - 0.05),
                    (east + 0.57, y0, base_h + door_h - 0.48),
                    (east + 0.55, y0 + door_w / 14, base_h + door_h - 0.05),
                ],
                0.10,
                mats["gold"],
                7,
            )
    else:
        # Phan Tao keeps its broad old teak panels. Gold is concentrated at the door.
        for yy in (-width * 0.38, width * 0.38):
            kit.box(
                prefix + "_teak_front_post",
                (0.55, 0.55, wall_h + 0.35),
                (east + 0.45, cy + yy, base_h + (wall_h + 0.35) / 2),
                mats["teak_red"],
                bevel=0.07,
            )
        kit.box(
            prefix + "_peacock_backboard",
            (0.14, door_w + 2.4, 2.8),
            (east + 0.52, cy, base_h + door_h + 1.0),
            mats["teak_red"],
            bevel=0.05,
        )
        _dense_foliage(
            prefix,
            east + 0.66,
            cy,
            door_w * 0.66,
            base_h + door_h - 0.2,
            base_h + door_h + 2.35,
            mats["gold"],
            mats["glass"],
            count=6,
        )
        flowers = [(cy + (i - 3) * door_w / 7, base_h + door_h + 0.25 + (i % 2) * 0.55, 0.58) for i in range(7)]
        _beauty_rosettes(prefix, east + 0.73, flowers, mats["gold"])
        for i in range(5):
            y0 = cy - door_w / 2 + (i + 0.5) * door_w / 5
            _tube(
                prefix + "_door_floral_valance",
                [
                    (east + 0.67, y0 - door_w / 10, base_h + door_h - 0.02),
                    (east + 0.69, y0, base_h + door_h - 0.42),
                    (east + 0.67, y0 + door_w / 10, base_h + door_h - 0.02),
                ],
                0.085,
                mats["gold"],
                6,
            )
    # Large guardian heads sit at the outer, low end of the stair rails.
    stair_width = door_w + 1.7
    head_x = east + 1.05 + 3.5 - 0.3
    for side in (-1, 1):
        _naga_head(
            prefix,
            (head_x, cy + side * (stair_width / 2 + 0.35), 0.47),
            side,
            mats["gold"],
            mats["glass"],
            mats["red"],
        )


def _attarat_arms(prefix, x, y, z, gold):
    """Long relaxed arms with one gently raised teaching hand."""
    # Figure faces east (+X). Left arm hangs naturally beside the robe.
    _tube(
        prefix + "_left_arm",
        [(x + 0.05, y + 0.42, z + 4.1), (x + 0.1, y + 0.63, z + 2.65), (x + 0.16, y + 0.58, z + 1.55)],
        0.14,
        gold,
        10,
    )
    # Right upper arm lowers, forearm turns forward, palm rises without drama.
    _tube(
        prefix + "_right_arm",
        [
            (x + 0.05, y - 0.42, z + 4.1),
            (x + 0.1, y - 0.63, z + 3.05),
            (x + 0.48, y - 0.64, z + 3.55),
            (x + 0.62, y - 0.64, z + 4.72),
        ],
        0.14,
        gold,
        10,
    )
    palm = kit.lathe(
        prefix + "_raised_palm",
        [(0, 0), (0.15, 0.05), (0.2, 0.32), (0.14, 0.64), (0, 0.72)],
        gold,
        (x + 0.62, y - 0.64, z + 4.72),
        seg=12,
    )
    palm.rotation_euler.y = math.pi / 2


def _shrine_figure(prefix, loc, standing=False):
    """Simple, calm Buddha silhouette seen only through the hall doorway."""
    gold = _mats()["gold"]
    x, y, z = loc
    kit.lathe(
        prefix + "_lotus", [(0, 0), (1.0, 0.12), (0.82, 0.38), (0.62, 0.55), (0, 0.62)], gold, (x, y, z), seg=18
    )
    if standing:
        kit.lathe(
            prefix + "_robe",
            [(0, 0), (0.72, 0.18), (0.79, 2.25), (0.48, 3.8), (0.31, 4.55), (0, 4.82)],
            gold,
            (x, y, z + 0.58),
            seg=20,
        )
        kit.lathe(
            prefix + "_head",
            [(0, 0), (0.30, 0.10), (0.43, 0.43), (0.35, 0.82), (0.14, 1.05), (0, 1.23)],
            gold,
            (x, y, z + 5.23),
            seg=18,
        )
        _attarat_arms(prefix, x, y, z + 0.58, gold)
    else:
        kit.lathe(
            prefix + "_robe",
            [(0, 0), (0.78, 0.18), (0.9, 0.6), (0.55, 1.15), (0.27, 1.65), (0, 1.78)],
            gold,
            (x, y, z + 0.55),
            seg=18,
        )
        kit.lathe(
            prefix + "_head",
            [(0, 0), (0.18, 0.06), (0.26, 0.27), (0.21, 0.53), (0.08, 0.68), (0, 0.8)],
            gold,
            (x, y, z + 2.28),
            seg=14,
        )


def _hall(
    prefix,
    cx,
    cy,
    length,
    width,
    wall_h,
    base_h,
    material,
    roof_mat,
    tiers=3,
    teak_frame=False,
    peacock=False,
    shrine=None,
):
    before = _scene_meshes()
    mats = _mats()
    east = cx + length / 2
    west = cx - length / 2
    signature = "great" if prefix == "GreatViharn" else "phan" if prefix == "PhanTao" else None
    door_w = width * 0.35 if signature == "great" else min(4.1, width * 0.38)
    door_h = min(5.6 if signature == "great" else 5.0, wall_h * 0.85)
    # Stone plinth and four structural wall runs.  Keeping the middle hollow lets
    # the calm shrine remain genuinely visible through the open east doorway.
    kit.box(
        prefix + "_plinth",
        (length + 2.0, width + 1.5, base_h),
        (cx, cy, base_h / 2 + 0.025),
        mats["stone"],
        bevel=0.13,
    )
    for yy in (-width / 2 + 0.18, width / 2 - 0.18):
        kit.box(
            prefix + "_side_wall",
            (length, 0.36, wall_h),
            (cx, cy + yy, base_h + wall_h / 2),
            material,
            bevel=0.08,
        )
    kit.box(
        prefix + "_west_wall",
        (0.38, width, wall_h),
        (west + 0.18, cy, base_h + wall_h / 2),
        material,
        bevel=0.08,
    )
    wing = (width - door_w) / 2
    for yy in (-1, 1):
        kit.box(
            prefix + "_front_wall",
            (0.38, wing, wall_h),
            (east - 0.18, cy + yy * (door_w / 2 + wing / 2), base_h + wall_h / 2),
            material,
            bevel=0.08,
        )
    kit.box(
        prefix + "_door_dark_floor",
        (length - 1, door_w + 0.8, 0.06),
        (cx - 0.3, cy, base_h + 0.06),
        mats["dark"],
    )
    # Posts and lintels make the open doorway read as structural, especially in teak.
    post_mat = mats["teak_red"] if teak_frame else mats["gold"]
    for yy in (-door_w / 2, door_w / 2):
        kit.box(
            prefix + "_door_post",
            (0.26, 0.28, door_h + 0.35),
            (east + 0.25, cy + yy, base_h + (door_h + 0.35) / 2),
            post_mat,
            bevel=0.045,
        )
    kit.box(
        prefix + "_door_lintel",
        (0.28, door_w + 0.55, 0.34),
        (east + 0.25, cy, base_h + door_h + 0.15),
        post_mat,
        bevel=0.05,
    )
    # Regular thick posts along both long walls.
    bays = max(4, int(length / 7))
    for i in range(bays + 1):
        xx = west + i * length / bays
        for yy in (-width / 2 - 0.05, width / 2 + 0.05):
            kit.box(
                prefix + "_post",
                (0.34, 0.34, wall_h + 0.6),
                (xx, cy + yy, base_h + (wall_h + 0.6) / 2),
                post_mat,
                bevel=0.04,
            )
    _bay_details(
        prefix,
        west,
        east,
        cy,
        width,
        base_h,
        wall_h,
        bays,
        mats["teak_red"],
        mats["gold"],
        mats["glass"],
        mats["dark"],
    )
    eave_z = base_h + wall_h - 0.2
    ridge_z = eave_z + width * 0.43
    _roof_pair(prefix, cx, cy, length, width, eave_z, ridge_z, roof_mat, tiers)
    _gable(
        prefix + "_front_gable", east + 0.35, cy, width * 0.47, eave_z + 0.05, ridge_z - 0.05, 0.35, material
    )
    # Gold gable ribs and nested triangular decoration.
    for inset in (0, 0.65, 1.25):
        half = width * 0.47 - inset
        if half <= 1:
            continue
        rz = ridge_z - inset * 0.72
        _tube(
            prefix + "_gable_gold",
            [
                (east + 0.57, cy - half, eave_z + 0.12 + inset * 0.14),
                (east + 0.57, cy, rz),
                (east + 0.57, cy + half, eave_z + 0.12 + inset * 0.14),
            ],
            0.075,
            mats["gold"],
            5,
        )
    _gable_carving(
        prefix, east + 0.61, cy, width, eave_z, ridge_z, mats["teak_red"], mats["gold"], mats["glass"]
    )
    _stairs(prefix, east + 1.05, cy, door_w + 1.7, base_h, mats["stone"], mats["gold"])
    if peacock:
        _peacock(east + 0.64, cy, eave_z + 1.0, mats["gold"], mats["glass"])
    if signature:
        _front_signature(
            prefix, east, west, cy, width, base_h, wall_h, door_w, door_h, eave_z, ridge_z, signature, mats
        )
    # Only halls that really contain images receive one. It stays far inside.
    kit.box(prefix + "_ceiling", (length, width, 0.22), (cx, cy, eave_z + 0.05), mats["teak_red"])
    if not signature:
        for side in (-1, 1):
            mid = cy + side * door_w * 0.25
            kit.box(
                prefix + "_timber_door",
                (0.2, door_w * 0.5, door_h + 0.1),
                (east, mid, base_h + door_h * 0.5),
                mats["teak"],
            )
            for n in range(3):
                z = base_h + (n + 0.5) * door_h / 3
                kit.box(
                    prefix + "_red_panel",
                    (0.07, door_w * 0.44, door_h / 3 - 0.13),
                    (east + 0.115, mid, z),
                    mats["teak_red"],
                    bevel=0.025,
                )
                for sy in (-1, 1):
                    kit.box(
                        prefix + "_gold_bead",
                        (0.056, 0.04, door_h / 3 - 0.24),
                        (east + 0.16, mid + sy * door_w * 0.20, z),
                        mats["gold"],
                    )
                    kit.box(
                        prefix + "_gold_rail",
                        (0.056, door_w * 0.41, 0.045),
                        (east + 0.16, mid, z + sy * (door_h / 6 - 0.12)),
                        mats["gold"],
                    )
                _tube(
                    prefix + "_leaf",
                    [
                        (
                            east + 0.19,
                            mid + 0.36 * math.sin(i * math.pi / 2),
                            z + 0.45 * math.cos(i * math.pi / 2),
                        )
                        for i in range(5)
                    ],
                    0.046,
                    mats["gold"],
                    6,
                )
                gem = kit.lathe(
                    prefix + "_jewel",
                    [(0.155, 0), (0.096, 0.065), (0.01, 0.096)],
                    mats["glass"],
                    (east + 0.16, mid, z),
                    seg=10,
                )
                gem.rotation_euler.y = math.pi / 2
            _tube(
                prefix + "_handle",
                [
                    (
                        east + 0.235,
                        cy + side * 0.26 + 0.125 * math.sin(i * math.pi / 8),
                        base_h + 1.42 + 0.125 * math.cos(i * math.pi / 8),
                    )
                    for i in range(17)
                ],
                0.032,
                mats["gold"],
                6,
            )
            kit.box(
                prefix + "_backplate",
                (0.099, 0.19, 0.23),
                (east + 0.19, cy + side * 0.26, base_h + 1.55),
                mats["gold"],
            )
        _gable(prefix + "_rear_gable", west, cy, width * 0.53, eave_z - 0.08, ridge_z, 0.36, material)
        kit.box(
            prefix + "_upper_wall",
            (0.4, door_w, wall_h - door_h),
            (east - 0.18, cy, base_h + (door_h + wall_h) / 2),
            material,
        )
    if shrine:
        for i in range(1, bays + 1):
            u = west + length * i / (bays + 1)
            kit.box(prefix + "_beam", (0.42, width - 0.2, 0.47), (u, cy, eave_z - 0.28), mats["teak"])
            for side in (-1, 1):
                v = cy + side * door_w * 0.57
                kit.lathe(
                    prefix + "_aisle",
                    [
                        (0.4, 0),
                        (0.4, 0.38),
                        (0.32, 0.57),
                        (0.29, wall_h - 0.72),
                        (0.41, wall_h - 0.5),
                        (0.41, wall_h - 0.19),
                    ],
                    mats["teak_red"],
                    (u, v, base_h),
                    seg=12,
                )
                for h in (0.53, wall_h - 0.86):
                    kit.lathe(
                        prefix + "_band", [(0.34, 0), (0.345, 0.11)], mats["gold"], (u, v, base_h + h), seg=12
                    )
        _shrine_figure(prefix + "_shrine", (west + 5.5, cy, base_h + 0.05), shrine == "standing")
        _shrine_light(prefix, (west + 7.2, cy, base_h + 3.4), energy=95 if shrine == "standing" else 55)
    # Collision keeps the kitten on the plinth/path and outside the sacred interior.
    kit.collide("FLOOR", (length + 2, width + 1.5, 0.12), (cx, cy, base_h - 0.035))
    kit.collide("WALL", (length, width, wall_h), (cx, cy, base_h + wall_h / 2))
    _join_new(before, prefix + "_Architecture")
    return {"east": east + 1.15, "center": (cx, cy), "ridge": ridge_z}


def build(site):
    """Build the principal halls and return useful camera/footprint metadata."""
    m = _mats()
    # Main Chedi Luang viharn. Footprint matches site building 59, entrance east.
    main = _hall(
        "GreatViharn", 83.8, 1.0, 70.0, 20.0, 8.0, 1.25, m["plaster"], m["roof_red"], tiers=3, shrine="standing"
    )
    # Wat Phan Tao's Ho Kham is dark teak with the famous peacock over its door.
    phan = _hall(
        "PhanTao",
        125.5,
        90.3,
        29.0,
        13.2,
        6.2,
        0.85,
        m["teak"],
        m["roof"],
        tiers=3,
        teak_frame=True,
        peacock=True,
        shrine="seated",
    )
    # Inthakhin city-pillar hall, compact but conspicuously gilded and tiered.
    pillar = _hall("CityPillarHall", 88.0, -39.3, 18.5, 14.8, 5.2, 0.75, m["teak_red"], m["roof_red"], tiers=2)
    # Small west-side sermon hall on the mapped footprint (site building 105).
    small = _hall("WestSmallHall", -64.0, -35.4, 19.5, 8.6, 4.2, 0.55, m["plaster"], m["roof"], tiers=2)
    # Phan Tao's round chedi on site building 61, immediately west of the teak hall.
    kit.lathe(
        "PhanTao_Chedi",
        [
            (7.1, -0.025),
            (7.1, 0.4),
            (7.1, 1.3),
            (5.9, 1.75),
            (5.2, 2.35),
            (4.6, 3.0),
            (4.2, 4.5),
            (3.55, 5.3),
            (3.0, 6.3),
            (2.55, 7.7),
            (1.65, 9.0),
            (1.05, 10.7),
            (0.32, 12.7),
            (0, 14.2),
        ],
        m["gold"],
        (100.7, 88.0, 0.025),
        seg=32,
    )
    kit.collide("WALL", (14.2, 14.2, 2.4), (100.7, 88.0, 1.2))
    return {
        "main_footprint": (48.8, -9.0, 118.8, 11.0),
        "main_porch": (118.8, -2.9, 123.0, 4.9),
        "main_aim": (88.0, 1.0, 9.0),
        "phan_tao_footprint": (111.0, 83.7, 140.0, 96.9),
        "phan_tao_porch": (140.0, 86.2, 144.2, 94.4),
        "phan_tao_aim": (125.5, 90.3, 7.3),
        "city_pillar_footprint": (78.7, -46.7, 97.3, -31.9),
        "small_hall_footprint": (-74.8, -39.7, -53.2, -31.0),
        "ridges": (main["ridge"], phan["ridge"], pillar["ridge"], small["ridge"]),
    }
