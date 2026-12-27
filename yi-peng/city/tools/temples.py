"""Which building of a temple is what: halls, scripture hall, monks' houses, chedis, walls and gates, for every temple of the city.

  uv run --no-project --with shapely --with numpy python -I city/tools/temples.py CITY_FOLDER OSM.json world.json OUT.json

The map marks the grounds of temples and, in the old town, most chedis; it does not say which outline is the assembly hall. Rules used here, from how
the temples of the town are laid out: the largest long building is the great hall (viharn), a smaller long one the ordination hall, a small square one with
nothing else near it the scripture hall; halls stand with their door to the east unless the only street is on another side; a chedi stands behind the great
hall. What does not fit stays a plain house. Positions and sizes are the real outlines; which model stands for it is a guess, and the notes say so.
Writes {put: [[model, x, z, yaw, width, length]], skip: [houses that these replace], walls: [[x, z, dx, dz ...] cm], gates: [[x, z, yaw]]}.
yaw turns the front of a model (its door, towards +z at 0) as in game/houses.js. Data (c) OpenStreetMap contributors and the sources in NOTICE.md, ODbL."""
import collections, json, math, os, sys
import numpy as np
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from citydata import flat, read_houses, usual

folder, osm_file, world_file, out = sys.argv[1:5]
houses, city = read_houses(os.path.join(folder, 'buildings.bin')), json.load(open(os.path.join(folder, 'city.json')))
E = json.load(open(osm_file))['elements']; tags = lambda e: e.get('tags') or {}; line = lambda e: [flat(g['lon'], g['lat']) for g in e['geometry']]
cuts = []
for z in json.load(open(world_file)).values():
    (x, y) = z['at']; cuts += [box(x + l, y - t, x + r, y - b) for l, b, r, t in z.get('own', [z['cut']])]
CUTS = unary_union(cuts)
holy = [n for n, (p, h, f) in enumerate(houses) if f & 1 and not CUTS.contains(Point(p[0]))]; shape = {n: Polygon(houses[n][0]).buffer(0) for n in holy}


def frame(g):
    """middle, long side, short side, direction of the long side (radians, x to z) of the smallest box round it, and how much of the box it fills"""
    r = g.minimum_rotated_rectangle; c = list(r.exterior.coords)[:4]; a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2]); p, q = (c[0], c[1]) if a >= b else (c[1], c[2])
    m = r.centroid; return m.x, m.y, max(a, b), min(a, b), math.atan2(q[1] - p[1], q[0] - p[0]), g.area / max(1e-6, r.area)


# ---------- temples: outlines whose walls are less than 28 m apart belong together; in the old town the ground says so itself
grounds = [Polygon(line(e)).buffer(0) for e in E if e['type'] == 'way' and len(e.get('geometry', [])) > 3 and e['geometry'][0] == e['geometry'][-1] and 'building' not in tags(e)
           and (tags(e).get('amenity') == 'place_of_worship' and tags(e).get('religion', 'buddhist') == 'buddhist' or tags(e).get('amenity') == 'monastery')]
grounds = [g for g in grounds if g.area > 300]
ids = list(shape); geoms = [shape[n] for n in ids]; tree = STRtree(geoms); group = {n: n for n in ids}
def root(n):
    while group[n] != n: group[n] = group[group[n]]; n = group[n]
    return n
inside = {n: next((k for k, g in enumerate(grounds) if g.contains(shape[n].representative_point())), -1) for n in ids}
for i, n in enumerate(ids):
    for j in tree.query(geoms[i].buffer(28)):
        m = ids[j]
        if j > i and inside[n] == inside[m] and geoms[i].distance(geoms[j]) < 28: group[root(n)] = root(m)
temples = collections.defaultdict(list)
for n in ids: temples[('g', inside[n]) if inside[n] >= 0 else root(n)].append(n)

roads = [(LineString(r['p']), (r.get('w') or usual(r)) / 2) for r in city['roads']]; road_tree = STRtree([g for g, _ in roads])
chedis = []
for e in E:
    t = tags(e)
    if t.get('man_made') in ('stupa', 'tower') and t.get('tower:type') not in ('communication', 'lighting') or t.get('tower:type') in ('stupa', 'pagoda', 'chedi'):
        if e['type'] == 'node': chedis.append((*flat(e['lon'], e['lat']), 0, t.get('historic') == 'ruins'))
        elif e.get('geometry') and len(e['geometry']) > 3: x, z, a, b, _, _ = frame(Polygon(line(e)).buffer(0)); chedis.append((x, z, (a + b) / 2, t.get('historic') == 'ruins'))

put, skip, walls, gates, count = [], set(), [], [], collections.Counter()
HALLS = [('VIHARN_L', 21, 60), ('VIHARN_M', 14.5, 21), ('UBOSOT', 9, 14.5)]
def seed(x, z): return (int(abs(x) * 10) * 7919 + int(abs(z) * 10) * 104729) % 1000 / 1000
def east(x, z, angle):
    """of the two ends of a hall the one that looks more to the east; the angle a model is turned by"""
    ux, uz = math.cos(angle), math.sin(angle)
    if ux < 0 or abs(ux) < .02 and uz < 0: ux, uz = -ux, -uz
    return math.atan2(ux, uz)
