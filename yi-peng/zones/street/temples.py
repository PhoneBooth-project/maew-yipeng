"""The two temple thresholds at the ends of Ratchadamnoen's market cut.

Only gates, boundary walls, and narrow courts are exported. The halls and
stupas sit on their surveyed footprints outside the cut and belong to the
picture-only Beauty batch. No sacred images are modelled.
"""

import math


TAU = math.tau


def _roof(frame, center, size, color, ridge='gold:#d2a03c', lift=0.0):
    """A deep Lanna gable roof with gently upturned lower corners."""
    x, y, z = center
    length, width, height = size
    lx, wy = length / 2, width / 2
    verts = [
        (-lx, -wy, 0), (lx, -wy, 0), (lx, wy, 0), (-lx, wy, 0),
        (-lx, 0, height), (lx, 0, height),
        (-lx, -wy, lift), (lx, -wy, lift), (lx, wy, lift), (-lx, wy, lift),
    ]
    faces = [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5),
             (6, 7, 5, 4), (8, 4, 5, 9)]
    frame.sub(x, y, z).mesh(color, verts, faces)
    frame.rod(ridge, (x - lx - .15, y, z + height + .03),
              (x + lx + .15, y, z + height + .03), .075, n=7)


def _chofah(frame, x, y, z, facing=1, scale=1):
    """Abstract upward chofah silhouette at a roof ridge end."""
    frame.rod('gold:#d8a83a', (x, y, z), (x + facing * .18 * scale, y, z + .55 * scale), .045 * scale, n=6)
    frame.rod('gold:#d8a83a', (x + facing * .18 * scale, y, z + .55 * scale),
              (x + facing * .06 * scale, y, z + .92 * scale), .035 * scale, n=6)
    frame.rod('gold:#d8a83a', (x + facing * .08 * scale, y, z + .72 * scale),
              (x + facing * .38 * scale, y, z + .82 * scale), .025 * scale, n=5)


def _naga(frame, start, end, scale=.22):
    """Low stylised naga balustrade, kept decorative and non-climbable."""
    x0, y0, z0 = start
    x1, y1, z1 = end
    segments = 7
    last = start
    for i in range(1, segments + 1):
        t = i / segments
        p = (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t,
             z0 + (z1 - z0) * t + math.sin(t * math.pi) * .12)
        frame.rod('base:naga_green', last, p, scale * (.72 - .25 * t), n=7)
        last = p
    frame.ball('gold:gold', end, (scale * .75, scale * .5, scale * .7), n=9, rings=5)
    frame.rod('gold:gold', (x1, y1, z1 + scale * .5),
              (x1 + .08, y1, z1 + scale * 1.2), scale * .09, n=5)


def _wall(frame, center, size, warm=False):
    base = 'base:#d9c9aa' if warm else 'base:#eee4d1'
    frame.box('stone:#8f877a', (center[0], center[1], center[2] + .12),
              (size[0] + .14, size[1] + .14, .24))
    frame.box(base, center, size)
    cap_size = (size[0] + .18, size[1] + .18, .16)
    frame.box('tile:#714333', (center[0], center[1], center[2] + size[2] / 2 + .08), cap_size)


