"""Procedural old riverside rain tree for the Ping zone.

The game tree and its Beauty crown use the same origin and can be copied as a
pair.  The broad, tiered crown is based on mature rain trees, while the flared
base and a few hanging roots give it the age of the great riverside trees.
"""

import math
import random



def _add(a, b):
    return tuple(a[i] + b[i] for i in range(3))


def _sub(a, b):
    return tuple(a[i] - b[i] for i in range(3))


def _mul(a, s):
    return tuple(x * s for x in a)


def _dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def _cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _unit(a):
    length = math.sqrt(max(_dot(a, a), 1.0e-12))
    return _mul(a, 1.0 / length)


def _tube(verts, faces, mats, start, end, r0, r1, material, sides=7):
    """Add one crooked-branch segment, with softly irregular end rings."""
    direction = _unit(_sub(end, start))
    reference = (0.0, 0.0, 1.0) if abs(direction[2]) < 0.82 else (1.0, 0.0, 0.0)
    axis_u = _unit(_cross(direction, reference))
    axis_v = _cross(direction, axis_u)
    base = len(verts)
    for point, radius, phase in ((start, r0, 0.0), (end, r1, 0.23)):
        for i in range(sides):
            angle = 2.0 * math.pi * i / sides + phase
            ripple = 1.0 + 0.08 * math.sin(i * 2.7 + point[2])
            offset = _add(_mul(axis_u, math.cos(angle) * radius * ripple),
                          _mul(axis_v, math.sin(angle) * radius * ripple))
            verts.append(_add(point, offset))
    for i in range(sides):
        faces.append((base + i, base + (i + 1) % sides,
                      base + sides + (i + 1) % sides, base + sides + i))
        mats.append(material)
    faces.extend((tuple(base + i for i in reversed(range(sides))),
                  tuple(base + sides + i for i in range(sides))))
    mats.extend((material, material))


def _leaf(verts, faces, mats, center, length, width, heading, tilt, material,
          folded=True):
    """Add an individual pointed, gently folded compound-leaf silhouette."""
    axis = _unit((math.cos(heading), math.sin(heading), tilt))
    side = _unit((-math.sin(heading), math.cos(heading), 0.18 * math.sin(tilt * 4.0)))
    normal = _unit(_cross(side, axis))
    base = len(verts)
    root = _add(center, _mul(axis, -length * 0.48))
    tip = _add(center, _mul(axis, length * 0.52))
    left = _add(center, _mul(side, width))
    right = _add(center, _mul(side, -width))
    if folded:
        ridge = _add(center, _mul(normal, width * 0.22))
        verts.extend((root, left, tip, right, ridge))
        faces.extend(((base, base + 1, base + 4), (base + 1, base + 2, base + 4),
                      (base + 2, base + 3, base + 4), (base + 3, base, base + 4)))
        mats.extend((material,) * 4)
    else:
        verts.extend((root, left, tip, right))
        faces.extend(((base, base + 1, base + 2), (base, base + 2, base + 3)))
        mats.extend((material,) * 2)


def _buttress(verts, faces, mats, angle, reach, height, material):
    """Add a tapered, triangular root flare that visibly grips the bank."""
    along = (math.cos(angle), math.sin(angle), 0.0)
    across = (-math.sin(angle), math.cos(angle), 0.0)
    root = _mul(along, reach)
    base = len(verts)
    verts.extend((
        _add(_mul(across, -0.24), (0.0, 0.0, 0.03)),
        _add(_mul(across, 0.24), (0.0, 0.0, 0.03)),
        _add(_mul(along, 0.16), (0.0, 0.0, height)),
        _add(root, _mul(across, -0.11)),
        _add(root, _mul(across, 0.11)),
        _add(_mul(along, reach * 0.82), (0.0, 0.0, 0.18)),
    ))
    faces.extend(((base, base + 1, base + 2), (base, base + 3, base + 4, base + 1),
                  (base, base + 2, base + 5, base + 3),
                  (base + 1, base + 4, base + 5, base + 2),
                  (base + 3, base + 5, base + 4)))
    mats.extend((material,) * 5)


