"""Plan-faithful Ratchadamnoen houses and shop fronts.

Visual references checked before modelling:
https://en.wikivoyage.org/wiki/Chiang_Mai
https://www.openstreetmap.org/#map=19/18.7881/98.9892
https://www.google.com/maps/search/Ratchadamnoen+Road+Chiang+Mai

The references show a fine-grained street edge rather than one continuous block:
low plaster shops, dark timber upper storeys, tile and corrugated awnings, narrow
shutters, balconies, potted greenery and glimpses through small side gaps.  The
OSM/Overture footprints and measured heights in ``site.json`` remain authoritative.
"""

import math
import random

import kit


ROAD_SLOPE = -0.108
ROAD_INTERCEPT = -0.55


def _clip_polygon(points, cut):
    """Sutherland-Hodgman clip so boundary lots stay inside the owned cut."""
    x0, y0, x1, y1 = cut

    def edge(poly, inside, cross):
        if not poly:
            return []
        out = []
        previous = poly[-1]
        previous_inside = inside(previous)
        for current in poly:
            current_inside = inside(current)
            if current_inside != previous_inside:
                out.append(cross(previous, current))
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

    poly = list(points)
    poly = edge(poly, lambda p: p[0] >= x0, lambda a, b: cross_x(a, b, x0))
    poly = edge(poly, lambda p: p[0] <= x1, lambda a, b: cross_x(a, b, x1))
    poly = edge(poly, lambda p: p[1] >= y0, lambda a, b: cross_y(a, b, y0))
    return edge(poly, lambda p: p[1] <= y1, lambda a, b: cross_y(a, b, y1))


def _centroid(points):
    return (sum(p[0] for p in points) / len(points),
            sum(p[1] for p in points) / len(points))


def _front_frame(points):
    """Return midpoint, street-facing edge angle, width and inward depth."""
    cx, cy = _centroid(points)
    candidates = []
    for a, b in zip(points, points[1:] + points[:1]):
        mx, my = (a[0] + b[0]) * .5, (a[1] + b[1]) * .5
        dx, dy = b[0] - a[0], b[1] - a[1]
        width = math.hypot(dx, dy)
        street_distance = abs(my - (ROAD_INTERCEPT + ROAD_SLOPE * mx))
        candidates.append((street_distance, -width, a, b))
    _, _, a, b = min(candidates)
    dx, dy = b[0] - a[0], b[1] - a[1]
    width = math.hypot(dx, dy)
    mx, my = (a[0] + b[0]) * .5, (a[1] + b[1]) * .5
    # Local +Y points into the building. Reverse X when the left normal points out.
    nx, ny = -dy / width, dx / width
    if nx * (cx - mx) + ny * (cy - my) < 0:
        dx, dy = -dx, -dy
        nx, ny = -nx, -ny
    angle = math.atan2(dy, dx)
    depth = max(0.8, max(nx * (x - mx) + ny * (y - my) for x, y in points))
    return mx, my, angle, width, depth


def _wall_shell(world, points, eave, lower, upper, plinth):
    for a, b in zip(points, points[1:] + points[:1]):
        world.poly(plinth, [(a[0], a[1], 0), (b[0], b[1], 0),
                            (b[0], b[1], .24), (a[0], a[1], .24)])
        world.poly(lower, [(a[0], a[1], .22), (b[0], b[1], .22),
                           (b[0], b[1], min(3.05, eave)),
                           (a[0], a[1], min(3.05, eave))])
        if eave > 3.05:
            world.poly(upper, [(a[0], a[1], 3.03), (b[0], b[1], 3.03),
                               (b[0], b[1], eave), (a[0], a[1], eave)])


def _flat_roof(world, points, h, color):
    world.poly(color, [(x, y, h) for x, y in points])
    # A flush fascia gives the roof a readable edge without pushing boundary
    # lots outside their measured plan footprint.
    for a, b in zip(points, points[1:] + points[:1]):
        world.poly(color, [(a[0], a[1], h - .18), (b[0], b[1], h - .18),
                           (b[0], b[1], h), (a[0], a[1], h)])


