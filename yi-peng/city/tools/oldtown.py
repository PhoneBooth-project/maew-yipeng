"""The streets of the old town as they are today: carriageways, footpaths, kerbs, paint on the road, crossings, signals, yards and town walls.

  uv run --no-project --with shapely --with numpy python -I city/tools/oldtown.py OSM.json CITY_FOLDER world.json OUT.json

OSM.json     an answer of the Overpass API with everything in and around the moat (query in city/tools/README.md)
CITY_FOLDER  city.json and buildings.bin as clear-streets.py leaves them
world.json   the modelled places: their rectangles stay empty, they have a ground of their own
Writes one file that game/oldtown.js turns into meshes. All lengths in centimetres, every ring and line as [x, z, dx, dz, dx, dz ...].
Data (c) OpenStreetMap contributors, ODbL. Widths of footpaths and the colours of the kerbs are not in the map: they follow the rule of the road
(red and white near corners, yellow and white along the moat) and are marked as assumed in the README."""
import collections, json, math, os, sys
import numpy as np
from shapely import set_precision
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from citydata import flat, read_houses, usual

osm_file, folder, world_file, out = sys.argv[1:5]
E = json.load(open(osm_file)); STAMP = E['osm3s']['timestamp_osm_base']; E = E['elements']
city, houses, world = json.load(open(os.path.join(folder, 'city.json'))), read_houses(os.path.join(folder, 'buildings.bin')), json.load(open(world_file))
AREA = box(-985, -985, 1000, 965); TILE = 250
cuts, whole, own, floors = [], [], [], []
for z in world.values():
    (x, y) = z['at']; rects = lambda key: [box(x + l, y - t, x + r, y - b) for l, b, r, t in key]
    # A place with an `own` list keeps only those pieces for itself: the ground of the town runs through the rest, and under it.
    whole += rects([z['cut']]); own += rects(z.get('own', [])); floors += [Polygon([(x + a, y - b) for a, b in ring]).buffer(0) for ring in z.get('floor', [])]; cuts += [] if 'own' in z else rects([z['cut']])
cuts.append(box(62, -258, 199.5, -171.5))   # the square of the Three Kings, see game/scenery.js
CUTS = unary_union(cuts); FIELD = AREA.difference(CUTS)
WHOLE, OWN, FLOORS = unary_union(whole + cuts), unary_union(own), unary_union(floors)   # paved by the place itself
BUSY = unary_union([LineString(z['busy']).buffer(z['busy_width'], cap_style=2) for z in world.values() if 'busy' in z])   # stalls stand here
tags = lambda e: e.get('tags') or {}
line = lambda e: [flat(g['lon'], g['lat']) for g in e['geometry']]
at = lambda e: flat(e['lon'], e['lat'])
polygons = lambda g: [k for k in (g.geoms if hasattr(g, 'geoms') else [g]) if k.geom_type == 'Polygon' and k.area > .3]
strings = lambda g: [k for k in (g.geoms if hasattr(g, 'geoms') else [g]) if k.geom_type == 'LineString' and k.length > .2]
MAIN = ('primary', 'secondary', 'tertiary'); kind = lambda r: r['k'].replace('_link', ''); main = lambda r: kind(r) in MAIN

ways = [e for e in E if e['type'] == 'way' and len(e.get('geometry', [])) > 1]; nodes = [e for e in E if e['type'] == 'node']
walls = [Polygon(p).buffer(0) for p, _, _ in houses if AREA.buffer(40).contains(Point(p[0]))]; wall_tree = STRtree(walls)
WATER = unary_union([Polygon(w).buffer(0) for w in city['water'] if Polygon(w).buffer(0).intersects(AREA)])