def _canopy_point(rng, center, spread):
    """Point inside a flattened, irregular cloud rather than a solid ball."""
    while True:
        x, y, z = (rng.uniform(-1.0, 1.0) for _ in range(3))
        if x * x + y * y + z * z <= 1.0:
            break
    # Rain-tree foliage forms horizontal fans, with some clear windows to sky.
    z *= 0.72
    return (center[0] + x * spread[0], center[1] + y * spread[1],
            center[2] + z * spread[2])


def build(kit):
    """Return ``(game_tree, beauty_crown)`` at a shared local origin.

    The game tree is one draw-call-friendly mesh.  The Beauty object contains
    thousands of separate folded leaves and hairline twigs for close postcards.
    """
    bark = kit.mat('M_ping_rain_tree_bark', '#55402f', rough=.91, detail='wood')
    bark_dark = kit.mat('M_ping_rain_tree_bark_dark', '#342b24', rough=.94, detail='wood')
    moss = kit.mat('M_ping_rain_tree_moss', '#52633a', rough=.98, detail='stone')
    leaf_dark = kit.mat('LEAF_ping_rain_tree_dark', '#244429', rough=.82, detail='leaf')
    leaf_mid = kit.mat('LEAF_ping_rain_tree_mid', '#436c35', rough=.79, detail='leaf')
    leaf_sun = kit.mat('LEAF_ping_rain_tree_sun', '#789044', rough=.76, detail='leaf')
    materials = [bark, bark_dark, moss, leaf_dark, leaf_mid, leaf_sun]

    verts, faces, indices = [], [], []
    for i, angle in enumerate((0.1, 0.82, 1.53, 2.21, 2.94, 3.61, 4.38, 5.18)):
        _buttress(verts, faces, indices, angle, 1.45 + 0.28 * math.sin(i * 2.1),
                  1.25 + 0.22 * (i % 3), 2 if i in (1, 4, 6) else 0)

    # A visible S-bend in the trunk stops the silhouette reading as a pole.
    trunk = ((0.0, 0.0, 0.05), (0.18, -0.12, 1.8), (-0.14, 0.24, 3.7),
             (0.28, 0.05, 5.4), (0.08, -0.20, 6.8), (0.46, 0.04, 8.0))
    for i in range(len(trunk) - 1):
        _tube(verts, faces, indices, trunk[i], trunk[i + 1],
              0.83 - i * 0.105, 0.72 - i * 0.105, 0 if i < 3 else 1, sides=9)

    paths = (
        ((-0.05, 0.15, 4.5), (-1.8, 0.85, 6.2), (-4.1, 1.6, 7.7), (-6.4, 2.25, 8.6)),
        ((0.18, -0.02, 4.9), (2.1, -1.05, 6.5), (4.5, -2.0, 7.8), (6.3, -2.35, 8.7)),
        ((0.1, 0.0, 5.5), (1.5, 1.8, 7.1), (3.25, 3.65, 8.5), (4.8, 4.25, 9.25)),
        ((0.18, 0.02, 5.7), (-1.65, -1.8, 7.0), (-3.7, -3.25, 8.6), (-5.4, -3.85, 9.15)),
        ((0.3, 0.0, 6.35), (-0.8, 2.1, 8.0), (-1.3, 4.5, 9.7), (-1.5, 5.8, 10.15)),
        ((0.34, -0.1, 6.6), (1.15, -2.25, 8.4), (1.7, -4.4, 9.65), (2.0, -5.7, 10.1)),
        ((0.42, 0.04, 7.35), (-0.35, 0.4, 9.4), (0.4, 0.65, 11.2), (0.85, 0.5, 12.75)),
        ((0.35, 0.05, 7.2), (2.3, 0.4, 8.8), (4.65, 0.6, 9.7), (6.0, 0.85, 10.1)),
        ((0.2, 0.0, 7.05), (-2.1, -0.25, 8.6), (-4.25, -0.55, 9.55), (-5.8, -0.9, 10.0)),
    )
    tips = []
    for path_index, path in enumerate(paths):
        tips.append(path[-1])
        for j in range(len(path) - 1):
            r0 = 0.38 * (0.62 ** j) if path_index < 6 else 0.31 * (0.62 ** j)
            _tube(verts, faces, indices, path[j], path[j + 1], r0, r0 * 0.67,
                  0 if j == 0 else 1, sides=7 if j < 2 else 6)

    rng = random.Random(1117)
    fine_segments = []
    for tip_index, tip in enumerate(tips):
        for branch_index in range(8):
            theta = 2.0 * math.pi * branch_index / 8.0 + rng.uniform(-0.22, 0.22)
            lift = rng.uniform(0.05, 0.65)
            length = rng.uniform(0.9, 2.0)
            end = (tip[0] + math.cos(theta) * length,
                   tip[1] + math.sin(theta) * length,
                   min(12.95, tip[2] + lift * length))
            fine_segments.append((tip, end))
            _tube(verts, faces, indices, tip, end, 0.075, 0.022, 1, sides=5)

    cloud_centres = tips + [(-3.0, 0.2, 9.0), (3.0, -0.2, 9.1),
                            (0.0, 3.0, 10.0), (0.0, -3.0, 10.1), (0.5, 0.3, 11.7)]
    spreads = [(1.7, 1.55, 1.25) if i < 9 else (2.0, 1.7, 1.35)
               for i in range(len(cloud_centres))]
    for i in range(1050):
        cloud = rng.randrange(len(cloud_centres))
        point = _canopy_point(rng, cloud_centres[cloud], spreads[cloud])
        shade = 3 if point[2] < 9.0 else (5 if rng.random() < 0.24 else 4)
        _leaf(verts, faces, indices, point, rng.uniform(0.40, 0.74),
              rng.uniform(0.15, 0.29), rng.random() * math.tau,
              rng.uniform(-0.5, 0.5), shade, folded=False)

    # A few aerial roots and vines make the low-angle riverside view memorable.
    for i, (x, y, top, bottom) in enumerate(((-2.7, 1.2, 8.0, 1.2), (2.5, -1.4, 7.8, 2.2),
                                              (-4.0, -2.4, 8.7, 3.4), (1.4, 3.1, 9.0, 4.2))):
        last = (x, y, top)
        steps = 8
        for j in range(steps):
            z = top + (bottom - top) * (j + 1) / steps
            nxt = (x + 0.08 * math.sin(j * 1.7 + i),
                   y + 0.06 * math.cos(j * 1.4 + i), z)
            _tube(verts, faces, indices, last, nxt, 0.026, 0.018, 2, sides=4)
            last = nxt

    game_tree = kit.obj('PingOldRainTree', verts, (faces, indices), materials,
                        collection='Scene', smooth=True)

    # Beauty crown. Fine twigs and 8,400 folded leaflets remain one mesh.
    bverts, bfaces, bindices = [], [], []
    for start, end in fine_segments:
        _tube(bverts, bfaces, bindices, start, end, 0.028, 0.008, 1, sides=4)
        midpoint = _mul(_add(start, end), 0.5)
        side_end = (midpoint[0] + rng.uniform(-0.45, 0.45),
                    midpoint[1] + rng.uniform(-0.45, 0.45),
                    midpoint[2] + rng.uniform(-0.15, 0.35))
        _tube(bverts, bfaces, bindices, midpoint, side_end, 0.014, 0.004, 1, sides=4)
    for i in range(8400):
        cloud = rng.randrange(len(cloud_centres))
        point = _canopy_point(rng, cloud_centres[cloud], spreads[cloud])
        shade = 3 if point[2] < 8.9 else (5 if rng.random() < 0.29 else 4)
        _leaf(bverts, bfaces, bindices, point, rng.uniform(0.18, 0.38),
              rng.uniform(0.055, 0.13), rng.random() * math.tau,
              rng.uniform(-0.75, 0.75), shade, folded=True)
    beauty = kit.obj('BeautyRainTreeCrown', bverts, (bfaces, bindices), materials,
                     collection='Beauty', smooth=False)
    return game_tree, beauty