def _gable_roof(world, frame, eave, total_h, color, gable_color, seed):
    mx, my, angle, width, depth = frame
    roof = world.sub(mx, my, 0, angle)
    over = .38
    ridge = max(.42, total_h - eave)
    # Broad hand-laid roof planes, plus uneven battens that catch lantern light.
    roof.poly(color, [(-width / 2 - over, -.25, eave),
                      (width / 2 + over, -.25, eave),
                      (width / 2 + over, depth / 2, eave + ridge),
                      (-width / 2 - over, depth / 2, eave + ridge)])
    roof.poly(color, [(-width / 2 - over, depth + .25, eave),
                      (-width / 2 - over, depth / 2, eave + ridge),
                      (width / 2 + over, depth / 2, eave + ridge),
                      (width / 2 + over, depth + .25, eave)])
    # Close both roof ends.  A dark bargeboard follows each triangle so the
    # silhouette reads cleanly from kitten height instead of exposing a hole.
    for x in (-width / 2, width / 2):
        roof.poly(gable_color, [(x, 0, eave), (x, depth, eave),
                                (x, depth / 2, eave + ridge)])
        roof.rod('wood:teak_dark', (x, 0, eave + .02),
                 (x, depth / 2, eave + ridge + .02), .045, n=5)
        roof.rod('wood:teak_dark', (x, depth / 2, eave + ridge + .02),
                 (x, depth, eave + .02), .045, n=5)
    rng = random.Random(seed + 710)
    for i in range(1, 6):
        y = depth * i / 6
        z = eave + ridge * (1 - abs(2 * y / depth - 1))
        roof.box('tile:roof_old' if i % 2 else color,
                 (rng.uniform(-.04, .04), y, z + .025),
                 (width + .7, .055, .055), 0)


def _door(frame, x, width, wood, seed, open_door=False):
    z = 1.23
    if open_door:
        # Recessed warm doorway and a door leaf turned aside leave an alley glimpse.
        frame.box('#211b19', (x, -.055, z), (width, .08, 2.46), 0)
        frame.box(wood, (x - width * .43, -.2, z), (.09, .45, 2.38), -.22)
        frame.box('window:#ef9b50', (x, .03, 1.16), (width * .66, .025, 2.18), 0)
    else:
        frame.box(wood, (x, -.075, z), (width, .10, 2.46), 0)
        for k in (-.32, 0, .32):
            frame.box('wood:teak_dark', (x + width * k, -.14, z), (.035, .025, 2.28), 0)


def _window(frame, x, z, width, style, seed):
    frame.box('wood:teak_dark', (x, -.06, z), (width + .18, .11, 1.25), 0)
    frame.box('window:#efae64', (x, -.125, z), (width, .045, 1.08), 0)
    if style == 0:  # paired timber shutters
        frame.box('wood:teak', (x - width * .58, -.18, z), (width * .38, .06, 1.13), -.07)
        frame.box('wood:teak', (x + width * .58, -.18, z), (width * .38, .06, 1.13), .07)
        for yy in (-.30, -.10, .10, .30):
            frame.box('wood:teak_dark', (x - width * .58, -.22, z + yy),
                      (width * .32, .025, .035), 0)
            frame.box('wood:teak_dark', (x + width * .58, -.22, z + yy),
                      (width * .32, .025, .035), 0)
    else:  # metal-framed 1960s panes
        frame.box('metal:#485057', (x, -.18, z), (.035, .035, 1.02), 0)
        frame.box('metal:#485057', (x, -.18, z), (width * .92, .035, .035), 0)


def _awning(frame, width, eave_z, cloth, deep=.75):
    z0 = min(eave_z - .12, 2.85)
    frame.poly(cloth, [(-width / 2, -.07, z0), (width / 2, -.07, z0),
                       (width / 2, -deep, z0 - .32), (-width / 2, -deep, z0 - .32)])
    for x in (-width / 2, width / 2):
        frame.rod('metal:#4a4643', (x, -.04, z0), (x, -deep, z0 - .32), .025, n=5)
    # A slightly ragged row of valance tabs.
    tabs = max(3, min(9, int(width / .65)))
    for i in range(tabs):
        x0 = -width / 2 + width * i / tabs
        x1 = -width / 2 + width * (i + .82) / tabs
        frame.poly(cloth, [(x0, -deep, z0 - .31), (x1, -deep, z0 - .31),
                           (x1, -deep, z0 - .54), (x0, -deep, z0 - .48)])


