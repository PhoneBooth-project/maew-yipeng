"""Traditional Ping River scorpion-tail cargo boat for the ping zone.

The returned object is one multi-material mesh centred at the waterline.  The
boat's long axis is local Y, with the raised scorpion stern at negative Y.
"""
import bpy


def build(kit):
    teak = kit.mat('M_boat_teak', '#55331f', rough=.72, detail='wood')
    teak_dark = kit.mat('M_boat_teak_dark', '#2c1b13', rough=.78, detail='wood')
    edge = kit.mat('M_boat_worn_edge', '#9b6840', rough=.62, detail='wood')
    bamboo = kit.mat('M_boat_bamboo', '#a89b58', rough=.82, detail='wood')
    weave = kit.mat('M_boat_woven_roof', '#8b7045', rough=.9, detail='wood')
    rope = kit.mat('M_boat_rope', '#9a7444', rough=.95, detail='cloth')
    bronze = kit.mat('M_boat_bronze', '#76522b', rough=.42, metal=.65, detail='metal')
    cargo = kit.mat('M_boat_cargo', '#765b39', rough=.86, detail='wood')
    pieces = []

    # Deep, square-ish cargo hull.  Both sheer and beam rise toward the ends,
    # preserving the open working deck seen in archival views.
    stations = [
        (-7.25, .10, .42, .62), (-6.75, .72, .70, .85),
        (-5.50, 1.12, .82, .88), (-3.50, 1.36, .86, .84),
        (0.00, 1.44, .88, .82), (3.50, 1.35, .84, .86),
        (5.50, 1.06, .76, .95), (6.70, .58, .58, 1.12),
        (7.25, .08, .28, 1.42),
    ]
    verts = []
    # Each station is keel, port chine, port sheer, starboard sheer, starboard chine.
    for y, beam, depth, sheer in stations:
        verts.extend([
            (0, y, -depth), (-beam * .78, y, -depth * .35),
            (-beam, y, sheer), (beam, y, sheer),
            (beam * .78, y, -depth * .35),
        ])
    faces = []
    for j in range(len(stations) - 1):
        a, b = j * 5, (j + 1) * 5
        faces += [
            (a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2),
            (a + 2, b + 2, b + 3, a + 3),
            (a + 3, b + 3, b + 4, a + 4), (a + 4, b + 4, b, a),
        ]
    pieces.append(kit.obj('Boat_hull', verts, faces, teak, smooth=True))

    # Gunwales, deck walkways, working platforms and visible ribs.
    for x in (-1.03, 1.03):
        pieces.append(kit.box('Boat_sidewalk', (.34, 8.9, .10), (x, -.05, .86), teak_dark, bevel=.025))
    pieces.append(kit.box('Boat_bow_deck', (1.55, 2.00, .12), (0, 5.95, 1.02), teak, bevel=.035))
    pieces.append(kit.box('Boat_stern_deck', (1.74, 1.65, .12), (0, -5.72, .98), teak, bevel=.035))
    for y in (-5.15, -4.0, -2.8, -1.6, -.4, .8, 2.0, 3.2, 4.4, 5.25):
        width = 2.52 if abs(y) < 4.5 else 2.05
        pieces.append(kit.box('Boat_rib', (width, .075, .12), (0, y, .75), edge, bevel=.018))

    # Curled scorpion tail. Three members make the historic upright stern read
    # strongly at postcard distance, while the lighter inner one suggests wear.
    def tube(name, points, radius, material):
        curve = bpy.data.curves.new(name, 'CURVE')
        curve.dimensions = '3D'
        curve.resolution_u = 2
        curve.bevel_depth = radius
        curve.bevel_resolution = 2
        spline = curve.splines.new('BEZIER')
        spline.bezier_points.add(len(points) - 1)
        for bp, co in zip(spline.bezier_points, points):
            bp.co = co
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
        obj = bpy.data.objects.new(name, curve)
        kit.coll('Scene').objects.link(obj)
        obj.data.materials.append(material)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target='MESH')
        obj.select_set(False)
        pieces.append(obj)
        return obj

    tail_path = [(0, -6.4, .86), (0, -6.95, 1.35), (0, -7.15, 2.35),
                 (0, -6.85, 3.50), (0, -6.23, 4.12), (0, -5.76, 3.82)]
    tube('Boat_scorpion_tail', tail_path, .17, teak_dark)
    tube('Boat_tail_wear', [(0, p[1] + .045, p[2] + .03) for p in tail_path[1:]], .055, edge)
    # Slender crest at the raised bow, useful for reading fore and aft.
    tube('Boat_bow_rise', [(0, 6.15, 1.0), (0, 6.8, 1.25), (0, 7.12, 1.82)], .10, teak_dark)

    # Arched bamboo cargo shelter with a woven two-layer roof and open sides.
    roof_y0, roof_y1 = -3.9, 3.65
    for y in (-3.9, -2.45, -1.0, .45, 1.9, 3.65):
        tube('Boat_canopy_hoop', [(-1.22, y, .92), (-1.22, y, 2.25),
             (0, y, 2.83), (1.22, y, 2.25), (1.22, y, .92)], .045, bamboo)
    for x, z in ((-1.22, 2.24), (1.22, 2.24), (0, 2.84)):
        pieces.append(kit.box('Boat_canopy_rail', (.075, roof_y1-roof_y0, .075),
                              (x, (roof_y0+roof_y1)/2, z), bamboo, bevel=.018))
    # Faceted roof panels follow the historic curved woven covering.
    roof_verts, roof_faces = [], []
    cross = [(-1.37, 2.17), (-.92, 2.63), (0, 2.91), (.92, 2.63), (1.37, 2.17)]
    for y in (roof_y0-.18, roof_y1+.18):
        roof_verts += [(x, y, z) for x, z in cross]
    for i in range(4):
        roof_faces.append((i, i+1, i+6, i+5))
    pieces.append(kit.obj('Boat_woven_canopy', roof_verts, roof_faces, weave))
    # Sliding upper rain panel, offset toward the stern like archival drawings.
    pieces.append(kit.box('Boat_sliding_roof', (1.72, 3.65, .07),
                          (0, -1.18, 2.94), weave, bevel=.035))

    # Trade cargo tells the boat's old purpose: tied bales, baskets and jars.
    for x, y, sx, sy in ((-.62, -2.55, .72, .86), (.34, -2.45, .82, .78),
                          (-.36, -.45, .92, 1.05), (.52, .68, .68, .82),
                          (-.55, 2.35, .76, .82)):
        pieces.append(kit.box('Boat_cargo_bale', (sx, sy, .56), (x, y, 1.12), cargo, bevel=.08))
        tube('Boat_bale_rope', [(x-sx*.48, y, 1.4), (x, y, 1.43), (x+sx*.48, y, 1.4)], .018, rope)
    for x, y in ((.69, -1.25), (-.73, 1.37)):
        pieces.append(kit.lathe('Boat_cargo_jar', [(.32, 0), (.39, .15), (.38, .46),
                          (.24, .62), (.18, .66)], bronze, loc=(x, y, .84), seg=12))

    # Pole and paddle secured along the starboard walkway.
    tube('Boat_punting_pole', [(1.18, -4.8, .96), (1.20, 5.55, .99)], .035, bamboo)
    blade = [(.95, 4.78, 1.06), (1.42, 4.78, 1.06), (1.34, 5.75, 1.06),
             (1.03, 5.75, 1.06)]
    pieces.append(kit.obj('Boat_paddle_blade', blade, [(0, 1, 2, 3)], teak_dark))

    boat = kit.join(pieces, 'ScorpionTailBoat')
    boat.location = (0, 0, 0)
    boat.rotation_euler = (0, 0, 0)
    # Stable integration metadata for the caller and later scene audits.
    boat['kind'] = 'scorpion_tail_cargo_boat'
    boat['dimensions_m'] = '2.9 x 14.5 x 5.0'
    boat['stern'] = '-Y'
    return boat