def _gate(frame, x, y, west_facing=True, teak=False):
    """Ornate three-bay threshold. The middle 2.5m remains fully walkable."""
    wood = 'wood:#5c3825' if teak else 'base:#e8dcc7'
    edge = 'gold:#c99b32'
    for dy in (-2.05, 2.05):
        frame.box('stone:#81796e', (x, y + dy, .2), (.74, .9, .4))
        frame.box(wood, (x, y + dy, 1.75), (.62, .72, 3.1))
        frame.box(edge, (x, y + dy, 3.32), (.76, .86, .18))
        for z in (.65, 1.45, 2.25):
            frame.box(edge, (x - (.33 if west_facing else -.33), y + dy, z), (.08, .8, .08))
    # Carved lintel and nested roof tiers catch lantern light.
    frame.box(wood, (x, y, 3.13), (.66, 4.68, .45))
    for i, (z, span) in enumerate(((3.38, 5.25), (3.88, 4.35), (4.32, 3.3))):
        _roof(frame.sub(x, y, 0, math.pi / 2), (0, 0, z), (span, 1.35 - i * .16, .56),
              'tile:#74412e', edge, .08)
    frame.turn(edge, (x, y, 4.95), [(.3, 0), (.18, .2), (.09, .5), (0, .8)], n=10)
    # Gilt floral bosses make the gate read from kitten height.
    for dy in (-1.65, -.8, 0, .8, 1.65):
        frame.ball(edge, (x - (.38 if west_facing else -.38), y + dy, 3.08), (.11, .11, .08), n=7, rings=4)


def _court(frame, x0, x1, y0, y1, warm=False):
    color = 'stone:#aa9680' if warm else 'stone:#b8aa91'
    frame.box(color, ((x0 + x1) / 2, (y0 + y1) / 2, -.045), (x1 - x0, y1 - y0, .09))
    # Worn central flagstones lead the eye through the gate.
    for i in range(5):
        x = x0 + (i + .5) * (x1 - x0) / 5
        frame.box('stone:#c3b69d', (x, (y0 + y1) / 2, .012), ((x1 - x0) / 5 - .06, 2.15, .035), rot=(i % 2 - .5) * .012)
    frame.solid('FLOOR', ((x0 + x1) / 2, (y0 + y1) / 2, -.035), (x1 - x0, y1 - y0, .07))


def _samphao_hall(frame):
    """Picture-only white-and-gilt hall on surveyed footprint 110."""
    # Survey footprint runs x=135..159, y=.5..13. A long east-west nave.
    frame.box('stone:#a9a08f', (147.1, 6.8, .35), (24.6, 11.4, .7))
    for i in range(3):
        frame.box('base:#eee4d4', (147.1, 6.8, .8 + i * .34), (23.7 - i * .7, 10.6 - i * .65, .34))
    frame.box('base:#e3d4bc', (147.2, 6.8, 4.0), (22.0, 8.6, 5.9))
    # Repeated white columns and gold capitals.
    for x in (137.4, 141.2, 145, 148.8, 152.6, 156.4):
        for y in (2.1, 11.5):
            frame.turn('base:#eee7d8', (x, y, 1.12), [(.27, 0), (.34, .13), (.25, 2.8), (.35, 3.0)], n=10)
            frame.turn('gold:gold', (x, y, 4.05), [(.37, 0), (.29, .18), (.18, .34)], n=9)
    for tier, (z, length, width) in enumerate(((6.75, 24.9, 11.7), (8.15, 21.8, 9.6), (9.3, 17.8, 7.3))):
        _roof(frame, (147.1, 6.8, z), (length, width, 2.25 - tier * .25), 'tile:#773b2d', 'gold:#d8a43b', .14)
        _chofah(frame, 147.1 - length / 2, 6.8, z + 2.3 - tier * .25, -1, .85)
        _chofah(frame, 147.1 + length / 2, 6.8, z + 2.3 - tier * .25, 1, .85)
    # Gilt east and west gable tracery.
    for side in (-1, 1):
        gx = 147.1 + side * 11.08
        frame.poly('gold:#d5a437', [(gx, 2.8, 5.35), (gx, 10.8, 5.35), (gx, 6.8, 8.58)])
        for y in (4.2, 6.8, 9.4):
            frame.rod('gold:#b78328', (gx - side * .04, 6.8, 5.45), (gx - side * .04, y, 7.78), .05, n=6)
    # Threshold stairs and paired naga, leaving the center open.
    for i in range(4):
        frame.box('stone:#a89d8d', (134.9 - i * .32, 6.8, .14 + i * .14), (.7, 4.6 - i * .18, .28))
    _naga(frame, (133.3, 4.45, .2), (135.4, 4.85, .75), .2)
    _naga(frame, (133.3, 9.15, .2), (135.4, 8.75, .75), .2)