def _balcony(frame, width, z, eave, seed):
    frame.box('wood:teak_dark', (0, -.34, z), (width, .68, .12), 0)
    rail_z = z + .58
    frame.rod('wood:teak', (-width / 2, -.65, rail_z),
              (width / 2, -.65, rail_z), .045, n=5)
    for i in range(max(3, int(width / .58)) + 1):
        x = -width / 2 + width * i / max(3, int(width / .58))
        frame.rod('wood:teak', (x, -.65, z + .09), (x, -.65, z + 1.02), .027, n=5)
    # Wall brackets carry the deck, while corner posts meet the eave above.
    for x in (-width * .38, width * .38):
        frame.rod('wood:teak_dark', (x, -.57, z - .02),
                  (x, -.03, z - .68), .055, n=5)
    for x in (-width / 2 + .08, width / 2 - .08):
        frame.rod('wood:teak_dark', (x, -.59, z + .06),
                  (x, -.59, max(z + .3, eave - .08)), .055, n=5)


def _pot(frame, x, y, seed, tall=False):
    rng = random.Random(seed)
    frame.turn('plaster:#945a3d', (x, y, 0),
               [(0, 0), (.22, .03), (.25, .13), (.19, .42), (.25, .45)], n=8)
    height = 1.35 if tall else .72
    frame.rod('wood:bark', (x, y, .42), (x, y, height), .035, n=5)
    for i in range(4 if tall else 3):
        a = i * 2.399 + rng.random() * .4
        r = .22 if tall else .17
        frame.ball('leaf:leaf' if i % 2 else 'leaf:leaf_light',
                   (x + r * math.cos(a), y + r * math.sin(a), height - .12 + .15 * i),
                   (.24, .17, .19), n=6, rings=3)


def _decorate_front(world, frame_data, h, eave, style, index, close_to_road):
    mx, my, angle, width, depth = frame_data
    f = world.sub(mx, my, 0, angle)
    rng = random.Random(9049 + index)
    usable = max(2.0, width - .65)
    open_alley = index in (151, 163)
    bay_count = max(2, min(8, int(round(usable / 2.0))))
    bay_width = usable / bay_count
    bays = [-usable / 2 + (i + .5) * bay_width for i in range(bay_count)]
    door_slot = (index * 3) % bay_count
    door_w = min(1.36, bay_width * .72)
    door_x = bays[door_slot]
    _door(f, door_x, door_w, 'wood:teak_dark' if style == 0 else '#59483c', index, open_alley)

    # Narrow, repeated bays are characteristic of the long shop fronts.  Their
    # slightly different shutter positions keep a wide building from reading as
    # a blank box with two token windows.
    window_width = min(1.26, bay_width * .60)
    for j, x in enumerate(bays):
        if j != door_slot:
            _window(f, x, 1.55, window_width, style, index + j)
            if style != 1:
                f.box('wood:teak_dark', (x, -.115, .60),
                      (window_width + .12, .055, .48), 0)
        if h > 5.45:
            _window(f, x + rng.uniform(-.12, .12), 4.15,
                    min(1.18, bay_width * .58), 0 if style != 1 else 1, index + 20 + j)

    # Pilasters, a floor band and small sill blocks articulate each shop bay.
    trim = 'wood:teak_dark' if style != 1 else 'plaster:#a88f76'
    for i in range(1, bay_count):
        x = -usable / 2 + i * bay_width
        f.box(trim, (x, -.075, 1.55), (.07, .07, 2.72), 0)
    f.box(trim, (0, -.075, .28), (usable, .07, .12), 0)
    if h > 5.45:
        f.box(trim, (0, -.075, 3.08), (usable, .08, .14), 0)

    if h > 5.7 and width > 5.0 and style != 1:
        _balcony(f, min(width - .9, 4.8), 3.18, eave, index)

    cloths = ('cloth:#b96c46', 'cloth:#d6a262', 'cloth:#71869a', 'cloth:#87624c')
    if style != 2 or index % 2:
        # The two alley houses get short awnings so the passage stays legible.
        _awning(f, min(width - .45, 5.8), min(3.15, h - .65),
                cloths[index % len(cloths)], deep=.44 if open_alley else .72)

    # Downpipe, meter box, sill clutter and a hanging planter tell small stories.
    pipe_x = width * (.43 if index % 2 else -.43)
    pipe_top = min(h - .5, 4.9)
    pipe_turn = pipe_x - (.42 if index % 2 else -.42)
    f.rod('metal:#575553', (pipe_x, -.08, .16), (pipe_x, -.08, pipe_top), .035, n=5)
    f.rod('metal:#575553', (pipe_x, -.08, pipe_top), (pipe_turn, -.08, pipe_top), .035, n=5)
    f.rod('metal:#575553', (pipe_turn, -.08, pipe_top),
          (pipe_turn, -.22, pipe_top + .18), .035, n=5)
    for z in (.7, 1.8, 3.0, pipe_top - .3):
        if z < pipe_top:
            f.box('metal:#474543', (pipe_x, -.125, z), (.15, .045, .055), 0)
    f.box('metal:#6c6961', (pipe_x - .18, -.13, 1.48), (.27, .12, .38), 0)
    if not close_to_road and width > 4.4:
        _pot(f, -width * .34, -.56, index * 4 + 1, tall=style == 2)
        _pot(f, width * .35, -.49, index * 4 + 2, tall=False)