def front(x, z, angle, long, mine):
    """Halls look to the east. One that lies north and south turns its back to the chedi; without a chedi it looks at the nearer street."""
    ux, uz = math.cos(angle), math.sin(angle)
    if abs(ux) > .5: return east(x, z, angle)
    if uz < 0: ux, uz = -ux, -uz   # to the south
    behind = [(c[0] - x) * ux + (c[1] - z) * uz for c in mine if math.dist(c[:2], (x, z)) < 60]
    if behind and abs(behind[0]) > 4: return math.atan2(-ux, -uz) if behind[0] > 0 else math.atan2(ux, uz)
    far = lambda s: min((roads[i][0].distance(Point(x + ux * s * long / 2, z + uz * s * long / 2)) for i in road_tree.query(Point(x, z).buffer(90))), default=1e9)
    return math.atan2(-ux, -uz) if far(-1) + 6 < far(1) else math.atan2(ux, uz)
for key, members in temples.items():
    info = {n: frame(shape[n]) for n in members}; long_ = [n for n in members if info[n][5] > .62 and 1.25 < info[n][2] / max(1, info[n][3]) < 3.6 and info[n][3] > 5.2 and 9 <= info[n][2] <= 48]
    if not long_: continue
    long_.sort(key=lambda n: -shape[n].area); main = long_[0]
    if shape[main].area < 90: continue
    x0, z0, *_ = info[main]
    # The chedis of the map that belong to this temple.
    mine = [c for c in chedis if (key[1] >= 0 and grounds[key[1]].contains(Point(c[:2])) if isinstance(key, tuple) else math.dist(c[:2], (x0, z0)) < 60)]
    # One great hall, at most one of each other kind; two when the temple is very large.
    room = {'hall': 2 if len(members) > 14 else 1, 'UBOSOT': 1, 'TEAK_HALL': 1 if len(members) > 7 else 0}
    for n in long_:
        x, z, a, b, angle, fill = info[n]
        if room['hall'] and a >= 14.5: name = 'VIHARN_L' if a >= 21 else 'VIHARN_M'; room['hall'] -= 1
        elif room['UBOSOT'] and 9 <= a < 17: name = 'UBOSOT'; room['UBOSOT'] -= 1
        elif room['TEAK_HALL'] and 14 <= a < 26 and seed(x, z) < .3: name = 'TEAK_HALL'; room['TEAK_HALL'] -= 1
        else: continue
        put.append([name, x, z, front(x, z, angle, a, mine), b, a]); skip.add(n); count[name] += 1
    # Where the map knows no chedi: a square outline behind the great hall.
    for x, z, size, ruin in mine:
        size = size or 7.5; near = [n for n in members if n not in skip and shape[n].distance(Point(x, z)) < 2]
        for n in near:
            if shape[n].area < 420: skip.add(n)
        s = seed(x, z); name = 'CHEDI_RUIN' if ruin else 'CHEDI_BELL' if s < .42 else 'CHEDI_GOLD' if s < .66 else 'CHEDI_NICHES' if s < .83 else 'CHEDI_BURMESE'
        put.append([name, x, z, east(x, z, info[main][4]), size, size]); count[name] += 1
    if not mine:
        behind = [n for n in members if n not in skip and info[n][2] < 13 and info[n][2] / info[n][3] < 1.22 and 20 < shape[n].area < 150 and info[n][0] < x0 - 2 and math.dist(info[n][:2], (x0, z0)) < 34]
        if behind:
            n = min(behind, key=lambda n: math.dist(info[n][:2], (x0, z0))); x, z, a, b, angle, _ = info[n]; s = seed(x, z)
            put.append(['CHEDI_BELL' if s < .5 else 'CHEDI_GOLD' if s < .75 else 'CHEDI_NICHES', x, z, east(x, z, angle), a, b]); skip.add(n); count['chedi by its place'] += 1
    rest = [n for n in members if n not in skip and info[n][5] > .7]
    small = [n for n in rest if 28 < shape[n].area < 90 and info[n][2] / info[n][3] < 1.6]
    if small and len(members) > 5: n = min(small, key=lambda n: math.dist(info[n][:2], (x0, z0))); x, z, a, b, angle, _ = info[n]; put.append(['HO_TRAI', x, z, east(x, z, angle), b, a]); skip.add(n); count['HO_TRAI'] += 1
    left, open_ = [n for n in rest if n not in skip], 1
    for n in left:
        x, z, a, b, angle, fill = info[n]; s = seed(x, z)
        if open_ and 40 < shape[n].area < 170 and s < .25: name = 'SALA'; open_ -= 1
        elif 9 < a < 24 and 6 < b < 16 and fill > .8 and s < .8: name = 'KUTI_L' if a > 13.5 else 'KUTI_S'
        else: continue
        put.append([name, x, z, east(x, z, angle), b, a]); skip.add(n); count[name] += 1