def _bell_chedi(frame, x, y, tall=18, white=False):
    """Octagonal stepped base, bell, rings and a needle finial."""
    stone = 'base:#ece2cf' if white else 'gold:#d0a13b'
    for i in range(5):
        r = (2.79 - i * .23) if white else 4.6 - i * .5
        frame.turn(stone, (x, y, i * .48), [(r, 0), (r, .4), (r - .15, .48)], n=8)
    z = 2.4
    shape=[(3.0,0),(3.35,.5),(3.05,1.0),(2.6,1.7),(2.1,3.2),(1.45,4.3),(.75,4.9)]
    frame.turn('gold:#d3a336', (x, y, z), [(r*(.74 if white else 1),h) for r,h in shape], n=16)
    z += 4.9
    # Harmika and graduated umbrella rings.
    frame.turn('gold:#e0b44d', (x, y, z), [(.8, 0), (.9, .45), (.65, .8)], n=12)
    frame.rod('gold:gold', (x,y,z+.7), (x,y,z+4.6), .145, n=10)
    for i in range(8):
        radius = .82 - i * .075
        frame.turn('gold:#c99931', (x, y, z + .75 + i * .48), [(radius, 0), (radius * .7, .15), (radius * .52, .27)], n=12)
    top = z + 4.45
    frame.rod('gold:#d9aa3c', (x, y, top), (x, y, tall - .5), .11, n=8)
    frame.turn('gold:#e3b954', (x, y, tall - .65), [(.3, 0), (.2, .35), (0, .65)], n=10)
    for a in range(0, 360, 45):
        q = math.radians(a)
        frame.rod('gold:#e5bd58', (x, y, tall - .6),
                  (x + math.cos(q) * .42, y + math.sin(q) * .42, tall - .25), .025, n=5)


def _phantao_hall(frame):
    """Picture-only teak viharn on surveyed footprint 193."""
    # Footprint is x=-163..-132 and y=-41..-25, long east-west.
    frame.box('stone:#897f70', (-147.4, -32.8, .4), (31.8, 15.4, .8))
    for i in range(4):
        frame.box('stone:#b8a78a', (-147.3 + i * .24, -32.8, .85 + i * .28), (30.6 - i * .5, 14.4 - i * .5, .28))
    frame.box('wood:#493024', (-147.7, -32.8, 4.2), (28.7, 12.3, 6.3))
    # Massive teak posts and panels, with gold bosses instead of sacred figures.
    for x in (-160.2, -156, -151.8, -147.6, -143.4, -139.2, -135):
        for y in (-38.3, -27.3):
            frame.turn('wood:#33221a', (x, y, 1.16), [(.3, 0), (.38, .12), (.29, 5.9), (.42, 6.12)], n=10)
            frame.turn('gold:#b9882b', (x, y, 7.12), [(.43, 0), (.34, .22), (.18, .4)], n=9)
    for x in (-157.9, -153.7, -149.5, -145.3, -141.1, -136.9):
        for y in (-38.42, -27.18):
            frame.box('wood:#6b4028', (x, y, 4.0), (3.65, .18, 5.25))
            for z in (2.1, 3.45, 4.8, 6.15):
                frame.rod('gold:#a97827', (x - 1.55, y - .12, z), (x + 1.55, y - .12, z), .035, n=5)
    for tier, (z, length, width) in enumerate(((7.55, 33.2, 16.8), (9.15, 28.8, 13.4), (10.55, 23.6, 9.9))):
        _roof(frame, (-147.7, -32.8, z), (length, width, 2.7 - tier * .3), 'tile:#563629', 'gold:#c99832', .16)
        _chofah(frame, -147.7 - length / 2, -32.8, z + 2.72 - tier * .3, -1, 1.05)
        _chofah(frame, -147.7 + length / 2, -32.8, z + 2.72 - tier * .3, 1, 1.05)
    # Ornate east-facing gable and open, lantern-ready porch.
    gx = -133.25
    frame.poly('gold:#c89832', [(gx, -38.2, 6.45), (gx, -27.4, 6.45), (gx, -32.8, 10.18)])
    for y in (-36.5, -34.7, -32.8, -30.9, -29.1):
        frame.rod('gold:#9b6e24', (gx + .08, -32.8, 6.55), (gx + .08, y, 9.45), .055, n=6)
    for i in range(4):
        frame.box('stone:#978c7d', (-132.2 + i * .31, -32.8, .15 + i * .15), (.65, 5.5 - i * .18, .3))
    _naga(frame, (-130.6, -35.55, .2), (-132.8, -35.2, .88), .23)
    _naga(frame, (-130.6, -30.05, .2), (-132.8, -30.4, .88), .23)