def houses(world, site, skip=()):
    """Build every inside plan house except caller-owned surprise/temple indices.

    ``world`` is the zone mesh batcher.  All walls follow the supplied outline,
    while collision uses a conservative street-aligned bounding box.  The return
    value is the number of houses built, useful in the caller's build log.
    """
    skip = set(skip)
    made = 0
    lower_palette = ('plaster:#d9cbb3', 'plaster:#c7b59d', 'plaster:#e3d6bd',
                     'plaster:#bda78e', 'wood:teak')
    upper_palette = ('wood:teak', 'plaster:#d7c7ab', 'wood:teak_red',
                     'plaster:#c9baa3', 'wood:teak_dark')
    roof_palette = ('tile:roof_old', 'tile:#784c3d', 'tile:#5e5047', 'metal:#675f58')

    for index, building in enumerate(site['buildings']):
        if not building.get('inside') or index in skip:
            continue
        original = [tuple(p) for p in building['outline']]
        points = _clip_polygon(original, site['cut'])
        if len(points) < 3:
            continue
        h = float(building['height'])
        frame = _front_frame(points)
        mx, my, angle, width, depth = frame
        style = index % 3  # 0 timber shop, 1 post-war plaster, 2 teak garden house
        x0, y0, x1, y1 = site['cut']
        clipped = any(x < x0 or x > x1 or y < y0 or y > y1 for x, y in original)
        boundary_margin = min(min(x - x0, x1 - x, y - y0, y1 - y) for x, y in points)
        pitched = style != 1 and len(points) == 4 and not clipped and boundary_margin > .5
        eave = max(2.85, h - .72) if pitched else h
        lower = lower_palette[index % len(lower_palette)]
        upper = upper_palette[(index * 3) % len(upper_palette)]
        roof = roof_palette[(index * 5) % len(roof_palette)]
        _wall_shell(world, points, eave, lower, upper, 'stone:#8e7563')

        if pitched:
            _gable_roof(world, frame, eave, h, roof, upper, index)
        else:
            _flat_roof(world, points, h, roof)

        street_y = ROAD_INTERCEPT + ROAD_SLOPE * mx
        close_to_road = abs(my - street_y) < 8.0
        if index != 152:  # shared party wall behind the open workshop
            _decorate_front(world, frame, h, eave, style, index, close_to_road)

        # Conservative bulk and walkable roof collider.  Boundary-clipped lots
        # use an inset axis-aligned box so collision cannot leak outside the cut.
        # Interior lots follow their frontage.  House 163 receives extra inset
        # at the planned landing so its road-side passage remains unambiguous.
        collider_inset = .42 if index == 163 else .18
        if clipped:
            px0, px1 = min(p[0] for p in points), max(p[0] for p in points)
            py0, py1 = min(p[1] for p in points), max(p[1] for p in points)
            edge_inset = .12
            inward_x, inward_y = (px0 + px1) * .5, (py0 + py1) * .5
            collider_width = max(.7, px1 - px0 - edge_inset * 2)
            collider_depth = max(.7, py1 - py0 - edge_inset * 2)
            collider_angle = 0
        else:
            inward_x = mx - math.sin(angle) * (depth * .5 + collider_inset * .25)
            inward_y = my + math.cos(angle) * (depth * .5 + collider_inset * .25)
            collider_width = max(.7, width - collider_inset)
            collider_depth = max(.7, depth - collider_inset)
            collider_angle = angle
        floor_top = eave if pitched else h
        wall_height = max(.5, floor_top - .16)
        kit.collide('WALL', (collider_width, collider_depth, wall_height),
                    (inward_x, inward_y, wall_height * .5), rot=(0, 0, collider_angle))
        kit.collide('FLOOR', (collider_width, collider_depth, .16),
                    (inward_x, inward_y, floor_top - .08), rot=(0, 0, collider_angle))
        made += 1
    return made
