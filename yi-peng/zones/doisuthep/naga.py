"""Procedural seven-headed naga gateways for the Doi Suthep stair.

The real stair begins with a makara disgorging a seven-headed naga on each
side.  This module builds that recognisable fan silhouette, open mouths,
gilded chofa-like crests, mosaic scales and an integrated base.  Everything is
batched by material so the pair remains inexpensive in the game scene.
"""

import math


class _Mesh:
    def __init__(self):
        self.verts = []
        self.faces = []

    def add(self, verts, faces):
        start = len(self.verts)
        self.verts.extend(verts)
        self.faces.extend(tuple(start + i for i in face) for face in faces)


def _add_uv_sphere(mesh, center, radii, rings=7, segments=12, yaw=0.0):
    """A low-poly ellipsoid with its long axes rotated around Z."""
    cx, cy, cz = center
    rx, ry, rz = radii
    co, si = math.cos(yaw), math.sin(yaw)
    verts = [(cx, cy, cz + rz)]
    for j in range(1, rings):
        phi = math.pi * j / rings
        sp, cp = math.sin(phi), math.cos(phi)
        for i in range(segments):
            theta = 2.0 * math.pi * i / segments
            x = rx * sp * math.cos(theta)
            y = ry * sp * math.sin(theta)
            verts.append((cx + co * x - si * y, cy + si * x + co * y, cz + rz * cp))
    verts.append((cx, cy, cz - rz))
    top, bottom = 0, len(verts) - 1
    faces = []
    for i in range(segments):
        faces.append((top, 1 + i, 1 + (i + 1) % segments))
    for j in range(rings - 2):
        a = 1 + j * segments
        b = a + segments
        for i in range(segments):
            ni = (i + 1) % segments
            faces.append((a + i, b + i, b + ni, a + ni))
    last = 1 + (rings - 2) * segments
    for i in range(segments):
        faces.append((last + i, bottom, last + (i + 1) % segments))
    mesh.add(verts, faces)


def _norm(v):
    d = math.sqrt(sum(q * q for q in v)) or 1.0
    return tuple(q / d for q in v)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _add_tube(mesh, points, radii, segments=10):
    """Tube along a 3-D polyline, capped at both ends."""
    if isinstance(radii, (int, float)):
        radii = [radii] * len(points)
    verts = []
    rings = []
    for j, p in enumerate(points):
        if j == 0:
            tangent = tuple(points[1][k] - p[k] for k in range(3))
        elif j == len(points) - 1:
            tangent = tuple(p[k] - points[j - 1][k] for k in range(3))
        else:
            tangent = tuple(points[j + 1][k] - points[j - 1][k] for k in range(3))
        tangent = _norm(tangent)
        side = _norm(_cross(tangent, (0.0, 0.0, 1.0)))
        if abs(sum(side[k] * side[k] for k in range(3))) < 0.2:
            side = (1.0, 0.0, 0.0)
        up = _norm(_cross(side, tangent))
        ring = []
        for i in range(segments):
            a = 2.0 * math.pi * i / segments
            q = tuple(p[k] + radii[j] * (math.cos(a) * side[k] + math.sin(a) * up[k]) for k in range(3))
            ring.append(len(verts))
            verts.append(q)
        rings.append(ring)
    faces = []
    for j in range(len(rings) - 1):
        for i in range(segments):
            ni = (i + 1) % segments
            faces.append((rings[j][i], rings[j + 1][i], rings[j + 1][ni], rings[j][ni]))
    faces.append(tuple(reversed(rings[0])))
    faces.append(tuple(rings[-1]))
    mesh.add(verts, faces)