# ---------- the streets, each with what the map says today about the way it came from
drive = [(e, LineString(line(e))) for e in ways if tags(e).get('highway', '').replace('_link', '') in MAIN + ('residential', 'unclassified', 'trunk')]
near = STRtree([g for _, g in drive]); roads = []
for r in city['roads']:
    g = LineString(r['p'])
    if not g.intersects(AREA): continue
    middle, best, least = g.interpolate(.5, normalized=True), None, 9
    for i in near.query(middle.buffer(4)):
        e, l = drive[i]; d = l.distance(middle) + (0 if tags(e)['highway'] == r['k'] else 2) + (0 if tags(e).get('name', '') == r['n'] else 1)
        if d < least: best, least = tags(e), d
    t = best or {}; walk = t.get('sidewalk') or t.get('sidewalk:both') or ('left' if t.get('sidewalk:left') in ('yes', 'separate') else 'right' if t.get('sidewalk:right') in ('yes', 'separate') else '')
    w = r.get('w') or usual(r)
    # A narrow footpath belongs to every main street of the town, on both sides, unless the map says there is none.
    path = (2. if kind(r) in ('primary', 'secondary') else 1.7) if main(r) and walk not in ('no', 'none') else 1.2 if walk in ('both', 'yes', 'separate') and w > 5 else 0
    roads.append(dict(r, g=g, w=w, path=path, turn=t.get('turn:lanes', ''), concrete=t.get('surface', '').startswith('concrete')))
print('streets', len(roads), 'with a footpath', sum(r['path'] > 0 for r in roads), 'of concrete', sum(r['concrete'] for r in roads))

flatcap = lambda g, w: g.buffer(w, cap_style=2, join_style=1)
def band(list_, extra=0.):
    """the ground a set of streets covers: round where pieces meet"""
    return unary_union([r['g'].buffer(r['w'] / 2 + extra, cap_style=1, join_style=1, quad_segs=4) for r in list_])
big, little = [r for r in roads if main(r)], [r for r in roads if not main(r)]
asphalt, slabs = [r for r in roads if not r['concrete']], [r for r in roads if r['concrete'] and not main(r)]
# Corners of a kerb are round: grow the ground by two metres and shrink it again.
CARRIAGE = band(roads).union(band(big).buffer(2.4, quad_segs=3).buffer(-2.4, quad_segs=3)); CARRIAGE = CARRIAGE.buffer(1.2, quad_segs=3).buffer(-1.2, quad_segs=3)
HOUSES = unary_union([w.buffer(.05, join_style=2) for w in walls])
CARRIAGE = CARRIAGE.difference(HOUSES).intersection(FIELD)
SLAB = band(slabs).difference(band(asphalt, .1)).intersection(CARRIAGE) if slabs else Polygon()
WALK = unary_union([r['g'].buffer(r['w'] / 2 + r['path'], cap_style=2, join_style=1, quad_segs=4) for r in roads if r['path']]).buffer(.8, quad_segs=3).buffer(-.8, quad_segs=3)
WALK = WALK.difference(CARRIAGE).difference(HOUSES).difference(WATER.buffer(.3)).intersection(FIELD).buffer(-.25, join_style=2).buffer(.25, join_style=2)

# ---------- lanes behind the houses, footways, yards
WIDE = dict(footway=1.6, path=1.3, pedestrian=4., steps=2., service=3., track=2.6)
ALLEY, PATHS = [], []
for e in ways:
    t = tags(e); h = t.get('highway')
    if h not in WIDE or t.get('footway') in ('sidewalk', 'crossing') or t.get('area') == 'yes': continue
    try: w = float(t.get('width', '').split()[0])
    except (ValueError, IndexError): w = 2.6 if t.get('service') in ('alley', 'parking_aisle') else WIDE[h]
    g = LineString(line(e)).buffer(min(w, 6) / 2, cap_style=1, join_style=1, quad_segs=3)
    (ALLEY if h in ('service', 'track') else PATHS).append(g)
