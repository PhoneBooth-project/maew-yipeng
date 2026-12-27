"""White-elephant memorial for Wat Phra That Doi Suthep.

The real memorial is a white elephant bearing the relic shrine from the
temple's founding legend.  Geometry is deliberately assembled into one mesh
per material so the monument remains inexpensive in the game export.
"""

import math


class _Mesh:
    def __init__(self):
        self.v = []
        self.f = []

    def add(self, verts, faces):
        first = len(self.v)
        self.v.extend(verts)
        self.f.extend(tuple(first + i for i in face) for face in faces)


def _sphere(mesh, center, scale, rings=8, seg=16):
    """Low-poly smooth ellipsoid with explicit poles."""
    cx, cy, cz = center
    sx, sy, sz = scale
    verts = [(cx, cy, cz - sz)]
    for j in range(1, rings):
        p = -math.pi / 2 + math.pi * j / rings
        cp, sp = math.cos(p), math.sin(p)
        for i in range(seg):
            a = 2 * math.pi * i / seg
            verts.append((cx + sx * cp * math.cos(a), cy + sy * cp * math.sin(a), cz + sz * sp))
    verts.append((cx, cy, cz + sz))
    bottom, top = 0, len(verts) - 1
    faces = []
    for i in range(seg):
        faces.append((bottom, 1 + (i + 1) % seg, 1 + i))
    for j in range(rings - 2):
        a = 1 + j * seg
        b = a + seg
        for i in range(seg):
            ni = (i + 1) % seg
            faces.extend(((a + i, a + ni, b + ni), (a + i, b + ni, b + i)))
    last = 1 + (rings - 2) * seg
    for i in range(seg):
        faces.append((last + i, last + (i + 1) % seg, top))
    mesh.add(verts, faces)


def _tube(mesh, points, radii, seg=12, cap=True):
    """Tapered tube through points, with rings normal to the path."""

    def sub(a, b):
        return (a[0] - b[0], a[1] - b[1], a[2] - b[2])

    def cross(a, b):
        return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])

    def unit(a):
        length = math.sqrt(sum(q * q for q in a)) or 1.0
        return tuple(q / length for q in a)

    verts = []
    last_u = None
    for j, ((x, y, z), radius) in enumerate(zip(points, radii)):
        if j == 0:
            tangent = unit(sub(points[1], points[0]))
        elif j == len(points) - 1:
            tangent = unit(sub(points[-1], points[-2]))
        else:
            tangent = unit(sub(points[j + 1], points[j - 1]))
        reference = (0, 0, 1) if abs(tangent[2]) < 0.9 else (0, 1, 0)
        u = unit(cross(tangent, reference))
        # Prevent abrupt 180-degree frame flips along a curve.
        if last_u and sum(a * b for a, b in zip(u, last_u)) < 0:
            u = tuple(-q for q in u)
        v = unit(cross(tangent, u))
        last_u = u
        for i in range(seg):
            a = 2 * math.pi * i / seg
            ca, sa = math.cos(a), math.sin(a)
            verts.append(
                (
                    x + radius * (ca * u[0] + sa * v[0]),
                    y + radius * (ca * u[1] + sa * v[1]),
                    z + radius * (ca * u[2] + sa * v[2]),
                )
            )
    faces = []
    for j in range(len(points) - 1):
        for i in range(seg):
            ni = (i + 1) % seg
            faces.append((j * seg + i, j * seg + ni, (j + 1) * seg + ni, (j + 1) * seg + i))
    if cap:
        faces.extend((tuple(reversed(range(seg))), tuple((len(points) - 1) * seg + i for i in range(seg))))
    mesh.add(verts, faces)