def _add_cone(mesh, base, tip, radius, segments=9):
    axis = _norm(tuple(tip[i] - base[i] for i in range(3)))
    side = _norm(_cross(axis, (0.0, 0.0, 1.0)))
    if abs(axis[2]) > 0.95:
        side = (1.0, 0.0, 0.0)
    up = _norm(_cross(side, axis))
    verts = []
    for i in range(segments):
        a = 2.0 * math.pi * i / segments
        verts.append(tuple(base[k] + radius * (math.cos(a) * side[k] + math.sin(a) * up[k]) for k in range(3)))
    verts.append(tuple(tip))
    faces = [tuple(reversed(range(segments)))]
    faces.extend((i, (i + 1) % segments, segments) for i in range(segments))
    mesh.add(verts, faces)


def _add_box(mesh, center, size):
    cx, cy, cz = center
    x, y, z = (q * 0.5 for q in size)
    verts = [(cx + sx * x, cy + sy * y, cz + sz * z) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh.add(verts, faces)


def _add_leaf(mesh, center, width, height, depth=0.07, yaw=0.0, lean=0.0):
    """Double-sided pointed crest with a central ridge."""
    cx, cy, cz = center
    co, si = math.cos(yaw), math.sin(yaw)
    side = (-si, co, 0.0)
    fore = (co, si, 0.0)
    base = (cx, cy, cz)
    tip = (cx + lean * fore[0], cy + lean * fore[1], cz + height)
    left = tuple(base[i] - width * 0.5 * side[i] for i in range(3))
    right = tuple(base[i] + width * 0.5 * side[i] for i in range(3))
    mid = (cx - depth * fore[0], cy - depth * fore[1], cz + height * 0.43)
    front = (cx - depth * 2.0 * fore[0], cy - depth * 2.0 * fore[1], cz + height * 0.43)
    mesh.add([left, right, tip, mid, front], [(0, 1, 4), (1, 2, 4), (2, 0, 4), (1, 0, 3), (2, 1, 3), (0, 2, 3)])


def _add_scroll(mesh, points, radius=0.04, segments=8):
    """A raised gilt line used for brows, whiskers and Lanna flame scrolls."""
    _add_tube(mesh, points, radius, segments)


def _add_head(parts, x, y, z, yaw, scale=1.0):
    """One fierce, readable naga head looking toward local -X."""
    green, dark, ochre, gold = parts["green"], parts["dark"], parts["ochre"], parts["gold"]
    red, ivory, black, glass = parts["red"], parts["ivory"], parts["black"], parts["glass"]
    f = (math.cos(yaw), math.sin(yaw), 0.0)
    s = (-math.sin(yaw), math.cos(yaw), 0.0)

    def pt(dx, dy, dz):
        return (x + f[0] * dx + s[0] * dy, y + f[1] * dx + s[1] * dy, z + dz)

    # Long parrot-beaked skull and a deep open red mouth, replacing the toy-like
    # round muzzle.  The head's forward direction is -f.
    _add_uv_sphere(
        green, pt(0.04 * scale, 0.0, 0.03 * scale), (0.58 * scale, 0.34 * scale, 0.39 * scale), 9, 16, yaw
    )
    _add_uv_sphere(
        green, pt(-0.48 * scale, 0.0, -0.01 * scale), (0.60 * scale, 0.28 * scale, 0.19 * scale), 7, 16, yaw
    )
    _add_uv_sphere(
        green, pt(-0.50 * scale, 0.0, -0.43 * scale), (0.55 * scale, 0.25 * scale, 0.105 * scale), 6, 14, yaw
    )
    _add_uv_sphere(
        red, pt(-0.55 * scale, 0.0, -0.25 * scale), (0.51 * scale, 0.235 * scale, 0.145 * scale), 6, 14, yaw
    )
    # Upturned gilt lips, heavy brows, and long curling whiskers.
    for side in (-1, 1):
        _add_scroll(
            gold,
            [
                pt(-1.01 * scale, side * 0.13 * scale, -0.03 * scale),
                pt(-0.76 * scale, side * 0.25 * scale, -0.01 * scale),
                pt(-0.39 * scale, side * 0.30 * scale, 0.02 * scale),
                pt(-0.10 * scale, side * 0.27 * scale, 0.11 * scale),
            ],
            0.052 * scale,
            8,
        )
        _add_scroll(
            gold,
            [
                pt(-0.22 * scale, side * 0.30 * scale, 0.19 * scale),
                pt(-0.02 * scale, side * 0.36 * scale, 0.34 * scale),
                pt(0.22 * scale, side * 0.29 * scale, 0.37 * scale),
                pt(0.38 * scale, side * 0.20 * scale, 0.29 * scale),
            ],
            0.075 * scale,
            9,
        )
        _add_scroll(
            gold,
            [
                pt(-0.70 * scale, side * 0.25 * scale, -0.06 * scale),
                pt(-0.91 * scale, side * 0.34 * scale, -0.01 * scale),
                pt(-1.06 * scale, side * 0.24 * scale, 0.10 * scale),
                pt(-0.95 * scale, side * 0.12 * scale, 0.16 * scale),
            ],
            0.035 * scale,
            7,
        )
        # An angular cheek plate, like a painted ceramic flame.
        _add_leaf(
            ochre,
            pt(-0.03 * scale, side * 0.33 * scale, -0.12 * scale),
            0.30 * scale,
            0.48 * scale,
            0.045 * scale,
            yaw + side * 0.22,
            0.08 * scale,
        )
        for row in range(3):
            _add_uv_sphere(
                ochre if row % 2 == 0 else gold,
                pt((0.05 + row * 0.17) * scale, side * 0.315 * scale, (-0.11 + row * 0.13) * scale),
                (0.085 * scale, 0.032 * scale, 0.075 * scale),
                4,
                7,
                yaw,
            )
    # Narrow eyes beneath the brows, tiny pupils, and recessed nostrils.
    for side in (-1, 1):
        _add_uv_sphere(
            ivory,
            pt(-0.14 * scale, side * 0.315 * scale, 0.22 * scale),
            (0.16 * scale, 0.055 * scale, 0.075 * scale),
            6,
            10,
            yaw,
        )
        _add_uv_sphere(
            glass,
            pt(-0.22 * scale, side * 0.355 * scale, 0.22 * scale),
            (0.055 * scale, 0.025 * scale, 0.047 * scale),
            5,
            9,
            yaw,
        )
        _add_uv_sphere(
            black,
            pt(-0.92 * scale, side * 0.105 * scale, 0.04 * scale),
            (0.057 * scale, 0.027 * scale, 0.032 * scale),
            5,
            9,
            yaw,
        )
        # Two long fangs and two smaller inner teeth per side.
        _add_cone(
            ivory,
            pt(-0.72 * scale, side * 0.20 * scale, -0.10 * scale),
            pt(-0.64 * scale, side * 0.18 * scale, -0.48 * scale),
            0.073 * scale,
            10,
        )
        _add_cone(
            ivory,
            pt(-0.46 * scale, side * 0.22 * scale, -0.11 * scale),
            pt(-0.42 * scale, side * 0.20 * scale, -0.36 * scale),
            0.052 * scale,
            9,
        )
        _add_cone(
            ivory,
            pt(-0.82 * scale, side * 0.16 * scale, -0.39 * scale),
            pt(-0.76 * scale, side * 0.15 * scale, -0.19 * scale),
            0.042 * scale,
            8,
        )
    # Layered upright flame crown: broad green fin, gold border leaves and a
    # curling gold spine.  No conical spike is used for the crown.
    _add_leaf(
        dark, pt(0.16 * scale, 0.0, 0.21 * scale), 0.66 * scale, 1.17 * scale, 0.085 * scale, yaw, 0.16 * scale
    )
    _add_leaf(
        gold, pt(0.12 * scale, 0.0, 0.28 * scale), 0.43 * scale, 1.03 * scale, 0.095 * scale, yaw, 0.20 * scale
    )
    _add_leaf(
        ochre, pt(0.07 * scale, 0.0, 0.35 * scale), 0.20 * scale, 0.78 * scale, 0.10 * scale, yaw, 0.23 * scale
    )
    for side in (-1, 1):
        _add_leaf(
            gold,
            pt(0.02 * scale, side * 0.30 * scale, 0.08 * scale),
            0.34 * scale,
            0.72 * scale,
            0.06 * scale,
            yaw + side * 0.58,
            0.10 * scale,
        )
        _add_leaf(
            dark,
            pt(0.11 * scale, side * 0.27 * scale, 0.14 * scale),
            0.23 * scale,
            0.54 * scale,
            0.065 * scale,
            yaw + side * 0.48,
            0.08 * scale,
        )
    _add_scroll(
        gold,
        [
            pt(0.30 * scale, 0.0, 0.31 * scale),
            pt(0.51 * scale, 0.0, 0.59 * scale),
            pt(0.47 * scale, 0.0, 0.88 * scale),
            pt(0.28 * scale, 0.0, 1.08 * scale),
            pt(0.18 * scale, 0.0, 0.94 * scale),
        ],
        0.043 * scale,
        8,
    )


def _add_makara(parts, y, side):
    """The crocodilian makara at the base, swallowing the rail into its mouth."""
    green, dark, ochre, gold = parts["green"], parts["dark"], parts["ochre"], parts["gold"]
    red, ivory, black, glass = parts["red"], parts["ivory"], parts["black"], parts["glass"]
    # Stepped ceramic plinth follows the first 2.5 m of the stair rise.
    _add_box(dark, (1.20, y, 0.35), (3.10, 2.25, 0.70))
    _add_box(green, (1.35, y, 0.82), (2.65, 1.80, 0.42))
    _add_box(gold, (1.10, y, 1.045), (2.90, 1.96, 0.09))
    # Dense raised ornament keeps the base ceremonial rather than a blank block.
    # A framed flower faces the stair foot; repeating flames decorate the side.
    front_x = -0.356
    _add_scroll(
        gold,
        [
            (front_x, y - 0.88, 0.13),
            (front_x, y + 0.88, 0.13),
            (front_x, y + 0.88, 0.59),
            (front_x, y - 0.88, 0.59),
            (front_x, y - 0.88, 0.13),
        ],
        0.045,
        7,
    )
    _add_uv_sphere(ochre, (front_x - 0.025, y, 0.36), (0.07, 0.17, 0.17), 6, 10, 0.0)
    for sy in (-1, 1):
        _add_leaf(gold, (front_x - 0.03, y + sy * 0.15, 0.35), 0.33, 0.30, 0.035, sy * 1.57, 0.05)
        _add_scroll(
            gold,
            [
                (0.00, y + sy * 1.13, 0.14),
                (0.70, y + sy * 1.13, 0.14),
                (1.42, y + sy * 1.13, 0.14),
                (2.72, y + sy * 1.13, 0.14),
            ],
            0.040,
            7,
        )
        _add_scroll(
            gold,
            [
                (0.00, y + sy * 1.13, 0.58),
                (0.70, y + sy * 1.13, 0.58),
                (1.42, y + sy * 1.13, 0.58),
                (2.72, y + sy * 1.13, 0.58),
            ],
            0.040,
            7,
        )
        for px in (0.30, 0.93, 1.56, 2.19):
            _add_leaf(ochre, (px, y + sy * 1.14, 0.18), 0.30, 0.36, 0.035, 0.0, 0.08)

    # Long crocodilian makara skull, raised snout and vividly open mouth.
    _add_uv_sphere(green, (0.54, y, 1.48), (1.16, 0.74, 0.68), 10, 18, 0.0)
    _add_uv_sphere(green, (-0.40, y, 1.29), (0.92, 0.53, 0.29), 8, 18, 0.0)
    _add_uv_sphere(red, (-0.59, y, 1.05), (0.75, 0.43, 0.20), 7, 16, 0.0)
    _add_uv_sphere(green, (-0.42, y, 0.78), (0.78, 0.49, 0.16), 7, 16, 0.0)
    # Gilded upturned lips, heavy brows, whiskers and spiral cheek scrolls.
    for sy in (-1, 1):
        _add_scroll(
            gold,
            [
                (-1.18, y + sy * 0.38, 1.29),
                (-0.86, y + sy * 0.52, 1.38),
                (-0.37, y + sy * 0.59, 1.42),
                (0.20, y + sy * 0.57, 1.32),
                (0.44, y + sy * 0.45, 1.46),
            ],
            0.092,
            10,
        )
        _add_scroll(
            gold,
            [
                (-0.38, y + sy * 0.52, 1.61),
                (-0.05, y + sy * 0.69, 1.84),
                (0.37, y + sy * 0.73, 1.91),
                (0.77, y + sy * 0.58, 1.79),
            ],
            0.105,
            10,
        )
        _add_scroll(
            gold,
            [
                (-0.78, y + sy * 0.40, 1.23),
                (-1.03, y + sy * 0.61, 1.34),
                (-1.21, y + sy * 0.48, 1.53),
                (-1.06, y + sy * 0.29, 1.57),
            ],
            0.055,
            8,
        )
        _add_scroll(
            gold,
            [
                (-0.77, y + sy * 0.34, 1.12),
                (-1.08, y + sy * 0.57, 1.06),
                (-1.23, y + sy * 0.42, 0.94),
                (-1.08, y + sy * 0.24, 0.98),
            ],
            0.045,
            8,
        )
        _add_uv_sphere(ivory, (-0.21, y + sy * 0.56, 1.69), (0.22, 0.075, 0.105), 6, 11, 0.0)
        _add_uv_sphere(glass, (-0.35, y + sy * 0.61, 1.69), (0.075, 0.035, 0.065), 5, 9, 0.0)
        _add_uv_sphere(black, (-0.98, y + sy * 0.24, 1.46), (0.08, 0.05, 0.05), 4, 8, 0.0)
        _add_leaf(ochre, (-0.03, y + sy * 0.57, 1.33), 0.52, 0.70, 0.07, sy * 0.44, 0.11)
        # A formidable comb of upper and lower teeth.
        for tx, length in ((-0.91, 0.42), (-0.66, 0.34), (-0.39, 0.29), (-0.13, 0.24)):
            _add_cone(
                ivory,
                (tx, y + sy * 0.34, 1.23),
                (tx + 0.07, y + sy * 0.30, 1.23 - length),
                0.075 if tx < -0.6 else 0.055,
                9,
            )
        for tx, length in ((-0.78, 0.24), (-0.48, 0.21), (-0.20, 0.18)):
            _add_cone(ivory, (tx, y + sy * 0.31, 0.89), (tx + 0.05, y + sy * 0.28, 0.89 + length), 0.050, 8)
    # A layered Lanna flame crown with an upright curling spine, plus raised
    # side ears.  These stay within the original 4.96 m envelope.
    _add_leaf(dark, (0.38, y, 1.79), 1.30, 2.16, 0.12, 0.0, 0.40)
    _add_leaf(gold, (0.34, y, 1.88), 0.93, 1.93, 0.13, 0.0, 0.45)
    _add_leaf(ochre, (0.29, y, 1.99), 0.49, 1.55, 0.14, 0.0, 0.47)
    _add_scroll(
        gold,
        [
            (0.62, y, 2.02),
            (0.91, y, 2.45),
            (0.85, y, 2.92),
            (0.57, y, 3.34),
            (0.36, y, 3.72),
            (0.56, y, 3.92),
            (0.76, y, 3.76),
        ],
        0.065,
        9,
    )
    for sy in (-1, 1):
        _add_leaf(gold, (0.24, y + sy * 0.55, 1.59), 0.57, 1.10, 0.08, sy * 0.63, 0.17)
        _add_leaf(dark, (0.34, y + sy * 0.49, 1.68), 0.37, 0.83, 0.09, sy * 0.56, 0.13)
        _add_scroll(
            gold,
            [
                (0.42, y + sy * 0.59, 1.78),
                (0.77, y + sy * 0.78, 2.02),
                (1.07, y + sy * 0.72, 2.30),
                (0.91, y + sy * 0.53, 2.47),
            ],
            0.065,
            8,
        )


def _build_local(parts):
    # Two mirrored makara-and-naga fans.  Head order is a seven-point crown.
    offsets = (-1.98, -1.33, -0.68, 0.0, 0.68, 1.33, 1.98)
    heights = (2.60, 3.05, 3.38, 3.62, 3.38, 3.05, 2.60)
    xheads = (0.16, 0.03, -0.05, -0.12, -0.05, 0.03, 0.16)
    for side in (-1, 1):
        cy = side * 4.53
        _add_makara(parts, cy, side)
        for i, (dy, hz, hx) in enumerate(zip(offsets, heights, xheads)):
            # Fan opens away from its center while all faces still address the stair foot.
            yaw = dy * 0.065
            head_y = cy + dy
            neck = [
                (2.50, cy, 2.00),
                (2.12, cy + dy * 0.30, 2.20 + abs(dy) * 0.04),
                (1.46, cy + dy * 0.64, 2.55 + (hz - 2.7) * 0.32),
                (0.74, cy + dy * 0.86, hz - 0.28),
                (hx + 0.35, head_y, hz),
            ]
            _add_tube(parts["green"], neck, [0.34, 0.32, 0.28, 0.24, 0.22], 10)
            # Dense ochre-gold ceramic scale rows run from the common root to
            # the crown.  Paired side tesserae break up the green neck mass.
            for j in range(1, 8):
                t = j / 8.0
                p = tuple(neck[1][k] * (1.0 - t) + neck[-2][k] * t for k in range(3))
                material = parts["ochre"] if (i + j) % 2 else parts["gold"]
                _add_leaf(material, (p[0], p[1], p[2] + 0.18), 0.24, 0.31, 0.035, yaw, 0.04)
                for flank in (-1, 1):
                    _add_uv_sphere(
                        material, (p[0], p[1] + flank * 0.18, p[2] + 0.02), (0.105, 0.045, 0.105), 4, 7, yaw
                    )
            _add_head(parts, hx, head_y, hz, yaw, 0.78 if i in (0, 6) else (0.87 if i in (1, 5) else 0.94))


def _world_point(p, origin, angle):
    co, si = math.cos(angle), math.sin(angle)
    return (origin[0] + co * p[0] - si * p[1], origin[1] + si * p[0] + co * p[1], origin[2] + p[2])


def build(kit, origin, angle):
    """Build both seven-headed naga gateways.

    ``origin`` is the stair centre at the first riser.  Local +X climbs the
    flight, local +Y is the left side and +Z is up.  ``angle`` rotates local
    +X into scene coordinates.
    """
    parts = {name: _Mesh() for name in ("green", "dark", "ochre", "gold", "red", "ivory", "black", "glass")}
    _build_local(parts)
    materials = {
        "green": kit.mat("M_naga_emerald_mosaic", "#269768", rough=0.42, detail="stone"),
        "dark": kit.mat("M_naga_deep_green", "#125640", rough=0.52, detail="stone"),
        "ochre": kit.mat("M_naga_ochre_ceramic", "#e18b28", rough=0.37, detail="stone"),
        "gold": kit.mat("GOLD_naga_crests", "#ffd05a", rough=0.20, detail="metal"),
        "red": kit.mat("M_naga_mouth_red", "#b32622", rough=0.44, detail="stone"),
        "ivory": kit.mat("M_naga_ivory", "#f4ead8", rough=0.34, detail="stone"),
        "black": kit.mat("M_naga_nostril", "#171510", rough=0.55, detail="stone"),
        "glass": kit.mat("GOLD_naga_eye_glass", "#3aaea0", rough=0.18, detail="metal"),
    }
    made = []
    for name, mesh in parts.items():
        verts = [_world_point(p, origin, angle) for p in mesh.verts]
        made.append(kit.obj("Naga_" + name, verts, mesh.faces, materials[name], smooth=True))
    return made