free = lambda g: g.difference(HOUSES).difference(CARRIAGE).difference(WATER).difference(FLOORS).intersection(FIELD)
ALLEY = free(unary_union(ALLEY)).difference(WALK); PATHS = free(unary_union(PATHS)).difference(WALK).difference(ALLEY)
areas = collections.defaultdict(list)
for e in ways:
    t = tags(e); p = line(e)
    if len(p) < 4 or p[0] != p[-1] or 'building' in t: continue
    g = Polygon(p).buffer(0)
    if t.get('landuse') in ('grass', 'village_green', 'recreation_ground') or t.get('leisure') in ('park', 'garden') or t.get('natural') in ('grassland', 'scrub', 'wood'): areas['grass'].append(g)
    if t.get('leisure') == 'pitch': areas['court' if t.get('surface') in ('concrete', 'asphalt', 'acrylic', 'hard') or t.get('sport') in ('basketball', 'tennis', 'futsal', 'volleyball', 'badminton') else 'grass'].append(g)
    if t.get('amenity') in ('place_of_worship', 'monastery') or t.get('landuse') == 'religious': areas['temple'].append(g)
    if t.get('amenity') in ('parking', 'parking_space'): areas['parking'].append(g)
    if t.get('amenity') in ('school', 'college', 'university', 'hospital', 'kindergarten'): areas['yard'].append(g)
    if t.get('highway') == 'pedestrian' or t.get('place') == 'square': areas['plaza'].append(g)
cover = {k: unary_union(v).difference(WATER).difference(CARRIAGE).difference(FLOORS).intersection(FIELD) for k, v in areas.items()}
# Whoever is more exact lies on top.
for k, upper in (('yard', ('temple', 'grass', 'court', 'parking', 'plaza')), ('temple', ('grass', 'court', 'parking', 'plaza')), ('grass', ('court', 'parking', 'plaza')), ('parking', ('court',))):
    for u in upper:
        if k in cover and u in cover: cover[k] = cover[k].difference(cover[u])
print('square metres:', {'carriageway': round(CARRIAGE.area), 'footpath': round(WALK.area), 'alleys': round(ALLEY.area), 'paths': round(PATHS.area), **{k: round(v.area) for k, v in cover.items()}})

# ---------- corners: every point where streets meet, with the size of what crosses there
meet = collections.defaultdict(list)
for i, r in enumerate(roads):
    for k, q in enumerate(r['p']): meet[tuple(q)].append((i, k))
corner, ALL = {}, STRtree([r['g'] for r in roads])
for q, l in meet.items():
    arms = sum(1 if k in (0, len(roads[i]['p']) - 1) else 2 for i, k in l)
    if arms > 2: corner[q] = [i for i, _ in l]
def open_part(r, extra=1.2, minor=True):
    """the line of a street without the stretches that lie on a crossing. A lane that joins a main street breaks its lines only where cars turn in (minor)"""
    cut = []
    for q, l in corner.items():
        if not any(roads[i] is r for i in l): continue
        others = [roads[i] for i in l if roads[i] is not r and not (roads[i]['n'] == r['n'] and roads[i]['n'] and kind(roads[i]) == kind(r))]
        others = [o for o in others if main(o) or not main(r) or minor]
        if others: cut.append(Point(q).buffer(max(o['w'] for o in others) / 2 + extra))
    g = r['g'].difference(unary_union(cut)) if cut else r['g']
    # And not where the ground of another main street lies over it: slip roads run in at a small angle.
    over = [flatcap(roads[i]['g'], roads[i]['w'] / 2 + .2) for i in ALL.query(r['g'].buffer(1)) if roads[i] is not r and main(roads[i]) and roads[i]['n'] != r['n']]
    return g.difference(unary_union(over)) if over else g

lines, shapes, zebra = [], [], []   # [colour, width, on, off, points]; [colour, ring]; [x, z, yaw, across, along]
WHITE, YELLOW = 0, 1
clear = lambda g: g.intersection(FIELD)
def paint(g, colour, width, on=0, off=0):
    for s in strings(clear(g)):
        if s.length > max(1.2, on): lines.append([colour, width, on, off, list(s.simplify(.04).coords)])
def offset(g, d):   # d metres to the right of the way it runs (x east, z south: right hand is +90 degrees in the map)
    try: o = g.offset_curve(d, join_style=1)
    except Exception: return LineString()
    return o