def temples(world, beauty, site=None):
    """Build exported threshold courts plus complete picture-only compounds."""
    # East, Wat Samphao. Keep Ratchadamnoen south of y=-8 and the vertical
    # Ratchapakhinai carriageway west of x=123.3 unobstructed.
    _court(world, 123.45, 127.85, 3.2, 10.8)
    _wall(world, (127.55, -1.9, 1.0), (.5, 9.8, 2.0))
    _wall(world, (127.55, 17.4, 1.0), (.5, 13.0, 2.0))
    _wall(world, (125.55, 23.6, 1.0), (4.45, .5, 2.0))
    _wall(world, (125.55, -7.65, 1.0), (4.45, .5, 2.0))
    _gate(world, 124.0, 7.0, west_facing=True, teak=False)
    world.solid('WALL', (127.55, -1.9, 1.0), (.5, 9.8, 2.0))
    world.solid('WALL', (127.55, 17.4, 1.0), (.5, 13.0, 2.0))
    world.solid('WALL', (125.55, 23.6, 1.0), (4.45, .5, 2.0))
    world.solid('WALL', (125.55, -7.65, 1.0), (4.45, .5, 2.0))
    for y in (4.95, 9.05):
        world.solid('WALL', (124.0, y, 1.65), (.74, .9, 3.3))

    # West, Wat Phan Tao. The compound stays west of Phra Pok Klao's edge.
    _court(world, -127.85, -123.85, -36.2, -27.8, warm=True)
    _wall(world, (-127.55, -40.0, 1.0), (.5, 7.6, 2.0), warm=True)
    _wall(world, (-127.55, -25.0, 1.0), (.5, 5.8, 2.0), warm=True)
    _wall(world, (-125.75, -43.6, 1.0), (4.1, .5, 2.0), warm=True)
    _wall(world, (-125.75, -22.4, 1.0), (4.1, .5, 2.0), warm=True)
    _gate(world, -124.4, -32.0, west_facing=False, teak=True)
    world.solid('WALL', (-127.55, -40.0, 1.0), (.5, 7.6, 2.0))
    world.solid('WALL', (-127.55, -25.0, 1.0), (.5, 5.8, 2.0))
    world.solid('WALL', (-125.75, -43.6, 1.0), (4.1, .5, 2.0))
    world.solid('WALL', (-125.75, -22.4, 1.0), (4.1, .5, 2.0))
    for y in (-34.05, -29.95):
        world.solid('WALL', (-124.4, y, 1.65), (.74, .9, 3.3))

    # Complete compounds extend outside the cut only in the Beauty collection.
    _samphao_hall(beauty)
    # Survey polygon 111 is a little under six metres wide.
    _bell_chedi(beauty, 131.97, 7.54, tall=18.5, white=True)
    _phantao_hall(beauty)
    _bell_chedi(beauty, -172.0, -35.1, tall=28.0, white=False)