# The shrine of King Mangrai has no outline on the map: a small pavilion on its corner, looking at Phra Pok Klao Road.
put.append(['SALA', 208.3, 1.5, 1.5708, 4.6, 6.0]); count['SALA'] += 1

GATE = json.load(open(os.path.join(folder, 'lanna', 'lanna.json')))['models']['GATE_KHONG']

# ---------- walls and gates round the temples whose ground is on the map
solid = STRtree([Polygon(p).buffer(0) for p, _, _ in houses]); solids = solid.geometries
for k, g in enumerate(grounds):
    if g.intersects(CUTS) or not any(key == ('g', k) for key in temples): continue
    rim = g.buffer(-.4).simplify(.4); rim = max(rim.geoms, key=lambda q: q.area) if hasattr(rim, 'geoms') else rim
    if rim.is_empty: continue
    near = [roads[i] for i in road_tree.query(rim.buffer(4))]; lanes = unary_union([l.buffer(w + .5) for l, w in near]) if near else Polygon()
    ways = [LineString(line(e)) for e in E if e['type'] == 'way' and 'highway' in tags(e) and len(e.get('geometry', [])) > 1 and LineString(line(e)).crosses(rim.exterior)]
    # Somebody drives or walks in where a way of the map crosses the wall; the gate stands at the one nearest to the great hall's door.
    doors = []
    for w in ways:
        c = w.intersection(rim.exterior)
        for q in (c.geoms if hasattr(c, 'geoms') else [c]):
            if q.geom_type == 'Point' and all(q.distance(d) > 9 for d in doors): doors.append(q)
    hall = next((p for p in put if p[0].startswith('VIHARN') and g.contains(Point(p[1], p[2]))), None)
    if hall and not doors:
        far = LineString([(hall[1], hall[2]), (hall[1] + math.sin(hall[3]) * 120, hall[2] + math.cos(hall[3]) * 120)]).intersection(rim.exterior)
        if not far.is_empty: doors.append(far if far.geom_type == 'Point' else list(far.geoms)[0])
    keep = rim.exterior.difference(unary_union([d.buffer(3.1) for d in doors])) if doors else rim.exterior
    keep = keep.difference(lanes).difference(unary_union([solids[i].buffer(.7) for i in solid.query(rim)]))
    for s in (keep.geoms if hasattr(keep, 'geoms') else [keep]):
        if s.geom_type == 'LineString' and s.length > 3: walls.append(list(s.simplify(.15).coords)); count['metres of wall'] += int(s.length)
    # The two feet of a gate need room beside the street: where they would stand in it, another door gets the gate, or none.
    def frame_at(d):
        s = rim.exterior.project(d); a, b = rim.exterior.interpolate(s - 1), rim.exterior.interpolate(s + 1); l = a.distance(b) or 1; tx, tz = (b.x - a.x) / l, (b.y - a.y) / l
        side = lambda u, v: (d.x + tx * u - tz * v, d.y + tz * u + tx * v); wide, deep, half = GATE['width'] * .46, GATE['length'] * .46, 1.7 * .92
        return unary_union([Polygon([side(k * half, -deep), side(k * wide, -deep), side(k * wide, deep), side(k * half, deep)]).buffer(0) for k in (1, -1)])
    streets = unary_union([l.buffer(w) for l, w in near]) if near else Polygon(); before = len(doors); doors = [d for d in doors if not frame_at(d).intersects(streets)]; count['doors without a gate, the street is too wide'] += before - len(doors)
    if doors:
        d = min(doors, key=lambda d: d.distance(Point(hall[1] + math.sin(hall[3]) * 30, hall[2] + math.cos(hall[3]) * 30) if hall else rim.centroid)); s = rim.exterior.project(d); a, b = rim.exterior.interpolate(s - 1), rim.exterior.interpolate(s + 1)
        nx, nz = b.y - a.y, -(b.x - a.x); m = rim.representative_point()
        if nx * (d.x - m.x) + nz * (d.y - m.y) < 0: nx, nz = -nx, -nz
        gates.append([round(d.x, 1), round(d.y, 1), round(math.atan2(nx, nz), 3)])

cm = lambda v: int(round(v * 100))
def ring(p):
    q = [(cm(a), cm(b)) for a, b in p]; o = [q[0][0], q[0][1]]
    for (a, b), (c, d) in zip(q, q[1:]): o += [c - a, d - b]
    return o
MODELS = sorted({p[0] for p in put})
json.dump(dict(credit='© OpenStreetMap contributors (ODbL)', models=MODELS, put=[[MODELS.index(n), round(x, 1), round(z, 1), round(y, 3), round(w, 1), round(l, 1)] for n, x, z, y, w, l in put], skip=sorted(skip), walls=[ring(w) for w in walls], gates=gates), open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
old = [p for p in put if abs(p[1]) < 1000 and abs(p[2]) < 1000]
print('temples', len(temples), 'with a great hall', count['VIHARN_L'] + count['VIHARN_M'], '| in and around the moat:', collections.Counter(p[0] for p in old)); print(dict(count), 'gates', len(gates), 'houses replaced', len(skip), os.path.getsize(out), 'bytes')