done_center = 0
for r in roads:
    if not main(r) or r['g'].length < 6: continue
    lanes = r['lanes'] or (1 if r['one'] else 2); w = r['w']; pitch = w / lanes
    for part in strings(open_part(r, .8, minor=False)):
        if part.length < 5: continue
        if r['one']:
            for k in range(1, lanes): paint(offset(part, -w / 2 + pitch * k), WHITE, .11, 2., 4.)
        elif lanes >= 2:
            done_center += 1
            # Yellow in the middle: two whole lines on the last metres before a crossing, dashes elsewhere.
            if part.length > 44:
                a, b = 16, part.length - 16
                piece = lambda s, e: LineString([part.interpolate(s)] + [Point(c) for c in part.coords if s < part.project(Point(c)) < e] + [part.interpolate(e)])
                paint(piece(a, b), YELLOW, .11, 2., 4.)
                for s, e in ((0, a), (b, part.length)):
                    for d in (-.11, .11): paint(offset(piece(s, e), d), YELLOW, .1)
            else:
                for d in (-.11, .11): paint(offset(part, d), YELLOW, .1)
            for k in range(1, lanes):
                if abs(-w / 2 + pitch * k) > .4: paint(offset(part, -w / 2 + pitch * k), WHITE, .11, 2., 4.)
    for part in strings(open_part(r, 2.2)):
        for d in (-w / 2 + .28, w / 2 - .28):
            if part.length > 6: paint(offset(part, d), WHITE, .1)

# Arrows: where one may go, on every lane of a one-way street before a crossing and after it.
def arrow(x, z, dx, dz, turn):
    """5 m long, tip in the direction (dx, dz)"""
    rx, rz = -dz, dx; P = lambda f, s: (x + dx * f + rx * s, z + dz * f + rz * s); a = .075
    if turn in ('left', 'right'):
        s = -1 if turn == 'left' else 1
        shapes.append([WHITE, [P(-2.2, -a * s), P(-2.2, a * s), P(.7, a * s), P(.7, .62 * s), P(.35, .62 * s), P(.9, 1.35 * s), P(1.45, .62 * s), P(1.0, .62 * s), P(1.0, -a * s)]])
    elif turn == 'both-left' or turn == 'both-right':
        s = -1 if turn == 'both-left' else 1; arrow(x, z, dx, dz, 'through')
        shapes.append([WHITE, [P(-1.0, a * s), P(-.6, a * s), P(.25, .55 * s), P(.05, .75 * s), P(.75, .95 * s), P(.75, .25 * s), P(.5, .42 * s)]])
    elif turn == 'reverse':
        shapes.append([WHITE, [P(-2.2, -.5), P(-2.2, -.35), P(.8, -.35), P(1.15, .0), P(.8, .35), P(.1, .35), P(.1, .12), P(-.9, .42), P(.1, .75), P(.1, .5), P(.9, .5), P(1.35, .0), P(.9, -.5)]])
    else: shapes.append([WHITE, [P(-2.4, -a), P(-2.4, a), P(1.0, a), P(1.0, .3), P(2.4, 0), P(1.0, -.3), P(1.0, -a)]])
arrows = 0
for r in roads:
    if not r['one'] or not main(r) or r['g'].length < 26 or r['k'].endswith('_link'): continue
    lanes = r['lanes'] or 1; pitch = r['w'] / lanes; turns = r['turn'].split('|') if r['turn'].count('|') == lanes - 1 and r['turn'] else ['through'] * lanes; g = r['g']
    for s in ([g.length - 17] if g.length < 90 else [22, g.length - 17]):
        a, b = g.interpolate(s - 1), g.interpolate(s + 1); d = a.distance(b) or 1; dx, dz = (b.x - a.x) / d, (b.y - a.y) / d; m = g.interpolate(s)
        if not FIELD.contains(m.buffer(4)): continue
        for k in range(lanes):
            o = -r['w'] / 2 + pitch * (k + .5); t = turns[k] if s > g.length / 2 else 'through'
            t = 'both-left' if 'left' in t and 'through' in t else 'both-right' if 'right' in t and 'through' in t else 'left' if 'left' in t else 'right' if 'right' in t else 'reverse' if 'reverse' in t and 'through' not in t else 'through'
            arrow(m.x - dz * o, m.y + dx * o, dx, dz, t); arrows += 1