def _box(mesh, center, size, bevel=0.0):
    """Box helper. Bevel is represented by a softly inset upper tier."""
    cx, cy, cz = center
    sx, sy, sz = (q / 2 for q in size)
    if not bevel:
        verts = [(cx + x * sx, cy + y * sy, cz + z * sz) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        mesh.add(verts, [tuple(reversed(face)) for face in faces])
        return
    # three stacked slabs make the broad stone base read as moulded masonry.
    _box(mesh, (cx, cy, cz - sz * 0.72), (sx * 2, sy * 2, sz * 0.56))
    _box(mesh, (cx, cy, cz), (sx * 1.88, sy * 1.88, sz * 1.18))
    _box(mesh, (cx, cy, cz + sz * 0.72), (sx * 2, sy * 2, sz * 0.56))


def _fan(mesh, center, width, height, thickness=0.06, swept=-0.12):
    """Faceted elephant ear, broad at the top and tapered below."""
    cx, cy, cz = center
    pts = [
        (-0.08, 0.48),
        (width * 0.44, 0.28),
        (width * 0.52, -0.12),
        (width * 0.20, -height * 0.50),
        (-width * 0.18, -height * 0.36),
        (-width * 0.32, 0.10),
    ]
    verts = []
    for yoff in (-thickness / 2, thickness / 2):
        verts.extend((cx + x, cy + yoff + swept * x, cz + z) for x, z in pts)
    n = len(pts)
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    faces.extend((i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n))
    mesh.add(verts, faces)


def _disc(mesh, center, radius, depth=0.055, seg=12):
    x, y, z = center
    _tube(mesh, [(x, y - depth / 2, z), (x, y + depth / 2, z)], [radius, radius], seg=seg)


def _transform(verts, origin, angle):
    ca, sa = math.cos(angle), math.sin(angle)
    ox, oy, oz = origin
    return [(ox + ca * x - sa * y, oy + sa * x + ca * y, oz + z) for x, y, z in verts]


def build(kit, origin, angle=0.0):
    """Build the monument, locally facing -Y, around ``origin``.

    The result occupies approximately 4.5 x 5.4 x 4.45 metres.  It creates
    ten material-batched meshes and no gameplay colliders.
    """
    white = kit.mat("M_elephant_white_stone", "#e7e2d5", rough=0.72, detail="stone")
    ivory = kit.mat("M_elephant_ivory", "#f5edcf", rough=0.5, detail="stone")
    gold = kit.mat("GOLD_elephant_regalia", "#d9a72e", rough=0.25, metal=0.9)
    red = kit.mat("CLOTH_elephant_saddle_red", "#a91f22", rough=0.68)
    blue = kit.mat("M_elephant_reliquary_blue", "#183e75", rough=0.5, detail="plaster")
    eye = kit.mat("M_elephant_eye", "#241710", rough=0.4, detail="none")
    stone = kit.mat("M_elephant_plinth", "#8f8880", rough=0.8, detail="stone")
    pink = kit.mat("CLOTH_elephant_garland_pink", "#e65f91", rough=0.65)
    green = kit.mat("CLOTH_elephant_garland_green", "#368154", rough=0.65)
    white_flower = kit.mat("CLOTH_elephant_garland_white", "#f5ead8", rough=0.7)
    meshes = {m: _Mesh() for m in (white, ivory, gold, red, blue, eye, stone, pink, green, white_flower)}

    W, I, G, R, B, E, S, P, V, F = (
        meshes[m] for m in (white, ivory, gold, red, blue, eye, stone, pink, green, white_flower)
    )

    # Moulded memorial platform and inset donor-plaque panels.
    _box(S, (0, 0, 0.27), (4.5, 5.35, 0.54), bevel=0.10)
    _box(S, (0, -0.05, 0.64), (4.15, 4.98, 0.20), bevel=0.04)
    for x in (-1.35, 0, 1.35):
        _box(B, (x, -2.555, 0.36), (1.05, 0.035, 0.26))
        _disc(G, (x, -2.58, 0.36), 0.045, 0.025, 8)

    # Anatomical mass. Overlapping ellipsoids give a weighty, softly modelled
    # stone silhouette close to the real side-profile memorial.
    _sphere(W, (0, 0.28, 2.10), (1.42, 1.72, 0.92), 10, 20)
    _sphere(W, (0, -0.73, 2.24), (1.15, 1.05, 0.88), 9, 18)
    _sphere(W, (0, -1.46, 2.15), (0.78, 0.72, 0.76), 9, 18)
    _sphere(W, (0, -1.87, 1.92), (0.60, 0.56, 0.62), 8, 16)

    # Four load-bearing legs with rounded knees and individually sculpted feet.
    for x in (-0.94, 0.94):
        for y in (-0.66, 1.12):
            _tube(
                W, [(x, y, 1.78), (x * 1.03, y + 0.04, 1.16), (x * 1.05, y - 0.015, 0.74)], [0.38, 0.31, 0.28], 14
            )
            _sphere(W, (x * 1.05, y - 0.09, 0.72), (0.36, 0.46, 0.28), 6, 14)
            # Four small rose-coloured toenails echo the painted real statue.
            for toe in (-0.20, -0.07, 0.07, 0.20):
                _sphere(P, (x + toe * 0.68, y - 0.43, 0.68), (0.075, 0.06, 0.055), 4, 8)

    # Lowered trunk with the characteristic slight forward curl.
    _tube(
        W,
        [
            (0, -1.90, 2.12),
            (0, -2.18, 1.72),
            (0, -2.31, 1.28),
            (0, -2.32, 0.91),
            (0, -2.20, 0.70),
            (0, -2.03, 0.76),
        ],
        [0.40, 0.35, 0.28, 0.21, 0.17, 0.11],
        16,
    )
    _sphere(W, (0, -2.02, 0.76), (0.13, 0.18, 0.13), 5, 10)
    # Forehead dome, large ears, eyebrow ridges and gentle cheek folds.
    _sphere(W, (0, -1.65, 2.63), (0.63, 0.52, 0.56), 8, 16)
    _fan(W, (-0.64, -1.61, 2.41), -1.56, 1.52, swept=-0.17)
    _fan(W, (0.64, -1.61, 2.41), 1.56, 1.52, swept=0.17)
    for x in (-0.29, 0.29):
        _tube(W, [(x, -2.015, 2.44), (x * 1.05, -2.04, 2.50)], [0.075, 0.045], 8)

    # Ivory tusks angle outward and upward, as in the photograph.
    for side in (-1, 1):
        _tube(
            I,
            [
                (side * 0.34, -2.17, 1.96),
                (side * 0.52, -2.38, 1.97),
                (side * 0.70, -2.54, 2.04),
                (side * 0.81, -2.62, 2.12),
            ],
            [0.12, 0.09, 0.055, 0.012],
            12,
        )
        # Eye with tiny gold surround.
        _sphere(E, (side * 0.30, -2.115, 2.55), (0.075, 0.035, 0.055), 5, 10)
        _disc(G, (side * 0.30, -2.085, 2.55), 0.105, 0.025, 12)
        _sphere(E, (side * 0.30, -2.11, 2.55), (0.06, 0.025, 0.044), 5, 10)

    # Gold-and-red cap, brow band, pendant discs and chest harness.
    _sphere(G, (0, -1.72, 2.90), (0.58, 0.45, 0.27), 6, 16)
    _tube(R, [(-0.48, -2.06, 2.67), (0, -2.13, 2.82), (0.48, -2.06, 2.67)], [0.105, 0.105, 0.105], 10)
    for side in (-1, 1):
        for j in range(4):
            _disc(G, (side * (0.14 + j * 0.10), -2.185, 2.73 - j * 0.025), 0.045, 0.025, 8)
        _tube(R, [(side * 0.70, -1.10, 2.30), (side * 0.94, -0.54, 1.75)], [0.10, 0.10], 9)
        for j in range(5):
            _sphere(G, (side * (0.72 + j * 0.05), -1.00 + j * 0.11, 2.20 - j * 0.11), (0.055, 0.055, 0.055), 4, 8)

    # Broad, pointed ceremonial saddle cloth with gold border and studs.
    cloth = [
        (-1.25, -1.02, 2.90),
        (1.25, -1.02, 2.90),
        (1.33, 0.98, 2.77),
        (0.82, 1.38, 2.30),
        (0, 1.50, 2.23),
        (-0.82, 1.38, 2.30),
        (-1.33, 0.98, 2.77),
    ]
    R.add(
        cloth + [(x, y, z - 0.055) for x, y, z in cloth],
        [tuple(range(7)), tuple(reversed(range(7, 14)))]
        + [(i, (i + 1) % 7, 7 + (i + 1) % 7, 7 + i) for i in range(7)],
    )
    border = [
        (-1.21, -1.06, 2.93),
        (1.21, -1.06, 2.93),
        (1.29, 0.95, 2.80),
        (0.79, 1.34, 2.34),
        (0, 1.45, 2.27),
        (-0.79, 1.34, 2.34),
        (-1.29, 0.95, 2.80),
    ]
    _tube(G, border + [border[0]], [0.055] * 8, 8)
    for side in (-1, 1):
        for j in range(6):
            _sphere(G, (side * 1.22, -0.65 + j * 0.31, 2.92 - j * 0.095), (0.045, 0.045, 0.045), 4, 8)

    # Relic howdah. The real memorial has a blue square base and high gilded
    # Lanna-style stepped spire rather than a rider's seat.
    _box(G, (0, 0.18, 3.00), (1.52, 1.45, 0.16))
    _box(B, (0, 0.18, 3.26), (1.27, 1.20, 0.42))
    _box(G, (0, 0.18, 3.50), (1.38, 1.31, 0.10))
    _tube(
        G,
        [
            (0, 0.18, 3.52),
            (0, 0.18, 3.68),
            (0, 0.18, 3.84),
            (0, 0.18, 3.99),
            (0, 0.18, 4.12),
            (0, 0.18, 4.25),
            (0, 0.18, 4.39),
        ],
        [0.47, 0.39, 0.32, 0.25, 0.18, 0.10, 0.025],
        16,
    )

    # Tail, ending in a dark-gold tassel so the rear silhouette stays legible.
    _tube(W, [(0, 1.70, 2.28), (0, 2.02, 1.85), (0, 2.16, 1.29)], [0.10, 0.075, 0.045], 10)
    _sphere(G, (0, 2.16, 1.18), (0.16, 0.14, 0.25), 6, 10)

    # Two long flower garlands hang from the tusks. Beads are deliberately
    # chunky so they remain readable from the visitor path.
    for side in (-1, 1):
        x = side * 0.68
        for j in range(12):
            y = -2.57
            z = 1.96 - j * 0.10
            target = (P, F, V)[j % 3]
            _sphere(target, (x, y, z), (0.055, 0.055, 0.065), 4, 8)
        _sphere(P, (x, -2.57, 0.73), (0.15, 0.12, 0.14), 5, 10)

    objects = []
    for material, mesh in meshes.items():
        if not mesh.v:
            continue
        obj = kit.obj(
            "Elephant_" + material.name,
            _transform(mesh.v, origin, angle),
            mesh.f,
            material,
            smooth=material not in (stone, blue),
        )
        objects.append(obj)
    return objects