# Crossings with bars, where the map has marked ones; a line to stop at before them and before the signals.
ROADS = STRtree([r['g'] for r in roads]); signals = []
def street_at(p):
    i = ROADS.nearest(p); r = roads[i]
    if r['g'].distance(p) > 2.5: return None
    s = r['g'].project(p); a, b = r['g'].interpolate(max(0, s - 2)), r['g'].interpolate(min(r['g'].length, s + 2)); d = a.distance(b) or 1
    return r, s, (b.x - a.x) / d, (b.y - a.y) / d
marked = [e for e in nodes if tags(e).get('highway') == 'crossing' and (tags(e).get('crossing:markings') in ('ladder', 'yes', 'zebra') or tags(e).get('crossing') in ('marked', 'uncontrolled', 'zebra', 'traffic_signals') and tags(e).get('crossing:markings') != 'no')]
used = []
for e in marked:
    p = Point(at(e)); hit = street_at(p) if FIELD.contains(p) else None
    if not hit or any(p.distance(q) < 5 for q in used): continue
    r, s, dx, dz = hit; used.append(p); zebra.append([p.x, p.y, math.atan2(dx, dz), r['w'] - .5, 3.2])
    for side in ((-1,) if r['one'] else (-1, 1)):
        x, z = p.x + dx * 3.1 * side, p.y + dz * 3.1 * side; half = r['w'] / 2 - .3; lo, hi = (-half, half) if r['one'] else (-half, -.15) if side == -1 else (.15, half)
        # Drive on the left: whoever comes along the line keeps to its left side.
        q = [(x - dz * o, z + dx * o) for o in (lo, hi)]
        shapes.append([WHITE, [(q[0][0] - dx * .15, q[0][1] - dz * .15), (q[1][0] - dx * .15, q[1][1] - dz * .15), (q[1][0] + dx * .15, q[1][1] + dz * .15), (q[0][0] + dx * .15, q[0][1] + dz * .15)]])
for e in nodes:
    if tags(e).get('highway') != 'traffic_signals': continue
    p = Point(at(e)); hit = street_at(p) if AREA.contains(p) else None
    if hit: signals.append([p.x, p.y, math.atan2(hit[2], hit[3]), hit[0]['w'], int(hit[0]['one'])])

# Kerbs: where the footpath meets the carriageway. Red and white within 11 m of a crossing of main streets, yellow and white along the moat, plain stone elsewhere.
edge = CARRIAGE.boundary.intersection(WALK.buffer(.3)); edge = linemerge(edge) if edge.geom_type.startswith('Multi') else edge
hot = unary_union([Point(q).buffer(max(roads[i]['w'] for i in l) / 2 + 11) for q, l in corner.items() if sum(main(roads[i]) for i in l) > 1])
moat = unary_union([r['g'].buffer(r['w'] / 2 + 1.5) for r in roads if kind(r) == 'secondary'])
kerbs = [[c, list(s.simplify(.06).coords)] for c, g in ((1, edge.intersection(hot)), (2, edge.difference(hot).intersection(moat)), (0, edge.difference(hot).difference(moat))) for s in strings(g) if s.length > .8]

# ---------- the town wall: what is left of it at the corners and gates
ruins = [Polygon(line(e)).buffer(0) for e in ways if tags(e).get('barrier') == 'city_wall' and len(e['geometry']) > 3]
ruins = [[g, 4.6 if g.area < 260 else 3.6] for g in ruins if not g.intersects(WHOLE) and AREA.contains(g.centroid)]
fences = [[LineString(line(e)), 1.7 if tags(e)['barrier'] == 'wall' else 1.4 if tags(e)['barrier'] == 'fence' else 1.] for e in ways if tags(e).get('barrier') in ('wall', 'fence', 'hedge')]
# Where a footpath of the map crosses a fence or a wall there is a gate, though nobody has drawn it.
ON_FOOT = [LineString(line(e)) for e in ways if tags(e).get('highway') in ('footway', 'path', 'pedestrian', 'steps', 'service', 'cycleway', 'track', 'living_street')]; foot_tree = STRtree(ON_FOOT)
def crossed(g):
    q = [g.intersection(ON_FOOT[i]) for i in foot_tree.query(g)]
    return unary_union([p.buffer(1.5) for c in q for p in (c.geoms if hasattr(c, 'geoms') else [c]) if p.geom_type == 'Point'] or [Polygon()])
fences = [[g.difference(crossed(g)), h] for g, h in fences]
fences = [[clear(g.difference(CARRIAGE.buffer(.4)).difference(HOUSES).difference(OWN).difference(BUSY)), h] for g, h in fences]
rows = []
for e in ways:
    if tags(e).get('natural') != 'tree_row': continue
    g = LineString(line(e)); n = max(1, round(g.length / 8)); rows += [g.interpolate((k + .5) / n, normalized=True) for k in range(n)]
trees = [Point(at(e)) for e in nodes if tags(e).get('natural') == 'tree']; lamps = [at(e) for e in nodes if tags(e).get('highway') == 'street_lamp']
OPEN = FIELD.difference(OWN).difference(BUSY)
grown = [p for p in trees + rows if OPEN.contains(p) and not CARRIAGE.buffer(.3).contains(p) and not HOUSES.contains(p)]

# ---------- the file: ground cut into squares, so that only what is near gets drawn
cm = lambda v: int(round(v * 100))
def ring(points):
    p = [(cm(a), cm(b)) for a, b in points]
    if len(p) > 1 and p[0] == p[-1]: p.pop()
    o = [p[0][0], p[0][1]]
    for (a, b), (c, d) in zip(p, p[1:]):
        if (a, b) != (c, d): o += [c - a, d - b]
    return o
KINDS = ['asphalt', 'concrete', 'walk', 'alley', 'path', 'grass', 'temple', 'yard', 'plaza', 'parking', 'court', 'block']
layers = dict(block=FIELD.difference(WATER).difference(FLOORS), asphalt=CARRIAGE.difference(SLAB), concrete=SLAB, walk=WALK, alley=ALLEY, path=PATHS, **cover)
tiles = []
for i in range(math.floor(AREA.bounds[0] / TILE), math.ceil(AREA.bounds[2] / TILE)):
    for j in range(math.floor(AREA.bounds[1] / TILE), math.ceil(AREA.bounds[3] / TILE)):
        square = box(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE); parts = []
        for name, g in layers.items():
            for p in polygons(g.intersection(square)):
                p = p.simplify(.05)
                if p.area > .5 and p.geom_type == 'Polygon': parts.append([KINDS.index(name)] + [ring(c.coords) for c in [p.exterior, *p.interiors] if Polygon(c).area > .3])
        if parts: tiles.append([i, j, parts])
result = dict(credit='© OpenStreetMap contributors (ODbL)', extract=STAMP, unit='cm', tile=TILE, kinds=KINDS, box=[round(v) for v in AREA.bounds], tiles=tiles,
              kerbs=[[c] + ring(p) for c, p in kerbs], lines=[[c, cm(w), cm(on), cm(off)] + ring(p) for c, w, on, off, p in lines], shapes=[[c] + ring(p) for c, p in shapes],
              zebra=[[cm(x), cm(z), round(a, 3), cm(w), cm(d)] for x, z, a, w, d in zebra], signals=[[cm(x), cm(z), round(a, 3), cm(w), one] for x, z, a, w, one in signals],
              walls=[[cm(h)] + ring(g.simplify(.1).exterior.coords) for g, h in ruins], fences=[[cm(h)] + ring(s.simplify(.1).coords) for g, h in fences for s in strings(g)],
              trees=[[round(p.x, 1), round(p.y, 1)] for p in grown], lamps=[[round(x, 1), round(z, 1)] for x, z in lamps if OPEN.contains(Point(x, z))])
json.dump(result, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print({k: len(v) for k, v in result.items() if isinstance(v, list)}, 'arrows', arrows, 'corners', len(corner), 'polygons', sum(len(t[2]) for t in tiles), 'numbers', sum(len(r) for t in tiles for p in t[2] for r in p[1:]), os.path.getsize(out), 'bytes')
